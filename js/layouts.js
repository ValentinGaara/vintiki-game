// layouts.js — двери главы 1, собранные вручную. Нижний слой — фигурные куски, из которых
// складывается контур двери (арка, фронтон, круглые ворота). Сверху — засовы и планки,
// скреплённые с ними винтами на стыках (pin): такой винт держит обе детали сразу.
// Координаты — мировые (доска 660×880); цвета винтиков раздаёт generateLevel по сиду.
import { plateDist, HEAD_R } from './game.js';

const TH = 78;   // толщина планки (как у фигур генератора)

function orient(v) {   // обход как у rrSub в render.js, иначе объединение частей даёт дыры
  let a = 0;
  for (let i = 0, j = v.length - 1; i < v.length; j = i++) a += v[j][0] * v[i][1] - v[i][0] * v[j][1];
  return a < 0 ? v.slice().reverse() : v;
}
// дуга из точек: центр, радиус, углы (градусы, 0 — вправо, 90 — вниз)
function arc(cx, cy, r, a0, a1, n = 10) {
  const out = [];
  n *= Math.ceil(Math.abs(a1 - a0) / 4 / n);   // не реже 4° на отрезок, иначе круг «лесенкой»; кратно n — старые вершины на месте
  for (let i = 0; i <= n; i++) { const a = (a0 + (a1 - a0) * i / n) * Math.PI / 180; out.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); }
  return out;
}

class Door {
  constructor() { this.plates = []; this.screws = []; this.pts = []; }
  add(kind, x, y, w, h, parts, extra = {}) {
    this.plates.push({ kind, z: this.plates.length, x, y, w, h, r: 14, angle: 0, color: this.plates.length * 3 % 10, parts, ...extra });
    return this.plates.length - 1;
  }
  // кусок двери — многоугольник в мировых координатах
  piece(pts, shape = 'piece') {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const [x, y] of pts) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    return this.add('tile', cx, cy, x1 - x0, y1 - y0, [{ poly: orient(pts.map(([x, y]) => [x - cx, y - cy])) }], { shape });
  }
  // планка-ломаная: отрезки толщины TH через точки (прямая, Г, V, Z)
  strap(pts, kind = 'bar', t = TH) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const [x, y] of pts) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    const parts = [];
    for (let i = 1; i < pts.length; i++) {
      const [ax, ay] = pts[i - 1], [bx, by] = pts[i];
      const L = Math.hypot(bx - ax, by - ay) + t;
      parts.push({ x: (ax + bx) / 2 - cx, y: (ay + by) / 2 - cy, w: L, h: t, r: t / 2, a: Math.atan2(by - ay, bx - ax) });
    }
    return this.add(kind, cx, cy, x1 - x0 + t, y1 - y0 + t, parts, { shape: pts.length > 2 ? 'L' : 'bar' });
  }
  // засов от x0 до x1 (по горизонтали) на высоте y; deg — наклон (градусы, + — по часовой), ось проходит
  // через точку (px, y) — там обычно винт стыка. Наклонённый засов уезжает вдоль своей оси.
  latch(y, x0 = 90, x1 = 570, deg = 0, px = (x0 + x1) / 2) {
    const a = deg * Math.PI / 180, cx = (x0 + x1) / 2, cy = y - Math.tan(a) * (px - cx);
    const L = (x1 - x0) / Math.cos(a) + 84;
    return this.add('latch', cx, cy, L, 84, [{ x: 0, y: 0, w: L, h: 84, r: 20, a: 0 }], { r: 20, color: 0, angle: a });
  }
  // точка на оси детали (засова, планки) на мировой абсциссе x
  onX(id, x) { const p = this.plates[id]; return [x, p.y + Math.tan(p.angle) * (x - p.x)]; }
  // винт на детали id в точке (x, y); pins — детали под ним, которые он тоже держит
  screw(id, x, y, pins = []) {
    // мировая точка → локальные координаты детали (с учётом наклона, как localToWorld наоборот)
    const loc = (q) => { const c = Math.cos(q.angle), s = Math.sin(q.angle), dx = x - q.x, dy = y - q.y; return { lx: c * dx + s * dy, ly: -s * dx + c * dy }; };
    this.pts.push({ x, y });
    this.screws.push({ plate: id, ...loc(this.plates[id]), pins: pins.map(q => ({ plate: q, ...loc(this.plates[q]) })) });
    return this.screws.length - 1;
  }
  // Авторасстановка (главы 3+): n винтиков на детали id — точки внутри детали с запасом, не полунакрытые
  // верхними деталями, как можно дальше от уже стоящих винтиков (не ближе 68). cover: true — только под
  // верхними деталями, false — только открытые. mirror — та же точка зеркально на детали mirror.
  // Детерминированно: сначала создать все детали и винты стыков, потом звать auto.
  auto(id, n, { cover, mirror } = {}) {
    const p = this.plates[id], above = this.plates.filter(q => q.z > p.z);
    const ok = (q0, x, y) => {
      if (plateDist(q0, x, y) > -32) return null;
      let covered = false;
      for (const q of this.plates) { if (q.z <= q0.z) continue; const dd = plateDist(q, x, y); if (dd < -8) covered = true; else if (dd < HEAD_R + 7) return null; }
      if ((cover === true && !covered) || (cover === false && covered)) return null;
      return true;
    };
    const cand = [];
    // рамка поиска: у наклонённой детали — описанный квадрат
    const hw = p.angle ? Math.hypot(p.w, p.h) / 2 : p.w / 2, hh = p.angle ? hw : p.h / 2;
    for (let x = Math.ceil(p.x - hw); x <= p.x + hw; x += 6) for (let y = Math.ceil(p.y - hh); y <= p.y + hh; y += 6) {
      if (!ok(p, x, y)) continue;
      if (mirror !== undefined && (!ok(this.plates[mirror], 660 - x, y) || Math.abs(660 - 2 * x) < 68)) continue;
      cand.push([x, y]);
    }
    for (let k = 0; k < n; k++) {
      let best = null, bs = -Infinity;
      for (const [x, y] of cand) {
        let md = 400;
        for (const q of this.pts) md = Math.min(md, Math.hypot(q.x - x, q.y - y));
        if (mirror !== undefined) { md = Math.min(md, Math.abs(660 - 2 * x)); for (const q of this.pts) md = Math.min(md, Math.hypot(q.x - 660 + x, q.y - y)); }
        if (md < 68) continue;
        const sc = Math.min(md, 130) + Math.hypot(x - p.x, y - p.y) * 0.05;   // разнести по детали, ближе к краям
        if (sc > bs) { bs = sc; best = [x, y]; }
      }
      if (!best) {
        // наклонённые засовы ломают симметрию: без пары — по отдельности на каждую сторону; без «накрыт/открыт» — куда влезет
        if (mirror !== undefined) { const r = n - k; return k + Math.min(this.auto(id, r, { cover }), this.auto(mirror, r, { cover })); }
        if (cover !== undefined) return k + this.auto(id, n - k);
      }
      if (!best) { if (typeof process !== 'undefined' && process.env.LAYOUT_DEBUG) console.log('auto: на детали ' + id + ' уместилось ' + k + ' из ' + n); return k; }
      this.screw(id, best[0], best[1]);
      if (mirror !== undefined) this.screw(mirror, 660 - best[0], best[1]);
    }
    return n;
  }
  // винтиков должно быть кратно 3 (по капсуле на цвет): добить на самые крупные куски, иначе убрать лишние с конца
  fix3() {
    const tiles = this.plates.map((p, i) => i).filter(i => this.plates[i].kind === 'tile').sort((a, b) => this.plates[b].w * this.plates[b].h - this.plates[a].w * this.plates[a].h);
    for (const i of tiles) { if (this.screws.length % 3 === 0) break; this.auto(i, 1); }
    while (this.screws.length % 3) { this.screws.pop(); this.pts.pop(); }
    return this;
  }
  // растянуть готовую дверь от центра доски (kx, ky) и сдвинуть (dx, dy) — чтобы заполнить поле (BUGS 34).
  // Куски двери растягиваются точно; планки и засовы — в длину (толщина и диски — по меньшему растяжению).
  fit({ kx = 1, ky = 1, dx = 0, dy = 0 } = {}) {
    if (kx === 1 && ky === 1 && !dx && !dy) return this;
    const T = (x, y) => [330 + (x - 330) * kx + dx, 440 + (y - 440) * ky + dy];
    const toW = (p, lx, ly) => { const c = Math.cos(p.angle), s = Math.sin(p.angle); return [p.x + c * lx - s * ly, p.y + s * lx + c * ly]; };
    const toL = (p, x, y) => { const c = Math.cos(p.angle), s = Math.sin(p.angle), ux = x - p.x, uy = y - p.y; return [c * ux + s * uy, -s * ux + c * uy]; };
    // винты — в мировых точках по старым деталям, после растяжки обратно в локальные
    const k = Math.min(kx, ky);   // толщина планок и радиус дисков — по меньшему растяжению, чтобы винты под ними не вылезали
    const pw = this.screws.map(sc => { const at = T(...toW(this.plates[sc.plate], sc.lx, sc.ly)); return { at, pins: sc.pins.map(() => at) }; });
    for (const p of this.plates) {
      const c = Math.cos(p.angle), s = Math.sin(p.angle);
      const parts = p.parts.map(q => {
        if (q.poly) return { ...q, poly: q.poly.map(([lx, ly]) => toW(p, lx, ly)).map(([x, y]) => T(x, y)) };
        const ctr = T(...toW(p, q.x, q.y));
        if (Math.abs(q.w - q.h) < 1e-6) return { ...q, ctr, w: q.w * k, h: q.h * k, r: q.r * k };
        const along = q.w > q.h, phi = p.angle + (q.a || 0) + (along ? 0 : Math.PI / 2), core = Math.abs(q.w - q.h) / 2;
        const vx = Math.cos(phi) * core * kx, vy = Math.sin(phi) * core * ky, t = Math.min(q.w, q.h) * k;
        const L = 2 * Math.hypot(vx, vy) + t, phi2 = Math.atan2(vy, vx);
        return { ...q, ctr, phi2: along ? phi2 : phi2 - Math.PI / 2, w: along ? L : t, h: along ? t : L, r: q.r * k };
      });
      const w = p.w * Math.hypot(kx * c, ky * s), h = p.h * Math.hypot(kx * s, ky * c);
      [p.x, p.y] = T(p.x, p.y);
      p.angle = Math.atan2(ky * s, kx * c); p.w = w; p.h = h;
      p.parts = parts.map(q => {
        if (q.poly) return { ...q, poly: orient(q.poly.map(([x, y]) => toL(p, x, y))) };
        const [x, y] = toL(p, ...q.ctr), r = { ...q, x, y };
        if (q.phi2 !== undefined) r.a = q.phi2 - p.angle;
        delete r.ctr; delete r.phi2; return r;
      });
    }
    this.screws.forEach((sc, i) => {
      [sc.lx, sc.ly] = toL(this.plates[sc.plate], ...pw[i].at);
      sc.pins.forEach((q, j) => { [q.lx, q.ly] = toL(this.plates[q.plate], ...pw[i].pins[j]); });
    });
    this.pts = pw.map(({ at: [x, y] }) => ({ x, y }));
    return this;
  }
  // пара: деталь слева и её зеркальная копия справа
  mirror(fn) { fn(1); fn(-1); }
}
const MX = (s, x) => s > 0 ? x : 660 - x;   // зеркало по вертикали доски

// 0. Учебная калитка: две створки-половинки арки и один засов поперёк шва — только основа: тап, капсула, засов
function door0() {
  const d = new Door();
  const half = {};
  d.mirror(s => {
    const cx = s > 0 ? 325 : 335;
    half[s] = d.piece([[MX(s, 100), 820], ...arc(cx, 300, 225, s > 0 ? 180 : 360, 270, 12), [cx, 820]]);   // дуга сама начинается в (100, 300): повтор точки давал NaN в polyDist
  });
  const L = d.latch(470, 150, 510);
  d.mirror(s => {
    d.screw(half[s], MX(s, 185), 260); d.screw(half[s], MX(s, 185), 700);
    d.screw(L, MX(s, 200), 470);
  });
  return d;
}

// 1. Канализационный люк (глава 1 — трущобы и канализация): круглая крышка из четырёх четвертей,
//    засов поперёк шва и ручка-стойка на стыке (как раньше у арки — баланс тот же, 12 винтиков)
function door1() {
  const d = new Door();
  const C = [330, 430], R = 290;
  const Q = {};
  // четверти повёрнуты на 45°: швы по диагонали (×), а не крестом — половина двери не повторяет контур фигуры и не открывает ручку
  for (const [k, a0, ox, oy] of [['t', 225, 0, -6], ['r', 315, 6, 0], ['b', 45, 0, 6], ['l', 135, -6, 0]]) {
    Q[k] = d.piece([[C[0] + ox, C[1] + oy], ...arc(C[0] + ox, C[1] + oy, R, a0, a0 + 90, 12)], 'hatch');   // щели между четвертями
  }
  const L = d.latch(430);
  const post = d.strap([[330, 430], [330, 690]]);
  d.screw(Q.t, 270, 260); d.screw(Q.t, 390, 260);
  d.screw(Q.b, 230, 600); d.screw(Q.b, 430, 600);
  d.mirror(s => {
    const w = s > 0 ? Q.l : Q.r;
    d.screw(w, MX(s, 170), 350); d.screw(w, MX(s, 170), 510);
    d.screw(L, MX(s, 130), 430);
  });
  d.screw(post, 330, 430, [L]);
  d.screw(post, 330, 680);
  return d;
}

// 2. Двустворчатая дверь с фронтоном: створки разрезаны наискось, засов с двумя
//    рычагами-«ногами» (как скобы) и стойка по шву — всё на общих винтах
function door2() {
  const d = new Door();
  const P = {};
  P.ped = d.piece([[60, 230], [330, 60], [600, 230]], 'roof');
  d.mirror(s => {
    const cx = s > 0 ? 325 : 335;
    P['u' + s] = d.piece([[MX(s, 60), 240], [cx, 240], [cx, 480], [MX(s, 60), 560]]);
    P['l' + s] = d.piece([[MX(s, 60), 570], [cx, 490], [cx, 838], [MX(s, 60), 838]]);
  });
  const L = d.latch(520, 70, 590);
  const post = d.strap([[330, 300], [330, 520]]);
  const leg = {};
  d.mirror(s => { leg[s] = d.strap([[MX(s, 215), 520], [MX(s, 150), 700]]); });
  d.mirror(s => {
    d.screw(P.ped, MX(s, 190), 200);
    d.screw(P['u' + s], MX(s, 130), 320); d.screw(P['u' + s], MX(s, 245), 420);
    d.screw(P['l' + s], MX(s, 190), 640);            // под ногой засова
    d.screw(P['l' + s], MX(s, 115), 800);
    d.screw(L, MX(s, 110), 520);
    d.screw(leg[s], MX(s, 215), 520, [L]);
    d.screw(leg[s], MX(s, 150), 700);
  });
  d.screw(post, 330, 520, [L]);
  d.screw(post, 330, 310);
  return d;
}

// 3. Клетка крыса: контур — морда крысы (два уха, голова из двух половин, нос-морда снизу).
//    Два засова связаны: стойка держит верхний засов, нос-шайба — стойку и нижний засов одним винтом;
//    усы-скобы держат нижний засов и щёки, скобы ушей — уши и голову. Открывается цепочкой сверху вниз.
function door3() {
  const d = new Door();
  // морда шире на четверть (было тесно в центре): все x растянуты от середины, уши вынесены к краям
  const K = 1.25, X = x => 330 + (x - 330) * K, W = pts => pts.map(([x, y]) => [X(x), y]);
  const XM = (s, x) => X(MX(s, x));
  const ear = {}, head = {}, brace = {}, wh = {};
  d.mirror(s => { ear[s] = d.piece(arc(MX(s, 115), 160, 105, 0, 360, 20).slice(0, -1), 'ear'); });
  d.mirror(s => {
    head[s] = d.piece(W(s > 0 ? [[326, 620], [190, 620], ...arc(326, 440, 225, 127, 270, 14)]
      : [[334, 620], [470, 620], ...arc(334, 440, 225, 53, -90, 14)]));
  });
  const muzzle = d.piece(W([[200, 628], [460, 628], [425, 770], [370, 836], [290, 836], [235, 770]]), 'muzzle');
  // накладки на морде под нижним засовом: засов держит и их, под каждой — винтик морды
  const cheek = {};
  d.mirror(s => { cheek[s] = d.strap([[XM(s, 278), 640], [XM(s, 278), 800]]); });
  const LA = d.latch(445, X(150), X(510)), LB = d.latch(624, X(215), X(445));
  const post = d.strap([[330, 445], [330, 624]]);
  d.mirror(s => { brace[s] = d.strap([[MX(s, 115), 160], [XM(s, 245), 335]]); });
  d.mirror(s => { wh[s] = d.strap([[XM(s, 225), 624], [XM(s, 155), 535]], 'bar', 68); });
  const nose = d.add('bar', 330, 624, 130, 130, [{ x: 0, y: 0, w: 130, h: 130, r: 65, a: 0 }], { shape: 'disc' });
  // очки-гогглы на верхнем засове (эскиз «Морда крыса»): держат засов
  const gog = {};
  d.mirror(s => { gog[s] = disc(d, MX(s, 232), 445, 56); });
  d.screw(post, 330, 445, [LA]);
  d.screw(nose, 330, 624, [post, LB]);
  d.mirror(s => {
    d.screw(gog[s], MX(s, 232), 445, [LA]);
    d.screw(brace[s], MX(s, 115), 160, [ear[s]]);
    d.screw(brace[s], XM(s, 245), 335, [head[s]]);
    d.screw(wh[s], XM(s, 225), 624, [LB]);
    d.screw(wh[s], XM(s, 155), 535, [head[s]]);
  });
  d.auto(ear[1], 1, { mirror: ear[-1] });
  d.screw(post, 330, 518);
  d.auto(head[1], 1, { cover: true, mirror: head[-1] });   // под засовом и скобами — открываются по цепочке
  d.auto(head[1], 2, { mirror: head[-1] });
  d.mirror(s => { d.screw(cheek[s], XM(s, 278), 715); d.screw(cheek[s], XM(s, 278), 795); d.screw(muzzle, XM(s, 278), 770); });   // средний — под накладкой
  d.auto(muzzle, 1, { mirror: muzzle });
  d.auto(muzzle, 1);
  return d;
}

// ---------- Глава 2: робозавод (техника, электричество, роботы) ----------

// 4a. Лампочка (вводная дверь главы 2 «техника и электричество», ржавые винтики): колба из четырёх
//     четвертей и цоколь из трёх колец; засов по шву колбы, нить накаливания — зигзаг на засове
//     (держит его двумя концами и накрывает по винту верхних четвертей)
function doorR() {
  const d = new Door();
  const C = [330, 330], R = 270, aN = 180 - Math.acos(130 / R) * 180 / Math.PI;   // угол, где колба переходит в горлышко x = 200
  const P = {};
  d.mirror(s => {
    const cx = s > 0 ? 325 : 335;
    P['u' + s] = d.piece([[MX(s, 60), 325], ...arc(cx, 330, R - 5, s > 0 ? 180 : 360, 270, 12).slice(1), [cx, 325]]);
    const lo = arc(C[0], C[1], R, s > 0 ? 180 : 0, s > 0 ? aN : 180 - aN, 8);   // до горлышка x = 200 (слева) и 460 (справа)
    P['l' + s] = d.piece([[cx, 335], [MX(s, 60), 335], ...lo.slice(1), [MX(s, 200), 590], [cx, 590]]);
  });
  const band = [
    d.piece([[200, 598], [460, 598], [460, 668], [200, 668]], 'band'),
    d.piece([[210, 676], [450, 676], [440, 746], [220, 746]], 'band'),
    d.piece([[230, 754], [430, 754], [395, 840], [265, 840]], 'band'),
  ];
  const L = d.latch(330, 110, 550, -9);   // засов наискось по колбе
  const f0 = d.onX(L, 245), f1 = d.onX(L, 415);
  const fil = d.strap([f0, [288, 190], [330, 300], [372, 190], f1], 'bar', 66);   // нить накаливания
  d.screw(fil, ...f0, [L]); d.screw(fil, ...f1, [L]);
  d.screw(fil, 288, 195); d.screw(fil, 372, 195);
  d.mirror(s => d.screw(L, ...d.onX(L, MX(s, 145))));
  d.auto(P.u1, 1, { cover: true, mirror: P['u-1'] });    // под нитью
  d.auto(P.u1, 1, { cover: false, mirror: P['u-1'] });
  d.auto(P.l1, 2, { cover: false, mirror: P['l-1'] });
  d.auto(band[0], 1); d.auto(band[0], 1, { mirror: band[0] });
  d.auto(band[1], 1, { mirror: band[1] }); d.auto(band[2], 1, { mirror: band[2] });
  return d;
}

