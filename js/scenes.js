// scenes.js — мир Механополиса: темы глав, портал за дверью, боссы. Есть арт (art.js) — берём его, нет — рисуем кодом.
import { ART, artCanvas } from './art.js';
import { BOSS_CX, BOSS_CY, BOSS_KS } from './game.js';
import { hasRig, drawRig, drawRigDirect, RIG_PAD } from './rig.js';

// bars — металл планок (без почти белых: такие читались как замороженные), tiles — панели двери, rim — светлая обводка панелей (гл.3–4: иначе сливались с фоном), glow — свет портала
export const THEMES = [
  { bg: ['#2a1a14', '#140c0a'], glow: '#ff8a2a', glow2: '#ffd36b', bars: ['#e3c27a', '#8fb0d0', '#c98a62', '#f0b04a'], tiles: ['#77838f', '#6c7884', '#828e9b'], rim: '#ffd36b', accent: '#ff9a3c' },
  { bg: ['#10243a', '#081320'], glow: '#5ee0ff', glow2: '#e6fbff', bars: ['#9aaabb', '#f0c75a', '#c98b5a', '#7fb8e8'], tiles: ['#7a4e34', '#6c442e', '#86573a'], rim: '#ffc27a', accent: '#7fe9ff' },
  { bg: ['#1f1236', '#0d0818'], glow: '#ffe23d', glow2: '#b07bff', bars: ['#9ab4d8', '#7fcfd8', '#ffe066', '#c9a8f0'], tiles: ['#2f6f7c', '#29626e', '#367d8b'], rim: '#cfffff', accent: '#ffe23d' },
  { bg: ['#10261c', '#08140e'], glow: '#5dff9e', glow2: '#ffd84d', bars: ['#e0c860', '#a8b4c0', '#f0b070', '#9fa8f0'], tiles: ['#3f8a62', '#367a56', '#4a9a6e'], rim: '#b8ffd2', accent: '#ffd84d' },
  { bg: ['#2a1028', '#140814'], glow: '#ff5ed2', glow2: '#ffd84d', bars: ['#7fd1c8', '#c78fb0', '#b0a2c8', '#9fb8ff'], tiles: ['#8a6f9c', '#7d6390', '#977ba8'], rim: '#ffe0f6', accent: '#ff7ad9' },
];

export function gear(ctx, x, y, r, teeth, rot = 0) {
  ctx.beginPath();
  const n = teeth * 2;
  for (let i = 0; i <= n; i++) {
    const a = rot + i / n * Math.PI * 2, a2 = rot + (i + 1) / n * Math.PI * 2;
    const rr = i % 2 ? r : r * 0.82;
    ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
    ctx.lineTo(x + Math.cos(a2) * rr, y + Math.sin(a2) * rr);
  }
  ctx.closePath();
  ctx.moveTo(x + r * 0.35, y);
  ctx.arc(x, y, r * 0.35, 0, Math.PI * 2, true);
}

// Портал за дверью: проход дальше, к выходу из Механополиса
// Арт: portal{ch} — герой в проёме (переходы, победы, главный экран), portal{ch}b — тот же проём без героя (фон боя, там герой мешал)
export function makePortal(ch, boss, W = 660, H = 880, hero = false) {
  const fa = boss && !hero && ART[`fight${ch}`];
  if (fa) { const cv = artCanvas(`fight${ch}`, W, Math.round(fa.height * W / fa.width)); cv.fight = true; return cv; }   // задник боя (img/fight{ch}.webp) — сразу на всю высоту кадра, без растяжки
  const art = artCanvas(`portal${ch}${boss && !hero ? 'b' : ''}`, W, H);
  if (art && ch === 4 && boss && !hero) mute(art, 0.45, [58, 40, 92], 0.22);   // бой с Часовщиком: золото босса и мишеней не тонет в золотом фоне
  else if (art && ch !== 2 && boss && !hero) mute(art, 0.6, [30, 22, 52], 0.18);   // остальные бои холоднее и блеклее — как у голема, где босс читался лучше всех
  if (art) { art.portal = true; return art; }   // render.portalFx: живой свет из проёма
  const th = THEMES[ch];
  const cv = typeof document !== 'undefined' ? document.createElement('canvas') : null;
  if (!cv) return null;
  cv.width = W; cv.height = H;
  const g = cv.getContext('2d');
  const bg = g.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, th.bg[0]); bg.addColorStop(1, th.bg[1]);
  g.fillStyle = bg; g.fillRect(0, 0, W, H);
  // лучи
  g.save(); g.translate(W / 2, H * 0.45);
  for (let i = 0; i < 18; i++) {
    g.rotate(Math.PI * 2 / 18);
    g.fillStyle = i % 2 ? hexA(th.glow, 0.08) : hexA(th.glow2, 0.05);
    g.beginPath(); g.moveTo(0, 0); g.lineTo(-60, -900); g.lineTo(60, -900); g.closePath(); g.fill();
  }
  g.restore();
  // шестерни по углам
  g.fillStyle = 'rgba(0,0,0,.35)';
  [[40, 60, 110, 12], [W - 30, 140, 90, 10], [60, H - 80, 120, 14], [W - 60, H - 120, 80, 9]].forEach(([x, y, r, t], i) => { gear(g, x, y, r, t, i); g.fill('evenodd'); });
  // свечение
  const rg = g.createRadialGradient(W / 2, H * 0.45, 10, W / 2, H * 0.45, 330);
  rg.addColorStop(0, '#ffffff'); rg.addColorStop(0.15, th.glow2); rg.addColorStop(0.45, hexA(th.glow, 0.6)); rg.addColorStop(1, hexA(th.glow, 0));
  g.fillStyle = rg; g.fillRect(0, 0, W, H);
  // кольцо рун
  g.save(); g.translate(W / 2, H * 0.45);
  g.strokeStyle = hexA('#ffffff', 0.7); g.lineWidth = 6;
  g.beginPath(); g.arc(0, 0, 200, 0, Math.PI * 2); g.stroke();
  g.lineWidth = 2; g.beginPath(); g.arc(0, 0, 228, 0, Math.PI * 2); g.stroke();
  g.fillStyle = hexA('#ffffff', 0.8);
  for (let i = 0; i < 16; i++) {
    g.save(); g.rotate(i / 16 * Math.PI * 2); g.translate(0, -214);
    rune(g, i + ch * 3);
    g.restore();
  }
  g.restore();
  // силуэт героя в проёме (идёт к свету)
  g.save(); g.translate(W / 2, H * 0.45 + 150);
  g.fillStyle = 'rgba(20,10,30,.85)';
  g.beginPath(); g.arc(0, -92, 22, 0, Math.PI * 2); g.fill();
  g.beginPath(); g.moveTo(-26, -66); g.lineTo(26, -66); g.lineTo(34, 10); g.lineTo(-34, 10); g.closePath(); g.fill();
  g.fillRect(-24, 8, 16, 46); g.fillRect(8, 8, 16, 46);
  // отвёртка в руке светится
  g.save(); g.translate(42, -40); g.rotate(-0.7);
  g.fillStyle = th.glow2; g.fillRect(-4, -40, 8, 44);
  g.shadowColor = th.glow2; g.shadowBlur = 20; g.beginPath(); g.arc(0, -44, 7, 0, Math.PI * 2); g.fill();
  g.restore();
  g.restore();
  if (boss) { g.fillStyle = 'rgba(255,40,60,.12)'; g.fillRect(0, 0, W, H); }
  return cv;
}

function rune(g, k) {
  g.beginPath();
  switch (k % 5) {
    case 0: g.moveTo(-6, -8); g.lineTo(6, 8); g.moveTo(6, -8); g.lineTo(-6, 8); break;
    case 1: g.arc(0, 0, 7, 0, Math.PI * 2); g.moveTo(0, -10); g.lineTo(0, 10); break;
    case 2: g.moveTo(-7, 8); g.lineTo(0, -8); g.lineTo(7, 8); g.moveTo(-4, 2); g.lineTo(4, 2); break;
    case 3: g.rect(-6, -6, 12, 12); g.moveTo(-9, 0); g.lineTo(9, 0); break;
    default: g.moveTo(-7, -7); g.lineTo(7, -7); g.lineTo(-7, 7); g.lineTo(7, 7); break;
  }
  g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = 3; g.stroke();
}

