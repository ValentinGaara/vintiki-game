// render.js — Canvas 2D, частицы. Только читает состояние игры.
import { SHIELD_DY } from './game.js';
import { BOARD_W, BOARD_H, HEAD_R, localToWorld, plateDist, T_UNSCREW, T_ENTER, T_CLOSE, T_LEAVE, MAGNET_R, BOSS_CX, BOSS_CY, BOSS_KS, BOSS_ANCHORS, BOSS_PARTS, SLING, SLING_K, PULL_MAX, PG, INTRO_T, WALL_Y, WALL_W, WALL_H, WALL_HP, BELT_N, OIL_T, WIND_T, ARC_Y, WEB_T, PEND, WHEEL_T } from './game.js';
// CAGE_DY, CAGE_S — силуэт на картинке клетки ниже центра боя (scenes.js)
const CAGE_T = 1.3, JUMP_T = 2.5, DOOR_T = [2.6, 3.5];   // появление босса: решётка разъехалась, приземление, дверь за ним открылась
import { rigTrack, rigLeapScale, hasRig, rigAnchorPoints, rigKick, rigImage, rigPieces, drawRig, rigPoint, rigImages, rigPose } from './rig.js';
import { ART } from './art.js';
import { GLLayer } from './gl.js';
const RGB = new Map();
const rgbOf = h => { let v = RGB.get(h); if (!v) { const n = parseInt(h.slice(1), 16); v = h.length === 4 ? [((n >> 8) & 15) * 17, ((n >> 4) & 15) * 17, (n & 15) * 17] : [(n >> 16) & 255, (n >> 8) & 255, n & 255]; RGB.set(h, v); } return v; };
import { measureRich, fillRich, drawIcon } from './icons.js';
import { t as i18n, plural } from './i18n.js';
import { THEMES, SPRITE, drawBossBody, drawCageLive, drawCageFront, gear, zig, hexA, drawDoorHandle, CAGE_DY, CAGE_S, CAGE_A } from './scenes.js';
const LATCH = { base: '#9aa1b2', dark: '#2b2a33', light: '#d8dce6' };

// Кадр 720 в ширину; высота — по экрану (1280 … FH_MAX): на вытянутых телефонах лишняя высота делится
// между отступами — шапка чуть ниже, доска по центру, лоток ниже, — вместо пустых полос сверху и снизу.
export const FW = 720, FH0 = 1280, FH_MAX = 1600;
export let FH = FH0;
export const LAY = { top: 0, board: 0, bottom: 0 };   // насколько сдвинуты шапка, доска и низ против кадра 1280
export function setFrameH(h) {
  FH = Math.max(FH0, Math.min(FH_MAX, Math.round(h)));
  const E = FH - FH0;
  // 11-28, пользователь: шапка, доска и низ вплотную, как на 9:16 (было 0,3 / 0,55 / 0,8 — промежутки на высоких телефонах); лишняя высота — поровну сверху и снизу
  LAY.top = LAY.board = LAY.bottom = Math.round(E * 0.5);
  BY = 236 + LAY.board; BOX_Y = 108 + LAY.top; TRAY_Y = 1198 + LAY.bottom;
  return LAY;
}
// Горизонтальный экран (ПК, планшет боком, 4:3): кадр шире столбца 720 — шапка, капсулы, лоток и способности уходят в боковые
// колонки, а по высоте виден только кусок столбца LAND_Y0…LAND_Y1 (доска, рогатка), поэтому доска крупнее (~1,2×).
// VIEW — кадр в логических px; точка столбца (x, y) рисуется в (x + VIEW.x, y + VIEW.y); боковая колонка шириной VIEW.x
// тест (пользователь 11-10): капсулы над доской, как на телефоне, а не столбиком справа — видимая полоса начинается выше, с их строки
export const LAND_BOX_TOP = true;
export const LAND_Y0 = LAND_BOX_TOP ? 76 : 206, LAND_Y0_BOSS = 206, LAND_Y1 = 1150, SIDE_MIN = 340;   // Y1 — низ рамки поля: под ней была пустая полоса (пользователь 11-09)
export const VIEW = { land: false, w: FW, h: FH0, x: 0, y: 0 };
export function setView(land, w, h, x, y) { Object.assign(VIEW, { land, w, h, x, y }); }
// центр левой колонки: в узком окне — посередине колонки, в широком — до 75 ближе к полю, зеркально капсулам справа (пользователь)
export const leftColX = () => -Math.min(VIEW.x / 2, 105);   // ПК: колонки вплотную к полю, а не у краёв экрана (пользователь 11-09; 11-10 — ещё на 25 ближе)
export const rightColX = () => FW + Math.min(VIEW.x / 2, 180);
// цвет атаки босса: полоса каста, надпись и вспышка
const MELT_T = 1.3;   // сколько тает лёд на деталях после снятия ледяного винтика
const QUIP_T = 1.8;   // сколько висит реплика босса
const BG_GEARS = [[60, 300, 130, 14, 1], [690, 520, 110, 12, -1], [40, 900, 100, 11, -1], [700, 1080, 140, 15, 1], [360, 40, 90, 10, 1]];   // x, y, r, зубцы, направление
const LINK_W = 26, LINK_H = 18;   // картинка звена цепи (эллипс 9×4,5 + обводка 6,5)
const HANDLE_R = 200;   // поле картинки ручки двери (в покое ручки меньше: самая большая — штурвал, r ≈ 160)
// готовую картинку не пересобирать при снижении качества: подходит, если она не хуже нужной и не больше чем вдвое крупнее
const spOk = (have, kk) => have >= kk - 1e-6 && have <= kk * 2.2;
// покадровые эффекты из листов img/fx (D:\AI_assets): часы — Pipoya TimeMagic, дым — craftpix cartoon smoke. [файл, кадр, колонок, кадров]
const FX = Object.fromEntries(Object.entries({ clockGreen: ['clock_green', 192, 5, 15], clockGold: ['clock_gold', 192, 5, 20], smoke: ['smoke_boom', 256, 4, 16] })
  .map(([k, [f, s, cols, n]]) => { const img = typeof Image !== 'undefined' ? new Image() : null; return [k, { img, s, cols, n, f }]; }));
// листы эффектов (~0,7 МБ) нужны только в боях — грузятся вместе с боевым артом, после меню (main.js lateLoad)
export function loadFx() { for (const o of Object.values(FX)) if (o.img && !o.img.src) { o.img.src = `img/fx/${o.f}.webp`; o.img.decode?.().catch(() => {}); } }   // decode() — распаковка в фоне до первого взрыва
// тень под ногами каждого босса: низ подошв в покое (по ригу, кадр 800×880 → -340 + y·0,75), было 245 у всех — у стража и паука висела ниже ног
const SHADOW_Y = [240, 205, 245, 202, 233];
const SPELL_COL = { strike: '#ff3a4a', volley: '#ff7a2a', clock: '#ffc84a', oil: '#b48cff', shield: '#5ee0ff', freeze: '#5ee0ff', recolor: '#ffd36b', blizzard: '#bfefff', avalanche: '#dff4ff', frost: '#8fe3ff', chain: '#fff35a', blink: '#c79bff', rewind: '#7dff9a', timestop: '#ffd36b', web: '#e8f0ff', drones: '#5dff9e' };
export const BX = 30;                  // доска в кадре
export const SLING_S = 1.0;            // масштаб рисунка рогатки в бою (1,25 было слишком крупно — пользователь); физика и прицел — по SLING
export let BY = 236;
export const BOX_W = 250, BOX_H = 96;   // капсула без верхней планки: только гнёзда (по эскизу пользователя)
export let BOX_Y = 108;
export const BOX_CX = [235, 515];   // капсулы чуть правее: слева от них — сердца
export function boxPos(i) { if (VIEW.land && LAND_BOX_TOP) return { x: FW / 2 + (i ? 145 : -145), y: BOX_Y + BOX_H / 2 };   // над доской — зеркально от её середины
  return VIEW.land ? { x: rightColX(), y: -VIEW.y + 250 + i * 120 } : { x: BOX_CX[i], y: BOX_Y + BOX_H / 2 }; }   // на горизонтальном — столбиком в правой колонке
export let TRAY_Y = 1198;   // лоток в одной строке с кнопками способностей
// где лоток: по центру кадра, а когда внизу есть способности — между Перемоткой (слева) и Магнитом (справа)
// лоток по центру кадра (ось доски); со способностями — между Перемоткой (до x 106) и Магнитом (от x 516):
// 3 ячейки по центру, 4–5 (запасные) не влезают симметрично — сдвигаются влево, правый край у Магнита
let trayBox = { lo: 40, hi: 680 };
export function setTrayRoom(withAbilities) { trayBox = withAbilities ? { lo: 140, hi: 490 } : { lo: 40, hi: 680 }; }   // кнопки способностей 104 px — лоток между ними
const PARTS_MAX = 360;   // предел частиц на экране
export const SCREW_COLORS = ['#ff4b5c', '#3b82f6', '#ffc21a', '#2fc45a', '#a855f7', '#ff8a1f', '#14c6e0', '#ff6fb5', '#5f6878'];   // последний — бесцветный винтик: графит, а не светло-серый — не сливается со стальными планками (пользователь 11-10)
export const PLATE_COLORS = ['#ffd3de', '#cfe6ff', '#fff0b8', '#d2f4d2', '#e6d8ff', '#ffdcc2', '#c4f1f4', '#ffd0ee', '#e1f6bf', '#f1dcff'];
const TILE_COLORS = ['#f7b8c9', '#a9cdf5', '#f6dc8a', '#ade3ad', '#cdb8f5', '#f8c39c', '#9fdfe5', '#f5b3dc', '#c9e89a', '#dcbdf2'];
const INK = '#3b2645';

function hexRgb(h) { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
function mix(h, to, f) {
  const a = hexRgb(h), b = to === 'w' ? [255, 255, 255] : to === 'k' ? [40, 20, 50] : hexRgb(to);
  return `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * f)).join(',')})`;
}
const SC = SCREW_COLORS.map(c => ({ base: c, light: mix(c, 'w', 0.55), lighter: mix(c, 'w', 0.8), dark: mix(c, 'k', 0.35) }));
const PC = PLATE_COLORS.map(c => ({ base: c, dark: mix(c, 'k', 0.32), light: mix(c, 'w', 0.55) }));
const TC = TILE_COLORS.map(c => ({ base: c, dark: mix(c, 'k', 0.32), light: mix(c, 'w', 0.5) }));

function rrSub(ctx, x, y, w, h, r) {
  r = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
// многоугольник со скруглёнными углами (куски двери); точка касания дуги — не дальше половины коротких рёбер.
// Касание лежит в k / tan(θ/2) от вершины: на остром угле (θ ≈ 15°) радиус 12 уводил линию на ~90 px за деталь —
// «палки» и зубцы у пластин генератора (свободный режим, слон, краб, маски). Поэтому радиус ужимается по углу.
function polySub(ctx, v, r) {
  const n = v.length, mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const m0 = mid(v[n - 1], v[0]);
  ctx.moveTo(m0[0], m0[1]);
  for (let i = 0; i < n; i++) {
    const a = v[i], b = v[(i + 1) % n], pr = v[(i + n - 1) % n];
    const ux = pr[0] - a[0], uy = pr[1] - a[1], wx = b[0] - a[0], wy = b[1] - a[1], lu = Math.hypot(ux, uy), lw = Math.hypot(wx, wy);
    if (lu < 1e-6 || lw < 1e-6) continue;   // повторённая точка — пропустить
    const cos = Math.max(-1, Math.min(1, (ux * wx + uy * wy) / (lu * lw))), half = Math.acos(cos) / 2;
    const k = Math.max(0, Math.min(r, Math.min(lu, lw) / 2 * Math.tan(half)));
    if (k < 0.5 || cos < -0.9999) { ctx.lineTo(a[0], a[1]); continue; }   // острый или прямой угол — без дуги
    ctx.arcTo(a[0], a[1], b[0], b[1], k);
  }
  ctx.closePath();
}
export function rr(ctx, x, y, w, h, r) {
  r = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// Значки на шляпках — для дальтоников
function symbol(ctx, k, s) {
  ctx.beginPath();
  switch (k) {
    case 0: for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? s * 0.45 : s; ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r); } break;
    case 1: ctx.arc(0, 0, s * 0.78, 0, Math.PI * 2); break;
    case 2: ctx.moveTo(0, -s); ctx.lineTo(s * 0.92, s * 0.65); ctx.lineTo(-s * 0.92, s * 0.65); break;
    case 3: ctx.rect(-s * 0.7, -s * 0.7, s * 1.4, s * 1.4); break;
    case 8: for (const [x, y] of [[-s, -s * 0.22], [-s * 0.22, -s * 0.22], [-s * 0.22, -s], [s * 0.22, -s], [s * 0.22, -s * 0.22], [s, -s * 0.22], [s, s * 0.22], [s * 0.22, s * 0.22], [s * 0.22, s], [-s * 0.22, s], [-s * 0.22, s * 0.22], [-s, s * 0.22]]) ctx.lineTo(x, y); break;   // бесцветный: крестовой шлиц
    case 4: ctx.moveTo(0, s * 0.85); ctx.bezierCurveTo(-s * 1.3, -s * 0.1, -s * 0.55, -s * 1.1, 0, -s * 0.35); ctx.bezierCurveTo(s * 0.55, -s * 1.1, s * 1.3, -s * 0.1, 0, s * 0.85); break;
    case 5: ctx.moveTo(0, -s); ctx.lineTo(s * 0.75, 0); ctx.lineTo(0, s); ctx.lineTo(-s * 0.75, 0); break;
    case 6: { const a = s * 0.32; ctx.moveTo(-a, -s); ctx.lineTo(a, -s); ctx.lineTo(a, -a); ctx.lineTo(s, -a); ctx.lineTo(s, a); ctx.lineTo(a, a); ctx.lineTo(a, s); ctx.lineTo(-a, s); ctx.lineTo(-a, a); ctx.lineTo(-s, a); ctx.lineTo(-s, -a); ctx.lineTo(-a, -a); break; }
    case 7: for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; ctx.lineTo(Math.cos(a) * s * 0.85, Math.sin(a) * s * 0.85); } break;
  }
  ctx.closePath();
}

const easeOutBack = x => 1 + 2.4 * Math.pow(x - 1, 3) + 1.4 * Math.pow(x - 1, 2);
const easeInBack = x => 2.7 * x * x * x - 1.7 * x * x;
const easeInOut = x => x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2;

// свечение шестерён-снарядов по боссам (глава): крыс, страж, голем, паук, Часовщик
const GEAR_FX = [
  { glow: '#7dff4a', body: '#3f4a38', rim: '#a6ff5a', core: '#d6ff7a' },
  { glow: '#ff6a1a', body: '#5a3a2c', rim: '#ff8a3a', core: '#ffd36b' },
  { glow: '#7fe3ff', body: '#4a5a6e', rim: '#c8f4ff', core: '#ffffff' },
  { glow: '#5ee0ff', body: '#2f3a52', rim: '#ffe23d', core: '#ffffff' },
  { glow: '#38f2c8', body: '#1d4a4e', rim: '#8cffe6', core: '#ffffff' },   // Часовщик: бирюза — золото сливалось с боссом и фоном (пользователь)
];
// «N жизнь/жизни/жизней» по правилам выбранного языка
const lives = n => plural('lives', n);
function flake(ctx, x, y, s) {
  ctx.beginPath();
  for (let i = 0; i < 3; i++) { const a = i * Math.PI / 3; ctx.moveTo(x - Math.cos(a) * s, y - Math.sin(a) * s); ctx.lineTo(x + Math.cos(a) * s, y + Math.sin(a) * s); }
  ctx.stroke();
}
// холст руки: точка касания в (HAND_OX, HAND_OY)
const WIN_SPEED = 0.42;   // анимация победы (створки, портал, герой) — на 30% быстрее (пользователь: долго ждать)
const HAND_W = 200, HAND_H = 200, HAND_OX = 70, HAND_OY = 70;