// 4. Голова робота (глава 2 — техника, роботы): антенна-колпак, лоб, две щеки и челюсть-решётка.
//    Засов — «бровь» поперёк лица; глаза-окуляры прикручены к брови и держат её; антенна держит лоб и
//    провод к левому глазу; рот — две планки-решётки накрывают челюсть, их держит болт-подбородок.
//    Порядок: антенна → провод → глаза → бровь (засов) → щёки; подбородок → решётки → челюсть.
function door4() {
  const Y = y => Math.round(445 + (y - 445) * 0.86);   // голова ниже ростом: не заходит на полосы сверху и снизу
  const d = new Door();
  const dome = d.piece([[250, Y(120)], ...arc(330, Y(120), 80, 180, 360, 10).slice(1, -1), [410, Y(120)]], 'dome');
  const brow = d.piece([[90, Y(135)], [570, Y(135)], [590, Y(300)], [70, Y(300)]], 'brow');
  const P = {};
  d.mirror(s => {
    const cx = s > 0 ? 325 : 335;
    P[s] = d.piece([[MX(s, 70), Y(310)], [cx, Y(310)], [cx, Y(610)], [MX(s, 110), Y(610)], [MX(s, 70), Y(570)]]);
  });
  const jaw = d.piece([[110, Y(620)], [550, Y(620)], [500, Y(850)], [160, Y(850)]], 'jaw');
  const L = d.latch(Y(330), 80, 580);
  const eye = {};
  d.mirror(s => { eye[s] = d.add('bar', MX(s, 205), Y(385), 176, 176, [{ x: 0, y: 0, w: 176, h: 176, r: 88, a: 0 }], { shape: 'disc' }); });
  const wire = d.strap([[330, Y(70)], [330, Y(200)], [262, Y(262)]], 'bar', 66);
  const grill = [d.strap([[180, Y(700)], [480, Y(700)]], 'bar', 66), d.strap([[200, Y(790)], [460, Y(790)]], 'bar', 66)];
  const chin = d.strap([[330, Y(680)], [330, Y(815)]], 'bar', 66);
  d.mirror(s => { d.screw(eye[s], MX(s, 205), Y(330), [L]); d.screw(eye[s], MX(s, 205), Y(440)); });
  d.screw(wire, 330, Y(78), [dome]); d.screw(wire, 330, Y(190), [brow]); d.screw(wire, 268, Y(258));
  d.screw(chin, 330, Y(700), [grill[0]]); d.screw(chin, 330, Y(790), [grill[1]]);
  d.mirror(s => { d.screw(grill[0], MX(s, 188), Y(700)); d.screw(L, MX(s, 90), Y(330)); });
  d.auto(P[1], 1, { cover: true, mirror: P[-1] });       // под глазами
  d.auto(P[1], 1, { cover: false, mirror: P[-1] });
  d.auto(brow, 1, { cover: false, mirror: brow });
  d.auto(jaw, 1, { cover: true, mirror: jaw });          // под решёткой
  return d;
}

// 5. Котельный люк (крупнее, на всю доску): шестигранник из шести клиньев, труба сверху и топка снизу.
//    Два засова; вентиль в центре держит три спицы, а спицы концами держат засовы: левая нижняя — нижний,
//    левая верхняя — верхний. Открывается цепочкой: вентиль → спицы → засовы → клинья. Трубы-коленья держат трубу.
function door5() {
  const d = new Door();
  const C = [330, 450], R = 318, R0 = 70;
  const at = (deg, r, o = C) => [o[0] + Math.cos(deg * Math.PI / 180) * r, o[1] + Math.sin(deg * Math.PI / 180) * r];
  const chimney = d.piece([[220, 145], [250, 46], [410, 46], [440, 145]], 'chimney');
  const fire = d.piece([[170, 772], [490, 772], [550, 844], [110, 844]], 'sill');
  const W = [];
  for (let k = 0; k < 6; k++) {
    const a0 = k * 60 - 90, a1 = a0 + 60, m = a0 + 30;
    const o = at(m, 6);   // щель между клиньями
    W.push(d.piece([at(a0, R, o), at(a1, R, o), at(a1, R0, o), at(a0, R0, o)]));
  }
  const yU = C[1] - 205 * Math.sin(Math.PI / 3), yD = C[1] + 205 * Math.sin(Math.PI / 3);   // засовы там, где кончаются спицы 240° и 120°
  const LU = d.latch(yU, 120, 540, 9, at(240, 205)[0]), LD = d.latch(yD, 210, 450, -12, at(120, 205)[0]);   // засовы клином
  const spokes = [];
  for (const m of [0, 120, 240]) spokes.push(d.strap([at(m, 60), at(m, 205)]));
  const hub = d.add('bar', C[0], C[1], 170, 170, [{ x: 0, y: 0, w: 170, h: 170, r: 85, a: 0 }], { shape: 'disc' });
  const pipe = {};
  d.mirror(s => { pipe[s] = d.strap([[MX(s, 262), 118], [MX(s, 60), 150], [MX(s, 60), 250]], 'bar', 66); });
  // кронштейны: топка подвешена к нижним клиньям люка (пользователь: топка выглядела отдельно)
  const leg = {};
  d.mirror(s => { leg[s] = d.strap([[MX(s, 205), 800], [MX(s, 262), 700]]); });
  d.screw(chimney, 330, 78);
  d.screw(fire, 330, 812);
  d.mirror(s => { d.screw(leg[s], MX(s, 205), 800, [fire]); d.screw(leg[s], MX(s, 262), 700, [W[s > 0 ? 3 : 2]]); });
  [0, 120, 240].forEach((m, i) => {
    d.screw(spokes[i], ...at(m, 205), m === 120 ? [LD] : m === 240 ? [LU] : []);
    d.screw(hub, ...at(m, 48), [spokes[i]]);
  });
  d.mirror(s => {
    d.screw(LU, ...d.onX(LU, MX(s, 145)));
    d.screw(pipe[s], MX(s, 262), 118, [chimney]);
    d.screw(pipe[s], MX(s, 60), 240);
  });
  d.screw(LD, ...d.onX(LD, 330)); d.screw(LD, ...d.onX(LD, 430));
  for (const k of [1, 3, 5]) d.auto(W[k], 1, { cover: true });   // клинья под спицами
  for (let k = 0; k < 6; k++) d.auto(W[k], 2, { cover: false });
  d.auto(W[0], 1, { cover: false }); d.auto(W[4], 1, { cover: false });
  return d;
}

// 6. Клетка стража — шлем во всю доску: купол из двух половин с гребнем по шву, лицевые пластины, внизу наплечники.
//    Забрало — верхний засов, его концы держат шарниры у висков. Решётка рта из четырёх прутьев: сверху прут
//    прикручен к лицу, снизу — к челюсти (нижний засов, наискось). Порядок: гребень, шарниры, прутья → засовы → пластины.
function door6() {
  const d = new Door();
  const dome = {}, face = {}, sh = {};
  d.mirror(s => {
    const cx = s > 0 ? 326 : 334;
    // ближе к силуэту стража: круглый наплечник, шея, купол головы; торс сужается к поясу; внизу — сапоги
    const pad = arc(112, 266, 70, 95, 290, 10).map(([x, y]) => [MX(s, x), y]);
    const head = arc(330, 185, 118, 205, 268, 6).map(([x, y]) => [MX(s, x), y]);
    dome[s] = d.piece([[cx, 332], ...pad, [MX(s, 178), 214], ...head, [cx, 66]], 'dome');
    face[s] = d.piece([[MX(s, 84), 342], [cx, 342], [cx, 722], [MX(s, 178), 722], [MX(s, 148), 640], [MX(s, 104), 560], [MX(s, 86), 450]], 'face');
    sh[s] = d.piece([[MX(s, 40), 818], [MX(s, 46), 780], [MX(s, 88), 750], [MX(s, 200), 740], [MX(s, 248), 772], [MX(s, 260), 818]], 'shoulder');
  });
  const crest = d.strap([[330, 84], [330, 300]], 'bar', 72);
  const L1 = d.latch(405, 78, 582), L2 = d.latch(668, 125, 535, 6);
  const hinge = {}, bars = [];
  d.mirror(s => { hinge[s] = disc(d, MX(s, 96), 405, 46); });
  // две крестовины на нижнем засове (было 4 прямых прута подряд — пользователь: скучно, #49)
  for (const [x0, x1] of [[190, 290], [290, 190], [470, 370], [370, 470]]) bars.push({ x0, x1, id: d.strap([[x0, 482], d.onX(L2, x1)], 'bar', 58) });
  // связки-голени: от нижнего винтика крайнего прута к сапогу — ноги не висят в воздухе
  const shin = {}, foot = {};
  d.mirror(s => {
    const a = d.onX(L2, MX(s, 190)), b = [MX(s, 150), 780];   // конец планки — у винтика в сапоге, без выступа вниз
    shin[s] = d.strap([a, b], 'bar', 62);
    d.plates[shin[s]].z = d.plates[L2].z - 0.5;   // голень выходит из-под засова, верх держит винтик прута
    foot[s] = b;   // винтик голени — в сапоге
  });
  d.screw(crest, 330, 110); d.screw(crest, 330, 278);
  d.mirror(s => {
    d.screw(hinge[s], MX(s, 96), 405, [L1]);
    d.screw(L1, ...d.onX(L1, MX(s, 215)));
  });
  for (const b of bars) { const sd = b.x0 < 330 ? 1 : -1, edge = b.x1 === 190 || b.x1 === 470; d.screw(b.id, b.x0, 482, [face[sd]]); d.screw(b.id, ...d.onX(L2, b.x1), edge ? [L2, shin[sd]] : [L2]); }
  d.mirror(s => d.screw(shin[s], ...foot[s], [sh[s]]));
  d.auto(dome[1], 1, { cover: true, mirror: dome[-1] });   // под гребнем
  d.auto(dome[1], 2, { cover: false, mirror: dome[-1] });
  d.auto(face[1], 1, { cover: true, mirror: face[-1] });   // под прутьями и забралом
  d.auto(face[1], 1, { cover: false, mirror: face[-1] });
  return d;
}

// ---------- Глава 3: ледяной цех ----------

// 6a. Снежинка (вводная дверь главы 3, ледяные винтики): за снежинкой — ледяной шестиугольник из шести клиньев
//     (задники), в центре шестигранник, шесть лучей (вертикальные длиннее). Два засова крест-накрест вдоль косых
//     лучей, ступица держит оба. Веточки-«галочки» на двух косых лучах держат соседние клинья.
//     Порядок: веточки, ступица → засовы → лучи, шестигранник → клинья.
function doorF() {
  const d = new Door();
  const C = [330, 440];
  const at = (deg, r) => [C[0] + Math.cos(deg * Math.PI / 180) * r, C[1] + Math.sin(deg * Math.PI / 180) * r];
  const ARMS = [-90, -30, 30, 90, 150, 210];
  const wedge = {};
  for (const a of [-120, -60, 0, 60, 120, 180]) wedge[a] = d.piece([at(a - 29, 154), at(a + 29, 154), at(a + 29, 300), at(a - 29, 300)], 'ice');
  const hex = d.piece(ARMS.map(a => at(a, 150)), 'hex');
  const arm = {};
  for (const a of ARMS) {
    const len = a === -90 || a === 90 ? 398 : 330;
    const u = [Math.cos(a * Math.PI / 180), Math.sin(a * Math.PI / 180)], n = [-u[1], u[0]], w = 58;
    const P = (r, k) => [C[0] + u[0] * r + n[0] * k, C[1] + u[1] * r + n[1] * k];
    arm[a] = d.piece([P(140, -w), P(len - 60, -w), P(len, 0), P(len - 60, w), P(140, w)], 'ray');
  }
  const L1 = d.latch(440, 120, 540, 30), L2 = d.latch(440, 120, 540, -30);
  const hub = disc(d, 330, 440, 48);
  d.screw(hub, 330, 440, [L1, L2]);
  for (const a of [-30, 150]) {
    const u = [Math.cos(a * Math.PI / 180), Math.sin(a * Math.PI / 180)], n = [-u[1], u[0]];
    const r0 = a === -90 || a === 90 ? 236 : 214, P = (r, k) => [C[0] + u[0] * r + n[0] * k, C[1] + u[1] * r + n[1] * k];
    const tw = d.strap([P(r0 - 44, -70), P(r0, 0), P(r0 - 44, 70)], 'bar', 62);
    d.screw(tw, ...P(r0 - 44, -70), [wedge[a - 30]]); d.screw(tw, ...P(r0 - 44, 70), [wedge[a + 30 > 180 ? a + 30 - 360 : a + 30]]);
  }
  d.mirror(s => { d.screw(L1, ...d.onX(L1, MX(s, 150))); });
  d.screw(arm[30], ...at(30, 250)); d.screw(arm[210], ...at(210, 250)); d.screw(hex, ...at(-30, 95));   // под засовами
  for (const a of ARMS) d.auto(arm[a], 1);
  for (const a of [-90, 90]) d.auto(arm[a], 1, { cover: true });
  for (const k in wedge) d.auto(wedge[k], 1);
  d.auto(hex, 1);
  return d;
}

// 7. Кристалл: ромб-самоцвет из шести граней (верхушка, две верхние и две нижние грани, острие);
//    поясной засов, от него вверх стойка и вниз две сходящиеся распорки
function door7() {
  const d = new Door();
  // рёбра ромба: (50,400)–(330,40)–(610,400)–(330,860)
  const xl = (y) => y <= 400 ? 50 + (400 - y) * 280 / 360 : 50 + (y - 400) * 280 / 460;   // левый край на высоте y
  const top = d.piece([[xl(245), 245], [330, 45], [660 - xl(245), 245]], 'gem');
  const uL = d.piece([[52, 400], [xl(255), 255], [325, 255], [325, 395]]);
  const uR = d.piece([[335, 255], [660 - xl(255), 255], [608, 400], [335, 395]]);
  const lL = d.piece([[55, 410], [325, 410], [325, 640], [xl(640), 640]]);
  const lR = d.piece([[335, 410], [605, 410], [660 - xl(640), 640], [335, 640]]);
  const tip = d.piece([[xl(650), 650], [660 - xl(650), 650], [330, 838]], 'gem');
  const latch = d.latch(405, 100, 560, -8);   // пояс кристалла чуть наискось
  const post = d.strap([[330, 405], [330, 175]]);
  const leg = {};
  d.mirror(s => { leg[s] = d.strap([d.onX(latch, MX(s, 205)), [MX(s, 285), 640]]); });
  d.screw(post, 330, 405, [latch]); d.screw(post, 330, 185);
  d.mirror(s => { d.screw(leg[s], ...d.onX(latch, MX(s, 205)), [latch]); d.screw(leg[s], MX(s, 280), 630); });
  d.auto(lL, 1, { cover: true, mirror: lR });     // под распорками
  d.auto(uL, 3, { mirror: uR }); d.auto(lL, 3, { cover: false, mirror: lR });
  d.auto(top, 3); d.auto(tip, 3);
  d.auto(latch, 1, { mirror: latch });
  return d;
}

// 8. Ледяной колокол: купол-корпус из двух половин, обод из двух половин. Ни одного «одинокого» винтика:
//    корпус зажат верхним засовом, обод — нижним, верх корпуса держит ручка-скоба (её концы вкручены в обе
//    половины). Язык колокола — стойка от засова к засову, держит оба; шар-грузик на конце держит язык.
//    Снежинки-заклёпки прижимают концы верхнего засова, сосульки с обода — нижнего.
//    Порядок: грузик → язык; ручка; снежинки → верхний засов → корпус; сосульки → нижний засов → обод.
function door8() {
  const d = new Door();
  const B = {}, R = {};
  d.mirror(s => {
    const cx = s > 0 ? 325 : 335;
    // купол: дуга радиуса 150 от макушки до плеча, дальше бока расходятся книзу
    const dome = arc(330, 300, 150, 270, s > 0 ? 180 : 360, 10).map(([x, y]) => [x + (s > 0 ? -5 : 5), y]);
    B[s] = d.piece([[cx, 150], ...dome.slice(1), [MX(s, 168), 400], [MX(s, 140), 500], [MX(s, 95), 600], [cx, 600]]);
    R[s] = d.piece([[cx, 610], [MX(s, 85), 610], [MX(s, 52), 672], [MX(s, 85), 735], [cx, 735]], 'rim');
  });
  const L1 = d.latch(450, 160, 500), L2 = d.latch(672, 110, 550, -7);   // нижний — наискось, колокол качнулся
  const handle = d.strap([[290, 205], [290, 92], [370, 92], [370, 205]], 'bar', 66);   // скоба-ручка над куполом
  const tongue = d.strap([[330, 450], [330, 770]], 'bar', 66);
  const ball = d.add('bar', 330, 765, 100, 100, [{ x: 0, y: 0, w: 100, h: 100, r: 50, a: 0 }], { shape: 'disc' });
  const flake = {};
  d.mirror(s => { flake[s] = d.add('bar', MX(s, 200), 450, 104, 104, [{ x: 0, y: 0, w: 104, h: 104, r: 52, a: 0 }], { shape: 'disc' }); });
  const ice = {};
  d.mirror(s => { ice[s] = d.strap([d.onX(L2, MX(s, 195)), [MX(s, 195), 805]], 'bar', 66); });   // сосульки с обода держат нижний засов
  d.screw(tongue, 330, 450, [L1]); d.screw(tongue, 330, 672, [L2]);
  d.screw(ball, 330, 765, [tongue]);
  d.screw(handle, 290, 196, [B[1]]); d.screw(handle, 370, 196, [B[-1]]); d.screw(handle, 330, 92);
  d.mirror(s => { d.screw(flake[s], MX(s, 200), 450, [L1]); d.screw(ice[s], ...d.onX(L2, MX(s, 195)), [L2]); d.screw(ice[s], MX(s, 195), 790); });
  d.auto(R[1], 1, { cover: true, mirror: R[-1] });       // под нижним засовом
  d.auto(B[1], 5, { cover: false, mirror: B[-1] });
  return d;
}

// 9. Клетка голема — его голова во всю доску: три кристалла на макушке, глыба-голова из двух половин, челюсть.
//    Бровь — верхний засов, её держат кристаллы-распорки. Глаза — диски на голове (там обычно ледяные стыки).
//    Трещина-рот зигзагом связывает обе половины головы с челюстью; кулаки держат концы нижнего засова.
//    Порядок: кристаллы, глаза, трещина, кулаки → засовы → куски.
function door9() {
  const d = new Door();
  const spike = [d.piece([[175, 192], [230, 48], [285, 192]], 'crystal'), d.piece([[282, 192], [330, 22], [378, 192]], 'crystal'), d.piece([[375, 192], [430, 48], [485, 192]], 'crystal')];
  const head = {};
  d.mirror(s => { const cx = s > 0 ? 326 : 334; head[s] = d.piece([[MX(s, 130), 200], [cx, 200], [cx, 562], [MX(s, 70), 562]], 'block'); });
  const jaw = d.piece([[80, 572], [580, 572], [520, 815], [140, 815]], 'jaw');
  const LT = d.latch(300, 88, 572, -5), LB = d.latch(770, 150, 510);
  const brace = {}, eye = {}, fist = {};
  d.mirror(s => { brace[s] = d.strap([[MX(s, 230), 150], d.onX(LT, MX(s, 255))], 'bar', 62); });
  const crack = d.strap([[170, 525], [250, 600], [330, 540], [410, 600], [490, 525]], 'bar', 62);
  d.mirror(s => { eye[s] = disc(d, MX(s, 245), 405, 50); fist[s] = disc(d, MX(s, 152), 770, 54); });
  d.mirror(s => {
    d.screw(brace[s], MX(s, 230), 150, [spike[s > 0 ? 0 : 2]]); d.screw(brace[s], ...d.onX(LT, MX(s, 255)), [LT]);
    d.screw(eye[s], MX(s, 245), 405, [head[s]]);
    d.screw(crack, MX(s, 170), 525, [head[s]]); d.screw(crack, MX(s, 250), 600, [jaw]);
    d.screw(fist[s], MX(s, 152), 770, [LB]);
    d.screw(LT, ...d.onX(LT, MX(s, 125)));
  });
  d.screw(LB, 330, 770);
  d.screw(spike[1], 330, 158);
  d.auto(head[1], 2, { cover: true, mirror: head[-1] });
  d.auto(head[1], 2, { cover: false, mirror: head[-1] });
  d.auto(jaw, 1, { cover: true, mirror: jaw });
  d.auto(jaw, 2, { cover: false, mirror: jaw });
  d.auto(jaw, 1, { cover: false });
  return d;
}

// ---------- Глава 4: электростанция (искры, замки) ----------
// дуга эллипса: центр, радиусы, углы (градусы)
function arcE(cx, cy, rx, ry, a0, a1, n = 12) {
  const out = [];
  n *= Math.ceil(Math.abs(a1 - a0) / 4 / n);
  for (let i = 0; i <= n; i++) { const a = (a0 + (a1 - a0) * i / n) * Math.PI / 180; out.push([cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]); }
  return out;
}
const disc = (d, x, y, r, extra = {}) => d.add('bar', x, y, 2 * r, 2 * r, [{ x: 0, y: 0, w: 2 * r, h: 2 * r, r, a: 0 }], { shape: 'disc', ...extra });