export function hexA(h, a) {
  const n = parseInt(h.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

// ---------- Задник двери (фон под деталями) ----------
// Свой у каждой главы: гл.1 — дощатая дверь трущоб, гл.2 — стальная дверь завода, гл.3 — промёрзшая сталь
// в снегу и сосульках, гл.4 — щит электростанции с дорожками тока, гл.5 — латунь с шестернями и циферблатом.
// Шов посередине у всех: в победу створки разъезжаются половинками картинки.
// Ручка в центре (кроме штурвала гл.2) рисуется не в картинке, а живой — drawDoorHandle: её анимирует финал двери.
// Арт дверей (img/door*.webp) в игре не берём: был ярче деталей и спорил с ними (BUGS 13); гл.1 и 3 с ним пробовали
// смешивать — пользователь вернул старые (10-27). Все задники кодом (штурвал гл.2 живой, drawDoorHandle).
export function makeDoor(ch, W = 660, H = 880) {
  if (typeof document === 'undefined') return null;
  const old = codeDoor(ch, W, H);
  if (ch === 4) return tone(old, 0.7, 0.7, 50, [34, 20, 34], 0.25);   // латунь тусклее — плитки на ней читаются
  return old;
}
function codeDoor(ch, W, H) {
  const th = THEMES[ch];
  const cv = canvas(W, H), g = cv.getContext('2d');
  const rnd = seeded(ch * 97 + 13);
  if (ch === 0) woodDoor(g, W, H, rnd);
  else if (ch === 2) snowDoor(g, W, H, th, rnd);
  else if (ch === 3) voltDoor(g, W, H, th, rnd);
  else if (ch === 4) gearDoor(g, W, H, th, rnd);
  else steelDoor(g, W, H, th);
  return cv;
}
function canvas(W, H) { const c = document.createElement('canvas'); c.width = W; c.height = H; return c; }
// приглушить картинку: насыщенность × sat и подмес цвета tint с долей k
function mute(cv, sat, tint, k) {
  if (typeof window === 'undefined' || !window.__toneJS) { tone(cv, sat, 1, 0, tint, k); return; }   // та же формула без контраста — быстрым путём tone
  const c = cv.getContext('2d'), im = c.getImageData(0, 0, cv.width, cv.height), px = im.data;
  for (let o = 0; o < px.length; o += 4) {
    const l = px[o] * 0.3 + px[o + 1] * 0.59 + px[o + 2] * 0.11;
    for (let j = 0; j < 3; j++) px[o + j] = (l + (px[o + j] - l) * sat) * (1 - k) + tint[j] * k;
  }
  c.putImageData(im, 0, 0);
}
// насыщенность × sat, контраст × con вокруг яркости mid, подмес tint долей k
// Та же формула — одной цветовой матрицей SVG-фильтра (feColorMatrix, в sRGB): браузер делает это в разы быстрее попиксельного цикла
// в JS (дверь гл.5 и задник клетки — ~0,1 с на слабом телефоне при входе в главу). Нет ctx.filter (старый Safari) — цикл, как раньше.
let toneN = 0;
const toneIds = new Map();
function toneFilter(sat, con, mid, tint, k) {
  const key = [sat, con, mid, ...tint, k].join(',');
  let id = toneIds.get(key); if (id) return id;
  const a = (1 - k) * con * sat, b = (1 - k) * con * (1 - sat), W = [0.3, 0.59, 0.11];
  const rows = [0, 1, 2].map(j => [0, 1, 2].map(i => b * W[i] + (i === j ? a : 0)).concat(0, ((1 - k) * mid * (1 - con) + k * tint[j]) / 255).map(v => +v.toFixed(6)).join(' '));
  id = 'tone' + (++toneN);
  const NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('width', '0'); svg.setAttribute('height', '0'); svg.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden';
  svg.innerHTML = `<filter id="${id}" color-interpolation-filters="sRGB" x="0" y="0" width="1" height="1"><feColorMatrix type="matrix" values="${rows.join(' ')} 0 0 0 1 0"/></filter>`;
  document.body.appendChild(svg);
  toneIds.set(key, id); return id;
}
function tone(cv, sat, con, mid, tint, k) {
  const c = cv.getContext('2d');
  if ('filter' in c && document.body && !(typeof window !== 'undefined' && window.__toneJS)) {   // __toneJS — только для сравнения в тесте
    const tmp = canvas(cv.width, cv.height); tmp.getContext('2d').drawImage(cv, 0, 0);
    c.save(); c.globalCompositeOperation = 'copy'; c.filter = `url(#${toneFilter(sat, con, mid, tint, k)})`; c.drawImage(tmp, 0, 0); c.restore();
    return cv;
  }
  const im = c.getImageData(0, 0, cv.width, cv.height), px = im.data;
  for (let o = 0; o < px.length; o += 4) {
    const l = px[o] * 0.3 + px[o + 1] * 0.59 + px[o + 2] * 0.11;
    for (let j = 0; j < 3; j++) px[o + j] = (mid + (l + (px[o + j] - l) * sat - mid) * con) * (1 - k) + tint[j] * k;
  }
  c.putImageData(im, 0, 0);
  return cv;
}
// Ручка двери в центре, (0,0) — центр доски. u — ход открывания 0…1 (финал двери), t — время для покачивания.
// гл.1 — две ручки-рычага на створках: поворачиваются вниз, створки распахиваются; гл.3 — рычаг во льду: лёд трескается и осыпается, рычаг едет вниз;
// гл.4 — рубильник: нож поднимается и замыкает контакты, лампа загорается; гл.5 — заводной ключ: два оборота, стрелки летят.
export const HANDLE_CH = [true, true, true, true, true];
const ease = (k) => k * k * (3 - 2 * k);
export function drawDoorHandle(g, ch, th, u = 0, t = 0) {
  if (ch === 1) {   // штурвал гл.2 — старый, кодом: в финале плавно проворачивается на 240° (три спицы — в конце он как в начале)
    wheel(g, th, ease(Math.min(1, Math.max(0, u) / 0.9)) * Math.PI * 4 / 3);
    return;
  }
  // все ручки — кодом и в покое неподвижны (часть фона двери); оживают только с началом открытия (u > 0)
  g.save(); g.lineJoin = 'round'; g.lineCap = 'round';
  if (ch === 0) {
    // две ручки-рычага в стиле арта двери: накладка с заклёпками, кованый рычаг с изгибом, деревянная рукоять.
    // Ход (u 0…0,5): нажим вниз с перелётом и пружинкой, щелчок — и створки распахиваются
    const k = u <= 0 ? 0 : Math.min(1, u / 0.5);
    const e = k <= 0 ? 0 : 1 - Math.pow(1 - k, 3) * Math.cos(k * Math.PI * 1.5);   // перелёт за упор и возврат
    const INK = '#1d1418';
    for (const sd of [-1, 1]) {
      g.save(); g.translate(sd * 27, 0);
      // накладка
      g.fillStyle = 'rgba(20,8,14,.35)'; rRect(g, -20, -42, 44, 92, 9); g.fill();   // тень
      g.fillStyle = '#4c3b45'; g.strokeStyle = INK; g.lineWidth = 4; rRect(g, -22, -46, 44, 92, 9); g.fill(); g.stroke();
      g.fillStyle = '#5f4b57'; rRect(g, -16, -40, 32, 10, 5); g.fill();   // блик кромки
      g.strokeStyle = '#33262e'; g.lineWidth = 2; g.beginPath(); g.moveTo(-14, 6); g.lineTo(-6, 12); g.lineTo(-10, 22); g.stroke();   // царапина
      for (const y of [-30, 30]) {   // заклёпки
        g.fillStyle = '#2a1f26'; g.beginPath(); g.arc(0, y, 7, 0, Math.PI * 2); g.fill();
        g.fillStyle = '#7a6672'; g.beginPath(); g.arc(-1, y - 1, 5, 0, Math.PI * 2); g.fill();
        g.fillStyle = 'rgba(255,255,255,.45)'; g.beginPath(); g.arc(-2.5, y - 2.5, 1.8, 0, Math.PI * 2); g.fill();
      }
      // рычаг: смотрит от шва наружу, ход — концом вниз (у левой створки зеркально)
      const ang = e * 0.72;
      g.rotate(sd * ang); g.scale(sd, 1);
      const path = () => { g.beginPath(); g.moveTo(0, 0); g.lineTo(26, 6); g.lineTo(82, 6); };
      g.lineJoin = 'round'; g.lineCap = 'round';
      g.strokeStyle = INK; g.lineWidth = 19; path(); g.stroke();
      g.strokeStyle = '#5b4752'; g.lineWidth = 12; path(); g.stroke();
      g.strokeStyle = 'rgba(255,255,255,.22)'; g.lineWidth = 3; g.beginPath(); g.moveTo(6, -3); g.lineTo(26, 2); g.lineTo(80, 2); g.stroke();
      g.fillStyle = '#2f242b'; g.strokeStyle = INK; g.lineWidth = 3; rRect(g, 76, -4, 10, 20, 3); g.fill(); g.stroke();   // кольцо-обойма
      // деревянная рукоять, расширяется к концу
      const grd = g.createLinearGradient(0, -8, 0, 22); grd.addColorStop(0, '#ef9a4a'); grd.addColorStop(0.55, '#c8662c'); grd.addColorStop(1, '#8e3f1c');
      g.fillStyle = grd; g.strokeStyle = INK; g.lineWidth = 4;
      g.beginPath(); g.moveTo(86, -2); g.lineTo(138, -9); g.quadraticCurveTo(150, -9, 150, 2); g.lineTo(150, 12); g.quadraticCurveTo(150, 23, 138, 23); g.lineTo(86, 15); g.closePath(); g.fill(); g.stroke();
      g.strokeStyle = 'rgba(255,230,180,.45)'; g.lineWidth = 3; g.beginPath(); g.moveTo(94, 1); g.lineTo(136, -4); g.stroke();
      g.strokeStyle = 'rgba(90,30,10,.5)'; g.lineWidth = 2; g.beginPath(); g.moveTo(104, 12); g.lineTo(128, 14); g.stroke();   // волокно
      // ось
      g.fillStyle = '#3e3038'; g.strokeStyle = INK; g.lineWidth = 3; g.beginPath(); g.arc(0, 0, 15, 0, Math.PI * 2); g.fill(); g.stroke();
      g.fillStyle = '#6f5b67'; g.beginPath(); g.arc(-2, -2, 8, 0, Math.PI * 2); g.fill();
      g.restore();
    }
  } else if (ch === 2) {
    g.fillStyle = '#3c4a5c'; g.strokeStyle = '#1e2836'; g.lineWidth = 4;
    rRect(g, -62, -112, 124, 224, 18); g.fill(); g.stroke();
    g.fillStyle = '#16202c'; rRect(g, -10, -92, 20, 184, 10); g.fill();   // прорезь
    const k = u < 0.4 ? 0 : Math.min(1, (u - 0.4) / 0.4), e = k * k * (3 - 2 * k);
    const gy = -70 + 140 * e;   // рукоять едет по прорези вниз
    g.strokeStyle = '#8a98a8'; g.lineWidth = 14; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, gy); g.stroke();
    g.fillStyle = '#c8d2dc'; g.beginPath(); g.arc(0, 0, 14, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#d04a3a'; g.strokeStyle = '#3b2645'; g.lineWidth = 4; rRect(g, -44, gy - 14, 88, 28, 14); g.fill(); g.stroke();
    // лёд: глыба с трещинами, к 0,35 рассыпается (осколки — частицы в render)
    if (u < 0.35) {
      const cr = u / 0.35;
      g.fillStyle = 'rgba(150,205,240,.5)'; g.strokeStyle = 'rgba(220,242,255,.8)'; g.lineWidth = 3;
      g.beginPath(); g.moveTo(-74, -120); g.lineTo(60, -126); g.lineTo(80, -40); g.lineTo(70, 60); g.lineTo(78, 124); g.lineTo(-66, 120); g.lineTo(-80, 30); g.closePath(); g.fill(); g.stroke();
      g.fillStyle = 'rgba(255,255,255,.3)'; g.beginPath(); g.moveTo(-60, -110); g.lineTo(-20, -112); g.lineTo(-56, -40); g.closePath(); g.fill();
      if (cr > 0) {
        g.strokeStyle = 'rgba(255,255,255,.95)'; g.lineWidth = 3;
        [[-70, -60], [70, -90], [74, 40], [-60, 110], [10, 120], [-78, 10]].forEach(([x, y], i) => {
          const q = Math.min(1, cr * 1.6 - i * 0.12); if (q <= 0) return;
          g.beginPath(); g.moveTo(0, -70); g.lineTo(x * 0.5 * q + (i % 2 ? 8 : -8) * q, -70 + (y + 70) * 0.5 * q); g.lineTo(x * q, -70 + (y + 70) * q); g.stroke();
        });
      }
    }
  } else if (ch === 3) {
    g.scale(0.68, 0.68);   // рубильник меньше: не закрывает детали
    g.fillStyle = '#2a3036'; g.strokeStyle = '#11161a'; g.lineWidth = 4;
    rRect(g, -78, -120, 156, 240, 16); g.fill(); g.stroke();
    g.fillStyle = '#ffd84d'; g.fillRect(-74, 96, 148, 12); g.fillStyle = '#1a1020'; for (let x = -74; x < 74; x += 22) g.fillRect(x, 96, 10, 12);
    const on = u >= 0.42;
    for (const x of [-26, 26]) {   // верхние контакты-губки
      g.fillStyle = on ? '#ffe9a0' : '#c98a4a'; g.strokeStyle = '#3b2645'; g.lineWidth = 3;
      rRect(g, x - 9, -104, 18, 34, 5); g.fill(); g.stroke();
    }
    // нож на шарнире внизу (y 40): открыт — наклонён к зрителю, рукоять внизу; закрыт — вверху, в губках
    const k = u <= 0 ? 0 : Math.min(1, u / 0.42), e = k * k;
    const phi = 2.2 * (1 - e);
    const gy = 40 - 110 * Math.cos(phi);
    g.strokeStyle = '#d08a48'; g.lineWidth = 9;
    for (const x of [-26, 26]) { g.beginPath(); g.moveTo(x, 40); g.lineTo(x, gy); g.stroke(); }
    g.fillStyle = '#8a8f96'; for (const x of [-26, 26]) { g.beginPath(); g.arc(x, 40, 11, 0, Math.PI * 2); g.fill(); }
    g.fillStyle = '#20262a'; g.fillRect(-32, gy - 5, 64, 10);
    const hy = gy < 40 ? gy - 40 : gy + 2;   // рукоять — с дальней от шарнира стороны
    g.fillStyle = '#e03a3a'; g.strokeStyle = '#3b2645'; g.lineWidth = 4; rRect(g, -16, hy, 32, 38, 10); g.fill(); g.stroke();
    g.fillStyle = on ? th.glow : '#7a2a2a'; if (on) { g.shadowColor = th.glow; g.shadowBlur = 26; }
    g.beginPath(); g.arc(54, -96, 10, 0, Math.PI * 2); g.fill(); g.shadowBlur = 0;
    if (on && u > 0 && u < 1) { g.strokeStyle = 'rgba(255,255,255,.9)'; g.lineWidth = 2; for (const x of [-26, 26]) zig(g, x, -100, x + (Math.random() - 0.5) * 80, -140 - Math.random() * 30, 4); }
  } else if (ch === 4) {
    // часы: в покое без десяти двенадцать; в финале минутная стрелка разгоняется на два оборота, обе встают на 12 — двери открываются
    const q = Math.min(1, Math.max(0, u) / 0.85), e = q * q * (3 - 2 * q);
    const INK = '#2a1a10';
    g.fillStyle = 'rgba(20,10,6,.35)'; g.beginPath(); g.arc(5, 8, 96, 0, Math.PI * 2); g.fill();   // тень
    g.fillStyle = '#8a6430'; g.strokeStyle = INK; g.lineWidth = 4; rRect(g, -16, -112, 32, 22, 6); g.fill(); g.stroke();   // головка завода
    g.fillStyle = '#6a4a26'; g.beginPath(); g.arc(0, 0, 94, 0, Math.PI * 2); g.fill(); g.stroke();
    const rim = g.createLinearGradient(0, -90, 0, 90); rim.addColorStop(0, '#e8c46a'); rim.addColorStop(1, '#9a6c26');
    g.strokeStyle = rim; g.lineWidth = 9; g.beginPath(); g.arc(0, 0, 84, 0, Math.PI * 2); g.stroke();
    g.fillStyle = '#e6dcc4'; g.beginPath(); g.arc(0, 0, 78, 0, Math.PI * 2); g.fill();
    if (u >= 0.85) { g.fillStyle = hexA(th.glow2, 0.35 * Math.min(1, (u - 0.85) / 0.1)); g.beginPath(); g.arc(0, 0, 78, 0, Math.PI * 2); g.fill(); }
    g.strokeStyle = '#4a3418'; g.lineCap = 'round';
    for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6, big = i % 3 === 0; g.lineWidth = big ? 6 : 3; g.beginPath(); g.moveTo(Math.cos(a) * (big ? 56 : 64), Math.sin(a) * (big ? 56 : 64)); g.lineTo(Math.cos(a) * 72, Math.sin(a) * 72); g.stroke(); }
    const up = -Math.PI / 2, mh = up - Math.PI / 3 + e * (Math.PI * 4 + Math.PI / 3), hh = up - 0.5 * (1 - e);
    g.strokeStyle = INK; g.lineWidth = 9; g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(hh) * 40, Math.sin(hh) * 40); g.stroke();
    g.strokeStyle = '#3a2614'; g.lineWidth = 5; g.beginPath(); g.moveTo(-Math.cos(mh) * 10, -Math.sin(mh) * 10); g.lineTo(Math.cos(mh) * 64, Math.sin(mh) * 64); g.stroke();
    g.fillStyle = '#8a6430'; g.strokeStyle = INK; g.lineWidth = 3; g.beginPath(); g.arc(0, 0, 10, 0, Math.PI * 2); g.fill(); g.stroke();
    g.fillStyle = th.glow; g.shadowColor = th.glow; g.shadowBlur = u > 0 ? 8 + u * 26 : 0; g.beginPath(); g.arc(0, 0, 4.5, 0, Math.PI * 2); g.fill(); g.shadowBlur = 0;
  }
  g.restore();
}
function rRect(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
function seeded(n) { return () => { n = (n * 16807) % 2147483647; return n / 2147483647; }; }
function seam(g, W, H, c = 'rgba(0,0,0,.45)') { g.fillStyle = c; g.fillRect(W / 2 - 4, 0, 8, H); }
function hazard(g, W, y, h = 34) {
  g.save(); g.beginPath(); g.rect(0, y, W, h); g.clip();
  g.fillStyle = '#ffc21a'; g.fillRect(0, y, W, h);
  g.fillStyle = '#1a1020';
  for (let x = -40; x < W + 40; x += 44) { g.beginPath(); g.moveTo(x, y + h); g.lineTo(x + 22, y + h); g.lineTo(x + 56, y); g.lineTo(x + 34, y); g.closePath(); g.fill(); }
  g.restore();
}
function rivets(g, W, H, c = 'rgba(255,255,255,.18)') {
  g.fillStyle = c;
  for (let y = 60; y < H - 40; y += 70) for (const x of [18, W / 2 - 18, W / 2 + 18, W - 18]) { g.beginPath(); g.arc(x, y, 5, 0, Math.PI * 2); g.fill(); }
}
// штурвал замка гл.2 в центре, (0,0) — центр; живой, не в картинке двери
function wheel(g, th, rot = 0) {
  g.save();
  g.fillStyle = '#2b2a33'; g.beginPath(); g.arc(0, 0, 130, 0, Math.PI * 2); g.fill();
  g.strokeStyle = th.accent; g.lineWidth = 8; g.beginPath(); g.arc(0, 0, 118, 0, Math.PI * 2); g.stroke();
  g.rotate(rot);
  g.fillStyle = '#6e6c7a'; gear(g, 0, 0, 92, 12, 0.1); g.fill('evenodd');
  g.strokeStyle = '#9a98a6'; g.lineWidth = 14; g.lineCap = 'round';
  for (let i = 0; i < 3; i++) { const a = i * Math.PI / 3; g.beginPath(); g.moveTo(Math.cos(a) * -70, Math.sin(a) * -70); g.lineTo(Math.cos(a) * 70, Math.sin(a) * 70); g.stroke(); }
  g.fillStyle = th.glow; g.shadowColor = th.glow; g.shadowBlur = 25; g.beginPath(); g.arc(0, 0, 18, 0, Math.PI * 2); g.fill();
  g.restore();
}

// заводская рамка гл.2: трубы с фланцами по бокам, клёпаная рама, шестерни в углах. Приглушённая — фон, не деталь
function factoryFrame(g, W, H) {
  const F = 22;
  for (const x of [46, W - 46]) {
    const pg = g.createLinearGradient(x - 10, 0, x + 10, 0); pg.addColorStop(0, '#30343e'); pg.addColorStop(0.45, '#5c6270'); pg.addColorStop(1, '#262a32');
    g.fillStyle = pg; g.fillRect(x - 10, 110, 20, H - 220);
    const ex = x < W / 2 ? 0 : W;   // концы трубы — коленом вбок, в раму
    for (const y of [110, H - 110]) {
      const hg = g.createLinearGradient(0, y - 10, 0, y + 10); hg.addColorStop(0, '#30343e'); hg.addColorStop(0.45, '#5c6270'); hg.addColorStop(1, '#262a32');
      g.fillStyle = hg; g.fillRect(Math.min(ex, x), y - 10, Math.abs(x - ex), 20);
      g.fillStyle = '#4a4f5c'; g.beginPath(); g.arc(x, y, 14, 0, Math.PI * 2); g.fill();   // колено
      g.fillStyle = '#5c6270'; g.beginPath(); g.arc(x - 3, y - 3, 6, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#4a4f5c'; g.fillRect(ex ? W - 30 : 24, y - 15, 6, 30);   // фланец у рамы
    }
    for (let y = 150; y < H - 120; y += 140) {   // фланцы
      g.fillStyle = '#4a4f5c'; g.fillRect(x - 15, y - 6, 30, 12);
      g.fillStyle = '#23262e'; for (const bx of [x - 10, x + 10]) { g.beginPath(); g.arc(bx, y, 2.5, 0, Math.PI * 2); g.fill(); }
    }
  }
  // клёпаная рама
  g.fillStyle = '#2b2d35';
  g.fillRect(0, 0, W, F); g.fillRect(0, H - F, W, F); g.fillRect(0, 0, F, H); g.fillRect(W - F, 0, F, H);
  g.strokeStyle = 'rgba(255,255,255,.07)'; g.lineWidth = 2; g.strokeRect(F, F, W - 2 * F, H - 2 * F);
  g.fillStyle = '#4c505c';
  for (let x = 50; x < W - 30; x += 56) for (const y of [F / 2, H - F / 2]) { g.beginPath(); g.arc(x, y, 3.5, 0, Math.PI * 2); g.fill(); }
  for (let y = 60; y < H - 30; y += 56) for (const x of [F / 2, W - F / 2]) { g.beginPath(); g.arc(x, y, 3.5, 0, Math.PI * 2); g.fill(); }
  // шестерни в углах: большая наполовину за краем и малая в зацеплении
  [[0, 0, 1, 1], [W, 0, -1, 1], [0, H, 1, -1], [W, H, -1, -1]].forEach(([cx, cy, sx, sy], i) => {
    for (const [ox, oy, r, t] of [[14, 14, 74, 12], [96, 34, 34, 8]]) {
      const x = cx + sx * ox, y = cy + sy * oy, rot = i * 0.35 + (r < 40 ? 0.2 : 0);
      g.fillStyle = '#383b45'; gear(g, x, y, r, t, rot); g.fill('evenodd');
      g.strokeStyle = '#555a66'; g.lineWidth = 3; gear(g, x, y, r, t, rot); g.stroke();
      g.fillStyle = '#2a2c34'; g.beginPath(); g.arc(x, y, r * 0.32, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#5c6170'; g.beginPath(); g.arc(x, y, r * 0.14, 0, Math.PI * 2); g.fill();
    }
  });
}

// гл.2: стальная дверь завода (как было, без чёрно-жёлтых полос) в заводской рамке
function steelDoor(g, W, H, th) {
  const bg = g.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, '#5b5a66'); bg.addColorStop(0.5, '#3c3b46'); bg.addColorStop(1, '#2a2932');
  g.fillStyle = bg; g.fillRect(0, 0, W, H);
  seam(g, W, H);
  g.strokeStyle = 'rgba(255,255,255,.08)'; g.lineWidth = 2;
  for (let y = 40; y < H; y += 60) { g.beginPath(); g.moveTo(20, y); g.lineTo(W / 2 - 20, y); g.moveTo(W / 2 + 20, y); g.lineTo(W - 20, y); g.stroke(); }
  rivets(g, W, H);
  factoryFrame(g, W, H);
}

// гл.1: доски с волокнами и сучками, кованые полосы с гвоздями, балки сверху и снизу, кольцо-ручка
function woodDoor(g, W, H, rnd) {
  const pw = 66, cols = ['#7a4e2c', '#6e4527', '#835733', '#744a29'];
  for (let i = 0, x = 0; x < W; i++, x += pw) {
    g.fillStyle = cols[i % cols.length]; g.fillRect(x, 0, pw, H);
    g.strokeStyle = 'rgba(40,20,8,.35)'; g.lineWidth = 2;
    for (let k = 0; k < 5; k++) {
      const gx = x + 8 + rnd() * (pw - 16);
      g.beginPath(); g.moveTo(gx, 0);
      for (let y = 0; y <= H; y += 40) g.lineTo(gx + Math.sin(y / 90 + i + k) * 4, y);
      g.stroke();
    }
    for (let k = 0; k < 2; k++) {
      const kx = x + 14 + rnd() * (pw - 28), ky = 60 + rnd() * (H - 120);
      g.fillStyle = 'rgba(50,25,10,.5)'; g.beginPath(); g.ellipse(kx, ky, 7, 11, 0, 0, Math.PI * 2); g.fill();
      g.strokeStyle = 'rgba(50,25,10,.35)'; g.beginPath(); g.ellipse(kx, ky, 12, 19, 0, 0, Math.PI * 2); g.stroke();
    }
    g.fillStyle = 'rgba(25,12,4,.6)'; g.fillRect(x + pw - 3, 0, 3, H);   // щель между досками
  }
  seam(g, W, H, 'rgba(20,10,4,.7)');
  for (const y of [0, H - 40]) {   // балки
    const gr = g.createLinearGradient(0, y, 0, y + 40); gr.addColorStop(0, '#5a3a20'); gr.addColorStop(1, '#3e2814');
    g.fillStyle = gr; g.fillRect(0, y, W, 40);
    g.fillStyle = 'rgba(0,0,0,.3)'; g.fillRect(0, y + (y ? 0 : 36), W, 4);
    g.fillStyle = '#2a2a2e'; for (let x = 24; x < W; x += 82) { g.beginPath(); g.arc(x, y + 20, 6, 0, Math.PI * 2); g.fill(); }
  }
  for (const y of [190, H - 230]) for (const [x0, x1] of [[22, W / 2 - 14], [W / 2 + 14, W - 22]]) {   // кованые полосы
    g.fillStyle = '#3a3438'; g.fillRect(x0, y, x1 - x0, 30);
    g.fillStyle = 'rgba(255,255,255,.1)'; g.fillRect(x0, y, x1 - x0, 4);
    g.fillStyle = 'rgba(0,0,0,.3)'; g.fillRect(x0, y + 26, x1 - x0, 4);   // без рыжих потёков: на железе читались как царапины
    g.fillStyle = '#6a6268'; for (let x = x0 + 14; x < x1; x += 46) { g.beginPath(); g.arc(x, y + 15, 5, 0, Math.PI * 2); g.fill(); }
  }
}

// гл.3: тёмная холодная сталь, еле заметный узор снежинок, тонкий серый снег на балке, редкие сосульки. Льда и белого
// почти нет — по отзывам «сливается с морозными деталями», «визуальная каша»; в центре — вмёрзший рычаг (drawDoorHandle)
function snowDoor(g, W, H, th, rnd) {
  const bg = g.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, '#3a414c'); bg.addColorStop(0.5, '#2c323c'); bg.addColorStop(1, '#20252d');
  g.fillStyle = bg; g.fillRect(0, 0, W, H);
  seam(g, W, H, 'rgba(10,20,40,.5)');
  g.strokeStyle = 'rgba(220,240,255,.1)'; g.lineWidth = 2;
  for (let y = 40; y < H; y += 60) { g.beginPath(); g.moveTo(20, y); g.lineTo(W / 2 - 20, y); g.moveTo(W / 2 + 20, y); g.lineTo(W - 20, y); g.stroke(); }
  g.fillStyle = '#2a2f38'; g.fillRect(0, 0, W, 34);   // балка, тонкий снег, редкие сосульки
  g.fillStyle = '#7d8c9c';
  g.beginPath(); g.moveTo(0, 0); g.lineTo(0, 22);
  for (let x = 0; x <= W; x += 30) g.quadraticCurveTo(x + 15, 32 + rnd() * 4, x + 30, 24 + rnd() * 4);
  g.lineTo(W, 0); g.closePath(); g.fill();
  for (let x = 40; x < W; x += 90 + rnd() * 60) {
    const l = 18 + rnd() * 34, w = 5 + rnd() * 4;
    const ic = g.createLinearGradient(0, 34, 0, 34 + l); ic.addColorStop(0, 'rgba(150,175,200,.55)'); ic.addColorStop(1, 'rgba(120,150,180,.05)');
    g.fillStyle = ic; g.beginPath(); g.moveTo(x - w, 36); g.lineTo(x + w, 36); g.lineTo(x, 36 + l); g.closePath(); g.fill();
  }
  g.fillStyle = '#2a2f38'; g.fillRect(0, H - 34, W, 34);   // сугробы
  g.fillStyle = '#6f7d8c';
  g.beginPath(); g.moveTo(0, H);
  for (let x = 0; x <= W; x += 60) g.quadraticCurveTo(x + 30, H - 40 - rnd() * 10, x + 60, H - 30 - rnd() * 4);
  g.lineTo(W, H); g.closePath(); g.fill();
  // узор из снежинок: шестилучевые с веточками, полупрозрачные, по сетке со сдвигом
  g.strokeStyle = 'rgba(160,180,205,.08)'; g.lineWidth = 3; g.lineCap = 'round';
  for (let row = 0, y = 110; y < H - 60; row++, y += 120) for (let x = row % 2 ? 110 : 50; x < W; x += 120) {
    const r = 24 + rnd() * 10;
    g.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = i * Math.PI / 3, cx = Math.cos(a), cy = Math.sin(a);
      g.moveTo(x, y); g.lineTo(x + cx * r, y + cy * r);
      const bx = x + cx * r * 0.6, by = y + cy * r * 0.6;
      g.moveTo(bx, by); g.lineTo(bx + Math.cos(a + 0.8) * r * 0.3, by + Math.sin(a + 0.8) * r * 0.3);
      g.moveTo(bx, by); g.lineTo(bx + Math.cos(a - 0.8) * r * 0.3, by + Math.sin(a - 0.8) * r * 0.3);
    }
    g.stroke();
  }
  rivets(g, W, H, 'rgba(200,210,225,.2)');
}

