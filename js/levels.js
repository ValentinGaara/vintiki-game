// levels.js — 25 уровней Механополиса: главы по 5 (11-03: ещё убрана катушка doorT; маятник, кукушка, подзорная труба — в свободный режим) (11-03: конёк, олень, ЛЭП, батарейка убраны, самовар и шкаф-доска(doorQ) — в бесконечный режим) (вводная дверь, двери, клетка босса), все двери собраны вручную (layouts.js).
// Генератор ниже (сетка панелей + планки) остался для уровней без layout — сейчас не используется.
// Дверь — сетка панелей (нижний слой), сверху зеркально симметричные планки, которые
// целенаправленно накрывают ещё открытые винтики. Симметрия делает раскладку «сделанной», а не случайной.
import { mulberry32, plateDist, localToWorld, BOARD_W, BOARD_H, HEAD_R, FROST_R, MAGNET_R, BOMB_R, SPARK_T, NCOLORS } from './game.js';
import { LAYOUTS } from './layouts.js';

// Бой: period — секунд между атаками, attacks — набор атак босса, points — сколько частей горит, hpK — HP = доля боезапаса.
// Бой во всей игре — на ленте снарядов, как в главе 1 (belt). Особенности боссов — в game.js (BOSS_PERKS).
const B = (ch, period, attacks, points, hpK = 0.45) => ({ ch, period, attacks, points, hpK, belt: true });
// ch — глава, cols×rows — панели двери, screws — цель по винтикам, depth — сколько деталей может накрыть винтик,
// latches — засовы двери (1-3), tray — запасные ячейки, hold — засов зажимает створки, через которые проходит
// seed подобраны ботом (node tools/bot.mjs --pick)
//
// Нарастание сложности на 5 глав × 5 уровней (вводная дверь → дверь → дверь → дверь → босс; 4-я дверь главы
// добавлена 2026-10-27 — самая трудная перед клеткой, по винтикам между 3-й дверью и клеткой).
// Таблица ниже — для исходных 4 уровней главы (историческая). Внутри главы — «пила»:
// первая дверь главы легче последней двери прошлой главы и вводит одну новинку (винтик, способность).
//   глава | винтиков (двери → клетка) | цветов | особые винтики          | бой: период, шестерня летит, ход, HP
//   1     | 6 → 12 → 18 → 27          | 2–3    | —                       | 11 с, 2,6 с, 40, 0,31
//   2     | 21 → 24 → 33 → 30         | 3–4    | ржавый 2–4              | 8,5 с, 2,4 с, 55, 0,40
//   3     | 21 → 21 → 27 → 30         | 4–5    | лёд 1–2 + ржавый        | 9,5 с, 2,2 с, 70, 0,40
//   4     | 24 → 24 → 30 → 27         | 4–5    | искра 2–3, замок 2 + всё | 9 с, 2,0 с, 95, 0,33
//   5     | 27 → 30 → 33 → 36         | 5–6    | магнит 2–3 + всё        | 8,5 с, 1,8 с, 110, 0,60
// Засовов: глава 4 — 2 → 2 → 3 → 3, глава 5 — 2 → 2 → 3 → 3; связей (стыков) и слоёв — больше к финалу.
// Засовы к клетке: вводная — 1 засов и одна связь, дальше связей больше, третья дверь и клетка — 2–3 засова
// цепочкой (как в главе 1). Чем дальше, тем больше атак у босса и тем раньше прокачка (урон, броня) делает бой заметно легче.
export const LEVELS = [
  // глава 1 — двери собраны вручную (layouts.js), сид раздаёт только цвета
  // учебная калитка: засов и две створки, два цвета — капсулы берут всё, лоток не нужен
  { ch: 0, layout: 'door0', hold: true, colors: 2, tray: 3, rand: 0, seed: 51 },   // первая дверь — без взрывчатого, просто учимся откручивать (пользователь 11-10)
  { ch: 0, layout: 'door1', hold: true, colors: 3, tray: 3, bombAt: 'onLatch', types: { bomb: 1 }, rand: 0, seed: 105 },
  { ch: 0, layout: 'door2', hold: true, colors: 3, tray: 3, bombAt: 'top', types: { bomb: 1 }, rand: 0.1, seed: 201 },   // взрывчатый на верхних слоях (пользователь 11-10)
  { ch: 0, layout: 'doorK', hold: true, colors: 3, tray: 3, bombAt: 'top', types: { bomb: 1, blank: 3 }, rand: 0.15, seed: 351 },
  { ch: 0, layout: 'door3', hold: true, colors: 3, tray: 3, bombAt: 'back', bombFix: [1], types: { bomb: 2, blank: 3 }, rand: 0.15, seed: 301, boss: B(0, 11, ['strike'], 2, 0.32) },   // горят по 2 части; бесцветные — и здесь, сразу после знакомства на 4-й (пользователь 11-17)
  // глава 2 «Робозавод» — лампочка (вводная, ржавые), голова робота, котельный люк (2 засова), ворота стража (2 засова)
  { ch: 1, layout: 'doorR', hold: true, colors: 4, tray: 3, types: { pair: 2 }, rand: 0.2, seed: 551 },
  { ch: 1, layout: 'door4', hold: true, colors: 4, tray: 3, types: { pair: 1, bomb: 1 }, rand: 0.3, seed: 652 },
  { ch: 1, layout: 'door5', hold: true, colors: 4, tray: 3, types: { pair: 1, bomb: 1 }, rand: 0.35, seed: 703 },
  { ch: 1, layout: 'doorG', hold: true, colors: 4, tray: 3, types: { pair: 1, blank: 3 }, rand: 0.35, seed: 751 },
  { ch: 1, layout: 'door6', hold: true, colors: 4, tray: 3, bombAt: 'back', types: { pair: 1, blank: 3, bomb: 1 }, rand: 0.35, seed: 802, boss: B(1, 9.5, ['strike', 'oil'], 3, 0.56) },
  // глава 3 «Ледяной цех» — снежинка (вводная, лёд), кристалл, снеговик (2 засова), ледяной замок (3 засова)
  { ch: 2, layout: 'door7', hold: true, colors: 4, tray: 3, glass: 2, types: { blank: 3, pair: 1, frozen: 1 }, rand: 0.3, seed: 1002 },
  { ch: 2, layout: 'doorF', hold: true, colors: 4, tray: 3, glass: 2, types: { pair: 2, frozen: 2, bomb: 1 }, rand: 0.4, seed: 951 },   // снежинка после кристалла (пользователь)
  { ch: 2, layout: 'door8', hold: true, colors: 5, tray: 3, glass: 2, types: { blank: 3, pair: 1, frozen: 3, bomb: 1 }, rand: 0.45, seed: 1167 },
  { ch: 2, layout: 'doorI', hold: true, colors: 5, tray: 3, glass: 2, types: { blank: 3, pair: 2, frozen: 3, bomb: 1 }, rand: 0.4, seed: 1410 },
  { ch: 2, layout: 'door9', hold: true, colors: 4, tray: 3, glass: 2, types: { pair: 1, frozen: 4, bomb: 1 }, rand: 0.4, seed: 1202, boss: B(2, 9.5, ['strike', 'frost', 'volley', 'avalanche'], 3, 0.83) },
  // глава 4 «Электростанция» — знак «высокое напряжение» (вводная, искры), катушка Тесла, опора ЛЭП (3 засова), паутина (клетка паука)
  { ch: 3, layout: 'doorW', hold: true, colors: 4, tray: 3, glass: 2, types: { pair: 1, spark: 2, bomb: 1 }, rand: 0.35, seed: 1355 },
  { ch: 3, layout: 'doorV', hold: true, colors: 5, tray: 3, glass: 2, types: { pair: 1, blank: 3, spark: 4, frozen: 1 }, rand: 0.4, seed: 1903 },
  { ch: 3, layout: 'doorJ', hold: true, colors: 5, tray: 3, glass: 2, types: { pair: 1, spark: 3, bomb: 1, frozen: 1 }, rand: 0.4, seed: 2102 },   // электромагнит
  { ch: 3, layout: 'doorX', hold: true, colors: 5, tray: 3, glass: 2, types: { blank: 3, spark: 4, bomb: 2, frozen: 2 }, rand: 0.45, seed: 1701 },   // вентилятор
  { ch: 3, layout: 'doorS', hold: true, colors: 5, tray: 3, glass: 2, types: { pair: 1, spark: 4, bomb: 1, frozen: 1 }, rand: 0.45, seed: 2002, boss: B(3, 9.5, ['strike', 'drones', 'volley', 'web'], 3, 0.67) },   // drones — паучки-дроны (#41); 11-03 hpK 0,75 → 0,67: без прокачки было 16% (кончались снаряды), стена для купивших не то
  // глава 5 «Башня Часовщика» — подкова-магнит (вводная, магниты), песочные часы, маятниковые часы, циферблат (клетка Часовщика)
  { ch: 4, layout: 'doorH', hold: true, colors: 5, tray: 3, glass: 2, types: { pair: 1, chain: 3, bomb: 1, spark: 3 }, rand: 0.2, seed: 1802 },
  { ch: 4, layout: 'doorC', hold: true, colors: 5, tray: 3, glass: 2, types: { pair: 1, blank: 3, chain: 3, spark: 4, frozen: 1 }, rand: 0.15, seed: 2203 },
  { ch: 4, layout: 'doorL', hold: true, colors: 5, tray: 3, glass: 2, types: { pair: 1, chain: 3, spark: 3, frozen: 1, bomb: 1 }, rand: 0.2, seed: 2011 },   // будильник
  { ch: 4, layout: 'doorE', hold: true, colors: 5, tray: 3, glass: 2, types: { blank: 3, chain: 2, spark: 3, frozen: 2, bomb: 2 }, rand: 0.2, seed: 2404 },   // армиллярная сфера; парные винтики из сюжета убраны (#102) — вместо них цепь и лёд
  { ch: 4, layout: 'doorU', hold: true, colors: 5, tray: 3, glass: 2, types: { pair: 1, blank: 3, chain: 2, spark: 4, frozen: 2, bomb: 2 }, rand: 0.5, seed: 2529, boss: { ...B(4, 9.5, ['clock', 'strike', 'volley', 'clock', 'timestop', 'rewind', 'strike'], 3, 1.32), hp: 38 } },   // 11-01 HP 38 (пользователь, #69); 10-29 HP 40 (пользователь, было ~48 от hpK);   // hpK 1,32 (10-28, плечи по 2 урона): финал средний — з1+урон1+щит1 46%, з2+урон2+щит1+супер1 97%, без покупок 0% (умный бот без прокачки 81%)
];
export const NCHAPTERS = 5;
// На каком уровне игрок впервые встречает новый винтик (для карточки-обучения)
export const INTRO = { bomb: 1, blank: 3, pair: 5, frozen: 10, spark: 15, chain: 20 };   // магнитный винтик из сюжета убран — путался со способностью «Магнит»; вместо него сцепленная пара (пользователь 11-11)

