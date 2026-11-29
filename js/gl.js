// Задний слой на WebGL (11-17): в приложении Playgama (Android WebView) Canvas 2D рисуется процессором и тормозит,
// а WebGL идёт через видеокарту (3D-игры там плавные). Сюда уходит то, что раньше каждый кадр заливало весь экран на 2D-холсте:
// фон темы, шестерни, светлячки, рама двери, картинка двери/боя с затемнением. Картинки готовятся 2D один раз и грузятся текстурами.
// Основной 2D-холст лежит сверху прозрачным и рисует только детали, винтики, босса и эффекты.

const VS = `attribute vec2 p; attribute vec2 uv; attribute vec4 c; uniform vec2 sz; varying vec2 vuv; varying vec4 vc;
void main() { vuv = uv; vc = c; gl_Position = vec4(p.x / sz.x * 2.0 - 1.0, 1.0 - p.y / sz.y * 2.0, 0.0, 1.0); }`;
const FS = `precision mediump float; uniform sampler2D t; varying vec2 vuv; varying vec4 vc;
void main() { gl_FragColor = texture2D(t, vuv) * vc; }`;
const MAXQ = 512, FL = 8;   // квадов за пачку; x y u v r g b a

export class GLLayer {
  static create(under) {
    try {
      const cv = document.createElement('canvas'); cv.id = 'cvgl';
      const gl = cv.getContext('webgl', { alpha: false, antialias: false, premultipliedAlpha: true, preserveDrawingBuffer: false, powerPreference: 'default' });
      if (!gl) return null;
      under.parentNode.insertBefore(cv, under);
      return new GLLayer(cv, gl);
    } catch (e) { return null; }
  }
  constructor(cv, gl) {
    this.cv = cv; this.gl = gl; this.tex = new WeakMap(); this.lost = false;
    const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
    const pr = gl.createProgram(); gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error('gl link');
    gl.useProgram(pr); this.pr = pr;
    this.uSz = gl.getUniformLocation(pr, 'sz');
    this.data = new Float32Array(MAXQ * 6 * FL); this.n = 0; this.cur = null;
    this.buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, this.buf); gl.bufferData(gl.ARRAY_BUFFER, this.data.byteLength, gl.DYNAMIC_DRAW);
    const at = (name, size, off) => { const l = gl.getAttribLocation(pr, name); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, size, gl.FLOAT, false, FL * 4, off * 4); };
    at('p', 2, 0); at('uv', 2, 2); at('c', 4, 4);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);   // текстуры premultiplied
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    // белая точка 32×32 — светлячки (цвет — через вершины)
    const d = document.createElement('canvas'); d.width = d.height = 32; const c = d.getContext('2d');
    c.fillStyle = '#fff'; c.beginPath(); c.arc(16, 16, 15, 0, Math.PI * 2); c.fill(); this.dot = d;
    cv.addEventListener('webglcontextlost', e => { e.preventDefault(); this.lost = true; });
    cv.addEventListener('webglcontextrestored', () => { this.tex = new WeakMap(); this.lost = false; });
    this.m = [1, 0, 0, 1, 0, 0];
  }
  resize(w, h) {
    if (this.cv.width !== w || this.cv.height !== h) { this.cv.width = w; this.cv.height = h; }
    this.gl.viewport(0, 0, w, h); this.gl.uniform2f(this.uSz, w, h);
  }
  // текстура источника; ver — номер версии: холст, перерисованный на месте, грузится заново
  texture(src, ver = 0) {
    const gl = this.gl; let t = this.tex.get(src);
    if (t && t.ver === ver) return t.t;
    if (!t) { t = { t: gl.createTexture(), ver: -1 }; this.tex.set(src, t); }
    gl.bindTexture(gl.TEXTURE_2D, t.t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
    t.ver = ver; this.cur = null;
    return t.t;
  }
  // освободить видеопамять сразу (сборщик мусора отдаёт её когда захочет — на телефоне это лишние фризы)
  free(src) { const t = src && this.tex.get(src); if (!t) return; this.flush(); this.gl.deleteTexture(t.t); this.tex.delete(src); this.cur = null; }
  begin(r = 0, g = 0, b = 0) { const gl = this.gl; gl.clearColor(r, g, b, 1); gl.clear(gl.COLOR_BUFFER_BIT); this.n = 0; this.cur = null; this.m = [1, 0, 0, 1, 0, 0]; }
  setTransform(a, b, c, d, e, f) { this.m = [a, b, c, d, e, f]; }
  flush() {
    if (!this.n) return;
    const gl = this.gl;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.data.subarray(0, this.n * 6 * FL));
    gl.drawArrays(gl.TRIANGLES, 0, this.n * 6); this.n = 0;
  }
  // как ctx.drawImage(src, sx, sy, sw, sh, dx, dy, dw, dh) в текущей матрице; col — [r, g, b] множитель, a — прозрачность
  // add — сложение цветов (как globalCompositeOperation 'lighter'): альфа вершины 0, цвет уже умножен на прозрачность
  img(src, sx, sy, sw, sh, dx, dy, dw, dh, a = 1, col = null, ver = 0, add = false) {
    if (a <= 0) return;
    const t = this.texture(src, ver);
    if (t !== this.cur) { this.flush(); this.gl.bindTexture(this.gl.TEXTURE_2D, t); this.cur = t; }
    if (this.n >= MAXQ) this.flush();
    const W = src.width, H = src.height, u0 = sx / W, v0 = sy / H, u1 = (sx + sw) / W, v1 = (sy + sh) / H;
    const [A, B, C, D, E, F] = this.m, r = (col ? col[0] : 1) * a, g = (col ? col[1] : 1) * a, b = (col ? col[2] : 1) * a;
    const P = (x, y, u, v, o) => { const q = this.data; q[o] = A * x + C * y + E; q[o + 1] = B * x + D * y + F; q[o + 2] = u; q[o + 3] = v; q[o + 4] = r; q[o + 5] = g; q[o + 6] = b; q[o + 7] = add ? 0 : a; };
    let o = this.n * 6 * FL;
    const x0 = dx, y0 = dy, x1 = dx + dw, y1 = dy + dh;
    P(x0, y0, u0, v0, o); P(x1, y0, u1, v0, o += FL); P(x0, y1, u0, v1, o += FL);
    P(x0, y1, u0, v1, o += FL); P(x1, y0, u1, v0, o += FL); P(x1, y1, u1, v1, o += FL);
    this.n++;
  }
  // упрощённо: вся картинка в прямоугольник
  draw(src, dx, dy, dw, dh, a = 1, col = null, ver = 0, add = false) { this.img(src, 0, 0, src.width, src.height, dx, dy, dw, dh, a, col, ver, add); }
  end() { this.flush(); }
}