// 10a. Катушка Тесла (вводная дверь главы 4, винтики-искры): тор-разрядник сверху (две половины), обмотка из
//      трёх колец, основание из двух половин, по бокам — две банки-конденсатора с изоляторами. Три засова:
//      верхний наискось через тор, средний через обмотку и банки, нижний наискось через основание.
//      Разряды-зигзаги соединяют изоляторы банок с тором; стержень держит все три засова и кольца;
//      кабели от нижнего засова — основание. Порядок: изоляторы → разряды; стержень и кабели → засовы → куски.
function doorT() {
  const d = new Door();
  const tor = {}, base = {}, jar = {}, ins = {}, zap = {};
  d.mirror(s => {
    tor[s] = d.piece(s > 0 ? arcE(325, 170, 262, 120, 270, 90, 14) : arcE(335, 170, 262, 120, -90, 90, 14), 'torus');
    jar[s] = d.piece([[MX(s, 40), 330], [MX(s, 158), 330], [MX(s, 158), 700], [MX(s, 40), 700]], 'jar');
  });
  const b1 = d.piece([[232, 300], [428, 300], [428, 390], [232, 390]], 'band');
  const b2 = d.piece([[222, 400], [438, 400], [438, 520], [222, 520]], 'band');
  const b3 = d.piece([[212, 530], [448, 530], [448, 622], [212, 622]], 'band');
  d.mirror(s => { const cx = s > 0 ? 325 : 335; base[s] = d.piece([[cx, 632], [MX(s, 190), 632], [MX(s, 60), 838], [cx, 838]]); });
  const LT = d.latch(170, 110, 550, -9), LM = d.latch(460, 60, 600), LB = d.latch(632, 120, 540, 9);
  const rod = d.strap([[330, 170], [330, 632]], 'bar', 66);
  const cab = {};
  d.mirror(s => { cab[s] = d.strap([d.onX(LB, MX(s, 245)), [MX(s, 150), 790]], 'bar', 66); });
  d.mirror(s => { zap[s] = d.strap([[MX(s, 99), 372], [MX(s, 72), 250], [MX(s, 150), 112]], 'bar', 64); });   // разряд: изолятор → тор
  d.mirror(s => { ins[s] = disc(d, MX(s, 99), 372, 46); });   // изолятор поверх разряда — его винт держит разряд
  d.screw(rod, 330, 170, [LT]); d.screw(rod, 330, 345, [b1]); d.screw(rod, 330, 460, [LM, b2]); d.screw(rod, 330, 565, [b3]); d.screw(rod, 330, 632, [LB]);
  d.mirror(s => {
    d.screw(LT, ...d.onX(LT, MX(s, 215)));
    d.screw(LM, MX(s, 95), 460, [jar[s]]);
    d.screw(LB, ...d.onX(LB, MX(s, 138)));
    d.screw(cab[s], ...d.onX(LB, MX(s, 245)), [LB]); d.screw(cab[s], MX(s, 156), 780, [base[s]]);
    d.screw(ins[s], MX(s, 99), 372, [jar[s], zap[s]]);
    d.screw(zap[s], MX(s, 150), 112, [tor[s]]);
  });
  const plate = d.strap([[292, 721], [368, 721]], 'bar', 62);   // скоба на основании через шов — место для ледяного винтика (#57)
  d.screw(plate, 292, 721, [base[1]]); d.screw(plate, 368, 721, [base[-1]]);
  d.auto(tor[1], 2, { cover: false, mirror: tor[-1] });
  d.auto(tor[1], 1, { cover: true, mirror: tor[-1] });
  d.auto(jar[1], 2, { cover: false, mirror: jar[-1] });
  d.auto(jar[1], 1, { cover: true, mirror: jar[-1] });
  d.auto(base[1], 1, { cover: false, mirror: base[-1] });
  d.auto(base[1], 1, { cover: true, mirror: base[-1] });
  d.auto(b2, 1, { cover: false, mirror: b2 });
  return d;
}

// 10b. Знак «Высокое напряжение» (вводит замки): треугольник из верхушки и трёх рядов по две половины.
//      Засовы на швах рядов; молния-зигзаг держит верхушку и оба засова; изоляторы держат концы верхнего засова.
//      Порядок: молния, изоляторы → засовы → ряды.
function doorW() {
  const d = new Door();
  const xl = y => 330 - 308 * (y - 44) / 756;            // левый край знака на высоте y
  const top = d.piece([[330, 44], [xl(392), 392], [660 - xl(392), 392]], 'sign');
  const R = {};
  for (const [k, y0, y1] of [[2, 402, 600], [3, 610, 800]]) d.mirror(s => {
    const cx = s > 0 ? 325 : 335;
    R[k + '' + s] = d.piece([[MX(s, xl(y0)), y0], [cx, y0], [cx, y1], [MX(s, xl(y1)), y1]]);
  });
  const L1 = d.latch(397, 200, 460), L2 = d.latch(605, 130, 530, -9, 316);   // нижний — наискось
  const bolt = d.strap([[360, 165], [290, 397], [388, 410], [312, 605]], 'bar', 70);
  const ins = {}, arcS = {};
  d.mirror(s => { ins[s] = disc(d, MX(s, 204), 397, 50); });
  d.mirror(s => { arcS[s] = d.strap([d.onX(L2, MX(s, 236)), [MX(s, 160), 772]], 'bar', 64); });
  d.screw(bolt, 354, 190, [top]); d.screw(bolt, 296, 397, [L1]); d.screw(bolt, 362, 488); d.screw(bolt, 316, 598, [L2]);
  d.mirror(s => {
    d.screw(ins[s], MX(s, 204), 397, [L1]); d.screw(L2, ...d.onX(L2, MX(s, 150)));
    d.screw(arcS[s], ...d.onX(L2, MX(s, 236)), [L2]); d.screw(arcS[s], MX(s, 165), 762, [R['3' + s]]);
  });
  d.auto(top, 1, { cover: true });                     // под молнией
  d.auto(top, 1, { cover: false });
  d.auto(R['21'], 2, { cover: false, mirror: R['2-1'] });
  d.auto(R['31'], 3, { cover: false, mirror: R['3-1'] });
  d.auto(R['21'], 1, { cover: true, mirror: R['2-1'] });
  d.auto(R['31'], 1, { cover: true, mirror: R['3-1'] });
  return d;
}

// 10c. Опора ЛЭП: громоотвод, ствол из трёх секций по две половины, три траверсы-засова; на концах двух
//      верхних — гирлянды изоляторов. Между верхними траверсами — решётка крест-накрест со ступицей,
//      ниже — раскосы «ёлочкой» от средней траверсы к нижней. Порядок: ступица → решётка, громоотвод,
//      гирлянды, раскосы → траверсы сверху вниз → секции.
function doorP() {
  const d = new Door();
  const hw = y => 92 + (y - 175) * 0.3;                 // полуширина ствола на высоте y
  const peak = d.piece([[330, 44], [244, 194], [416, 194]], 'peak');
  const S = {};
  for (const [k, y0, y1] of [[1, 202, 400], [2, 410, 620], [3, 630, 838]]) d.mirror(s => {
    const cx = s > 0 ? 325 : 335;
    S[k + '' + s] = d.piece([[MX(s, 330 - hw(y0)), y0], [cx, y0], [cx, y1], [MX(s, 330 - hw(y1)), y1]]);
  });
  const L1 = d.latch(262, 75, 585), L2 = d.latch(515, 60, 600), L3 = d.latch(760, 100, 560, 7);   // нижняя траверса покосилась
  const rod = d.strap([[330, 112], [330, 262]], 'bar', 64);
  const br = {};
  d.mirror(s => { br[s] = d.strap([[MX(s, 244), 506], d.onX(L3, MX(s, 162))], 'bar', 64); });   // ниже решётки: её концы держат и раскосы
  const xa = d.strap([[236, 262], [424, 515]], 'bar', 64), xb = d.strap([[424, 262], [236, 515]], 'bar', 64);
  const hub = disc(d, 330, 388, 40);
  const gar = {};
  d.mirror(s => {
    gar['a' + s] = d.strap([[MX(s, 75), 262], [MX(s, 75), 358]], 'bar', 64);
    gar['b' + s] = d.strap([[MX(s, 62), 515], [MX(s, 62), 611]], 'bar', 64);
  });
  d.screw(rod, 330, 150, [peak]); d.screw(rod, 330, 255, [L1]);
  d.screw(hub, 330, 388, [xa, xb]); d.screw(L2, 330, 515);
  d.screw(xa, 244, 272, [L1]); d.screw(xa, 284, 326, [S['11']]); d.screw(xa, 416, 506, [L2, br[-1]]);
  d.screw(xb, 416, 272, [L1]); d.screw(xb, 376, 326, [S['1-1']]); d.screw(xb, 244, 506, [L2, br[1]]);
  d.mirror(s => {
    d.screw(gar['a' + s], MX(s, 75), 262, [L1]); d.screw(gar['a' + s], MX(s, 75), 350);
    d.screw(gar['b' + s], MX(s, 62), 515, [L2]); d.screw(gar['b' + s], MX(s, 62), 603);
    { const B = d.onX(L3, MX(s, 162)), t = (587 - 506) / (B[1] - 506); d.screw(br[s], MX(s, 244) + (B[0] - MX(s, 244)) * t, 587, [S['2' + s]]); }   // точка на раскосе d.screw(br[s], ...d.onX(L3, MX(s, 162)), [L3]);
    d.screw(L3, ...d.onX(L3, MX(s, 92)));
  });
  d.auto(S['11'], 1, { cover: false, mirror: S['1-1'] });
  d.auto(S['31'], 1, { cover: false, mirror: S['3-1'] });
  d.auto(S['31'], 1, { cover: true, mirror: S['3-1'] });   // под нижней траверсой
  return d;
}

// 10d. Клетка паука — паутина на всю доску: восемь секторов-клиньев (эллипсом, до полос сверху и снизу), три
//      засова (лапы паука держат верхний и нижний), кольцо паутины, а поверх — сам паук: брюшко и восемь лап.
//      Брюшко держит все лапы и средний засов; лапы коленями прижимают кольцо, крайние лапы ступнями держат
//      верхний и нижний засовы, средние — сектора; коконы висят на концах среднего засова.
//      Порядок: брюшко → лапы, коконы → кольцо → засовы → сектора.
function doorS() {
  const d = new Door();
  const C = [330, 440], R = 314, KY = 1.24;
  const at = (deg, r) => [C[0] + Math.cos(deg * Math.PI / 180) * r, C[1] + Math.sin(deg * Math.PI / 180) * r * KY];
  // край паутины — скруглённый квадрат, а не эллипс: куски заходят в углы поля (BUGS 34)
  const sq = (v, n = 2.8) => Math.sign(v) * Math.abs(v) ** (2 / n);
  const atRim = deg => { const a = deg * Math.PI / 180; return [C[0] + sq(Math.cos(a)) * R, C[1] + sq(Math.sin(a)) * R * KY]; };
  const W = [];
  for (let k = 0; k < 8; k++) {
    const a0 = k * 45 - 112.5, m = a0 + 22.5, o = at(m, 6);
    const rim = []; for (let i = 0; i <= 16; i++) rim.push(atRim(a0 + 45 * i / 16));
    W.push(d.piece([o, ...rim.map(([x, y]) => [x + o[0] - C[0], y + o[1] - C[1]])], 'web'));
  }
  const sector = deg => W[Math.floor((((deg + 112.5) % 360) + 360) % 360 / 45)];
  const LEGS = [[-60, -38], [-25, -14], [25, 14], [60, 38]];   // угол колена, угол ступни (от горизонтали к боку)
  const yT = at(-38, 272)[1], yB = at(38, 272)[1];             // крайние ступни стоят на верхнем и нижнем засовах
  const LT = d.latch(yT, 100, 560), LM = d.latch(440, 60, 600), LB = d.latch(yB, 100, 560);
  const ring = []; for (let k = 0; k <= 12; k++) ring.push(at(k * 30 - 90, 168));
  const rIn = d.strap(ring, 'bar', 62);
  const coc = {};
  d.mirror(s => { coc[s] = disc(d, MX(s, 150), 440, 42); });   // коконы на среднем засове
  // лапы: от брюшка через колено (на кольце) к ступне
  const legs = [];
  d.mirror(s => {
    for (const [ak, af] of LEGS) {
      const dk = s > 0 ? 180 - ak : ak, df = s > 0 ? 180 - af : af;
      const knee = at(dk, 168), foot = at(df, 272);
      legs.push({ id: d.strap([C, knee, foot], 'bar', 62), knee, foot, df, hold: af === -38 ? LT : af === 38 ? LB : null });
    }
  });
  const body = disc(d, 330, 440, 74);
  d.screw(body, 330, 440, [...legs.map(l => l.id), LM]);
  for (const l of legs) { d.screw(l.id, ...l.knee, [rIn]); d.screw(l.id, ...l.foot, [l.hold ?? sector(l.df)]); }
  d.mirror(s => d.screw(coc[s], MX(s, 150), 440, [LM]));
  for (const k of [0, 4]) d.auto(W[k], 2, { cover: false });
  for (const k of [1, 2, 3]) d.auto(W[k], 1, { cover: false, mirror: W[8 - k] });
  for (const k of [0, 4]) d.auto(W[k], 1, { cover: true });
  return d;
}

// ---------- Глава 5: башня Часовщика (магниты и всё вместе) ----------

// 11a. Подъёмный мост (вводная дверь главы 5, цепные винтики): две башни по бокам (по два куска), ворота из двух
//      створок с аркой, мост внизу из двух половин. Створки перечёркнуты крест-накрест двумя засовами, третий
//      засов — поперёк низа ворот. Ступица держит перекрестье; цепи моста идут по башням от зубцов до моста
//      и держат оба куска башни и мост; верёвки держат нижний засов и мост.
//      Порядок: ступица → косые засовы → створки; цепи, верёвки → нижний засов → башни, мост.
function doorM() {
  const d = new Door();
  const T = {}, G = {}, Br = {};
  d.mirror(s => {
    const cx = s > 0 ? 325 : 335;
    T['u' + s] = d.piece([[MX(s, 36), 450], [MX(s, 36), 70], [MX(s, 72), 70], [MX(s, 72), 104], [MX(s, 108), 104], [MX(s, 108), 70], [MX(s, 168), 70], [MX(s, 168), 450]], 'tower');
    T['l' + s] = d.piece([[MX(s, 36), 460], [MX(s, 168), 460], [MX(s, 168), 700], [MX(s, 36), 700]]);
    const top = arc(330, 300, 150, s > 0 ? 180 : 360, 270, 8).map(([x, y]) => [x + (s > 0 ? -5 : 5), y]);
    G[s] = d.piece([[MX(s, 178), 700], [MX(s, 178), 300], ...top.slice(1), [cx, 700]], 'gate');
    Br[s] = d.piece([[MX(s, 36), 712], [cx, 712], [cx, 836], [MX(s, 70), 836]], 'bridge');
  });
  const H = [330, 470];
  const LA = d.latch(H[1], 200, 460, 34, H[0]), LB = d.latch(H[1], 200, 460, -34, H[0]), LC = d.latch(640, 130, 530);
  const hub = disc(d, H[0], H[1], 50);
  const chain = {}, rope = {};
  d.mirror(s => { chain[s] = d.strap([[MX(s, 72), 140], [MX(s, 72), 600], [MX(s, 100), 776]], 'bar', 64); });
  d.mirror(s => { rope[s] = d.strap([[MX(s, 262), 640], [MX(s, 262), 790]], 'bar', 64); });
  const sign = d.strap([[292, 356], [368, 356]], 'bar', 62);   // скоба над ступицей, держит обе створки ворот — место для ледяного винтика (#62)
  d.screw(hub, H[0], H[1], [LA, LB]);
  d.screw(sign, 292, 356, [G[1]]); d.screw(sign, 368, 356, [G[-1]]);
  for (const L of [LA, LB]) for (const x of [238, 422]) d.screw(L, ...d.onX(L, x));
  d.mirror(s => {
    d.screw(chain[s], MX(s, 72), 140, [T['u' + s]]); d.screw(chain[s], MX(s, 72), 580, [T['l' + s]]); d.screw(chain[s], MX(s, 98), 764, [Br[s]]);
    d.screw(rope[s], MX(s, 262), 640, [LC]); d.screw(rope[s], MX(s, 262), 782, [Br[s]]);
    d.screw(LC, MX(s, 152), 640);
  });
  d.auto(T.u1, 2, { cover: false, mirror: T['u-1'] });
  d.auto(T.l1, 1, { cover: false, mirror: T['l-1'] });
  d.auto(G[1], 2, { cover: false, mirror: G[-1] });
  d.auto(G[1], 1, { cover: true, mirror: G[-1] });
  d.auto(Br[1], 1, { cover: false, mirror: Br[-1] });
  return d;
}

// 11b. Песочные часы: крышки сверху и снизу, две колбы — каждая из верхней и нижней половины.
//      Засовы (пересобрано 2026-11-02) — по ширине колб, наклонены в разные стороны; выгнутые стойки держат крышки,
//      хомут на горлышке — стойки; струйка песка от засова до засова держит оба засова и горлышки колб.
//      Порядок: струйка → засовы → колбы; хомут → стойки → крышки (и ручки).
function doorH() {
  const d = new Door();
  const capT = d.piece([[40, 46], [620, 46], [600, 124], [60, 124]], 'cap');
  const capB = d.piece([[60, 756], [600, 756], [620, 834], [40, 834]], 'cap');
  // контур верхней колбы (левая половина): от края крышки вниз к горлышку
  const half = [[145, 130], [150, 210], [178, 290], [235, 360], [296, 420], [310, 436]];
  const xAt = y => { for (let i = 1; i < half.length; i++) if (y <= half[i][1]) { const [x0, y0] = half[i - 1], [x1, y1] = half[i]; return x0 + (x1 - x0) * (y - y0) / (y1 - y0); } return 306; };
  const bulb = (y0, y1, flip) => {
    const Y = y => flip ? 880 - y : y;
    const pts = [];
    for (let y = y0; y <= y1; y += 18) pts.push([xAt(Math.min(y, y1)), Y(Math.min(y, y1))]);
    if (pts[pts.length - 1][1] !== Y(y1)) pts.push([xAt(y1), Y(y1)]);
    const right = pts.map(([x, y]) => [660 - x, y]).reverse();
    return [...pts, ...right];
  };
  const tu = d.piece(bulb(130, 276), 'glass'), tl = d.piece(bulb(286, 436), 'glass');
  const bu = d.piece(bulb(286, 436, true), 'glass'), bl = d.piece(bulb(130, 276, true), 'glass');
  const L1 = d.latch(250, 200, 460, -7), L2 = d.latch(630, 200, 460, 7);   // по ширине колб, в разные стороны
  const post = {};
  d.mirror(s => { post[s] = d.strap([[MX(s, 92), 84], [MX(s, 60), 440], [MX(s, 92), 796]], 'bar', 64); });   // выгнутые стойки, не параллельны
  const band = d.strap([[60, 440], [600, 440]], 'bar', 64);   // хомут на горлышке держит обе стойки
  const sand = d.strap([d.onX(L1, 330), d.onX(L2, 330)], 'bar', 64);   // струйка песка через горлышко держит оба засова
  d.mirror(s => {
    d.screw(post[s], MX(s, 92), 84, [capT]); d.screw(post[s], MX(s, 92), 796, [capB]);
    d.screw(band, MX(s, 60), 440, [post[s]]); d.screw(band, MX(s, 205), 440);
  });
  d.screw(sand, ...d.onX(L1, 330), [L1]); d.screw(sand, 330, 392, [tl]); d.screw(sand, 330, 488, [bu]); d.screw(sand, ...d.onX(L2, 330), [L2]);
  for (const L of [L1, L2]) { d.screw(L, ...d.onX(L, 200)); d.screw(L, ...d.onX(L, 460)); }
  const knob = [disc(d, 330, 85, 48), disc(d, 330, 795, 48)];   // ручки-кольца на крышках
  d.screw(knob[0], 330, 85, [capT]); d.screw(knob[1], 330, 795, [capB]);
  d.auto(tu, 1, { cover: true, mirror: tu }); d.auto(bl, 1, { cover: true, mirror: bl });   // под засовами
  d.auto(tu, 2, { cover: false, mirror: tu }); d.auto(bl, 2, { cover: false, mirror: bl });
  return d;
}