// гл.4: тёмно-синий щит в сетке (не зелёный, как детали главы), янтарные и голубые дорожки тока, знаки «Высокое напряжение»; в центре — рубильник (drawDoorHandle)
// кабели по боковым краям щита: 3 провода с провисом между медными скобами
function cables(g, W, H, rnd) {
  g.save(); g.globalAlpha = 0.5;   // бледные: обрамление, а не деталь
  const cols = ['#2a2d3a', '#33303a', '#262a36'];
  for (const side of [0, 1]) {
    const ys = [40]; while (ys[ys.length - 1] < H - 120) ys.push(ys[ys.length - 1] + 150 + rnd() * 70);
    ys.push(H - 40);
    for (let c = 0; c < 3; c++) {
      const x = side ? W - 14 - c * 11 : 14 + c * 11;
      g.lineCap = 'round'; g.strokeStyle = '#0c0d14'; g.lineWidth = 12;
      const path = () => { g.beginPath(); g.moveTo(x, ys[0]); for (let i = 1; i < ys.length; i++) { const sag = (side ? -1 : 1) * (8 + c * 4); g.quadraticCurveTo(x + sag, (ys[i - 1] + ys[i]) / 2, x, ys[i]); } };
      path(); g.stroke();
      g.strokeStyle = cols[c]; g.lineWidth = 8; path(); g.stroke();
      g.strokeStyle = 'rgba(255,255,255,.12)'; g.lineWidth = 2; g.save(); g.translate(-2, 0); path(); g.stroke(); g.restore();
    }
    for (const y of ys) {   // скоба
      const x0 = side ? W - 46 : 4;
      g.fillStyle = '#5c4030'; rRect(g, x0, y - 9, 42, 18, 4); g.fill();
      g.fillStyle = '#9a6a44'; rRect(g, x0 + 2, y - 7, 38, 6, 3); g.fill();
      g.fillStyle = '#2a1c14'; for (const bx of [x0 + 8, x0 + 34]) { g.beginPath(); g.arc(bx, y + 2, 2.5, 0, Math.PI * 2); g.fill(); }
    }
  }
  g.restore();
}
function voltDoor(g, W, H, th, rnd) {
  const bg = g.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, '#1d2033'); bg.addColorStop(1, '#10121e');
  g.fillStyle = bg; g.fillRect(0, 0, W, H);
  g.strokeStyle = 'rgba(140,160,255,.06)'; g.lineWidth = 1;
  for (let x = 0; x < W; x += 30) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke(); }
  for (let y = 0; y < H; y += 30) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
  g.lineCap = 'round'; g.lineJoin = 'round';
  for (let k = 0; k < 18; k++) {   // дорожки под 90° с контактами на концах
    let x = 45 + Math.round(rnd() * 19) * 30, y = 75 + Math.round(rnd() * 24) * 30;
    const pts = [[x, y]];
    // дорожки не выходят за край щита (раньше обрывались краем картинки и кабель-каналом — выглядело как разрыв)
    for (let i = 0; i < 4; i++) { const d = (rnd() < 0.5 ? -1 : 1) * 30 * (2 + Math.floor(rnd() * 4)); if (i % 2) y = Math.max(75, Math.min(H - 75, y + d)); else x = Math.max(45, Math.min(W - 45, x + d)); pts.push([x, y]); }
    const col = k % 3 ? '#ffb347' : '#4fd8ff';   // не зелёные — зелёные детали главы на них не теряются
    g.shadowColor = col; g.shadowBlur = 5; g.strokeStyle = hexA(col, 0.2); g.lineWidth = 4;
    g.beginPath(); pts.forEach(([px, py], i) => i ? g.lineTo(px, py) : g.moveTo(px, py)); g.stroke();
    g.shadowBlur = 0; g.fillStyle = hexA(col, 0.45);
    for (const [px, py] of [pts[0], pts[pts.length - 1]]) { g.beginPath(); g.arc(px, py, 6, 0, Math.PI * 2); g.fill(); }
  }
  cables(g, W, H, rnd);
  seam(g, W, H, 'rgba(0,0,0,.6)');
  hazard(g, W, 0); hazard(g, W, H - 34);
  g.fillStyle = 'rgba(16,18,30,.35)'; g.fillRect(0, 0, W, 34); g.fillRect(0, H - 34, W, 34);   // полосы тусклее — щит не спорит с деталями
  g.globalAlpha = 0.55;
  for (const [x, y] of [[W * 0.25, 150], [W * 0.75, 150], [W * 0.25, H - 170], [W * 0.75, H - 170]]) {   // «Высокое напряжение»
    g.save(); g.translate(x, y);
    g.fillStyle = '#ffd84d'; g.strokeStyle = '#1a1020'; g.lineWidth = 5; g.lineJoin = 'round';
    g.beginPath(); g.moveTo(0, -38); g.lineTo(40, 32); g.lineTo(-40, 32); g.closePath(); g.fill(); g.stroke();
    g.fillStyle = '#1a1020'; g.beginPath(); g.moveTo(4, -20); g.lineTo(-10, 6); g.lineTo(2, 6); g.lineTo(-6, 26); g.lineTo(12, -2); g.lineTo(0, -2); g.closePath(); g.fill();
    g.restore();
  }
  g.globalAlpha = 1;
}