function shuffle(a, rng) {
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

const OVERLAP = 4;          // на каждую сторону → нахлёст 8 ед.
const MIN_DIST = HEAD_R * 2 + 8;   // видимые винтики не ближе друг к другу
const COVER = HEAD_R - 2;   // как blocker(): ближе к краю — винтик накрыт
const MID = BOARD_W / 2;
const INSET = HEAD_R + 16;

// ---------- Фигуры деталей: части (скруглённые прямоугольники) и винтики в своих координатах ----------
// sym — фигура симметрична относительно вертикали при angle = 0 (можно ставить по центру доски)
function makeShape(kind, rng, T) {
  const P = (x, y, w, h, a = 0) => ({ x, y, w, h, r: Math.min(w, h) / 2, a });
  let parts, screws, sym = false, angles;
  if (kind === 'bar') {
    const L = 190 + rng() * 170;
    const kMax = Math.min(4, Math.floor((L - T) / 100) + 1), k = 2 + Math.floor(rng() * (kMax - 1));
    const span = L - T;
    parts = [P(0, 0, L, T)];
    screws = []; for (let j = 0; j < k; j++) screws.push([-span / 2 + span * j / (k - 1), 0]);
    sym = true; angles = [0, Math.PI / 2, Math.PI / 4, -Math.PI / 4];
  } else if (kind === 'L') {
    const l = 95 + rng() * 45, o = l / 3;
    parts = [P(l / 2 - o, -o, l + T, T), P(-o, l / 2 - o, T, l + T)];
    screws = [[-o, -o], [l - o, -o], [-o, l - o]];
    angles = [0, Math.PI / 2, Math.PI, -Math.PI / 2];
  } else if (kind === 'T') {
    const l = 110 + rng() * 50, o = l / 3;
    parts = [P(0, -o, 2 * l + T, T), P(0, l / 2 - o, T, l + T)];
    screws = [[-l, -o], [l, -o], [0, l - o]];
    sym = true; angles = [0, Math.PI];
  } else if (kind === 'X') {
    const l = 100 + rng() * 40;
    parts = [P(0, 0, 2 * l + T, T), P(0, 0, T, 2 * l + T)];
    screws = [[-l, 0], [l, 0], [0, -l], [0, l]];
    sym = true; angles = [0, Math.PI / 4];
  } else { // disc
    const R = 80 + rng() * 25, k = rng() < 0.5 ? 2 : 3, a0 = rng() * Math.PI;
    parts = [P(0, 0, 2 * R, 2 * R)];
    screws = []; for (let j = 0; j < k; j++) { const a = a0 + j * Math.PI * 2 / k; screws.push([Math.cos(a) * (R - 38), Math.sin(a) * (R - 38)]); }
    sym = k === 2 && false; angles = [0];
  }
  let bw = 0, bh = 0;
  for (const q of parts) { bw = Math.max(bw, Math.abs(q.x) * 2 + q.w); bh = Math.max(bh, Math.abs(q.y) * 2 + q.h); }
  return { kind, parts, screws, sym, angles, w: bw, h: bh };
}

function doorShape(form, w, h) {
  const P = (x, y, ww, hh, r) => ({ x, y, w: ww, h: hh, r, a: 0 });
  const I = INSET;
  if (form === 'arch') {      // дверь-арка: прямоугольник снизу и полукруг сверху
    return {
      w, h, parts: [P(0, w / 4, w, h - w / 2, 16), P(0, -h / 2 + w / 2, w, w, w / 2)],
      pos: { bl: [-w / 2 + I, h / 2 - I], br: [w / 2 - I, h / 2 - I], top: [0, -h / 2 + I], sl: [-w / 2 + I + 6, -h / 2 + w / 2], sr: [w / 2 - I - 6, -h / 2 + w / 2] },
      sets: [['top', 'br'], ['top', 'bl'], ['sl', 'br'], ['sr', 'bl']], sym: [['bl', 'br'], ['sl', 'sr'], ['bl', 'br', 'top']],
    };
  }
  if (form === 'hatch') {     // круглый люк
    const d = Math.min(w, h), R = d / 2 - I;
    const at = (deg) => [Math.cos(deg * Math.PI / 180) * R, Math.sin(deg * Math.PI / 180) * R];
    return {
      w: d, h: d, parts: [P(0, 0, d, d, d / 2)],
      pos: { a45: at(45), a135: at(135), a225: at(225), a315: at(315), l: at(180), r: at(0), t: at(270), b: at(90) },
      sets: [['a45', 'a225'], ['a135', 'a315'], ['t', 'b']], sym: [['l', 'r'], ['a45', 'a135'], ['a225', 'a315']],
    };
  }
  if (form === 'pill') {      // капсула-окошко
    return {
      w, h, parts: [P(0, 0, w, h, h / 2)],
      pos: { l: [-w / 2 + h / 2, 0], r: [w / 2 - h / 2, 0], t: [0, -h / 2 + I], b: [0, h / 2 - I] },
      sets: [['l', 'r'], ['l', 't'], ['r', 'b']], sym: [['l', 'r'], ['t', 'b']],
    };
  }
  return {                    // табличка со скошенными углами
    w, h, parts: [P(0, 0, w, h, 30)],
    pos: { tl: [-w / 2 + I, -h / 2 + I], tr: [w / 2 - I, -h / 2 + I], bl: [-w / 2 + I, h / 2 - I], br: [w / 2 - I, h / 2 - I] },
    sets: [['tl', 'br'], ['tr', 'bl']], sym: [['tl', 'tr'], ['bl', 'br']],
  };
}

// Зеркальная копия детали относительно вертикальной оси доски
function mirrorPlate(p) {
  return { ...p, x: BOARD_W - p.x, angle: Math.PI - p.angle, parts: p.parts.map(q => ({ ...q, y: -q.y, a: -(q.a || 0) })) };
}
const worldOf = (p, lx, ly) => localToWorld(p, lx, ly);
function partCorners(p) {
  const out = [];
  for (const q of p.parts) for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    const cq = Math.cos(q.a || 0), sq = Math.sin(q.a || 0), lx = sx * q.w / 2, ly = sy * q.h / 2;
    out.push(worldOf(p, q.x + cq * lx - sq * ly, q.y + sq * lx + cq * ly));
  }
  return out;
}
// сетка точек по площади частей — для проверки, не лежит ли деталь почти целиком на другой
function axisSamples(p) {
  const out = [];
  for (const q of p.parts) {
    const long = q.w >= q.h, len = (long ? q.w : q.h) - Math.min(q.w, q.h);
    const th = Math.min(q.w, q.h);
    for (let i = 0; i <= 4; i++) for (const k of [-0.32, 0, 0.32]) {
      const t = -len / 2 + len * i / 4, cq = Math.cos(q.a || 0), sq = Math.sin(q.a || 0);
      const lx = long ? t : k * th, ly = long ? k * th : t;
      out.push(worldOf(p, q.x + cq * lx - sq * ly, q.y + sq * lx + cq * ly));
    }
  }
  return out;
}