function doorH0() {   // запасной: песочные часы первой версии (пользователь: много параллельных линий, 2026-11-02)
  const d = new Door();
  const capT = d.piece([[40, 46], [620, 46], [600, 124], [60, 124]], 'cap');
  const capB = d.piece([[60, 756], [600, 756], [620, 834], [40, 834]], 'cap');
  // контур верхней колбы (левая половина): от края крышки вниз к горлышку
  const half = [[145, 130], [150, 210], [178, 290], [235, 360], [296, 420], [310, 436]];
  const xAt = y => { for (let i = 1; i < half.length; i++) if (y <= half[i][1]) { const [x0, y0] = half[i - 1], [x1, y1] = half[i]; return x0 + (x1 - x0) * (y - y0) / (y1 - y0); } return 306; };
  const bulb = (y0, y1, flip) => {
    const Y = y => flip ? 880 - y : y;
    const pts = [];
    for (let y = y0; y <= y1; y += 18) pts.push([xAt(Math.min(y, y1)), Y(Math.min(y, y1))]);
    if (pts[pts.length - 1][1] !== Y(y1)) pts.push([xAt(y1), Y(y1)]);
    const right = pts.map(([x, y]) => [660 - x, y]).reverse();
    return [...pts, ...right];
  };
  const tu = d.piece(bulb(130, 276), 'glass'), tl = d.piece(bulb(286, 436), 'glass');
  const bu = d.piece(bulb(286, 436, true), 'glass'), bl = d.piece(bulb(130, 276, true), 'glass');
  const L1 = d.latch(266, 80, 580), L2 = d.latch(614, 80, 580);
  const post = {};
  d.mirror(s => { post[s] = d.strap([[MX(s, 92), 84], [MX(s, 92), 796]], 'bar', 64); });
  const band = d.strap([[92, 440], [568, 440]], 'bar', 64);   // хомут на горлышке: держит обе стойки, поверх — струйка песка
  const sand = d.strap([[330, 372], [330, 508]], 'bar', 64);
  d.mirror(s => {
    d.screw(post[s], MX(s, 92), 84, [capT]); d.screw(post[s], MX(s, 92), 266, [L1]);
    d.screw(post[s], MX(s, 92), 614, [L2]); d.screw(post[s], MX(s, 92), 796, [capB]);
  });
  d.mirror(s => { d.screw(band, MX(s, 92), 440, [post[s]]); d.screw(band, MX(s, 205), 440); });
  d.screw(sand, 330, 392, [tl]); d.screw(sand, 330, 488, [bu]);
  d.screw(L1, 330, 266); d.screw(L2, 330, 614);
  const knob = [disc(d, 330, 85, 48), disc(d, 330, 795, 48)];   // ручки-кольца на крышках
  d.screw(knob[0], 330, 85, [capT]); d.screw(knob[1], 330, 795, [capB]);
  d.auto(tu, 1, { cover: true, mirror: tu }); d.auto(bl, 1, { cover: true, mirror: bl });   // под засовами
  d.auto(tu, 2, { cover: false, mirror: tu }); d.auto(bl, 2, { cover: false, mirror: bl });
  return d;
}

// 11c. Маятниковые часы: колпак-арка с циферблатом и стрелками, корпус из двух рядов по две половины, цоколь.
//      Под стеклом корпуса — вскрытый механизм: три шестерни, их частично прижимают засовы; храповик от правой
//      шестерни держит верхний засов. Средний и нижний засовы — наискось. Маятник держит верхний и средний
//      засовы, гиря — маятник и нижний; ось держит стрелки и циферблат.
//      Порядок: ось → стрелки → циферблат; гиря → маятник; храповик → засовы → шестерни → корпус.
function doorC() {
  const d = new Door();
  const hood = d.piece([[110, 318], [110, 268], [143, 236], ...arc(330, 236, 187, 180, 360, 16).slice(1, -1), [517, 236], [550, 268], [550, 318]], 'hood');
  const U = {}, Lo = {};
  d.mirror(s => {
    const cx = s > 0 ? 325 : 335;
    U[s] = d.piece([[MX(s, 120), 328], [cx, 328], [cx, 560], [MX(s, 120), 560]]);
    Lo[s] = d.piece([[MX(s, 120), 570], [cx, 570], [cx, 758], [MX(s, 120), 758]]);
  });
  const plinth = d.piece([[80, 768], [580, 768], [606, 842], [54, 842]], 'plinth');
  // механизм: шестерни лежат на корпусе под засовами (слой между корпусом и засовами)
  const g1 = disc(d, 220, 465, 88), g2 = disc(d, 432, 500, 84), g3 = disc(d, 230, 650, 80);
  const L1 = d.latch(340, 110, 550), L2 = d.latch(580, 130, 530, 11), L3 = d.latch(780, 110, 550, -7);
  const ratchet = d.strap([[462, 465], [505, 340]], 'bar', 64);   // храповик: от правой шестерни к верхнему засову
  const face = disc(d, 330, 210, 118);
  const hrs = d.strap([[330, 210], [262, 142]], 'bar', 62), mins = d.strap([[330, 210], [418, 128]], 'bar', 62);
  const axis = disc(d, 330, 210, 38);
  const rod = d.strap([[330, 340], [330, 780]], 'bar', 62);
  const bob = disc(d, 330, 780, 60);
  d.screw(axis, 330, 210, [hrs, mins, face]);
  d.screw(hrs, 270, 150); d.screw(mins, 410, 136);
  d.mirror(s => d.screw(face, MX(s, 262), 262));
  d.screw(rod, 330, 340, [L1]); d.screw(rod, 330, 460); d.screw(rod, 330, 580, [L2]);
  d.screw(bob, 330, 780, [rod, L3]);
  d.screw(ratchet, 462, 465, [g2, U[-1]]); d.screw(ratchet, 505, 340, [L1]);
  d.screw(L1, 150, 340);
  d.screw(g1, 182, 442, [U[1]]); d.screw(g1, 238, 478, [U[1]]);
  d.screw(g2, 405, 508, [U[-1]]);
  d.screw(g3, 195, 640, [Lo[1]]); d.screw(g3, 262, 660, [Lo[1]]);
  d.mirror(s => { d.screw(L2, ...d.onX(L2, MX(s, 170))); d.screw(L3, ...d.onX(L3, MX(s, 125))); });
  d.auto(hood, 1, { cover: true, mirror: hood });      // под циферблатом
  d.auto(hood, 1, { cover: false, mirror: hood });
  d.auto(U[1], 1, { cover: false, mirror: U[-1] });
  d.auto(Lo[1], 1, { cover: true, mirror: Lo[-1] });
  d.auto(plinth, 1, { cover: true, mirror: plinth });
  return d;
}

// 11d. Клетка Часовщика — циферблат башни: диск из четырёх четвертей, ободок из четырёх кусков (швы по
//      диагоналям), три засова. Ось держит три стрелки и средний засов; часовая стрелка — верхний засов,
//      минутная и секундная — нижний; цифры III и IX держат концы среднего засова, XII и VI — ободок.
//      Кладка башни закрывает углы доски, её держат концы верхнего и нижнего засовов.
//      Самая многослойная дверь: ось → стрелки → цифры → засовы → четверти, ободок и кладка.
function doorZ0() {   // прежняя клетка Часовщика (до 2026-10-27), запасная
  const d = new Door();
  d.chains = [];
  const C = [330, 480], R = 180;
  const at = (deg, r, o = C) => [o[0] + Math.cos(deg * Math.PI / 180) * r, o[1] + Math.sin(deg * Math.PI / 180) * r];
  // цилиндр: тулья и поля из двух половин
  const crown = d.piece([[205, 40], [455, 40], [445, 200], [215, 200]], 'hat');
  const brim = {};
  d.mirror(s => { brim[s] = d.piece(s > 0 ? [[90, 208], [326, 208], [326, 282], [90, 282]] : [[334, 208], [570, 208], [570, 282], [334, 282]], 'hat'); });
  // лицо-циферблат: четыре четверти, швы крестом
  const Q = [];
  for (let k = 0; k < 4; k++) { const a0 = k * 90, o = at(a0 + 45, 7); Q.push(d.piece([o, ...arc(o[0], o[1], R - 6, a0, a0 + 90, 10)], 'face')); }
  // полы сюртука
  const coat = {};
  d.mirror(s => { coat[s] = d.piece([[MX(s, 20), 815], [MX(s, 20), 690], [MX(s, 175), 630], [MX(s, 250), 815]], 'coat'); });
  const LT = d.latch(242, 75, 585, -6), LM = d.latch(612, 80, 580, 5), LB = d.latch(752, 150, 510, -8);
  const hT = d.onX(LT, 262);
  const hour = d.strap([C, hT], 'bar', 62), minute = d.strap([C, [452, 372]], 'bar', 62);
  const mus = {}, tip = {};
  d.mirror(s => { tip[s] = d.onX(LM, MX(s, 160)); mus[s] = d.strap([[330, 560], [MX(s, 255), 592], tip[s]], 'bar', 62); });
  const pend = d.strap([[330, 560], [330, 752]], 'bar', 62);
  // цепочка карманных часов: от монокля по сюртуку к карману, лежит поверх засовов
  const watch = d.strap([[497, 425], [562, 540], [602, 730]], 'bar', 62);
  const hub = disc(d, 330, 480, 35), nose = disc(d, 330, 560, 42), bob = disc(d, 330, 752, 54), mono = disc(d, 452, 372, 50);
  const c1 = d.screw(mono, 452, 372, [minute]);
  const c2 = d.screw(watch, 562, 540);
  const c3 = d.screw(watch, 602, 730, [coat[-1]]);
  d.chains.push([c1, c2, c3]);   // цепочка часов — цепные винтики 1-2-3
  d.screw(hub, 330, 480, [hour, minute]);
  d.screw(hour, ...hT, [LT]);
  d.screw(nose, 330, 560, [mus[1], mus[-1], pend]);
  d.screw(bob, 330, 752, [pend, LB]);
  d.mirror(s => {
    d.screw(mus[s], ...tip[s], [LM]);
    d.screw(LT, ...d.onX(LT, MX(s, 110)));
  });
  d.auto(crown, 2, { cover: false }); d.auto(crown, 1, { cover: true });
  d.auto(brim[1], 1, { cover: false, mirror: brim[-1] });
  for (const q of Q) d.auto(q, 1, { cover: true });
  for (const q of Q) d.auto(q, 1, { cover: false });
  d.screw(Q[3], 395, 445);   // под минутной стрелкой
  d.auto(brim[1], 1, { cover: true, mirror: brim[-1] });
  d.auto(coat[1], 1, { cover: true, mirror: coat[-1] });
  d.auto(coat[1], 1, { cover: false, mirror: coat[-1] });
  return d;
}

// ---------- Четвёртые двери глав (перед клеткой босса; 5 глав × 5 уровней) ----------
// угол рамки с круглым окном: внешний угол (ox, oy), окно радиуса r с центром (cx, cy); sx, sy — сторона (−1 лево/верх)
function holeCorner(cx, cy, r, ox, oy, sx, sy) {
  const x = cx + sx * 5, y = cy + sy * 5;
  return [[ox, oy], [x, oy], ...arc(x, y, r, sy < 0 ? 270 : 90, sx < 0 ? 180 : sy < 0 ? 360 : 0, 10), [ox, y]];
}
// шестерня: n зубьев высотой dep по окружности радиуса R
function gear(cx, cy, R, n, dep = 24) {
  const prof = a => { const p = ((a * n / 360) % 1 + 1) % 1; return p < 0.12 ? R - dep + dep * p / 0.12 : p < 0.45 ? R : p < 0.57 ? R - dep * (p - 0.45) / 0.12 : R - dep; };
  const out = [];
  for (let a = 0; a < 360; a += 1.5) out.push([cx + Math.cos(a * Math.PI / 180) * prof(a), cy + Math.sin(a * Math.PI / 180) * prof(a)]);
  return out;
}

// 3a. Мусорный бак (гл.1, трущобы): крышка-купол из двух половин, бак из двух рядов по две половины (книзу уже),
//     бампер и два колеса. Ручка держит обе половины крышки, петли — крышку и верхний засов; ребро по шву держит
//     оба засова, оси колёс — нижний засов и колёса. Порядок: ручка, петли, ребро → засовы → бак; оси → колёса.
function doorK() {
  const d = new Door();
  const xe = y => 62 + (y - 250) * 0.09;   // левый край бака на высоте y
  const lid = {}, U = {}, Lo = {}, W = {};
  d.mirror(s => {
    const cx = s > 0 ? 325 : 335;
    lid[s] = d.piece([[cx, 62], ...arcE(cx, 238, 270, 176, 270, s > 0 ? 180 : 360, 12).slice(1), [cx, 238]], 'lid');
    U[s] = d.piece([[MX(s, xe(250)), 250], [cx, 250], [cx, 470], [MX(s, xe(470)), 470]]);
    Lo[s] = d.piece([[MX(s, xe(480)), 480], [cx, 480], [cx, 700], [MX(s, xe(700)), 700]]);
  });
  const base = d.piece([[90, 712], [570, 712], [550, 790], [110, 790]], 'base');
  d.mirror(s => { W[s] = d.piece(arc(MX(s, 150), 776, 56, 0, 360, 20).slice(0, -1), 'wheel'); });
  const L1 = d.latch(360, 80, 580), L2 = d.latch(592, 100, 560, -6);   // нижний покосился — бак помятый
  const handle = d.strap([[270, 150], [270, 100], [390, 100], [390, 150]], 'bar', 62);
  const rib = d.strap([[330, 360], d.onX(L2, 330)], 'bar', 62);
  const grip = d.strap([[240, 751], [420, 751]], 'bar', 62);   // ручка на бампере
  const hinge = {}, axle = {};
  d.mirror(s => {
    hinge[s] = d.strap([[MX(s, 140), 200], d.onX(L1, MX(s, 140))], 'bar', 62);
    axle[s] = d.strap([d.onX(L2, MX(s, 150)), [MX(s, 150), 776]], 'bar', 62);
  });
  d.screw(handle, 270, 150, [lid[1]]); d.screw(handle, 390, 150, [lid[-1]]); d.screw(handle, 330, 100);
  d.screw(rib, 330, 360, [L1]); d.screw(rib, ...d.onX(L2, 330), [L2]);
  d.screw(grip, 240, 751, [base]); d.screw(grip, 330, 751, [base]); d.screw(grip, 420, 751, [base]);
  d.mirror(s => {
    d.screw(hinge[s], MX(s, 140), 200, [lid[s]]); d.screw(hinge[s], MX(s, 140), 280, [U[s]]); d.screw(hinge[s], ...d.onX(L1, MX(s, 140)), [L1]);
    d.screw(axle[s], ...d.onX(L2, MX(s, 150)), [L2]); d.screw(axle[s], MX(s, 150), 776, [W[s]]);
  });
  d.auto(Lo[1], 1, { cover: false, mirror: Lo[-1] });
  d.auto(Lo[1], 1, { cover: true, mirror: Lo[-1] });   // под нижним засовом
  return d;
}

// 5a. Шестерни (гл.2, робозавод): две большие шестерни по диагонали и две малые в свободных углах, за ними две
//     станины. Раскладка симметрична поворотом на 180°. Засовы через большие шестерни; оси больших держат шестерню,
//     засов и шатун между ними; скобы с концов засовов держат станины. Порядок: шатун, скобы → засовы → шестерни.
function doorG() {
  const d = new Door();
  const P = (s, x, y) => s > 0 ? [x, y] : [660 - x, 880 - y];   // поворот на 180° вокруг центра доски
  const post = {}, A = {}, C = {}, L = {}, br = {}, axA = {};
  d.mirror(s => { post[s] = d.piece([P(s, 465, 250), P(s, 635, 250), P(s, 635, 520), P(s, 465, 520)], 'post'); });
  const hub = d.piece(gear(330, 440, 152, 12, 20), 'gear');   // средняя шестерня под шатуном — закрывает штурвал за дверью (#48)
  d.mirror(s => { A[s] = d.piece(gear(...P(s, 215, 285), 198, 15), 'gear'); C[s] = d.piece(gear(...P(s, 500, 175), 128, 10, 22), 'gear'); });
  d.mirror(s => { L[s] = d.latch(s > 0 ? 280 : 600, 60, 600); });
  const rod = d.strap([P(1, 215, 285), P(-1, 215, 285)], 'bar', 64);   // шатун от оси до оси
  d.mirror(s => { br[s] = d.strap([P(s, 600, 280), P(s, 600, 470)], 'bar', 62); });
  d.mirror(s => { axA[s] = disc(d, ...P(s, 215, 285), 46); });
  d.screw(rod, 330, 440, [hub]);
  d.auto(hub, 2, { cover: false });
  d.mirror(s => {
    d.screw(axA[s], ...P(s, 215, 285), [A[s], L[s], rod]);
    d.screw(br[s], ...P(s, 600, 280), [L[s]]); d.screw(br[s], ...P(s, 600, 462), [post[s]]);
    d.screw(L[s], ...P(s, 80, 280));
  });
  d.mirror(s => { d.auto(A[s], 3, { cover: false }); d.auto(A[s], 1, { cover: true }); d.auto(C[s], 2, { cover: false }); d.auto(C[s], 1, { cover: true }); d.auto(post[s], 1, { cover: false }); });
  return d;
}

// 7a. Морозильный агрегат (гл.3, ледяной цех): корпус из четырёх углов с круглым окном, за окном решётка из двух
//     половин, в окне — вентилятор: ступица и четыре лопасти; снизу пульт из двух половин. Засов через ступицу
//     держит решётку и бока корпуса; сосульки с нижних углов держат нижний засов на пульте.
//     Порядок: ступица → лопасти → верхний засов → решётка; сосульки → нижний засов → пульт.
function doorI0() {   // запасной вариант ур.14 (пользователь: «слишком прямоугольно», оставить на случай отката)
  const d = new Door();
  const cx = 330, cy = 355, R = 250;
  const grill = {}, K = {}, pan = {}, ice = {};
  d.mirror(s => { grill[s] = d.piece(s > 0 ? arc(325, cy, R + 12, 270, 90, 20) : arc(335, cy, R + 12, -90, 90, 20), 'grill'); });
  d.mirror(s => {
    K['t' + s] = d.piece(holeCorner(cx, cy, R, MX(s, 40), 50, -s, -1), 'case');
    K['b' + s] = d.piece(holeCorner(cx, cy, R, MX(s, 40), 660, -s, 1), 'case');
    pan[s] = d.piece([[MX(s, 40), 672], [s > 0 ? 325 : 335, 672], [s > 0 ? 325 : 335, 836], [MX(s, 60), 836]], 'panel');
  });
  const L1 = d.latch(cy, 70, 590), L2 = d.latch(752, 100, 560, -5);
  const dirs = [[-1, -1], [1, -1], [-1, 1], [1, 1]];
  const blade = dirs.map(([dx, dy]) => d.strap([[cx, cy], [cx + dx * 150, cy + dy * 150]], 'bar', 70));
  const hub = disc(d, cx, cy, 54);
  d.mirror(s => { ice[s] = d.strap([[MX(s, 150), 610], d.onX(L2, MX(s, 150))], 'bar', 62); });
  d.screw(hub, cx, cy, [L1, ...blade]);
  dirs.forEach(([dx, dy], k) => d.screw(blade[k], cx + dx * 140, cy + dy * 140, [grill[-dx]]));
  d.screw(L2, 330, 752);
  d.mirror(s => { d.screw(ice[s], MX(s, 150), 610, [K['b' + s]]); d.screw(ice[s], ...d.onX(L2, MX(s, 150)), [L2]); });
  d.auto(K.t1, 2, { cover: false, mirror: K['t-1'] });
  d.auto(K.b1, 2, { cover: false, mirror: K['b-1'] });
  d.auto(grill[1], 1, { cover: true, mirror: grill[-1] });
  d.auto(grill[1], 1, { cover: false, mirror: grill[-1] });
  d.auto(pan[1], 1, { cover: false, mirror: pan[-1] });
  d.auto(pan[1], 1, { cover: true, mirror: pan[-1] });
  return d;
}

// 10e. Трансформатор (гл.4, электростанция): крышка с тремя вводами-изоляторами, бак из двух рядов по две половины,
//      по бокам радиаторы, внизу основание. Три засова; шина по шву держит все три. Кабели с крайних вводов держат
//      радиаторы, заземления — радиаторы и нижний засов. Порядок: вводы, кабели, заземления, шина → засовы → бак.
function doorV0() {   // запасной вариант ур.19
  const d = new Door();
  const rad = {}, U = {}, Lo = {}, cab = {}, gnd = {};
  d.mirror(s => { rad[s] = d.piece([[MX(s, 36), 300], [MX(s, 112), 300], [MX(s, 112), 740], [MX(s, 36), 740]], 'rad'); });
  const cover = d.piece([[96, 190], [564, 190], [600, 280], [60, 280]], 'cap');
  d.mirror(s => {
    const cx = s > 0 ? 325 : 335;
    U[s] = d.piece([[MX(s, 120), 292], [cx, 292], [cx, 510], [MX(s, 120), 510]]);
    Lo[s] = d.piece([[MX(s, 120), 520], [cx, 520], [cx, 740], [MX(s, 120), 740]]);
  });
  const base = d.piece([[70, 752], [590, 752], [610, 836], [50, 836]], 'base');
  const L1 = d.latch(400, 90, 570), L2 = d.latch(630, 90, 570, 5), L3 = d.latch(794, 150, 510);
  const bush = [200, 330, 460].map(x => d.strap([[x, 68], [x, 240]], 'bar', 62));
  d.mirror(s => {
    cab[s] = d.strap([[MX(s, 200), 160], [MX(s, 74), 160], [MX(s, 74), 330]], 'bar', 62);
    gnd[s] = d.strap([[MX(s, 74), 700], [MX(s, 150), 800]], 'bar', 62);
  });
  const bus = d.strap([[330, 400], [330, 794]], 'bar', 62);
  [200, 330, 460].forEach((x, k) => { d.screw(bush[k], x, 92); d.screw(bush[k], x, 238, [cover]); });
  d.screw(bus, 330, 400, [L1]); d.screw(bus, ...d.onX(L2, 330), [L2]); d.screw(bus, 330, 794, [L3]);
  d.mirror(s => {
    d.screw(cab[s], MX(s, 200), 160, [bush[s > 0 ? 0 : 2]]); d.screw(cab[s], MX(s, 74), 330, [rad[s]]);
    d.screw(gnd[s], MX(s, 74), 700, [rad[s]]); d.screw(gnd[s], MX(s, 150), 800, [L3, base]);
    d.screw(L1, MX(s, 92), 400);
  });
  d.auto(cover, 2, { cover: false });
  d.auto(U[1], 1, { cover: false, mirror: U[-1] });
  d.auto(U[1], 1, { cover: true, mirror: U[-1] });
  d.auto(Lo[1], 1, { cover: false, mirror: Lo[-1] });
  d.auto(Lo[1], 1, { cover: true, mirror: Lo[-1] });
  d.auto(rad[1], 1, { cover: false, mirror: rad[-1] });
  d.auto(base, 2, { cover: false });
  return d;
}

