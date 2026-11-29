// icons.js — рисованные значки вместо эмодзи (Playgama: «эмодзи вместо иконок» не принимают).
// В строках текста эмодзи остаются как метки; при показе они заменяются значками:
//  • в DOM (подсказки, окна) — iconifyDOM() следит за страницей и подставляет <i class="ei">;
//  • на холсте — measureRich()/fillRich() рисуют текст и значки подряд.
// Значок = список фигур [path, режим, толщина]: 'f' — заливка, 's' — обводка линией (толщина в клетках 24×24).
const ICONS = {
  heart: [['M12 21s-8-5.200-8-11a4.500 4.500 0 0 1 8-2.800A4.500 4.500 0 0 1 20 10c0 5.800-8 11-8 11z', 'f']],
  rewind: [['M6.600 6.600A7.500 7.500 0 1 1 4.500 12.500', 's', 2.600], ['M2.500 3.500L9.500 5l-4.200 5z', 'f']],
  magnet: [['M6 5v7a6 6 0 0 0 12 0V5', 's', 3.800], ['M3.800 2.500h4.400v5H3.800zM15.800 2.500h4.400v5h-4.400z', 'f']],
  shield: [['M12 2l8 3v6c0 5-3.500 9-8 11-4.500-2-8-6-8-11V5z', 'f']],
  snow: [['M12 3v18M4.200 7.500l15.600 9M4.200 16.500l15.600-9', 's', 2.200], ['M9.500 4.500L12 7l2.500-2.500M9.500 19.500L12 17l2.500 2.500', 's', 1.800]],
  gear: [['M12 7a5 5 0 1 0 0 10 5 5 0 1 0 0-10', 's', 3], ['M12 2.500v3M12 18.500v3M2.500 12h3M18.500 12h3M5.300 5.300l2.100 2.100M16.600 16.600l2.100 2.100M18.700 5.300l-2.100 2.100M7.400 16.600l-2.100 2.100', 's', 3.200]],
  wind: [['M3 8h11a3 3 0 1 0-3-3M3 12h16a3 3 0 1 1-3 3M3 16h8', 's', 2.300]],
  oil: [['M12 2.500s6 6.500 6 11a6 6 0 0 1-12 0c0-4.500 6-11 6-11z', 'f']],
  mountain: [['M2 20l7-12 4 6 3-4 6 10z', 'f']],
  bolt: [['M13 2L4 14h6l-1 8 10-13h-6z', 'f']],
  spark: [['M12 2l2.500 7.500L22 12l-7.500 2.500L12 22l-2.500-7.500L2 12l7.500-2.500z', 'f']],
  wrench: [['M7 17L15.500 8.500', 's', 3.600], ['M16.500 2.500a5.500 5.500 0 1 0 5 5.500l-3.200 1-2.600-2.600z', 'f']],
  web: [['M12 2v20M3 7l18 10M3 17L21 7', 's', 1.600], ['M12 6.500l5 3v5l-5 3-5-3v-5z', 's', 1.600]],
  spider: [['M12 9.500a3.500 3.500 0 1 0 0 7 3.500 3.500 0 1 0 0-7M12 5.500a2.200 2.200 0 1 0 0 4.400 2.200 2.200 0 1 0 0-4.400', 'f'], ['M8.800 12L3 8.500M8.500 14H3M8.800 16L3 19.500M15.200 12l5.800-3.500M15.500 14h5.500M15.200 16l5.800 3.500', 's', 1.800]],
  ghost: [['M12 3a7 7 0 0 0-7 7v11l3.500-2.500L12 21l3.500-2.500L19 21V10a7 7 0 0 0-7-7zM9 9a1.300 1.300 0 1 0 0 .01zM15 9a1.300 1.300 0 1 0 0 .01z', 'e']],
  palette: [['M12 3a9 9 0 1 0 0 18c1.500 0 2-1 1.500-2s0-2 1.500-2h2a4 4 0 0 0 4-4c0-5-4-10-9-10zM7.500 11a1.300 1.300 0 1 0 0 .01zM10 7.500a1.300 1.300 0 1 0 0 .01zM14.500 7.500a1.300 1.300 0 1 0 0 .01z', 'e']],
};
const MAP = { '❤': 'heart', '⟲': 'rewind', '👻': 'ghost', '🧲': 'magnet', '🛡': 'shield', '❄': 'snow', '⚙': 'gear', '🎨': 'palette', '🛢': 'oil', '🌬': 'wind', '🏔': 'mountain', '⚡': 'bolt', '✦': 'spark', '🔧': 'wrench', '🕸': 'web', '🕷': 'spider' };
const RE = /(❤|⟲|👻|🧲|🛡|❄|⚙|🎨|🛢|🌬|🏔|⚡|✦|🔧|🕸|🕷)️?/g;
export const hasEmoji = s => { RE.lastIndex = 0; return RE.test(s); };