function tryGenerate(cfg, rng) {
  const plates = [], screws = [], pts = [], depth = [];
  const farEnough = (x, y, plate) => pts.every(p => (p.x - x) ** 2 + (p.y - y) ** 2 >= MIN_DIST * MIN_DIST || (plate && plateDist(plate, p.x, p.y) < -HEAD_R));
  // винтик под краем детали должен быть явно накрыт или явно свободен — без «полувидимых» наложений
  const clearEdges = (plate) => pts.every(p => { const d = plateDist(plate, p.x, p.y); return d <= -8 || d >= HEAD_R + 6; });
  const addScrew = (plate, lx, ly, w) => { screws.push({ plate, lx, ly }); pts.push(w); depth.push(0); };

  // 1. Нижний слой — створки-двери в ячейках сетки: меньше ячейки, со щелями; формы — арка, люк, табличка, капсула.
  //    Пара слева/справа зеркальна, центральная колонка симметрична.
  const tw = BOARD_W / cfg.cols, th = BOARD_H / cfg.rows;
  let z = 0;
  for (let r = 0; r < cfg.rows; r++) {
    for (let c = 0; c < cfg.cols; c++) {
      const m = cfg.cols - 1 - c;
      if (c > m) continue;
      const pal = Math.floor(rng() * 10);
      const w = tw * 0.84, h = th * 0.86;
      const tall = h >= w * 1.15;
      const forms = tall ? ['arch', 'arch', 'hatch', 'panel'] : ['pill', 'hatch', 'panel'];
      const form = forms[Math.floor(rng() * forms.length)];
      const t = doorShape(form, w, h);
      const sets = c < m ? t.sets : t.sym;
      const pick = sets[Math.floor(rng() * sets.length)];
      for (const [col, mir] of c < m ? [[c, 1], [m, -1]] : [[c, 1]]) {
        const cx = col * tw + tw / 2, cy = r * th + th / 2;
        const id = plates.length;
        plates.push({ kind: 'tile', z: z++, x: cx, y: cy, w: t.w, h: t.h, r: 14, angle: 0, color: pal, parts: t.parts, shape: form });
        for (const k of pick) { const [lx, ly] = t.pos[k]; addScrew(id, lx * mir, ly, { x: cx + lx * mir, y: cy + ly }); }
      }
    }
  }

  // 2. Засовы — длинные горизонтальные планки по центру; ищем высоту без полувидимых винтиков
  for (let q = 0; q < (cfg.latches || 0); q++) {
    const T = 84, L = 520 + rng() * 60, span = L - T, loc = [-span / 2, 0, span / 2];
    let placed = false;
    for (let tr = 0; tr < 30 && !placed; tr++) {
      const cy = BOARD_H * (q + 1) / (cfg.latches + 1) + (rng() - 0.5) * 120;
      const bar = { x: MID, y: cy, w: L, h: T, r: 20, angle: 0, parts: [{ x: 0, y: 0, w: L, h: T, r: 20, a: 0 }] };
      const ws = loc.map(lx => ({ x: MID + lx, y: cy }));
      if (cy < 60 || cy > BOARD_H - 60 || !ws.every(p => farEnough(p.x, p.y, bar)) || !clearEdges(bar)) continue;
      if (plates.some(p => p.kind === 'latch' && Math.abs(p.y - cy) < T + 40)) continue;
      for (let j = 0; j < pts.length; j++) if (plateDist(bar, pts[j].x, pts[j].y) < COVER) depth[j]++;
      const id = plates.length;
      plates.push({ kind: 'latch', z: z++, ...bar, color: 0 });
      loc.forEach((lx, j) => addScrew(id, lx, 0, ws[j]));
      placed = true;
    }
    if (!placed) return null;
  }

  let target = cfg.screws;
  if (screws.length > target - 6) target = Math.ceil((screws.length + 6) / 3) * 3;

  // 3. Детали-фигуры: пара зеркальных или одна симметричная по центру; каждая накрывает открытые винтики
  const maxDepth = cfg.depth;
  const kinds = (cfg.shapes || ['bar']).flatMap(k => k === 'bar' ? [k] : [k, k, k]);   // фигуры чаще прямых планок
  let guard = 0;
  while (screws.length < target) {
    if (++guard > 400) return null;
    const rem = target - screws.length;
    let best = null, bestScore = -Infinity;
    for (let cand = 0; cand < 40; cand++) {
      const T = HEAD_R * 2 + 18 + rng() * 14;
      const sh = makeShape(kinds[Math.floor(rng() * kinds.length)], rng, T);
      const n = sh.screws.length;
      const center = sh.sym && (rem - n >= 0 && rem - n !== 1) && (rem < 2 * n || rng() < 0.3);
      if (!center && (2 * n > rem || rem - 2 * n === 1)) continue;
      const angle = center ? (sh.kind === 'bar' ? (rng() < 0.55 ? 0 : Math.PI / 2) : sh.angles[Math.floor(rng() * sh.angles.length)]) : sh.angles[Math.floor(rng() * sh.angles.length)];
      if (center && sh.kind === 'X' && angle !== 0) continue;
      const open = pts.map((p, j) => j).filter(j => depth[j] === 0 && (center ? Math.abs(pts[j].x - MID) < 140 : pts[j].x < MID - 30));
      const aim = open.length && rng() < 0.85 ? pts[open[Math.floor(rng() * open.length)]] : { x: center ? MID : 60 + rng() * (MID - 120), y: 80 + rng() * (BOARD_H - 160) };
      const off = (rng() - 0.5) * Math.max(sh.w, sh.h) * 0.5;
      const plate = { x: center ? MID : aim.x - Math.cos(angle) * off, y: aim.y - Math.sin(angle) * off, w: sh.w, h: sh.h, r: T / 2, angle, parts: sh.parts, shape: sh.kind };
      const corners = partCorners(plate);
      if (corners.some(p => p.x < 8 || p.x > BOARD_W - 8 || p.y < 8 || p.y > BOARD_H - 8)) continue;
      if (!center && corners.some(p => p.x > MID - 12)) continue;
      const group = center ? [plate] : [plate, mirrorPlate(plate)];
      const worlds = group.map(p => sh.screws.map(([lx, ly], gi) => worldOf(p, lx, p === plate ? ly : -ly)));
      if (!worlds.every((ws, gi) => ws.every(w => farEnough(w.x, w.y, group[gi])))) continue;
      if (!group.every(clearEdges)) continue;
      // деталь не должна почти целиком лежать на другой детали (как планка ровно поверх засова)
      const upper = plates.filter(p => p.kind !== 'tile');
      const share = (a, b) => { const sm = axisSamples(a); return sm.filter(p => plateDist(b, p.x, p.y) < 0).length / sm.length; };
      if (group.some(g => upper.some(u => share(g, u) > 0.3 || share(u, g) > 0.3))) continue;
      const covered = new Set(); let newCov = 0, bad = false;
      for (const g of group) for (let j = 0; j < pts.length && !bad; j++) {
        if (plateDist(g, pts[j].x, pts[j].y) < COVER) {
          if (depth[j] + 1 > Math.max(1, maxDepth) || maxDepth === 0) { bad = true; break; }
          if (!covered.has(j)) { covered.add(j); if (depth[j] === 0) newCov++; }
        }
      }
      if (bad) continue;
      const score = newCov * 3 + covered.size + rng() * 2 - (covered.size === 0 ? 6 : 0) + (sh.kind !== 'bar' ? 4 : 0);
      if (score > bestScore) { bestScore = score; best = { group, sh, worlds, covered }; }
    }
    if (!best) continue;
    for (const j of best.covered) depth[j]++;
    best.group.forEach((p, gi) => {
      const id = plates.length;
      plates.push({ kind: 'bar', z: z++, ...p, color: Math.floor(rng() * 10) });
      best.sh.screws.forEach(([lx, ly], j) => addScrew(id, lx, gi === 0 ? ly : -ly, best.worlds[gi][j]));
    });
  }
  return { plates, screws, pts, depth };
}