export function traySlotPos(i, n) {
  if (VIEW.land) return { x: leftColX(), y: VIEW.h / 2 - VIEW.y + (i - (n - 1) / 2) * 80 };   // лоток стоймя в левой колонке (её центр — leftColX, он же --lc в style.css)
  const sp = n > 1 ? Math.min(80, (trayBox.hi - trayBox.lo - 108) / (n - 1)) : 0;
  const half = (n - 1) * sp / 2 + 54, cx = Math.min(FW / 2, trayBox.hi - half);
  return { x: cx + (i - (n - 1) / 2) * sp, y: TRAY_Y };
}

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.k = 1;
    this.picture = null;
    this.handle = -1;   // глава ручки двери (живая ручка в центре, drawDoorHandle) или −1: штурвал в картинке, клетка, портал
    this.labels = { latch: 'Bolt {n}/{m}!', interrupt: 'Interrupted!', shield: 'Shield!', freeze: 'Freeze!', recolor: 'Recolor!', cast_strike: 'Strike', cast_shield: 'Shield', cast_freeze: 'Freeze', cast_recolor: 'Recolor', bossName: '' };
    this.reset();
    this.setTheme(0);
  }
  reset() {
    this.chainN = new Map(); this.badgeA = new Map();   // id винтиков в новом уровне те же — старые значения не тянем
    this.parts = [];
    this.texts = []; this.plateCache = new WeakMap();
    this.shake = 0; this.later = [];
    this.time = 0;
    this.trayFlash = 0;
    this.hintId = -1; this.hintT = 0;
    this.tutorial = null;
    this.winT = -1;
    this.revealShown = 0;
    this.trayGlow = [];
    this.xrayT = 0;
    this.beams = [];
    this.flash = 0; this.flashColor = '#fff';
    this.bolts = []; this.clockFx = 0; this.shieldT = 0; this.fxAnims = [];
    this.aim = null; this.carry = null; this.slingSnap = 0; this.slingKick = 0; this.beltAnim = 0; this.aimHint = null; this.focus = 0; this.slashT = 0; this.bossBanner = 0; this.punch = 0; this.landed = false; this.death = null; this.heartLost = 0; this.ammoHint = 0;
    this.winPicture = null;
  }
  // WebGL-слой под холстом (main.js включает; ?gl=0 — выключить). Не вышло — всё рисует 2D, как раньше
  enableGL() {
    if (this.gl || typeof document === 'undefined') return !!this.gl;
    this.gl = GLLayer.create(this.canvas);
    if (this.gl) this.gl.resize(this.canvas.width, this.canvas.height);
    return !!this.gl;
  }
  setTheme(ch) {
    this.ch = ch;
    const th = THEMES[ch];
    this.PC = th.bars.map(c => ({ base: c, dark: mix(c, 'k', 0.45), light: mix(c, 'w', 0.5) }));
    this.TC = th.tiles.map(c => ({ base: c, dark: mix(c, 'k', 0.5), light: mix(c, 'w', 0.3) }));
    this.tileRim = th.rim || null;
  }
  resize(k, keep = false) {
    const same = keep && k === this.k && this.sprites;   // кадр в движении (переход дверь ↔ бой) — спрайты прежние
    const cw = Math.round(VIEW.w * k), ch = Math.round(VIEW.h * k);
    if (k === this.k && this.sprites && this.canvas.width === cw && this.canvas.height === ch) return;   // размер не изменился — холст и спрайты не трогаем (пересоздание = фриз на телефоне)
    this.k = k;
    this.canvas.width = Math.round(VIEW.w * k);
    this.canvas.height = Math.round(VIEW.h * k);
    if (this.gl) this.gl.resize(this.canvas.width, this.canvas.height);
    if (!same) this.sprites = SC.map((c, i) => this.makeSprite(i));
    if (this.handCv) { this.handCv.width = Math.round(HAND_W * k); this.handCv.height = Math.round(HAND_H * k); }
  }
  // рука-подсказка — на отдельном холсте поверх HTML-кнопок (иначе прячется за способностями и снарядами)
  setHandCanvas(cv) { this.handCv = cv; this.handCtx = cv.getContext('2d'); }
  setPicture(img) { this.picture = img; }
  // прогрев перед боем: части босса и листы эффектов рисуются в 1 пиксель — первая настоящая отрисовка
  // (распаковка и загрузка на видеокарту) не попадает на появление босса или его смерть (фризы на телефонах, 11-22)
  warmBoss(ch) {
    const c = this.ctx, ims = [...rigImages(ch), ...Object.values(FX).map(o => o.img)].filter(im => im && im.complete && im.naturalWidth);
    c.save(); c.setTransform(1, 0, 0, 1, 0, 0); for (const im of ims) c.drawImage(im, 0, 0, 1, 1); c.restore();
  }

  makeSprite(ci) {
    const k = Math.min(this.k * 1.25, 3), S = Math.ceil((HEAD_R * 2 + 8) * k);
    const cv = document.createElement('canvas'); cv.width = cv.height = S;
    const g = cv.getContext('2d');
    g.scale(k, k); g.translate(HEAD_R + 4, HEAD_R + 4);
    const c = SC[ci], R = HEAD_R;
    const grd = g.createRadialGradient(-R * 0.35, -R * 0.4, R * 0.1, 0, 0, R);
    grd.addColorStop(0, c.lighter); grd.addColorStop(0.45, c.base); grd.addColorStop(1, c.dark);
    g.fillStyle = grd; g.beginPath(); g.arc(0, 0, R, 0, Math.PI * 2); g.fill();
    g.lineWidth = ci === 8 ? 4 : 2.5; g.strokeStyle = INK; g.stroke();
    g.beginPath(); g.arc(0, 0, R * 0.78, 0, Math.PI * 2); g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 2; g.stroke();
    symbol(g, ci, R * 0.48);
    g.fillStyle = '#fff'; g.fill(); g.lineWidth = 2; g.strokeStyle = c.dark; g.stroke();
    return { cv, size: HEAD_R + 4 };
  }

  // ---------- позиции ----------
  boxState(i, b) {
    const st = { ...boxPos(i), scale: 1, alpha: 1, lid: 0 };
    if (!b) return st;
    if (b.phase === 'enter') st.y -= 200 * (1 - easeOutBack(Math.min(1, b.t / T_ENTER)));
    else if (b.phase === 'close') st.lid = Math.min(1, b.t / T_CLOSE);
    else if (b.phase === 'leave') { const p = Math.min(1, b.t / T_LEAVE); st.lid = 1; st.y -= 240 * easeInBack(p); st.alpha = 1 - p * 0.6; st.scale = 1 - p * 0.15; }
    if (b.bounce > 0) st.scale *= 1 + 0.07 * Math.sin(b.bounce * Math.PI);
    return st;
  }
  boxSlot(i, b, slot) {
    const st = this.boxState(i, b);
    return { x: st.x + (slot - 1) * 78 * st.scale, y: st.y };
  }
  posFrom(g, s) {
    if (s.from.kind === 'board') return { x: BX + s.from.x, y: BY + s.from.y };
    return traySlotPos(s.from.slot, g.traySlots);
  }
  posTo(g, s) {
    if (s.to.kind === 'away') return { x: BX + s.to.x, y: BY + s.to.y };
    if (s.to.kind === 'box') {
      const b = g.boxes[s.to.box];
      if (b && b.uid === s.to.uid) return this.boxSlot(s.to.box, b, s.to.slot);
      { const b = boxPos(s.to.box); return { x: b.x + (s.to.slot - 1) * 78, y: b.y }; }
    }
    return traySlotPos(s.to.slot, g.traySlots);
  }
  screwScreenPos(g, s) {
    if (s.state === 'in') { const w = g.screwPos(s); return { x: BX + w.x, y: BY + w.y }; }
    return this.posFrom(g, s);
  }

  // ---------- события ----------
  onEvent(e, g) {
    this.game = g;
    switch (e.type) {
      case 'unscrew': { const p = this.posFrom(g, e.screw); this.burst(p.x, p.y, SCREW_COLORS[e.screw.color], 14, 300, 'spark'); this.burst(p.x, p.y, '#ffffff', 5, 200, 'spark'); this.parts.push({ type: 'ring', x: p.x, y: p.y, vx: 0, vy: 0, life: 0, max: 0.28, size: 16, color: SCREW_COLORS[e.screw.color] }); break; }
      case 'land': { const p = this.posTo(g, e.screw); this.burst(p.x, p.y, '#fff', 6, 160, 'spark'); break; }
      case 'boxFull': {
        const st = this.boxState(e.slot, g.boxes[e.slot]);
        for (let i = 0; i < 40; i++) this.confetti(st.x + (Math.random() - 0.5) * 200, st.y, 500);
        this.shake = Math.max(this.shake, 7);
        if (e.streak >= 3) { this.texts = this.texts.filter(x => !x.combo); this.text(this.comboText(e.streak), FW / 2, BOX_Y + BOX_H + 70, '#ff4fa8', 1.4, 52); this.texts[this.texts.length - 1].combo = true; }
        break;
      }
      case 'trayLand': { const p = traySlotPos(e.slot, g.traySlots); this.trayGlow[e.slot] = 1; this.burst(p.x, p.y, '#fff', 4, 100, 'spark'); break; }
      case 'plateFall': {
        const p = e.plate;
        if (p.kind === 'tile') {
          for (let i = 0; i < 26; i++) {
            const lx = (Math.random() - 0.5) * p.w * 0.9, ly = (Math.random() - 0.5) * p.h * 0.9;
            this.parts.push({ type: 'glitter', x: BX + p.x + lx, y: BY + p.y + ly, vx: 0, vy: -15, life: 0, max: 0.6 + Math.random() * 0.8, size: 5 + Math.random() * 9, color: '#fff', delay: Math.random() * 0.35 });
          }
        }
        break;
      }
      case 'noSpace': this.trayFlash = 0.6; break;
      case 'heartLost': {   // сердце сорвалось с шапки и разбилось о лоток
        this.trayFlash = 1; this.flash = 0.35; this.flashColor = '#ff2a3a'; this.shake = Math.max(this.shake, 14);
        const p = e.screw ? this.screwScreenPos(g, e.screw) : { x: FW / 2, y: TRAY_Y - 70 };
        this.text('−❤', p.x, p.y - 40, '#ff4b5c', 1.2, 48);
        this.burst(p.x, p.y, '#ff4b5c', 14, 240, 'spark');
        break;
      }
      case 'stuckSlot': this.text(this.labels.stuck || '', FW / 2, TRAY_Y - 177, '#ffb13d', 1.4, 36); break;
      case 'lose': this.trayFlash = 2.0; break;
      case 'mistake': {
        const p = this.screwScreenPos(g, e.screw);
        this.shake = Math.max(this.shake, e.reason === 'shock' ? 4 : 6);
        // удар током — только у винтика: искры, кольцо и «БЗЗ!», без вспышки экрана — не похоже на потерю сердца (пользователь 11-11)
        if (e.reason === 'shock') { this.burst(p.x, p.y, '#fff35a', 14, 300, 'spark'); this.parts.push({ type: 'ring', x: p.x, y: p.y, vx: 0, vy: 0, life: 0, max: 0.3, size: 24, color: '#fff35a' }); this.text(i18n('bzz'), p.x, p.y - 44, '#fff35a', 0.6, 36); }
        else this.text('✕', p.x, p.y - 30, '#ff4b5c', 0.7, 44);
        if (e.reason === 'ice') this.burst(p.x, p.y, '#bdf3ff', 10, 200, 'spark');
        if (e.reason === 'latch' && e.plate) { const L = e.plate, lx = Math.max(L.x - L.w / 2 + 40, Math.min(L.x + L.w / 2 - 40, p.x - BX)); this.beams.push({ x1: p.x, y1: p.y, x2: BX + lx, y2: BY + L.y, t: 0.7, color: '#ffc21a', kind: 'line' }); this.text(this.labels.held || '', p.x, p.y - 64, '#ffc21a', 1.0, 34); }
        if (e.reason === 'chain') { const k = g.screws[e.screw.chainPrev]; const kp = this.screwScreenPos(g, k); this.beams.push({ x1: p.x, y1: p.y, x2: kp.x, y2: kp.y, t: 0.9, t0: 0.9, color: '#d8dde8', kind: 'wire' }); }
        break;
      }
      case 'glassBreak': {   // стекло вдребезги: осколки по всей детали, блёстки, звон
        const q = e.plate, c = Math.cos(q.angle), sn = Math.sin(q.angle), n = Math.min(40, 14 + Math.round(q.w * q.h / 1600));
        for (let i = 0; i < n; i++) {
          const lx = (Math.random() - 0.5) * q.w, ly = (Math.random() - 0.5) * q.h, px = BX + q.x + c * lx - sn * ly, py = BY + q.y + sn * lx + c * ly;
          this.parts.push({ type: 'plate', x: px, y: py, vx: q.vx + (Math.random() - 0.5) * 520, vy: q.vy - 120 - Math.random() * 380, life: 0, max: 1 + Math.random() * 0.6, size: 6 + Math.random() * 13, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 20, color: ['rgba(200,240,255,.85)', 'rgba(150,215,240,.8)', 'rgba(255,255,255,.9)'][i % 3] });
          if (i % 2) this.parts.push({ type: 'glitter', x: px, y: py, vx: 0, vy: -20, life: 0, max: 0.5 + Math.random() * 0.5, size: 5 + Math.random() * 7, color: '#fff', delay: Math.random() * 0.2 });
        }
        this.text(i18n('smash'), BX + q.x, BY + q.y - 40, '#bdf3ff', 0.7, 40); this.shake = Math.max(this.shake, 5);
        break;
      }
      case 'lastScrew': {   // последний винтик: вспышка и салют над дверью
        this.flash = Math.max(this.flash, 0.08); this.flashColor = '#fff6c0';   // салют скромнее: был слишком ярким (пользователь 11-10)
        this.parts.push({ type: 'ring', x: BX + e.x, y: BY + e.y, vx: 0, vy: 0, life: 0, max: 0.6, size: 30, color: '#ffffff' });
        for (let i = 0; i < 3; i++) this.later.push({ t: 0.1 + i * 0.22 + Math.random() * 0.06, e: { type: 'firework', x: 80 + Math.random() * (BOARD_W - 160), y: 60 + Math.random() * BOARD_H * 0.55 } });
        break;
      }
      case 'firework': {
        const x = BX + e.x, y = BY + e.y, c = SCREW_COLORS[Math.floor(Math.random() * SCREW_COLORS.length)];
        this.burst(x, y, c, 18, 600, 'spark');
        for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2; this.parts.push({ type: 'spark', x, y, vx: Math.cos(a) * 360, vy: Math.sin(a) * 360, life: 0, max: 0.55, size: 5, color: c }); }
        this.parts.push({ type: 'ring', x, y, vx: 0, vy: 0, life: 0, max: 0.5, size: 24, color: c });
        for (let i = 0; i < 4; i++) this.confetti(x, y, 500);
        break;
      }
      case 'boom': if (e.delay > 0) { this.later.push({ t: e.delay, e: { ...e, delay: 0 } }); break; } {   // взрывчатый винтик: вспышка, ударная волна, огонь, дым, осколки; сломанные связи — своими кусками
        const x = BX + e.x, y = BY + e.y, out = (n, v0, v1, f) => { for (let i = 0; i < n; i++) { const a = Math.random() * Math.PI * 2, v = v0 + Math.random() * (v1 - v0); f(Math.cos(a) * v, Math.sin(a) * v, a); } };
        this.flash = Math.max(this.flash, 0.18); this.flashColor = '#ffb347'; this.shake = Math.max(this.shake, 16);   // мягче: 0,55 слепило и мигало (пользователь 11-10)
        for (const [size, max, color] of [[14, 0.25, '#ffffff'], [36, 0.45, '#ffd36b'], [60, 0.6, '#ff6a2a']]) this.parts.push({ type: 'ring', x, y, vx: 0, vy: 0, life: 0, max, size, color });
        this.burst(x, y, '#ffb347', 16, 600, 'spark'); this.burst(x, y, '#ff4a1a', 10, 480, 'spark');   // меньше всего: «прям много вылетает» (пользователь 11-10)
        out(9, 100, 260, (vx, vy) => this.parts.push({ type: 'dust', x: x + vx * 0.08, y: y + vy * 0.08, vx, vy: vy - 60, life: 0, max: 1 + Math.random() * 0.6, size: 18 + Math.random() * 18, color: Math.random() < 0.5 ? 'rgba(70,50,55,.55)' : 'rgba(120,90,80,.45)', delay: Math.random() * 0.08 }));
        out(7, 260, 600, (vx, vy, a) => this.parts.push({ type: 'plate', x, y, vx, vy: vy - 350, life: 0, max: 1.1 + Math.random() * 0.6, size: 7 + Math.random() * 12, rot: a, vr: (Math.random() - 0.5) * 24, color: ['#c9d1dc', '#8f9aab', '#5d6575', SCREW_COLORS[e.screw.color]][Math.floor(Math.random() * 4)] }));
        out(3, 220, 500, (vx, vy) => this.parts.push({ type: 'gearbit', x, y, vx, vy: vy - 300, life: 0, max: 1.2, size: 8 + Math.random() * 8, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 20, color: '#c9c3d6' }));
        for (let i = 0; i < 5; i++) this.confetti(x, y, 500, ['#ffd36b', '#ff7a3a', '#ffffff']);
        this.text(i18n('boom'), x, y - 70, '#ffb347', 1.1, 72);
        if (e.shatter && g.plates[e.shatter.id]) {   // своя деталь — вдребезги: куски её цвета летят от центра взрыва
          const q = e.shatter, P = g.plates[q.id], pal = P.kind === 'tile' ? this.TC[P.color % this.TC.length] : this.PC[P.color % this.PC.length];
          const c = Math.cos(q.angle), sn = Math.sin(q.angle), n = Math.min(16, 6 + Math.round(q.w * q.h / 4400));
          for (let i = 0; i < n; i++) {
            const lx = (Math.random() - 0.5) * q.w, ly = (Math.random() - 0.5) * q.h, px = BX + q.x + c * lx - sn * ly, py = BY + q.y + sn * lx + c * ly;
            const dx = px - x, dy = py - y, L = Math.hypot(dx, dy) || 1, v = 250 + Math.random() * 400;
            this.parts.push({ type: 'plate', x: px, y: py, vx: dx / L * v, vy: dy / L * v - 300 - Math.random() * 300, life: 0, max: 1.3 + Math.random() * 0.6, size: 9 + Math.random() * 16, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 18, color: [pal.base, pal.dark, pal.light, pal.base][i % 4] });
          }
        }
        for (const o of e.popped || []) {   // выбитые винтики: лопаются с кольцом и лучом от взрыва
          const b = this.posFrom(g, o);
          this.parts.push({ type: 'ring', x: b.x, y: b.y, vx: 0, vy: 0, life: 0, max: 0.4, size: 26, color: '#ffffff' });
          this.burst(b.x, b.y, SCREW_COLORS[o.color], 10, 360, 'spark');
          // без луча-зигзага от взрыва к винтику (пользователь 11-10)
        }
        for (const b of e.broke) {
          const bx = BX + b.x, by = BY + b.y;
          if (b.kind === 'rust') {
            this.burst(bx, by, '#c0642a', 22, 460, 'spark');
            out(10, 250, 600, (vx, vy, a) => this.parts.push({ type: 'plate', x: bx, y: by, vx, vy: vy - 250, life: 0, max: 1, size: 5 + Math.random() * 7, rot: a, vr: (Math.random() - 0.5) * 20, color: Math.random() < 0.5 ? '#8a3f1a' : '#b8642c' }));
          } else if (b.kind === 'latch') {
            this.burst(bx, by, '#ffd36b', 14, 480, 'spark');
            out(6, 250, 550, (vx, vy, a) => this.parts.push({ type: 'plate', x: bx, y: by, vx, vy: vy - 300, life: 0, max: 1.2, size: 8 + Math.random() * 10, rot: a, vr: (Math.random() - 0.5) * 22, color: Math.random() < 0.5 ? '#ffc21a' : '#2b2a33' }));
          } else if (b.kind === 'ice') {
            this.burst(bx, by, '#e6fbff', 26, 520, 'spark'); this.parts.push({ type: 'ring', x: bx, y: by, vx: 0, vy: 0, life: 0, max: 0.4, size: 24, color: '#bdf3ff' });
            for (let i = 0; i < 12; i++) this.confetti(bx, by, 520, ['#e6fbff', '#bdf3ff', '#8fd8f0']);
          } else if (b.kind === 'chain') {   // цепь рвётся: звенья разлетаются вдоль всей длины
            const n = Math.max(4, Math.round(Math.hypot(b.x2 - b.x, b.y2 - b.y) / 30));
            for (let i = 0; i <= n; i++) {
              const cx = bx + (BX + b.x2 - bx) * i / n, cy = by + (BY + b.y2 - by) * i / n, dx = cx - x, dy = cy - y, L = Math.hypot(dx, dy) || 1;
              this.parts.push({ type: 'gearbit', x: cx, y: cy, vx: dx / L * (300 + Math.random() * 300) + (Math.random() - 0.5) * 200, vy: dy / L * 300 - 350 - Math.random() * 250, life: 0, max: 1.2, size: 6 + Math.random() * 3, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 22, color: '#d8dde8' });
            }
            this.burst(bx, by, '#ffffff', 10, 300, 'spark');
          }
        }
        break;
      }
      case 'rustHit': { const p = this.screwScreenPos(g, e.screw); this.burst(p.x, p.y, '#a0522d', 12, 260, 'spark'); this.shake = Math.max(this.shake, 3); break; }
      case 'thaw': {
        const p = this.posFrom(g, e.screw);
        // лёд на деталях не исчезает сразу, а тает MELT_T секунд (drawMelt)
        this.melts = this.melts || new Map();
        for (const pl of [...e.plates, g.plates[e.screw.plate]]) if (pl) this.melts.set(pl, this.time);
        this.burst(p.x, p.y, '#e6fbff', 22, 380, 'spark');
        for (const pl of e.plates) for (let i = 0; i < 10; i++) this.parts.push({ type: 'glitter', x: BX + pl.x + (Math.random() - 0.5) * pl.w * 0.8, y: BY + pl.y + (Math.random() - 0.5) * pl.h * 0.8, vx: 0, vy: -10, life: 0, max: 0.5 + Math.random() * 0.5, size: 5 + Math.random() * 6, color: '#bdf3ff', delay: Math.random() * 0.25 });
        break;
      }
      case 'magnet': { const a = this.posFrom(g, e.screw); this.flash = 0.22; this.flashColor = '#ff5ed2'; this.shake = Math.max(this.shake, 12); for (const [size, max] of [[30, 0.35], [70, 0.55]]) this.parts.push({ type: 'ring', x: a.x, y: a.y, vx: 0, vy: 0, life: 0, max, size, color: '#ff5ed2' }); for (const o of e.pulled) { const b = this.posFrom(g, o); this.burst(b.x, b.y, SCREW_COLORS[o.color], 16, 340, 'spark'); this.parts.push({ type: 'ring', x: b.x, y: b.y, vx: 0, vy: 0, life: 0, max: 0.4, size: 30, color: '#ffffff' }); this.beams.push({ x1: a.x, y1: a.y, x2: b.x, y2: b.y, t: 0.5, color: '#ff5ed2', kind: 'zig' }); } this.text('🧲 ×' + (e.pulled.length + 1), a.x, a.y - 40, '#ff7ad9', 1, 40); break; }
      case 'magnetAbility': this.flash = 0.3; this.flashColor = '#ff5ed2'; break;
      case 'slow': this.flash = 0.3; this.flashColor = '#5ee0ff'; break;
      case 'undo': this.flash = 0.3; this.flashColor = '#9b8cff'; this.text('⟲', FW / 2, 640, '#c9bfff', 0.8, 120); break;
      case 'latchOpen': {
        const p = e.plate;
        this.shake = Math.max(this.shake, 9);
        for (const sx of [-1, 1]) this.burst(BX + p.x + sx * p.w / 2, BY + p.y, '#ffd36b', 14, 380, 'spark');
        if (!e.boom) this.text(this.labels.latch.replace('{n}', e.open).replace('{m}', e.total), FW / 2, BY + p.y - 50, '#ffd36b', 1.1, 46);
        // створки отпущены: скобы с их винтиков слетают золотыми искрами
        for (const s of e.freed || []) {
          const q = this.screwScreenPos(g, s);
          this.burst(q.x, q.y, '#ffd36b', 12, 300, 'spark');
          this.parts.push({ type: 'ring', x: q.x, y: q.y, vx: 0, vy: 0, life: 0, max: 0.5, size: 18, color: '#ffd36b' });
        }
        // надпись «Створки свободны!» убрана — лишняя (пользователь 11-10): золотые искры на винтиках и так показывают, что створки отпущены
        break;
      }
      case 'bossEnter': this.bossBanner = 0; this.cageOpen = this.cageBroken = this.doorOpened = this.landed = false; break;
      case 'shot': this.boom(BX + e.x, BY + e.y, e.color, e.hit, e.dmg); if (g.fight && e.a != null) rigKick(g.fight, e.a, e.hit ? 1 : 0.5); break;   // риг: часть, куда попали, подкидывает
      case 'shotMiss': this.burst(BX + e.x, BY + e.y, '#888', 6, 160, 'spark'); break;
      case 'gearHit': this.burst(BX + e.x, BY + e.y, '#ffd36b', 26, 520, 'spark'); this.parts.push({ type: 'ring', x: BX + e.x, y: BY + e.y, vx: 0, vy: 0, life: 0, max: 0.4, size: 20, color: '#ffd36b' }); for (let i = 0; i < 6; i++) this.confetti(BX + e.x, BY + e.y, 480, ['#c9c3d6', '#8d8799', '#ffd36b']); this.text(e.drone ? this.labels.droneHit : this.labels.gearHit, BX + e.x, BY + e.y - 50, '#7dff9a', 0.9, 44); if (e.refund) this.text(i18n('refundAmmo', { n: e.refund }), BX + e.x, BY + e.y + 10, '#ffd36b', 1.1, 34); this.shake = Math.max(this.shake, 10); break;
      case 'fire': this.slingKick = 1; if (g.fight && g.fight.belt) this.beltAnim = 1; break;
      case 'iceBreak': this.burst(BX + e.x, BY + e.y, '#d7f8ff', 28, 520, 'spark'); for (let i = 0; i < 10; i++) this.confetti(BX + e.x, BY + e.y, 480, ['#e6fbff', '#bdf3ff', '#8fd8f0']); this.text(this.labels.iceBreak, BX + e.x, BY + e.y - 50, '#bdf3ff', 0.9, 40); this.shake = Math.max(this.shake, 8); break;
      case 'wallHit': this.burst(BX + e.x, BY + e.y, '#ffb35a', 14, 340, 'spark'); this.text(i18n('zing'), BX + e.x, BY + e.y - 40, '#ffb35a', 0.6, 34); this.shake = Math.max(this.shake, 5); break;
      case 'arcZap': this.burst(BX + e.x, BY + e.y, '#fff35a', 22, 460, 'spark'); this.parts.push({ type: 'ring', x: BX + e.x, y: BY + e.y, vx: 0, vy: 0, life: 0, max: 0.35, size: 26, color: '#5dff9e' }); this.text(i18n('bzz'), BX + e.x, BY + e.y - 46, '#fff35a', 0.7, 40); this.shake = Math.max(this.shake, 8); this.flash = 0.15; this.flashColor = '#5dff9e'; break;
      case 'droneSteal': this.burst(BX + e.x, BY + e.y, '#5dff9e', 18, 320, 'spark'); this.text(this.labels.droneSteal || '', BX + e.x, BY + e.y - 50, '#ff7a7a', 1.1, 38); this.shake = Math.max(this.shake, 8); break;
      case 'webStuck': this.burst(BX + e.x, BY + e.y, '#ffffff', 14, 260, 'spark'); this.text(this.labels.webStuck || '', BX + e.x, BY + e.y - 44, '#e8f0ff', 0.7, 36); break;
      case 'pendHit': this.burst(BX + e.x, BY + e.y, '#ffd36b', 20, 420, 'spark'); this.parts.push({ type: 'ring', x: BX + e.x, y: BY + e.y, vx: 0, vy: 0, life: 0, max: 0.4, size: 34, color: '#ffd36b' }); this.text(i18n('dong'), BX + e.x, BY + e.y - 50, '#ffd36b', 0.8, 46); this.shake = Math.max(this.shake, 10); break;
      case 'rage': {
        // спокойнее (пользователь 11-22: было шумно, урезанное — «слишком просто»): возвращено 30% урезанного
        this.text(this.labels.rage || '', FW / 2, BY + 150, '#ff3a4a', 1.6, 58); this.flash = 0.35; this.flashColor = '#ff2a3a'; this.shake = Math.max(this.shake, 17);
        const bx = BX + BOSS_CX + g.fight.ox, by = BY + BOSS_CY;
        this.burst(bx, by, '#ff5a3a', 26, 650, 'spark'); for (let i = 0; i < 5; i++) this.confetti(bx, by, 620, ['#ffd36b', '#ff7ad9', '#c9c3d6']);
        for (let i = 0; i < 2; i++) this.parts.push({ type: 'ring', x: bx, y: by, vx: 0, vy: 0, life: -i * 0.15, max: 0.75, size: 130 + i * 40, color: '#ff3a4a' });
        break;
      }
      case 'wallBreak': this.burst(BX + e.x, BY + e.y, '#ffb35a', 34, 600, 'spark'); for (let i = 0; i < 12; i++) this.confetti(BX + e.x, BY + e.y, 520, ['#9a5a2a', '#b8743a', '#3b2015']); this.text(this.labels.wallBreak, FW / 2, BY + e.y - 70, '#7dff9a', 1.2, 46); this.shake = Math.max(this.shake, 16); break;
      case 'emergency': this.text(this.labels.emergency, FW / 2, TRAY_Y - 177, '#7dff9a', 1.4, 40); this.flash = 0.25; this.flashColor = '#7dff9a'; break;
      case 'bossMagnet': this.flash = 0.3; this.flashColor = '#ff5ed2'; break;
      case 'interrupt': this.text(this.labels.interrupt, FW / 2, BY + 120, '#7dff9a', 1.2, 52); break;
      case 'heroHit': this.flash = 0.5; this.flashColor = '#ff2a3a'; this.shake = Math.max(this.shake, 26); this.heartLost = 1; this.slashT = 0.6; break;
      case 'bossSpell': this.spellFx(g, e); break;
      case 'clockCrack': {   // часы-бомба треснула, но летят дальше
        const x = BX + e.x, y = BY + e.y;
        this.burst(x, y, '#ffd36b', 16, 420, 'spark'); this.parts.push({ type: 'ring', x, y, vx: 0, vy: 0, life: 0, max: 0.35, size: 30, color: '#ffd36b' });
        this.text(this.labels.clockCrack + (e.left > 1 ? ` ×${e.left}` : ''), x, y - 70, '#ffd36b', 0.8, 38); this.shake = Math.max(this.shake, 8); break;
      }
      case 'shieldBlock': {   // шестерня звякнула о заслонку щита
        const x = BX + e.x, y = BY + e.y;
        this.parts.push({ type: 'ring', x, y, vx: 0, vy: 0, life: 0, max: 0.5, size: 44, color: '#7dd8ff' });
        this.burst(x, y, '#e4ebf3', 26, 480, 'spark'); this.text(this.labels.shieldBlock, x, y - 70, '#7dd8ff', 0.9, 46);
        for (let i = 0; i < 5; i++) this.parts.push({ type: 'plate', x, y, vx: (Math.random() - 0.5) * 300, vy: -100 - Math.random() * 200, life: 0, max: 0.7, size: 5 + Math.random() * 6, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 16, color: '#9aa6b6' });   // скол
        this.crumbleShield(e.left);   // пластины крошатся, дуга собирается на одну пластину меньше
        this.shake = Math.max(this.shake, 10); break;
      }
      case 'shieldDown': this.shFade = { t0: this.time, n: e.n || 1 }; break;   // время вышло — щит не рассыпается, а растворяется (drawHeroShield)
      case 'superOn': this.text(this.labels.superOn, BX + SLING.x, BY + SLING.y - 130, '#fff1a8', 0.9, 44); break;
      case 'deflect': {   // «Отражатель»: шестерня отскакивает от щита над рогаткой
        const x = BX + e.x, y = BY + e.y;
        this.parts.push({ type: 'ring', x, y, vx: 0, vy: 0, life: 0, max: 0.5, size: 40, color: '#7dd8ff' });
        this.burst(x, y, '#bfefff', 24, 460, 'spark'); this.text(this.labels.deflect, x, y - 60, '#7dd8ff', 0.9, 44);
        this.shieldT = 0.6; this.shake = Math.max(this.shake, 8); break;
      }
      case 'timeGo': this.text('▶', FW / 2, BY + 420, '#ffd36b', 0.6, 80); break;
      case 'shielded': this.text('🛡', BX + BOSS_CX, BY + 200, '#9fe6ff', 0.7, 60); break;
      case 'needAmmo': this.ammoHint = 1.2; break;
      case 'frozenAmmo': this.text('❄', FW / 2, TRAY_Y - 87, '#bdf3ff', 0.8, 60); break;
    }
  }

  // ---------- Атаки боссов: вспышки в момент заклинания ----------
  spellFx(g, e) {
    const F = g.fight, col = SPELL_COL[e.kind] || '#5ee0ff';
    this.text((this.labels[e.kind] || '').replace('{n}', e.kind === 'rewind' ? lives(e.heal) : ''), FW / 2, BY + 120, e.kind === 'rewind' ? '#7dff9a' : col, 1.2, 46);   // самопочинка: «Восстановил N жизней»
    this.flash = 0.25; this.flashColor = col;
    const bx = BX + BOSS_CX + F.ox, by = BY + BOSS_CY + (F.oy || 0);
    if (e.kind === 'chain' && e.pts && e.pts.length) {   // молния: от головы паука по всем частям по очереди
      const pts = [[bx, by - 150 * BOSS_KS[F.ch]], ...e.pts.map(p => [BX + p.x, BY + p.y])];
      this.bolts.push({ pts, t: 0.7, max: 0.7, color: col });
      for (const [x, y] of pts.slice(1)) { this.burst(x, y, '#fff6a0', 14, 360, 'spark'); this.parts.push({ type: 'ring', x, y, vx: 0, vy: 0, life: 0, max: 0.45, size: 30, color: col }); }
      this.shake = Math.max(this.shake, 12);
    } else if (e.kind === 'frost' && e.pts) {
      for (const p of e.pts) { const x = BX + p.x, y = BY + p.y; this.burst(x, y, '#e6fbff', 18, 300, 'spark'); for (let i = 0; i < 6; i++) this.confetti(x, y, 260, ['#e6fbff', '#bdf3ff', '#8fd8f0']); }
      for (let i = 0; i < 30; i++) this.parts.push({ type: 'spark', x: BX + Math.random() * BOARD_W, y: BY + Math.random() * 500, vx: 0, vy: 60, life: 0, max: 1.2, size: 6, color: '#e6fbff' });
    } else if (e.kind === 'blink') {   // скачок: вспышка там, где был, и там, где возник
      for (const ox of [e.from, e.to]) {
        const x = BX + BOSS_CX + ox;
        this.burst(x, by, '#c79bff', 30, 520, 'spark');
        this.parts.push({ type: 'ring', x, y: by, vx: 0, vy: 0, life: 0, max: 0.6, size: 90, color: '#c79bff' });
      }
      this.bolts.push({ pts: [[BX + BOSS_CX + e.from, by], [BX + BOSS_CX + e.to, by]], t: 0.35, max: 0.35, color: '#c79bff' });
    } else if (e.kind === 'rewind') {
      // самопочинка: зелёное кольцо у босса, сколько вылечил — надписью сверху (spellFx)
      this.parts.push({ type: 'ring', x: bx, y: by, vx: 0, vy: 0, life: 0, max: 0.6, size: 160, color: '#7dff9a' });
      this.sprite('clockGreen', bx, by - 40, 520, 1.3, true);   // зелёный циферблат со стрелками назад — поверх Часовщика
    } else if (e.kind === 'timestop') {
      this.clockFx = 1.6;
      this.sprite('clockGold', FW / 2, BY + 420, 640, 1.7, true);   // золотой циферблат во всё поле
    } else if (e.kind === 'oil') {
      const x = BX + e.x, y = BY + e.y;
      for (let i = 0; i < 18; i++) { const a = Math.random() * Math.PI * 2, v = 200 + Math.random() * 380; this.parts.push({ type: 'spark', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0, max: 0.5, size: 12, color: '#1c1622' }); }
      this.shake = Math.max(this.shake, 10);
    } else if (e.kind === 'volley') {
      this.shake = Math.max(this.shake, 8);
    } else if (e.kind === 'web') {   // плевок паутиной: белая нить от паука к сети
      this.bolts.push({ pts: [[BX + e.from.x, BY + e.from.y], [BX + e.x, BY + e.y]], t: 0.35, max: 0.35, color: '#e8f0ff' });
      this.burst(BX + e.x, BY + e.y, '#ffffff', 24, 380, 'spark');
      this.parts.push({ type: 'ring', x: BX + e.x, y: BY + e.y, vx: 0, vy: 0, life: 0, max: 0.5, size: 60, color: '#e8f0ff' });
    }
  }
  // клякса масла: над боссом, под шестернями (шестерни видно всегда)
  drawSpellFx(ctx, F) {
    const O = F.oil;
    if (!O) return;
    const a = Math.min(1, O.t / 0.8, (OIL_T - O.t) * 6), x = BX + O.x, y = BY + O.y, R = O.r * (0.6 + 0.4 * Math.min(1, (OIL_T - O.t) * 5));
    ctx.save(); ctx.globalAlpha = a;
    ctx.fillStyle = '#16111c';
    ctx.beginPath();
    for (let i = 0; i <= 24; i++) { const an = i / 24 * Math.PI * 2, k = 1 + 0.18 * Math.sin(an * 5 + O.seed) + 0.1 * Math.sin(an * 3 + O.seed * 2); ctx.lineTo(x + Math.cos(an) * R * k, y + Math.sin(an) * R * k * 0.85); }
    ctx.closePath(); ctx.fill();
    for (let i = 0; i < 5; i++) {   // потёки вниз
      const dx = (i - 2) * R * 0.32 + Math.sin(O.seed + i) * 10, len = 30 + (OIL_T - O.t) * (18 + (i * 7 + O.seed) % 20);
      ctx.beginPath(); ctx.ellipse(x + dx, y + R * 0.7 + len / 2, 9 - Math.abs(i - 2) * 1.5, len / 2, 0, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(x + dx, y + R * 0.7 + len, 11 - Math.abs(i - 2) * 1.5, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = 'rgba(160,140,255,.35)';   // радужный масляный блик
    ctx.beginPath(); ctx.ellipse(x - R * 0.3, y - R * 0.35, R * 0.35, R * 0.12, -0.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.4)';
    ctx.beginPath(); ctx.ellipse(x - R * 0.42, y - R * 0.42, R * 0.12, R * 0.05, -0.5, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
  // поверх боя: метель, стоп-время и перемотка (циферблат), молнии, щит отражателя
  drawSpellOver(ctx, F) {
    if (F.wind) {
      const a = Math.max(0, Math.min(1, F.wind.t, (WIND_T - F.wind.t) * 3)), dir = Math.sign(F.wind.a);
      ctx.save(); ctx.globalAlpha = a;
      ctx.fillStyle = 'rgba(200,235,255,.12)'; ctx.fillRect(0, BY, FW, BOARD_H + this.ext);
      ctx.strokeStyle = 'rgba(235,250,255,.75)'; ctx.lineCap = 'round';
      for (let i = 0; i < 46; i++) {
        const sp = 520 + (i * 37) % 300, y = BY + ((i * 97) % 820) + Math.sin(this.time * 3 + i) * 12;
        const x = ((this.time * sp * dir + i * 151) % (FW + 200) + FW + 200) % (FW + 200) - 100;
        ctx.lineWidth = 2 + (i % 3); ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - dir * (30 + (i % 4) * 14), y - 4); ctx.stroke();
      }
      ctx.font = '900 54px "Segoe UI", sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';   // стрелка ветра
      ctx.fillStyle = '#e6fbff'; fillRich(ctx, dir > 0 ? '🌬 ➜' : '⬅ 🌬', FW / 2 + Math.sin(this.time * 6) * 10 * dir, BY + 560, '#e6fbff');
      ctx.restore();
    }
    if (F.stopT > 0 || this.clockFx > 0) {   // циферблат: стрелки бегут назад (перемотка) или стоят (стоп-время)
      const k = F.stopT > 0 ? Math.min(1, F.stopT * 3) : Math.min(1, this.clockFx);
      const cx = FW / 2, cy = BY + 420, R = 250;
      ctx.save(); ctx.globalAlpha = 0.55 * k;
      if (F.stopT > 0) { ctx.fillStyle = 'rgba(120,150,210,.35)'; ctx.fillRect(0, BY, FW, BOARD_H + this.ext); }
      ctx.strokeStyle = '#ffd36b'; ctx.lineWidth = 6; ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.stroke();
      ctx.lineWidth = 4; for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * R * 0.86, cy + Math.sin(a) * R * 0.86); ctx.lineTo(cx + Math.cos(a) * R, cy + Math.sin(a) * R); ctx.stroke(); }
      const sp = F.stopT > 0 ? 0 : -this.time * 9;
      ctx.lineWidth = 10; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(sp - 1.57) * R * 0.75, cy + Math.sin(sp - 1.57) * R * 0.75); ctx.stroke();
      ctx.lineWidth = 7; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(sp * 12) * R * 0.9, cy + Math.sin(sp * 12) * R * 0.9); ctx.stroke();
      ctx.restore();
      if (F.stopT > 0) for (const s of F.shots) { ctx.strokeStyle = 'rgba(200,220,255,.9)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(BX + s.x, BY + s.y, 34 + Math.sin(this.time * 10) * 4, 0, Math.PI * 2); ctx.stroke(); }
    }
    for (const b of this.bolts) {   // молнии: толстый цветной ореол и белая сердцевина
      ctx.save(); ctx.globalAlpha = Math.min(1, b.t / b.max * 1.5); ctx.lineJoin = 'round'; ctx.globalCompositeOperation = 'lighter';
      for (let i = 1; i < b.pts.length; i++) {
        const [x0, y0] = b.pts[i - 1], [x1, y1] = b.pts[i];
        ctx.strokeStyle = b.color; ctx.lineWidth = 12; zig(ctx, x0, y0, x1, y1, 8);
        ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 4; zig(ctx, x0, y0, x1, y1, 8);
      }
      ctx.restore();
    }
    this.drawHeroShield(ctx, F);
    if (this.shieldT > 0) {   // щит «Отражателя» над рогаткой
      ctx.save(); ctx.globalAlpha = this.shieldT / 0.6;
      ctx.fillStyle = 'rgba(125,216,255,.25)'; ctx.strokeStyle = '#bfefff'; ctx.lineWidth = 6;
      ctx.beginPath(); ctx.arc(BX + SLING.x, BY + SLING.y + 40, 130, Math.PI, 0); ctx.fill(); ctx.stroke();
      ctx.restore();
    }
  }

  // Щит героя: стальная заслонка-дуга перед рогаткой, разрезанная на столько пластин, сколько ударов держит:
  // 1 — цельная дуга, 2 — две половины, 3 — три пластины («Крепкий щит»). Удар — пластины крошатся (crumbleShield),
  // дуга собирается заново на одну пластину меньше. fabShield — подъём 0 → 1; в последние 1,5 с щит мигает
  drawHeroShield(ctx, F) {
    const S = F.shield, FADE = 0.7, cx = BX + SLING.x, cy = BY + SLING.y + SHIELD_DY, R = 190;
    const fd = S && S.on > 0 ? (this.shFade = null) : this.shFade, n = S && S.on > 0 ? S.on : fd ? fd.n : 0;
    if (!n) { this.fabShield = 0; return; }   // сломан ударом — рассыпался по событию
    let alpha, lift = 0, wash = 0;
    if (fd) {   // время вышло: пластины светлеют, всплывают и тают, с них сыплются голубые искры
      const u = Math.min(1, (this.time - fd.t0) / FADE);
      if (u >= 1) { this.shFade = null; this.fabShield = 0; return; }
      alpha = (1 - u * u) * 0.92; lift = -18 * u; wash = Math.min(1, u * 2);
      for (let i = 0; i < 2; i++) { const a = Math.PI * (1.17 + Math.random() * 0.66), r = R + (Math.random() - 0.5) * 34; this.parts.push({ type: 'spark', x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r + lift, vx: (Math.random() - 0.5) * 40, vy: -60 - Math.random() * 80, life: 0, max: 0.6, size: 3 + Math.random() * 3, color: Math.random() < 0.5 ? '#bfefff' : '#ffffff' }); }
    } else {
      this.fabShield = (this.fabShield || 0) + (1 - (this.fabShield || 0)) * 0.22;
      alpha = this.fabShield * (S.t < 1.5 ? 0.55 + 0.45 * Math.abs(Math.sin(this.time * 9)) : 1) * 0.92;
      lift = (1 - this.fabShield) * 90;
    }
    ctx.save(); ctx.translate(0, lift);
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = 'rgba(125,216,255,.35)'; ctx.lineWidth = 54; ctx.lineCap = 'round';   // сияние; скруглённые концы чуть выходят за пластины
    ctx.beginPath(); ctx.arc(cx, cy, R, Math.PI * 1.165, Math.PI * 1.835); ctx.stroke();
    const A0 = 1.15, SPAN = 0.7, GAP = n > 1 ? 0.02 : 0, w = (SPAN - GAP * (n - 1)) / n;
    for (let i = 0; i < n; i++) {
      const a0 = Math.PI * (A0 + i * (w + GAP)), a1 = a0 + Math.PI * w;
      ctx.beginPath(); ctx.arc(cx, cy, R + 18, a0, a1); ctx.arc(cx, cy, R - 18, a1, a0, true); ctx.closePath();
      const g = ctx.createLinearGradient(cx, cy - R - 18, cx, cy - R + 18);   // пластина 36 (было 40 — пользователь: на 10% уже)
      g.addColorStop(0, '#e4ebf3'); g.addColorStop(0.5, '#9aa6b6'); g.addColorStop(1, '#6a7486');
      ctx.fillStyle = g; ctx.fill(); ctx.strokeStyle = '#1a1020'; ctx.lineWidth = 4; ctx.stroke();
      if (wash) { ctx.fillStyle = 'rgba(200,244,255,' + wash * 0.75 + ')'; ctx.fill(); }   // растворяется: пластина высветляется в голубое
      ctx.strokeStyle = 'rgba(255,255,255,.6)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(cx, cy, R + 12, a0 + 0.04, a1 - 0.04); ctx.stroke();
      for (const a of [a0 + 0.07, a1 - 0.07]) {   // заклёпки на концах пластины
        const x = cx + Math.cos(a) * R, y = cy + Math.sin(a) * R;
        ctx.fillStyle = '#ffd84a'; ctx.strokeStyle = '#1a1020'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, 5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      }
    }
    ctx.restore();
  }

  // пластины щита крошатся: куски кувыркаются и падают; next — щит ещё держит, кусков меньше (дуга собирается заново)
  crumbleShield(next = 0) {
    const cx = BX + SLING.x, cy = BY + SLING.y + SHIELD_DY, R = 190;
    for (let i = 0; i < (next ? 10 : 18); i++) {
      const a = Math.PI * (1.17 + Math.random() * 0.66), r = R + (Math.random() - 0.5) * 30;
      const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r;
      this.parts.push({ type: 'plate', x, y, vx: Math.cos(a) * (120 + Math.random() * 220) + (Math.random() - 0.5) * 80, vy: -150 - Math.random() * 250, life: 0, max: 0.9 + Math.random() * 0.5, size: 10 + Math.random() * 14, rot: a + Math.PI / 2, vr: (Math.random() - 0.5) * 14, color: Math.random() < 0.5 ? '#c9d1dc' : '#8f9aab' });
    }
    this.burst(cx, cy - R, '#e4ebf3', 20, 420, 'spark');
    if (next) this.fabShield = 0.6;   // оставшиеся пластины чуть проседают и снова встают на место
  }

  // ---------- Финал двери: штурвал ----------
  drawWheel(ctx, g) {
    const th = THEMES[this.ch];
    const cx = BX + BOARD_W / 2, cy = BY + BOARD_H / 2;
    const turning = g.phase === 'turning';
    const u = turning ? Math.min(1, g.turnT / WHEEL_T) : 0;
    if (this.handle >= 0) return this.handleFx(ctx, cx, cy, th, turning, u);
    const ang = turning ? (u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2) * Math.PI * 3 : Math.sin(this.time * 4) * 0.06;
    if (!turning) {   // приглашение: пульсирующие кольца
      const k = (this.time * 1.2) % 1;
      ctx.strokeStyle = hexA(th.glow, 1 - k); ctx.lineWidth = 8;
      ctx.beginPath(); ctx.arc(cx, cy, 130 + k * 70, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(ang);
    ctx.fillStyle = '#2b2a33'; ctx.beginPath(); ctx.arc(0, 0, 130, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = th.accent; ctx.lineWidth = 9; ctx.beginPath(); ctx.arc(0, 0, 118, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#7d7b8a'; gear(ctx, 0, 0, 94, 12, 0.1); ctx.fill('evenodd');
    ctx.strokeStyle = '#b4b2c0'; ctx.lineWidth = 16; ctx.lineCap = 'round';
    for (let i = 0; i < 3; i++) { const a = i * Math.PI / 3; ctx.beginPath(); ctx.moveTo(Math.cos(a) * -112, Math.sin(a) * -112); ctx.lineTo(Math.cos(a) * 112, Math.sin(a) * 112); ctx.stroke(); }
    ctx.fillStyle = '#d8d6e2';
    for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; ctx.beginPath(); ctx.arc(Math.cos(a) * 112, Math.sin(a) * 112, 14, 0, Math.PI * 2); ctx.fill(); }
    ctx.fillStyle = th.glow; ctx.beginPath(); ctx.arc(0, 0, 22 + (turning ? u * 10 : 0), 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    if (turning && Math.random() < 0.5) this.burst(cx + (Math.random() - 0.5) * 240, cy + (Math.random() - 0.5) * 240, th.glow2, 2, 160, 'spark');
  }

  // финал двери с живой ручкой: зовущие кольца, пока не тапнули; потом — щелчок ручек, осколки льда, искры, блёстки
  handleFx(ctx, cx, cy, th, turning, u) {
    if (!turning) {
      this.hfx = {};
      const k = (this.time * 1.2) % 1;
      ctx.strokeStyle = hexA(th.glow, 1 - k); ctx.lineWidth = 8;
      ctx.beginPath(); ctx.arc(cx, cy, 130 + k * 70, 0, Math.PI * 2); ctx.stroke();
      return;
    }
    const F = this.hfx || (this.hfx = {}), once = (k, at) => u >= at && !F[k] && (F[k] = true);
    if (this.handle === 0) {
      if (once('click', 0.45)) { this.shake = Math.max(this.shake, 6); for (const sd of [-1, 1]) this.burst(cx + sd * 27, cy, '#ffd36b', 8, 220, 'spark'); }   // искры у осей ручек
    } else if (this.handle === 1) {   // штурвал докрутился: лязг, пар и искры из-под него
      if (once('clank', 0.9)) { this.shake = Math.max(this.shake, 8); this.burst(cx, cy - 15, '#ffd36b', 14, 300, 'spark'); this.burst(cx, cy - 15, '#e6f2ff', 10, 180, 'spark'); }
    } else if (this.handle === 2) {
      if (once('ice', 0.35)) {
        this.shake = Math.max(this.shake, 10); this.burst(cx, cy, '#e6fbff', 24, 420, 'spark');
        for (let i = 0; i < 14; i++) this.confetti(cx + (Math.random() - 0.5) * 120, cy + (Math.random() - 0.5) * 200, 520, ['#e6fbff', '#bdf3ff', '#8fd8f0']);
      }
    } else if (this.handle === 3) {
      if (once('on', 0.42)) {
        this.shake = Math.max(this.shake, 12); this.flash = 0.35; this.flashColor = th.glow;
        for (const x of [-26, 26]) this.burst(cx + x, cy - 100, '#fff6a0', 18, 380, 'spark');
      }
      if (u > 0.42 && Math.random() < 0.4) this.burst(cx + (Math.random() - 0.5) * 140, cy - 100 + (Math.random() - 0.5) * 60, th.glow, 2, 200, 'spark');
    } else if (this.handle === 4) {
      if (Math.random() < 0.5) { const a = Math.random() * Math.PI * 2; this.burst(cx + Math.cos(a) * 100, cy + Math.sin(a) * 100, th.glow2, 2, 120, 'spark'); }
      if (once('chime', 0.9)) { this.parts.push({ type: 'ring', x: cx, y: cy, vx: 0, vy: 0, life: 0, max: 0.6, size: 80, color: '#ffd36b' }); }
    }
  }

  // ---------- Бой ----------
  // Появление (INTRO_T): 0–0,45 с силуэт трясёт прутья и рычит; до 1,3 с решётка уезжает вниз;
  // 1,3–2,5 с — прыжок к игроку, приземление, табличка с именем; 2,6–3,5 с — дверь главы за боссом
  // разъезжается, за ней портал главы; потом бой.
  bossOffset(F) {
    if (F.introT > 0) {
      const u = INTRO_T - F.introT;
      if (u < CAGE_T) { const k = u / CAGE_T; return { y: CAGE_DY, g: CAGE_DY, s: CAGE_S, shake: 2 + k * k * 10, sil: 1 }; }   // стоит там же и того же размера, что силуэт на картинке клетки — без скачка при переходе
      const idle = Math.sin(this.time * 2.2) * 6;   // приземляется сразу в место и размер айдла боя — без подхода и отката после
      if (u < JUMP_T) { const p = (u - CAGE_T) / (JUMP_T - CAGE_T); return { y: CAGE_DY * (1 - p) - Math.sin(p * Math.PI) * 230 + idle * p, g: CAGE_DY * (1 - p), s: CAGE_S + (1 - CAGE_S) * p, shake: 0, sil: Math.max(0, 1 - p * 2.5) }; }
      return { y: idle, s: 1, shake: 0, sil: 0 };
    }
    return { y: Math.sin(this.time * 2.2) * 6, s: 1, shake: 0, sil: 0 };
  }
  // длительность смерти по главам, с: крыс, страж, голем, паук, Часовщик
  static DEATH_T = [3.2, 3.4, 4.0, 3.0, 6.2];
  // ---------- смерть босса: после последнего попадания, до окна победы (длительность — DEATH_T) ----------
  // крыс исчезает в клубе дыма и рассыпается хламом, страж рассыпается на куски, голем тает в лужу, паук искрит и взрывается,
  // Часовщика засасывает в часы, часы досчитывают до нуля и рассыпаются прахом
  startDeath(ch) { this.death = { ch, t: 0, boom: false, pieces: null, flash2: false, dust: false }; }
  drawDeath(ctx, F, cx, cy) {
    const D = this.death, t = D.t, ch = D.ch, K = BOSS_KS[ch];
    const sm = (a, b) => { const x = Math.max(0, Math.min(1, (t - a) / (b - a))); return x * x * (3 - 2 * x); };
    const feet = 245;
    const st = hasRig(ch) ? { act: 'death', at: t, kicks: [] } : undefined;   // риг: сразу в позу сжатия, дальше смерть своей главы
    const body = (sx = 1, sy = 1, a = 1, rot = 0, dx = 0) => {   // тело, сжатое к ногам
      if (a <= 0.01) return;
      ctx.save(); ctx.globalAlpha = a; ctx.translate(cx + dx, cy + feet * K); ctx.rotate(rot); ctx.scale(K * sx, K * sy); ctx.translate(0, -feet);
      drawBossBody(ctx, ch, this.time, { cast: 0, st }); ctx.restore(); ctx.globalAlpha = 1;
    };
    const glow = (a, sx = 1, sy = 1, dx = 0) => {   // белая вспышка поверх тела
      if (a <= 0.01) return;
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = Math.min(1, a);
      ctx.translate(cx + dx, cy + feet * K); ctx.scale(K * sx, K * sy); ctx.translate(0, -feet);
      drawBossBody(ctx, ch, this.time, { cast: 0, st, direct: true }); ctx.restore();   // direct: без холста 1240×1320 на каждом кадре смерти (фриз на телефонах, 11-22)
    };
    const tr = (amp) => (Math.random() - 0.5) * amp;
    const shadow = () => {};   // в бою тени нет (11-03) — и в анимации смерти она не появляется
    // куски тела (страж, паук): сетка прямоугольников, каждый летит сам
    const makePieces = (out) => {
      D.pieces = [];
      for (let r = 0; r < 4; r++) for (let c = 0; c < 3; c++) {
        const w = 160, h = 145, x0 = -240 + c * w, y0 = -320 + r * h, pcx = x0 + w / 2, pcy = y0 + h / 2;
        D.pieces.push({ x0, y0, w, h, pcx, pcy, t0: t, vx: out ? pcx * 5 + tr(300) : pcx * 1.4 + tr(260), vy: out ? pcy * 3 - 500 - Math.random() * 300 : -250 - Math.random() * 350, vr: tr(out ? 10 : 6) });
      }
    };
    const drawPieces = (fadeAt, floor) => {
      for (const p of D.pieces) {
        const u = t - p.t0;
        let dx = p.vx * u, dy = p.vy * u + 700 * u * u, rot = p.vr * u;
        if (floor && p.pcy + dy > feet - 30) { const k = (feet - 30 - p.pcy) / Math.max(1, dy); dy = feet - 30 - p.pcy; rot *= Math.max(0, Math.min(1, k)) + 0.15; dx *= 0.9; }
        const a = 1 - Math.max(0, Math.min(1, (t - fadeAt) / 0.8));
        if (a <= 0) continue;
        ctx.save(); ctx.globalAlpha = a; ctx.translate(cx, cy); ctx.scale(K, K);
        ctx.translate(p.pcx + dx, p.pcy + dy); ctx.rotate(rot); ctx.translate(-p.pcx, -p.pcy);
        ctx.beginPath(); ctx.rect(p.x0, p.y0, p.w, p.h); ctx.clip();
        drawBossBody(ctx, ch, this.time, { cast: 0, st }); ctx.restore();
      }
      ctx.globalAlpha = 1;
    };
    // части рига (крыс, страж, голем, паук) разлетаются от центра тела, кувыркаясь, и падают вниз за кадр
    const rigBurst = () => {
      rigPose(ch, this.time, st);
      D.rp = rigPieces(ch).map(p => {
        const dx = p.cx - 400, dy = p.cy - 470, d = Math.hypot(dx, dy) || 1, v = 450 + Math.random() * 550;
        return { ...p, vx: dx / d * v + tr(300), vy: dy / d * v * 0.5 - 900 - Math.random() * 500, vr: tr(16), t0: t };
      });
    };
    // обвал (голем): части сыплются сверху вниз почти на месте, у пола останавливаются — куча обломков
    const rigCollapse = () => {
      rigPose(ch, this.time, st);
      const floor = 790;   // пол в кадре рига 800×880 (ступни)
      D.rp = rigPieces(ch).map(p => {
        const h = Math.min(p.im.width, p.im.height) * 0.32, land = floor - h - Math.random() * 30;
        const vy = -60 - Math.random() * 120, dy = Math.max(0, land - p.cy), G = 1300;
        const tl = (-vy + Math.sqrt(vy * vy + 4 * G * dy)) / (2 * G);   // когда коснётся пола
        return { ...p, vx: (p.cx - 400) * 0.35 + tr(80), vy, G, vr: tr(5), land: Math.max(p.cy, land), tl, t0: t + (880 - p.cy) / 880 * 0.35 };   // нижние падают раньше — складывается сверху
      });
      this.burst(cx, cy, '#e6fbff', 20, 380, 'spark');
    };
    const drawRigPieces = (fadeAt) => {
      const k = SPRITE.w / 800, a = 1 - sm(fadeAt, fadeAt + 0.6);
      if (a <= 0) return;
      for (const p of D.rp) {
        const m = p.m;
        let u = Math.max(0, t - p.t0), px, py, rot;
        if (p.land != null) {   // обвал: падает до пола и лежит
          const ul = Math.min(u, p.tl);
          px = p.cx + p.vx * ul; py = Math.min(p.land, p.cy + p.vy * ul + p.G * ul * ul); rot = p.vr * ul;
          if (u >= p.tl && !p.hit) { p.hit = true; this.parts.push({ type: 'dust', x: cx + ((px * k + SPRITE.x)) * K, y: cy + (py * k + SPRITE.y + 40) * K, vx: tr(40), vy: -40, life: 0, max: 0.9, size: 14, color: 'rgba(230,245,255,.6)' }); this.shake = Math.max(this.shake, 6); }
        } else { px = p.cx + p.vx * u; py = p.cy + p.vy * u + 2600 * u * u; rot = p.vr * u; }
        ctx.save(); ctx.globalAlpha = a;
        ctx.translate(cx, cy + feet * K); ctx.scale(K, K); ctx.translate(0, -feet);
        ctx.translate(SPRITE.x, SPRITE.y); ctx.scale(k, k);   // кадр рига 800×880
        ctx.translate(px, py); ctx.rotate(rot); ctx.translate(-p.cx, -p.cy);
        ctx.transform(m.a, m.b, m.c, m.d, m.e, m.f); ctx.drawImage(p.im, p.x, p.y);
        ctx.restore();
      }
    };
    const trem = Math.min(1, t / 1.0);
    if (!D.poof && t > 1.0 && ch !== 0 && ch !== 2) { D.poof = true; this.sprite('smoke', cx, cy + 60 * K, 760 * K, 1.1); }   // мультяшный клуб дыма в момент взрыва (крыс и голем не взрываются)
    if (ch === 0) {   // крыс (#114): сжимается и трясётся всё сильнее — «Пух!» в клубе дыма, из облака сыплются винтики, гайки, шестерни и ключ
      const T0 = 1.15;
      if (!D.boom && t > T0) {
        D.boom = true; D.lt = t;
        this.sprite('smoke', cx, cy - 20 * K, 640 * K, 1.0);
        this.flash = 0.45; this.flashColor = '#fff'; this.shake = 18;
        this.burst(cx, cy, '#ffffff', 26, 620, 'spark'); this.burst(cx, cy, '#ffd36b', 16, 480, 'spark');
        this.text(i18n('poof'), cx, cy - 170 * K, '#ffffff', 1.0, 64);
        const kinds = ['screw', 'screw', 'screw', 'screw', 'bolt', 'bolt', 'bolt', 'bolt', 'nut', 'nut', 'nut', 'nut', 'nut', 'gear', 'gear', 'gear', 'wrench'];
        D.junk = kinds.map((kind, i) => ({
          kind, x: cx + tr(120 * K), y: cy - 40 * K + tr(140 * K),
          ...(() => { const an = Math.random() * Math.PI * 2, sp = (1000 + Math.random() * 900) * K; return { vx: Math.cos(an) * sp, vy: Math.sin(an) * sp }; })(),   // во все стороны и за экран, на поле не падает (пользователь 11-07)
          rot: Math.random() * 6, vr: tr(14), floor: 1e9, ci: i % 8, r: (kind === 'gear' ? 26 + Math.random() * 14 : 21) * K,
        }));
      }
      if (!D.boom) {
        const k = sm(0, T0), w = Math.sin(t * 40) * 0.04 * k;
        body(1 - 0.06 * k + w, 1 - 0.12 * k - w, 1, tr(0.06 * k), tr(4 + 22 * k));
        glow(0.15 + 0.6 * k * (0.6 + 0.4 * Math.sin(t * 34)), 1 - 0.06 * k, 1 - 0.12 * k);
      } else {
        const a = 1 - sm(T0, T0 + 0.12);   // тело гаснет в дыму почти сразу
        if (a > 0) { body(0.94, 0.88, a); glow(a, 0.94, 0.88); }
        this.drawJunk(ctx, D, K, t, 1 - sm(Renderer.DEATH_T[0] - 0.5, Renderer.DEATH_T[0]));
      }
    } else if (ch === 2 && hasRig(ch)) {   // голем — без взрыва (#56): трясётся, трескается и разваливается — части падают вниз и складываются кучей
      if (!D.rp && t > 1.0) { rigCollapse(); this.shake = 14; }
      if (!D.rp) { shadow(1); body(1, 1, 1, 0, tr(12 * trem)); glow((Math.sin(t * 22) * 0.5 + 0.5) * 0.3 * trem); }
      else { shadow(1 - sm(1.4, 2.4)); drawRigPieces(3.3); }
    } else if (ch === 1 && hasRig(ch)) {   // страж: трясётся и светится, взрыв — части разлетаются (пользователь: «как у паука»)
      if (!D.rp && t > 1.0) {
        rigBurst(); this.shake = 30; this.flash = 0.5; this.flashColor = '#fff';
        const col = '#ff9a3a', bits = ['#8d8799', '#6d6a78', '#b04a2a'];
        this.burst(cx, cy, col, 50, 900, 'spark'); this.burst(cx, cy, '#ffffff', 20, 600, 'spark');
        for (let i = 0; i < 24; i++) this.confetti(cx + tr(200), cy + tr(200), 600, bits);
        this.parts.push({ type: 'ring', x: cx, y: cy, life: 0, max: 0.6, size: 60, color: col, vx: 0, vy: 0 });
      }
      if (!D.rp) { shadow(1); body(1, 1, 1, 0, tr(16 * trem)); glow((Math.sin(t * 26) * 0.5 + 0.5) * 0.5 * trem); }
      else { shadow(1 - sm(1.0, 1.5)); drawRigPieces(2.4); }
    } else if (ch === 1) {   // страж: трясётся, трещит и рассыпается на куски, они падают на пол
      if (!D.pieces && t > 1.0) { makePieces(false); this.shake = 26; this.burst(cx, cy, '#ff9a3a', 36, 700, 'spark'); for (let i = 0; i < 20; i++) this.confetti(cx + tr(200), cy + tr(200), 500, ['#8d8799', '#6d6a78', '#b04a2a']); }
      if (!D.pieces) { shadow(1); body(1, 1, 1, 0, tr(16 * trem)); glow((Math.sin(t * 26) * 0.5 + 0.5) * 0.45 * trem); }
      else { shadow(1 - sm(1.2, 2.2)); drawPieces(2.6, true); }
    } else if (ch === 2) {   // голем: дрожит и тает — оседает, течёт каплями, остаётся лужа и пар
      const m = sm(0.8, 3.0);
      if (t > 0.8 && t < 3.0 && Math.random() < 0.6) this.parts.push({ type: 'drop', x: cx + tr(260 * K * (1 + 0.3 * m)), y: cy + feet * K - (1 - m) * 420 * K * Math.random(), vx: tr(40), vy: 60, life: 0, max: 0.7, size: 4 + Math.random() * 5, color: '#9fdcff' });
      if (t > 1.2 && t < 3.4 && Math.random() < 0.25) this.parts.push({ type: 'dust', x: cx + tr(300 * K), y: cy + feet * K - 20, vx: tr(30), vy: -60 - Math.random() * 60, life: 0, max: 1.4, size: 10 + Math.random() * 10, color: 'rgba(230,245,255,.55)' });
      const pa = Math.min(1, m * 1.5) * (1 - sm(3.0, 3.6));
      if (pa > 0) {   // лужа
        const rx = (120 + 210 * m) * K * 1.3, ry = (18 + 22 * m) * K * 1.3, py = cy + feet * K;
        ctx.globalAlpha = pa; ctx.fillStyle = '#5fb4e8'; ctx.beginPath(); ctx.ellipse(cx, py, rx, ry, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = 'rgba(220,245,255,.7)'; ctx.beginPath(); ctx.ellipse(cx - rx * 0.3, py - ry * 0.3, rx * 0.35, ry * 0.25, 0, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1;
      } else if (t < 1) shadow(1);
      const wob = Math.sin(t * 9) * 0.05 * m;
      body(1 + 0.3 * m + wob, 1 - 0.92 * m, 1 - sm(2.4, 3.0), 0, tr(12 * trem * (1 - m)));
      glow((0.15 + 0.35 * m) * (1 - sm(2.4, 3.0)), 1 + 0.3 * m + wob, 1 - 0.92 * m);
    } else if (ch === 3) {   // паук: наливается светом, по телу бьют молнии — взрыв, куски разлетаются
      if (!D.pieces && !D.rp) {
        const k = sm(0, 1.8);
        shadow(1); body(1, 1, 1, 0, tr(6 + 18 * k));
        glow(0.15 + 0.75 * k * (0.75 + 0.25 * Math.sin(t * 40)));
        ctx.save(); ctx.strokeStyle = '#d6f4ff'; ctx.lineWidth = 3 + 3 * k; ctx.shadowColor = '#5ee0ff'; ctx.shadowBlur = this.lite ? 0 : 18;
        for (let i = 0; i < 2 + Math.floor(k * 6); i++) { const a = Math.random() * Math.PI * 2, r1 = 40 * K, r2 = (160 + Math.random() * 200) * K; zig(ctx, cx + Math.cos(a) * r1, cy + Math.sin(a) * r1, cx + Math.cos(a) * r2, cy + Math.sin(a) * r2, 6); }
        ctx.restore();
        if (t > 1.8) { if (hasRig(ch)) rigBurst(); else makePieces(true); this.shake = 40; this.flash = 0.8; this.flashColor = '#e8fbff'; this.burst(cx, cy, '#5ee0ff', 70, 1100, 'spark'); this.burst(cx, cy, '#ffffff', 30, 700, 'spark'); this.parts.push({ type: 'ring', x: cx, y: cy, life: 0, max: 0.7, size: 60, color: '#bff3ff', vx: 0, vy: 0 }); }
      } else if (D.rp) drawRigPieces(2.4); else drawPieces(2.4, false);
    } else this.drawClockDeath(ctx, D, cx, cy, K, sm, tr, body, glow, shadow, trem);
  }
  // хлам из крыса: летит, падает, отскакивает от пола и кувыркается
  drawJunk(ctx, D, K, t, alpha) {
    const dt = Math.min(0.05, t - D.lt); D.lt = t;
    for (const j of D.junk) {
      j.x += j.vx * dt; j.y += j.vy * dt; j.rot += j.vr * dt;
      if (j.y > j.floor && j.vy > 0) {
        j.y = j.floor; j.vy = Math.abs(j.vy) > 160 * K ? -j.vy * 0.42 : 0; j.vx *= 0.65; j.vr = j.vy ? j.vr * 0.7 : j.vx / Math.max(1, j.r);
        if (j.vy) this.burst(j.x, j.y, '#cfc6b8', 3, 120, 'spark');
      }
      if (alpha <= 0) continue;
      ctx.save(); ctx.globalAlpha = alpha; ctx.translate(j.x, j.y); ctx.rotate(j.rot);
      ctx.lineWidth = 3; ctx.strokeStyle = INK; ctx.lineJoin = 'round';
      if (j.kind === 'screw') {   // обычный железный винтик сбоку: шляпка со шлицем и резьба
        const r = j.r * 0.8, L = j.r * 2.2;
        ctx.fillStyle = '#b9b4c4';
        ctx.beginPath(); ctx.moveTo(-r * 0.4, 0); ctx.lineTo(r * 0.4, 0); ctx.lineTo(r * 0.12, L); ctx.lineTo(-r * 0.12, L); ctx.closePath(); ctx.fill(); ctx.stroke();
        for (let k = 1; k < 4; k++) { const y = L * k / 4.2, w = r * (0.4 - 0.27 * k / 4.2); ctx.beginPath(); ctx.moveTo(-w, y); ctx.lineTo(w, y - 4 * K); ctx.stroke(); }
        ctx.fillStyle = '#d4d0dc'; ctx.beginPath(); ctx.ellipse(0, 0, r, r * 0.42, 0, Math.PI, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(0, -r * 0.4); ctx.lineTo(0, 0); ctx.stroke();
      } else if (j.kind === 'bolt') {   // болт: шестигранная головка и стержень с резьбой
        const r = j.r * 0.85, L = j.r * 2.4, w = r * 0.42;
        ctx.fillStyle = '#a7a2b4'; ctx.beginPath(); ctx.rect(-w, 0, 2 * w, L); ctx.fill(); ctx.stroke();
        for (let k = 1; k < 5; k++) { const y = L * (0.15 + k * 0.17); ctx.beginPath(); ctx.moveTo(-w, y); ctx.lineTo(w, y - 4 * K); ctx.stroke(); }
        ctx.fillStyle = '#c9c4d4'; ctx.beginPath(); ctx.rect(-r, -r * 0.55, 2 * r, r * 0.6); ctx.fill(); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(-r * 0.33, -r * 0.55); ctx.lineTo(-r * 0.33, r * 0.05); ctx.moveTo(r * 0.33, -r * 0.55); ctx.lineTo(r * 0.33, r * 0.05); ctx.stroke();
      }
      else if (j.kind === 'nut') {
        ctx.beginPath(); for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; ctx.lineTo(Math.cos(a) * j.r, Math.sin(a) * j.r); } ctx.closePath();
        ctx.fillStyle = '#b9b4c4'; ctx.fill(); ctx.stroke();
        ctx.beginPath(); ctx.arc(0, 0, j.r * 0.42, 0, Math.PI * 2); ctx.fillStyle = '#4a3a55'; ctx.fill(); ctx.stroke();
      } else if (j.kind === 'gear') {
        gear(ctx, 0, 0, j.r, 8); ctx.fillStyle = j.ci % 2 ? '#d9a441' : '#9a94a8'; ctx.fill(); ctx.stroke();
      } else {   // гаечный ключ: ручка и два зева
        const L = 62 * K, w = 11 * K, R = 21 * K;
        ctx.fillStyle = '#c3c8d2';
        ctx.beginPath(); ctx.roundRect(-L, -w, 2 * L, 2 * w, w); ctx.fill(); ctx.stroke();
        for (const e of [-1, 1]) {
          ctx.beginPath(); ctx.arc(e * L, 0, R, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
          ctx.fillStyle = '#4a3a55'; ctx.beginPath(); ctx.rect(e * L + (e > 0 ? 0 : -R - 2), -R * 0.38, R + 2, R * 0.76); ctx.fill();
          ctx.fillStyle = '#c3c8d2';
        }
      }
      ctx.restore();
    }
  }
  drawClockDeath(ctx, D, cx, cy, K, sm, tr, body, glow, shadow, trem) {
    const t = D.t, CY = cy - 40 * K;
    // 0–1 с: трясётся; 1–3,2 с: вокруг появляются часы и отматывают время назад, его затягивает в центр
    const k = sm(1.0, 3.2);
    if (t < 3.2) {
      shadow(1 - k);
      const s = 1 - k * k;
      if (s > 0.02) {
        ctx.save(); ctx.translate(cx + tr(14 * trem), CY); ctx.rotate(-k * k * 7); ctx.scale(s, s); ctx.translate(-cx, -CY);
        body(1, 1, 1); glow(0.2 + 0.5 * k + (t < 1 ? (Math.sin(t * 28) * 0.5 + 0.5) * 0.4 : 0));
        ctx.restore();
      }
    }
    const R = 26 + 110 * sm(1.0, 3.0);   // центральные часы растут, пока его засасывает
    const orbA = 1 - sm(3.1, 3.4);       // орбита маленьких часов, стрелки крутятся назад
    if (t > 1.0 && orbA > 0) for (let i = 0; i < 8; i++) {
      const app = sm(1.0 + i * 0.12, 1.4 + i * 0.12);
      if (app <= 0) continue;
      const rad = (280 - 170 * k) * K, a = i / 8 * Math.PI * 2 - t * (1.5 + 2.5 * k);
      ctx.globalAlpha = app * orbA;
      this.clockFace(ctx, cx + Math.cos(a) * rad, CY + Math.sin(a) * rad * 0.8, 30 * K + 6, -t * 12 - i, null);
    }
    ctx.globalAlpha = 1;
    if (t > 3.2 && !D.flash2) {   // яркая вспышка — он исчез
      D.flash2 = true; this.flash = 1; this.flashColor = '#fff6d0'; this.shake = 30;
      this.burst(cx, CY, '#ffe08a', 70, 1000, 'spark');
      this.parts.push({ type: 'ring', x: cx, y: CY, life: 0, max: 0.8, size: R, color: '#ffe08a', vx: 0, vy: 0 });
    }
    if (t > 1.0) {
      // 3,2–5,2 с: остались только часы — досчитывают 3, 2, 1, 0; 5,2–6,2 с: рассыпаются прахом
      const cnt = t < 3.2 ? null : Math.max(0, 3 - Math.floor((t - 3.2) / 0.5));
      const hand = t < 3.2 ? -t * 9 : -Math.PI / 2 + Math.max(0, 1 - (t - 3.2) / 2) * Math.PI * 1.5;
      const a = sm(1.0, 1.6) * (1 - sm(5.2, 5.9));
      if (t > 5.2 && !D.dust) {
        D.dust = true;
        for (let i = 0; i < 140; i++) { const r = Math.sqrt(Math.random()) * R, q = Math.random() * Math.PI * 2; this.parts.push({ type: 'dust', x: cx + Math.cos(q) * r, y: CY + Math.sin(q) * r, vx: tr(60) + 30, vy: -20 - Math.random() * 90, life: 0, max: 1 + Math.random() * 1.2, size: 2 + Math.random() * 4, color: ['#d9c89a', '#a8977a', '#f2e6c4', '#8a7a62'][i % 4], delay: Math.random() * 0.5 }); }
      }
      if (a > 0) {
        ctx.globalAlpha = a;
        this.clockFace(ctx, cx + (t > 4.9 && t < 5.2 ? tr(6) : 0), CY, R, hand, cnt);
        ctx.globalAlpha = 1;
      }
    }
  }
  // защита части тела (способность «Щит»): тёмно-фиолетовый купол с золотыми сотами и замком — не сливается
  // с бело-голубым Големом (#73); в последнюю секунду мигает — скоро спадёт
  partShield(ctx, x, y, rx, ry, left) {
    const a = left < 1 ? 0.45 + 0.55 * Math.abs(Math.sin(this.time * 10)) : 1;
    ctx.save(); ctx.globalAlpha *= a; ctx.translate(x, y);
    ctx.beginPath(); ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(46,18,70,.5)'; ctx.fill();
    ctx.lineWidth = 9; ctx.strokeStyle = INK; ctx.stroke();
    ctx.lineWidth = 5; ctx.strokeStyle = '#ffc84a'; ctx.stroke();
    ctx.save(); ctx.clip();   // соты внутри купола
    ctx.strokeStyle = 'rgba(255,200,74,.55)'; ctx.lineWidth = 2.5; const h = 20;
    for (let gy = -ry, row = 0; gy <= ry + h; gy += h * 0.87, row++) for (let gx = -rx - h + (row % 2) * h * 0.75; gx <= rx + h; gx += h * 1.5) {
      ctx.beginPath(); for (let i = 0; i < 6; i++) { const an = i * Math.PI / 3; ctx.lineTo(gx + Math.cos(an) * h * 0.5, gy + Math.sin(an) * h * 0.5); } ctx.closePath(); ctx.stroke();
    }
    ctx.restore();
    ctx.fillStyle = '#ffc84a'; ctx.strokeStyle = INK; ctx.lineWidth = 3.5;   // замок
    ctx.beginPath(); ctx.arc(0, -8, 9, Math.PI, 0); ctx.lineWidth = 5; ctx.stroke(); ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.roundRect(-13, -8, 26, 21, 4); ctx.fill(); ctx.stroke();
    ctx.fillStyle = INK; ctx.beginPath(); ctx.arc(0, 1, 3.5, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
  // в картинке циферблата у края остались огрызки стёртых рисок — закрашиваем чистым кремом и обводим ровно (пользователь 11-10)
  cleanFace(ctx, r) {
    ctx.fillStyle = '#f8efe0'; ctx.beginPath(); ctx.arc(0, 0, r * 0.8, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = INK; ctx.lineWidth = Math.max(2, r * 0.045); ctx.stroke();   // обводка до золотого обода (0,82r)
  }
  clockFace(ctx, x, y, r, hand, digit) {   // циферблат: латунный обод, 12 рисок, стрелка, крупная цифра отсчёта
    const face = rigImage(4, 'clock');
    if (face) {   // те же часы, что летят в «Курантах» (#66): картинка циферблата и золотые стрелки-ромбы
      const k = r / 79;
      ctx.save(); ctx.translate(x, y);
      ctx.drawImage(face, -r, -r, r * 2, r * 2); this.cleanFace(ctx, r);
      ctx.strokeStyle = INK; ctx.lineWidth = Math.max(2, 3 * k); ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = '#3b2645';
      for (let i = 0; i < 12; i++) { ctx.save(); ctx.rotate(i * Math.PI / 6); const big = i % 3 === 0; ctx.fillRect(-(big ? 3.5 : 2) * k, -56 * k, (big ? 7 : 4) * k, (big ? 14 : 9) * k); ctx.restore(); }
      if (digit != null) {   // цифра на латунной табличке под часами, а не на циферблате — не залезает на стрелки (#72)
        const pw = r * 0.72, ph = r * 0.58, py = r + r * 0.12;
        ctx.fillStyle = '#c9a24a'; ctx.strokeStyle = INK; ctx.lineWidth = Math.max(2, 3 * k);
        ctx.beginPath(); ctx.roundRect(-pw / 2, py, pw, ph, ph * 0.3); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#f6eed6'; ctx.beginPath(); ctx.roundRect(-pw / 2 + 4 * k, py + 4 * k, pw - 8 * k, ph - 8 * k, ph * 0.22); ctx.fill();
        ctx.font = `900 ${Math.round(ph * 0.72)}px system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillStyle = digit === 0 ? '#e0303a' : '#3b2645'; ctx.fillText(String(digit), 0, py + ph * 0.54);
      }
      const arm = (a, len, w) => { ctx.save(); ctx.rotate(a + Math.PI / 2); ctx.beginPath(); ctx.moveTo(0, 4 * k); ctx.lineTo(-w * k, -len * 0.55 * k); ctx.lineTo(0, -len * k); ctx.lineTo(w * k, -len * 0.55 * k); ctx.closePath(); ctx.fillStyle = '#f2c14a'; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = Math.max(1.5, 2.5 * k); ctx.stroke(); ctx.restore(); };
      arm(hand * 0.25 - Math.PI / 2 * 0.75, 34, 6); arm(hand, 50, 5);
      ctx.fillStyle = '#f2c14a'; ctx.strokeStyle = INK; ctx.lineWidth = Math.max(1.5, 2.5 * k); ctx.beginPath(); ctx.arc(0, 0, 9 * k, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.restore(); return;
    }
    ctx.save();
    ctx.fillStyle = '#c9a24a'; ctx.strokeStyle = '#1a1020'; ctx.lineWidth = Math.max(2, r * 0.06);
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#f6eed6'; ctx.beginPath(); ctx.arc(x, y, r * 0.84, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#3b2645'; ctx.lineWidth = Math.max(1.5, r * 0.04);
    for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; ctx.beginPath(); ctx.moveTo(x + Math.cos(a) * r * 0.68, y + Math.sin(a) * r * 0.68); ctx.lineTo(x + Math.cos(a) * r * 0.8, y + Math.sin(a) * r * 0.8); ctx.stroke(); }
    if (digit != null) { ctx.fillStyle = digit === 0 ? '#e0303a' : '#3b2645'; ctx.font = `900 ${Math.round(r * 0.9)}px system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(String(digit), x, y + r * 0.05); }
    ctx.strokeStyle = '#1a1020'; ctx.lineWidth = Math.max(2, r * 0.07);
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(hand) * r * 0.72, y + Math.sin(hand) * r * 0.72); ctx.stroke();
    ctx.fillStyle = '#1a1020'; ctx.beginPath(); ctx.arc(x, y, Math.max(2, r * 0.08), 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
  // прутья клетки перед боссом (как на картинке клетки, makeCage): трясутся, потом уезжают вниз
  drawCage(ctx, F, u) {
    const p = easeInOut(Math.min(1, Math.max(0, (u - 0.45) / (CAGE_T - 0.45)))), sh = u < 0.45 ? (Math.random() - 0.5) * 8 : 0;
    const bar = (x, y, w, h, vert) => {
      const gr = vert ? ctx.createLinearGradient(x, 0, x + w, 0) : ctx.createLinearGradient(0, y, 0, y + h);
      gr.addColorStop(0, '#45434f'); gr.addColorStop(0.35, '#6f6d7c'); gr.addColorStop(1, '#3a3842');   // мягче контраст (пользователь 11-03: прутья отвлекали от винтиков)
      ctx.fillStyle = gr; ctx.fillRect(x, y, w, h); ctx.strokeStyle = 'rgba(12,11,16,.6)'; ctx.lineWidth = 1.5; ctx.strokeRect(x, y, w, h);
    };
    const H = BOARD_H + (this.ext || 0);
    ctx.save(); ctx.beginPath(); ctx.rect(BX, BY, BOARD_W, H); ctx.clip();
    ctx.translate(sh, p * (H + 30));   // решётка целиком уезжает вниз, в пол
    ctx.globalAlpha = CAGE_A;   // как прутья в scenes.makeCage: тоньше и бледнее
    for (let x = 30; x < BOARD_W; x += 75) bar(BX + x - 7, BY, 14, BOARD_H, true);
    bar(BX, BY + 62, BOARD_W, 19, false); bar(BX, BY + BOARD_H - 81, BOARD_W, 19, false);
    ctx.restore();
  }
  // дверь главы за боссом (без ручки): закрыта, пока он в клетке; после приземления створки разъезжаются — за ней портал
  drawIntroDoor(ctx, u) {
    const d = this.introDoor;
    if (!d || u >= DOOR_T[1]) return;
    const o = easeInOut(Math.min(1, Math.max(0, (u - DOOR_T[0]) / (DOOR_T[1] - DOOR_T[0])))) * BOARD_W / 2, hw = d.width / 2;
    // дверь дорисована вниз на всю растяжку (makeCageBack с высотой 880 + fightExtMax): поле открывает её, без растяжения
    const H = BOARD_H + (this.ext || 0), w2 = BOARD_W / 2, mx = BX + BOARD_W / 2;
    ctx.save(); ctx.beginPath(); ctx.rect(BX, BY, BOARD_W, H); ctx.clip();
    ctx.drawImage(d, 0, 0, hw, d.height, mx - w2 - o, BY, w2, d.height);
    ctx.drawImage(d, hw, 0, hw, d.height, mx + o, BY, w2, d.height);
    if (o > 0) { ctx.fillStyle = 'rgba(0,0,0,.5)'; ctx.fillRect(mx - o - 10, BY, 10, H); ctx.fillRect(mx + o, BY, 10, H); }   // тень у кромок створок
    ctx.restore();
  }
  drawFight(ctx, g) {
    const F = g.fight;
    const u = INTRO_T - F.introT;
    if (F.introT > 0 && u >= 0.45 && !this.cageOpen) { this.cageOpen = true; this.shake = 10; }   // решётка лязгнула и поехала
    if (F.introT > 0 && u >= CAGE_T && !this.cageBroken) {   // прыжок из клетки
      this.cageBroken = true; this.shake = 22;
      this.burst(BX + BOSS_CX, BY + BOSS_CY + CAGE_DY, '#ffd36b', 30, 600, 'spark');
    }
    if (F.introT > 0 && u >= DOOR_T[0] && !this.doorOpened) { this.doorOpened = true; this.shake = 8; this.flash = 0.25; this.flashColor = THEMES[F.ch].glow; }
    if (F.introT > 0 && u >= JUMP_T && !this.landed) { this.landed = true; this.shake = 46; this.flash = 0.45; this.flashColor = '#ffffff'; this.punch = 1; this.onBossLand?.(); for (const [size, max] of [[70, 0.55], [130, 0.8]]) this.parts.push({ type: 'ring', x: BX + BOSS_CX, y: BY + BOSS_CY + 230 * BOSS_KS[F.ch], vx: 0, vy: 0, life: 0, max, size, color: '#ffffff' });   // тяжёлое приземление (было 26)
      this.bossBanner = 2.2; this.burst(BX + BOSS_CX, BY + BOSS_CY + 230 * BOSS_KS[F.ch], '#ffffff', 30, 500, 'spark'); for (let i = 0; i < 16; i++) this.confetti(BX + BOSS_CX + (Math.random() - 0.5) * 300, BY + BOSS_CY + 240 * BOSS_KS[F.ch], 300, ['#8d8799', '#c9c3d6', '#6d6a78']); }
    if (this.death) { this.drawDeath(ctx, F, BX + BOSS_CX + F.ox, BY + BOSS_CY + (F.oy || 0)); return; }
    const o = this.bossOffset(F);
    const cx = BX + BOSS_CX + F.ox + (o.shake ? (Math.random() - 0.5) * o.shake : 0), cy = BY + BOSS_CY + (F.oy || 0) + o.y;
    if (F.introT > 0) this.drawIntroDoor(ctx, u);
    if (F.introT <= 0) { this.bossGlow(ctx, F); this.bossAura(ctx, F, cx, cy); }
    // тень и аура каста; в заставке тень на полу клетки (o.g) и сжата вместе с боссом (o.s), в прыжке остаётся на полу
    // в бою тени нет (пользователь 11-03): в клетке есть, за прыжок из клетки плавно тает
    const sha = F.introT > 0 ? Math.max(0, Math.min(1, 1 - (u - CAGE_T) / (JUMP_T - CAGE_T))) : 0;
    if (sha > 0) { ctx.fillStyle = `rgba(0,0,0,${0.45 * sha})`; ctx.beginPath(); ctx.ellipse(cx, BY + BOSS_CY + (o.g || 0) + SHADOW_Y[F.ch] * BOSS_KS[F.ch] * o.s, 190 * BOSS_KS[F.ch] * o.s, 34 * BOSS_KS[F.ch] * o.s, 0, 0, Math.PI * 2); ctx.fill(); }
    if (F.introT > 0 && u < CAGE_T) {   // тревога: красная пульсация в темноте
      ctx.fillStyle = `rgba(255,30,50,${0.12 + 0.12 * Math.sin(u * 14)})`; ctx.fillRect(BX, BY, BOARD_W, BOARD_H);
    }
    if (F.warn > 0) {
      const rg = ctx.createRadialGradient(cx, cy, 60, cx, cy, 340);
      rg.addColorStop(0, `rgba(255,40,60,${0.45 * F.warn})`); rg.addColorStop(1, 'rgba(255,40,60,0)');
      ctx.fillStyle = rg; ctx.fillRect(BX, BY, BOARD_W, BOARD_H);
    }
    // замах: враг отклоняется назад и приподнимается; выпад: бросается к экрану
    // у боссов из частей замах и удары играют кости — общий наклон слабее, рывка нет
    const rig = hasRig(F.ch), st = rig ? rigTrack(F, this.time - (this.rigT ?? this.time)) : null; this.rigT = this.time;
    const lp = rig ? 0 : F.lunge > 0 ? Math.sin(Math.PI * (1 - F.lunge / 0.5)) : 0;   // у рига выпада нет: удары играют кости, на попадание по герою реакции нет (пользователь)
    const wind = F.warn * (rig ? 0.3 : 1);
    const base = rig ? ctx.getTransform() : null;
    ctx.save();
    if (F.introT <= 0) { ctx.shadowColor = hexA(THEMES[F.ch].glow2, 0.75); ctx.shadowBlur = this.lite ? 0 : 14; }   // мягкая светлая окантовка — босс отделён от фона
    ctx.translate(cx + (F.hitT > 0 && !rig ? Math.sin(this.time * 90) * F.hitT * 18 : 0)   // риг не трясётся целиком: на попадание дёргается только задетая часть (rigKick)
       + (wind > 0 ? Math.sin(this.time * 40) * wind * 4 : 0), cy - wind * 40 + lp * 30);
    ctx.rotate(-0.16 * wind + 0.05 * lp);
    const bk = BOSS_KS[F.ch] * o.s * (1 - 0.06 * wind + 0.12 * lp) * rigLeapScale(st);
    ctx.scale(bk, bk);
    const rel = rig ? base.inverse().multiply(ctx.getTransform()) : null;   // единицы босса → кадр рендера, со всеми качаниями и прыжком
    if (o.sil < 1) drawBossBody(ctx, F.ch, this.time, { cast: F.warn, st });
    // силуэт тает в прыжке — частями сразу в ctx: через холст 1240×1320 и его чёрную копию было 4 полноэкранные операции на кадр (фриз, 11-22)
    if (o.sil > 0) { ctx.globalAlpha = o.sil; drawBossBody(ctx, F.ch, this.time, { silhouette: true, st, direct: true }); ctx.globalAlpha = 1; }
    // вспышка попадания: части сразу в ctx (direct) и без тени — через холст-посредник 1240×1320 каждое попадание давало фриз на телефонах (11-22)
    if (F.hitT > 0) { ctx.shadowBlur = 0; ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = F.hitT * 0.45; drawBossBody(ctx, F.ch, this.time, { cast: 0, st, direct: true }); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; }
    ctx.restore();
    // паук: дуга между зелёными шарами усиков на голове (у старого спрайта была, на риге пропала — #61)
    if (rig && F.ch === 3 && o.sil < 1 && Math.sin(this.time * 13) + Math.sin(this.time * 5.3) > -0.6) {
      const kk = SPRITE.w / 800, at = (fx, fy) => { const q = rigPoint('head', fx, fy); return rel.transformPoint({ x: q.x * kk + SPRITE.x, y: q.y * kk + SPRITE.y }); };
      const a = at(339, 458), b = at(462, 457);
      const pts = [a]; for (let i = 1; i < 6; i++) pts.push({ x: a.x + (b.x - a.x) * i / 6 + (Math.random() - 0.5) * 8, y: a.y + (b.y - a.y) * i / 6 + (Math.random() - 0.5) * 18 }); pts.push(b);
      ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      for (const [col, lw] of [['rgba(93,255,158,.45)', 10], ['#eafff2', 3]]) { ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.beginPath(); pts.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)); ctx.stroke(); }
      ctx.restore();
    }
    // уязвимые места следуют за частями рига: смещения кладём в бой — по ним же считает попадания game.pointPos
    const rp = rig && rigAnchorPoints(F.ch, BOSS_ANCHORS[F.ch], SPRITE), K = BOSS_KS[F.ch];
    F.rigOff = rp ? rp.map(([ux, uy], i) => {
      const w = rel.transformPoint({ x: ux, y: uy }), a = BOSS_ANCHORS[F.ch][i];
      return [(w.x - cx) / K - a[0], (w.y - cy) / K - a[1]];   // от центра, у которого точки рисуются
    }) : null;
    if (F.introT > 0) {
      if (u < CAGE_T) {
        this.drawCage(ctx, F, u);
        if (u > 0.25) this.bubble(ctx, cx + 110, cy - 250 * BOSS_KS[F.ch], this.labels.roar, Math.min(1, (u - 0.25) * 4));
      }
      return;
    }
    // реплика босса в бою (main.bossQuip): облачко у головы, 1,8 с
    // у плеча, а не над головой: вверху полосы здоровья и атаки (пользователь 11-17); во время замаха молчит
    if (this.quip && !F.cast) { const q = this.quip, a = Math.min(1, q.t * 6, (QUIP_T - q.t) * 4); if (a > 0) this.bubble(ctx, cx + 150, cy - 120 * BOSS_KS[F.ch], q.text, a); }
    if (wind > 0) {   // «!» над головой и подсказка бить сейчас
      ctx.save(); ctx.translate(cx, Math.max(BY + 112, cy - 320 * BOSS_KS[F.ch] - wind * 40)); ctx.scale(   // не выше полосы атаки (#53)
      1 + 0.2 * Math.sin(this.time * 20), 1 + 0.2 * Math.sin(this.time * 20));
      ctx.fillStyle = '#ff2a3a'; ctx.strokeStyle = '#1a1020'; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.arc(0, 0, 34, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.font = '900 46px "Segoe UI", sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#fff'; ctx.fillText('!', 0, 2);
      ctx.restore();
    }
    // точки-слабости: у боссов с частями тела светится сама часть (ухо, лапа, хвост…)
    const parts = BOSS_PARTS[F.ch];
    for (const pt of F.points) {
      const a = BOSS_ANCHORS[F.ch][pt.a], off = (F.rigOff && F.rigOff[pt.a]) || [0, 0];
      const x = cx + (a[0] + off[0]) * BOSS_KS[F.ch], y = cy + (a[1] + off[1]) * BOSS_KS[F.ch];
      const pulse = 0.5 + 0.5 * Math.sin(this.time * (F.warn > 0 ? 18 : 6) + pt.a);   // во время замаха мигают быстрее: «бей сейчас»
      const col = SCREW_COLORS[pt.color];
      if (parts) {
        const [, , rx, ry] = parts[pt.a], k = 1 + pt.pop * 0.25;
        const ph = this.time * 2.3 + pt.a * 1.7;   // покачивание вокруг точки привязки — зона живая, а не приклеенная
        ctx.save(); ctx.translate(x + Math.sin(ph) * 3.3, y + Math.sin(ph * 1.3 + 1) * 2.75); ctx.rotate(Math.sin(ph * 0.8) * 0.132); ctx.scale(k * BOSS_KS[F.ch], k * BOSS_KS[F.ch]);
        const icy = F.ch === 2;   // у Голема синий/голубой сливается со льдом (#73): плотнее заливка и тёмный кант под цветной обводкой
        ctx.fillStyle = hexA(col, (icy ? 0.42 : 0.29) + 0.18 * pulse);   // мягче и прозрачнее (пользователь): заливка и обводка; значок цвета — непрозрачный
        ctx.beginPath(); ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2); ctx.fill();
        if (icy) { ctx.strokeStyle = 'rgba(16,10,32,.85)'; ctx.lineWidth = 10 + pulse * 1.5; ctx.stroke(); }
        ctx.strokeStyle = icy ? col : hexA(col, 0.72); ctx.lineWidth = 4 + pulse * 1.5; ctx.stroke();
        ctx.strokeStyle = 'rgba(255,255,255,.5)'; ctx.lineWidth = 2; ctx.setLineDash([8, 9]); ctx.lineDashOffset = -this.time * 30;   // пунктир — тонкий и бледный (пользователь)
        ctx.beginPath(); ctx.ellipse(0, 0, rx + 7, ry + 7, 0, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
        if (this.blinkPoint) {   // обучение: зона подмигивает — яркая вспышка цветом и светлый ореол (вместо пальца, пользователь 11-10)
          const bl = Math.pow(0.5 + 0.5 * Math.sin(this.time * 7), 2);
          ctx.save(); ctx.shadowColor = col; ctx.shadowBlur = this.lite ? 0 : 30 * bl;
          ctx.fillStyle = hexA(col, 0.5 * bl); ctx.beginPath(); ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = `rgba(255,255,255,${0.35 + 0.6 * bl})`; ctx.lineWidth = 6; ctx.beginPath(); ctx.ellipse(0, 0, rx + 12 + 8 * bl, ry + 12 + 8 * bl, 0, 0, Math.PI * 2); ctx.stroke();
          ctx.restore();
          // четыре стрелки по диагоналям смотрят в зону и «тыкают» в неё (пользователь 11-10)
          const push = 10 * (0.5 + 0.5 * Math.sin(this.time * 7));
          for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
            const ex = sx * (rx * 0.75 + 30 - push), ey = sy * (ry * 0.75 + 30 - push), an = Math.atan2(-sy, -sx);
            ctx.save(); ctx.translate(ex, ey); ctx.rotate(an);
            ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-22, -15); ctx.lineTo(-22, -6); ctx.lineTo(-44, -6); ctx.lineTo(-44, 6); ctx.lineTo(-22, 6); ctx.lineTo(-22, 15); ctx.closePath();
            ctx.fillStyle = '#fff'; ctx.strokeStyle = INK; ctx.lineWidth = 4; ctx.lineJoin = 'round'; ctx.stroke(); ctx.fill();
            ctx.restore();
          }
        }
        ctx.fillStyle = col; ctx.strokeStyle = '#fff'; ctx.lineWidth = 4;
        ctx.beginPath(); ctx.arc(0, 0, 22, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        symbol(ctx, pt.color, 11); ctx.fillStyle = '#fff'; ctx.fill();
        if (pt.ice) {   // ледяная корка: голубая глыба с гранями и снежинкой
          ctx.fillStyle = 'rgba(215,248,255,.82)'; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 5;
          ctx.beginPath(); for (let i = 0; i < 7; i++) { const an = i * Math.PI * 2 / 7 + 0.3; const kk = i % 2 ? 1.05 : 0.9; ctx.lineTo(Math.cos(an) * rx * kk, Math.sin(an) * ry * kk); } ctx.closePath(); ctx.fill(); ctx.stroke();
          ctx.strokeStyle = 'rgba(120,200,235,.8)'; ctx.lineWidth = 3;
          ctx.beginPath(); ctx.moveTo(-rx * 0.6, -ry * 0.3); ctx.lineTo(0, 0); ctx.lineTo(rx * 0.5, -ry * 0.5); ctx.moveTo(0, 0); ctx.lineTo(rx * 0.1, ry * 0.7); ctx.stroke();
          ctx.font = '900 34px "Segoe UI", sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; fillRich(ctx, '❄', 0, 2, '#5ab8e0');
        }
        ctx.restore();
        if (pt.shield > 0) this.partShield(ctx, x, y, rx * BOSS_KS[F.ch] + 18, ry * BOSS_KS[F.ch] + 18, pt.shield);
        continue;
      }
      const r = 30 * (1 + pt.pop * 0.6);
      ctx.fillStyle = hexA(col, 0.35 + 0.25 * pulse);
      ctx.beginPath(); ctx.arc(x, y, r + 14 + pulse * 6, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = col; ctx.strokeStyle = '#fff'; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.save(); ctx.translate(x, y); symbol(ctx, pt.color, 13); ctx.fillStyle = '#fff'; ctx.fill(); ctx.restore();
      // прицел
      ctx.strokeStyle = 'rgba(255,255,255,.8)'; ctx.lineWidth = 3;
      for (let i = 0; i < 4; i++) { const an = i * Math.PI / 2 + this.time; ctx.beginPath(); ctx.arc(x, y, r + 8, an, an + 0.6); ctx.stroke(); }
      if (pt.shield > 0) this.partShield(ctx, x, y, r + 18, r + 18, pt.shield);
    }
    this.drawSpellFx(ctx, F);
    if (F.wall) this.drawWall(ctx, F.wall);
    if (F.arc) this.drawArc(ctx, g);
    if (F.webs.length) this.drawWebs(ctx, F);
    if (F.pend) this.drawPend(ctx, g);
    if (this.focus > 0.01) { ctx.fillStyle = `rgba(10,4,20,${0.55 * this.focus})`; ctx.fillRect(-VIEW.x, -VIEW.y, VIEW.w, VIEW.h); }   // стоп-кадр: фон темнеет
    // шестерни врага: крутятся, растут по мере приближения (красный пунктир-мишень у рогатки убран — сбивал с толку, пользователь)
    for (const gr of F.gears) {
      const u = Math.min(1, gr.t / gr.T), x = BX + gr.x, y = BY + gr.y, r = gr.r * (0.8 + 0.5 * u);
      if (this.focus > 0.01) {   // в стоп-кадре шестерня горит ярче и пульсирует
        const gl = ctx.createRadialGradient(x, y, r * 0.5, x, y, r * 2.4);
        gl.addColorStop(0, `rgba(255,120,60,${0.75 * this.focus})`); gl.addColorStop(1, 'rgba(255,60,40,0)');
        ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(x, y, r * 2.4, 0, Math.PI * 2); ctx.fill();
        const k = (this.time * 1.3) % 1;
        ctx.strokeStyle = `rgba(255,255,255,${(1 - k) * this.focus})`; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(x, y, r * (1.1 + k * 0.9), 0, Math.PI * 2); ctx.stroke();
      }
      this.drawGearShot(ctx, gr, x, y, r, F.ch);
    }
    // летящие винтики
    for (const s of F.shots) {
      if (!s.sup) { this.drawScrew(ctx, s.color, BX + s.x, BY + s.y, s.t * 20, 1.05, 1); continue; }
      if (Math.random() < 0.7) this.parts.push({ type: 'spark', x: BX + s.x, y: BY + s.y, vx: (Math.random() - 0.5) * 60, vy: (Math.random() - 0.5) * 60, life: 0, max: 0.45, size: 9, color: SCREW_COLORS[Math.floor(Math.random() * 8)] });   // радужный хвост
      this.drawSuperScrew(ctx, BX + s.x, BY + s.y, s.t * 20, 1.1, 1, s.x * 0.01);
    }
    this.drawSpellOver(ctx, F);
    this.drawSling(ctx, g);
  }

  // Постоянные эффекты боссов глав 4–5: паук трещит током между лапами, вокруг Часовщика кружат шестерёнки;
  // в ярости — красный ореол и быстрые шестерни
  // шестерня-снаряд светится стихией босса: крыс — ядовитая слизь, страж — раскалённая ржавчина,
  // голем — мороз со снежинками, паук — ток с искрами, Часовщик — золото со стрелками
  // ледяная глыба лавины: неровный валун со снежной шапкой, крутится, сыплет снежной крошкой
  drawRock(ctx, gr, x, y, r) {
    const t = this.time, n = 9;
    for (let i = 0; i < 3; i++) { const k = (t * 2 + i / 3) % 1; ctx.fillStyle = `rgba(230,246,255,${0.7 * (1 - k)})`; ctx.beginPath(); ctx.arc(x + Math.sin(gr.seed + i * 2.3) * r * 0.7, y - r * (0.6 + k * 1.4), 5 * (1 - k * 0.5), 0, Math.PI * 2); ctx.fill(); }
    // яркий пульсирующий ореол и белая кайма — глыба не сливается со снежным фоном
    const pl = 0.75 + 0.25 * Math.sin(t * 9 + gr.seed);
    const gl = ctx.createRadialGradient(x, y, r * 0.8, x, y, r * 1.8);
    gl.addColorStop(0, `rgba(255,110,50,${0.9 * pl})`); gl.addColorStop(1, 'rgba(255,110,50,0)');
    ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(x, y, r * 1.8, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = `rgba(255,140,60,${pl})`; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(x, y, r * (1.15 + 0.08 * pl), 0, Math.PI * 2); ctx.stroke();   // кольцо опасности
    ctx.save(); ctx.translate(x, y); ctx.rotate(gr.t * 2.2 * gr.spin);
    ctx.beginPath();
    for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2, rr = r * (0.82 + 0.18 * Math.sin(gr.seed * 3 + i * 1.7)); ctx[i ? 'lineTo' : 'moveTo'](Math.cos(a) * rr, Math.sin(a) * rr); }
    ctx.closePath();
    ctx.shadowColor = '#ffffff'; ctx.shadowBlur = this.lite ? 0 : 20; ctx.fillStyle = '#4f5a6e'; ctx.fill(); ctx.shadowBlur = 0;
    ctx.lineWidth = 10; ctx.strokeStyle = '#fff'; ctx.stroke(); ctx.lineWidth = 4; ctx.strokeStyle = INK; ctx.stroke();
    ctx.fillStyle = '#eaf7ff'; ctx.beginPath(); ctx.ellipse(-r * 0.15, -r * 0.35, r * 0.55, r * 0.3, -0.3, 0, Math.PI * 2); ctx.fill();   // снежная шапка
    ctx.strokeStyle = 'rgba(30,60,90,.6)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(r * 0.1, -r * 0.05); ctx.lineTo(r * 0.35, r * 0.25); ctx.lineTo(r * 0.2, r * 0.5); ctx.stroke();   // трещина
    ctx.restore();
  }
  // паучок-дрон: тельце с зелёным огоньком, 6 лапок перебирают, смотрит по ходу
  drawDrone(ctx, gr, x, y, r) {
    const a = gr.hx !== undefined && Math.hypot(x - gr.hx, y - gr.hy) > 0.5 ? Math.atan2(y - gr.hy, x - gr.hx) : gr.ha ?? Math.PI / 2;
    gr.ha = a; gr.hx = x; gr.hy = y;
    const t = this.time * 18 + gr.ph * 3, k = r / 30;
    // заметность на тёмном фоне (пользователь): зелёный ореол, белая кайма у лапок и тела, тело светлее
    const halo = ctx.createRadialGradient(x, y, r * 0.3, x, y, r * 1.9), hp = 0.45 + 0.15 * Math.sin(this.time * 7 + gr.ph);
    halo.addColorStop(0, `rgba(93,255,158,${hp})`); halo.addColorStop(1, 'rgba(93,255,158,0)');
    ctx.fillStyle = halo; ctx.beginPath(); ctx.arc(x, y, r * 1.9, 0, Math.PI * 2); ctx.fill();
    ctx.save(); ctx.translate(x, y); ctx.rotate(a);
    ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.beginPath(); ctx.ellipse(4 * k, 6 * k, 26 * k, 18 * k, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = INK; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    for (const sd of [-1, 1]) for (let i = 0; i < 3; i++) {   // лапки: колено наружу, кончик бегает
      const st = Math.sin(t + i * 2.1 + (sd > 0 ? Math.PI : 0)) * 6 * k, bx = (i - 1) * 9 * k;
      ctx.beginPath(); ctx.moveTo(bx, sd * 8 * k); ctx.lineTo(bx + st * 0.5 + (i - 1) * 6 * k, sd * 22 * k); ctx.lineTo(bx + st + (i - 1) * 12 * k, sd * 32 * k);
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 9 * k; ctx.stroke();
      ctx.strokeStyle = INK; ctx.lineWidth = 5 * k; ctx.stroke();
      ctx.strokeStyle = '#b79cf0'; ctx.lineWidth = 2.5 * k; ctx.stroke(); ctx.strokeStyle = INK;
    }
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 8 * k;   // белая кайма под контуром
    ctx.beginPath(); ctx.ellipse(-6 * k, 0, 17 * k, 14 * k, 0, 0, Math.PI * 2); ctx.stroke(); ctx.beginPath(); ctx.arc(12 * k, 0, 10 * k, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = INK; ctx.lineWidth = 3.5 * k;
    ctx.fillStyle = '#9a7fd6'; ctx.beginPath(); ctx.ellipse(-6 * k, 0, 17 * k, 14 * k, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();   // брюшко
    ctx.fillStyle = '#7d63b8'; ctx.beginPath(); ctx.arc(12 * k, 0, 10 * k, 0, Math.PI * 2); ctx.fill(); ctx.stroke();   // голова
    const gl = 0.6 + 0.4 * Math.sin(this.time * 9 + gr.ph);
    ctx.fillStyle = `rgba(93,255,158,${gl})`; ctx.beginPath(); ctx.arc(-6 * k, 0, 6 * k, 0, Math.PI * 2); ctx.fill();   // огонёк-батарейка
    ctx.fillStyle = '#ff4b5c'; for (const sd of [-1, 1]) { ctx.beginPath(); ctx.arc(17 * k, sd * 4 * k, 2.6 * k, 0, Math.PI * 2); ctx.fill(); }
    ctx.restore();
  }
  drawGearShot(ctx, gr, x, y, r, ch) {
    if (gr.drone) return this.drawDrone(ctx, gr, x, y, r);
    if (gr.clock) return this.drawClockBomb(ctx, gr, x, y, r);
    if (gr.rock) return this.drawRock(ctx, gr, x, y, r);
    const fx = GEAR_FX[ch] || GEAR_FX[0], t = this.time, fl = 0.75 + 0.25 * Math.sin(t * 14 + gr.spin * 3);
    // хвост: несколько тающих отпечатков позади по скорости
    const sp = Math.hypot(gr.vx, gr.vy || 0) || 1, ux = gr.vx / sp, uy = (gr.vy || 0) / sp;
    for (let i = 3; i >= 1; i--) {
      ctx.fillStyle = hexA(fx.glow, 0.16 * (4 - i) / 3);
      ctx.beginPath(); ctx.arc(x - ux * r * 0.75 * i, y - uy * r * 0.75 * i, r * (1 - i * 0.14), 0, Math.PI * 2); ctx.fill();
    }
    const gl = ctx.createRadialGradient(x, y, r * 0.4, x, y, r * 2);
    gl.addColorStop(0, hexA(fx.glow, 0.6 * fl)); gl.addColorStop(1, hexA(fx.glow, 0));
    ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(x, y, r * 2, 0, Math.PI * 2); ctx.fill();
    ctx.save(); ctx.translate(x, y);
    if (ch === 3) {   // искры-разряды вокруг
      ctx.strokeStyle = hexA('#ffffff', 0.9); ctx.lineWidth = 2.5;
      for (let i = 0; i < 3; i++) { const a = t * 7 + i * 2.1 + Math.sin(t * 31 + i) * 0.6; zig(ctx, Math.cos(a) * r * 0.8, Math.sin(a) * r * 0.8, Math.cos(a) * r * 1.7, Math.sin(a) * r * 1.7, 4); }
    } else if (ch === 2) {   // снежинки кружат
      ctx.strokeStyle = 'rgba(235,250,255,.9)'; ctx.lineWidth = 2;
      for (let i = 0; i < 4; i++) { const a = -t * 2.5 + i * Math.PI / 2, d = r * 1.45; flake(ctx, Math.cos(a) * d, Math.sin(a) * d, 6); }
    } else if (ch === 1) {   // искры окалины
      for (let i = 0; i < 4; i++) { const k = (t * 1.6 + i / 4) % 1, a = i * 1.7 + gr.spin; ctx.fillStyle = hexA('#ffd36b', 1 - k); ctx.beginPath(); ctx.arc(Math.cos(a) * r * (1 + k), Math.sin(a) * r * (1 + k) - k * 10, 3.5 * (1 - k) + 1, 0, Math.PI * 2); ctx.fill(); }
    } else if (ch === 0) {   // капли слизи
      for (let i = 0; i < 3; i++) { const k = (t * 1.2 + i / 3) % 1, a = i * 2.1; ctx.fillStyle = hexA(fx.glow, 0.85 * (1 - k)); ctx.beginPath(); ctx.arc(Math.cos(a) * r * 0.9, Math.sin(a) * r * 0.9 + k * r * 0.9, 5 * (1 - k * 0.5), 0, Math.PI * 2); ctx.fill(); }
    } else if (ch === 4) {   // латунные искры по кругу — без циферблата, иначе обычный бросок путали с «Курантами»
      for (let i = 0; i < 4; i++) { const a = t * 5 + i * Math.PI / 2; ctx.fillStyle = hexA(fx.glow, 0.8); ctx.beginPath(); ctx.arc(Math.cos(a) * r * 1.25, Math.sin(a) * r * 1.25, 4, 0, Math.PI * 2); ctx.fill(); }
    }
    ctx.rotate(gr.t * 9 * gr.spin);
    ctx.shadowColor = fx.glow; ctx.shadowBlur = this.lite ? 0 : 18 * fl;
    ctx.fillStyle = fx.body; gear(ctx, 0, 0, r, 9, 0.35); ctx.fill('evenodd');
    ctx.shadowBlur = 0;
    ctx.strokeStyle = fx.rim; ctx.lineWidth = 4; ctx.stroke();
    ctx.fillStyle = fx.core; ctx.beginPath(); ctx.arc(0, 0, r * 0.25, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  // «Куранты»: латунные часы-бомба с колокольчиком; стрелка бежит к двенадцати, к подлёту часы мигают красным, трещины — от попаданий
  // часы-бомба «Курантов» — циферблат с груди Часовщика (img/rig/boss4/clock.webp), стрелки крутятся; опасность — красный пульс и дрожь
  drawClockBombArt(ctx, gr, x, y, r, face) {
    const u = Math.min(1, gr.t / gr.T), t = this.time, beat = 0.5 + 0.5 * Math.sin(t * (8 + u * 22));   // чем ближе к взрыву, тем чаще пульс
    const gl = ctx.createRadialGradient(x, y, r * 0.7, x, y, r * 2);
    gl.addColorStop(0, `rgba(255,40,50,${0.35 + 0.35 * u * beat})`); gl.addColorStop(1, 'rgba(255,40,50,0)');
    ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(x, y, r * 2, 0, Math.PI * 2); ctx.fill();
    const sh = (gr.crack > 0 ? 10 : 2 + 4 * u) * (Math.random() - 0.5);
    ctx.save(); ctx.translate(x + sh, y); ctx.rotate(Math.sin(t * 9) * 0.1);
    ctx.drawImage(face, -r, -r, r * 2, r * 2); this.cleanFace(ctx, r);
    ctx.strokeStyle = INK; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = `rgba(255,50,60,${0.4 + 0.6 * beat})`; ctx.lineWidth = 3 + 3 * u * beat;   // красная кайма угрозы
    ctx.beginPath(); ctx.arc(0, 0, r + 4, 0, Math.PI * 2); ctx.stroke();
    if (u > 0.5) { ctx.fillStyle = `rgba(255,60,60,${0.25 * beat * (u - 0.5) * 2})`; ctx.beginPath(); ctx.arc(0, 0, r * 0.76, 0, Math.PI * 2); ctx.fill(); }   // циферблат краснеет к взрыву
    const k = r / 79;   // клетка циферблата: обод 79, лицо 60
    ctx.fillStyle = '#3b2645';
    for (let i = 0; i < 12; i++) { ctx.save(); ctx.rotate(i * Math.PI / 6); const big = i % 3 === 0; ctx.fillRect(-(big ? 3.5 : 2) * k, -56 * k, (big ? 7 : 4) * k, (big ? 14 : 9) * k); ctx.restore(); }
    const hand = (a, len, w) => {   // золотая стрелка-ромб с тёмной обводкой, как на груди
      ctx.save(); ctx.rotate(a);
      ctx.beginPath(); ctx.moveTo(0, 4 * k); ctx.lineTo(-w * k, -len * 0.55 * k); ctx.lineTo(0, -len * k); ctx.lineTo(w * k, -len * 0.55 * k); ctx.closePath();
      ctx.fillStyle = '#f2c14a'; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 2.5; ctx.stroke(); ctx.restore();
    };
    hand(t * (1.2 + 3 * u), 34, 6); hand(t * (5 + 12 * u), 50, 5);   // крутятся всё быстрее к взрыву
    ctx.fillStyle = '#f2c14a'; ctx.strokeStyle = INK; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(0, 0, 9 * k, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    const cracks = (gr.maxHp || 2) - (gr.hp || 1);   // трещины от попаданий
    ctx.strokeStyle = '#3b2645'; ctx.lineWidth = 3;
    for (let c = 0; c < cracks; c++) { const b = c * 2.3 + 0.6; ctx.beginPath(); ctx.moveTo(Math.cos(b) * r, Math.sin(b) * r); ctx.lineTo(Math.cos(b + 0.25) * r * 0.6, Math.sin(b + 0.25) * r * 0.6); ctx.lineTo(Math.cos(b - 0.1) * r * 0.35, Math.sin(b - 0.1) * r * 0.35); ctx.stroke(); }
    ctx.restore();
  }
  drawClockBomb(ctx, gr, x, y, r) {
    const face = rigImage(4, 'clock');
    if (face) return this.drawClockBombArt(ctx, gr, x, y, r, face);
    const u = Math.min(1, gr.t / gr.T), t = this.time, beat = 0.5 + 0.5 * Math.sin(t * (8 + u * 22));
    const gl = ctx.createRadialGradient(x, y, r * 0.5, x, y, r * 2.2);
    gl.addColorStop(0, `rgba(255,${Math.round(200 - 150 * u * beat)},60,${0.55 + 0.3 * u})`); gl.addColorStop(1, 'rgba(255,80,40,0)');
    ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(x, y, r * 2.2, 0, Math.PI * 2); ctx.fill();
    ctx.save(); ctx.translate(x + (gr.crack > 0 ? (Math.random() - 0.5) * 10 : 0), y); ctx.rotate(Math.sin(t * 9) * 0.12);
    // колокольчики и ножки
    ctx.fillStyle = '#c9893f'; ctx.strokeStyle = INK; ctx.lineWidth = 3;
    for (const sx of [-1, 1]) { ctx.beginPath(); ctx.arc(sx * r * 0.55, -r * 0.95, r * 0.32, Math.PI, 0); ctx.closePath(); ctx.fill(); ctx.stroke(); }
    ctx.fillStyle = '#7a5530'; ctx.fillRect(-4, -r * 1.25, 8, r * 0.35);
    // корпус
    ctx.fillStyle = '#d4a94e'; ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = u > 0.6 && beat > 0.5 ? '#ffd0c8' : '#fff7e6'; ctx.beginPath(); ctx.arc(0, 0, r * 0.78, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#5a4430'; ctx.lineWidth = 3;
    for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6, l = i % 3 ? 0.66 : 0.58; ctx.beginPath(); ctx.moveTo(Math.cos(a) * r * l, Math.sin(a) * r * l); ctx.lineTo(Math.cos(a) * r * 0.74, Math.sin(a) * r * 0.74); ctx.stroke(); }
    // стрелка: от 9 часов к 12 — сколько осталось до взрыва
    const a = -Math.PI / 2 - (1 - u) * Math.PI / 2;
    ctx.strokeStyle = '#ff3a4a'; ctx.lineWidth = 5; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(a) * r * 0.62, Math.sin(a) * r * 0.62); ctx.stroke();
    ctx.strokeStyle = '#3b2645'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(t * 3) * r * 0.4, Math.sin(t * 3) * r * 0.4); ctx.stroke();
    ctx.fillStyle = '#3b2645'; ctx.beginPath(); ctx.arc(0, 0, 5, 0, Math.PI * 2); ctx.fill();
    // трещины от попаданий
    const cracks = (gr.maxHp || 2) - (gr.hp || 1);
    ctx.strokeStyle = '#3b2645'; ctx.lineWidth = 3;
    for (let k = 0; k < cracks; k++) { const b = k * 2.3 + 0.6; ctx.beginPath(); ctx.moveTo(Math.cos(b) * r, Math.sin(b) * r); ctx.lineTo(Math.cos(b + 0.25) * r * 0.6, Math.sin(b + 0.25) * r * 0.6); ctx.lineTo(Math.cos(b - 0.1) * r * 0.35, Math.sin(b - 0.1) * r * 0.35); ctx.stroke(); }
    ctx.restore();
    // сколько попаданий осталось — точки над часами
    const n = gr.hp || 1;
    for (let i = 0; i < n; i++) { ctx.fillStyle = '#ff3a4a'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(x + (i - (n - 1) / 2) * 22, y - r * 1.5, 8, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); }
  }

  // Мягкое свечение из центра портала на фоне (не от босса — он ходит, а свет стоит): тёмный ореол вокруг и два слоя света цветов главы, без лучей
  // то же свечение портала за боссом, но готовыми текстурами на WebGL-слое (три градиента на всю доску каждый кадр — главный тормоз боя
  // там, где 2D рисует процессор). Текстуры белые/цвета главы с яркостью 1 в центре — прозрачность и пульс задаёт вершина
  bossGlowGL(G, F) {
    const th = THEMES[F.ch], q = BOARD_W / 660, t = this.time, cx = BX + 330 * q, gy = BY + 320 * q, R = 380 * q;
    const key = F.ch;
    if (!this.glGlow || this.glGlow.key !== key) {
      const mk = (S, stops, color) => { const c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d'), h = S / 2;
        const rg = x.createRadialGradient(h, h, stops.r0 * h, h, h, h); for (const [o, a] of stops.s) rg.addColorStop(o, hexA(color, a)); x.fillStyle = rg; x.fillRect(0, 0, S, S); return c; };
      this.glGlow = { key,
        shade: mk(256, { r0: 0.3 * 1 / 1.25, s: [[0, 0], [0.6, 0.28], [1, 0]] }, '#0a0412'),   // как rgba(10,4,18,…)
        a: mk(256, { r0: 0, s: [[0, 1], [0.5, 0.4], [1, 0]] }, th.glow),
        b: mk(256, { r0: 0, s: [[0, 1], [1, 0]] }, th.glow2) };
    }
    const Gl = this.glGlow, p = 0.5 + 0.5 * Math.sin(t * 1.6);
    G.draw(Gl.shade, cx - R * 1.25, gy - R * 1.25, R * 2.5, R * 2.5);
    G.draw(Gl.a, cx - R, gy - R, R * 2, R * 2, 0.16 + 0.048 * p, null, 0, true);
    G.draw(Gl.b, cx - R * 0.55, gy - R * 0.55, R * 1.1, R * 1.1, 0.112 + 0.04 * (1 - p), null, 0, true);
    // ауры боссов (жар стража, холод голема, ток паука, ярость Крыса и Часовщика) — готовые текстуры:
    // радиальный градиент 680×680 каждый кадр в 2D считал процессор телефона (11-22). Было в bossAura
    const k = BOSS_KS[F.ch], ps = Math.sin(t * 9), A = F.ch === 0 ? (F.rage && ['#ff2828', 0.25, 330 * k * (0.92 + 0.1 * (0.5 + 0.5 * ps)), 0.32 + 0.25 * (0.5 + 0.5 * ps)])
      : F.ch === 1 ? ['#ff7828', 60 / (320 * k), 320 * k, 0.14 + 0.05 * Math.sin(t * 4)]
      : F.ch === 2 ? ['#aae6ff', 60 / (320 * k), 320 * k, 0.16 + 0.05 * Math.sin(t * 2)]
      : F.ch === 3 ? ['#5dff9e', 40 / (300 * k), 300 * k, 0.12 + 0.06 * ps]
      : F.rage && ['#ff283c', 60 / (340 * k), 340 * k, 0.25 + 0.12 * Math.sin(t * 7)];
    if (A) {
      const [col, r0, Rr, a] = A, id = col + r0.toFixed(3);
      if (!Gl.aura || Gl.aura.id !== id) { const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d'), rg = x.createRadialGradient(128, 128, 128 * r0, 128, 128, 128);
        rg.addColorStop(0, hexA(col, 1)); rg.addColorStop(1, hexA(col, 0)); x.fillStyle = rg; x.fillRect(0, 0, 256, 256); if (Gl.aura) G.free(Gl.aura.c); Gl.aura = { id, c }; }
      const bx = BX + BOSS_CX + F.ox, by = BY + BOSS_CY + (F.oy || 0);
      G.draw(Gl.aura.c, bx - Rr, by - Rr, 2 * Rr, 2 * Rr, a);
    }
  }
  bossGlow(ctx, F) {
    if (this.glOn) return;   // рисует WebGL-слой (bossGlowGL)
    const th = THEMES[F.ch], q = BOARD_W / 660, t = this.time, cx = BX + 330 * q, gy = BY + 320 * q, R = 380 * q;   // центр портала — как в portalFx
    let rg = ctx.createRadialGradient(cx, gy, R * 0.3, cx, gy, R * 1.25);   // тень вокруг света — фон отходит назад
    rg.addColorStop(0, 'rgba(10,4,18,0)'); rg.addColorStop(0.6, 'rgba(10,4,18,.28)'); rg.addColorStop(1, 'rgba(10,4,18,0)');
    ctx.fillStyle = rg; ctx.fillRect(cx - R * 1.3, gy - R * 1.3, R * 2.6, R * 2.6);
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    const p = 0.5 + 0.5 * Math.sin(t * 1.6);
    rg = ctx.createRadialGradient(cx, gy, 0, cx, gy, R);
    rg.addColorStop(0, hexA(th.glow, 0.16 + 0.048 * p)); rg.addColorStop(0.5, hexA(th.glow, 0.064)); rg.addColorStop(1, hexA(th.glow, 0));
    ctx.fillStyle = rg; ctx.fillRect(cx - R, gy - R, R * 2, R * 2);
    rg = ctx.createRadialGradient(cx, gy, 0, cx, gy, R * 0.55);
    rg.addColorStop(0, hexA(th.glow2, 0.112 + 0.04 * (1 - p))); rg.addColorStop(1, hexA(th.glow2, 0));
    ctx.fillStyle = rg; ctx.fillRect(cx - R, gy - R, R * 2, R * 2);
    ctx.restore();
  }
  // Аура за спиной босса — у каждого своя, по образцу шестерёнок Часовщика (пользователь): по эллипсу вокруг
  // медленно кружат предметы стихии, ближние к зрителю (низ эллипса) крупнее и ярче. Крыс — гайки и ядовитые
  // пузыри, страж — раскалённые заклёпки и угли, голем — ледяные осколки и снежинки, паук — шарики тока
  orbit(ctx, F, cx, cy, n, sp, R, draw) {
    const k = BOSS_KS[F.ch];
    for (let i = 0; i < n; i++) {
      const a = this.time * sp + i * Math.PI * 2 / n, r = R * k + Math.sin(this.time * 2 + i) * 14, d = 0.75 + 0.25 * Math.sin(a);
      draw(cx + Math.cos(a) * r, cy - 40 + Math.sin(a) * r * 0.75, d, i);
    }
  }
  bossAura(ctx, F, cx, cy) {
    const k = BOSS_KS[F.ch], t = this.time;
    if (F.ch === 0 && F.rage && !this.glOn) {   // ярость Крыса: пульсирующее красное зарево за ним (пользователь 11-17 — «ярость не видна»); с WebGL — в bossGlowGL
      const p = 0.5 + 0.5 * Math.sin(t * 9), R = 330 * k * (0.92 + 0.1 * p);
      const gr = ctx.createRadialGradient(cx, cy, R * 0.25, cx, cy, R);
      gr.addColorStop(0, `rgba(255,40,40,${0.32 + 0.25 * p})`); gr.addColorStop(1, 'rgba(255,40,40,0)');
      ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.fill();
    }
    if (F.ch === 0) {   // крыс: гайки и болты крутятся, снизу поднимаются ядовитые пузыри
      this.orbit(ctx, F, cx, cy, 7, 0.5, 290, (x, y, d, i) => {
        ctx.save(); ctx.translate(x, y); ctx.rotate(t * (i % 2 ? 2 : -2)); ctx.globalAlpha = 0.75 * d;
        const r = (20 + (i % 3) * 6) * d;
        ctx.fillStyle = '#cfe06e'; ctx.beginPath(); for (let j = 0; j < 6; j++) ctx.lineTo(Math.cos(j * Math.PI / 3) * r, Math.sin(j * Math.PI / 3) * r); ctx.closePath();
        ctx.moveTo(r * 0.45, 0); ctx.arc(0, 0, r * 0.45, 0, Math.PI * 2, true); ctx.fill('evenodd'); ctx.restore();
      });
      for (let i = 0; i < 7; i++) {
        const u = (t * 0.25 + i / 7) % 1, x = cx + Math.sin(i * 2.7 + t * 1.3) * 200 * k, y = cy + 160 * k - u * 380 * k;
        ctx.strokeStyle = `rgba(150,230,80,${0.75 * Math.sin(u * Math.PI)})`; ctx.lineWidth = 4;
        ctx.beginPath(); ctx.arc(x, y, 8 + (i % 3) * 5, 0, Math.PI * 2); ctx.stroke();
      }
    } else if (F.ch === 1) {   // страж: жар от корпуса, раскалённые заклёпки по кругу, искры-угли вверх
      const rg = ctx.createRadialGradient(cx, cy, 60, cx, cy, 320 * k);
      rg.addColorStop(0, `rgba(255,120,40,${0.14 + 0.05 * Math.sin(t * 4)})`); rg.addColorStop(1, 'rgba(255,120,40,0)');
      if (!this.glOn) { ctx.fillStyle = rg; ctx.fillRect(cx - 340, cy - 340, 680, 680); }   // с WebGL — bossGlowGL
      this.orbit(ctx, F, cx, cy, 7, -0.45, 290, (x, y, d, i) => {
        const r = (14 + (i % 3) * 5) * d;
        ctx.fillStyle = `rgba(255,140,50,${0.7 * d})`; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = `rgba(255,230,150,${0.7 * d})`; ctx.beginPath(); ctx.arc(x - r * 0.25, y - r * 0.25, r * 0.4, 0, Math.PI * 2); ctx.fill();
      });
      for (let i = 0; i < 10; i++) {
        const u = (t * 0.4 + i / 10) % 1, x = cx + Math.sin(i * 1.9) * 230 * k + Math.sin(t * 3 + i) * 10, y = cy + 120 * k - u * 360 * k;
        ctx.fillStyle = `rgba(255,${150 + (i % 3) * 30},60,${0.8 * (1 - u)})`; ctx.beginPath(); ctx.arc(x, y, 2.5 + (i % 2), 0, Math.PI * 2); ctx.fill();
      }
    } else if (F.ch === 2) {   // голем: холодный ореол, кружат ледяные осколки и снежинки
      const rg = ctx.createRadialGradient(cx, cy, 60, cx, cy, 320 * k);
      rg.addColorStop(0, `rgba(170,230,255,${0.16 + 0.05 * Math.sin(t * 2)})`); rg.addColorStop(1, 'rgba(170,230,255,0)');
      if (!this.glOn) { ctx.fillStyle = rg; ctx.fillRect(cx - 340, cy - 340, 680, 680); }   // с WebGL — bossGlowGL
      this.orbit(ctx, F, cx, cy, 7, 0.4, 300, (x, y, d, i) => {
        ctx.save(); ctx.translate(x, y); ctx.globalAlpha = 0.8 * d;
        if (i % 2) { ctx.rotate(t * 1.5 + i); const r = 17 * d; ctx.strokeStyle = '#eaf8ff'; ctx.lineWidth = 4; ctx.beginPath(); for (let j = 0; j < 3; j++) { ctx.rotate(Math.PI / 3); ctx.moveTo(-r, 0); ctx.lineTo(r, 0); } ctx.stroke(); }
        else { ctx.rotate(Math.sin(t + i) * 0.4); const h = (30 + (i % 3) * 8) * d; ctx.fillStyle = '#bfeaff'; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.moveTo(0, -h); ctx.lineTo(h * 0.35, 0); ctx.lineTo(0, h * 0.6); ctx.lineTo(-h * 0.35, 0); ctx.closePath(); ctx.fill(); ctx.stroke(); }
        ctx.restore();
      });
    } else if (F.ch === 3) {
      this.orbit(ctx, F, cx, cy, 6, 0.9, 290, (x, y, d, i) => {   // шарики тока кружат, между соседними иногда проскакивает дуга
        const r = (12 + (i % 2) * 4) * d, gl = ctx.createRadialGradient(x, y, 0, x, y, r * 3);
        gl.addColorStop(0, `rgba(220,255,230,${0.8 * d})`); gl.addColorStop(0.35, `rgba(93,255,158,${0.5 * d})`); gl.addColorStop(1, 'rgba(93,255,158,0)');
        ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(x, y, r * 3, 0, Math.PI * 2); ctx.fill();
      });
      if (Math.random() < 0.08) {   // короткая искра между лапами
        const s = Math.random() < 0.5 ? -1 : 1, a = (Math.random() * 3) | 0;
        this.bolts.push({ pts: [[cx + s * (170 + a * 12) * k, cy + (-60 + a * 70) * k], [cx + s * (240 + a * 6) * k, cy + (40 + a * 70) * k]], t: 0.18, max: 0.18, color: '#5dff9e' });
      }
      const rg = ctx.createRadialGradient(cx, cy, 40, cx, cy, 300 * k);
      rg.addColorStop(0, `rgba(93,255,158,${0.12 + 0.06 * Math.sin(this.time * 9)})`); rg.addColorStop(1, 'rgba(93,255,158,0)');
      if (!this.glOn) { ctx.fillStyle = rg; ctx.fillRect(cx - 320, cy - 320, 640, 640); }   // с WebGL — bossGlowGL
    } else if (F.ch === 4) {
      const n = F.rage ? 7 : 5, sp = F.rage ? 1.6 : 0.6;
      if (F.rage) {
        const rg = ctx.createRadialGradient(cx, cy, 60, cx, cy, 340 * k);
        rg.addColorStop(0, `rgba(255,40,60,${0.25 + 0.12 * Math.sin(this.time * 7)})`); rg.addColorStop(1, 'rgba(255,40,60,0)');
        if (!this.glOn) { ctx.fillStyle = rg; ctx.fillRect(cx - 360, cy - 360, 720, 720); }   // с WebGL — bossGlowGL
      }
      for (let i = 0; i < n; i++) {
        const a = this.time * sp + i * Math.PI * 2 / n, r = 250 * k + Math.sin(this.time * 2 + i) * 14;
        ctx.fillStyle = F.rage ? 'rgba(255,120,90,.55)' : 'rgba(255,216,77,.35)';
        gear(ctx, cx + Math.cos(a) * r, cy - 40 + Math.sin(a) * r * 0.75, 16 + (i % 3) * 5, 8, this.time * (i % 2 ? 3 : -3)); ctx.fill('evenodd');
      }
    }
  }
  // Тесла-дуга паука: две катушки по краям; перед разрядом трещат и мигают, под током — толстая молния
  drawArc(ctx, g) {
    const y = BY + ARC_Y, on = g.arcOn(), warn = g.arcWarn();
    for (const x of [BX + 26, BX + BOARD_W - 26]) {
      ctx.fillStyle = '#2a2436'; ctx.strokeStyle = '#1a1020'; ctx.lineWidth = 4;
      rr(ctx, x - 16, y - 10, 32, 92, 8); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = '#c88a3a'; ctx.lineWidth = 5;   // медная обмотка
      for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.moveTo(x - 16, y + 6 + i * 15); ctx.lineTo(x + 16, y + 12 + i * 15); ctx.stroke(); }
      const glow = on ? 1 : warn;
      ctx.fillStyle = glow > 0 ? `rgba(93,255,158,${0.5 + 0.5 * glow})` : '#3a5a48';
      ctx.beginPath(); ctx.arc(x, y - 12, 18, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = '#1a1020'; ctx.lineWidth = 4; ctx.stroke();
      if (glow > 0) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = `rgba(93,255,158,${0.3 * glow})`; ctx.beginPath(); ctx.arc(x, y - 12, 34 + 8 * Math.sin(this.time * 30), 0, Math.PI * 2); ctx.fill(); ctx.restore(); }
    }
    if (warn > 0 && Math.random() < 0.5) {   // треск перед разрядом: короткие искры от катушек
      for (const [x, d] of [[BX + 26, 1], [BX + BOARD_W - 26, -1]]) { ctx.strokeStyle = 'rgba(200,255,220,.8)'; ctx.lineWidth = 2; zig(ctx, x, y - 12, x + d * (40 + warn * 90), y - 12 + (Math.random() - 0.5) * 30, 4); }
    }
    if (on) {
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.lineJoin = 'round';
      ctx.strokeStyle = 'rgba(93,255,158,.55)'; ctx.lineWidth = 22; zig(ctx, BX + 26, y - 12, BX + BOARD_W - 26, y - 12, 14);
      ctx.strokeStyle = '#fff35a'; ctx.lineWidth = 7; zig(ctx, BX + 26, y - 12, BX + BOARD_W - 26, y - 12, 14);
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3; zig(ctx, BX + 26, y - 12, BX + BOARD_W - 26, y - 12, 10);
      ctx.restore();
      if (Math.random() < 0.3) this.burst(BX + 40 + Math.random() * (BOARD_W - 80), y - 12, '#fff35a', 2, 200, 'spark');
    } else {   // пунктир — где ударит дуга
      ctx.strokeStyle = `rgba(93,255,158,${0.25 + 0.5 * warn})`; ctx.lineWidth = 3; ctx.setLineDash([12, 12]); ctx.lineDashOffset = -this.time * 60;
      ctx.beginPath(); ctx.moveTo(BX + 44, y - 12); ctx.lineTo(BX + BOARD_W - 44, y - 12); ctx.stroke(); ctx.setLineDash([]);
    }
  }
  // липкая паутина: радиальные нити и спираль, вздрагивает, когда ловит снаряд; к концу тает
  drawWebs(ctx, F) {
    for (const w of F.webs) {
      const a = Math.max(0, Math.min(1, w.t / 0.8, (WEB_T - w.t) * 5)), x = BX + w.x + (w.hit > 0 ? Math.sin(this.time * 70) * w.hit * 14 : 0), y = BY + w.y;
      ctx.save(); ctx.globalAlpha = a; ctx.translate(x, y); ctx.rotate(w.seed);
      ctx.fillStyle = 'rgba(230,240,255,.14)'; ctx.beginPath(); ctx.arc(0, 0, w.r, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(240,248,255,.9)'; ctx.lineWidth = 3;
      for (let i = 0; i < 8; i++) { const an = i * Math.PI / 4; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(an) * w.r, Math.sin(an) * w.r); ctx.stroke(); }
      ctx.lineWidth = 2;
      for (let r = 20; r < w.r; r += 18) { ctx.beginPath(); for (let i = 0; i <= 8; i++) { const an = i * Math.PI / 4, q = r * (0.92 + 0.08 * Math.sin(i * 3 + w.seed)); ctx.lineTo(Math.cos(an) * q, Math.sin(an) * q); } ctx.stroke(); }
      ctx.restore();
    }
  }
  // маятник Часовщика: латунный стержень от подвеса и тяжёлый груз-шестерня; вспыхивает, когда отбивает снаряд
  drawPend(ctx, g) {
    const F = g.fight, b = g.pendPos(), px = BX + PEND.x, py = BY + PEND.y, x = BX + b.x, y = BY + b.y;
    const hit = F.pend.hitT > 0 ? F.pend.hitT / 0.3 : 0;
    ctx.save();
    ctx.strokeStyle = '#1a1020'; ctx.lineWidth = 16; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(x, y); ctx.stroke();
    ctx.strokeStyle = '#d4a94e'; ctx.lineWidth = 9; ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(x, y); ctx.stroke();
    ctx.fillStyle = '#2b1e2e'; ctx.beginPath(); ctx.arc(px, py, 18, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#d4a94e'; ctx.beginPath(); ctx.arc(px, py, 9, 0, Math.PI * 2); ctx.fill();
    ctx.translate(x, y); ctx.rotate(-b.a * 2);
    const gr = ctx.createRadialGradient(-18, -18, 6, 0, 0, PEND.R);
    gr.addColorStop(0, hit > 0 ? '#ffffff' : '#ffe9a0'); gr.addColorStop(0.5, F.rage ? '#e0603a' : '#d4a94e'); gr.addColorStop(1, '#7a5420');
    ctx.fillStyle = gr; gear(ctx, 0, 0, PEND.R, 12, 0); ctx.fill('evenodd');
    ctx.strokeStyle = '#1a1020'; ctx.lineWidth = 5; ctx.stroke();
    ctx.fillStyle = F.rage ? '#ff3a4a' : '#ff7ad9'; ctx.beginPath(); ctx.arc(0, 0, 14, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
  // ржавая заслонка стража на рельсе; трещины по числу попаданий
  drawWall(ctx, W) {
    const y = BY + WALL_Y;
    ctx.fillStyle = '#2a2430'; ctx.fillRect(BX, y - 6, BOARD_W, 12);
    ctx.fillStyle = '#6d6a78'; for (let x = 20; x < BOARD_W; x += 60) { ctx.beginPath(); ctx.arc(BX + x, y, 4, 0, Math.PI * 2); ctx.fill(); }
    if (W.broken > 0) {   // обломки на концах рельса и мигающий отсчёт до возврата
      ctx.fillStyle = 'rgba(255,190,90,' + (0.4 + 0.3 * Math.sin(this.time * 8)) + ')';
      ctx.font = '900 26px "Segoe UI", sans-serif'; ctx.textAlign = 'center'; ctx.fillText(Math.ceil(W.broken), BX + W.x, y + 8);
      return;
    }
    const sh = W.hitT > 0 ? Math.sin(this.time * 80) * W.hitT * 14 : 0;
    ctx.save(); ctx.translate(BX + W.x + sh, y);
    ctx.fillStyle = 'rgba(0,0,0,.35)'; rr(ctx, -WALL_W / 2 + 6, -WALL_H / 2 + 8, WALL_W, WALL_H - 2, 10); ctx.fill();
    // 11-27: была коричневой и терялась на ржавом фоне главы 2 (пользователь) — жёлто-чёрные полосы и светлый ореол
    ctx.strokeStyle = 'rgba(255,236,150,.55)'; ctx.lineWidth = 12;
    rr(ctx, -WALL_W / 2, -WALL_H / 2, WALL_W, WALL_H, 10); ctx.stroke();
    ctx.fillStyle = '#f2b51e'; rr(ctx, -WALL_W / 2, -WALL_H / 2, WALL_W, WALL_H, 10); ctx.fill();
    ctx.save(); rr(ctx, -WALL_W / 2, -WALL_H / 2, WALL_W, WALL_H, 10); ctx.clip();
    ctx.fillStyle = '#1e1410';
    for (let x = -WALL_W / 2 - WALL_H; x < WALL_W / 2 + WALL_H; x += 28) { ctx.beginPath(); ctx.moveTo(x, WALL_H / 2); ctx.lineTo(x + 14, WALL_H / 2); ctx.lineTo(x + 14 + WALL_H, -WALL_H / 2); ctx.lineTo(x + WALL_H, -WALL_H / 2); ctx.closePath(); ctx.fill(); }
    ctx.fillStyle = 'rgba(255,255,255,.28)'; ctx.fillRect(-WALL_W / 2, -WALL_H / 2, WALL_W, 7);   // блик сверху
    ctx.restore();
    ctx.strokeStyle = '#1a0c06'; ctx.lineWidth = 5; rr(ctx, -WALL_W / 2, -WALL_H / 2, WALL_W, WALL_H, 10); ctx.stroke();
    ctx.fillStyle = '#d8c0a0'; for (const x of [-WALL_W / 2 + 14, WALL_W / 2 - 14]) for (const yy of [-WALL_H / 2 + 8, WALL_H / 2 - 8]) { ctx.beginPath(); ctx.arc(x, yy, 3.5, 0, Math.PI * 2); ctx.fill(); }
    ctx.strokeStyle = '#1a0c06'; ctx.lineWidth = 3;   // трещины
    const cr = WALL_HP - W.hp;
    for (let i = 0; i < cr; i++) { const x0 = -28 + i * 28, h = WALL_H / 2; ctx.beginPath(); ctx.moveTo(x0, -h); ctx.lineTo(x0 + 8, -h * 0.25); ctx.lineTo(x0 - 5, h * 0.3); ctx.lineTo(x0 + 5, h); ctx.stroke(); }
    ctx.restore();
  }

  // реплика-облачко на холсте (рык босса)
  bubble(ctx, x, y, text, a) {
    ctx.save(); ctx.globalAlpha = a; ctx.translate(x, y); ctx.scale(0.7 + 0.3 * a, 0.7 + 0.3 * a);
    // длинная фраза (переводы) — шрифт мельче, чтобы облачко не вылезало за край кадра
    const avail = 2 * Math.min(x, FW - x) - 40;
    ctx.font = '900 34px "Segoe UI", sans-serif';
    const tw = ctx.measureText(text).width, fs = tw + 50 > avail ? Math.max(20, Math.floor(34 * (avail - 50) / tw)) : 34;
    ctx.font = `900 ${fs}px "Segoe UI", sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const w = ctx.measureText(text).width + 50;
    ctx.fillStyle = '#fff'; ctx.strokeStyle = '#1a1020'; ctx.lineWidth = 5;
    // одно облачко: сперва обводка обеих частей, потом заливка поверх — шов между хвостиком и рамкой закрашен
    const tail = () => { ctx.beginPath(); ctx.moveTo(-60, 30); ctx.lineTo(-100, 70); ctx.lineTo(-25, 34); ctx.closePath(); };
    rr(ctx, -w / 2, -36, w, 72, 30); ctx.stroke(); tail(); ctx.stroke();
    rr(ctx, -w / 2, -36, w, 72, 30); ctx.fill(); tail(); ctx.fill();
    ctx.fillStyle = '#ff2a3a'; ctx.fillText(text, 0, 2);
    ctx.restore();
  }

  // взрыв в точке попадания или отскок при промахе цветом
  boom(x, y, color, hit, dmg = 1) {
    if (hit) {   // всё на 20% скромнее (пользователь: слишком много всего): искр, конфетти, колец, тряски, вспышки
      this.burst(x, y, SCREW_COLORS[color], 24, 450, 'spark');
      this.burst(x, y, '#ffffff', 11, 240, 'spark');
      this.parts.push({ type: 'ring', x, y, vx: 0, vy: 0, life: 0, max: 0.36, size: 16, color: SCREW_COLORS[color] });
      this.parts.push({ type: 'ring', x, y, vx: 0, vy: 0, life: 0, max: 0.24, size: 8, color: '#ffffff' });
      for (let i = 0; i < 6; i++) this.confetti(x, y, 420, ['#c9c3d6', '#8d8799', SCREW_COLORS[color]]);
      this.text(dmg > 1 ? '-' + dmg + '!' : '-1', x, y - 50, dmg > 1 ? '#ffd23a' : '#ff4b5c', dmg > 1 ? 1.1 : 0.9, dmg > 1 ? 84 : 64); this.shake = Math.max(this.shake, dmg > 1 ? 18 : 11);
      this.flash = 0.1; this.flashColor = '#ffffff';
    } else {
      this.burst(x, y, '#888', 10, 200, 'spark');
      this.parts.push({ type: 'confetti', x, y, vx: (Math.random() - 0.5) * 300, vy: -350, life: 0, max: 1, size: 14, color: SCREW_COLORS[color], rot: 0, vr: 12 });
      this.text('✕', x, y - 30, '#ff4b5c', 0.7, 50);
    }
  }

  // винтик не донесли до рогатки — пшик и обратно в пул
  dropCarry() {
    if (this.carry) this.burst(this.carry.x, this.carry.y, SCREW_COLORS[this.carry.color], 8, 200, 'spark');
    this.carry = null;
  }

  // Подача снарядов — магнитный захват на рогатке: латунная штанга от стойки вправо, на конце — стеклянная капсула
  // с тремя когтями-магнитами. В капсуле висит ОДИН следующий снаряд (остальные не видны — меньше шума).
  // После выстрела когти раскрываются, снаряд прыгает в карман рогатки, в капсуле с искрой проявляется новый.
  // Под капсулой — маленький счётчик запаса «+N».
  // screen — где капсула на экране (рогатка нарисована крупнее, SLING_S); без него — в масштабе рисунка рогатки
  beltPos(screen = false) { const s = screen ? SLING_S : 1; return { x: BX + SLING.x + 112 * s, y: BY + SLING.y + 38 * s }; }   // чуть ниже кармана рогатки
  drawBelt(ctx, g) {
    const F = g.fight, B = F.belt, sx = BX + SLING.x, sy = BY + SLING.y, p = this.beltPos();
    const a = this.beltAnim;
    const open = a > 0 ? Math.sin(a * Math.PI) : 0;   // когти раскрываются на выстреле
    // шея-кронштейн (по рисунку пользователя, без петель): от хомута на стойке вправо и ступенькой вниз,
    // по низу вправо и плавно вверх в дно капсулы. На выстреле чуть пружинит. Латунь с бликом, бандажи по ходу
    const sag = 5 * open, cy = p.y + 34;
    const S = [   // кубические кривые: [p0, c1, c2, p1]
      [[sx + 14, sy + 46], [sx + 44, sy + 40], [sx + 40, sy + 100 + sag], [sx + 66, sy + 100 + sag]],
      [[sx + 66, sy + 100 + sag], [sx + 92, sy + 100 + sag], [p.x, sy + 102 + sag], [p.x, cy]],
    ];
    const at = (t) => {   // t ∈ [0, 1] по всей шее
      const k = Math.min(S.length - 1, Math.floor(t * S.length)), s = t * S.length - k, u = 1 - s, [A, B1, C, D] = S[k];
      return [0, 1].map(j => u * u * u * A[j] + 3 * u * u * s * B1[j] + 3 * u * s * s * C[j] + s * s * s * D[j]);
    };
    const neck = () => { ctx.beginPath(); ctx.moveTo(S[0][0][0], S[0][0][1]); for (const [, b, c, d] of S) ctx.bezierCurveTo(b[0], b[1], c[0], c[1], d[0], d[1]); };
    ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    neck(); ctx.strokeStyle = '#1a1020'; ctx.lineWidth = 14; ctx.stroke();
    ctx.strokeStyle = '#a8702c'; ctx.lineWidth = 8; ctx.stroke();
    ctx.translate(-1.5, -2); neck(); ctx.strokeStyle = 'rgba(255,226,150,.65)'; ctx.lineWidth = 2.5; ctx.stroke(); ctx.translate(1.5, 2);
    for (const t of [0.3, 0.55, 0.8]) {   // бандажи поперёк шеи
      const q = at(t), q2 = at(t + 0.01), an = Math.atan2(q2[1] - q[1], q2[0] - q[0]);
      ctx.save(); ctx.translate(q[0], q[1]); ctx.rotate(an);
      ctx.fillStyle = '#d8a440'; ctx.strokeStyle = '#1a1020'; ctx.lineWidth = 2.5; rr(ctx, -4, -9, 8, 18, 3); ctx.fill(); ctx.stroke();
      ctx.restore();
    }
    ctx.fillStyle = '#d8a440'; ctx.strokeStyle = '#1a1020'; ctx.lineWidth = 3; rr(ctx, sx + 6, sy + 36, 16, 18, 4); ctx.fill(); ctx.stroke();   // хомут
    ctx.fillStyle = '#e1e5ec'; ctx.beginPath(); ctx.arc(sx + 14, sy + 45, 3, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    // капсула: тёмное гнездо, стеклянный ободок, свечение цвета снаряда
    const col = B.length > 1 ? SCREW_COLORS[B[1]] : '#5a4a66';
    const gl = ctx.createRadialGradient(p.x, p.y, 10, p.x, p.y, 52);
    gl.addColorStop(0, hexA(col, 0.45 + 0.15 * Math.sin(this.time * 4))); gl.addColorStop(1, hexA(col, 0));
    ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(p.x, p.y, 52, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(20,12,30,.85)'; ctx.strokeStyle = '#1a1020'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.arc(p.x, p.y, 33, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = 'rgba(200,240,255,.55)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(p.x, p.y, 30, Math.PI * 1.05, Math.PI * 1.6); ctx.stroke();
    // следующий снаряд: после выстрела проявляется с искрой (масштаб 0 → 1)
    if (B.length > 1) {
      const k = a > 0.55 ? 0 : 1 - (a / 0.55) ** 2;
      if (k > 0 && F.sup && F.sup.left > 1) this.drawSuperScrew(ctx, p.x, p.y + Math.sin(this.time * 3) * 2, this.time * 0.6, 0.9 * k, 0, 2);
      else if (k > 0) this.drawScrew(ctx, B[1], p.x, p.y + Math.sin(this.time * 3) * 2, this.time * 0.6, 0.9 * k, 0, 1);
      if (a > 0 && a < 0.55) { ctx.strokeStyle = `rgba(255,240,180,${a / 0.55})`; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(p.x, p.y, 20 + 30 * (1 - a / 0.55), 0, Math.PI * 2); ctx.stroke(); }
    }
    // три когтя-магнита по ободу (латунь, красные кончики); на выстреле раздвигаются
    for (let j = 0; j < 3; j++) {
      const an = -Math.PI / 2 + j * Math.PI * 2 / 3, r0 = 34 + open * 10;
      ctx.save(); ctx.translate(p.x + Math.cos(an) * r0, p.y + Math.sin(an) * r0); ctx.rotate(an + Math.PI / 2);
      ctx.fillStyle = '#d8a440'; ctx.strokeStyle = '#1a1020'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(-9, -6); ctx.lineTo(9, -6); ctx.lineTo(4, 10); ctx.lineTo(-4, 10); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#ff5a5a'; ctx.fillRect(-4, 4, 8, 5);
      ctx.restore();
    }
    // счётчик снарядов убран: снаряды бесконечные (BUGS #22)
  }

  // Искра в миниатюре: розовая рукоять, жёлтое кольцо, стальное жало, глазки (как на кадре вступления)
  drawIskra(ctx, x, y, ang, s) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(ang); ctx.scale(s, s);
    ctx.lineJoin = 'round'; ctx.strokeStyle = '#1a0f14'; ctx.lineWidth = 8;
    const hg = ctx.createLinearGradient(0, -34, 0, 34); hg.addColorStop(0, '#ff9ad0'); hg.addColorStop(1, '#c43c80');
    ctx.fillStyle = hg; rr(ctx, -190, -36, 170, 72, 30); ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,.35)'; rr(ctx, -176, -26, 140, 14, 7); ctx.fill();
    ctx.fillStyle = '#ffd36b'; rr(ctx, -30, -28, 30, 56, 8); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#d8dce6'; rr(ctx, -2, -12, 130, 24, 6); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(126, -12); ctx.lineTo(160, -4); ctx.lineTo(160, 4); ctx.lineTo(126, 12); ctx.closePath(); ctx.fill(); ctx.stroke();
    const blink = (this.time % 3.2) < 0.12 ? 0.15 : 1;
    ctx.fillStyle = '#1a0f14'; ctx.beginPath(); ctx.ellipse(-120, -4, 8, 12 * blink, 0, 0, Math.PI * 2); ctx.ellipse(-84, -4, 8, 12 * blink, 0, 0, Math.PI * 2); ctx.fill();
    ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(-102, 12, 11, 0.2, Math.PI - 0.2); ctx.stroke();
    ctx.restore();
  }

  // Рогатка в техно-панк духе: стальная рогулька на заклёпках, латунные бандажи, медные катушки с лампами
  // на концах рогов, резинка — светящийся жгут энергии. К стойке прищёлкнута Искра: жалом подзаряжает снаряд.
  drawSling(ctx, g) {
    const F = g.fight;
    const sx = BX + SLING.x, sy = BY + SLING.y;
    let px = 0, py = 0;
    if (this.aim) {
      const L = Math.hypot(this.aim.px, this.aim.py), k = L > PULL_MAX ? PULL_MAX / L : 1;
      px = this.aim.px * k; py = this.aim.py * k;
    }
    const pull = Math.hypot(px, py) / PULL_MAX;
    const kick = this.slingKick > 0 ? Math.sin(this.slingKick * Math.PI * 3) * this.slingKick * 14 : 0;
    const pocket = { x: sx - px * 0.9, y: sy - py * 0.9 - kick };   // карман при полной оттяжке — ниже, до шестерни под рогаткой (пользователь 11-07; было 0,6)
    if (F.belt && this.beltAnim > 0) {   // новый снаряд перескакивает с ленты в карман
      const p = this.beltPos(true), u = this.beltAnim;
      pocket.x += (p.x - pocket.x) * u; pocket.y += (p.y - pocket.y) * u - Math.sin(u * Math.PI) * 40;
    }
    if (this.touch) {   // оттяжка пальцем где угодно: кольцо на месте касания и пунктир от пальца к карману — видно, что палец тянет рогатку (фидбек v16)
      const t = this.touch, a = Math.min(1, (this.time - t.t0) * 6);
      ctx.save(); ctx.globalAlpha = a;
      ctx.strokeStyle = 'rgba(255,255,255,.75)'; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(t.x0, t.y0, 42, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,211,107,.85)'; ctx.lineWidth = 4; ctx.setLineDash([12, 10]); ctx.lineDashOffset = -this.time * 60;
      ctx.beginPath(); ctx.moveTo(t.x, t.y); ctx.lineTo(pocket.x, pocket.y); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = '#ffd36b'; ctx.strokeStyle = '#3b2645'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(t.x, t.y, 16, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.restore();
    }
    if (this.carry) {   // несём винтик: рогатка зовёт — пульсирующее кольцо и пунктир от пальца
      const k = (this.time * 2) % 1;
      ctx.strokeStyle = hexA(SCREW_COLORS[this.carry.color], 1 - k); ctx.lineWidth = 6;
      ctx.beginPath(); ctx.arc(sx, sy, 34 + k * 40, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,.6)'; ctx.lineWidth = 4; ctx.setLineDash([10, 10]); ctx.lineDashOffset = this.time * 40;
      ctx.beginPath(); ctx.moveTo(this.carry.x, this.carry.y); ctx.lineTo(sx, sy); ctx.stroke(); ctx.setLineDash([]);
    }
    if (this.aim && Math.hypot(px, py) >= 25) {   // траектория — цветом заряженного снаряда, с тёмной обводкой для контраста
      let x = SLING.x, y = SLING.y, vx = px * SLING_K, vy = py * SLING_K;
      const n = this.aimLong ? 30 : 16;   // улучшение «Длинный прицел»
      const ax = g.fight && g.fight.wind ? g.fight.wind.a : 0;   // метель: пунктир честно показывает снос
      const col = g.sel >= 0 ? SCREW_COLORS[g.sel] : '#ffffff';
      const pts = [];
      for (let i = 1; i <= n; i++) {
        const t = 0.035; vy += PG * t; vx += ax * t; x += vx * t; y += vy * t;
        if (y < -40 || x < -40 || x > 700) break;
        pts.push([BX + x, BY + y]);
      }
      // хорошо видно на любом фоне (просьба пользователя): светящаяся белая нить под точками, точки цвета снаряда
      // с толстой тёмной обводкой и белым бликом
      ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.beginPath(); ctx.moveTo(BX + SLING.x, BY + SLING.y); for (const [qx, qy] of pts) ctx.lineTo(qx, qy);
      ctx.shadowColor = col; ctx.shadowBlur = this.lite ? 0 : 18; ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = 5; ctx.stroke();
      ctx.shadowBlur = 0;
      pts.forEach(([qx, qy], i) => {
        const r = 10 - i * 4 / n, a = 1 - i * 0.35 / n;
        ctx.globalAlpha = a;
        ctx.fillStyle = '#1a1020'; ctx.beginPath(); ctx.arc(qx, qy, r + 3, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = col; ctx.beginPath(); ctx.arc(qx, qy, r, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(qx - r * 0.3, qy - r * 0.3, r * 0.35, 0, Math.PI * 2); ctx.fill();
      });
      ctx.restore();
    }
    if (this.aimHint && !this.aim) {   // обучение: призрачный пунктир, куда тянуть, чтобы сбить шестерню
      let x = SLING.x, y = SLING.y, vx = this.aimHint.px * SLING_K, vy = this.aimHint.py * SLING_K;
      const blink = 0.55 + 0.35 * Math.sin(this.time * 6);
      for (let i = 1; i <= 24; i++) {
        const t = 0.03; vy += PG * t; x += vx * t; y += vy * t;
        if (y < -40) break;
        if (i % 2) continue;
        ctx.fillStyle = `rgba(120,240,255,${blink})`; ctx.beginPath(); ctx.arc(BX + x, BY + y, 6, 0, Math.PI * 2); ctx.fill();
      }
    }
    // дальше рогатка рисуется крупнее вокруг своей оси; карман — в масштабе рисунка, чтобы на экране он был под пальцем
    const S = SLING_S, p0 = { ...pocket };
    ctx.save(); ctx.translate(sx, sy); ctx.scale(S, S); ctx.translate(-sx, -sy);
    pocket.x = sx + (pocket.x - sx) / S; pocket.y = sy + (pocket.y - sy) / S;
    if (F.belt) this.drawBelt(ctx, g);
    const fork = [[sx - 54, sy - 62], [sx + 54, sy - 62]];
    const glow = Math.min(1, 0.55 + 0.25 * Math.sin(this.time * 6) + pull * 0.4);
    const band = (from) => {   // энергожгут: широкое свечение + яркая жила; при сильной оттяжке потрескивает
      ctx.lineCap = 'round';
      ctx.strokeStyle = `rgba(90,220,255,${0.25 + pull * 0.25})`; ctx.lineWidth = 18;
      ctx.beginPath(); ctx.moveTo(from[0], from[1] - 20); ctx.lineTo(pocket.x, pocket.y); ctx.stroke();
      ctx.strokeStyle = '#7ff0ff'; ctx.lineWidth = 6; ctx.stroke();
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2; ctx.stroke();
      if (pull > 0.3 && Math.random() < pull) { ctx.strokeStyle = 'rgba(200,250,255,.8)'; ctx.lineWidth = 2; zig(ctx, from[0], from[1] - 20, pocket.x, pocket.y, 5); ctx.stroke(); }
    };
    band(fork[0]);
    // основание-шестерня и стойка с латунными бандажами
    ctx.save();
    ctx.translate(sx, sy + 92); ctx.rotate(this.time * 0.4);
    ctx.fillStyle = '#3b3846'; gear(ctx, 0, 0, 40, 10, 0.4); ctx.fill('evenodd');
    ctx.strokeStyle = '#1a1020'; ctx.lineWidth = 4; ctx.stroke();
    ctx.restore();
    const pg = ctx.createLinearGradient(sx - 15, 0, sx + 15, 0); pg.addColorStop(0, '#5d6472'); pg.addColorStop(0.45, '#c3cad6'); pg.addColorStop(1, '#4a505c');
    ctx.fillStyle = pg; ctx.strokeStyle = '#1a1020'; ctx.lineWidth = 4;
    rr(ctx, sx - 15, sy + 4, 30, 88, 8); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#d8a440'; for (const y of [sy + 30, sy + 62]) { rr(ctx, sx - 18, y, 36, 10, 4); ctx.fill(); ctx.stroke(); }
    // рогулька: стальные рога с бликом
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.strokeStyle = '#1a1020'; ctx.lineWidth = 26;
    ctx.beginPath(); ctx.moveTo(fork[0][0], fork[0][1]); ctx.quadraticCurveTo(sx - 40, sy + 4, sx, sy + 12); ctx.quadraticCurveTo(sx + 40, sy + 4, fork[1][0], fork[1][1]); ctx.stroke();
    ctx.strokeStyle = '#6a7180'; ctx.lineWidth = 18; ctx.stroke();
    ctx.strokeStyle = '#b9c1ce'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(fork[0][0] - 4, fork[0][1] + 6); ctx.quadraticCurveTo(sx - 42, sy, sx - 4, sy + 6); ctx.stroke();
    for (const [x, y] of [[sx, sy + 12], [sx - 36, sy - 12], [sx + 36, sy - 12], [sx - 50, sy - 40], [sx + 50, sy - 40]]) {   // заклёпки
      ctx.fillStyle = '#e1e5ec'; ctx.beginPath(); ctx.arc(x, y, 4.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#4a505c'; ctx.beginPath(); ctx.arc(x + 1, y + 1, 2, 0, Math.PI * 2); ctx.fill();
    }
    for (const [x, y] of fork) {   // медные катушки и лампы-излучатели
      ctx.fillStyle = '#b8682e'; ctx.strokeStyle = '#1a1020'; ctx.lineWidth = 3;
      for (let j = 0; j < 3; j++) { rr(ctx, x - 14, y + 4 - j * 9, 28, 8, 4); ctx.fill(); ctx.stroke(); }
      const lg = ctx.createRadialGradient(x, y - 22, 2, x, y - 22, 26);
      lg.addColorStop(0, `rgba(220,255,255,${glow})`); lg.addColorStop(1, 'rgba(90,220,255,0)');
      ctx.fillStyle = lg; ctx.beginPath(); ctx.arc(x, y - 22, 26, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#9ff4ff'; ctx.strokeStyle = '#1a1020'; ctx.beginPath(); ctx.arc(x, y - 20, 9, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }
    // Искра прищёлкнута к стойке слева, жалом к карману
    const ia = -1.0, ix = sx - 62, iy = sy + 78;
    this.drawIskra(ctx, ix, iy, ia, 0.26);
    const sel = g.sel, loaded = !this.carry && sel >= 0 && (F.belt ? F.belt.length > 0 : g.ammo[sel] > 0);
    if (loaded && Math.random() < 0.5) {   // искорка с жала к снаряду
      const tx = ix + Math.cos(ia) * 42, ty = iy + Math.sin(ia) * 42;
      ctx.strokeStyle = 'rgba(255,233,160,.85)'; ctx.lineWidth = 2; zig(ctx, tx, ty, pocket.x - 12, pocket.y + 10, 4); ctx.stroke();
    }
    // карман-захват: латунная чашка
    ctx.fillStyle = '#8a5a22'; ctx.strokeStyle = '#1a1020'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(pocket.x, pocket.y + 4, 30, 0.15 * Math.PI, 0.85 * Math.PI); ctx.closePath(); ctx.fill(); ctx.stroke();
    if (loaded) {
      if (F.magnetShots > 0) {   // магнитный заряд: розовое сияние и счётчик
        ctx.fillStyle = 'rgba(255,94,210,' + (0.35 + 0.2 * Math.sin(this.time * 10)) + ')'; ctx.beginPath(); ctx.arc(pocket.x, pocket.y, 40, 0, Math.PI * 2); ctx.fill();
        ctx.font = '900 24px "Segoe UI", sans-serif'; ctx.textAlign = 'center'; fillRich(ctx, '🧲×' + F.magnetShots, pocket.x + 70, pocket.y + 8, '#ff7ad9');
      }
      if (F.sup && F.sup.left > 0) this.drawSuperScrew(ctx, pocket.x, pocket.y, 0, 1 + this.slingSnap * 0.5, 1);
      else this.drawScrew(ctx, sel, pocket.x, pocket.y, 0, 1 + this.slingSnap * 0.5, 1);
    } else { ctx.fillStyle = 'rgba(255,255,255,.18)'; ctx.beginPath(); ctx.arc(pocket.x, pocket.y, 24, 0, Math.PI * 2); ctx.fill(); }
    band(fork[1]);
    ctx.restore();
    if (this.carry) {   // винтик в пальцах — крупный, с тенью и покачиванием
      const c = this.carry;
      ctx.fillStyle = 'rgba(0,0,0,.3)'; ctx.beginPath(); ctx.ellipse(c.x + 10, c.y + 22, 30, 12, 0, 0, Math.PI * 2); ctx.fill();
      if (F.sup && F.sup.left > 0) this.drawSuperScrew(ctx, c.x, c.y - 10, Math.sin(this.time * 10) * 0.3, 1.35, 1);
      else this.drawScrew(ctx, c.color, c.x, c.y - 10, Math.sin(this.time * 10) * 0.3, 1.35, 1);
    }
    if (F.freeze.t > 0 && F.freeze.c === sel) { ctx.fillStyle = 'rgba(190,240,255,.6)'; ctx.beginPath(); ctx.arc(p0.x, p0.y, 32 * S, 0, Math.PI * 2); ctx.fill(); }
  }

  // сердца героя и полоса каста — над доской, где в бою нет капсул
  drawFightHud(ctx, g) {
    const F = g.fight;
    if (this.slashT > 0) {   // следы когтей через весь экран
      const a = Math.min(1, this.slashT * 3);
      ctx.save(); ctx.globalAlpha = a; ctx.strokeStyle = '#ff2a3a'; ctx.lineCap = 'round';
      for (let i = 0; i < 3; i++) {
        ctx.lineWidth = 22 - i * 4;
        ctx.beginPath(); ctx.moveTo(120 + i * 150, 300); ctx.lineTo(260 + i * 150, 1000); ctx.stroke();
      }
      ctx.lineWidth = 6; ctx.strokeStyle = '#fff';
      for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(124 + i * 150, 320); ctx.lineTo(256 + i * 150, 980); ctx.stroke(); }
      ctx.restore();
    }
    // сердца — в HTML-шапке (#hearts), общие для двери и боя
    if (F.cast) {
      // полоса атаки — по центру, вверху арены (раньше жалась сбоку под полосой здоровья): крупнее, с обводкой
      const w = 440, h = 48, x = (FW - w) / 2, y = BY + (VIEW.land ? 54 : 14);   // ПК: полоса здоровья босса теперь над ареной (#23) — атака под ней, а не под ней спрятана
      ctx.fillStyle = 'rgba(14,6,24,.85)'; rr(ctx, x, y, w, h, 24); ctx.fill();
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; ctx.stroke();
      ctx.fillStyle = SPELL_COL[F.cast] || '#5ee0ff'; rr(ctx, x + 5, y + 5, (w - 10) * F.warn, h - 10, 19); ctx.fill();
      ctx.font = '900 28px "Segoe UI", sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      const lab = this.labels['cast_' + (F.ch === 4 && F.cast === 'strike' ? 'strike2' : F.cast)];   // Часовщик кидает парой — две шестерни
      fillRich(ctx, lab, FW / 2, y + h / 2 + 1, '#fff', '#1a1020', 6);
    }
    if (this.bossBanner > 0) {
      const bt = 2.2 - this.bossBanner, slam = Math.max(0, 1 - bt / 0.16), a = Math.min(1, this.bossBanner * 3, bt * 12);   // табличка с размаху падает на экран
      ctx.globalAlpha = a;
      ctx.save(); ctx.translate(FW / 2, 640); ctx.rotate(-0.05); ctx.scale(1 + slam * 1.4, 1 + slam * 1.4);
      ctx.fillStyle = '#ff2a3a'; rr(ctx, -340, -78, 680, 156, 28); ctx.fill();
      ctx.strokeStyle = '#1a1020'; ctx.lineWidth = 8; ctx.stroke();
      ctx.font = '900 70px "Segoe UI", sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      const nameW = ctx.measureText(this.labels.bossName).width; if (nameW > 600) ctx.font = `900 ${Math.floor(70 * 600 / nameW)}px "Segoe UI", sans-serif`;
      ctx.lineWidth = 8; ctx.lineJoin = 'round'; ctx.strokeText(this.labels.bossName, 0, 4); ctx.fillStyle = '#fff'; ctx.fillText(this.labels.bossName, 0, 4);   // round: острые углы «М» давали шип под словом (#52)
      ctx.restore(); ctx.globalAlpha = 1;
    }
  }
  comboText(n) { return (this.comboFmt || 'Combo ×{n}!').replace('{n}', n); }
  burst(x, y, color, n, speed, type) {
    if (this.lite) { n = Math.ceil(n / 2); if (this.parts.length > 140) return; }   // лёгкий режим (приложение Playgama) — вдвое меньше частиц
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, v = speed * (0.4 + Math.random() * 0.6);
      this.parts.push({ type, x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0, max: 0.35 + Math.random() * 0.25, size: 3 + Math.random() * 4, color });
    }
  }
  confetti(x, y, speed, colors = SCREW_COLORS) {
    const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.2, v = speed * (0.5 + Math.random() * 0.6);
    this.parts.push({ type: 'confetti', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0, max: 1.2 + Math.random() * 0.8, size: 7 + Math.random() * 6, color: colors[Math.floor(Math.random() * colors.length)], rot: Math.random() * 6, vr: (Math.random() - 0.5) * 14 });
  }
  text(str, x, y, color, dur = 1.2, size = 40) { this.texts.push({ str, x, y, color, t: 0, dur, size }); }
  hint(id) { this.hintId = id; this.hintT = 3; }
  startWin() {
    this.winT = 0; this.winMove = null; this.winBoxC = null;
    // в створки, которые разъедутся, вклеиваем ручку в конечном положении
    if (this.handle >= 0 && this.picture) {
      const cv = document.createElement('canvas'); cv.width = this.picture.width; cv.height = this.picture.height;
      const c = cv.getContext('2d'); c.drawImage(this.picture, 0, 0);
      c.translate(cv.width / 2, cv.height / 2); drawDoorHandle(c, this.handle, THEMES[this.handle], 1, this.time);
      this.picture = cv; this.winSwing = this.handle === 0;
    } else this.winSwing = false;
    for (let i = 0; i < 90; i++) this.confetti(Math.random() * FW, -20 - Math.random() * 200, 200);
  }

  // ---------- кадр ----------
  frame(g, dt) {
    if (!this.sprites) return;   // окно ещё без размера (скрытая вкладка или iframe): раскладки не было, спрайтов нет — иначе ошибка каждый кадр
    this.fn = (this.fn || 0) + 1; this.frameT0 = performance.now(); this.built = 0;
    if (g && g.phase === 'board') g.memo = new Map();   // blocker() считается один раз на винтик за кадр (сбрасывается в main после кадра)
    this.time += dt;
    this.update(dt, g);
    const ctx = this.ctx;
    let sx = 0, sy = 0;
    if (this.shake > 0) { sx = (Math.random() - 0.5) * this.shake; sy = (Math.random() - 0.5) * this.shake; }
    this.glOn = !!(this.gl && !this.gl.lost);
    if (this.glOn) {   // фон, рама и картинка двери — на WebGL; 2D-холст прозрачный поверх
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
      this.backGL(g, sx, sy);
    } else { ctx.setTransform(this.k, 0, 0, this.k, 0, 0); this.drawBackground(ctx); }
    ctx.setTransform(this.k, 0, 0, this.k, VIEW.x * this.k, VIEW.y * this.k);   // дальше — в координатах столбца 720
    ctx.save(); ctx.translate(sx, sy);
    if (this.punch > 0) { const z = 1 + this.punch * this.punch * 0.09; ctx.translate(FW / 2, 640); ctx.scale(z, z); ctx.translate(-FW / 2, -640); }   // удар приземления босса: кадр резко наезжает и отпускает
    if (g) {
      const fight = g.phase === 'boss';
      if (!fight) this.drawBoxes(ctx, g);
      this.drawBoard(ctx, g);
      if (fight) { this.drawFight(ctx, g); this.drawFightHud(ctx, g); }
      if (g.phase === 'finale' || g.phase === 'turning') this.drawWheel(ctx, g);
      else if (!(fight && g.fight.belt)) this.drawTray(ctx, g);   // в бою с лентой лотка нет — внизу лента
      this.drawMoving(ctx, g);
      this.drawHint(ctx, g);
      this.drawBeams(ctx);
      if (g.slowT > 0) this.drawSlow(ctx, g);
    }
    ctx.restore();
    if (this.flash > 0) { ctx.globalAlpha = Math.min(0.45, this.flash); ctx.fillStyle = this.flashColor; ctx.fillRect(-VIEW.x, -VIEW.y, VIEW.w, VIEW.h); ctx.globalAlpha = 1; }
    if (this.winT >= 0) this.drawWin(ctx);
    if (this.dimA > 0.01) this.drawSpots(ctx);
    this.drawParticles(ctx);
    this.drawSprites(ctx);
    this.drawTexts(ctx);
    if (this.tutLine) {   // обучение первой двери: бегущий пунктир от винтика под пальцем к его капсуле (пользователь 11-10)
      const L = this.tutLine, a = 0.55 + 0.35 * Math.sin(this.time * 5);
      ctx.save(); ctx.setLineDash([10, 26]); ctx.lineDashOffset = -this.time * 40; ctx.lineCap = 'round';   // реже: было слишком плотно (пользователь 11-10)
      ctx.strokeStyle = 'rgba(40,16,50,.55)'; ctx.lineWidth = 9; ctx.beginPath(); ctx.moveTo(L.x1, L.y1); ctx.lineTo(L.x2, L.y2); ctx.stroke();
      ctx.strokeStyle = `rgba(255,246,170,${a})`; ctx.lineWidth = 5; ctx.stroke(); ctx.restore();
    }
    if (this.handCv) {
      const hc = this.handCv, t = this.tutorial;
      hc.style.display = t ? 'block' : 'none';
      if (t) {
        // рука сверху: точка касания в зеркальном углу холста (flip — рука тянется сверху справа)
        const ox = t.top && !t.flip ? HAND_W - HAND_OX : HAND_OX, oy = t.top ? HAND_H - HAND_OY : HAND_OY;
        hc.style.transform = `translate(${t.x - ox}px, ${t.y - oy}px)`;
        const h = this.handCtx; h.setTransform(1, 0, 0, 1, 0, 0); h.clearRect(0, 0, hc.width, hc.height);
        h.setTransform(this.k, 0, 0, this.k, 0, 0); this.drawHand(h, ox, oy, t.top, t.flip);
      }
    } else if (this.tutorial) this.drawHand(ctx, this.tutorial.x, this.tutorial.y, this.tutorial.top);
    if (this.holdRing) {   // зажатый палец: кольцо заполняется — подсказка пропустится
      const h = this.holdRing;
      ctx.save(); ctx.lineCap = 'round';
      ctx.strokeStyle = 'rgba(20,8,40,.55)'; ctx.lineWidth = 12; ctx.beginPath(); ctx.arc(h.x, h.y, 54, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = '#ffe680'; ctx.lineWidth = 8; ctx.beginPath(); ctx.arc(h.x, h.y, 54, -Math.PI / 2, -Math.PI / 2 + h.k * Math.PI * 2); ctx.stroke();
      ctx.restore();
    }
  }

  update(dt, g) {
    if (this.shake > 0) this.shake = Math.max(0, this.shake - dt * 30);
    if (this.trayFlash > 0) this.trayFlash = Math.max(0, this.trayFlash - dt);
    if (this.hintT > 0) this.hintT -= dt;
    if (this.xrayT > 0) this.xrayT -= dt;
    if (this.flash > 0) this.flash = Math.max(0, this.flash - dt);
    if (this.slingKick > 0) this.slingKick = Math.max(0, this.slingKick - dt * 4);
    if (this.slingSnap > 0) this.slingSnap = Math.max(0, this.slingSnap - dt * 3);
    if (this.beltAnim > 0) this.beltAnim = Math.max(0, this.beltAnim - dt * 3.5);
    // затемнение обучения: плавно гаснет/зажигается, «окна» света плавно едут к новым целям
    this.dimA = (this.dimA || 0) + ((this.spots ? 0.62 : 0) - (this.dimA || 0)) * Math.min(1, dt * 5);
    if (this.spots) this.shownSpots = this.spots.map((s, i) => { const o = this.shownSpots && this.shownSpots[i]; const k = Math.min(1, dt * 8); return o ? { x: o.x + (s.x - o.x) * k, y: o.y + (s.y - o.y) * k, r: o.r + (s.r - o.r) * k } : { ...s }; });
    const fo = g && g.fight && g.fight.gearTime < 1 && g.fight.gears.length ? 1 - g.fight.gearTime : 0;
    this.focus += (fo - this.focus) * Math.min(1, dt * 6);
    if (this.punch > 0) this.punch = Math.max(0, this.punch - dt * 3.2);
    if (this.bossBanner > 0) this.bossBanner -= dt;
    if (this.slashT > 0) this.slashT -= dt;
    if (g && g.fight) for (const sh of g.fight.shots) if (Math.random() < 0.9) {   // след снаряда
      this.parts.push({ type: 'spark', x: BX + sh.x, y: BY + sh.y, vx: (Math.random() - 0.5) * 40, vy: (Math.random() - 0.5) * 40, life: 0, max: 0.3, size: 7, color: SCREW_COLORS[sh.color] });
    }
    if (this.heartLost > 0) this.heartLost = Math.max(0, this.heartLost - dt * 2);
    if (this.ammoHint > 0) this.ammoHint -= dt;
    for (const b of this.beams) b.t -= dt;
    for (const b of this.bolts) b.t -= dt;
    this.bolts = this.bolts.filter(b => b.t > 0);
    if (this.clockFx > 0) this.clockFx -= dt;
    for (const s of this.fxAnims) s.t += dt;
    this.fxAnims = this.fxAnims.filter(s => s.t < s.dur);
    if (this.shieldT > 0) this.shieldT -= dt;
    this.beams = this.beams.filter(b => b.t > 0);
    if (this.quip && (this.quip.t += dt) > QUIP_T) this.quip = null;
    if (this.winT >= 0) {
      this.winT += dt / WIN_SPEED;
      if (this.winT < 2.2 && Math.random() < dt * 30) this.confetti(Math.random() * FW, -20, 150);
    }
    this.trayGlow = this.trayGlow.map(v => Math.max(0, (v || 0) - dt * 2.5));
    if (this.death) this.death.t += dt;
    for (const l of this.later) if ((l.t -= dt) <= 0 && this.game) this.onEvent(l.e, this.game);
    this.later = this.later.filter(l => l.t > 0);
    for (const p of this.parts) {
      if (p.delay > 0) { p.delay -= dt; continue; }
      p.life += dt;
      if (p.type === 'gearbit' || p.type === 'drop' || p.type === 'plate') { p.vy += 1300 * dt; p.rot = (p.rot || 0) + (p.vr || 0) * dt; }
      else if (p.type === 'dust') { p.vx *= 1 - 0.8 * dt; p.vy -= 25 * dt; }
      if (p.type === 'confetti') { p.vy += 900 * dt; p.vx *= 1 - 1.5 * dt; p.vy *= 1 - 1.2 * dt; p.rot += p.vr * dt; }
      else if (p.type === 'spark') { p.vx *= 1 - 6 * dt; p.vy *= 1 - 6 * dt; }
      p.x += p.vx * dt; p.y += p.vy * dt;
    }
    this.parts = this.parts.filter(p => p.life < p.max && p.y < FH + 50);
    if (this.parts.length > PARTS_MAX) this.parts.splice(0, this.parts.length - PARTS_MAX);   // слабые телефоны: салют и цепь взрывов не копят тысячи частиц — старые уходят первыми
    for (const t of this.texts) t.t += dt;
    this.texts = this.texts.filter(t => t.t < t.dur);
  }

  // ---------- задний слой на WebGL: то же, что drawBackground + основа drawBoard, но готовыми текстурами ----------
  backGL(g, sx, sy) {
    const G = this.gl, k = this.k, th = THEMES[this.ch], VW = VIEW.w, VH = VIEW.h, t = this.time;
    const bg0 = rgbOf(th.bg[0]); G.begin(bg0[0] / 255, bg0[1] / 255, bg0[2] / 255);
    G.setTransform(k, 0, 0, k, 0, 0);
    // фон темы (градиент, на ПК — арт по бокам): готовая картинка в полразмера, пересобирается при смене главы/кадра
    const kk = Math.min(k, 1), bkey = `${this.ch}|${Math.round(VW)}|${Math.round(VH)}|${kk}|${VIEW.land ? (this.sideArt ? this.sideArt.key : 'x') : 0}`;
    if (!this.glBg || this.glBg.key !== bkey) {
      if (this.glBg) G.free(this.glBg.cv);
      const W = Math.ceil(VW * kk / 2), H = Math.ceil(VH * kk / 2), cv = document.createElement('canvas'); cv.width = W; cv.height = H;
      const c = cv.getContext('2d'), grd = c.createLinearGradient(0, 0, 0, H);
      grd.addColorStop(0, th.bg[0]); grd.addColorStop(1, th.bg[1]); c.fillStyle = grd; c.fillRect(0, 0, W, H);
      if (VIEW.land) { c.scale(W / VW, H / VH); this.drawSideArt(c, VW, VH); }
      this.glBg = { key: `${this.ch}|${Math.round(VW)}|${Math.round(VH)}|${kk}|${VIEW.land ? (this.sideArt ? this.sideArt.key : 'x') : 0}`, cv };
    }
    G.draw(this.glBg.cv, 0, 0, VW, VH);
    // шестерни на стенах — повёрнутые готовые картинки (собирает drawBackground)
    const gk = Math.min(k, 1.6);
    if (!(this.bgGears && spOk(this.bgGears.kk, gk))) this.drawBackground(document.createElement('canvas').getContext('2d'));
    BG_GEARS.forEach(([x, y, r, , d], i) => {
      const a = t * 0.15 * d, ca = Math.cos(a) * k, sa = Math.sin(a) * k;
      G.setTransform(ca, sa, -sa, ca, x * VW / FW * k, y * VH / FH * k);
      G.draw(this.bgGears.cv[i], -r, -r, 2 * r, 2 * r);
    });
    // светлячки — белая точка, окрашенная вершинами
    G.setTransform(k, 0, 0, k, 0, 0);
    const c1 = rgbOf(th.glow), c2 = rgbOf(th.glow2);
    for (let i = 0; i < 12; i++) {
      const x = (i * 137 * VW / FW + t * 10) % (VW + 60) - 30, y = VH - ((i * 241 + t * 25) % VH), r = 2 + (i % 3), cc = i % 2 ? c1 : c2;
      G.draw(G.dot, x - r, y - r, 2 * r, 2 * r, 0.35 + 0.25 * Math.sin(t * 3 + i), [cc[0] / 255, cc[1] / 255, cc[2] / 255]);
    }
    // доска: рама + картинка двери/боя (+ затемнение боя) — одна текстура; в координатах столбца 720 с тряской и наездом
    if (g) {
      let m = [k, 0, 0, k, VIEW.x * k, VIEW.y * k];
      const mul = (a, b, c, d, e, f) => { const [A, B, C, D, E, F] = m; m = [A * a + C * b, B * a + D * b, A * c + C * d, B * c + D * d, A * e + C * f + E, B * e + D * f + F]; };
      mul(1, 0, 0, 1, sx, sy);
      if (this.punch > 0) { const z = 1 + this.punch * this.punch * 0.09; mul(1, 0, 0, 1, FW / 2, 640); mul(z, 0, 0, z, 0, 0); mul(1, 0, 0, 1, -FW / 2, -640); }
      G.setTransform(...m);
      const B = this.boardBack(g);
      const ra = 0.55 + 0.25 * Math.sin(t * 2), cut = B.ext - this.fightExt(g);   // ra — светящийся контур рамы пульсирует
      if (cut < 0.5) { G.draw(B.cv, B.x, B.y, B.w, B.h); G.draw(B.ring, B.x, B.y, B.w, B.h, ra); }
      else {   // растяжка ещё едет: верх текстуры как есть, низ рамы (S) — ниже на сколько уже растянулось
        const S = 60, h = B.h - cut, sc = B.cv.height / B.h;
        for (const [cv, a] of [[B.cv, 1], [B.ring, ra]]) {
          G.img(cv, 0, 0, cv.width, (h - S) * sc, B.x, B.y, B.w, h - S, a);
          G.img(cv, 0, (B.h - S) * sc, cv.width, S * sc, B.x, B.y + h - S, B.w, S, a);
        }
      }
      if (g.phase === 'boss' && g.fight && g.fight.introT <= 0 && !this.death) this.bossGlowGL(G, g.fight);
    }
    G.end();
  }
  // текстура доски: тень, рама, заклёпки, картинка (клетка — только задник: босс и решётка рисуются 2D сверху), затемнение боя
  // растяжка вниз в заставке боя — сразу полная (backGL показывает её частью): пересборка на каждом кадре, пока ехала решётка, давала фриз (11-22)
  boardBack(g) {
    const ext = this.fightExt(g) > 0 ? this.fightExtMax() : 0, H = BOARD_H + ext, pic = this.picture, fight = g.phase === 'boss' && this.winT < 0;
    const kk = Math.min(this.k, 1.5), key = `${this.ch}|${Math.round(ext)}|${fight ? 1 : 0}|${kk}`;
    if (this.glBoard && this.glBoard.key === key && this.glBoard.pic === pic) return this.glBoard;
    if (this.glBoard && this.gl) { this.gl.free(this.glBoard.cv); this.gl.free(this.glBoard.ring); }
    const x0 = BX - 16, y0 = BY - 16, w = BOARD_W + 32, h = H + 40, th = THEMES[this.ch];
    const mk = () => { const cv = document.createElement('canvas'); cv.width = Math.ceil(w * kk); cv.height = Math.ceil(h * kk); const c = cv.getContext('2d'); c.scale(kk, kk); c.translate(-x0, -y0); return [cv, c]; };
    const [cv, ctx] = mk();
    ctx.fillStyle = 'rgba(0,0,0,.45)'; rr(ctx, BX - 14, BY - 6, BOARD_W + 28, H + 26, 28); ctx.fill();
    ctx.fillStyle = '#2b2530'; rr(ctx, BX - 14, BY - 14, BOARD_W + 28, H + 28, 28); ctx.fill();
    ctx.fillStyle = '#5a5060';
    for (let i = 0; i < 8; i++) { const x = BX + 20 + i * (BOARD_W - 40) / 7; ctx.beginPath(); ctx.arc(x, BY - 7, 3.5, 0, Math.PI * 2); ctx.arc(x, BY + H + 7, 3.5, 0, Math.PI * 2); ctx.fill(); }
    ctx.save(); rr(ctx, BX, BY, BOARD_W, H, 18); ctx.clip();
    if (pic && pic.fight) { const sy = 40 * pic.width / BOARD_W; ctx.drawImage(pic, 0, sy, pic.width, Math.min(pic.height - sy, pic.width * H / BOARD_W), BX, BY, BOARD_W, H); }
    else if (ext > 0 && pic) {
      const ph = pic.height, pw = pic.width;
      ctx.drawImage(pic, 0, ph * 0.96, pw, ph * 0.04, BX, BY + BOARD_H - 2, BOARD_W, ext + 2);
      const fg = ctx.createLinearGradient(0, BY + BOARD_H - 40, 0, BY + H);
      fg.addColorStop(0, 'rgba(14,6,24,0)'); fg.addColorStop(0.3, 'rgba(14,6,24,.45)'); fg.addColorStop(1, 'rgba(14,6,24,.8)');
      ctx.fillStyle = fg; ctx.fillRect(BX, BY + BOARD_H - 40, BOARD_W, ext + 40);
    }
    if (pic && pic.fight) { /* выше */ }
    else if (pic && pic.cage) ctx.drawImage(hasRig(pic.cage.ch) ? pic.cage.back : pic, BX, BY, BOARD_W, BOARD_H);
    else if (pic) ctx.drawImage(pic, BX, BY, BOARD_W, BOARD_H);
    else { ctx.fillStyle = '#111'; ctx.fillRect(BX, BY, BOARD_W, BOARD_H); }
    if (fight) {
      ctx.fillStyle = 'rgba(14,6,24,.34)'; ctx.fillRect(BX, BY, BOARD_W, H);
      const vg = ctx.createRadialGradient(BX + BOARD_W / 2, BY + BOARD_H * 0.4, BOARD_W * 0.25, BX + BOARD_W / 2, BY + BOARD_H * 0.45, BOARD_W * 0.85);
      vg.addColorStop(0, 'rgba(14,6,24,0)'); vg.addColorStop(1, 'rgba(14,6,24,.6)');
      ctx.fillStyle = vg; ctx.fillRect(BX, BY, BOARD_W, H);
    }
    ctx.restore();
    const [ring, rc] = mk();
    rc.strokeStyle = th.glow; rc.lineWidth = 3; rr(rc, BX - 14, BY - 14, BOARD_W + 28, H + 28, 28); rc.stroke();
    return (this.glBoard = { key, pic, cv, ring, x: x0, y: y0, w, h, ext });
  }

  drawBackground(ctx) {
    const th = THEMES[this.ch];
    const VW = VIEW.w, VH = VIEW.h;   // фон — на весь кадр, и на боковые колонки горизонтального экрана
    const grd = ctx.createLinearGradient(0, 0, 0, VH);
    grd.addColorStop(0, th.bg[0]); grd.addColorStop(1, th.bg[1]);
    ctx.fillStyle = grd; ctx.fillRect(0, 0, VW, VH);
    if (VIEW.land) this.drawSideArt(ctx, VW, VH);
    // медленные шестерни на стенах
    // каждая — готовая картинка, поворачивается целиком (контур в ~50 вершин на каждом кадре был заметной нагрузкой на телефоне)
    const kk = Math.min(this.k, 1.6);
    if (!(this.bgGears && spOk(this.bgGears.kk, kk))) this.bgGears = { kk, cv: BG_GEARS.map(([, , r, t]) => {
      const S = Math.ceil(2 * r * kk) + 2, cv = document.createElement('canvas'); cv.width = cv.height = S;
      const c = cv.getContext('2d'); c.translate(S / 2, S / 2); c.scale(kk, kk); c.fillStyle = 'rgba(255,255,255,.05)'; gear(c, 0, 0, r, t, 0); c.fill('evenodd');
      return cv;
    }) };
    BG_GEARS.forEach(([x, y, r, , d], i) => {
      ctx.save(); ctx.translate(x * VW / FW, y * VH / FH); ctx.rotate(this.time * 0.15 * d); ctx.drawImage(this.bgGears.cv[i], -r - 1 / kk, -r - 1 / kk, 2 * r + 2 / kk, 2 * r + 2 / kk); ctx.restore();
    });
    // искры-светлячки техномагии
    for (let i = 0; i < 12; i++) {
      const x = (i * 137 * VW / FW + this.time * 10) % (VW + 60) - 30, y = VH - ((i * 241 + this.time * 25) % VH);
      ctx.fillStyle = hexA(i % 2 ? th.glow : th.glow2, 0.35 + 0.25 * Math.sin(this.time * 3 + i));
      ctx.beginPath(); ctx.arc(x, y, 2 + (i % 3), 0, Math.PI * 2); ctx.fill();
    }
  }

  drawBeams(ctx) {
    for (const b of this.beams) {
      ctx.globalAlpha = Math.min(1, b.t * 3);
      ctx.strokeStyle = b.color; ctx.lineWidth = b.kind === 'zig' ? 5 : 4; ctx.lineCap = 'round';
      if (b.kind === 'zig') zig(ctx, b.x1, b.y1, b.x2, b.y2, 8);
      else if (b.kind === 'wire') {   // провод: светящаяся линия, по ней бежит искра от замка к ключу
        const q = 1 - b.t / b.t0, k = Math.min(1, q * 2.5);
        const ex = b.x1 + (b.x2 - b.x1) * k, ey = b.y1 + (b.y2 - b.y1) * k;
        ctx.save(); ctx.shadowColor = b.color; ctx.shadowBlur = this.lite ? 0 : 14; ctx.lineWidth = 6; ctx.setLineDash([12, 7]); ctx.lineDashOffset = -this.time * 60;
        ctx.beginPath(); ctx.moveTo(b.x1, b.y1); ctx.lineTo(ex, ey); ctx.stroke(); ctx.setLineDash([]);
        ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(ex, ey, 7, 0, Math.PI * 2); ctx.fill();
        if (k >= 1) { ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(b.x2, b.y2, HEAD_R + 8 + Math.sin(this.time * 12) * 3, 0, Math.PI * 2); ctx.stroke(); }
        ctx.restore();
      }
      else { ctx.setLineDash([10, 8]); ctx.beginPath(); ctx.moveTo(b.x1, b.y1); ctx.lineTo(b.x2, b.y2); ctx.stroke(); ctx.setLineDash([]); }
    }
    ctx.globalAlpha = 1;
  }

  // ПК: по бокам — арт главы (задник боя, пока не загрузился — портал), размытый и тёмный; к середине — фон темы,
  // чтобы не спорил с доской (пользователь 11-17: «чёрные полосы по бокам»). Готовая картинка, пересобирается при смене главы/размера
  drawSideArt(ctx, VW, VH) {
    const im = ART[`fight${this.ch}`] || ART[`portal${this.ch}`];
    if (!im || typeof document === 'undefined') return;
    const kk = Math.min(this.k, 1), key = `${this.ch}|${im.src}|${Math.round(VW / 60)}|${Math.round(VH / 60)}|${kk}`;   // шаг 60: при переезде кадра дверь → бой не пересобирать каждый кадр
    if (!this.sideArt || (this.sideArt.key !== key && !this.viewMoving)) {
      const W = Math.ceil(VW * kk / 2), H = Math.ceil(VH * kk / 2);   // вполовину: всё равно размыто
      const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
      const c = cv.getContext('2d'), s = Math.max(W / im.width, H / im.height);
      c.filter = 'blur(5px)';
      c.drawImage(im, (W - im.width * s) / 2, (H - im.height * s) / 2, im.width * s, im.height * s);
      c.filter = 'none';
      c.fillStyle = 'rgba(12,6,22,.5)'; c.fillRect(0, 0, W, H);
      // середина (столбец 720) — плавно в фон темы
      const x0 = VIEW.x / VW * W, x1 = (VIEW.x + FW) / VW * W, f = 90 * kk / 2;
      const th = THEMES[this.ch], g = c.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, th.bg[0]); g.addColorStop(1, th.bg[1]);
      const m = c.createLinearGradient(x0 - f, 0, x1 + f, 0), e = f / (x1 - x0 + 2 * f);
      m.addColorStop(0, 'rgba(0,0,0,0)'); m.addColorStop(e * 2, '#000'); m.addColorStop(1 - e * 2, '#000'); m.addColorStop(1, 'rgba(0,0,0,0)');
      const mc = document.createElement('canvas'); mc.width = W; mc.height = H;
      const mx = mc.getContext('2d'); mx.fillStyle = g; mx.fillRect(0, 0, W, H);
      mx.globalCompositeOperation = 'destination-in'; mx.fillStyle = m; mx.fillRect(0, 0, W, H);
      c.drawImage(mc, 0, 0);
      this.sideArt = { key, cv };
    }
    ctx.drawImage(this.sideArt.cv, 0, 0, VW, VH);
  }

  drawSlow(ctx, g) {
    const a = Math.min(1, g.slowT) * 0.5;
    const rg = ctx.createRadialGradient(FW / 2, FH / 2, 300, FW / 2, FH / 2, 800);
    rg.addColorStop(0, 'rgba(94,224,255,0)'); rg.addColorStop(1, `rgba(94,224,255,${a})`);
    ctx.fillStyle = rg; ctx.fillRect(-VIEW.x, -VIEW.y, VIEW.w, VIEW.h);
  }

  // Особые винтики: ржавчина, лёд, ток, замок/ключ, магнит
  drawScrewFx(ctx, s, x, y, g) {
    const R = HEAD_R;
    switch (s.type) {
      case 'rust': {
        if (s.hp <= 1) break;
        this.putBadge(ctx, 'rust' + s.hp + '|' + s.id, R * 1.6, x, y, c => {   // пятна ржавчины и счётчик тапов — готовой картинкой
          c.fillStyle = s.hp >= 3 ? 'rgba(140,62,24,.85)' : 'rgba(160,82,45,.6)';
          for (let i = 0; i < 5 + s.hp * 2; i++) { const a = i * 2.39 + s.id, r = R * (0.3 + (i % 3) * 0.25); c.beginPath(); c.arc(Math.cos(a) * r, Math.sin(a) * r, 5 + (i % 2) * 3, 0, Math.PI * 2); c.fill(); }
          c.strokeStyle = '#3a1a0a'; c.lineWidth = 2;
          c.beginPath(); c.moveTo(-R * 0.6, -R * 0.2); c.lineTo(-R * 0.1, R * 0.1); c.lineTo(R * 0.5, -R * 0.3); c.stroke();
          c.fillStyle = '#3a1a0a'; c.beginPath(); c.arc(R * 0.8, -R * 0.8, 11, 0, Math.PI * 2); c.fill();
          c.fillStyle = '#ffb27a'; c.font = '900 16px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(s.hp, R * 0.8, -R * 0.8 + 1);
        });
        break;
      }
      case 'bomb': {   // взрывчатый: красно-чёрное кольцо опасности, пульсирующее зарево и фитиль с искрой
        const pul = 0.5 + 0.5 * Math.sin(this.time * 7 + s.id);
        ctx.save();
        ctx.fillStyle = `rgba(255,80,30,${0.18 + 0.2 * pul})`; ctx.beginPath(); ctx.arc(x, y, R + 14 + 4 * pul, 0, Math.PI * 2); ctx.arc(x, y, R + 2, 0, Math.PI * 2, true); ctx.fill();   // зарево — только кольцом вокруг: шляпка не бледнеет
        ctx.lineWidth = 7; ctx.strokeStyle = '#1a1020'; ctx.beginPath(); ctx.arc(x, y, R + 5, 0, Math.PI * 2); ctx.stroke();
        ctx.strokeStyle = '#ff3a2a'; ctx.setLineDash([9, 9]); ctx.lineDashOffset = -this.time * 12; ctx.beginPath(); ctx.arc(x, y, R + 5, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
        const fx = x + R * 0.95, fy = y - R * 0.95, ex = fx + 14, ey = fy - 18;
        ctx.strokeStyle = '#3a2a20'; ctx.lineWidth = 5; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(fx - 4, fy + 4); ctx.quadraticCurveTo(fx + 16, fy - 2, ex, ey); ctx.stroke();
        ctx.strokeStyle = '#c9a36b'; ctx.lineWidth = 2; ctx.stroke();
        const fl = 5 + 3 * Math.random();
        ctx.fillStyle = '#ffd36b'; ctx.beginPath(); ctx.arc(ex, ey, fl, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(ex, ey, fl * 0.45, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
        if (s.state === 'in' && Math.random() < 0.25) this.parts.push({ type: 'spark', x: ex, y: ey, vx: (Math.random() - 0.5) * 120, vy: -40 - Math.random() * 100, life: 0, max: 0.3, size: 2 + Math.random() * 2, color: Math.random() < 0.5 ? '#ffd36b' : '#ff7a3a' });
        break;
      }
      case 'frozen': {
        // ледяной винтик — «ключ ото льда»: пульсирующее голубое сияние, лучи и пунктир к винтикам, которые он сковал.
        // Активен, только когда его можно снять сейчас; скованный чужим льдом, зажатый засовом или накрытый —
        // без сияния, лишь тусклый значок (иначе два «активных» рядом сбивают с толку)
        const active = s.state === 'in' && !g.lockReason(s) && !g.blocker(s);
        if (!active) {
          this.putBadge(ctx, 'frz0', 16, x + R * 0.85, y - R * 0.85, c => {
            c.globalAlpha = 0.75; c.fillStyle = '#5a7f95'; c.strokeStyle = '#d8eef7'; c.lineWidth = 2.5;
            c.beginPath(); c.arc(0, 0, 11, 0, Math.PI * 2); c.fill(); c.stroke();
            c.font = '900 14px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; fillRich(c, '❄', 0, 1, '#e6f6fc');
          });
          break;
        }
        {
          const pul = 0.5 + 0.5 * Math.sin(this.time * 4 + s.id);
          const ring = this.glowRing(), ga = ctx.globalAlpha;   // кольцо сияния вокруг шляпки — картинка, пульс — прозрачностью
          ctx.globalAlpha = ga * Math.min(1, (0.55 + 0.3 * pul) / 0.85); ctx.drawImage(ring.cv, x - R * 2.3, y - R * 2.3, R * 4.6, R * 4.6); ctx.globalAlpha = ga;
          ctx.save(); ctx.strokeStyle = `rgba(190,240,255,${0.35 + 0.25 * pul})`; ctx.lineWidth = 3; ctx.setLineDash([8, 9]); ctx.lineDashOffset = -this.time * 30;
          for (const o of g.screws) {
            if (o.id === s.id || o.state !== 'in' || !g.plates[o.plate].frost.includes(s.id)) continue;
            const q = this.screwScreenPos(g, o), d = Math.hypot(q.x - x, q.y - y);
            if (d < R * 2) continue;
            ctx.beginPath(); ctx.moveTo(x + (q.x - x) / d * R * 1.3, y + (q.y - y) / d * R * 1.3); ctx.lineTo(q.x - (q.x - x) / d * R, q.y - (q.y - y) / d * R); ctx.stroke();
          }
          ctx.restore();
          ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3;
          for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3 + this.time * 0.6; ctx.beginPath(); ctx.moveTo(x + Math.cos(a) * (R + 10), y + Math.sin(a) * (R + 10)); ctx.lineTo(x + Math.cos(a) * (R + 18 + 5 * pul), y + Math.sin(a) * (R + 18 + 5 * pul)); ctx.stroke(); }
        }
        this.putBadge(ctx, 'frz1', R * 1.25 + 17, x, y, c => {
          // только ледяная оправа вокруг шляпки — сама шляпка без заливки, её цвет виден ярко
          c.strokeStyle = '#2a8fd0'; c.lineWidth = 7;
          c.beginPath(); for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3 + Math.PI / 6; c.lineTo(Math.cos(a) * (R + 7), Math.sin(a) * (R + 7)); } c.closePath(); c.stroke();
          c.strokeStyle = '#e6fbff'; c.lineWidth = 3; c.stroke();
          c.fillStyle = '#2a8fd0'; c.strokeStyle = '#ffffff'; c.lineWidth = 3;   // значок-снежинка: «сними меня — лёд растает»
          c.beginPath(); c.arc(R * 0.85, -R * 0.85, 13, 0, Math.PI * 2); c.fill(); c.stroke();
          c.font = '900 17px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; fillRich(c, '❄', R * 0.85, -R * 0.85 + 1, '#fff');
        });
        break;
      }
      case 'spark': {
        const on = g.charged(s);
        ctx.save(); ctx.translate(x, y);
        if (on) {
          ctx.strokeStyle = `rgba(255,226,61,${0.6 + 0.4 * Math.sin(this.time * 40)})`; ctx.lineWidth = 4;
          ctx.beginPath(); ctx.arc(0, 0, R + 6, 0, Math.PI * 2); ctx.stroke();
          const sd = Math.random() * 1000;
          for (const [lw, col] of [[9, 'rgba(255,226,61,.35)'], [3.5, '#fffbe0']]) {   // свечение — широкая полупрозрачная линия, без shadowBlur (на телефоне очень медленно)
            ctx.lineWidth = lw; ctx.strokeStyle = col;
            for (let i = 0; i < 3; i++) { const a = (sd + i * 2.1) % (Math.PI * 2); zig(ctx, Math.cos(a) * R * 0.6, Math.sin(a) * R * 0.6, Math.cos(a) * (R + 18), Math.sin(a) * (R + 18), 3); }
          }
        } else {
          ctx.strokeStyle = 'rgba(255,226,61,.45)'; ctx.lineWidth = 2; ctx.setLineDash([4, 5]);
          ctx.beginPath(); ctx.arc(0, 0, R + 5, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
        }
        // молния-значок: под током — крупнее, светлее и со свечением
        ctx.fillStyle = on ? '#fff36a' : '#8a7a30'; ctx.strokeStyle = '#1a1020'; ctx.lineWidth = 2;
        ctx.translate(R * 0.75, -R * 0.75);
        if (on) { ctx.scale(1.45, 1.45); ctx.fillStyle = `rgba(255,226,61,${0.3 + 0.12 * Math.sin(this.time * 20)})`; ctx.beginPath(); ctx.arc(0, 0, 13, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = '#fff36a'; }
        ctx.beginPath(); ctx.moveTo(2, -10); ctx.lineTo(-6, 2); ctx.lineTo(0, 2); ctx.lineTo(-2, 10); ctx.lineTo(6, -2); ctx.lineTo(0, -2); ctx.closePath(); ctx.fill(); ctx.shadowBlur = 0; ctx.stroke();
        ctx.restore();
        break;
      }
      case 'pair': {   // латунный зубчатый венец вокруг шляпки — «сцеплен»
        if (s.mate < 0 || g.screws[s.mate].state !== 'in') break;
        ctx.save(); ctx.globalAlpha = g.blocker(s) ? 0.45 : 1;
        this.putBadge(ctx, 'pair', R + 8, x, y, ctx => {
        const T = 12, r1 = R + 5, r0 = R + 1;
        ctx.beginPath();
        for (let i = 0; i < T * 2; i++) { const a0 = (i / (T * 2)) * Math.PI * 2, a1 = ((i + 1) / (T * 2)) * Math.PI * 2, rr = i % 2 ? r0 : r1; ctx.lineTo(Math.cos(a0) * rr, Math.sin(a0) * rr); ctx.lineTo(Math.cos(a1) * rr, Math.sin(a1) * rr); }
        ctx.closePath(); ctx.arc(0, 0, R - 2, 0, Math.PI * 2, true);
        ctx.fillStyle = '#d9a441'; ctx.fill('evenodd'); ctx.strokeStyle = '#1a1020'; ctx.lineWidth = 2; ctx.stroke();
        });
        ctx.restore();
        break;
      }
      case 'chain': {   // номер звена в тёмном кружке; первый, который можно снимать, — светлый
        const prev = s.chainPrev >= 0 && g.screws[s.chainPrev].state === 'in' ? g.screws[s.chainPrev] : null;
        const next = g.screws.find(t => t.chainPrev === s.id && t.state === 'in');
        if (!prev && !next) {   // последний в цепи: ушко на шляпке остаётся, с него свисают оборванные звенья и качаются
          ctx.save(); ctx.globalAlpha = g.blocker(s) ? 0.45 : 0.95;
          ctx.strokeStyle = '#1a1020'; ctx.lineWidth = 6; ctx.beginPath(); ctx.arc(x, y, HEAD_R * 0.55, 0, Math.PI * 2); ctx.stroke();
          ctx.strokeStyle = '#c9ced9'; ctx.lineWidth = 2.5; ctx.stroke();
          // маятник из звеньев: подвешен к низу ушка, каждое следующее звено отклоняется чуть сильнее (гибкая цепочка)
          const sw = Math.sin(this.time * 2.4 + s.id * 1.7) * 0.22 + Math.sin(this.time * 31) * (s.wiggle || 0) * 0.3;
          let px = x, py = y + HEAD_R * 0.55, a0 = 0;
          for (let i = 0; i < 3; i++) {
            a0 += sw * (0.6 + i * 0.25);
            const cx2 = px - Math.sin(a0) * 8, cy2 = py + Math.cos(a0) * 8;
            ctx.save(); ctx.translate(cx2, cy2); ctx.rotate(a0 + Math.PI / 2);
            ctx.drawImage(this.chainLinks()[i % 2], -LINK_W / 2, -LINK_H / 2, LINK_W, LINK_H);
            ctx.restore();
            px = px - Math.sin(a0) * 14; py = py + Math.cos(a0) * 14;
          }
          ctx.restore();
          break;
        }
        const can = !prev;
        // кружок с номером — с той стороны, где нет цепи (иначе звенья перекрывают цифру)
        let vx = 0, vy = 0;
        for (const o of [prev, next]) if (o) { const q = g.screwPos(o), w = g.screwPos(s), d = Math.hypot(q.x - w.x, q.y - w.y) || 1; vx += (q.x - w.x) / d; vy += (q.y - w.y) / d; }
        let ba = Math.hypot(vx, vy) < 0.3 ? Math.atan2(vy, vx) + Math.PI / 2 : Math.atan2(-vy, -vx);
        if (Math.hypot(vx, vy) < 0.3 && Math.sin(ba) > 0) ba += Math.PI;   // цепь прямо сквозь винтик — номер сверху
        { const m = (this.badgeA ||= new Map()), o = m.get(s.id);   // кружок переезжает плавно, а не прыгает на порогах выше
          if (o !== undefined) { let d = ba - o; d = Math.atan2(Math.sin(d), Math.cos(d)); ba = o + d * 0.15; }
          m.set(s.id, ba); }
        this.putBadge(ctx, 'ord' + (can ? 1 : 0) + '|' + s.ord, 17, x + Math.cos(ba) * R, y + Math.sin(ba) * R, c => {
          c.fillStyle = can ? '#f2f4f8' : '#3a3f4c'; c.strokeStyle = '#1a1020'; c.lineWidth = 3;
          c.beginPath(); c.arc(0, 0, 13, 0, Math.PI * 2); c.fill(); c.stroke();
          c.fillStyle = can ? '#1a1020' : '#e8ecf4'; c.font = '900 19px system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(String(s.ord), 0, 1);
        });
        break;
      }
      case 'magnet': {   // большая подкова вокруг шляпки и пульсирующее поле: винтик должен быть заметен сразу
        const pu = 0.5 + 0.5 * Math.sin(this.time * 5), Rm = R + 7, a0 = -Math.PI * 0.15, a1 = Math.PI * 1.15, tip = 0.42;   // подкова чуть выше нижней половины шляпки
        ctx.save(); ctx.translate(x, y); ctx.globalAlpha = g.blocker(s) ? 0.55 : 1; ctx.lineCap = 'butt';
        ctx.strokeStyle = hexA('#ff5ed2', 0.3 + 0.45 * pu); ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(0, 0, Rm + 9 + pu * 5, 0, Math.PI * 2); ctx.stroke();
        ctx.strokeStyle = '#1a1020'; ctx.lineWidth = 13; ctx.beginPath(); ctx.arc(0, 0, Rm, a0, a1); ctx.stroke();
        ctx.strokeStyle = '#ee2b42'; ctx.lineWidth = 9; ctx.beginPath(); ctx.arc(0, 0, Rm, a0, a1); ctx.stroke();
        ctx.strokeStyle = '#e6edf7'; ctx.beginPath(); ctx.arc(0, 0, Rm, a0, a0 + tip); ctx.stroke(); ctx.beginPath(); ctx.arc(0, 0, Rm, a1 - tip, a1); ctx.stroke();
        ctx.restore();
        break;
      }
    }
  }

  // цепь из стальных звеньев между двумя винтиками
  // Цепь между звеньями: провисает вниз (по экрану) и покачивается; дёрнули винтик — цепь вздрагивает.
  // Рисуется сразу после верхней из двух деталей, поэтому детали выше звеньев её закрывают.
  // Сцепленная пара: латунная тяга от шляпки к шляпке, посередине шестерня; дрогнул один — дёргается вся связка
  drawPair(ctx, g, a, b) {
    const p = this.screwScreenPos(g, a), q = this.screwScreenPos(g, b);
    const L = Math.hypot(q.x - p.x, q.y - p.y), ang = Math.atan2(q.y - p.y, q.x - p.x);
    const jolt = Math.max(a.wiggle || 0, b.wiggle || 0), sh = Math.sin(this.time * 34) * jolt * 4;
    const dim = g.blocker(a) || g.blocker(b) ? 0.55 : 1;
    ctx.save(); ctx.globalAlpha = dim; ctx.translate(p.x, p.y + sh); ctx.rotate(ang);
    const r0 = HEAD_R * 0.75, r1 = L - HEAD_R * 0.75;
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#1a1020'; ctx.lineWidth = 13; ctx.beginPath(); ctx.moveTo(r0, 0); ctx.lineTo(r1, 0); ctx.stroke();
    const gr = ctx.createLinearGradient(0, -5, 0, 5); gr.addColorStop(0, '#ffe7a3'); gr.addColorStop(0.5, '#d9a441'); gr.addColorStop(1, '#8a5a1c');
    ctx.strokeStyle = gr; ctx.lineWidth = 8; ctx.stroke();
    // шестерня посередине: медленно вертится, при ошибке — рывком
    ctx.translate(L / 2, 0); ctx.rotate(this.time * 0.8 + a.id + jolt * 2);
    const R = 15, T = 8;
    ctx.beginPath();
    for (let i = 0; i < T * 2; i++) {
      const a0 = (i / (T * 2)) * Math.PI * 2, a1 = ((i + 1) / (T * 2)) * Math.PI * 2, rr = i % 2 ? R - 4 : R;
      ctx.lineTo(Math.cos(a0) * rr, Math.sin(a0) * rr); ctx.lineTo(Math.cos(a1) * rr, Math.sin(a1) * rr);
    }
    ctx.closePath(); ctx.fillStyle = '#d9a441'; ctx.fill(); ctx.strokeStyle = '#1a1020'; ctx.lineWidth = 3; ctx.stroke();
    ctx.beginPath(); ctx.arc(0, 0, 4.5, 0, Math.PI * 2); ctx.fillStyle = '#5a3a14'; ctx.fill();
    ctx.restore();
  }

  chainLinks() {   // [плоское, круглое] звено цепи
    const kk = Math.min(this.k, 1.6);
    if (this.linkSp && spOk(this.linkSp.kk, kk)) return this.linkSp.cv;
    const cv = [0, 1].map(round => {
      const el = document.createElement('canvas'); el.width = Math.ceil(LINK_W * kk); el.height = Math.ceil(LINK_H * kk);
      const c = el.getContext('2d'); c.scale(el.width / LINK_W, el.height / LINK_H); c.translate(LINK_W / 2, LINK_H / 2);
      c.strokeStyle = '#1a1020'; c.lineWidth = 6.5; c.beginPath(); c.ellipse(0, 0, 9, round ? 4.5 : 1.5, 0, 0, Math.PI * 2);
      c.stroke(); c.strokeStyle = round ? '#c9ced9' : '#9aa1b2'; c.lineWidth = 3; c.stroke();
      return el;
    });
    this.linkSp = { kk, cv };
    return cv;
  }
  drawChain(ctx, g, a, b, under = []) {
    const links = this.chainLinks();
    const p = this.screwScreenPos(g, a), q = this.screwScreenPos(g, b);
    const L = Math.hypot(q.x - p.x, q.y - p.y);
    const jolt = Math.max(a.wiggle || 0, b.wiggle || 0);
    const ph = this.time * 1.7 + a.id * 1.3;
    const sag = 10 + L * 0.12 + Math.sin(ph * 0.7) * 2, sw = Math.sin(ph) * (5 + L * 0.02) + Math.sin(this.time * 30) * jolt * 10;
    const cx = (p.x + q.x) / 2 + sw, cy = (p.y + q.y) / 2 + sag * 2;   // контрольная точка кривой Безье: середина провиса = sag
    const at = t => ({ x: (1 - t) * (1 - t) * p.x + 2 * t * (1 - t) * cx + t * t * q.x, y: (1 - t) * (1 - t) * p.y + 2 * t * (1 - t) * cy + t * t * q.y });
    // звенья раскладываются по длине кривой: от края шляпки одного винтика до края другого, без зазоров
    const N = 24, cum = [0], P = [p];   // 24 отрезков хватает (было 48)
    for (let i = 1; i <= N; i++) { const c = at(i / N); cum.push(cum[i - 1] + Math.hypot(c.x - P[i - 1].x, c.y - P[i - 1].y)); P.push(c); }
    const len = cum[N], s0 = HEAD_R * 0.55, s1 = len - HEAD_R * 0.55;
    const tAt = sl => { let i = 1; while (i < N && cum[i] < sl) i++; return (i - 1 + (sl - cum[i - 1]) / Math.max(1e-6, cum[i] - cum[i - 1])) / N; };
    // число звеньев — от длины без качания и с запасом на смену: раньше считалось по качающейся кривой, на границе прыгало ±1,
    // у всех звеньев менялось чередование плоское/круглое — цепь «щёлкала»
    const sag0 = 10 + L * 0.12, raw = (L + 8 * sag0 * sag0 / (3 * Math.max(L, 1)) - HEAD_R * 1.1) / 14;
    const key = a.id + ':' + b.id, prev = (this.chainN ||= new Map()).get(key);
    const n = prev !== undefined && Math.abs(raw - prev) < 0.9 ? prev : Math.max(2, Math.round(raw));
    this.chainN.set(key, n);
    ctx.save(); ctx.globalAlpha = g.blocker(a) || g.blocker(b) ? 0.45 : 0.95;
    // винтик на конце накрыт деталью — его ушко не рисуем (просвечивало поверх детали), звенья к нему гаснут: цепь уходит под деталь
    const hid = [!!g.blocker(a), !!g.blocker(b)], base = ctx.globalAlpha;
    for (const [k, e] of [p, q].entries()) {   // ушко на шляпке: за него цепь и держится
      if (hid[k]) continue;
      ctx.strokeStyle = '#1a1020'; ctx.lineWidth = 6; ctx.beginPath(); ctx.arc(e.x, e.y, HEAD_R * 0.55, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = '#c9ced9'; ctx.lineWidth = 2.5; ctx.stroke();
    }
    for (let i = 0; i <= n; i++) {
      const t = tAt(s0 + (s1 - s0) * i / n), c = at(t), d = at(Math.min(1, t + 0.01)), ang = Math.atan2(d.y - c.y, d.x - c.x);
      if (under.length) {   // здесь цепь уходит под деталь, что лежит между звеньями; проверка дорогая (контуры деталей), обновляется раз в 4 кадра
        const uk = key + '#' + i, uc = this.chainUnder || (this.chainUnder = new Map());
        let u = uc.get(uk);
        if (!u || this.fn - u.f >= 4) { u = { f: this.fn + (i % 4), v: under.some(p => plateDist(p, c.x - BX, c.y - BY) < 3) }; uc.set(uk, u); }
        if (u.v) continue;
      }
      let fa = 1;
      if (hid[0]) fa = Math.min(fa, Math.hypot(c.x - p.x, c.y - p.y) / 36 - 0.7);
      if (hid[1]) fa = Math.min(fa, Math.hypot(c.x - q.x, c.y - q.y) / 36 - 0.7);
      if (fa <= 0) continue;
      ctx.globalAlpha = base * Math.min(1, fa);
      // звено — готовая картинка (два варианта): раньше два stroke эллипса на каждое звено каждый кадр
      ctx.save(); ctx.translate(c.x, c.y); ctx.rotate(ang);
      ctx.drawImage(links[i % 2], -LINK_W / 2, -LINK_H / 2, LINK_W, LINK_H);
      ctx.restore();
    }
    ctx.restore();
  }
  // ореол доступного винтика: светлое кольцо, медленно дышит
  // винтик во льду: его не открутить, пока не снят ледяной винтик — шляпка под голубой коркой с гранями и инеем
  // таяние льда на детали: корка сжимается к середине и светлеет, трещинки гаснут, с нижнего края капает вода
  drawMelt(ctx, p, m) {
    const e = m * m * (3 - 2 * m);
    ctx.save(); this.platePath(ctx, p); ctx.clip();
    ctx.save(); ctx.scale(1 - 0.55 * e, 1 - 0.75 * e);
    ctx.globalAlpha = 1 - e; ctx.fillStyle = 'rgba(190,240,255,.5)'; this.platePath(ctx, p); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = 3;
    for (let i = -3; i <= 3; i++) { const x = i * p.w / 6; ctx.beginPath(); ctx.moveTo(x - 14, -p.h / 2); ctx.lineTo(x + 18, p.h / 2); ctx.stroke(); }
    ctx.restore();
    // мокрый блик сползает вниз
    const y = -p.h / 2 + p.h * e;
    const gr = ctx.createLinearGradient(0, y - 22, 0, y + 22);
    gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.5, `rgba(220,248,255,${0.55 * (1 - e)})`); gr.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.globalAlpha = 1; ctx.fillStyle = gr; ctx.fillRect(-p.w, y - 22, p.w * 2, 44);
    ctx.restore();
    if (m < 0.85 && Math.random() < 0.45) {
      const w = localToWorld(p, (Math.random() - 0.5) * p.w * 0.8, p.h * 0.42);
      this.parts.push({ type: 'drop', x: BX + w.x, y: BY + w.y, vx: 0, vy: 40, life: 0, max: 0.55, size: 2.5 + Math.random() * 3, color: '#a6e6ff' });
    }
  }
  // корка льда на винтике: 8 вариантов поворота — готовые картинки; искорка инея рисуется поверх
  iceCrustSprite(v) {
    const kk = Math.min(this.k, 2), key = v + '|' + kk, cache = this.crustCache || (this.crustCache = new Map());
    let sp = cache.get(key); if (sp) return sp;
    const R = HEAD_R + 7, half = R * 1.15, S = Math.ceil(half * 2 * kk), cv = document.createElement('canvas'); cv.width = cv.height = S;
    const ctx = cv.getContext('2d'); ctx.scale(kk, kk); ctx.translate(half, half); ctx.rotate(v * 0.7);
    ctx.fillStyle = 'rgba(190,238,255,.72)'; ctx.strokeStyle = '#f4fdff'; ctx.lineWidth = 3; ctx.lineJoin = 'round';
    ctx.beginPath(); for (let i = 0; i < 7; i++) { const a = i * Math.PI * 2 / 7, q = i % 2 ? 1.05 : 0.88; ctx.lineTo(Math.cos(a) * R * q, Math.sin(a) * R * q); } ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = 'rgba(110,190,230,.85)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(-R * 0.6, -R * 0.2); ctx.lineTo(-R * 0.05, R * 0.05); ctx.lineTo(R * 0.45, -R * 0.45); ctx.moveTo(-R * 0.05, R * 0.05); ctx.lineTo(R * 0.15, R * 0.65); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,.75)'; ctx.beginPath(); ctx.ellipse(-R * 0.35, -R * 0.45, R * 0.28, R * 0.1, -0.6, 0, Math.PI * 2); ctx.fill();
    cache.set(key, sp = { cv, half }); return sp;
  }
  drawIceCrust(ctx, x, y, id, k = 1) {
    const R = (HEAD_R + 7) * (0.35 + 0.65 * k), sp = this.iceCrustSprite(id & 7), sc = (0.35 + 0.65 * k), prev = ctx.globalAlpha;
    if (k < 1) ctx.globalAlpha = prev * k;
    ctx.drawImage(sp.cv, x - sp.half * sc, y - sp.half * sc, sp.half * 2 * sc, sp.half * 2 * sc);
    const tw = 0.5 + 0.5 * Math.sin(this.time * 3 + id);   // искорка инея
    drawIcon(ctx, 'spark', x + R * 0.55, y - R * 0.55, 15, `rgba(255,255,255,${tw})`);
    ctx.globalAlpha = prev;
  }
  glowRing() {
    const kk = Math.min(this.k, 2); if (this.glowRingSp && spOk(this.glowRingSp.kk, kk)) return this.glowRingSp;
    const R = HEAD_R, S = Math.ceil(R * 4.6 * kk), cv = document.createElement('canvas'); cv.width = cv.height = S;
    const c = cv.getContext('2d'); c.scale(kk, kk); c.translate(R * 2.3, R * 2.3);
    const gl = c.createRadialGradient(0, 0, R, 0, 0, R * 2.3); gl.addColorStop(0, 'rgba(120,225,255,.85)'); gl.addColorStop(1, 'rgba(120,225,255,0)');
    c.fillStyle = gl; c.beginPath(); c.arc(0, 0, R * 2.3, 0, Math.PI * 2); c.arc(0, 0, R, 0, Math.PI * 2, true); c.fill();
    return (this.glowRingSp = { cv, kk });
  }
  // значок поверх винтика (ржавчина, лёд, номер звена): рисуется один раз — текст, эмодзи и контуры на каждом кадре на Android дороги
  putBadge(ctx, key, r, x, y, draw) {
    const kk = Math.min(this.k, 1.6), m = (this.badges ||= new Map());
    let b = m.get(key);
    if (!(b && spOk(b.kk, kk))) {
      const cv = document.createElement('canvas'); cv.width = cv.height = Math.ceil(2 * r * kk);
      const c = cv.getContext('2d'); c.scale(cv.width / (2 * r), cv.height / (2 * r)); c.translate(r, r); draw(c);
      m.set(key, b = { cv, kk });
    }
    ctx.drawImage(b.cv, x - r, y - r, 2 * r, 2 * r);
  }
  // ручка двери в покое (u = 0): рисуется один раз, приглушение гл.2–5 — фильтром внутри картинки, а не на каждом кадре
  handleSprite(th) {
    const kk = Math.min(this.k, 1.6), key = this.handle + '|' + this.ch, h = this.handleSp;
    if (h && h.key === key && spOk(h.kk, kk)) return h.cv;
    const cv = document.createElement('canvas'); cv.width = cv.height = Math.ceil(2 * HANDLE_R * kk);
    this.handleTo(cv, kk, th, 0);
    this.handleSp = { cv, kk, key };
    return cv;
  }
  handleLive(th, u) {   // кадр открывания: один холст на всё открывание
    const kk = Math.min(this.k, 1.6), S = Math.ceil(2 * HANDLE_R * kk);
    let cv = this.handleLv; if (!cv || cv.width !== S) { cv = this.handleLv = document.createElement('canvas'); cv.width = cv.height = S; }
    this.handleTo(cv, kk, th, u);
    return cv;
  }
  // ручка в холст; гл.2–5 в покое приглушены (#64) — тёмная дымка только поверх самой ручки (source-atop), при открывании сходит
  handleTo(cv, kk, th, u) {
    const c = cv.getContext('2d'); c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, cv.width, cv.height);
    c.scale(kk, kk); c.translate(HANDLE_R, HANDLE_R);
    drawDoorHandle(c, this.handle, th, u, this.time);
    const k = this.handle > 0 ? 1 - u : 0;
    if (k > 0) { c.setTransform(1, 0, 0, 1, 0, 0); c.globalCompositeOperation = 'source-atop'; c.fillStyle = `rgba(38,32,46,${0.5 * k})`; c.fillRect(0, 0, cv.width, cv.height); c.globalCompositeOperation = 'source-over'; }
  }
  drawGlow(ctx, x, y, id) {
    const k = 0.5 + 0.5 * Math.sin(this.time * 3 + id);
    ctx.save();
    ctx.fillStyle = `rgba(255,250,220,${0.22 + 0.16 * k})`;
    ctx.beginPath(); ctx.arc(x, y, HEAD_R + 7 + 2 * k, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  // тусклый винтик непрозрачный: спрайт смешан с цветом детали под ним, а не просвечивает её (BUGS 34+)
  fadedSprite(ci, fade, alpha) {
    const key = ci + fade + alpha, cache = this.fadeCache || (this.fadeCache = new Map());
    let sp = cache.get(key);
    if (!sp) {
      const src = this.sprites[ci], cv = document.createElement('canvas');
      cv.width = src.cv.width; cv.height = src.cv.height;
      const c = cv.getContext('2d');
      c.drawImage(src.cv, 0, 0);
      c.globalCompositeOperation = 'source-atop'; c.globalAlpha = 1 - alpha; c.fillStyle = fade; c.fillRect(0, 0, cv.width, cv.height);
      sp = { ...src, cv }; cache.set(key, sp);
    }
    return sp;
  }
  // радужный супер-снаряд: переливается по цветам радуги, вокруг — цветной ореол и вращающееся кольцо-спектр
  drawSuperScrew(ctx, x, y, ang, scale = 1, lift = 0, seed = 0) {
    const RB = [0, 5, 2, 3, 6, 1, 4, 7], t = this.time * 7 + seed;
    const r = HEAD_R * scale;
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    const gl = ctx.createRadialGradient(x, y, r * 0.4, x, y, r * 2.1);
    gl.addColorStop(0, hexA(SCREW_COLORS[RB[Math.floor(t) % 8]], 0.7)); gl.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(x, y, r * 2.1, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    this.drawScrew(ctx, RB[Math.floor(t) % 8], x, y, ang, scale, lift);
    // поверх шляпки — полупрозрачный следующий цвет: переход плавный, а не скачками
    ctx.save(); ctx.globalAlpha = t % 1; this.drawScrew(ctx, RB[(Math.floor(t) + 1) % 8], x, y, ang, scale, 0); ctx.restore();
    ctx.save(); ctx.lineWidth = 4 * scale;
    for (let i = 0; i < 8; i++) {
      const a0 = this.time * 4 + seed + i / 8 * Math.PI * 2;
      ctx.strokeStyle = SCREW_COLORS[RB[i]]; ctx.beginPath(); ctx.arc(x, y, r + 7 * scale, a0, a0 + Math.PI / 4 + 0.02); ctx.stroke();
    }
    ctx.restore();
  }
  drawScrew(ctx, ci, x, y, ang, scale = 1, lift = 0, alpha = 1, fade = null) {
    let sp = this.sprites[ci];
    const faded = fade && alpha < 1;
    if (faded) sp = this.fadedSprite(ci, fade, alpha);
    const sh = 3 + lift * 8;
    ctx.globalAlpha = alpha * 0.32;
    ctx.fillStyle = '#2a1036';
    ctx.beginPath(); ctx.arc(x + sh * 0.6, y + sh, HEAD_R * scale, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = faded ? 1 : alpha;
    ctx.save(); ctx.translate(x, y); ctx.rotate(ang); ctx.scale(scale, scale);
    ctx.drawImage(sp.cv, -sp.size, -sp.size, sp.size * 2, sp.size * 2);
    if (ci === 8 && !faded && alpha >= 0.99) {   // бесцветный (только активный, у закрытых деталью — без обводки): светлый контур и тёмная кайма — читается на деталях и тягах (пользователь 11-11)
      ctx.beginPath(); ctx.arc(0, 0, HEAD_R + 3, 0, Math.PI * 2); ctx.lineWidth = 5; ctx.strokeStyle = '#2a1036'; ctx.stroke();
      ctx.beginPath(); ctx.arc(0, 0, HEAD_R + 1.5, 0, Math.PI * 2); ctx.lineWidth = 3; ctx.strokeStyle = '#f4f7ff'; ctx.stroke();
    }
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  drawBoxes(ctx, g) {
    // шестерни капсул крутятся тем быстрее, чем больше в капсуле винтиков (0 — стоят, 1 — понемногу, 2 — быстрее, 3 — быстро)
    const dt = Math.min(0.1, Math.max(0, this.time - (this.boxT ?? this.time)));
    this.boxT = this.time; this.boxRot = this.boxRot || [0, 0];
    for (let i = 0; i < 2; i++) {
      const b = g.boxes[i];
      const { x: cx, y: cy } = boxPos(i);
      if (b && this.boxHint === i) {   // обучение: капсула, которую надо заполнить, — пульсирующая светлая рамка
        const k = 0.5 + 0.5 * Math.sin(this.time * 6), pad = 10 + 6 * k;
        ctx.save(); ctx.lineWidth = 6; ctx.strokeStyle = `rgba(255,246,170,${0.55 + 0.45 * k})`; ctx.shadowColor = '#fff6a0'; ctx.shadowBlur = this.lite ? 0 : 18;
        rr(ctx, cx - BOX_W / 2 - pad, cy - BOX_H / 2 - pad, BOX_W + pad * 2, BOX_H + pad * 2, 28); ctx.stroke(); ctx.restore();
      }
      if (!b) {
        ctx.setLineDash([10, 8]); ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(255,255,255,.2)';
        rr(ctx, cx - BOX_W / 2, cy - BOX_H / 2, BOX_W, BOX_H, 22); ctx.stroke(); ctx.setLineDash([]);
        continue;
      }
      const st = this.boxState(i, b), c = SC[b.color];
      ctx.save(); ctx.globalAlpha = st.alpha; ctx.translate(st.x, st.y); ctx.scale(st.scale, st.scale);
      const w = BOX_W, h = BOX_H;
      // коробка — плоская яркая планка, под гнёздами — зубчатая передача как в лотке (#78), шестерни в цвет коробки
      ctx.fillStyle = 'rgba(40,10,60,.22)'; rr(ctx, -w / 2 + 4, -h / 2 + 8, w, h, 22); ctx.fill();
      ctx.fillStyle = c.base; rr(ctx, -w / 2, -h / 2, w, h, 22); ctx.fill();   // плоская яркая заливка: без блика, заклёпок и объёма (пользователь)
      ctx.lineWidth = 3; ctx.strokeStyle = INK; ctx.stroke();
      const loaded = b.reserved.filter(id => g.screws[id].state === 'box' || g.screws[id].state === 'done').length;
      this.boxRot[i] += [0, 0.6, 1.5, 4][Math.min(3, loaded)] * dt;
      const gr = 78 / 1.82;   // вершины зубьев соседа доходят до впадин — зацепление, как в лотке
      for (let s = 0; s < 3; s++) {
        const hx = (s - 1) * 78, hy = 1, rot = (s % 2 ? -1 : 1) * this.boxRot[i];   // соседи крутятся навстречу
        ctx.fillStyle = c.light; gear(ctx, hx, hy, gr, 12, rot); ctx.fill('evenodd');
        ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.stroke();
        ctx.fillStyle = c.dark; ctx.beginPath(); ctx.arc(hx, hy, HEAD_R + 1, 0, Math.PI * 2); ctx.fill();   // гнездо в цвет коробки (чёрное не говорило, какой цвет нужен)
        ctx.strokeStyle = 'rgba(255,255,255,.18)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(hx, hy, HEAD_R - 6, Math.PI * 0.15, Math.PI * 1.85); ctx.stroke();
        ctx.save(); ctx.translate(hx, hy); symbol(ctx, b.color, 10); ctx.fillStyle = 'rgba(255,255,255,.8)'; ctx.fill(); ctx.restore();
      }
      ctx.restore();
      for (const id of b.reserved) {
        const s = g.screws[id];
        if (s.state !== 'box' && s.state !== 'done') continue;
        const p = this.boxSlot(i, b, s.to.slot);
        this.drawScrew(ctx, s.color, p.x, p.y, s.decor, st.scale, 0, st.alpha);
      }
      if (st.lid > 0) {
        ctx.save(); ctx.globalAlpha = st.alpha; ctx.translate(st.x, st.y); ctx.scale(st.scale, st.scale);
        const lh = h * st.lid;
        ctx.fillStyle = c.base; rr(ctx, -w / 2, -h / 2, w, lh, 22); ctx.fill();
        ctx.lineWidth = 3; ctx.strokeStyle = INK; ctx.stroke();
        if (st.lid >= 1) {
          ctx.strokeStyle = '#fff'; ctx.lineWidth = 9; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
          ctx.beginPath(); ctx.moveTo(-22, 0); ctx.lineTo(-6, 16); ctx.lineTo(26, -16); ctx.stroke();
        }
        ctx.restore();
      }
    }
  }

  platePath(ctx, p) {
    ctx.beginPath();
    for (const q of p.parts || [{ x: 0, y: 0, w: p.w, h: p.h, r: p.r, a: 0 }]) {
      if (q.poly) { polySub(ctx, q.poly, 12); continue; }
      ctx.save(); ctx.translate(q.x, q.y); ctx.rotate(q.a || 0);
      rrSub(ctx, -q.w / 2, -q.h / 2, q.w, q.h, q.r);
      ctx.restore();
    }
  }
  eachPart(ctx, p, fn) {
    for (const q of p.parts || [{ x: 0, y: 0, w: p.w, h: p.h, r: p.r, a: 0 }]) {
      if (q.poly) continue;
      ctx.save(); ctx.translate(q.x, q.y); ctx.rotate(q.a || 0); fn(q); ctx.restore();
    }
  }

  // Бой: поле растягивается вниз до низа кадра — вместе с решёткой клетки, что уезжает вниз (0,45–1,3 с появления).
  // Внизу рогатка и кнопки способностей, место водить пальцем; на дверях растяжки нет
  fightExt(g) {
    if (!g || g.phase !== 'boss' || !g.fight) return 0;
    const E = this.fightExtMax(), k = Math.max(0, Math.min(1, (INTRO_T - g.fight.introT - 0.45) / 0.85));
    return E * k * k * (3 - 2 * k);
  }
  // не ниже, чем на кадре 1280: на высоком телефоне поле тянулось до низа экрана, и рогатка «висела» над пустым полом (пользователь 11-28)
  fightExtMax() { return Math.max(0, Math.min(FH, FH0 + LAY.board) - BY - BOARD_H - 30); }   // на сколько дорисована вниз дверь главы за клеткой (main → makeCageBack)
  drawBoard(ctx, g) {
    // рама двери: тёмный металл с заклёпками и светящимся контуром
    const th = THEMES[this.ch], ext = this.ext = this.fightExt(g), H = BOARD_H + ext;
    if (this.glOn) {   // основа доски уже на WebGL-слое (backGL): здесь только живое поверх картинки
      ctx.save(); rr(ctx, BX, BY, BOARD_W, H, 18); ctx.clip();
      if (this.picture && !this.picture.fight && this.picture.cage) drawCageFront(ctx, this.picture, BX, BY, BOARD_W, BOARD_H, this.time);
      else if (this.picture && !this.picture.fight && this.picture.portal) this.portalFx(ctx, BX, BY, BOARD_W, BOARD_H);
    } else {
    ctx.fillStyle = 'rgba(0,0,0,.45)'; rr(ctx, BX - 14, BY - 6, BOARD_W + 28, H + 26, 28); ctx.fill();
    ctx.fillStyle = '#2b2530'; rr(ctx, BX - 14, BY - 14, BOARD_W + 28, H + 28, 28); ctx.fill();
    ctx.strokeStyle = hexA(th.glow, 0.55 + 0.25 * Math.sin(this.time * 2)); ctx.lineWidth = 3; ctx.stroke();
    ctx.fillStyle = '#5a5060';
    for (let i = 0; i < 8; i++) { const x = BX + 20 + i * (BOARD_W - 40) / 7; ctx.beginPath(); ctx.arc(x, BY - 7, 3.5, 0, Math.PI * 2); ctx.arc(x, BY + H + 7, 3.5, 0, Math.PI * 2); ctx.fill(); }
    ctx.save();
    rr(ctx, BX, BY, BOARD_W, H, 18); ctx.clip();
    if (this.picture && this.picture.fight) { const pic = this.picture, sy = 40 * pic.width / BOARD_W; ctx.drawImage(pic, 0, sy, pic.width, Math.min(pic.height - sy, pic.width * H / BOARD_W), BX, BY, BOARD_W, H); }   // задник боя на всю высоту, приподнят на 40 (пользователь); на самом высоком кадре низ чуть тянется
    else if (ext > 0 && this.picture) {   // фон боя ниже картинки: пока растянутая нижняя полоса, притушенная (фон дорисуют отдельно — пользователь)
      const pic = this.picture, ph = pic.height, pw = pic.width;
      ctx.drawImage(pic, 0, ph * 0.96, pw, ph * 0.04, BX, BY + BOARD_H - 2, BOARD_W, ext + 2);
      const fg = ctx.createLinearGradient(0, BY + BOARD_H - 40, 0, BY + H);
      fg.addColorStop(0, 'rgba(14,6,24,0)'); fg.addColorStop(0.3, 'rgba(14,6,24,.45)'); fg.addColorStop(1, 'rgba(14,6,24,.8)');
      ctx.fillStyle = fg; ctx.fillRect(BX, BY + BOARD_H - 40, BOARD_W, ext + 40);
    }
    if (this.picture && this.picture.fight) { /* уже нарисован выше */ }
    else if (this.picture && this.picture.cage) drawCageLive(ctx, this.picture, BX, BY, BOARD_W, BOARD_H, this.time);   // босс за решёткой шевелится
    else if (this.picture) { ctx.drawImage(this.picture, BX, BY, BOARD_W, BOARD_H); if (this.picture.portal) this.portalFx(ctx, BX, BY, BOARD_W, BOARD_H); }
    else { ctx.fillStyle = '#111'; ctx.fillRect(BX, BY, BOARD_W, BOARD_H); }
    if (g.phase === 'boss' && this.winT < 0) {   // бой: фон притушен и с виньеткой — босс не сливается с деталями окружения
      ctx.fillStyle = 'rgba(14,6,24,.34)'; ctx.fillRect(BX, BY, BOARD_W, H);   // было .44 и .7 — пользователь: на 10% светлее
      const vg = ctx.createRadialGradient(BX + BOARD_W / 2, BY + BOARD_H * 0.4, BOARD_W * 0.25, BX + BOARD_W / 2, BY + BOARD_H * 0.45, BOARD_W * 0.85);
      vg.addColorStop(0, 'rgba(14,6,24,0)'); vg.addColorStop(1, 'rgba(14,6,24,.6)');
      ctx.fillStyle = vg; ctx.fillRect(BX, BY, BOARD_W, H);
    }
    }
    // живая ручка двери: в финале её анимирует ход открывания
    if (this.handle >= 0 && this.winT < 0) {
      const u = g.phase === 'turning' ? Math.min(1, g.turnT / WHEEL_T) : 0;
      // в покое — готовая картинка; при открывании — тот же способ во вспомогательный холст каждый кадр (ctx.filter давал рывки и фризы на телефонах)
      const sp = u === 0 ? this.handleSprite(th) : this.handleLive(th, u), R = HANDLE_R;
      ctx.drawImage(sp, BX + BOARD_W / 2 - R, BY + BOARD_H / 2 - R, 2 * R, 2 * R);
    }
    // живое кольцо портала — только когда дверь открывается: плавно проступает (в игре и в бою пунктир путался с деталями и траекториями)
    const ring = g.phase === 'turning' ? Math.min(1, g.turnT / 0.36) : 0;
    if (ring > 0) { ctx.save(); ctx.translate(BX + BOARD_W / 2, BY + BOARD_H / 2); ctx.rotate(this.time * 0.4);
    ctx.strokeStyle = hexA(th.glow2, 0.5 * ring); ctx.lineWidth = 4; ctx.setLineDash([18, 14]);
    ctx.beginPath(); ctx.arc(0, 0, 250, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
    ctx.restore(); }
    ctx.restore();

    const live = g.plates.filter(p => p.state === 'fixed' || p.state === 'pend').sort((a, b) => a.z - b.z);
    const byPlate = new Map();
    for (const s of g.screws) if (s.state === 'in') { if (!byPlate.has(s.plate)) byPlate.set(s.plate, []); byPlate.get(s.plate).push(s); }
    // цепь — сразу после верхней из двух деталей, которые она связывает (детали выше её закрывают)
    const rank = new Map(live.map((p, i) => [p.id, i])), chains = new Map();
    for (const s of g.screws) if (s.type === 'chain' && s.state === 'in' && s.chainPrev >= 0 && g.screws[s.chainPrev].state === 'in') {
      const a = g.screws[s.chainPrev], ra = rank.get(a.plate) ?? -1, rs = rank.get(s.plate) ?? -1, top = ra > rs ? a.plate : s.plate;
      // нижнее звено накрыто деталями — к нему цепь уходит под них; оба звена видны — цепь висит поверх всего
      const low = ra > rs ? s : a;
      if (!chains.has(top)) chains.set(top, []); chains.get(top).push([a, s, g.blockers(low).filter(p => p.id !== top)]);
    }
    // сцепленная пара — тяга с шестернёй, тоже после верхней из двух деталей
    const pairs = new Map();
    for (const s of g.screws) if (s.state === 'in' && s.mate > s.id && g.screws[s.mate].state === 'in') {
      const m = g.screws[s.mate], top = (rank.get(m.plate) ?? -1) > (rank.get(s.plate) ?? -1) ? m.plate : s.plate;
      if (!pairs.has(top)) pairs.set(top, []); pairs.get(top).push([s, m]);
    }
    // падающие — на своём слое (пользователь 11-03: нижняя деталь, выскользнувшая из-под верхних, прыгала поверх них);
    // выше всех оставшихся — чуть ближе к зрителю, как раньше
    const falling = g.plates.filter(p => p.state === 'fall' || p.state === 'slide').sort((a, b) => a.z - b.z);
    let fi = 0;
    for (const p of live) {
      for (; fi < falling.length && falling[fi].z < p.z; fi++) this.drawPlate(ctx, falling[fi], [], g);
      this.drawPlate(ctx, p, byPlate.get(p.id) || [], g);
      for (const [a, s, u] of chains.get(p.id) || []) this.drawChain(ctx, g, a, s, u);
      for (const [a, s] of pairs.get(p.id) || []) this.drawPair(ctx, g, a, s);
    }
    for (; fi < falling.length; fi++) { const p = falling[fi]; this.drawPlate(ctx, p, [], g, 1 + Math.min(0.15, p.fallT * 0.2)); }
    // рентген: винтики под пластинами видны контуром
    if (this.xrayT > 0) {
      const a = Math.min(1, this.xrayT);
      for (const s of g.screws) {
        if (s.state !== 'in' || !g.blocker(s)) continue;
        const w = g.screwPos(s);
        ctx.globalAlpha = a * 0.85;
        ctx.strokeStyle = SCREW_COLORS[s.color]; ctx.lineWidth = 4; ctx.setLineDash([6, 4]);
        ctx.beginPath(); ctx.arc(BX + w.x, BY + w.y, HEAD_R - 2, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
        ctx.globalAlpha = a * 0.4; ctx.fillStyle = SCREW_COLORS[s.color]; ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
  }

  // ---- кэш деталей: тело детали (контур, рамка, блик, рифление, засовы, дыры) рисуется один раз в картинку ----
  // Раньше каждый кадр для каждой детали заново строились контуры (у деталей генератора — сотни вершин с arcTo), клипы и десятки линий рифления:
  // на телефоне при большом числе деталей это главный тормоз (пользователь 11-07).
  warmPlates(g) {
    if (!this.k || !this.PC) return;
    for (const p of g.plates) try { this.plateSprite(p, p.kind === 'tile' ? this.TC[p.color % this.TC.length] : p.kind === 'latch' ? LATCH : this.PC[p.color % this.PC.length]); } catch (e) {}
  }
  plateSprite(p, pal) {
    const sk = Math.min(this.k, 1.5);
    let sp = this.plateCache.get(p);
    if (sp && spOk(sp.sk, sk)) return sp;
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    const add = (x, y) => { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); };
    for (const q of p.parts || [{ x: 0, y: 0, w: p.w, h: p.h, a: 0 }]) {
      if (q.poly) { for (const v of q.poly) add(v[0], v[1]); continue; }
      const ca = Math.cos(q.a || 0), sa = Math.sin(q.a || 0);
      for (const [dx, dy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const lx = dx * q.w / 2, ly = dy * q.h / 2; add(q.x + lx * ca - ly * sa, q.y + lx * sa + ly * ca); }
    }
    const M = 46; x0 -= M; y0 -= M; x1 += M; y1 += M;
    const w = x1 - x0, h = y1 - y0, s = Math.max(0.6, Math.min(sk, Math.sqrt(4.5e6 / (w * h))));
    const mk = (sc, paint) => { const cv = document.createElement('canvas'); cv.width = Math.ceil(w * sc); cv.height = Math.ceil(h * sc); const cx = cv.getContext('2d'); cx.scale(cv.width / w, cv.height / h); cx.translate(-x0, -y0); paint(cx); return cv; };
    sp = {
      sk, x0, y0, w, h,
      cv: mk(s, ctx => this.paintPlateBody(ctx, p, pal)),
      sh: mk(Math.min(s, 0.6), ctx => { this.platePath(ctx, p); ctx.fillStyle = 'rgba(40,10,60,.24)'; ctx.fill(); }),   // тень — силуэт, сдвинутый по миру на (5, 9)
    };
    this.plateCache.set(p, sp);
    return sp;
  }
  plateIce(p, sp) {
    if (sp.ice) return sp.ice;
    const sc = Math.min(sp.sk, 1), cv = document.createElement('canvas'); cv.width = Math.ceil(sp.w * sc); cv.height = Math.ceil(sp.h * sc);
    const cx = cv.getContext('2d'); cx.scale(cv.width / sp.w, cv.height / sp.h); cx.translate(-sp.x0, -sp.y0);
    cx.save(); this.platePath(cx, p); cx.clip();
    cx.fillStyle = 'rgba(190,240,255,.45)'; this.platePath(cx, p); cx.fill();
    cx.strokeStyle = 'rgba(255,255,255,.55)'; cx.lineWidth = 3;
    for (let i = -3; i <= 3; i++) { const x = i * p.w / 6; cx.beginPath(); cx.moveTo(x - 14, -p.h / 2); cx.lineTo(x + 18, p.h / 2); cx.stroke(); }
    cx.restore();
    cx.strokeStyle = 'rgba(200,245,255,.9)'; cx.lineWidth = 4; this.platePath(cx, p); cx.stroke();
    return (sp.ice = cv);
  }
  paintPlateBody(ctx, p, pal) {
    ctx.save();
    this.platePath(ctx, p);
    ctx.lineWidth = 7; ctx.strokeStyle = pal.dark; ctx.lineJoin = 'round'; ctx.stroke();
    ctx.fillStyle = pal.base; ctx.fill();
    if (p.kind === 'tile') {
      // рамка панели — ровно в 9,6 от края по всему контуру: тёмная полоса 13,6 внутрь, сверху её закрывает цвет детали на 9,6
      ctx.save(); ctx.clip(); ctx.lineJoin = 'round';
      ctx.strokeStyle = 'rgba(0,0,0,.32)'; ctx.lineWidth = 27.2; ctx.stroke();
      ctx.strokeStyle = pal.base; ctx.lineWidth = 19.2; ctx.stroke();
      ctx.restore();
    }
    if (p.kind === 'tile' && this.tileRim) { ctx.strokeStyle = hexA(this.tileRim, 0.75); ctx.lineWidth = 3; ctx.stroke(); }
    // блик
    ctx.save(); this.platePath(ctx, p); ctx.clip();
    ctx.fillStyle = 'rgba(255,255,255,.35)';
    this.eachPart(ctx, p, q => { rr(ctx, -q.w / 2 + 8, -q.h / 2 + 6, q.w - 16, Math.min(14, q.h * 0.18), 7); ctx.fill(); });
    if (p.kind === 'tile') {
      // панель двери: рифление (рамка нарисована выше, до блика)
      if (p.shape === 'hatch') {
        ctx.fillStyle = 'rgba(0,0,0,.25)';
        for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; ctx.beginPath(); ctx.arc(Math.cos(a) * (p.w / 2 - 14), Math.sin(a) * (p.w / 2 - 14), 4, 0, Math.PI * 2); ctx.fill(); }
      } else if (p.shape === 'arch' || p.shape === 'panel') {
        ctx.fillStyle = 'rgba(0,0,0,.35)';
        ctx.beginPath(); ctx.arc(0, p.h * 0.12, 9, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.moveTo(-5, p.h * 0.12); ctx.lineTo(5, p.h * 0.12); ctx.lineTo(3, p.h * 0.12 + 22); ctx.lineTo(-3, p.h * 0.12 + 22); ctx.closePath(); ctx.fill();
      }
      ctx.strokeStyle = 'rgba(255,255,255,.07)'; ctx.lineWidth = 2;
      for (let y = -p.h / 2 + 30; y < p.h / 2 - 20; y += 14) { ctx.beginPath(); ctx.moveTo(-p.w / 2 + 24, y); ctx.lineTo(p.w / 2 - 24, y); ctx.stroke(); }
    } else {
      ctx.strokeStyle = 'rgba(0,0,0,.18)'; ctx.lineWidth = 2;
      this.eachPart(ctx, p, q => { const L = Math.max(q.w, q.h), T = Math.min(q.w, q.h); if (L - T < 20) return; ctx.save(); if (q.h > q.w) ctx.rotate(Math.PI / 2); ctx.beginPath(); ctx.moveTo(-L / 2 + T / 2, T * 0.22); ctx.lineTo(L / 2 - T / 2, T * 0.22); ctx.stroke(); ctx.restore(); });
    }
    if (p.kind === 'latch') {   // засов: полосы опасности на концах и стрелки
      for (const sx of [-1, 1]) {
        ctx.save(); ctx.beginPath(); ctx.rect(sx > 0 ? p.w / 2 - 56 : -p.w / 2, -p.h / 2, 56, p.h); ctx.clip();
        ctx.fillStyle = '#ffc21a'; ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        ctx.fillStyle = '#1a1020'; for (let x = -p.w / 2 - 40; x < p.w / 2; x += 26) { ctx.beginPath(); ctx.moveTo(x, p.h / 2); ctx.lineTo(x + 13, p.h / 2); ctx.lineTo(x + 43, -p.h / 2); ctx.lineTo(x + 30, -p.h / 2); ctx.closePath(); ctx.fill(); }
        ctx.restore();
      }
      ctx.fillStyle = 'rgba(0,0,0,.3)';
      for (const sx of [-1, 1]) { ctx.beginPath(); ctx.moveTo(sx * 110, -12); ctx.lineTo(sx * 140, 0); ctx.lineTo(sx * 110, 12); ctx.closePath(); ctx.fill(); }
    }
    ctx.restore();
    // ригели: тонкие стальные штыри выходят из края засова в створку, которую он держит (уезжают вместе с ним)
    for (const c of p.claws || []) {
      const k = c.side;
      ctx.save(); ctx.translate(c.lx, k * p.h / 2);
      ctx.fillStyle = '#4a4458'; ctx.strokeStyle = '#1a1020'; ctx.lineWidth = 2.5;
      rr(ctx, -6, k > 0 ? -4 : -18, 12, 22, 6); ctx.fill(); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.fillRect(-3, k > 0 ? 0 : -14, 2.5, 12);
      ctx.restore();
    }
    for (const h of p.holes) {
      ctx.fillStyle = 'rgba(50,20,70,.4)'; ctx.beginPath(); ctx.arc(h.lx, h.ly, HEAD_R * 0.72, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = pal.light; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(h.lx, h.ly + 1, HEAD_R * 0.72, 0.2, Math.PI - 0.2); ctx.stroke();
    }
    ctx.restore();
  }
  drawPlateScrews(ctx, p, screws, g, pal, wig, melt) {
    for (const s of screws) {
      const w = localToWorld(p, s.lx, s.ly);
      const sw = s.wiggle > 0 ? Math.sin(this.time * 70) * s.wiggle * 0.35 : 0;
      // глава 1 (засовы держат створки): зажатые винтики тусклые, доступные — ярче, с мягким ореолом
      const lr = s.state === 'in' ? g.lockReason(s) : null;
      const held = (g.hold && lr === 'latch') || lr === 'chain' || lr === 'pair', iced = lr === 'ice';   // звено цепи не по очереди — тусклое, как зажатое
      // ореол — только у винтиков, которые лягут в верхнюю капсулу своего цвета (пользователь 11-03); остальные без него
      if (g.hold && !lr && s.state === 'in' && !g.blocker(s) && g.findBoxFor(s.color) >= 0) this.drawGlow(ctx, BX + w.x + wig, BY + w.y, s.id);
      this.drawScrew(ctx, s.color, BX + w.x + wig, BY + w.y, p.angle + s.decor + sw, 1, 0, held ? 0.4 : iced ? 0.7 : 1, pal.base);
      // во льду и под засовом эффекты типа (ржавчина, счётчик) бледные, лёд — поверх: не спорят с тем, куда жать сейчас
      if (s.type !== 'normal') { if (iced || held) ctx.globalAlpha = 0.35; this.drawScrewFx(ctx, s, BX + w.x + wig, BY + w.y, g); ctx.globalAlpha = 1; }
      if (iced) this.drawIceCrust(ctx, BX + w.x + wig, BY + w.y, s.id);
      else if (melt >= 0 && s.state === 'in') this.drawIceCrust(ctx, BX + w.x + wig, BY + w.y, s.id, 1 - melt);
    }
  }

  // деталь: тело — из кэша; лёд и таяние (редкие) рисуются по-старому
  // стекло: голубоватая полупрозрачная заливка, блики наискось и светлая кромка (в координатах детали)
  glassOver(ctx, p) {
    ctx.save(); this.platePath(ctx, p); ctx.clip();
    ctx.fillStyle = 'rgba(190,235,255,0.38)'; ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 7;
    const L = Math.max(p.w, p.h);
    for (const o of [-0.3, -0.1, 0.25]) { ctx.beginPath(); ctx.moveTo(o * L - 40, -L / 2); ctx.lineTo(o * L + 40 - L * 0.3, L / 2); ctx.stroke(); ctx.lineWidth = 3; }
    ctx.restore();
    ctx.save(); this.platePath(ctx, p); ctx.strokeStyle = 'rgba(220,250,255,0.9)'; ctx.lineWidth = 4; ctx.stroke(); ctx.restore();
  }
  drawPlate(ctx, p, screws, g, scale = 1) {
    if (p.glass && p.state === 'fall') return;   // стекло разбилось при падении — вместо детали осколки
    const icy = p.frost.length && p.frost.some(id => g.screws[id].state === 'in');
    if (!icy && this.melts && this.melts.has(p)) return this.drawPlateSlow(ctx, p, screws, g, scale);   // идёт таяние — по-старому (редко и недолго)
    const wig = p.wiggle > 0 ? Math.sin(this.time * 60) * p.wiggle * 4 : 0;
    const pal = p.kind === 'tile' ? this.TC[p.color % this.TC.length] : p.kind === 'latch' ? LATCH : this.PC[p.color % this.PC.length];
    const ghostA = p.ghost > 0 ? (p.ghost < 2 && Math.sin(this.time * 18) > 0 ? 0.6 : 0.22) : 1;
    if (ghostA < 1) ctx.globalAlpha = ghostA;
    // картинки деталей строятся не все сразу (на старте уровня это давало просадку FPS): за кадр — в пределах ~3 мс, остальные детали в этот кадр рисуются по-старому
    const have = this.plateCache.get(p);
    if (!(have && spOk(have.sk, Math.min(this.k, 1.5))) && this.built > 0 && performance.now() - this.frameT0 > 3) { ctx.globalAlpha = 1; return this.drawPlateSlow(ctx, p, screws, g, scale); }
    const sp = this.plateSprite(p, pal); if (!have) this.built++;
    ctx.save(); ctx.translate(BX + p.x + wig + 5, BY + p.y + 9); ctx.rotate(p.angle); ctx.scale(scale, scale); ctx.drawImage(sp.sh, sp.x0, sp.y0, sp.w, sp.h); ctx.restore();
    ctx.save(); ctx.translate(BX + p.x + wig, BY + p.y); ctx.rotate(p.angle); ctx.scale(scale, scale); if (p.glass) { const ga = ctx.globalAlpha; ctx.globalAlpha = ga * 0.3; ctx.drawImage(sp.cv, sp.x0, sp.y0, sp.w, sp.h); ctx.globalAlpha = ga; this.glassOver(ctx, p); } else ctx.drawImage(sp.cv, sp.x0, sp.y0, sp.w, sp.h);
    if (icy) ctx.drawImage(this.plateIce(p, sp), sp.x0, sp.y0, sp.w, sp.h);   // ледяная корка — тоже готовая картинка
    if (p.ghost > 0) { ctx.save(); ctx.strokeStyle = '#9ff3ff'; ctx.lineWidth = 3; ctx.setLineDash([10, 7]); ctx.lineDashOffset = -this.time * 40; this.platePath(ctx, p); ctx.save(); ctx.lineWidth = 11; ctx.globalAlpha *= 0.28; ctx.stroke(); ctx.restore(); ctx.stroke(); ctx.restore(); }
    else if (this.ghostCand && this.ghostCand.has(p)) { ctx.save(); ctx.strokeStyle = `rgba(159,243,255,${0.5 + 0.5 * Math.sin(this.time * 8)})`; ctx.lineWidth = 5; ctx.setLineDash([12, 8]); this.platePath(ctx, p); ctx.stroke(); ctx.restore(); }
    ctx.restore();
    ctx.globalAlpha = 1;
    this.drawPlateScrews(ctx, p, screws, g, pal, wig, -1);
  }

  drawPlateSlow(ctx, p, screws, g, scale = 1) {
    if (p.glass && p.state === 'fall') return;
    const wig = p.wiggle > 0 ? Math.sin(this.time * 60) * p.wiggle * 4 : 0;
    const pal = p.kind === 'tile' ? this.TC[p.color % this.TC.length] : p.kind === 'latch' ? LATCH : this.PC[p.color % this.PC.length];
    const icy = p.frost.length && p.frost.some(id => g.screws[id].state === 'in');
    // «Призрак»: деталь полупрозрачная, за 2 с до конца мигает
    const ghostA = p.ghost > 0 ? (p.ghost < 2 && Math.sin(this.time * 18) > 0 ? 0.6 : 0.22) : 1;
    if (ghostA < 1) ctx.globalAlpha = ghostA;
    const mt = !icy && this.melts ? this.melts.get(p) : undefined;
    let melt = mt === undefined ? -1 : (this.time - mt) / MELT_T;
    if (melt >= 1) { this.melts.delete(p); melt = -1; }
    ctx.save();
    ctx.translate(BX + p.x + wig, BY + p.y);
    // тень на нижние слои и картину (без размытия)
    ctx.save(); ctx.translate(5, 9); ctx.rotate(p.angle); ctx.scale(scale, scale);
    this.platePath(ctx, p); ctx.fillStyle = 'rgba(40,10,60,.24)'; ctx.fill();
    ctx.restore();
    ctx.rotate(p.angle); ctx.scale(scale, scale);
    this.platePath(ctx, p);
    ctx.lineWidth = 7; ctx.strokeStyle = pal.dark; ctx.lineJoin = 'round'; ctx.stroke();
    ctx.fillStyle = pal.base; ctx.fill();
    if (p.kind === 'tile') {
      // рамка панели — ровно в 9,6 от края по всему контуру: тёмная полоса 13,6 внутрь, сверху её закрывает цвет детали на 9,6
      ctx.save(); ctx.clip(); ctx.lineJoin = 'round';
      ctx.strokeStyle = 'rgba(0,0,0,.32)'; ctx.lineWidth = 27.2; ctx.stroke();
      ctx.strokeStyle = pal.base; ctx.lineWidth = 19.2; ctx.stroke();
      ctx.restore();
    }
    if (p.kind === 'tile' && this.tileRim) { ctx.strokeStyle = hexA(this.tileRim, 0.75); ctx.lineWidth = 3; ctx.stroke(); }
    // блик
    ctx.save(); this.platePath(ctx, p); ctx.clip();
    ctx.fillStyle = 'rgba(255,255,255,.35)';
    this.eachPart(ctx, p, q => { rr(ctx, -q.w / 2 + 8, -q.h / 2 + 6, q.w - 16, Math.min(14, q.h * 0.18), 7); ctx.fill(); });
    if (p.kind === 'tile') {
      // панель двери: рифление (рамка нарисована выше, до блика)
      if (p.shape === 'hatch') {
        ctx.fillStyle = 'rgba(0,0,0,.25)';
        for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; ctx.beginPath(); ctx.arc(Math.cos(a) * (p.w / 2 - 14), Math.sin(a) * (p.w / 2 - 14), 4, 0, Math.PI * 2); ctx.fill(); }
      } else if (p.shape === 'arch' || p.shape === 'panel') {
        ctx.fillStyle = 'rgba(0,0,0,.35)';
        ctx.beginPath(); ctx.arc(0, p.h * 0.12, 9, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.moveTo(-5, p.h * 0.12); ctx.lineTo(5, p.h * 0.12); ctx.lineTo(3, p.h * 0.12 + 22); ctx.lineTo(-3, p.h * 0.12 + 22); ctx.closePath(); ctx.fill();
      }
      ctx.strokeStyle = 'rgba(255,255,255,.07)'; ctx.lineWidth = 2;
      for (let y = -p.h / 2 + 30; y < p.h / 2 - 20; y += 14) { ctx.beginPath(); ctx.moveTo(-p.w / 2 + 24, y); ctx.lineTo(p.w / 2 - 24, y); ctx.stroke(); }
    } else {
      ctx.strokeStyle = 'rgba(0,0,0,.18)'; ctx.lineWidth = 2;
      this.eachPart(ctx, p, q => { const L = Math.max(q.w, q.h), T = Math.min(q.w, q.h); if (L - T < 20) return; ctx.save(); if (q.h > q.w) ctx.rotate(Math.PI / 2); ctx.beginPath(); ctx.moveTo(-L / 2 + T / 2, T * 0.22); ctx.lineTo(L / 2 - T / 2, T * 0.22); ctx.stroke(); ctx.restore(); });
    }
    if (p.kind === 'latch') {   // засов: полосы опасности на концах и стрелки
      for (const sx of [-1, 1]) {
        ctx.save(); ctx.beginPath(); ctx.rect(sx > 0 ? p.w / 2 - 56 : -p.w / 2, -p.h / 2, 56, p.h); ctx.clip();
        ctx.fillStyle = '#ffc21a'; ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        ctx.fillStyle = '#1a1020'; for (let x = -p.w / 2 - 40; x < p.w / 2; x += 26) { ctx.beginPath(); ctx.moveTo(x, p.h / 2); ctx.lineTo(x + 13, p.h / 2); ctx.lineTo(x + 43, -p.h / 2); ctx.lineTo(x + 30, -p.h / 2); ctx.closePath(); ctx.fill(); }
        ctx.restore();
      }
      ctx.fillStyle = 'rgba(0,0,0,.3)';
      for (const sx of [-1, 1]) { ctx.beginPath(); ctx.moveTo(sx * 110, -12); ctx.lineTo(sx * 140, 0); ctx.lineTo(sx * 110, 12); ctx.closePath(); ctx.fill(); }
    }
    if (icy) {
      ctx.fillStyle = 'rgba(190,240,255,.45)'; this.platePath(ctx, p); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = 3;
      for (let i = -3; i <= 3; i++) { const x = i * p.w / 6; ctx.beginPath(); ctx.moveTo(x - 14, -p.h / 2); ctx.lineTo(x + 18, p.h / 2); ctx.stroke(); }
    } else if (melt >= 0) this.drawMelt(ctx, p, melt);
    ctx.restore();
    ctx.globalAlpha = 1;
    if (p.ghost > 0) { ctx.save(); ctx.strokeStyle = '#9ff3ff'; ctx.lineWidth = 3; ctx.setLineDash([10, 7]); ctx.lineDashOffset = -this.time * 40; this.platePath(ctx, p); ctx.save(); ctx.lineWidth = 11; ctx.globalAlpha *= 0.28; ctx.stroke(); ctx.restore(); ctx.stroke(); ctx.restore(); }
    else if (this.ghostCand && this.ghostCand.has(p)) { ctx.save(); ctx.strokeStyle = `rgba(159,243,255,${0.5 + 0.5 * Math.sin(this.time * 8)})`; ctx.lineWidth = 5; ctx.setLineDash([12, 8]); this.platePath(ctx, p); ctx.stroke(); ctx.restore(); }
    if (icy || melt >= 0) { ctx.strokeStyle = `rgba(200,245,255,${icy ? 0.9 : 0.9 * (1 - melt)})`; ctx.lineWidth = 4; this.platePath(ctx, p); ctx.stroke(); }
    // ригели: тонкие стальные штыри выходят из края засова в створку, которую он держит (уезжают вместе с ним)
    for (const c of p.claws || []) {
      const k = c.side;
      ctx.save(); ctx.translate(c.lx, k * p.h / 2);
      ctx.fillStyle = '#4a4458'; ctx.strokeStyle = '#1a1020'; ctx.lineWidth = 2.5;
      rr(ctx, -6, k > 0 ? -4 : -18, 12, 22, 6); ctx.fill(); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.fillRect(-3, k > 0 ? 0 : -14, 2.5, 12);
      ctx.restore();
    }
    for (const h of p.holes) {
      ctx.fillStyle = 'rgba(50,20,70,.4)'; ctx.beginPath(); ctx.arc(h.lx, h.ly, HEAD_R * 0.72, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = pal.light; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(h.lx, h.ly + 1, HEAD_R * 0.72, 0.2, Math.PI - 0.2); ctx.stroke();
    }
    ctx.restore();
    for (const s of screws) {
      const w = localToWorld(p, s.lx, s.ly);
      const sw = s.wiggle > 0 ? Math.sin(this.time * 70) * s.wiggle * 0.35 : 0;
      // глава 1 (засовы держат створки): зажатые винтики тусклые, доступные — ярче, с мягким ореолом
      const lr = s.state === 'in' ? g.lockReason(s) : null;
      const held = (g.hold && lr === 'latch') || lr === 'chain' || lr === 'pair', iced = lr === 'ice';   // звено цепи не по очереди — тусклое, как зажатое
      // ореол — только у винтиков, которые лягут в верхнюю капсулу своего цвета (пользователь 11-03); остальные без него
      if (g.hold && !lr && s.state === 'in' && !g.blocker(s) && g.findBoxFor(s.color) >= 0) this.drawGlow(ctx, BX + w.x + wig, BY + w.y, s.id);
      this.drawScrew(ctx, s.color, BX + w.x + wig, BY + w.y, p.angle + s.decor + sw, 1, 0, held ? 0.4 : iced ? 0.7 : 1, pal.base);
      // во льду и под засовом эффекты типа (ржавчина, счётчик) бледные, лёд — поверх: не спорят с тем, куда жать сейчас
      if (s.type !== 'normal') { if (iced || held) ctx.globalAlpha = 0.35; this.drawScrewFx(ctx, s, BX + w.x + wig, BY + w.y, g); ctx.globalAlpha = 1; }
      if (iced) this.drawIceCrust(ctx, BX + w.x + wig, BY + w.y, s.id);
      else if (melt >= 0 && s.state === 'in') this.drawIceCrust(ctx, BX + w.x + wig, BY + w.y, s.id, 1 - melt);
    }
  }

  drawTray(ctx, g) {
    const n = g.traySlots;
    const a = traySlotPos(0, n), b = traySlotPos(n - 1, n);
    const flash = this.trayFlash > 0 ? (Math.sin(this.trayFlash * 18) * 0.5 + 0.5) : 0;
    const free = g.tray.filter(x => x === null).length;   // заполненность — drawTrayState поверх гнёзд
    // лоток — стальная планка, гнёзда-гайки; размеры прежние (рамка 108 + слоты), чтобы ничего вокруг не сдвинулось
    const vert = VIEW.land;   // горизонтальный экран: лоток стоймя в левой колонке
    const x0 = vert ? a.x - 46 : a.x - 54, w = vert ? 92 : b.x - a.x + 108, y0 = vert ? a.y - 54 : TRAY_Y - 46, h = vert ? b.y - a.y + 108 : 92;
    ctx.fillStyle = 'rgba(60,20,90,.15)'; rr(ctx, x0, y0 + 4, w, h, 36); ctx.fill();
    const body = vert ? ctx.createLinearGradient(x0, 0, x0 + w, 0) : ctx.createLinearGradient(0, y0, 0, y0 + 92);
    if (flash) { const c = `rgba(255,${Math.round(255 - 140 * flash)},${Math.round(255 - 140 * flash)},.95)`; body.addColorStop(0, c); body.addColorStop(1, c); }
    else { body.addColorStop(0, 'rgba(62,54,76,.95)'); body.addColorStop(0.5, 'rgba(38,32,50,.95)'); body.addColorStop(1, 'rgba(28,22,38,.95)'); }
    ctx.fillStyle = body; rr(ctx, x0, y0, w, h, 36); ctx.fill();
    ctx.lineWidth = 3; ctx.strokeStyle = flash ? '#ff4b5c' : hexA(THEMES[this.ch].glow, .5); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,.08)'; ctx.lineWidth = 2; rr(ctx, x0 + 6, y0 + 6, w - 12, h - 12, 30); ctx.stroke();
    // гнёзда — стальные гайки с резьбой (шестерни переехали в капсулы сверху — пользователь)
    for (let i = 0; i < n; i++) {
      const p = traySlotPos(i, n), R = HEAD_R + 7;
      ctx.beginPath();   // гайка-шестигранник
      for (let k = 0; k < 6; k++) { const an = Math.PI / 6 + k * Math.PI / 3; ctx.lineTo(p.x + Math.cos(an) * R, p.y + Math.sin(an) * R); }
      ctx.closePath();
      const ng = ctx.createLinearGradient(p.x - R, p.y - R, p.x + R, p.y + R);
      if (flash) { ng.addColorStop(0, '#e07080'); ng.addColorStop(1, '#b04050'); }
      else { ng.addColorStop(0, '#cbc3da'); ng.addColorStop(0.5, '#9a8fae'); ng.addColorStop(1, '#6e6482'); }
      ctx.fillStyle = ng; ctx.fill(); ctx.lineWidth = 2.5; ctx.strokeStyle = 'rgba(16,10,28,.8)'; ctx.stroke();
      ctx.fillStyle = '#2b2438'; ctx.beginPath(); ctx.arc(p.x, p.y, HEAD_R - 1, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,.14)'; ctx.lineWidth = 1.5;   // резьба
      for (const r2 of [HEAD_R - 5, HEAD_R - 10]) { ctx.beginPath(); ctx.arc(p.x, p.y, r2, Math.PI * 0.15, Math.PI * 1.85); ctx.stroke(); }
      if (i >= g.baseSlots) { ctx.strokeStyle = '#ffc21a'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(p.x, p.y, HEAD_R + 7, 0, Math.PI * 2); ctx.stroke(); }
      const gl = this.trayGlow[i] || 0;
      if (gl > 0) { ctx.strokeStyle = `rgba(255,255,255,${gl})`; ctx.lineWidth = 6; ctx.beginPath(); ctx.arc(p.x, p.y, HEAD_R + 8, 0, Math.PI * 2); ctx.stroke(); }
      const id = g.tray[i];
      if (id !== null && g.screws[id].state === 'tray') {
        const s = g.screws[id];
        this.drawScrew(ctx, s.color, p.x, p.y, s.decor);
      }
    }
    this.drawTrayState(ctx, g, x0, y0, w, free);
  }

  // Заполненность лотка (пользователь 11-03): красная пульсирующая рамка сливалась с капсулами и способностями, а засов
  // поверх гнёзд прятал винтики в лотке — только тёмная плашка над лотком, без цвета и пульса (притушать винтики без места на поле — сбивало с толку, убрано)
  drawTrayState(ctx, g, x0, y0, w, free) {
    if (free > 1 || this.trayFlash > 0) return;
    const tx = x0 + w / 2, lab = free === 0 ? i18n('trayFull') : i18n('trayLast');
    ctx.save();
    ctx.font = '800 22px Nunito, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const tw = ctx.measureText(lab).width + 26, ty = y0 - 6;
    ctx.fillStyle = 'rgba(27,20,36,.92)'; rr(ctx, tx - tw / 2, ty - 16, tw, 32, 16); ctx.fill();
    ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(255,255,255,.45)'; ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.fillText(lab, tx, ty + 1);
    ctx.restore();
  }

  drawMoving(ctx, g) {
    for (const s of g.screws) {
      if (s.state === 'unscrew') {
        const p = this.posFrom(g, s), k = s.t / T_UNSCREW;
        this.drawScrew(ctx, s.color, p.x, p.y - k * 10, s.from.angle + k * 7, 1 + 0.18 * k, k);
      } else if (s.state === 'fly') {
        const a = this.posFrom(g, s), b = this.posTo(g, s);
        if (s.from.kind === 'board') a.y -= 10;
        const u = easeInOut(s.t);
        const cx = (a.x + b.x) / 2, cy = Math.min(a.y, b.y) - 110;
        const x = (1 - u) * (1 - u) * a.x + 2 * (1 - u) * u * cx + u * u * b.x;
        const y = (1 - u) * (1 - u) * a.y + 2 * (1 - u) * u * cy + u * u * b.y;
        const sc = (s.from.kind === 'board' ? 1.18 : 1) + 0.25 * Math.sin(Math.PI * s.t) - (s.from.kind === 'board' ? 0.18 * s.t : 0);
        this.drawScrew(ctx, s.color, x, y, (s.from.angle || s.decor) + 7 + s.t * Math.PI * 4, sc, 1 - s.t * 0.7);
      }
    }
  }

  drawHint(ctx, g) {
    if (this.hintT <= 0 || this.hintId < 0) return;
    const s = g.screws[this.hintId];
    if (!s || s.state !== 'in') { this.hintT = 0; return; }
    const p = this.screwScreenPos(g, s);
    const pulse = 0.5 + 0.5 * Math.sin(this.time * 10);
    ctx.strokeStyle = `rgba(255,214,30,${0.6 + 0.4 * pulse})`; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.arc(p.x, p.y, HEAD_R + 8 + pulse * 6, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(p.x, p.y, HEAD_R + 4, 0, Math.PI * 2); ctx.stroke();
  }

  // затемнение с «окнами» света вокруг того, о чём говорит обучение
  drawSpots(ctx) {
    const S = this.shownSpots || [];
    ctx.save();
    ctx.fillStyle = `rgba(10,4,22,${this.dimA})`;
    ctx.beginPath(); ctx.rect(-VIEW.x, -VIEW.y, VIEW.w, VIEW.h);
    for (const s of S) { ctx.moveTo(s.x + s.r, s.y); ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2, true); }
    ctx.fill('evenodd');
    ctx.strokeStyle = `rgba(255,236,170,${this.dimA * 0.5})`; ctx.lineWidth = 3;
    for (const s of S) { ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2); ctx.stroke(); }
    ctx.restore();
  }

  drawHand(ctx, x, y, top = false, flip = false) {   // top — рука тянется сверху (flip — сверху справа)
    // кончик указательного пальца ровно в (x, y): палец «тапает» — отходит и снова касается точки
    const b = (0.5 + 0.5 * Math.sin(this.time * 6)) * 14;
    const pulse = (this.time * 1.5) % 1;
    ctx.strokeStyle = `rgba(255,255,255,${1 - pulse})`; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.arc(x, y, HEAD_R + pulse * 30, 0, Math.PI * 2); ctx.stroke();
    const im = ART.hand;
    if (im) {   // нарисованная рука (img/hand.webp 260×216): кончик пальца в точке (55, 16) картинки, палец смотрит влево-вверх
      const s = 0.45;
      ctx.save(); ctx.translate(x, y); if (top && flip) ctx.scale(1, -1); else if (top) ctx.rotate(Math.PI); ctx.translate(0.55 * b, 0.83 * b);
      ctx.drawImage(im, -55 * s, -16 * s, im.width * s, im.height * s);
      ctx.restore();
      return;
    }
    ctx.save(); ctx.translate(x, y); ctx.rotate(top ? Math.PI - 0.35 : -0.35); ctx.translate(0, b);
    ctx.lineWidth = 4; ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.strokeStyle = INK;
    const skin = '#fff', shade = '#d9d2e6';
    ctx.save(); ctx.translate(4, 8); ctx.fillStyle = 'rgba(20,8,30,.3)';   // тень
    rr(ctx, -10, 0, 20, 50, 10); ctx.fill(); rr(ctx, -16, 38, 54, 54, 20); ctx.fill(); ctx.restore();
    // большой палец слева
    ctx.save(); ctx.translate(-14, 62); ctx.rotate(-0.7); ctx.fillStyle = skin; rr(ctx, -9, -20, 18, 34, 9); ctx.fill(); ctx.stroke(); ctx.restore();
    // ладонь
    ctx.fillStyle = skin; rr(ctx, -14, 38, 50, 52, 20); ctx.fill(); ctx.stroke();
    // поджатые пальцы: три костяшки
    for (let i = 0; i < 3; i++) { ctx.fillStyle = i % 2 ? shade : skin; rr(ctx, 6 + i * 10, 36 + i * 4, 14, 24, 7); ctx.fill(); ctx.stroke(); }
    // указательный палец с ногтем
    ctx.fillStyle = skin; rr(ctx, -10, 0, 20, 56, 10); ctx.fill(); ctx.stroke();
    ctx.fillStyle = shade; rr(ctx, -5, 4, 10, 10, 5); ctx.fill();
    ctx.beginPath(); ctx.moveTo(-6, 30); ctx.lineTo(4, 30); ctx.stroke();
    // манжета
    ctx.fillStyle = '#5ee0ff'; rr(ctx, -12, 84, 46, 16, 6); ctx.fill(); ctx.stroke();
    ctx.restore();
  }

  // Свет из портала поверх картинки (арт 660×880, проём около (330, 320)): дышащее сияние, лучи, искры летят из проёма
  portalFx(ctx, x, y, w, h) {
    const th = THEMES[this.ch], k = w / 660, cx = x + 330 * k, cy = y + 320 * k, t = this.time;
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    const R = 260 * k * (1 + 0.05 * Math.sin(t * 2.2));
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, R);
    g.addColorStop(0, hexA(th.glow2, 0.22 + 0.08 * Math.sin(t * 2.2))); g.addColorStop(0.5, hexA(th.glow, 0.12)); g.addColorStop(1, hexA(th.glow, 0));
    ctx.fillStyle = g; ctx.fillRect(x, y, w, h);
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(t * 0.12);
    for (let i = 0; i < 12; i++) {
      ctx.rotate(Math.PI / 6);
      ctx.fillStyle = hexA(i % 2 ? th.glow : th.glow2, 0.045 + 0.03 * Math.sin(t * 1.7 + i));
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-26 * k, -420 * k); ctx.lineTo(26 * k, -420 * k); ctx.closePath(); ctx.fill();
    }
    ctx.restore();
    for (let i = 0; i < 18; i++) {   // искры: вылетают из проёма и гаснут
      const u = (t * 0.22 + i * 0.137) % 1, a = i * 2.39;
      const px = cx + Math.cos(a) * u * 300 * k + Math.sin(t * 2 + i) * 8 * k, py = cy + Math.sin(a) * u * 220 * k - u * 60 * k;
      ctx.fillStyle = hexA(i % 3 ? th.glow2 : th.glow, 0.7 * Math.sin(u * Math.PI));
      ctx.beginPath(); ctx.arc(px, py, (2 + (i % 3)) * k * (1 - u * 0.5), 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }

  // куда встаёт картинка победы (3:4): между надписью «Дверь открыта!» и панелью наград, по их настоящему месту в DOM —
  // раньше стояла в 90,100 (540×720) и в широком и узком окне уезжала под надпись и панель (пользователь 11-07)
  winBox() {
    if (this.winBoxC && this.time - this.winBoxC.t < 0.25) return this.winBoxC.b;
    let b = this.winBoxC ? this.winBoxC.b : null;   // окно закрыто (магазин поверх) — картинка остаётся где была
    const cv = this.canvas, M = document.querySelector('.modal.win'), name = M && M.querySelector('.win-name'), panel = M && M.querySelector('.panel');
    if (cv && name && panel && M.offsetHeight) {
      // по offsetTop, а не getBoundingClientRect: панель влетает с анимацией scale — рамка в полёте «плывёт»
      const r = cv.getBoundingClientRect(), mr = M.getBoundingClientRect(), s = mr.height / M.offsetHeight;
      const fy = off => (mr.top + off * s - r.top) / r.height * VIEW.h - VIEW.y;
      const top = fy(name.offsetTop + name.offsetHeight) + 16, bot = fy(panel.offsetTop) + (VIEW.land ? 115 : 50);   // низ картинки чуть уходит под панель — панели больше места; ПК — глубже, картинка крупнее, герой (≈82% высоты) виден (пользователь 11-17)
      const cx = VIEW.w / 2 - VIEW.x, maxW = Math.min(BOARD_W, VIEW.w - 40);   // крупно: до ширины поля двери
      const h = Math.max(240, Math.min(bot - top, maxW * 4 / 3)), w = h * 0.75;
      if (r.height > 0) b = { x: cx - w / 2, y: top + Math.max(0, (bot - top - h) / 2), w, h };
    }
    this.winBoxC = { t: this.time, b };
    return b;
  }
  drawWin(ctx) {
    // окно наград открывается через ~1,2 с: до него картинка стоит на месте двери, потом плавно встаёт между надписью и панелью
    // (раньше летела к 90,100 и после появления панели перескакивала — «поднимается вверх», пользователь 11-07)
    const T = this.winBox();
    if (T && this.winMove == null) this.winMove = this.winT;
    const p = T ? easeInOut(Math.min(1, (this.winT - this.winMove) / 0.7)) : 0;
    ctx.fillStyle = `rgba(30,10,50,${0.55 * easeInOut(Math.min(1, this.winT / 1.1))})`; ctx.fillRect(-VIEW.x, -VIEW.y, VIEW.w, VIEW.h);
    const E = T || { x: BX, y: BY, w: BOARD_W, h: BOARD_H };
    const x = BX + (E.x - BX) * p, y = BY + (E.y - BY) * p, w = BOARD_W + (E.w - BOARD_W) * p, h = BOARD_H + (E.h - BOARD_H) * p;
    ctx.fillStyle = '#fff'; rr(ctx, x - 12, y - 12, w + 24, h + 24, 28); ctx.fill();
    ctx.save(); rr(ctx, x, y, w, h, 18); ctx.clip();
    if (this.winPicture) {
      ctx.drawImage(this.winPicture, x, y, w, h);
      if (this.winPicture.portal) this.portalFx(ctx, x, y, w, h);
      // проход внутри башни, а не портал: неба над героем быть не должно — верх проёма уходит в тёмный свод
      const roof = ctx.createLinearGradient(0, y, 0, y + h * 0.5);
      roof.addColorStop(0, 'rgba(14,8,24,.96)'); roof.addColorStop(0.55, 'rgba(14,8,24,.7)'); roof.addColorStop(1, 'rgba(14,8,24,0)');
      ctx.fillStyle = roof; ctx.fillRect(x, y, w, h * 0.5);
      const o = Math.min(1, Math.max(0, (this.winT - 0.3) / 0.9)) * w / 2;
      if (this.picture && this.winSwing) {   // деревянные створки распахиваются на петлях: сужаются к краям и уходят в тень
        const pw = this.picture.width / 2, ph = this.picture.height, k = o / (w / 2), sw = (w / 2) * Math.cos(k * Math.PI / 2 * 0.96);
        ctx.drawImage(this.picture, 0, 0, pw, ph, x, y, sw, h);
        ctx.drawImage(this.picture, pw, 0, pw, ph, x + w - sw, y, sw, h);
        ctx.fillStyle = `rgba(0,0,0,${0.55 * k})`; ctx.fillRect(x, y, sw, h); ctx.fillRect(x + w - sw, y, sw, h);
      } else if (this.picture) {
        ctx.drawImage(this.picture, 0, 0, this.picture.width / 2, this.picture.height, x - o, y, w / 2, h);
        ctx.drawImage(this.picture, this.picture.width / 2, 0, this.picture.width / 2, this.picture.height, x + w / 2 + o, y, w / 2, h);
      }
    } else if (this.picture) ctx.drawImage(this.picture, x, y, w, h);
    // блик по картине
    const sx = ((this.winT - 0.6) / 1.2) * (w + 300) - 150;
    if (sx > -150 && sx < w + 150) {
      const grd = ctx.createLinearGradient(x + sx - 80, 0, x + sx + 80, 0);
      grd.addColorStop(0, 'rgba(255,255,255,0)'); grd.addColorStop(0.5, 'rgba(255,255,255,.45)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = grd; ctx.fillRect(x, y, w, h);
    }
    ctx.restore();
    if (this.winT > 0.8) {
      for (let i = 0; i < 5; i++) {
        const a = this.time * 1.5 + i * 1.26, r = 1 + 0.25 * Math.sin(this.time * 5 + i);
        this.star(ctx, x + w / 2 + Math.cos(a) * (w / 2 + 10), y + h / 2 + Math.sin(a) * (h / 2 + 10), 16 * r, '#ffd84d');
      }
    }
  }
  star(ctx, x, y, s, c) {
    ctx.save(); ctx.translate(x, y); symbol(ctx, 0, s); ctx.fillStyle = c; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = INK; ctx.stroke(); ctx.restore();
  }

  sprite(kind, x, y, size, dur, add = false) { this.fxAnims.push({ kind, x, y, size, dur, add, t: 0 }); }
  drawSprites(ctx) {
    for (const s of this.fxAnims) {
      const S = FX[s.kind];
      if (!S.img || !S.img.naturalWidth) continue;
      const f = Math.min(S.n - 1, Math.floor(s.t / s.dur * S.n));
      ctx.save();
      if (s.add) ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = Math.min(1, (s.dur - s.t) / 0.25);   // последние 0,25 с тает
      ctx.drawImage(S.img, (f % S.cols) * S.s, Math.floor(f / S.cols) * S.s, S.s, S.s, s.x - s.size / 2, s.y - s.size / 2, s.size, s.size);
      ctx.restore();
    }
  }

  drawParticles(ctx) {
    for (const p of this.parts) {
      if (p.delay > 0) continue;
      const k = 1 - p.life / p.max;
      if (p.type === 'spark') {
        ctx.globalAlpha = k; ctx.fillStyle = p.color;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.size * k + 1, 0, Math.PI * 2); ctx.fill();
      } else if (p.type === 'confetti') {
        ctx.globalAlpha = Math.min(1, k * 2);
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.scale(1, Math.cos(p.rot * 1.7));
        ctx.fillStyle = p.color; ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
        ctx.restore();
      } else if (p.type === 'plate') {   // кусок стальной пластины щита: неровный четырёхугольник с бликом
        ctx.globalAlpha = Math.min(1, k * 2); ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); const s = p.size;
        ctx.fillStyle = p.color; ctx.strokeStyle = '#1a1020'; ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.moveTo(-s, -s * 0.5); ctx.lineTo(s * 0.8, -s * 0.7); ctx.lineTo(s, s * 0.4); ctx.lineTo(-s * 0.6, s * 0.6); ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.strokeStyle = 'rgba(255,255,255,.6)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(-s * 0.7, -s * 0.35); ctx.lineTo(s * 0.6, -s * 0.5); ctx.stroke();
        ctx.restore();
      } else if (p.type === 'gearbit') {
        ctx.globalAlpha = Math.min(1, k * 2); ctx.fillStyle = p.color; ctx.strokeStyle = '#1a1020'; ctx.lineWidth = 2;
        gear(ctx, p.x, p.y, p.size, 7, p.rot); ctx.fill('evenodd'); ctx.stroke();
      } else if (p.type === 'drop' || p.type === 'dust') {
        ctx.globalAlpha = p.type === 'dust' ? Math.min(1, k * 1.5) : k; ctx.fillStyle = p.color;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (p.type === 'dust' ? 0.6 + 0.4 * k : 1), 0, Math.PI * 2); ctx.fill();
      } else if (p.type === 'ring') {
        const a = 1 - p.life / p.max;
        ctx.globalAlpha = a; ctx.strokeStyle = p.color; ctx.lineWidth = 8 * a + 2;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.size + (1 - a) * 110, 0, Math.PI * 2); ctx.stroke();
      } else if (p.type === 'glitter') {
        const a = Math.sin(Math.PI * (p.life / p.max));
        ctx.globalAlpha = a;
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.life * 3);
        const s = p.size * (0.5 + a * 0.5);
        ctx.fillStyle = '#fff';
        ctx.beginPath(); ctx.moveTo(0, -s); ctx.quadraticCurveTo(0, 0, s, 0); ctx.quadraticCurveTo(0, 0, 0, s); ctx.quadraticCurveTo(0, 0, -s, 0); ctx.quadraticCurveTo(0, 0, 0, -s); ctx.fill();
        ctx.restore();
      }
    }
    ctx.globalAlpha = 1;
  }

  drawTexts(ctx) {
    for (const t of this.texts) {
      const p = t.t / t.dur;
      const sc = p < 0.15 ? easeOutBack(p / 0.15) : 1;
      ctx.globalAlpha = p > 0.7 ? (1 - p) / 0.3 : 1;
      // длинная надпись (переводы): мельче, если шире кадра, и сдвиг от краёв
      ctx.font = `800 ${t.size}px "Exo 2", sans-serif`;
      let size = t.size, tw = measureRich(ctx, t.str);
      if (tw > FW - 40) { size = Math.floor(t.size * (FW - 40) / tw); tw = FW - 40; ctx.font = `800 ${size}px "Exo 2", sans-serif`; }
      const tx = Math.min(Math.max(t.x, tw / 2 + 20), FW - tw / 2 - 20);
      ctx.save(); ctx.translate(tx, t.y - p * 40); ctx.scale(sc, sc);
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      fillRich(ctx, t.str, 0, 0, t.color, INK, Math.max(3, size * .1));
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }
}