// 11d. Часовая башня (гл.5): шатёр из двух половин и два шпиля, ниже — фасад с циферблатом (рамка из четырёх углов,
//      циферблат из верхней и нижней половин), внизу цоколь из двух половин. Засовы: под шатром, по центру
//      циферблата, наискось по цоколю. Ось держит стрелки и средний засов, стрелки — циферблат; маятник держит
//      циферблат и нижний засов, гиря — маятник. Порядок: ось → стрелки; гиря → маятник → засовы → куски.
function doorQ() {
  const d = new Door();
  const cy = 400, R = 160;
  const sp = {}, roof = {}, F = {}, base = {};
  d.mirror(s => { sp[s] = d.piece([[MX(s, 40), 230], [MX(s, 40), 120], [MX(s, 85), 56], [MX(s, 130), 120], [MX(s, 130), 230]], 'spire'); });
  const dialT = d.piece(arc(330, cy - 5, R + 8, 180, 360, 16), 'dial'), dialB = d.piece(arc(330, cy + 5, R + 8, 0, 180, 16), 'dial');
  d.mirror(s => {
    const cx = s > 0 ? 325 : 335;
    F['t' + s] = d.piece(holeCorner(330, cy, R, MX(s, 80), 225, -s, -1), 'facade');
    F['b' + s] = d.piece(holeCorner(330, cy, R, MX(s, 80), 580, -s, 1), 'facade');
    roof[s] = d.piece([[cx, 50], [cx, 222], [MX(s, 92), 222]], 'roof');
    base[s] = d.piece([[MX(s, 80), 592], [cx, 592], [cx, 836], [MX(s, 60), 836]]);
  });
  const L1 = d.latch(228, 110, 550), L2 = d.latch(cy, 90, 570), L3 = d.latch(690, 100, 560, -6);
  const hour = d.strap([[330, cy], [272, 300]], 'bar', 62), minute = d.strap([[330, cy], [452, 468]], 'bar', 62);
  const axle = disc(d, 330, cy, 38);
  const pend = d.strap([[330, 478], [330, 780]], 'bar', 62);
  const bob = disc(d, 330, 780, 46);
  d.screw(axle, 330, cy, [hour, minute, L2]);
  d.screw(hour, 272, 300, [dialT]); d.screw(minute, 452, 468, [dialB]);
  d.screw(pend, 330, 478, [dialB]); d.screw(pend, ...d.onX(L3, 330), [L3]); d.screw(bob, 330, 780, [pend]);
  d.mirror(s => { d.screw(L1, MX(s, 110), 228); d.screw(L3, ...d.onX(L3, MX(s, 130))); });
  d.auto(sp[1], 1, { cover: false, mirror: sp[-1] });
  d.auto(roof[1], 1, { cover: false, mirror: roof[-1] });
  d.auto(F.t1, 1, { cover: false, mirror: F['t-1'] });
  d.auto(F.t1, 1, { cover: true, mirror: F['t-1'] });
  d.auto(F.b1, 1, { cover: false, mirror: F['b-1'] });
  d.auto(F.b1, 1, { cover: true, mirror: F['b-1'] });
  d.auto(dialT, 2, { cover: false }); d.auto(dialB, 1, { cover: false });
  d.auto(base[1], 1, { cover: false, mirror: base[-1] });
  d.auto(base[1], 1, { cover: true, mirror: base[-1] });
  return d;
}

// толстая полоса-кусок вдоль отрезка a→b (ласты, рукава): полуширина wa у начала, wb у конца
function slab(a, b, wa, wb) {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = -(b[1] - a[1]) / L, ny = (b[0] - a[0]) / L;
  return [[a[0] + nx * wa, a[1] + ny * wa], [b[0] + nx * wb, b[1] + ny * wb], [b[0] - nx * wb, b[1] - ny * wb], [a[0] - nx * wa, a[1] - ny * wa]];
}
const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

// 7a. Робопингвин ледяного цеха (гл.3): голова из двух половин с очками, тело-яйцо из четырёх кусков, белое брюхо
//     поверх, ласты наискось, лапы. Три засова: плечи, пояс, над лапами. Очки держат обе половины головы, клюв —
//     тоже; шарниры ласт держат ласты и верхний засов; шарф — верхний засов и тело; лодыжки — нижний засов и лапы;
//     датчик на брюхе. Порядок: очки, клюв; шарниры, шарф → засовы → тело; лодыжки → лапы.
function doorI1() {   // запасной: пингвин первой версии (пользователь: «просто чувачок», мало деталей)
  const d = new Door();
  const fl = {}, B = {}, foot = {}, head = {}, jt = {}, ank = {};
  const FA = s => [MX(s, 190), 330], FB = s => [MX(s, 62), 640];   // ласта: от плеча вниз наружу
  d.mirror(s => { fl[s] = d.piece(slab(FA(s), FB(s), 58, 44), 'flipper'); });
  d.mirror(s => {
    const cx = s > 0 ? 325 : 335;
    B['u' + s] = d.piece([[cx, 500], ...arcE(cx, 500, 212, 270, s > 0 ? 180 : 360, 270, 12)], 'egg');
    B['l' + s] = d.piece([[cx, 510], ...arcE(cx, 510, 212, 262, 90, s > 0 ? 180 : 0, 12)], 'egg');
  });
  const belly = d.piece(arcE(330, 565, 108, 150, 0, 360, 24).slice(0, -1), 'belly');
  d.mirror(s => { foot[s] = d.piece([[MX(s, 140), 762], [MX(s, 312), 762], [MX(s, 322), 836], [MX(s, 96), 836]], 'foot'); });
  d.mirror(s => { head[s] = d.piece(s > 0 ? arc(325, 165, 120, 90, 270, 20) : arc(335, 165, 120, -90, 90, 20), 'head'); });
  const L1 = d.latch(375, 90, 570), L2 = d.latch(525, 70, 590, 6), L3 = d.latch(712, 130, 530, -5);
  const band = d.strap([[222, 150], [438, 150]], 'bar', 50);   // ремешок очков
  const beak = d.strap([[285, 235], [375, 235]], 'bar', 62);
  const scarf = d.strap([[402, 375], [445, 462]], 'bar', 62);   // хвост шарфа
  d.mirror(s => {
    jt[s] = disc(d, ...lerp(FA(s), FB(s), 0.18), 36);
    ank[s] = d.strap([d.onX(L3, MX(s, 235)), [MX(s, 235), 800]], 'bar', 62);
  });
  const lens = {};
  d.mirror(s => { lens[s] = disc(d, MX(s, 275), 150, 46); });
  const gauge = disc(d, 330, 620, 44);
  d.mirror(s => {
    d.screw(lens[s], MX(s, 275), 150, [band, head[s]]);
    d.screw(beak, MX(s, 285), 235, [head[s]]);
    d.screw(jt[s], ...lerp(FA(s), FB(s), 0.18), [fl[s], L1]);
    d.screw(ank[s], ...d.onX(L3, MX(s, 235)), [L3]); d.screw(ank[s], MX(s, 235), 800, [foot[s]]);
    d.screw(L2, ...d.onX(L2, MX(s, 110)));
  });
  d.screw(scarf, 402, 375, [L1]); d.screw(scarf, 445, 462, [B['u-1']]);
  d.screw(gauge, 330, 620, [belly]);
  d.auto(head[1], 2, { cover: false, mirror: head[-1] });
  d.auto(B.u1, 1, { cover: false, mirror: B['u-1'] });
  d.auto(B.u1, 1, { cover: true, mirror: B['u-1'] });
  d.auto(B.l1, 1, { cover: false, mirror: B['l-1'] });
  d.auto(B.l1, 1, { cover: true, mirror: B['l-1'] });
  d.auto(belly, 2, { cover: false }); d.auto(belly, 1, { cover: true });
  d.auto(fl[1], 2, { cover: false, mirror: fl[-1] });
  d.auto(foot[1], 1, { cover: false, mirror: foot[-1] });
  return d;
}

// 10e. Плазменный шар (гл.4, электростанция): сфера из шести секторов, в центре ядро, от него четыре молнии к стеклу;
//      шар стоит на воротнике и основании. Три засова (через центр, наискось по низу шара, по основанию). Ядро держит
//      молнии и средний засов, молнии — сектора; рога-разрядники в верхних углах держат верхние сектора; кабели —
//      боковые сектора и основание; бандаж — воротник. Порядок: ядро → молнии; рога, кабели, бандаж → засовы → куски.
function doorV() {
  const d = new Door();
  const C = [330, 325], R = 278;
  const at = (deg, r) => [C[0] + Math.cos(deg * Math.PI / 180) * r, C[1] + Math.sin(deg * Math.PI / 180) * r];
  const S = [];
  for (let k = 0; k < 6; k++) { const a0 = k * 60 - 90, o = at(a0 + 30, 7); S.push(d.piece([o, ...arc(o[0], o[1], R - 6, a0, a0 + 60, 10)], 'globe')); }
  // сектор по углу: 0 — верх-право (−90…−30), дальше по часовой
  const sec = deg => S[Math.floor((((deg + 90) % 360) + 360) % 360 / 60)];
  const col = {}, base = {};
  d.mirror(s => {
    const cx = s > 0 ? 325 : 335;
    col[s] = d.piece([[cx, 596], [MX(s, 205), 596], [MX(s, 180), 682], [cx, 682]], 'collar');
    base[s] = d.piece([[cx, 692], [MX(s, 150), 692], [MX(s, 62), 836], [cx, 836]], 'base');
  });
  const L1 = d.latch(C[1], 70, 590), L2 = d.latch(500, 110, 550, -10), L3 = d.latch(770, 150, 510);
  const bolts = [240, 300, 60, 120].map(a => {   // молнии — по серединам секторов
    const r = 170, m = at(a, r * 0.55), p = [Math.cos((a + 90) * Math.PI / 180) * 34, Math.sin((a + 90) * Math.PI / 180) * 34];
    return { a, tip: at(a, r), id: d.strap([C, [m[0] + p[0], m[1] + p[1]], at(a, r)], 'bar', 62) };
  });
  const horn = {}, cab = {};
  d.mirror(s => {
    horn[s] = d.strap([[MX(s, 175), 180], [MX(s, 68), 82]], 'bar', 62);
    cab[s] = d.strap([[MX(s, 175), 470], [MX(s, 92), 600], [MX(s, 135), 790]], 'bar', 62);
  });
  const band = d.strap([[232, 640], [428, 640]], 'bar', 62);
  const core = disc(d, C[0], C[1], 56);
  d.screw(core, ...C, [L1, ...bolts.map(b => b.id)]);
  for (const b of bolts) d.screw(b.id, ...b.tip, [sec(b.a)]);
  d.screw(band, 232, 640, [col[1]]); d.screw(band, 428, 640, [col[-1]]); d.screw(L2, 330, 500);
  d.mirror(s => {
    d.screw(horn[s], MX(s, 175), 180, [sec(s > 0 ? 223 : 317)]); d.screw(horn[s], MX(s, 68), 82);
    d.screw(cab[s], MX(s, 175), 470, [sec(s > 0 ? 137 : 43)]); d.screw(cab[s], MX(s, 135), 790, [base[s]]);
    d.screw(L3, MX(s, 250), 770);
  });
  for (const q of S) d.auto(q, 1, { cover: false });
  for (const k of [1, 2, 4, 5]) d.auto(S[k], 1, { cover: true });
  for (const k of [0, 3]) d.auto(S[k], 1, { cover: false });
  d.auto(base[1], 1, { cover: false, mirror: base[-1] });
  d.auto(base[1], 1, { cover: true, mirror: base[-1] });
  return d;
}

// 11e. Клетка Часовщика (финал, самая насыщенная): цилиндр из двух половин с лентой и пряжкой-шестерёнкой, поля
//      шляпы, лицо-циферблат из четырёх четвертей со стрелками и моноклем, плечи-шестерни, сюртук из двух пол,
//      в груди шестерня с маятником, руки с когтями. Четыре засова: поля, лицо, грудь, низ сюртука.
//      Цепочка монокля (цепные винтики 1-2-3) идёт от монокля через плечо к карману.
//      Порядок: пряжка → лента; ось → стрелки; монокль → цепочка; когти → запястья → руки; гиря → маятник → засовы → куски.
function doorZ() {
  const d = new Door();
  d.chains = [];
  const F = [330, 392], R = 124;
  const at = (deg, r, o = F) => [o[0] + Math.cos(deg * Math.PI / 180) * r, o[1] + Math.sin(deg * Math.PI / 180) * r];
  const sh = {}, coat = {}, crown = {}, brim = {};
  d.mirror(s => {
    coat[s] = d.piece([[s > 0 ? 325 : 335, 520], [s > 0 ? 325 : 335, 836], [MX(s, 40), 836], [MX(s, 118), 520]], 'coat');
    sh[s] = d.piece(gear(MX(s, 118), 468, 100, 11, 22), 'gear');
  });
  const chest = d.piece(gear(330, 668, 92, 10, 20), 'gear');
  const cg = {};   // шестерни в верхних углах — механизм за спиной
  d.mirror(s => { cg[s] = d.piece(gear(MX(s, 100), 118, 80, 9, 20), 'gear'); });
  const Q = [];
  for (let k = 0; k < 4; k++) { const a0 = k * 90, o = at(a0 + 45, 7); Q.push(d.piece([o, ...arc(o[0], o[1], R - 6, a0, a0 + 90, 10)], 'face')); }
  d.mirror(s => {
    const cx = s > 0 ? 325 : 335;
    crown[s] = d.piece([[cx, 44], [MX(s, 190), 44], [MX(s, 200), 204], [cx, 204]], 'hat');
    brim[s] = d.piece([[cx, 206], [MX(s, 100), 206], [MX(s, 74), 236], [MX(s, 100), 266], [cx, 266]], 'hat');
  });
  const L1 = d.latch(236, 120, 540), L2 = d.latch(F[1], 110, 550, -5), L3 = d.latch(600, 80, 580, 6), L4 = d.latch(772, 130, 530, -6);
  const band = d.strap([[212, 165], [448, 165]], 'bar', 62);
  const buckle = disc(d, 330, 165, 34);
  const spring = d.strap([[255, 95], [405, 95]], 'bar', 62);   // заводная планка на тулье
  const hour = d.strap([F, [270, 332]], 'bar', 62), minute = d.strap([F, [405, 447]], 'bar', 62);
  const axle = disc(d, ...F, 32);
  const watch = d.strap([[395, 335], [545, 468], d.onX(L3, 420)], 'bar', 62);   // цепочка монокля через плечо к груди
  const mono = disc(d, 395, 335, 40);
  const pend = d.strap([d.onX(L3, 330), [330, 700]], 'bar', 62);
  const bob = disc(d, 330, 700, 40);
  const lev = {};
  d.mirror(s => { lev[s] = d.strap([[MX(s, 115), 135], d.onX(L1, MX(s, 152))], 'bar', 62); });   // рычаги от шестерён к полям
  const arm = {}, wr = {}, tal = {};
  d.mirror(s => {
    arm[s] = d.strap([d.onX(L3, MX(s, 160)), [MX(s, 132), 690]], 'bar', 62);
    tal['a' + s] = d.strap([[MX(s, 132), 690], [MX(s, 98), 790]], 'bar', 62);
    tal['b' + s] = d.strap([[MX(s, 132), 690], d.onX(L4, MX(s, 185))], 'bar', 62);
    wr[s] = disc(d, MX(s, 132), 690, 36);
  });
  d.screw(buckle, 330, 165, [band]);
  d.screw(spring, 255, 95, [crown[1]]); d.screw(spring, 330, 95); d.screw(spring, 405, 95, [crown[-1]]);
  d.mirror(s => { d.screw(lev[s], MX(s, 115), 135, [cg[s]]); d.screw(lev[s], ...d.onX(L1, MX(s, 152)), [L1, brim[s]]); });
  d.mirror(s => { d.screw(band, MX(s, 240), 165, [crown[s]]); d.screw(L1, MX(s, 232), 236, [brim[s]]); d.screw(L2, ...d.onX(L2, MX(s, s > 0 ? 122 : 108))); });
  d.screw(axle, ...F, [hour, minute, L2]);
  d.screw(hour, 270, 332, [Q[2]]); d.screw(minute, 405, 447, [Q[0]]);
  const c1 = d.screw(mono, 395, 335, [Q[3], watch]);
  const c2 = d.screw(watch, 545, 468, [sh[-1]]);
  const c3 = d.screw(watch, ...d.onX(L3, 420), [L3]);
  d.chains.push([c1, c2, c3]);
  d.screw(pend, ...d.onX(L3, 330), [L3]); d.screw(bob, 330, 700, [pend, chest]);
  d.mirror(s => {
    d.screw(arm[s], ...d.onX(L3, MX(s, 160)), [L3]);
    d.screw(wr[s], MX(s, 132), 690, [arm[s], tal['a' + s], tal['b' + s], coat[s]]);
    d.screw(tal['a' + s], MX(s, 98), 790, [coat[s]]); d.screw(tal['b' + s], ...d.onX(L4, MX(s, 185)), [L4]);
  });
  for (const q of Q) d.auto(q, 1, { cover: false });
  d.auto(cg[1], 1, { cover: false, mirror: cg[-1] });
  d.auto(chest, 1, { cover: true });
  d.auto(sh[1], 1, { cover: false }); d.auto(sh[-1], 1, { cover: false });
  d.auto(sh[1], 1, { cover: true }); d.auto(sh[-1], 1, { cover: true });
  d.auto(coat[1], 1, { cover: false, mirror: coat[-1] });
  d.auto(coat[1], 1, { cover: true, mirror: coat[-1] });
  d.auto(chest, 2, { cover: false });
  d.auto(coat[1], 1, { cover: false, mirror: coat[-1] });
  return d;
}

// кусок эллипса (cx, cy, rx, ry) по высоте y0..y1, одна половина: s > 0 — левая (шов на x = sx)
function eggPart(cx, cy, rx, ry, y0, y1, s, sx) {
  const xe = y => cx - s * rx * Math.sqrt(Math.max(0, 1 - ((y - cy) / ry) ** 2));
  const pts = [[sx, y0]];
  for (let k = 0; k <= 12; k++) { const y = y0 + (y1 - y0) * k / 12; pts.push([xe(y), y]); }
  pts.push([sx, y1]);
  return pts;
}