// Особые винтики. Порядок важен: сначала замки (лёд, ключи), потом остальное.
function assignTypes(cfg, res, rng, index) {
  const { plates, screws, pts } = res;
  // винтик виден: ни одна деталь выше его не накрывает
  const open = i => !plates.some(p => p.z > plates[screws[i].plate].z && plateDist(p, pts[i].x, pts[i].y) < HEAD_R);
  const T = cfg.types || {};
  const free = s => !s.type;
  const pick = (list, n) => shuffle(list, rng).slice(0, n);
  // цепь, заданная в раскладке (цепочка часов Часовщика) — раздаётся первой, чтобы её винтики не заняли другие типы;
  // порядок звеньев — от верхней детали к нижней (тупика нет)
  let preChains = 0;
  for (const g of res.chains || []) {
    if (preChains >= (T.chain || 0)) break;
    const grp = g.slice().sort((x, y) => plates[screws[y].plate].z - plates[screws[x].plate].z);
    grp.forEach((i, k) => { screws[i].type = 'chain'; screws[i].ord = k + 1; screws[i].chainPrev = k ? grp[k - 1] : -1; });
    preChains++;
  }
  // Лёд сковывает узел, а не полполя (пользователь): ледяной винтик — на планке (не засове, не куске), под ним
  // в радиусе 1–2 детали и ни одного засова; узлы разных ледяных не пересекаются. Меньше скованного — лучше.
  if (T.frozen) {
    const lower = i => plates.filter(p => p.z < plates[screws[i].plate].z && plateDist(p, pts[i].x, pts[i].y) < FROST_R);
    const onPlate = i => screws.filter(s => s.plate === screws[i].plate).length;
    const taken = new Set();
    const tryPick = strict => {
      const cand = screws.map((s, i) => i).filter(i => {
        if (screws[i].type || plates[screws[i].plate].kind !== 'bar') return false;
        const L = lower(i);
        return L.some(p => p.kind === 'tile') && (!strict || (L.length <= 2 && !L.some(p => p.kind === 'latch')));
      }).map(i => [i, lower(i).length + onPlate(i) * 0.3 + rng() * 1.2]).sort((a, b) => a[1] - b[1]);
      for (const [i] of cand) {
        if (screws.filter(s => s.type === 'frozen').length >= T.frozen) break;
        const node = [plates[screws[i].plate], ...lower(i)];
        if (node.some(p => taken.has(p))) continue;
        for (const p of node) taken.add(p);
        screws[i].type = 'frozen';
      }
    };
    tryPick(true);
    if (screws.filter(s => s.type === 'frozen').length < T.frozen) tryPick(false);
  }
  // типы, заданные в раскладке (шестерни вокруг портрета Часовщика висят на особых винтиках) — в счёт T, остальное наугад
  const has = ty => screws.filter(s => s.type === ty).length;
  for (const [i, ty] of Object.entries(res.typed || {})) if (free(screws[i]) && has(ty) < (T[ty] || 0)) { screws[i].type = ty; if (ty === 'spark') screws[i].phase = rng() * SPARK_T; }
  if (T.spark) for (const i of pick(screws.map((s, i) => i).filter(i => free(screws[i])), T.spark - has('spark'))) { screws[i].type = 'spark'; screws[i].phase = rng() * SPARK_T; }
  // взрывчатый: НЕ на виду и не кучей — на разных слоях, чаще на задних деталях; до него добираешься по ходу двери.
  // Лучше — у засова (взрыв его сносит) и на детали, которую держат 1–3 винтика (разлетится в щепки). Друг от друга — дальше радиуса взрыва
  let bomb = -1;
  if (T.bomb) {
    const holders = i => screws.filter(q => q.plate === screws[i].plate || (q.pins || []).some(h => h.plate === screws[i].plate)).length;
    const latches = plates.filter(p => p.kind === 'latch');
    const nearLatch = i => latches.some(L => L !== plates[screws[i].plate] && plateDist(L, pts[i].x, pts[i].y) < BOMB_R * 0.7);
    const maxZ = Math.max(...plates.map(p => p.z));
    // гл.1 (cfg.bombAt, пользователь 11-10): на верхнем слое — 'latch' у засова (взрыв срывает его скобы), 'top' где угодно сверху, 'center' сверху в центре, 'side' сверху сбоку.
    // Дальше — вразнобой по слоям, не рядом друг с другом
    const L0 = latches[0], dLatch = i => L0 ? Math.max(0, plateDist(L0, pts[i].x, pts[i].y)) : 0, dMid = i => Math.hypot(pts[i].x - BOARD_W / 2, pts[i].y - BOARD_H / 2);
    const at = cfg.bombAt;
    let wantOpen = true;
    const score = at === 'onLatch' ? i => (plates[screws[i].plate].kind === 'latch' ? 0 : 10) - Math.abs(pts[i].x - BOARD_W / 2) / 40 + rng()   // первая дверь: прямо на засове — первый же тап сносит засов
      : at === 'back' ? i => (open(i) ? 10 : 0) + plates[screws[i].plate].z / (maxZ || 1) * 4 + (holders(i) <= 3 ? 0 : 1) + rng()   // на задней пластине, под деталями: награда по ходу двери
      : at ? i => (open(i) ? 0 : 10) + (holders(i) <= 3 ? 0 : 1) + (at === 'latch' ? dLatch(i) / 40 : at === 'center' ? dMid(i) / 60 : at === 'side' ? -Math.abs(pts[i].x - BOARD_W / 2) / 40 : 0) + rng() * 1.5
      : i => (open(i) === wantOpen ? 0 : 3) + (holders(i) <= 3 ? 0 : 1) + (nearLatch(i) ? 0 : 1) + rng() * 1.5;   // вразнобой: через раз сверху и на задних (пользователь 11-10)
    const chosen = [];
    for (const i of cfg.bombFix || []) if (free(screws[i])) { screws[i].type = 'bomb'; chosen.push(i); bomb = i; }   // место, выбранное пользователем
    for (let k = chosen.length; k < T.bomb; k++) {
      wantOpen = (index + k) % 2 === 0;
      const cand = screws.map((s, i) => i).filter(i => free(screws[i]) && (plates[screws[i].plate].kind !== 'latch' || at === 'onLatch') && chosen.every(j => Math.hypot(pts[i].x - pts[j].x, pts[i].y - pts[j].y) > BOMB_R * 1.15));
      const sc = new Map(cand.map(i => [i, score(i)]));
      const i = cand.sort((a, b) => sc.get(a) - sc.get(b))[0];
      if (i === undefined) break;
      screws[i].type = 'bomb'; chosen.push(i); bomb = i;
    }
  }
  // бесцветные: тройка винтиков одного цвета становится бесцветной (цвет NCOLORS) — капсул этого цвета просто станет на одну меньше
  if (T.blank) {
    for (let g = 0; g < Math.round(T.blank / 3); g++) {
      const cnt = {};
      for (const q of screws) if (free(q) && q.color < NCOLORS) cnt[q.color] = (cnt[q.color] || 0) + 1;
      const openCnt = k => screws.filter((q, i) => free(q) && q.color === +k && open(i)).length;
      const best = Object.keys(cnt).filter(k => cnt[k] >= 3).sort((a, b) => (index === INTRO.blank ? openCnt(b) - openCnt(a) : 0) || cnt[b] - cnt[a])[0];
      if (best === undefined) break;
      const c = +best;
      // на двери знакомства — сначала открытые: бесцветный виден и снимается сразу
      const cs = shuffle(screws.map((s, i) => i).filter(i => free(screws[i]) && screws[i].color === c), rng);
      if (index === INTRO.blank) cs.sort((a, b) => (open(a) ? 0 : 1) - (open(b) ? 0 : 1));
      for (const i of cs.slice(0, 3)) { screws[i].type = 'blank'; screws[i].color = NCOLORS; }
    }
  }
  if (T.rust) {
    const all = screws.map((s, i) => i).filter(i => free(screws[i]));
    const near = bomb < 0 ? [] : pick(all.filter(i => Math.hypot(pts[i].x - pts[bomb].x, pts[i].y - pts[bomb].y) < BOMB_R * 0.8), T.rust - has('rust'));
    for (const i of near) screws[i].type = 'rust';
    for (const i of pick(all.filter(i => !near.includes(i)), T.rust - has('rust'))) screws[i].type = 'rust';
  }
  // цепной: 3 винтика рядом связаны цепью, снимаются строго по порядку. Первый — на самой верхней детали:
  // деталь, накрывающая первый, лежит выше всех звеньев и держится не ими — тупика из-за цепи нет
  if (T.chain) {
    const used = new Set(), d = (a, b) => Math.hypot(pts[a].x - pts[b].x, pts[a].y - pts[b].y);
    // на двери, где цепь впервые (обучение), все три звена на верхнем слое — видна вся цепь целиком
    const first = index === INTRO.chain, can = i => free(screws[i]) && !used.has(i) && (!first || open(i));
    const ok = (i, a) => can(i) && d(i, a) > 80 && d(i, a) < 300;
    // звено не уходит под деталь: нижний винтик звена не накрыт деталью верхнего и деталями между ними
    // (иначе цепь «впивалась» в планку и шла сквозь неё к винтику под ней — пользователь)
    const z = i => plates[screws[i].plate].z;
    const cov = (lo, hi) => plates.some(p => p.z > z(lo) && p.z <= z(hi) && plateDist(p, pts[lo].x, pts[lo].y) < HEAD_R);
    const clean = grp => grp.every((i, k) => !k || !cov(i, grp[k - 1]));
    const tryChain = strict => {
      for (const a of shuffle(screws.map((s, i) => i).filter(can), rng)) {
        for (const b of screws.map((s, i) => i).filter(i => ok(i, a)).sort((x, y) => d(x, a) - d(y, a)).slice(0, strict ? 5 : 1)) {
          for (const cc of screws.map((s, i) => i).filter(i => i !== a && ok(i, b) && d(i, a) > 80).sort((x, y) => d(x, b) - d(y, b)).slice(0, strict ? 5 : 1)) {
            const grp = [a, b, cc].sort((x, y) => z(y) - z(x));
            if (strict && !clean(grp)) continue;
            grp.forEach((i, k) => { screws[i].type = 'chain'; screws[i].ord = k + 1; screws[i].chainPrev = k ? grp[k - 1] : -1; used.add(i); });
            return true;
          }
        }
      }
      return false;
    };
    for (let c = preChains; c < T.chain; c++) if (!tryChain(true)) tryChain(false);
  }
  // сцепленная пара (гл.5): два винтика рядом соединены шестернёй и выкручиваются только вместе — нужно два места.
  // Цвет второго подгоняется обменом с любым винтиком цвета первого (число винтиков цвета не меняется).
  // Ни один из пары не накрыт деталью другого и не стоит на засове или под ним (створку держит засов) — иначе вечный тупик
  if (T.pair) {
    const d = (a, b) => Math.hypot(pts[a].x - pts[b].x, pts[a].y - pts[b].y);
    const latchZ = Math.max(-1, ...plates.filter(p => p.kind === 'latch').map(p => p.z));
    const first = index === INTRO.pair, can = i => free(screws[i]) && screws[i].mate === undefined && plates[screws[i].plate].z > latchZ && (!first || open(i));
    const own = (i, j) => plateDist(plates[screws[i].plate], pts[j].x, pts[j].y) < HEAD_R && plates[screws[i].plate].z > plates[screws[j].plate].z;
    for (let k = 0; k < T.pair; k++) {
      let done = false;
      for (const a of shuffle(screws.map((s, i) => i).filter(can), rng)) {
        const b = screws.map((s, i) => i).filter(i => i !== a && can(i) && d(i, a) > 90 && d(i, a) < 240 && !own(a, i) && !own(i, a)).sort((x, y) => d(x, a) - d(y, a))[0];
        if (b === undefined) continue;
        if (screws[b].color !== screws[a].color) {
          const j = screws.findIndex((s, i) => i !== a && s.color === screws[a].color && s.mate === undefined);
          [screws[j].color, screws[b].color] = [screws[b].color, screws[j].color];
        }
        screws[a].type = screws[b].type = 'pair'; screws[a].mate = b; screws[b].mate = a;
        done = true; break;
      }
      if (!done) break;
    }
  }
  if (T.magnet) {
    const latchZ = Math.max(-1, ...plates.filter(p => p.kind === 'latch').map(p => p.z));   // открытый и не под засовом: подсказка покажет на него, и снять его надо сразу
    const same = i => screws.filter((s, j) => j !== i && s.color === screws[i].color && open(j)).length;   // больше открытых винтиков того же цвета — эффектнее
    const cand = screws.map((s, i) => i).filter(i => free(screws[i]) && open(i) && plates[screws[i].plate].z > latchZ).sort((a, b) => same(b) - same(a));
    // не рядом друг с другом (пользователь 11-10): каждый следующий — подальше от уже поставленных
    const got = [];
    for (const i of cand) {
      if (got.length >= T.magnet) break;
      if (got.some(j => Math.hypot(pts[i].x - pts[j].x, pts[i].y - pts[j].y) < 260)) continue;
      screws[i].type = 'magnet'; got.push(i);
    }
    // мест на верхнем слое не хватило — следующие где угодно (сначала открытые), но вдали от первых
    const far = i => got.every(j => Math.hypot(pts[i].x - pts[j].x, pts[i].y - pts[j].y) >= 260);
    const rest = screws.map((s, i) => i).filter(i => free(screws[i]) && far(i)).sort((a, b) => (open(a) ? 0 : 1) - (open(b) ? 0 : 1) || same(b) - same(a));
    for (const i of rest) { if (got.length >= T.magnet) break; if (!far(i)) continue; screws[i].type = 'magnet'; got.push(i); }
    // мест вдали нет — лучше меньше магнитных, чем два рядом (пользователь 11-10)
  }
}