// гл.5: латунный лист, гравированные шестерни, патина, медные полосы с делениями, циферблат в центре
function gearDoor(g, W, H, th, rnd) {
  const bg = g.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, '#6e5232'); bg.addColorStop(0.5, '#4f3a24'); bg.addColorStop(1, '#3a2a1a');
  g.fillStyle = bg; g.fillRect(0, 0, W, H);
  const gs = [[110, 170, 95, 12], [235, 300, 60, 8], [90, 430, 80, 10], [560, 160, 85, 11], [440, 290, 58, 8], [575, 420, 75, 10], [120, 690, 100, 13], [270, 610, 50, 7], [540, 700, 105, 13], [395, 615, 55, 7]];
  gs.forEach(([x, y, r, t], i) => {
    g.fillStyle = i % 2 ? 'rgba(255,214,120,.1)' : 'rgba(0,0,0,.22)'; gear(g, x, y, r, t, i * 0.4); g.fill('evenodd');
    g.strokeStyle = 'rgba(255,214,120,.18)'; g.lineWidth = 2; gear(g, x, y, r, t, i * 0.4); g.stroke();
    g.strokeStyle = 'rgba(0,0,0,.25)'; g.lineWidth = 3;
    for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + i; g.beginPath(); g.moveTo(x + Math.cos(a) * r * 0.36, y + Math.sin(a) * r * 0.36); g.lineTo(x + Math.cos(a) * r * 0.74, y + Math.sin(a) * r * 0.74); g.stroke(); }
  });
  for (let k = 0; k < 10; k++) { g.fillStyle = `rgba(90,160,130,${0.05 + rnd() * 0.07})`; g.beginPath(); g.ellipse(rnd() * W, rnd() * H, 20 + rnd() * 40, 10 + rnd() * 20, rnd() * 3, 0, Math.PI * 2); g.fill(); }
  seam(g, W, H, 'rgba(30,18,8,.6)');
  for (const y of [0, H - 36]) {   // медные полосы с делениями
    const gr = g.createLinearGradient(0, y, 0, y + 36); gr.addColorStop(0, '#e0b860'); gr.addColorStop(1, '#a8782c');
    g.fillStyle = gr; g.fillRect(0, y, W, 36);
    g.fillStyle = '#4a3418'; for (let x = 10, i = 0; x < W; x += 22, i++) { const l = i % 5 ? 8 : 14; g.fillRect(x, y ? y + 4 : 32 - l, 3, l); }
  }
  rivets(g, W, H, 'rgba(255,220,140,.3)');
}