// 7a. Робопингвин ледяного цеха (гл.3): шлем и лицо — по две половины, тело-яйцо из трёх рядов по две половины,
//     брюхо из двух половин, ласты из двух звеньев с локтевым шарниром, за плечами баллоны с хладагентом, лапы.
//     Три засова: плечи, пояс, над лапами. Очки держат шлем, клюв — лицо; шланги держат баллоны и верхний засов;
//     плечевые шарниры — ласты и верхний засов, локтевые — оба звена ласты; шарф — засов и тело; датчики — брюхо;
//     лодыжки — нижний засов и лапы. Порядок: очки, клюв, шланги, шарниры, шарф → засовы → тело и брюхо.
function doorI2() {   // запасной: робопингвин (пользователь попросил снеговика, 2026-10-28)
  const d = new Door();
  const E = [330, 500, 212, 270];   // тело-яйцо
  const tank = {}, fu = {}, fd = {}, B = {}, bel = {}, foot = {}, cap = {}, face = {};
  const FA = s => [MX(s, 190), 330], FM = s => [MX(s, 112), 478], FB = s => [MX(s, 58), 640];
  d.mirror(s => { tank[s] = d.piece(arcE(MX(s, 86), 228, 48, 108, 0, 360, 24).slice(0, -1), 'tank'); });
  d.mirror(s => { fu[s] = d.piece(slab(FA(s), lerp(FA(s), FM(s), 1.3), 58, 50), 'flipper'); fd[s] = d.piece(slab(lerp(FB(s), FM(s), 1.3), FB(s), 50, 40), 'flipper'); });   // звенья ласты заходят друг на друга у локтя
  d.mirror(s => {
    const sx = s > 0 ? 325 : 335;
    [[236, 420], [428, 600], [608, 766]].forEach(([y0, y1], k) => { B[k + '' + s] = d.piece(eggPart(...E, y0, y1, s, sx), 'egg'); });
    bel[s] = d.piece([[sx, 415], ...arcE(sx, 565, 108, 150, 270, s > 0 ? 180 : 360, 12).slice(1), ...arcE(sx, 565, 108, 150, s > 0 ? 180 : 0, 90, 12).slice(1)], 'belly');
    foot[s] = d.piece([[MX(s, 140), 762], [MX(s, 312), 762], [MX(s, 322), 836], [MX(s, 96), 836]], 'foot');
    cap[s] = d.piece(s > 0 ? [[325, 165], ...arc(325, 165, 120, 180, 270, 12)] : [[335, 165], ...arc(335, 165, 120, 270, 360, 12)], 'helmet');
    face[s] = d.piece(s > 0 ? [[325, 173], ...arc(325, 173, 120, 90, 180, 12)] : [[335, 173], ...arc(335, 173, 120, 0, 90, 12)], 'head');
  });
  const L1 = d.latch(375, 90, 570), L2 = d.latch(525, 70, 590, 6), L3 = d.latch(712, 130, 530, -5);
  const band = d.strap([[222, 128], [438, 128]], 'bar', 50);   // ремешок очков
  const beak = d.strap([[285, 238], [375, 238]], 'bar', 62);
  const scarf = d.strap([[402, 375], [420, 310]], 'bar', 62);   // узел шарфа
  const hose = {}, jt = {}, el = {}, ank = {}, lens = {};
  d.mirror(s => {
    hose[s] = d.strap([[MX(s, 86), 285], d.onX(L1, MX(s, 86))], 'bar', 62);
    ank[s] = d.strap([d.onX(L3, MX(s, 255)), [MX(s, 255), 800]], 'bar', 62);
    jt[s] = disc(d, ...lerp(FA(s), FM(s), 0.3), 36);
    el[s] = disc(d, ...FM(s), 38);
    lens[s] = disc(d, MX(s, 275), 128, 46);
  });
  const gauge = { 1: disc(d, 270, 575, 36), '-1': disc(d, 380, 470, 36) };
  d.mirror(s => {
    d.screw(lens[s], MX(s, 275), 128, [band, cap[s]]);
    d.screw(beak, MX(s, 285), 238, [face[s]]);
    d.screw(hose[s], MX(s, 86), 285, [tank[s]]); d.screw(hose[s], ...d.onX(L1, MX(s, 86)), [L1]);
    d.screw(jt[s], ...lerp(FA(s), FM(s), 0.3), [fu[s], L1]);
    d.screw(el[s], ...FM(s), [fu[s], fd[s]]);
    d.screw(ank[s], ...d.onX(L3, MX(s, 255)), [L3, B['2' + s]]); d.screw(ank[s], MX(s, 255), 800, [foot[s]]);
    d.screw(gauge[s], ...(s > 0 ? [270, 575] : [380, 470]), [bel[s]]);
  });
  d.screw(L2, ...d.onX(L2, 330)); d.screw(scarf, 402, 375, [L1]); d.screw(scarf, 420, 310, [B['0-1']]);
  for (const k of ['0', '1', '2']) d.mirror(s => d.auto(B[k + s], 1, { cover: false }));
  d.mirror(s => d.auto(B['0' + s], 1, { cover: true }));
  d.mirror(s => d.auto(B['2' + s], 1, { cover: true }));
  d.auto(fd[1], 1, { cover: false, mirror: fd[-1] });
  return d;
}

// веточка: полоса a→b (полуширина wa → wb) с сучком сбоку в доле t длины (len — длина сучка, side — сторона ±1)
function twig(a, b, wa, wb, t, len, side = 1) {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / L, uy = (b[1] - a[1]) / L, nx = -uy * side, ny = ux * side;
  const p = lerp(a, b, t), w = wa + (wb - wa) * t;
  return [[a[0] + nx * wa, a[1] + ny * wa], [p[0] - ux * 12 + nx * w, p[1] - uy * 12 + ny * w], [p[0] + nx * (w + len) + ux * len * 0.6, p[1] + ny * (w + len) + uy * len * 0.6],
    [p[0] + ux * 12 + nx * w, p[1] + uy * 12 + ny * w], [b[0] + nx * wb, b[1] + ny * wb], [b[0] - nx * wb, b[1] - ny * wb], [a[0] - nx * wa, a[1] - ny * wa]];
}
// ладошка-развилка: круг радиуса r с пальцами-сучками [угол°, длина]
function claw(c, r, prongs) {
  const out = [];
  // точки круга под основанием пальца пропускаем — иначе контур сам себя пересекал («квашня» на пальцах)
  const under = a => prongs.some(([pa]) => Math.abs(((a - pa) % 360 + 540) % 360 - 180) <= 10);
  for (let a = 0; a < 360; a += 15) {
    if (!under(a)) out.push([c[0] + Math.cos(a * Math.PI / 180) * r, c[1] + Math.sin(a * Math.PI / 180) * r]);
    for (const [pa, len] of prongs) {
      const da = ((pa - a) % 360 + 360) % 360;
      if (da > 0 && da <= 15) for (const [k, rr] of [[-9, r], [-3, len], [3, len], [9, r]]) { const q = (pa + k) * Math.PI / 180; out.push([c[0] + Math.cos(q) * rr, c[1] + Math.sin(q) * rr]); }
    }
  }
  return out;
}

// 7a. Снеговик ледяного цеха (гл.3, механика робопингвина): шляпа и голова — по две половины, средний ком —
//     две половины, нижний — два ряда по две половины, шарф из двух половин, руки-веточки из двух звеньев
//     с локтевым шарниром и ладошками-развилками, сугроб. Три засова: плечи, пояс, низ кома.
//     Лента держит шляпу, глаза и морковка — голову; плечи винтами под верхним засовом, локти — оба звена,
//     запястья — ладошки (винты прямо в деталях, без дисков); узел шарфа — засов и средний ком; колышки — нижний засов и сугроб.
function doorI() {
  const d = new Door();
  const M = (s, pts) => pts.map(([x, y]) => [MX(s, x), y]);
  const FA = [200, 430], FM = [115, 318], FB = [84, 192], W = lerp(FM, FB, 0.85);
  const fu = {}, fd = {}, hand = {}, B = {}, scarf = {}, drift = {}, hat = {}, head = {};
  d.mirror(s => {
    fu[s] = d.piece(M(s, twig(lerp(FA, FM, -0.25), lerp(FA, FM, 1.25), 34, 27, 0.45, 34, -1)), 'twig');   // плечо уходит под ком — винт там под засовом
    fd[s] = d.piece(M(s, slab(lerp(FB, FM, 1.25), lerp(FM, FB, 1.15), 32, 28)), 'twig');   // без сучка: без диска на локте он выглядел сколом
    hand[s] = d.piece(M(s, claw(W, 38, [[-155, 66], [-115, 92], [-72, 80]])), 'twig');
  });
  d.mirror(s => {
    const sx = s > 0 ? 325 : 335;
    [[676, 835], [525, 668]].forEach(([y0, y1], k) => { B[(2 - k) + '' + s] = d.piece(eggPart(330, 680, 232, 155, y0, y1, s, sx), 'snow'); });
  });
  d.mirror(s => { B['0' + s] = d.piece(eggPart(330, 455, 168, 150, 305, 605, s, s > 0 ? 325 : 335), 'snow'); });
  d.mirror(s => {
    const sx = s > 0 ? 325 : 335;
    drift[s] = d.piece(M(s, [[325, 770], [325, 836], [56, 836], [70, 808], [140, 786], [230, 772]]).map(([x, y], k) => k < 2 ? [sx, y] : [x, y]), 'snow');
    head[s] = d.piece(s > 0 ? arc(325, 232, 100, 90, 270, 12) : arc(335, 232, 100, -90, 90, 12), 'head');
    hat[s] = d.piece(M(s, [[325, 40], [236, 40], [236, 138], [196, 138], [196, 168], [325, 168]]).map(([x, y], k) => k === 0 || k === 5 ? [sx, y] : [x, y]), 'hat');
    scarf[s] = d.piece(M(s, [[325, 288], [220, 282], [204, 330], [214, 364], [325, 368]]).map(([x, y], k) => k === 0 || k === 4 ? [sx, y] : [x, y]), 'scarf');
  });
  const L1 = d.latch(405, 210, 450), L2 = d.latch(525, 232, 428, 6), L3 = d.latch(712, 150, 510, -5);   // по ширине комов: концы не висят в воздухе (пользователь, 2026-11-02)
  const band = d.strap([[262, 112], [398, 112]], 'bar', 62);   // лента шляпы
  const nose = d.strap([[296, 268], [364, 268]], 'bar', 64);   // морковка
  const knot = d.strap([[360, 405], [392, 470]], 'bar', 62);   // узел шарфа
  const ank = {};
  d.mirror(s => {
    ank[s] = d.strap([d.onX(L3, MX(s, 255)), [MX(s, 255), 804]], 'bar', 62);
  });
  d.mirror(s => {
    d.screw(band, MX(s, 270), 112, [hat[s]]);
    d.screw(head[s], MX(s, 262), 208);   // глаз — винт прямо в голове (пользователь: диски под винтами бесполезные)
    d.screw(nose, ...(s > 0 ? [296, 268] : [364, 268]), [head[s]]);
    d.screw(fu[s], ...M(s, [lerp(FA, FM, 0.2)])[0]);   // плечо — под верхним засовом и краем кома
    d.screw(fd[s], ...M(s, [FM])[0], [fu[s]]);
    d.screw(hand[s], ...M(s, [W])[0], [fd[s]]);
    d.screw(ank[s], ...d.onX(L3, MX(s, 255)), [L3, B['2' + s]]); d.screw(ank[s], MX(s, 255), 804, [drift[s]]);
    d.screw(scarf[s], MX(s, 245), 322);
  });
  // стяжки поверх засовов — засовы были почти голые (пользователь, #51): средний винт L2 под стяжкой
  // второй узел шарфа слева держит верхний засов и стяжку, стяжка идёт через средний винт среднего засова
  const tie = d.strap([[255, 472], [360, 572]], 'bar', 62), knotL = d.strap([[284, 402], [255, 472]], 'bar', 62);
  d.screw(tie, 360, 572, [B['1-1']]); d.screw(knotL, 284, 402, [L1]); d.screw(knotL, 255, 472, [tie, B['01']]);
  d.screw(L2, ...d.onX(L2, 330)); d.screw(knot, 360, 405, [L1]); d.screw(knot, 392, 470, [B['0-1']]);
  for (const k of ['0', '1', '2']) d.mirror(s => d.auto(B[k + s], 1, { cover: false }));
  d.mirror(s => d.auto(B['0' + s], 1, { cover: true }));
  d.mirror(s => d.auto(B['2' + s], 1, { cover: true }));
  return d;
}

// ---------- Новые двери (BUGS 70): гл.3 — 7 уровней, гл.4 — 8, гл.5 — 10 ----------
const MM = (s, pts) => pts.map(([x, y]) => [MX(s, x), y]);
// кусок кольца: центр, внешний и внутренний радиусы, углы (градусы)
const ringPart = (cx, cy, ro, ri, a0, a1) => [...arc(cx, cy, ro, a0, a1), ...arc(cx, cy, ri, a1, a0)];
// четыре четверти кольца со швами по диагоналям: [верх, право, низ, лево]
const ring4 = (d, cx, cy, ro, ri, shape) => [0, 1, 2, 3].map(k => d.piece(ringPart(cx, cy, ro, ri, -134 + 90 * k, -46 + 90 * k), shape));

// 7b. Конёк (гл.3, пересобран 2026-11-02 по правилам docs/level-generator.md): отворот, голенище из двух половин,
//     язычок с помпоном (вплотную к силуэту, без островков), пятка и носок, лезвие из двух кусков с завитком.
//     Засовы — через голенище и через стопу, под разными углами, в пределах пластин. Слои: стойки лезвия врозь,
//     заклёпка (простые) → шнуровка крест-накрест держит голенище и верхний засов (средние) → шнурок держит
//     отворот, язычок и помпон (сложная). Порядок: шнурок; шнуровка → верхний засов → голенище;
//     заклёпка → нижний засов → стопа; стойки → лезвие.
function doorN() {
  const d = new Door();
  const cuff = d.piece([[96, 52], [440, 52], [440, 128], [96, 128]], 'cuff');
  const shL = d.piece([[104, 134], [266, 134], [266, 438], [104, 438]]), shR = d.piece([[274, 134], [436, 134], [436, 438], [274, 438]]);
  const tongue = d.piece([[446, 134], [478, 76], [524, 64], [548, 104], [506, 250], [450, 326]], 'cuff');
  const pom = d.piece(gear(592, 196, 56, 11, 16), 'pom');
  const heel = d.piece([[104, 446], [330, 446], [330, 664], [150, 664], [104, 618]]);
  const toe = d.piece([[338, 446], [444, 446], [456, 340], [524, 372], [590, 432], [622, 520], [612, 664], [338, 664]]);
  const bladeL = d.piece([[44, 712], [338, 712], [338, 790], [74, 790], [44, 760]], 'blade');
  const bladeR = d.piece([[346, 712], [568, 712], [600, 696], [610, 664], [640, 670], [634, 714], [606, 752], [570, 790], [346, 790]], 'blade');
  const L1 = d.latch(300, 140, 400, -8), L2 = d.latch(540, 150, 560, 7);
  const lace1 = d.strap([[160, 186], d.onX(L1, 380)], 'bar', 62), lace2 = d.strap([[380, 186], d.onX(L1, 160)], 'bar', 62);
  const postL = d.strap([[210, 628], [176, 750]], 'bar', 62), postR = d.strap([[440, 628], [476, 750]], 'bar', 62);
  const stud = disc(d, ...d.onX(L2, 470), 40);
  const cord = d.strap([[400, 90], [500, 140], [592, 196]], 'bar', 62);
  d.screw(cord, 400, 90, [cuff]); d.screw(cord, 500, 140, [tongue]); d.screw(cord, 592, 196, [pom]);
  d.screw(lace1, 160, 186, [shL]); d.screw(lace1, ...d.onX(L1, 380), [L1]);
  d.screw(lace2, 380, 186, [shR]); d.screw(lace2, ...d.onX(L1, 160), [L1]);
  d.screw(postL, 210, 628, [heel]); d.screw(postL, 176, 750, [bladeL]);
  d.screw(postR, 440, 628, [toe]); d.screw(postR, 476, 750, [bladeR]);
  d.screw(stud, ...d.onX(L2, 470), [L2, toe]);
  for (const x of [140, 400]) d.screw(L1, ...d.onX(L1, x)); for (const x of [150, 560]) d.screw(L2, ...d.onX(L2, x));
  d.auto(cuff, 2, { cover: false }); d.auto(tongue, 1, { cover: false }); d.auto(pom, 1, { cover: false });
  for (const p of [shL, shR]) { d.auto(p, 1, { cover: false }); d.auto(p, 1, { cover: true }); }
  d.auto(heel, 1, { cover: false }); d.auto(toe, 1, { cover: false }); d.auto(toe, 1, { cover: true });
  d.auto(bladeL, 1, { cover: false }); d.auto(bladeR, 1, { cover: false });
  return d;
}

// 7b. Конёк (гл.3): отворот, голенище из двух половин, пятка и носок, лезвие из двух кусков с загнутым носом.
//     Засовы через голенище и через стопу. Шнуровка крест-накрест держит голенище и верхний засов; стойки
//     держат стопу и лезвие; заклёпка на носке — нижний засов. Порядок: шнурки → верхний засов → голенище;
//     заклёпка → нижний засов → стопа; стойки → лезвие. Шнурок с помпонами держит отворот.
function doorN0() {   // запасной: конёк первой версии (пользователь: «пустовато», 2026-11-02)
  const d = new Door();
  const cuff = d.piece([[150, 56], [392, 56], [392, 126], [150, 126]], 'cuff');
  const shL = d.piece([[160, 130], [271, 130], [271, 436], [160, 436]]), shR = d.piece([[279, 130], [382, 130], [382, 436], [279, 436]]);
  const heel = d.piece([[160, 440], [330, 440], [330, 650], [195, 650], [160, 615]]);
  const toe = d.piece([[338, 440], [382, 440], [440, 470], [525, 500], [590, 540], [614, 592], [606, 650], [338, 650]]);
  const bladeL = d.piece([[60, 712], [338, 712], [338, 782], [92, 782], [60, 758]], 'blade');
  const bladeR = d.piece([[346, 712], [568, 712], [600, 696], [610, 664], [640, 670], [634, 714], [606, 752], [570, 782], [346, 782]], 'blade');
  const L1 = d.latch(290, 120, 420, -8), L2 = d.latch(560, 140, 600, 7);
  const lace1 = d.strap([[205, 180], d.onX(L1, 345)], 'bar', 62), lace2 = d.strap([[345, 180], d.onX(L1, 205)], 'bar', 62);
  const postL = d.strap([[230, 600], [230, 748]], 'bar', 62), postR = d.strap([[400, 600], [400, 748]], 'bar', 62);
  const stud = disc(d, ...d.onX(L2, 500), 40);
  const pomA = d.piece(gear(540, 150, 64, 11, 16), 'pom'), pomB = d.piece(gear(560, 345, 64, 11, 16), 'pom');
  const cordA = d.strap([[360, 92], [540, 150]], 'bar', 62), cordB = d.strap([[540, 150], [560, 345]], 'bar', 62);
  d.screw(cordA, 360, 92, [cuff]); d.screw(cordB, 540, 150, [cordA, pomA]); d.screw(cordB, 560, 345, [pomB]);
  d.screw(lace1, 205, 180, [shL]); d.screw(lace1, ...d.onX(L1, 345), [L1]);
  d.screw(lace2, 345, 180, [shR]); d.screw(lace2, ...d.onX(L1, 205), [L1]);
  d.screw(postL, 230, 600, [heel]); d.screw(postL, 230, 748, [bladeL]);
  d.screw(postR, 400, 600, [toe]); d.screw(postR, 400, 748, [bladeR]);
  d.screw(stud, ...d.onX(L2, 500), [L2, toe]);
  for (const x of [120, 420]) d.screw(L1, ...d.onX(L1, x)); for (const x of [140, 600]) d.screw(L2, ...d.onX(L2, x));
  d.auto(cuff, 2, { cover: false });
  for (const p of [shL, shR]) { d.auto(p, 1, { cover: false }); d.auto(p, 1, { cover: true }); }
  d.screw(heel, ...d.onX(L2, 300)); d.screw(toe, ...d.onX(L2, 520));   // под нижним засовом: открытой полосы на стопе мало
  d.auto(bladeL, 1, { cover: false }); d.auto(bladeR, 1, { cover: false });
  return d;
}

// 7c. Олень-автоматон (гл.3, пересобран 2026-11-02 по правилам docs/level-generator.md): рога из двух звеньев
//     с отростками (как в первой версии), без ушей, лоб и морда из двух половин, нос, воротник. Засов через глаза (по ширине лба),
//     морду не закрывает. Слои: крепления, шарниры и шестерни рогов, поводья воротник—морда (простые) → окуляры на
//     засове (средние) → переносица держит засов и нос (сложная).
//     Порядок: переносица → окуляры → засов → лоб, уши; поводья → морда, воротник; шестерни, крепления → рога.
function doorB() {
  const d = new Door();
  const bez = (a, c, b, n = 8) => Array.from({ length: n + 1 }, (_, k) => { const t = k / n, u = 1 - t; return [u * u * a[0] + 2 * u * t * c[0] + t * t * b[0], u * u * a[1] + 2 * u * t * c[1] + t * t * b[1]]; });
  const A0 = [310, 350], A1 = [150, 168], B0 = [195, 225], B1 = [62, 74];   // рога как в первой версии (пользователь: «хорошо смотрелись»)
  const beamL = {}, beamU = {}, side = {}, brow = {}, muz = {}, collar = {};
  d.mirror(s => {
    beamL[s] = d.piece(MM(s, twig(A0, A1, 48, 42, 0.55, 120, 1)), 'antler');
    beamU[s] = d.piece(MM(s, twig(B0, B1, 42, 36, 0.45, 62, -1)), 'antler');
    side[s] = d.piece(MM(s, twig([186, 214], [34, 196], 36, 32, 0.6, 60, -1)), 'antler');
    brow[s] = d.piece(MM(s, [[325, 220], [325, 520], ...bez([196, 520], [168, 360], [240, 220])]), 'head');   // край — плавная кривая, без изломов
    muz[s] = d.piece(MM(s, [[325, 524], [325, 744], ...bez([270, 744], [204, 640], [196, 524])]), 'head');
    collar[s] = d.piece(MM(s, [[36, 660], [130, 590], ...bez([186, 536], [190, 640], [258, 750]), [258, 832], [36, 832]]), 'collar');
  });
  const nose = d.piece([[268, 750], [392, 750], [384, 806], [330, 830], [276, 806]], 'nose');
  const L1 = d.latch(430, 222, 438, -7);   // по ширине лба (уши убраны — пользователь)
  const L2 = d.latch(700, 96, 564);    // низ морды и воротник, горизонтальный (единственный); нос и верх морды открыты
  const J = [172, 196], tip = lerp(B1, B0, 0.28), base = [282, 318];
  d.mirror(s => {
    const joint = disc(d, MX(s, J[0]), J[1], 36), gT = disc(d, MX(s, tip[0]), tip[1], 40), mount = disc(d, MX(s, base[0]), base[1], 40);
    d.screw(mount, MX(s, base[0]), base[1], [beamL[s], brow[s]]);
    d.screw(joint, MX(s, J[0]), J[1], [beamL[s], beamU[s]]);
    d.screw(gT, MX(s, tip[0]), tip[1], [beamU[s]]);
    const r0 = [MX(s, 100), 700], r1 = [MX(s, 256), 640], rein = d.strap([r0, r1], 'bar', 62);
    d.screw(rein, ...r0, [collar[s], L2]); d.screw(rein, ...r1, [muz[s]]);
  });
  const gog = {};
  d.mirror(s => { const e = d.onX(L1, MX(s, 244)); gog[s] = disc(d, ...e, 46); d.screw(gog[s], ...e, [L1]); });
  const top = d.onX(L1, 330);
  const ridge = d.strap([top, [330, 782]], 'bar', 66);
  d.screw(ridge, ...top, [L1]); d.screw(ridge, ...d.onX(L2, 330), [L2]); d.screw(ridge, 330, 782, [nose]);
  d.mirror(s => {
    d.auto(beamL[s], 1, { cover: false }); d.auto(beamU[s], 1, { cover: false }); d.auto(side[s], 1);
    d.auto(brow[s], 1, { cover: false }); d.auto(brow[s], 1, { cover: true });
    d.auto(muz[s], 1, { cover: false }); d.auto(muz[s], 1, { cover: true }); d.auto(collar[s], 2, { cover: false }); d.auto(collar[s], 1, { cover: true });
  });
  return d;
}