export function generateLevel(index, seedOverride) {
  const cfg = LEVELS[index];
  const seed = seedOverride ?? cfg.seed;
  for (let attempt = 0; attempt < 200; attempt++) {
    const rng = mulberry32(seed * 7919 + attempt * 104729 + 13);
    const res = cfg.layout ? LAYOUTS[cfg.layout]() : tryGenerate(cfg, rng);
    if (!res) continue;
    const n = res.screws.length;
    // Цвета: каждого цвета кратно 3, перемешаны
    const boxes = n / 3;
    const perColor = new Array(cfg.colors).fill(Math.floor(boxes / cfg.colors));
    let extra = boxes - perColor.reduce((a, b) => a + b, 0);
    const idx = shuffle(perColor.map((_, i) => i), rng);
    for (let i = 0; extra > 0; i++, extra--) perColor[idx[i % cfg.colors]]++;
    const list = [];
    perColor.forEach((k, c) => { for (let i = 0; i < k * 3; i++) list.push(c); });
    shuffle(list, rng);
    res.screws.forEach((s, i) => { s.color = list[i]; });
    assignTypes(cfg, res, rng, index);
    // стеклянные детали: сквозь них видно, что под ними; падая, бьются вдребезги
    if (cfg.glass) for (const p of shuffle(res.plates.filter(p => p.kind === 'bar'), rng).slice(0, cfg.glass)) p.glass = true;
    return {
      index, seed, ch: cfg.ch, plates: res.plates, screws: res.screws, colors: cfg.colors, tray: cfg.tray,
      randomness: cfg.rand, boss: cfg.boss || null, hold: !!cfg.hold,
    };
  }
  throw new Error('level generation failed: ' + index);
}