// Клетка: задник двери главы → силуэт босса → решётка поверх (его броню мы и откручиваем).
// Силуэт там же и того же размера, что босс в начале боя (bossOffset в render.js) — без скачка при переходе.
export const CAGE_DY = 80, CAGE_S = 0.88;
// дверь главы за клеткой — тусклая и тёмная, почти без цвета: не спорит с деталями (в начале боя она же разъезжается)
export function makeCageBack(ch, W = 660, H = 880) {
  if (typeof document === 'undefined') return null;
  const th = THEMES[ch], cv = canvas(W, H), g = cv.getContext('2d');
  g.drawImage(makeDoor(ch, W, H), 0, 0);
  const n = parseInt(th.bg[1].slice(1), 16);
  tone(cv, 0.3, 0.45, 34, [n >> 16, (n >> 8) & 255, n & 255], 0.45);
  const bg = g.createRadialGradient(W / 2, H / 2, 60, W / 2, H / 2, 560);
  bg.addColorStop(0, hexA(th.glow, 0.1)); bg.addColorStop(1, 'rgba(0,0,0,.35)');
  g.fillStyle = bg; g.fillRect(0, 0, W, H);
  return cv;
}
export const CAGE_A = 0.7;   // прозрачность прутьев клетки (и в render.drawCage, чтобы при открытии не было скачка)
export function makeCage(ch, W = 660, H = 880) {
  if (typeof document === 'undefined') return null;
  const cv = canvas(W, H), back = makeCageBack(ch, W, H), bars = canvas(W, H), g = bars.getContext('2d');
  // прутья — как drawCage в render.js (их и ломает босс), с бликом металла
  const bar = (x, y, w, h, vert) => {
    const gr = vert ? g.createLinearGradient(x, 0, x + w, 0) : g.createLinearGradient(0, y, 0, y + h);
    gr.addColorStop(0, '#45434f'); gr.addColorStop(0.35, '#6f6d7c'); gr.addColorStop(1, '#3a3842');   // мягче контраст (пользователь 11-03: прутья отвлекали от винтиков)
    g.fillStyle = gr; g.fillRect(x, y, w, h);
    g.strokeStyle = 'rgba(12,11,16,.6)'; g.lineWidth = 1.5; g.strokeRect(x, y, w, h);
  };
  // прутья на 20% тоньше (18 → 14, 24 → 19) и полупрозрачные: за дверью не спорят с винтиками (пользователь 11-03)
  g.globalAlpha = CAGE_A;
  g.fillStyle = 'rgba(0,0,0,.25)';
  for (let x = 30; x < W; x += 75) g.fillRect(x - 2, 0, 14, H);   // тень прутьев на задник
  for (let x = 30; x < W; x += 75) bar(x - 7, 0, 14, H, true);
  bar(0, 62, W, 19, false); bar(0, H - 81, W, 19, false);
  g.globalAlpha = 1;
  const c = cv.getContext('2d');
  c.drawImage(back, 0, 0); cageBoss(c, ch, 0); c.drawImage(bars, 0, 0);
  cv.cage = { ch, back, bars };   // босс из частей шевелится за решёткой — render рисует слои вживую (drawCageLive)
  return cv;
}
function cageBoss(g, ch, time) {
  g.save(); g.translate(BOSS_CX, BOSS_CY + CAGE_DY); g.scale(BOSS_KS[ch] * CAGE_S, BOSS_KS[ch] * CAGE_S);
  drawBossBody(g, ch, time, { silhouette: true });
  g.restore();
}
// клетка с живым боссом: задник, силуэт в айдле, прутья (картинка клетки — из makeCage)
export function drawCageLive(g, pic, x, y, w, h, time) {
  const { ch, back, bars } = pic.cage;
  if (!hasRig(ch)) { g.drawImage(pic, x, y, w, h); return; }
  g.drawImage(back, x, y, w, h);
  g.save(); g.translate(x, y); g.scale(w / pic.width, h / pic.height); cageBoss(g, ch, time); g.restore();
  g.drawImage(bars, x, y, w, h);
}