// 7c. Олень-автоматон (гл.3): рога из двух звеньев с отростками и шестернями на концах, уши, щёки, лоб и морда
//     из двух половин, нос, внизу механический воротник. Три засова: у основания рогов, через окуляры (наискось
//     в другую сторону), по воротнику. Крепления рогов держат нижние звенья и верхний засов, шарниры — оба звена,
//     шестерни — верхние звенья; окуляры держат средний засов, ребро морды — средний и нижний засовы.
//     Порядок: шестерни, шарниры, крепления; окуляры, ребро → засовы → лоб, морда, уши, щёки, воротник.
function doorB0() {   // запасной: олень первой версии (пользователь: «куча мала», 2026-11-02)
  const d = new Door();
  const A0 = [310, 350], A1 = [150, 168], B0 = [195, 225], B1 = [62, 74];
  const side = {}, beamL = {}, beamU = {}, ear = {}, cheek = {}, collar = {}, brow = {}, muz = {};
  d.mirror(s => {
    beamL[s] = d.piece(MM(s, twig(A0, A1, 48, 42, 0.55, 120, 1)), 'antler');
    beamU[s] = d.piece(MM(s, twig(B0, B1, 42, 36, 0.45, 62, -1)), 'antler');
    side[s] = d.piece(MM(s, twig([186, 214], [34, 196], 36, 32, 0.6, 60, -1)), 'antler');
    ear[s] = d.piece(MM(s, [[178, 340], [40, 300], [22, 380], [60, 428], [178, 436]]), 'ear');
    cheek[s] = d.piece(MM(s, [[184, 440], [184, 612], [60, 598], [28, 520], [50, 446]]), 'cheek');
    collar[s] = d.piece(MM(s, [[24, 636], [196, 618], [222, 700], [212, 832], [24, 832]]), 'collar');
    brow[s] = d.piece(MM(s, [[325, 300], [325, 516], [184, 516], [176, 384], [206, 320]]), 'head');
    muz[s] = d.piece(MM(s, [[325, 520], [325, 756], [255, 756], [205, 600], [188, 520]]), 'head');
  });
  const nose = d.piece([[255, 760], [405, 760], [395, 812], [330, 834], [265, 812]], 'nose');
  const L1 = d.latch(316, 60, 600, 7), L2 = d.latch(455, 60, 600, -5), L3 = d.latch(690, 60, 600);
  const J = [172, 196], tip = lerp(B1, B0, 0.28);
  d.mirror(s => {
    const base = d.onX(L1, MX(s, 282)), joint = disc(d, MX(s, J[0]), J[1], 36), gearT = disc(d, MX(s, tip[0]), tip[1], 40), mount = disc(d, ...base, 40);
    d.screw(mount, ...base, [L1, beamL[s]]);
    d.screw(joint, MX(s, J[0]), J[1], [beamL[s], beamU[s]]);
    d.screw(gearT, MX(s, tip[0]), tip[1], [beamU[s]]);
    const eye = d.onX(L2, MX(s, 262)), gog = disc(d, ...eye, 44);
    d.screw(gog, ...eye, [L2]);
  });
  const rib = d.strap([d.onX(L2, 330), [330, 690]], 'bar', 62);
  d.screw(rib, ...d.onX(L2, 330), [L2]); d.screw(rib, 330, 690, [L3]);
  for (const [L, x0, x1] of [[L1, 60, 600], [L2, 60, 600], [L3, 60, 600]]) { d.screw(L, ...d.onX(L, x0)); d.screw(L, ...d.onX(L, x1)); }
  d.screw(ear[1], 110, 385); d.screw(ear[-1], 580, 350);   // засовы наклонены в разные стороны — справа уже щель
  d.screw(brow[1], 220, 385); d.screw(brow[-1], 420, 470);
  d.mirror(s => {
    d.auto(beamL[s], 1, { cover: false }); d.auto(beamU[s], 1, { cover: false }); d.auto(side[s], 1);
    d.auto(ear[s], 1); d.auto(cheek[s], 1); d.auto(collar[s], 1, { cover: false });
    d.auto(brow[s], 1); d.auto(muz[s], 1, { cover: false }); d.auto(muz[s], 1, { cover: true });
  });
  d.auto(nose, 1);
  return d;
}

// 10f. Электромагнит-подкова (гл.4) во всю доску: скоба-подвес, дуга из двух половин, ноги из двух звеньев,
//      полюса; на ногах обмотки, между полюсами искра, в подкове — притянутая шестерня. Три засова: через дугу,
//      через верх ног и шестерню (наискось в другую сторону), по полюсам. Ось шестерни держит шестерню и средний
//      засов; обмотки — звенья ног; искра — оба полюса. Порядок: ось → шестерня; обмотки, искра → засовы → куски.
function doorJ() {
  const d = new Door();
  const arcL = d.piece(ringPart(330, 400, 290, 120, 180, 269), 'arch'), arcR = d.piece(ringPart(330, 400, 290, 120, 271, 360), 'arch');
  const lu = {}, ld = {}, pole = {};
  d.mirror(s => {
    lu[s] = d.piece(MM(s, [[40, 404], [210, 404], [210, 580], [40, 580]]), 'leg');
    ld[s] = d.piece(MM(s, [[40, 584], [210, 584], [210, 760], [40, 760]]), 'leg');
    pole[s] = d.piece(MM(s, [[40, 764], [210, 764], [210, 830], [40, 830]]), 'pole');
  });
  const bracket = d.piece([[250, 48], [410, 48], [440, 132], [220, 132]], 'bracket');
  const L1 = d.latch(300, 60, 600, 8), L2 = d.latch(530, 60, 600, -6), L3 = d.latch(760, 60, 600);
  const gearP = d.piece(gear(330, 520, 108, 12, 22), 'gear');
  const axle = disc(d, 330, 520, 40);
  d.screw(axle, 330, 520, [gearP, L2]);
  const coil = {};
  d.mirror(s => {
    coil['u' + s] = d.strap(MM(s, [[70, 430], [180, 442]]), 'bar', 62);
    coil['d' + s] = d.strap(MM(s, [[70, 690], [180, 678]]), 'bar', 62);
    d.screw(coil['u' + s], MX(s, 70), 430, [lu[s]]); d.screw(coil['u' + s], MX(s, 180), 442, [lu[s]]);
    d.screw(coil['d' + s], MX(s, 70), 690, [ld[s]]); d.screw(coil['d' + s], MX(s, 180), 678, [ld[s]]);
  });
  const spark = d.strap([[150, 800], [240, 770], [330, 810], [420, 770], [510, 800]], 'bar', 62);
  d.screw(spark, 150, 800, [pole[1]]); d.screw(spark, 510, 800, [pole[-1]]);
  for (const [L, x0, x1] of [[L1, 60, 600], [L2, 60, 600], [L3, 60, 600]]) { d.screw(L, ...d.onX(L, x0)); d.screw(L, ...d.onX(L, x1)); }
  d.auto(bracket, 2, { cover: false });
  for (const a of [arcL, arcR]) { d.auto(a, 1, { cover: false }); d.auto(a, 1, { cover: true }); }
  d.mirror(s => { d.auto(lu[s], 1); d.auto(ld[s], 1); d.auto(pole[s], 1); });
  d.auto(gearP, 1);
  return d;
}

// 10g. Батарейка (гл.4): клемма, крышки сверху и снизу, корпус из двух рядов по две половины, по бокам —
//      зажимы-«крокодилы» на проводах. Три засова: под верхней крышкой, по шву рядов (наискось), по нижней крышке.
//      Молния-зигзаг держит все четыре куска корпуса и средний засов; левый провод — нижний засов и левый зажим,
//      правый — клемму и правый зажим. Порядок: молния, провода → засовы → корпус, крышки.
function doorA() {
  const d = new Door();
  const term = d.piece([[270, 46], [390, 46], [390, 116], [270, 116]], 'terminal');
  const cT = {}, bT = {}, bB = {}, cB = {};
  d.mirror(s => {
    cT[s] = d.piece(MM(s, [[325, 120], [265, 120], [265, 104], [170, 104], [150, 124], [150, 192], [325, 192]]));
    bT[s] = d.piece(MM(s, [[325, 196], [325, 463], [170, 463], [170, 196]]));
    bB[s] = d.piece(MM(s, [[325, 467], [325, 690], [170, 690], [170, 467]]));
    cB[s] = d.piece(MM(s, [[325, 694], [325, 770], [170, 770], [150, 750], [150, 694]]));
  });
  const clL = d.piece([[40, 470], [120, 470], [120, 580], [100, 600], [80, 580], [60, 600], [40, 580]], 'clamp');
  const clR = d.piece([[560, 250], [640, 250], [640, 360], [620, 380], [600, 360], [580, 380], [560, 360]], 'clamp');
  const L1 = d.latch(236, 150, 510, -6), L3 = d.latch(465, 150, 510, 5), L2 = d.latch(730, 200, 530, -6);
  const bolt = d.strap([[385, 300], [285, 410], [375, 520], [280, 650]], 'bar', 62);
  const cabL = d.strap([d.onX(L2, 200), [90, 700], [80, 545]], 'bar', 62), cabR = d.strap([[360, 80], [575, 100], [600, 290]], 'bar', 62);
  d.screw(bolt, 385, 300, [bT[-1]]); d.screw(bolt, 285, 410, [bT[1]]); d.screw(bolt, 330, 465, [L3]);
  d.screw(bolt, 375, 520, [bB[-1]]); d.screw(bolt, 280, 650, [bB[1]]);
  d.screw(cabL, ...d.onX(L2, 200), [L2]); d.screw(cabL, 80, 545, [clL]);
  d.screw(cabR, 360, 80, [term]); d.screw(cabR, 600, 290, [clR]);
  d.screw(L1, ...d.onX(L1, 150)); d.screw(L1, ...d.onX(L1, 510)); d.screw(L3, ...d.onX(L3, 150)); d.screw(L3, ...d.onX(L3, 510));
  d.screw(L2, ...d.onX(L2, 530));
  d.mirror(s => {
    d.auto(cT[s], 1);
    d.auto(bT[s], 1, { cover: false }); d.auto(bT[s], 1, { cover: true });
    d.auto(bB[s], 1, { cover: false }); d.auto(bB[s], 1, { cover: true });
    d.auto(cB[s], 1);
  });
  return d;
}

// 10h. Вентилятор турбины (гл.4): кожух-кольцо из четырёх четвертей, за ним решётка из двух половин, пять лопастей
//      на ступице, внизу стойка и основание. Три засова: по верху кольца, через ступицу, по низу кольца со стойкой.
//      Ступица держит все лопасти и средний засов; скобы на верхних швах кольца держат соседние четверти.
//      Порядок: ступица → лопасти; скобы → засовы → кольцо, решётка, стойка.
function doorX() {
  const d = new Door();
  const C = [330, 375];
  const ring = ring4(d, C[0], C[1], 285, 212, 'ring');
  const gL = d.piece(arc(325, 375, 206, 90, 270, 16), 'grille'), gR = d.piece(arc(335, 375, 206, -90, 90, 16), 'grille');
  const neck = d.piece([[290, 666], [370, 666], [370, 744], [290, 744]]);
  const base = {};
  d.mirror(s => { base[s] = d.piece(MM(s, [[325, 748], [325, 826], [150, 826], [150, 768], [170, 748]])); });
  const L3 = d.latch(130, 270, 390, -9), L1 = d.latch(375, 60, 600, 8), L2 = d.latch(690, 160, 500, -7);
  const BL = [[-36, 0], [-26, -26], [0, -36], [60, -46], [150, -52], [196, -14], [190, 20], [120, 40], [40, 30], [0, 36], [-26, 26]];
  const blades = [0, 1, 2, 3, 4].map(k => {
    const a = (-70 + 72 * k) * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
    return d.piece(BL.map(([x, y]) => [C[0] + c * x - s * y, C[1] + s * x + c * y]), 'blade');
  });
  const hub = disc(d, 330, 375, 46);
  const pt = a => [C[0] + Math.cos(a * Math.PI / 180) * 248, C[1] + Math.sin(a * Math.PI / 180) * 248];
  const clip = (a, p0, p1) => { const c = d.strap([pt(a - 13), pt(a + 13)], 'bar', 62); d.screw(c, ...pt(a - 13), [p0]); d.screw(c, ...pt(a + 13), [p1]); };
  d.screw(hub, 330, 375, [L1, ...blades]);
  clip(-135, ring[3], ring[0]); clip(-45, ring[0], ring[1]);
  for (const [L, x0, x1] of [[L3, 270, 390], [L1, 60, 600], [L2, 160, 500]]) { d.screw(L, ...d.onX(L, x0)); d.screw(L, ...d.onX(L, x1)); }
  for (const b of blades) d.auto(b, 1, { cover: false });
  for (const r of ring) d.auto(r, 1, { cover: false });
  d.auto(gL, 1); d.auto(gR, 1); d.auto(neck, 1);
  d.mirror(s => d.auto(base[s], 1, { cover: false }));
  return d;
}

// 11f. Будильник (гл.5): два колокольчика сверху, корпус — кольцо из четырёх четвертей и циферблат из двух половин,
//      ножки. Три засова: по верху циферблата, через ось, по низу с ножками. Перемычка держит колокольчики, молоточек —
//      перемычку и верх кольца; ось держит стрелки и средний засов, стрелки — циферблат.
//      Порядок: молоточек → перемычка → колокольчики; ось → стрелки → засовы → кольцо, циферблат, ножки.
function doorL() {
  const d = new Door();
  const bell = {}, leg = {};
  d.mirror(s => {
    bell[s] = d.piece(MM(s, arc(150, 205, 105, 195, 375, 16)), 'bell');
    leg[s] = d.piece(MM(s, slab([200, 690], [130, 812], 40, 36)), 'leg');
  });
  const ring = ring4(d, 330, 470, 266, 190, 'ring');
  const fT = d.piece(arc(330, 465, 186, 180, 360, 16), 'dial'), fB = d.piece(arc(330, 475, 186, 0, 180, 16), 'dial');
  const L1 = d.latch(340, 110, 530, 8), L2 = d.latch(470, 60, 600, -6), L3 = d.latch(780, 110, 550);
  const bridge = d.strap([[180, 150], [480, 150]], 'bar', 62), hammer = d.strap([[330, 150], [330, 240]], 'bar', 62);
  const hour = d.strap([[330, 470], [270, 395]], 'bar', 62), minute = d.strap([[330, 470], [430, 560]], 'bar', 62);
  const axle = disc(d, 330, 470, 38);
  d.screw(bridge, 180, 150, [bell[1]]); d.screw(bridge, 480, 150, [bell[-1]]);
  d.screw(hammer, 330, 150, [bridge]); d.screw(hammer, 330, 240, [ring[0]]);
  d.screw(axle, 330, 470, [hour, minute, L2]); d.screw(hour, 270, 395, [fT]); d.screw(minute, 430, 560, [fB]);
  for (const [L, x0, x1] of [[L1, 110, 530], [L2, 60, 600]]) { d.screw(L, ...d.onX(L, x0)); d.screw(L, ...d.onX(L, x1)); } d.screw(ring[2], 330, 700); d.mirror(s => d.screw(L3, MX(s, 150), 780, [leg[s]]));
  d.mirror(s => { d.auto(bell[s], 1, { cover: false }); d.auto(leg[s], 1); });
  for (const r of ring) d.auto(r, 1, { cover: false });
  for (const f of [fT, fB]) { d.auto(f, 1, { cover: false }); d.auto(f, 1, { cover: true }); }
  return d;
}

// 11g. Часы с кукушкой (гл.5): крыша-скат из двух половин с выносом, фронтон, домик из двух рядов по две половины,
//      гири на цепях. Три засова: под крышей, по шву рядов, по низу (наискось). Полочка под окошком кукушки держит
//      фронтон; ось — стрелки, циферблат и средний засов; маятник — нижний засов, его держит груз; цепи — нижний засов и гири.
//      Порядок: полочка; ось → стрелки → циферблат; груз → маятник; цепи → засовы → домик и крыша.
function doorY() {
  const d = new Door();
  const rf = {}, gb = {}, bT = {}, bB = {}, wt = {};
  d.mirror(s => {
    rf[s] = d.piece(MM(s, [[325, 44], [325, 140], [130, 262], [32, 262]]), 'roof');
    gb[s] = d.piece(MM(s, [[325, 148], [325, 262], [150, 262]]));
    bT[s] = d.piece(MM(s, [[325, 266], [325, 438], [95, 438], [95, 266]]));
    bB[s] = d.piece(MM(s, [[325, 442], [325, 620], [95, 620], [95, 442]]));
    wt[s] = d.piece(MM(s, [[160, 712], [240, 712], [250, 760], [200, 828], [150, 760]]), 'weight');
  });
  const L1 = d.latch(268, 70, 590), L2 = d.latch(440, 110, 550, 8), L3 = d.latch(600, 110, 550, -5);
  const shelf = d.strap([[272, 230], [388, 230]], 'bar', 62);
  const dial = disc(d, 330, 430, 110);
  const hour = d.strap([[330, 430], [285, 365]], 'bar', 62), minute = d.strap([[330, 430], [400, 470]], 'bar', 62);
  const axle = disc(d, 330, 430, 36);
  const pend = d.strap([d.onX(L3, 330), [330, 760]], 'bar', 62), bob = disc(d, 330, 760, 42);
  const chain = {};
  d.mirror(s => { chain[s] = d.strap([d.onX(L3, MX(s, 200)), [MX(s, 200), 745]], 'bar', 62); });
  d.screw(shelf, 272, 230, [gb[1]]); d.screw(shelf, 388, 230, [gb[-1]]);
  d.screw(axle, 330, 430, [hour, minute, dial, L2]); d.screw(hour, 285, 365, [dial]); d.screw(minute, 400, 470, [dial]);
  d.screw(pend, ...d.onX(L3, 330), [L3]); d.screw(bob, 330, 760, [pend]);
  d.mirror(s => { d.screw(chain[s], ...d.onX(L3, MX(s, 200)), [L3]); d.screw(chain[s], MX(s, 200), 745, [wt[s]]); });
  d.screw(L1, 70, 268); d.screw(L1, 590, 268); d.screw(L2, ...d.onX(L2, 110)); d.screw(L2, ...d.onX(L2, 550));
  d.screw(L3, ...d.onX(L3, 110)); d.screw(L3, ...d.onX(L3, 550));
  d.mirror(s => {
    d.auto(rf[s], 1, { cover: false });
    d.auto(bT[s], 1, { cover: false }); d.auto(bT[s], 1, { cover: true });
    d.auto(bB[s], 1, { cover: false }); d.auto(bB[s], 1, { cover: true }); d.auto(gb[s], 1); d.auto(wt[s], 1, { cover: false });
  });
  return d;
}