// ---------- холст ----------
const P2D = {};
const path = d => P2D[d] || (P2D[d] = new Path2D(d));
const px = ctx => parseFloat(/(\d+(?:\.\d+)?)px/.exec(ctx.font)?.[1]) || 24;
// значок с центром (cx, cy), размер s; ink — цвет обводки-контура (необязательно), fill — цвет значка
export function drawIcon(ctx, name, cx, cy, s, fill, ink, lw = 0) {
  const sh = ICONS[name]; if (!sh) return;
  ctx.save(); ctx.translate(cx - s / 2, cy - s / 2); ctx.scale(s / 24, s / 24);
  ctx.lineCap = ctx.lineJoin = 'round';
  for (const pass of ink ? [1, 0] : [0]) for (const [d, m, w = 2] of sh) {
    const p = path(d);
    if (pass) {   // контур под значком — как у текста
      ctx.strokeStyle = ink; ctx.lineWidth = (m === 's' ? w : 0) + lw * 24 / s * 2; ctx.stroke(p);
    } else if (m === 's') { ctx.strokeStyle = fill; ctx.lineWidth = w; ctx.stroke(p); }
    else { ctx.fillStyle = fill; ctx.fill(p, m === 'e' ? 'evenodd' : 'nonzero'); }
  }
  ctx.restore();
}
const parts = str => { const out = []; let i = 0, m; RE.lastIndex = 0; while ((m = RE.exec(str))) { if (m.index > i) out.push(str.slice(i, m.index)); out.push({ ic: MAP[m[1]] }); i = RE.lastIndex; } if (i < str.length) out.push(str.slice(i)); return out; };
// ширина строки со значками (значок — квадрат со стороной в размер шрифта)
export function measureRich(ctx, str) {
  const s = px(ctx) * 1.05; let w = 0;
  for (const p of parts(str)) w += typeof p === 'string' ? ctx.measureText(p).width : s;
  return w;
}
// строка по центру (x, y), как fillText с textAlign center; ink — цвет контура (stroke), fill — цвет
export function fillRich(ctx, str, x, y, fill, ink, lw = 0) {
  const ps = parts(str), s = px(ctx) * 1.05, saveAlign = ctx.textAlign;
  let total = 0; for (const p of ps) total += typeof p === 'string' ? ctx.measureText(p).width : s;
  let cx = x - total / 2; ctx.textAlign = 'left';
  for (const p of ps) {
    if (typeof p === 'string') {
      if (ink) { ctx.lineWidth = lw; ctx.strokeStyle = ink; ctx.lineJoin = 'round'; ctx.strokeText(p, cx, y); }
      ctx.fillStyle = fill; ctx.fillText(p, cx, y); cx += ctx.measureText(p).width;
    } else { drawIcon(ctx, p.ic, cx + s / 2, y, s * 0.92, fill, ink, lw / 2); cx += s; }
  }
  ctx.textAlign = saveAlign;
}

// ---------- DOM ----------
const svg = name => {
  const body = ICONS[name].map(([d, m, w = 2]) => m === 's' ? `<path d="${d}" fill="none" stroke="#000" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>` : `<path d="${d}" fill="#000"${m === 'e' ? ' fill-rule="evenodd"' : ''}/>`).join('');
  return `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">${body}</svg>`)}")`;
};
function walk(node) {
  if (node.nodeType === 3) {
    if (!hasEmoji(node.nodeValue) || /^(SCRIPT|STYLE|TEXTAREA)$/.test(node.parentNode?.nodeName)) return;
    const frag = document.createDocumentFragment();
    for (const p of parts(node.nodeValue)) {
      if (typeof p === 'string') frag.append(p);
      else { const i = document.createElement('i'); i.className = 'ei ei-' + p.ic; i.style.setProperty('--m', svg(p.ic)); frag.append(i); }
    }
    node.replaceWith(frag);
  } else if (node.nodeType === 1 && !(node.classList && node.classList.contains('ei'))) [...node.childNodes].forEach(walk);
}
export function iconifyDOM(root = document.body) {
  walk(root);
  new MutationObserver(ms => { for (const m of ms) { if (m.type === 'characterData') walk(m.target); else m.addedNodes.forEach(walk); } })
    .observe(root, { childList: true, subtree: true, characterData: true });
}