// клетка без задника (задник рисует WebGL-слой, render.backGL): босс шевелится и решётка поверх
export function drawCageFront(g, pic, x, y, w, h, time) {
  const { ch, bars } = pic.cage;
  if (!hasRig(ch)) return;
  g.save(); g.translate(x, y); g.scale(w / pic.width, h / pic.height); cageBoss(g, ch, time); g.restore();
  g.drawImage(bars, x, y, w, h);
}

// ---------- Боссы в полный рост. Центр (0,0) = BOSS_CX/BOSS_CY ----------
// o: { silhouette, cast (0..1) }
// Спрайт 1200×1320 рисуется 600×660 единиц: центр босса — точка (600, 680) картинки, ноги около +240
export const SPRITE = { x: -300, y: -340, w: 600, h: 660 };
let SILCV = null;
function silhouetteOf(cv) {
  if (!SILCV) { SILCV = document.createElement('canvas'); SILCV.width = cv.width; SILCV.height = cv.height; }
  const g = SILCV.getContext('2d');
  g.globalCompositeOperation = 'copy'; g.drawImage(cv, 0, 0);
  g.globalCompositeOperation = 'source-in'; g.fillStyle = '#000'; g.fillRect(0, 0, cv.width, cv.height);
  g.globalCompositeOperation = 'source-over';
  return SILCV;
}
export function drawBossBody(g, ch, time, o = {}) {
  const sil = !!o.silhouette;
  if (hasRig(ch) && typeof document !== 'undefined') {   // босс из частей: айдл и удары — rig.js
    // прямо в g, без холста-посредника; силуэт с прозрачностью < 1 — по-старому через общий холст (иначе части просвечивают друг через друга)
    if (!o.viaCanvas && (o.direct || g.globalAlpha >= 0.999 && g.globalCompositeOperation === 'source-over') && !(g.shadowBlur > 0)) {
      const k = SPRITE.w / 800;
      g.save(); g.translate(SPRITE.x, SPRITE.y); g.scale(k, k);
      drawRigDirect(g, ch, time, o.st, !sil && o.cast > 0, sil);
      g.restore();
      return;
    }
    let cv = drawRig(ch, time, o.st, !sil && o.cast > 0);
    if (sil) cv = silhouetteOf(cv);
    const k = SPRITE.w / 800;
    g.drawImage(cv, SPRITE.x - RIG_PAD * k, SPRITE.y - RIG_PAD * k, cv.width * k, cv.height * k);
    return;
  }
  const im = ART[sil ? `boss${ch}_sil` : o.cast > 0 ? `boss${ch}_cast` : `boss${ch}`] || ART[`boss${ch}`];
  if (im) {   // дыхание: чуть тянется вверх от ног
    const b = 1 + Math.sin(time * 2.4 + ch) * 0.012, feet = 240;
    g.save(); g.translate(0, feet); g.scale(1 / Math.sqrt(b), b); g.translate(0, -feet);
    g.drawImage(im, SPRITE.x, SPRITE.y, SPRITE.w, SPRITE.h);
    g.restore();
    return;
  }
  const P = (c) => sil ? '#0e0c12' : c;
  const ink = sil ? '#0e0c12' : '#1a1020';
  const eye = sil ? THEMES[ch].glow : (o.cast > 0 ? '#ff2a3a' : '#ffe23d');
  g.lineWidth = 6; g.strokeStyle = ink; g.lineJoin = 'round'; g.lineCap = 'round';
  const blob = (fill, fn) => { g.fillStyle = P(fill); g.beginPath(); fn(); g.fill(); g.stroke(); };
  const sw = Math.sin(time * 3) * 6;
  if (ch === 0) { // крыс-механик
    g.strokeStyle = P('#7a4a30'); g.lineWidth = 16;
    g.beginPath(); g.moveTo(90, 150); g.quadraticCurveTo(230, 160 + sw, 210, 40); g.stroke();
    g.lineWidth = 6; g.strokeStyle = ink;
    blob('#8a5a3a', () => g.ellipse(0, 40, 150, 175, 0, 0, Math.PI * 2));
    blob('#b07a52', () => g.ellipse(0, 70, 90, 110, 0, 0, Math.PI * 2));
    for (const s of [-1, 1]) {
      blob('#8a5a3a', () => g.arc(s * 85, -215, 50, 0, Math.PI * 2));
      blob('#d98a7a', () => g.arc(s * 85, -215, 26, 0, Math.PI * 2));
      blob('#6d6a78', () => { g.moveTo(s * 120, 20); g.lineTo(s * 175, 70 + sw * s); g.lineTo(s * 150, 100); g.lineTo(s * 105, 60); });
      blob('#6d6a78', () => g.ellipse(s * 70, 205, 45, 22, 0, 0, Math.PI * 2));
    }
    blob('#9a6a48', () => g.ellipse(0, -140, 105, 85, 0, 0, Math.PI * 2));
    blob('#d98a7a', () => g.arc(0, -95, 16, 0, Math.PI * 2));
    for (const s of [-1, 1]) { g.fillStyle = eye; g.beginPath(); g.arc(s * 42, -155, 16, 0, Math.PI * 2); g.fill(); }
    if (!sil) { g.strokeStyle = '#fff'; g.lineWidth = 3; for (const s of [-1, 1]) for (let i = 0; i < 3; i++) { g.beginPath(); g.moveTo(s * 30, -100 + i * 8); g.lineTo(s * 100, -110 + i * 14); g.stroke(); } }
  } else if (ch === 1) { // ржавый страж
    for (const s of [-1, 1]) {
      blob('#8a5a3a', () => g.rect(s * 95 - 30, 150, 60, 80));
      blob('#9a6a3a', () => g.rect(s * 175 - 35, -40 + sw * s, 70, 150));
      blob('#7a4a2a', () => g.arc(s * 175, 130 + sw * s, 48, 0, Math.PI * 2));
      blob('#b07a40', () => g.arc(s * 150, -95, 60, Math.PI, 0));
    }
    blob('#a8703a', () => g.rect(-145, -120, 290, 280));
    blob('#7a4a2a', () => g.rect(-110, -90, 220, 110));
    blob('#a8703a', () => g.rect(-75, -240, 150, 110));
    g.fillStyle = eye; g.fillRect(-55, -200, 110, 26);
    if (!sil) { g.fillStyle = 'rgba(60,20,0,.5)'; for (let i = 0; i < 9; i++) { g.beginPath(); g.arc(-120 + (i * 53) % 240, -60 + (i * 71) % 200, 8 + i % 3 * 4, 0, Math.PI * 2); g.fill(); } }
  } else if (ch === 2) { // морозный голем
    for (const s of [-1, 1]) {
      blob('#8fb8d8', () => { g.moveTo(s * 120, -60); g.lineTo(s * 210, sw * s); g.lineTo(s * 200, 110); g.lineTo(s * 130, 90); g.closePath(); });
      blob('#6f98bd', () => g.rect(s * 80 - 45, 150, 90, 90));
    }
    blob('#a8d0ea', () => { g.moveTo(-150, -110); g.lineTo(150, -120); g.lineTo(170, 80); g.lineTo(100, 170); g.lineTo(-110, 170); g.lineTo(-170, 60); g.closePath(); });
    blob('#c8ecff', () => { g.moveTo(-90, -270); g.lineTo(90, -260); g.lineTo(110, -130); g.lineTo(-100, -125); g.closePath(); });
    for (let i = 0; i < 5; i++) { const x = -80 + i * 40; blob('#e6fbff', () => { g.moveTo(x - 14, -265); g.lineTo(x, -320 - (i % 2) * 20); g.lineTo(x + 14, -262); g.closePath(); }); }
    for (const s of [-1, 1]) { g.fillStyle = sil ? eye : (o.cast > 0 ? eye : '#5ee0ff'); g.beginPath(); g.arc(s * 40, -200, 15, 0, Math.PI * 2); g.fill(); }
  } else if (ch === 3) { // тесла-паук
    g.strokeStyle = P('#3a3550'); g.lineWidth = 14;
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) {
      const k = Math.sin(time * 6 + i) * 8;
      g.beginPath(); g.moveTo(s * 60, 20); g.lineTo(s * (170 + i * 12), -60 + i * 70 + k); g.lineTo(s * (240 + i * 6), 40 + i * 70); g.stroke();
    }
    g.lineWidth = 6; g.strokeStyle = ink;
    blob('#5b4a7e', () => g.ellipse(0, 60, 130, 115, 0, 0, Math.PI * 2));
    blob('#4a3a6a', () => g.ellipse(0, -110, 80, 70, 0, 0, Math.PI * 2));
    for (const s of [-1, 1]) {
      blob('#c88a3a', () => g.rect(s * 70 - 12, -60, 24, 70));
      g.fillStyle = sil ? eye : THEMES[3].glow; g.beginPath(); g.arc(s * 70, -66, 14, 0, Math.PI * 2); g.fill();
    }
    for (let i = 0; i < 4; i++) { g.fillStyle = eye; g.beginPath(); g.arc(-36 + i * 24, -120 + (i % 2) * 10, 9, 0, Math.PI * 2); g.fill(); }
    if (!sil && Math.sin(time * 13) > 0.2) { g.strokeStyle = THEMES[3].glow; g.lineWidth = 3; zig(g, -70, -70, 70, -70, 6); }
  } else { // часовщик
    blob('#3a2340', () => { g.moveTo(-90, -120); g.lineTo(90, -120); g.lineTo(150, 230); g.lineTo(-150, 230); g.closePath(); });
    for (const s of [-1, 1]) blob('#2e1c34', () => { g.moveTo(s * 85, -110); g.lineTo(s * 175, 30 + sw * s); g.lineTo(s * 150, 60); g.lineTo(s * 80, -30); g.closePath(); });
    blob('#e8d8b0', () => g.arc(0, 25, 72, 0, Math.PI * 2));
    if (!sil) {
      g.strokeStyle = '#1a1020'; g.lineWidth = 5;
      g.beginPath(); g.moveTo(0, 25); g.lineTo(Math.cos(time) * 50, 25 + Math.sin(time) * 50); g.stroke();
      g.beginPath(); g.moveTo(0, 25); g.lineTo(Math.cos(time / 12) * 32, 25 + Math.sin(time / 12) * 32); g.stroke();
      g.lineWidth = 6;
    }
    blob('#d8b890', () => g.arc(0, -175, 62, 0, Math.PI * 2));
    blob('#1e1424', () => g.rect(-60, -330, 120, 105));
    blob('#1e1424', () => g.rect(-95, -235, 190, 18));
    g.fillStyle = sil ? eye : THEMES[4].accent; g.fillRect(-60, -255, 120, 14);
    g.fillStyle = eye; g.beginPath(); g.arc(-24, -180, 11, 0, Math.PI * 2); g.arc(24, -180, 11, 0, Math.PI * 2); g.fill();
    if (!sil) { g.strokeStyle = '#ffd84d'; g.lineWidth = 4; g.beginPath(); g.arc(24, -180, 19, 0, Math.PI * 2); g.stroke(); }
  }
}