// полумесяц: круг c1 r1 без круга c2 r2 (дуга снаружи, потом дуга выреза обратно)
function crescent(c1, r1, c2, r2) {
  // точные точки пересечения окружностей (раньше — перебор по градусу и шаг 4°: рога выходили со ступенькой, BUGS 83)
  const dx = c2[0] - c1[0], dy = c2[1] - c1[1], D = Math.hypot(dx, dy);
  const base = Math.atan2(dy, dx), h1 = Math.acos((r1 * r1 + D * D - r2 * r2) / (2 * r1 * D));
  const h2 = Math.acos((r2 * r2 + D * D - r1 * r1) / (2 * r2 * D));
  const arc = (c, r, a0, a1) => { const n = Math.max(2, Math.ceil(Math.abs(a1 - a0) / (Math.PI / 90))); return Array.from({ length: n + 1 }, (_, k) => { const a = a0 + (a1 - a0) * k / n; return [c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r]; }); };
  const outer = arc(c1, r1, base + h1, base + 2 * Math.PI - h1);              // внешняя дуга — сторона от второго круга
  const inner = arc(c2, r2, base + Math.PI + h2, base + Math.PI - h2);        // вогнутая — внутри первого круга, обратным ходом
  return [...outer, ...inner.slice(1, -1)];
}
// звезда: n лучей, внешний и внутренний радиусы
const starPts = (c, R, r, n = 5) => Array.from({ length: n * 2 }, (_, i) => { const a = -Math.PI / 2 + i * Math.PI / n, q = i % 2 ? r : R; return [c[0] + Math.cos(a) * q, c[1] + Math.sin(a) * q]; });

// 11h. Подзорная труба на треноге (гл.5, знакомит со сцепленной парой): окуляр, две секции трубы и бленда
//      (наискось вверх), под ней три ноги. Засовы: поперёк трубы (перпендикулярно), наискось через окуляр и верх ног,
//      по ногам. Хомуты на стыках держат соседние секции, крепление — трубу и все три ноги, распорка — все ноги,
//      подпорка — правую ногу и поперечный засов, колпачок — бленду.
//      Слева сверху — полумесяц и звёзды, на которые смотрит труба.
//      Порядок: колпачок, хомуты, крепление, распорка, подпорка → засовы → секции, ноги. Пара — на верхних деталях.
function doorD() {
  const d = new Door();
  const P0 = [86, 520], P1 = [596, 226], at = t => lerp(P0, P1, t);
  const M0 = at(0.33), FEET = [[70, 812], [280, 816], [500, 812]];
  const legs = FEET.map(f => { const L = Math.hypot(f[0] - M0[0], f[1] - M0[1]); return d.piece(slab(lerp(M0, f, -50 / L), f, 46, 42), 'leg'); });
  const legX = (k, y) => M0[0] + (FEET[k][0] - M0[0]) * (y - M0[1]) / (FEET[k][1] - M0[1]);
  const sec = (t0, t1, w) => d.piece(slab(at(t0), at(t1), w, w), 'tube');
  const moon = d.piece(crescent([165, 200], 100, [228, 168], 86), 'moon');   // ниже — верх не срезает рамка (#106); рог не касается трубы
  const SP = [[380, 118], [84, 390], [568, 470]], stars = SP.map(c => d.piece(starPts(c, 74, 36), 'star'));
  stars.forEach((st, k) => d.screw(st, ...SP[k]));
  const eye = sec(0, 0.15, 50), t1 = sec(0.155, 0.52, 68), t2 = sec(0.525, 0.78, 80), hood = sec(0.785, 1, 90);
  const L1 = d.latch(at(0.62)[1], at(0.62)[0] - 60, at(0.62)[0] + 60, 60);   // поперёк трубы
  const L3 = d.latch(520, 60, 320, -15), L2 = d.latch(640, 120, 520, 6);
  const mount = disc(d, ...M0, 46);
  d.screw(mount, ...M0, [t1, ...legs]);
  for (const [t, a, b] of [[0.155, eye, t1], [0.52, t1, t2], [0.78, t2, hood]]) {
    const c = d.strap([at(t - 0.06), at(t + 0.06)], 'bar', 62);
    d.screw(c, ...at(t - 0.06), [a]); d.screw(c, ...at(t + 0.06), [b]);
  }
  const brace = d.strap([[legX(0, 730), 730], [legX(2, 730), 730]], 'bar', 62);
  for (const k of [0, 1, 2]) d.screw(brace, legX(k, 730), 730, [legs[k]]);
  const strut = d.strap([[legX(2, 600), 600], d.onX(L1, at(0.62)[0] + 60)], 'bar', 62);
  d.screw(strut, legX(2, 600), 600, [legs[2]]); d.screw(strut, ...d.onX(L1, at(0.62)[0] + 60), [L1]);
  d.screw(L1, ...d.onX(L1, at(0.62)[0] - 60));
  for (const [L, x0, x1] of [[L3, 60, 320], [L2, 120, 520]]) { d.screw(L, ...d.onX(L, x0)); d.screw(L, ...d.onX(L, x1)); }
  d.auto(moon, 2);
  d.auto(eye, 1); d.auto(t1, 1); d.auto(t2, 2); d.auto(hood, 1);
  for (const l of legs) d.auto(l, 2);
  return d;
}

// 11i. Армиллярная сфера (гл.5): меридиан — кольцо из четырёх четвертей, внутри сфера-стекло из двух половин,
//      поперёк — горизонт из двух половин, внизу стойка и основание. Три засова: верхний, по горизонту, по стойке.
//      Глобус держит пояс зодиака, пояс — верхний засов и засов горизонта; подкос-«галочка» держит засов горизонта
//      и стойку; навершие — верх кольца. Порядок: глобус → пояс; подкос, навершие → засовы → кольцо, сфера, горизонт.
function doorE() {
  const d = new Door();
  const ring = ring4(d, 330, 360, 255, 185, 'ring');
  const sL = d.piece(arc(325, 360, 181, 90, 270, 16), 'glass'), sR = d.piece(arc(335, 360, 181, -90, 90, 16), 'glass');
  const hz = {}, base = {};
  d.mirror(s => {
    hz[s] = d.piece(s > 0 ? arcE(325, 430, 295, 56, 90, 270) : arcE(335, 430, 295, 56, -90, 90), 'horizon');
    base[s] = d.piece(MM(s, [[325, 742], [325, 830], [130, 830], [150, 785], [200, 742]]));
  });
  const stem = d.piece([[292, 622], [368, 622], [368, 718], [292, 718]]);
  const L1 = d.latch(255, 70, 590, 8), L2 = d.latch(540, 90, 570, -6), L3 = d.latch(716, 150, 510);
  const ecl = d.strap([[140, 432], d.onX(L1, 520)], 'bar', 62);
  const vee = d.strap([[230, 430], d.onX(L2, 278), [330, 668], d.onX(L2, 382), [430, 430]], 'bar', 62);
  const globe = disc(d, 330, 357, 56), fin = disc(d, 330, 140, 34);
  d.screw(globe, 330, 357, [ecl]); d.screw(ecl, 140, 432, [hz[1]]); d.screw(ecl, ...d.onX(L1, 520), [L1]);
  d.screw(vee, 230, 430, [hz[1]]); d.screw(vee, ...d.onX(L2, 278), [L2]); d.screw(vee, 330, 668, [stem]); d.screw(vee, ...d.onX(L2, 382), [L2]); d.screw(vee, 430, 430, [hz[-1]]);
  d.screw(fin, 330, 140, [ring[0]]); d.screw(ring[3], 108, 330); d.screw(ring[2], 203, 542);
  for (const [L, x0, x1] of [[L1, 70, 590], [L2, 90, 570], [L3, 150, 510]]) { d.screw(L, ...d.onX(L, x0)); d.screw(L, ...d.onX(L, x1)); }
  for (const r of ring) d.auto(r, 1);
  for (const g of [sL, sR]) { d.auto(g, 1, { cover: false }); d.auto(g, 1, { cover: true }); }
  d.mirror(s => { d.auto(hz[s], 1, { cover: false }); d.auto(base[s], 1, { cover: false }); });
  return d;
}

// 11j. Самовар (гл.5): конфорка-корона, крышка из двух половин, пузатый корпус из двух рядов по две половины,
//      шейка, поддон из двух половин; ручки по бокам и краник. Три засова: под крышкой, по шву рядов, по шейке.
//      Ребро по шву держит все три засова; медали — верхние половины корпуса, ручки — обе половины своей стороны,
//      краник — правую нижнюю. Порядок: ребро, медали, ручки, краник → засовы → корпус, крышка, поддон.
function doorO() {
  const d = new Door();
  const lid = {}, bT = {}, bB = {}, base = {};
  d.mirror(s => {
    const sx = s > 0 ? 325 : 335;
    lid[s] = d.piece(s > 0 ? [...arcE(325, 236, 172, 108, 180, 270), [325, 236]] : [...arcE(335, 236, 172, 108, 270, 360), [335, 236]], 'lid');
    bT[s] = d.piece(eggPart(330, 420, 235, 200, 240, 416, s, sx));
    bB[s] = d.piece(eggPart(330, 420, 235, 200, 424, 600, s, sx));
    base[s] = d.piece(MM(s, [[325, 604], [325, 806], [180, 806], [140, 766], [140, 684], [250, 684], [250, 604]]));
  });
  const crown = d.piece([[292, 48], [368, 48], [368, 140], [292, 140]], 'crown');
  const L1 = d.latch(252, 130, 530), L2 = d.latch(420, 210, 450, 4), L3 = d.latch(684, 150, 510, -6);
  const rib = d.strap([[330, 252], [330, 420], [330, 684]], 'bar', 62);
  const medal = {}, handle = {};
  d.mirror(s => {
    medal[s] = disc(d, MX(s, 260), 345, 34);
    handle[s] = d.strap(MM(s, [[185, 330], [80, 350], [66, 452], [200, 500]]), 'bar', 62);
  });
  const tap = d.strap([[430, 570], [592, 570], [592, 610]], 'bar', 62);
  d.screw(rib, 330, 252, [L1]); d.screw(rib, 330, 420, [L2]); d.screw(rib, 330, 684, [L3]);
  d.mirror(s => {
    d.screw(medal[s], MX(s, 260), 345, [bT[s]]);
    d.screw(handle[s], MX(s, 185), 330, [bT[s]]); d.screw(handle[s], MX(s, 200), 500, [bB[s]]);
  });
  d.screw(tap, 430, 570, [bB[-1]]); d.screw(tap, 592, 606);
  for (const [L, x0, x1] of [[L1, 130, 530], [L2, 210, 450], [L3, 150, 510]]) { d.screw(L, ...d.onX(L, x0)); d.screw(L, ...d.onX(L, x1)); } d.mirror(s => d.screw(base[s], MX(s, 240), 772));
  d.auto(crown, 1, { cover: false });
  d.mirror(s => {
    d.auto(lid[s], 1);
    d.auto(bT[s], 1, { cover: false }); d.auto(bT[s], 1, { cover: true });
    d.auto(bB[s], 1, { cover: false }); d.auto(bB[s], 1, { cover: true });
    d.auto(base[s], 1);
  });
  return d;
}

// Финал (ур. 25) — Часовщик по эскизу пластин tools/gen/finale-plates.html (пользователь, 2026-11-03):
// шляпа, маска-щит из 4 пластин и клюв, глаз и монокль, две арки плаща, клешни рига; шестерни отдельно, по особому винтику
const qb = (a, c, b, n = 8) => Array.from({ length: n }, (_, i) => { const t = (i + 1) / n; return [0, 1].map(k => (1 - t) ** 2 * a[k] + 2 * (1 - t) * t * c[k] + t * t * b[k]); });
const clipH = (pts, f) => {   // отсечь многоугольник полуплоскостью f(p) ≥ 0
  const out = [];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length], fa = f(a), fb = f(b);
    if (fa >= 0) out.push(a);
    if ((fa >= 0) !== (fb >= 0)) { const t = fa / (fa - fb); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); }
  }
  return out.filter((p, i) => Math.hypot(p[0] - out[(i + 1) % out.length][0], p[1] - out[(i + 1) % out.length][1]) > 0.5);   // без повторов (вершина на линии разреза)
};
// рука рига (картинка 167×194, когти вниз) — из эскиза: тыльная сторона, шарнир, три когтя
const bzU = (P, t) => [0, 1].map(k => (1 - t) ** 3 * P[0][k] + 3 * (1 - t) ** 2 * t * P[1][k] + 3 * (1 - t) * t * t * P[2][k] + t ** 3 * P[3][k]);
const clawU = (P, W, t0, t1) => {
  const L = [], R = [], N = 14;
  for (let i = 0; i <= N; i++) {
    const t = t0 + (t1 - t0) * i / N, [x, y] = bzU(P, t), [a, b] = bzU(P, t - .01), [c, e] = bzU(P, t + .01);   // без зажима: корень продолжен под тыльную сторону (t < 0)
    const l = Math.hypot(c - a, e - b) || 1, w = W / 2 * Math.pow(1 - t, 0.8);
    L.push([x - (e - b) / l * w, y + (c - a) / l * w]); R.push([x + (e - b) / l * w, y - (c - a) / l * w]);
  }
  return [...L, ...R.reverse()];
};
const TAL_U = [
  [[[40, 96], [12, 130], [18, 168], [52, 192]], 40],
  [[[88, 108], [80, 140], [86, 170], [100, 194]], 36],
  [[[134, 110], [160, 134], [156, 166], [128, 184]], 34],
];
const PALM_U = [[22, 74], [66, 62], [68, 54], [75, 47], [85, 44.5], [95, 47], [102, 54], [104, 64], [128, 66], [152, 92], [148, 118], [104, 124], [56, 120], [20, 108]];   // выступ под шарниром (скрыт диском) — его винт держит ладонь
const HAND_U = { rot: -130, k: 1.7, ox: 128, oy: 708, claw: 1.3, t0: -0.25 };   // claw, t0 — когти шире эскиза и уходят корнем под тыльную сторону, чтобы у корня встал винт
const handU = (pts, s) => pts.map(([x, y]) => {
  const a = HAND_U.rot * Math.PI / 180, u = (x - 85) * HAND_U.k, v = (y - 120) * HAND_U.k;
  return [MX(s, HAND_U.ox + u * Math.cos(a) - v * Math.sin(a)), HAND_U.oy + u * Math.sin(a) + v * Math.cos(a)];
});
function doorU() {
  const d = new Door();
  d.chains = []; d.typed = {};
  // деталь из нескольких многоугольников (коготь: основание и конец, между ними шов)
  const multi = (kind, polys, shape) => {
    const all = polys.flat(), xs = all.map(p => p[0]), ys = all.map(p => p[1]);
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    const uniq = q => q.filter((p, i) => Math.hypot(p[0] - q[(i + 1) % q.length][0], p[1] - q[(i + 1) % q.length][1]) > 0.5);   // острый конец — без двойной вершины
    return d.add(kind, cx, cy, x1 - x0, y1 - y0, polys.map(q => ({ poly: orient(uniq(q).map(([x, y]) => [x - cx, y - cy])) })), { shape });
  };
  const gr = [[92, 112, 66, 9, 18], [568, 112, 66, 9, 18], [56, 400, 46, 7, 14], [604, 400, 46, 7, 14]].map(([x, y, R, n, dep]) => [d.piece(gear(x, y, R, n, dep), 'gear'), x, y]);
  const arch = {};
  d.mirror(s => { const x0 = s > 0 ? 262 : 334, x1 = s > 0 ? 326 : 398, m = (x0 + x1) / 2; arch[s] = d.piece([[x0, 844], [x0, 800], ...qb([x0, 800], [x0, 766], [m, 766]), ...qb([m, 766], [x1, 766], [x1, 800]), [x1, 844]], 'arch'); });
  const MASK = [[150, 292], [510, 292], [548, 424], ...qb([548, 424], [430, 540], [330, 792], 16), ...qb([330, 792], [230, 540], [112, 424], 16)];
  const mk = (fx, fy) => d.piece(clipH(clipH(MASK, p => fx * (p[0] - 330)), p => fy * (p[1] - 450)), 'face');
  const UL = mk(-1, -1), UR = mk(1, -1), LL = mk(-1, 1), LR = mk(1, 1);
  const beak = d.piece([[300, 360], [360, 360], [388, 470], [372, 600], [330, 800], [288, 600], [272, 470]], 'beak');
  const crown = d.piece([...arc(196, 60, 20, 180, 270, 4), ...arc(464, 60, 20, 270, 360, 4), ...arc(464, 196, 20, 0, 90, 4), ...arc(196, 196, 20, 90, 180, 4)], 'hat');
  const brim = d.piece([[66, 222], ...qb([66, 222], [40, 206], [58, 196]), ...qb([58, 196], [120, 210], [330, 210]), ...qb([330, 210], [540, 210], [602, 196]), ...qb([602, 196], [620, 206], [594, 222]),
    [586, 268], ...qb([586, 268], [560, 296], [330, 296]), ...qb([330, 296], [100, 296], [74, 268])], 'hat');
  const tal = {}, ball = {}, palm = {};
  d.mirror(s => {
    palm[s] = d.piece(handU(PALM_U, s), 'palm');
    tal[s] = [];
    for (const i of [0, 2, 1]) {   // средний коготь поверх крайних — иначе ему негде встать винту
      const [P, W] = TAL_U[i];
      tal[s][i] = multi('bar', [handU(clawU(P, W * HAND_U.claw, HAND_U.t0, .5), s), handU(clawU(P, W * HAND_U.claw, .52, 1), s)], 'claw');
    }
    const [bx, by] = handU([[85, 64]], s)[0];
    ball[s] = disc(d, bx, by, 20 * HAND_U.k);
  });
  const hatL = d.latch(170, 230, 430), brimL = d.latch(250, 130, 530), collar = d.latch(580, 262, 398), hem = d.latch(800, 290, 370);
  const cheek = d.latch(476, 170, 490);
  const watch = d.strap([[420, 380], [448, 476], [398, 580]], 'bar', 62);   // цепочка монокля по щеке к воротнику
  const eye = disc(d, 240, 384, 32), mono = disc(d, 420, 380, 48);
  // шестерни — по одному особому винтику: верхние под током, боковые ржавые
  gr.forEach(([id, x, y], i) => { d.typed[d.screw(id, x, y)] = i < 2 ? 'spark' : 'rust'; });
  d.screw(hatL, 330, 170);
  d.mirror(s => { d.screw(hatL, MX(s, 240), 170, [crown]); d.screw(brimL, MX(s, 130), 250, [brim]); d.screw(brimL, MX(s, 230), 250, [brim]); });
  d.screw(brimL, 330, 250, [brim]);
  d.screw(eye, 240, 384, [UL]);
  const c1 = d.screw(mono, 420, 380, [UR, watch]), c2 = d.screw(watch, 448, 476, [cheek, LR]), c3 = d.screw(watch, 398, 580, [collar, LR]);
  d.chains.push([c1, c2, c3]);
  d.screw(cheek, 204, 476, [LL]); d.screw(cheek, 330, 476, [beak]);
  d.screw(collar, 262, 580, [LL]); d.screw(collar, 330, 580, [beak]);
  d.mirror(s => {
    d.screw(hem, MX(s, 294), 800, [arch[s]]);
    // винты когтей (подбор перебором): внешний и средний держат тыльную сторону, внутренний висит сам — у корня его накрывает средний
    [[138, 797, 1], [105, 716, 1], [64, 641, 0]].forEach(([x, y, pin], i) => d.screw(tal[s][i], MX(s, x), y, pin ? [palm[s]] : []));
    d.screw(ball[s], ...handU([[85, 64]], s)[0], [palm[s]]);   // шарнир держит и тыльную пластину руки (пользователь)
  });
  d.auto(crown, 1, { mirror: crown }); d.auto(beak, 2); d.auto(UL, 1, { mirror: UR });
  return d;
}

const RAW = { door0, door1, door2, doorK, door3, doorR, door4, door5, doorG, door6, doorF, door7, door8, doorI, door9, doorT, doorW, doorP, doorV, doorS, doorM, doorH, doorC, doorQ, doorZ, doorN, doorB, doorJ, doorA, doorX, doorL, doorY, doorD, doorE, doorO, doorU, doorB0, doorN0, doorH0, doorI0, doorI1, doorI2, doorV0, doorZ0 };   // …0 — запасные варианты, в уровнях не используются
// подгонка под поле (BUGS 34): растянуть пустоватые двери, поднять те, что снизу упираются в край поля
const FIT = {
  door4: { kx: 1.08, ky: 1.1, dy: -8 },
  door5: { kx: 1.02, dy: -10 },
  door6: { kx: 1.08, ky: 1.04, dy: 4 },
  door9: { kx: 1.12, ky: 0.96, dy: -2 },
  doorM: { dy: -20 },
  // новые двери (#70): дотянуть до краёв поля, как старые двери своих глав
  doorA: { ky: 1.07, dy: 19 },
  doorX: { ky: 1.04, dy: -4 },
  doorL: { ky: 1.1, dy: -29 },
  doorY: { kx: 1.04, ky: 1.02, dy: 4 },
  doorE: { dy: -40 },
  doorO: { ky: 1.05, dy: 14 },
};
export const LAYOUTS = Object.fromEntries(Object.entries(RAW).map(([k, f]) => [k, () => f().fix3().fit(FIT[k])]));


export { Door, arc, disc };   // для генератора дверей (tools/gen)