export function zig(ctx, x1, y1, x2, y2, seg = 6) {
  ctx.beginPath(); ctx.moveTo(x1, y1);
  for (let i = 1; i < seg; i++) {
    const k = i / seg;
    ctx.lineTo(x1 + (x2 - x1) * k + (Math.random() - 0.5) * 22, y1 + (y2 - y1) * k + (Math.random() - 0.5) * 22);
  }
  ctx.lineTo(x2, y2); ctx.stroke();
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath(); ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
function lighten(h, f) {
  const n = parseInt(h.slice(1), 16), c = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  return `rgb(${c.map(v => Math.round(v + (255 - v) * f)).join(',')})`;
}

// Кадр вступления: Искра — волшебная отвёртка в ореоле искр, позади шестерни города
export function makeSpark(W = 640, H = 480) {
  const art = artCanvas('spark', W, H);
  if (art) return art;
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const g = cv.getContext('2d'), th = THEMES[0];
  const bg = g.createRadialGradient(W / 2, H / 2, 20, W / 2, H / 2, W * 0.7);
  bg.addColorStop(0, '#5a2e14'); bg.addColorStop(1, th.bg[1]);
  g.fillStyle = bg; g.fillRect(0, 0, W, H);
  g.fillStyle = 'rgba(255,170,80,.12)';
  gear(g, 90, 400, 120, 12, 0.2); g.fill('evenodd'); gear(g, 560, 70, 100, 10, 0.5); g.fill('evenodd');
  const halo = g.createRadialGradient(W / 2, H / 2, 10, W / 2, H / 2, 200);
  halo.addColorStop(0, 'rgba(255,230,140,.85)'); halo.addColorStop(0.4, 'rgba(255,150,50,.35)'); halo.addColorStop(1, 'rgba(255,120,40,0)');
  g.fillStyle = halo; g.fillRect(0, 0, W, H);
  g.save(); g.translate(W / 2, H / 2); g.rotate(-0.7);
  g.lineJoin = 'round'; g.strokeStyle = '#1a0f14'; g.lineWidth = 8;
  // рукоять
  const hg = g.createLinearGradient(0, -34, 0, 34); hg.addColorStop(0, '#ff9ad0'); hg.addColorStop(1, '#c43c80');
  g.fillStyle = hg; roundRect(g, -190, -36, 170, 72, 30); g.fill(); g.stroke();
  g.fillStyle = 'rgba(255,255,255,.35)'; roundRect(g, -176, -26, 140, 14, 7); g.fill();
  g.fillStyle = '#ffd36b'; roundRect(g, -30, -28, 30, 56, 8); g.fill(); g.stroke();
  // жало
  g.fillStyle = '#d8dce6'; roundRect(g, -2, -12, 170, 24, 6); g.fill(); g.stroke();
  g.beginPath(); g.moveTo(166, -12); g.lineTo(200, -4); g.lineTo(200, 4); g.lineTo(166, 12); g.closePath(); g.fill(); g.stroke();
  g.restore();
  // искры
  for (let i = 0; i < 26; i++) {
    const a = i * 2.39996, r = 70 + (i * 37) % 170, x = W / 2 + Math.cos(a) * r, y = H / 2 + Math.sin(a) * r * 0.8, s = 4 + (i % 4) * 3;
    g.fillStyle = i % 3 ? '#ffe9a0' : '#ffffff';
    g.beginPath(); g.moveTo(x, y - s * 2); g.lineTo(x + s * 0.5, y - s * 0.5); g.lineTo(x + s * 2, y); g.lineTo(x + s * 0.5, y + s * 0.5);
    g.lineTo(x, y + s * 2); g.lineTo(x - s * 0.5, y + s * 0.5); g.lineTo(x - s * 2, y); g.lineTo(x - s * 0.5, y - s * 0.5); g.closePath(); g.fill();
  }
  // глазки — Искра живая
  g.fillStyle = '#1a0f14';
  g.save(); g.translate(W / 2, H / 2); g.rotate(-0.7);
  g.beginPath(); g.ellipse(-120, -4, 7, 11, 0, 0, Math.PI * 2); g.ellipse(-86, -4, 7, 11, 0, 0, Math.PI * 2); g.fill();
  g.strokeStyle = '#1a0f14'; g.lineWidth = 4; g.beginPath(); g.arc(-103, 10, 10, 0.2, Math.PI - 0.2); g.stroke();
  g.restore();
  return cv;
}
