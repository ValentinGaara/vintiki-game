// game.js — логика и физика. Не знает о браузере: можно гонять ботом в Node.js.

export const BOARD_W = 660, BOARD_H = 880;
export const HEAD_R = 30;              // радиус шляпки (шляпка 60 ед.; на телефоне ~32 px)
export const TAP_R = HEAD_R * 1.5;     // зона тапа 1,5× шляпки
export const G = 3000;                 // ед./с²
export const DT = 1 / 120;             // фиксированный шаг
export const DAMP = 3.0;               // затухание маятника (~2 с до покоя)
export const T_UNSCREW = 0.12, T_FLY = 0.38;
export const T_CLOSE = 0.28, T_LEAVE = 0.35, T_ENTER = 0.35;
export const MAX_EXTRA_SLOTS = 2;
export const NCOLORS = 8;

// Особые винтики
export const RUST_HP = 3;              // ржавый: столько тапов
export const SPARK_T = 2.6, SPARK_ON = 1.1;   // искра: период и сколько секунд под током
export const FROST_R = 40;             // замороженный: сковывает стык — свою планку и детали прямо под винтиком (было 110 — лёд брал полполя)
export const BOMB_R = 230;            // взрывчатый: радиус взрыва — ломает ржавчину, лёд и цепи, отбрасывает падающие детали
export const MAGNET_R = 190;           // магнитный: радиус притяжения
// Заряд способностей (вместо общей маны): у каждой своя шкала 0..1, за полную капсулу из ручных винтиков
// прибавляется своя доля. Перемотка заряжается быстрее всех (2 капсулы), Магнит — 6 капсул, Призрак — дольше всех
// (8 капсул: пользователь — он сильнее всего упрощает дверь).
export const CHARGE_BOX = { undo: 3 / 5, magnet: 3 / 16, slow: 0.33, xray: 3 / 22 };   // за «капсулу» (3 винтика): полный заряд за 5 / 16 / 22 винтик в цветных лотках (пользователь 11-03)
const CHARGE_START = { undo: 1, magnet: 0.2, slow: 0.3, xray: 0.25 };
export const SLOW_TIME = 6;
export const GHOST_T = 8;              // способность «Призрак»: деталь столько секунд прозрачна и ничего не накрывает
export const WHEEL_T = 0.5;               // ход ручки при открытии двери (было 1,2 — пользователь: финал на 30% быстрее)
export const FINALE_PAUSE = 0.12;      // пауза перед самостоятельным открытием двери, с (было 0,48)
export const MISS_OK = 3;              // звезда «чистая работа» в бою: столько промахов ещё можно            // сколько крутится штурвал двери
// Босс стоит в центре доски; точки-слабости привязаны к частям тела (свои у каждого босса)
// босс уменьшен (BOSS_K) и поднят — подальше от рогатки
// поднят ещё выше (385 → 330): между боссом и рогаткой больше воздуха для дуги; макушка голема не налезает на полосу каста
export const BOSS_CX = 330, BOSS_CY = 330, BOSS_K = 0.8;
// масштаб по боссам: спрайты (img/boss*.webp) одного размера, ±255 единиц в ширину; паук шире всех, Часовщик качается дальше всех — мельче
export const BOSS_KS = [0.95, 0.95, 0.95, 0.91, 1.05];   // голем — как страж, Часовщик +20% (пользователь: был мелкий); паук 0,91 (пользователь), бегает ±68 — иначе уходит за край
// Рогатка: где стоит, сила (скорость = оттяжка × K), предельная оттяжка, тяжесть винтика и шестерни
// (оттяжка короткая, чтобы палец не уезжал на пул снарядов и способности)
// рогатка ниже (было y 765): в бою поле растягивается вниз (render.fightExt), под пальцем больше места;
// сила 14 → 15,3 (y 880 — пользователь: ещё ниже), чтобы с новой высоты доставать до головы так же
export const SLING = { x: 330, y: 880 }, SLING_K = 15.3, PULL_MAX = 110, PG = 1800, GG = 700;
export const INTRO_T = 4.0;                             // появление босса: решётка разъезжается, прыжок, дверь за ним открывается
export const HIT_R = 50;                                // радиус попадания в точку
// Лента снарядов (бой главы 1, cfg.belt): очередь сама подаётся в рогатку, видно BELT_N следующих; выбора цвета нет
export const BELT_N = 7;
// слабое место: попадание по этой части — двойной урон (у всех — голова, первая в BOSS_PARTS)
export const BOSS_HEAD = [0, 0, 0, 0, 0];
// урон по частям (пользователь 10-28): голова 3, корпус и верхние части (плечи) 2, кисти и низ 1 — индексы как в BOSS_PARTS.
// Плечи — 2: в них труднее попасть, чем в кулаки и ступни (пользователь).
// «Урон винтиками» +1 к любой части: по конечностям ×2, по корпусу ×1,5, по голове ×1,33 — прокачка уже не удваивает всё подряд
export const BOSS_TIER = [
  [3, 1, 1, 2, 1, 1, 1],          // крыс: голова, кулаки, пузо, ботинки, хвост
  [3, 2, 2, 2, 1, 1, 1, 1],       // страж: голова, наплечники, брюхо, кулаки, ботинки
  [3, 2, 2, 2, 1, 1, 1, 1],       // голем: голова, плечи, брюхо, кулаки, ступни
  [3, 2, 1, 1, 1, 1, 1, 1],       // паук: голова, тесла-колба, лапы, клешни
  [3, 2, 2, 1, 1, 1, 1, 2, 2],    // часовщик: голова, часы, шестерня в груди, когти, ступни, плечи
];
// корпус (чаще загорается, вес 2): пузо/брюхо, тесла-колба паука, часы и шестерня Часовщика; плечи — урон 2, но вес обычный
export const BOSS_TORSO = [[3], [3], [3], [1], [1, 2]];
const SWAY = [40, 55, 70, 95, 110];                    // размах хода босса по главам
const RUSH_K = 1.3, RUSH_ATK = 1.3, RUSH_MOVE = 1.7;   // RUSH_MOVE — перемещение боссов (было 1,3)   // RUSH_ATK — атаки ещё на 30% чаще сверх общего ускорения (пользователь 11-03)                                      // босс-раш: во сколько раз быстрее боссы
const GEAR_T = [2.6, 2.4, 2.2, 2.0, 1.8];              // сколько летит шестерня
// Атаки боссов (кроме броска шестерни): длительности и сила
export const OIL_T = 5, WIND_T = 5, WIND_A = 650, STOP_T = 1.5, VOLLEY_GAP = 0.6;
// Ледяная корка голема: часть горит подо льдом — лёд разбивает любой винтик, потом бей нужным цветом
const ICE = [0, 0, 0.45, 0, 0];
// Ржавая заслонка стража: ездит по рельсу между рогаткой и стражем, глушит снаряды; три попадания — разбита на время
export const CLOCK_SLOW = 1.8;                    // «Куранты»: часы-бомба летит во столько раз дольше шестерни (по прямой от края поля)
export const CLOCK_GAP = 0.8;                    // «Куранты»: вторые часы вылетают с другой стороны через столько секунд
// «Лавина» голема: сверху друг за другом падают ледяные глыбы; сбитая разбивается и возвращает снаряд, долетевшая — −1 сердце
export const AVAL_N = 3, AVAL_GAP = 0.9, AVAL_SLOW = 1.6, AVAL_REFUND = 1;
export const CLOCK_REFUND = 1;                   // «Куранты»: сбил часы — вернулось столько снарядов цвета последнего попадания (часы с одного попадания — в ноль)
export const WALL_Y = 605, WALL_W = 120, WALL_H = 34, WALL_HP = 1, WALL_BROKEN = 6;   // 11-17: 173×52 → 120×34 — игрокам сильно мешала (пользователь);   // заслонка стража: ширина 190 → 133 → 173 (+30%), рельс 645 → 575 → 605 (просьбы пользователя; 605 — после растяжки поля боя вниз)
// Тесла-дуга паука: между двумя катушками по краям поля по таймеру бьёт дуга (цикл ARC_T, под током ARC_ON,
// перед разрядом ARC_WARN — треск). Снаряд, влетевший в дугу, сгорает. Как винтик-искра: лови паузу.
// Паучки-дроны (атака паука, #41): пара паучков ползёт от лап к рогатке извилисто; сбить — как шестерню.
// Дополз — крадёт снаряд с ленты и чинит паука на DRONE_HEAL
export const DRONE_T = 3.4, DRONE_GAP = 0.5, DRONE_HEAL = 1;   // лечение 2 → 1 (пользователь)
export const ARC_Y = 610, ARC_T = 4.0, ARC_ON = 1.0, ARC_WARN = 0.7;   // было 3,4 и 1,25 — пользователь: щаднее, окно для выстрелов 2,15 → 3 с (#60)
// Паутина (атака паука): липкая сеть висит на пути снарядов WEB_T с и ловит их — стреляй в обход, по дуге
export const WEB_T = 3.9, WEB_R = 79;   // время было 6,5 с — пользователь: слишком долго, в паука и так трудно попасть; радиус 88 → 79 (−10%)
// Маятник Часовщика: качается перед ним (подвес, длина, радиус груза, размах, скорость); груз отбивает снаряды; подвес у верхнего края поля (пользователь), длина +60 и размах 0,78 → 0,68 — груз ходит на прежней высоте и так же широко (на 0,78 бот 96% вместо 99%)
export const PEND = { x: 330, y: 0, L: 540, R: 62, A: 0.68, W: 1.15 };
// Ярость Часовщика: на половине здоровья атаки чаще, горит на часть больше, залп — из трёх шестерён
// Боевые способности героя: щит (с главы 2) и радужные супер-снаряды (с главы 3). Кнопки внизу кадра, перезарядка по времени
export const SHIELD_AT = 1, SHIELD_CD = 12;   // щит стоит, пока не примет свои удары (пользователь 11-09); перезарядка — с момента, когда сбит
export const SHIELD_R = 215, SHIELD_DY = 38;   // заслонка — дуга радиуса SHIELD_R с центром на SHIELD_DY ниже рогатки: удар ловится на ней, а не у рогатки
export const SUPER_AT = 2, SUPER_N = 3, SUPER_CD = 18;      // супер-снаряды: текущий и следующие (3 + «Радуга»); перезарядка — после последнего выстрела
export const MAX_POINTS = 3;                       // больше 3 уязвимых мест сразу не горит (ярость Часовщика давала 4)
export const RAGE_AT = 0.5, RAT_RAGE_AT = 0.3;                        // доводка снаряда к точке своего цвета (первый босс — учебный)
// Уязвимые части тела (эллипсы x, y, rx, ry от центра босса) — 2026-11-01 сверены с атласами img/rig (крыс, страж, голем сдвинуты на части; паук +5%, #54/#59) — по спрайтам img/boss*.webp (scenes.js SPRITE), по эскизу пользователя на крысе. Первая — голова: двойной урон
export const BOSS_PARTS = [
  [[0, -125, 62, 52], [-192, 72, 52, 62], [192, 72, 52, 62], [0, 50, 95, 55], [-118, 192, 68, 38], [120, 192, 68, 38], [212, 150, 38, 45]],   // крыс: голова, кулаки, пузо, ботинки, хвост
  [[0, -140, 42, 38], [-182, -75, 55, 50], [182, -75, 55, 50], [0, 30, 105, 50], [-197, 105, 52, 58], [193, 100, 52, 58], [-100, 180, 62, 34], [100, 180, 62, 34]],   // страж: голова, наплечники, брюхо, кулаки, ботинки
  [[0, -150, 52, 45], [-165, -78, 56, 52], [165, -78, 56, 52], [0, 30, 108, 70], [-195, 105, 54, 60], [195, 105, 54, 60], [-112, 200, 66, 36], [112, 200, 66, 36]],   // голем: голова, плечи, брюхо, кулаки, ступни (+20%, потом −10% — пользователь)
  [[0, 80, 53, 37], [0, -70, 34, 58], [-150, 40, 44, 37], [150, 40, 44, 37], [-170, 135, 44, 47], [170, 135, 44, 47], [-245, 105, 40, 53], [245, 105, 40, 53]],   // паук: голова, тесла-колба, передние лапы, клешни, задние лапы
  [[0, -135, 38, 36], [0, -25, 50, 50], [0, 85, 28, 28], [-215, 130, 47, 50], [215, 130, 47, 50], [-66, 205, 42, 28], [66, 205, 42, 28], [-132, -78, 40, 38], [132, -78, 40, 38]],   // часовщик: голова, часы (по центру циферблата нового рига), шестерня-маятник, когти (−10%), ботинки, плечи (разнообразие целей — пользователь); цилиндр убран (пользователь)
];
export const BOSS_ANCHORS = [
  BOSS_PARTS[0].map(([x, y]) => [x, y]),                                   // крыс-механик
  BOSS_PARTS[1].map(([x, y]) => [x, y]),                                   // ржавый страж
  BOSS_PARTS[2].map(([x, y]) => [x, y]),                                   // морозный голем
  BOSS_PARTS[3].map(([x, y]) => [x, y]),                                   // тесла-паук
  BOSS_PARTS[4].map(([x, y]) => [x, y]),                                   // часовщик
];

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Знаковое расстояние от точки до скруглённого прямоугольника пластины (<0 — внутри)
function rrDist(lx, ly, w, h, r) {
  const qx = Math.abs(lx) - (w / 2 - r), qy = Math.abs(ly) - (h / 2 - r);
  const ox = Math.max(qx, 0), oy = Math.max(qy, 0);
  return Math.hypot(ox, oy) + Math.min(Math.max(qx, qy), 0) - r;
}
// Знаковое расстояние до многоугольника (части двери произвольной формы), точки в координатах пластины
function polyDist(v, x, y) {
  // рамка контура считается один раз; далеко от неё расстояние известно с запасом (все пороги в игре и генераторе < 100) — перебор вершин не нужен
  let bb = v.bb;
  if (!bb) { bb = [Infinity, Infinity, -Infinity, -Infinity]; for (let i = 0; i < v.length; i++) { const q = v[i]; if (q[0] < bb[0]) bb[0] = q[0]; if (q[1] < bb[1]) bb[1] = q[1]; if (q[0] > bb[2]) bb[2] = q[0]; if (q[1] > bb[3]) bb[3] = q[1]; } v.bb = bb; }
  const gap = Math.max(bb[0] - x, x - bb[2], bb[1] - y, y - bb[3]);
  if (gap > 100) return gap;
  let d2 = Infinity, sg = 1;
  for (let i = 0, j = v.length - 1; i < v.length; j = i++) {
    const A = v[i], B = v[j], ax = A[0], ay = A[1];
    const ex = B[0] - ax, ey = B[1] - ay, wx = x - ax, wy = y - ay;
    const t = Math.max(0, Math.min(1, (wx * ex + wy * ey) / (ex * ex + ey * ey)));
    const px = wx - ex * t, py = wy - ey * t, dd = px * px + py * py;
    if (dd < d2) d2 = dd;
    const c1 = y >= ay, c2 = y < B[1], c3 = ex * wy > ey * wx;
    if ((c1 && c2 && c3) || (!c1 && !c2 && !c3)) sg = -sg;
  }
  return sg * Math.sqrt(d2);
}
// Фигурная пластина (L, T, крест, диск) — объединение частей; расстояние = минимум по частям
export function plateDist(p, x, y) {
  const c = Math.cos(p.angle), s = Math.sin(p.angle);
  const dx = x - p.x, dy = y - p.y;
  const lx = c * dx + s * dy, ly = -s * dx + c * dy;
  if (!p.parts) return rrDist(lx, ly, p.w, p.h, p.r);
  let d = Infinity;
  for (const q of p.parts) {
    if (q.poly) { d = Math.min(d, polyDist(q.poly, lx, ly)); continue; }
    const cq = Math.cos(q.a || 0), sq = Math.sin(q.a || 0), ux = lx - q.x, uy = ly - q.y;
    d = Math.min(d, rrDist(cq * ux + sq * uy, -sq * ux + cq * uy, q.w, q.h, q.r));
  }
  return d;
}

export function localToWorld(p, lx, ly) {
  const c = Math.cos(p.angle), s = Math.sin(p.angle);
  return { x: p.x + c * lx - s * ly, y: p.y + s * lx + c * ly };
}

export class Game {
  /**
   * @param {object} level  результат generateLevel()
   * @param {object} opt    { rng, traySlots, randomness }
   */
  constructor(level, opt = {}) {
    this.rng = opt.rng || Math.random;
    this.randomness = opt.randomness ?? level.randomness ?? 0;
    this.traySlots = (opt.traySlots ?? level.tray ?? 5) + (opt.extraTray ?? 0);   // extraTray — улучшение «Запасная ячейка»
    this.baseSlots = this.traySlots;
    this.baseExtra = opt.extraTray ?? 0;   // для applyUpgrades: сколько ячеек от прокачки уже есть
    this.extraSlots = 0;
    this.tray = new Array(this.traySlots).fill(null);
    this.colors = level.colors;
    this.time = 0;
    this.state = 'play';       // play | won | lost
    this.events = [];
    this.streak = 0;
    this.bonusCoins = 0;
    this.boxUid = 0;
    this.coverDirty = true;
    this.coverTimer = 0;
    this.revealed = 0;         // доля открытой двери 0..1
    this.mistakes = 0;
    // Звёзды: ★ дверь открыта, ★ ни одно сердце не потеряно, ★ чистая работа — ни одного тапа по закрытому
    // винтику (в бою — не больше MISS_OK промахов)
    this.slips = 0; this.heartsLost = 0; this.misses = 0;
    this.chargeK = opt.chargeK ?? 1;      // улучшение «Ускоритель заряда»
    this.charge = {};
    for (const ab in CHARGE_BOX) this.charge[ab] = Math.min(1, CHARGE_START[ab] + (opt.charge0 ?? 0));
    this.emergency = opt.emergency ?? 0;   // улучшение «Аварийная ячейка»: раз за дверь спасает от переполнения
    this.armor = opt.armor ?? 0;           // улучшение «Броня»: лишние сердца
    this.shotK = opt.shotK ?? 1;          // «Длинный прицел» 2-го уровня: снаряд на 20% быстрее (#98)
    this.power = opt.power ?? 0;           // улучшение «Закалённые винтики»: +1 урон по боссу за уровень
    this.deflect = opt.deflect ?? 0;       // улучшение «Отражатель»: столько шестерён за бой отбивает рогатка
    this.ammoBonus = opt.ammoBonus ?? 0;   // улучшение «Запасной ящик»: снаряды сверх собранных
    this.shieldHits = 1 + (opt.shield ?? 0);   // улучшение «Крепкий щит»: щит держит столько ударов
    this.shieldCd = (SHIELD_CD - 2 * (opt.shield ?? 0)) * 0.6;   // и перезаряжается быстрее: 7,2 → 6 → 4,8 с (×0,6 — откат на 40% быстрее, пользователь 11-17)
    this.superN = SUPER_N + (opt.super ?? 0);  // улучшение «Радуга»: столько супер-снарядов за нажатие
    this.superCd = SUPER_CD - 3 * (opt.super ?? 0);      // и перезаряжается быстрее: 18 → 15 → 12 с
    // Сердца двери: полный лоток не проигрыш — он просто не берёт винтики. Тап по винтику, которому некуда
    // лечь, или тупик (Искра выдаёт аварийную ячейку) стоят сердце; сердца кончились — поражение.
    this.maxHearts = 3 + this.armor;
    this.hearts = this.maxHearts;
    this.stuckT = 0;
    this.slowT = 0;
    this.history = [];

    this.plates = level.plates.map((p, i) => ({
      id: i, kind: p.kind, z: p.z, x: p.x, y: p.y, w: p.w, h: p.h, r: p.r, parts: p.parts || null, shape: p.shape || 'bar',
      angle: p.angle, color: p.color, state: 'fixed', screws: 0,
      omega: 0, alpha: 0, vx: 0, vy: 0, pivot: null, wiggle: 0, holes: [], frost: [], glass: !!p.glass,
    }));
    this.screws = level.screws.map((s, i) => ({
      id: i, plate: s.plate, lx: s.lx, ly: s.ly, color: s.color, state: 'in',
      type: s.type || 'normal', hp: s.type === 'rust' ? RUST_HP : 1, phase: s.phase || 0,
      pins: s.pins || [],
      chainPrev: s.chainPrev ?? -1, ord: s.ord ?? 0,                                  // цепной: кто перед ним в цепи, номер в цепи
      mate: s.mate ?? -1,                                                               // сцепленная пара: второй винтик пары
      t: 0, from: null, to: null, decor: (i * 2.399) % Math.PI, wiggle: 0,
    }));
    // Винт на стыке (pins) скрепляет свою деталь и детали под ней: держит их все, пока не выкручен
    for (const s of this.screws) {
      for (const h of [s, ...s.pins]) {
        const p = this.plates[h.plate];
        p.screws++;
        p.holes.push({ lx: h.lx, ly: h.ly });
      }
    }
    // Лёд: замороженный винтик сковывает свою пластину и пластины ниже в радиусе FROST_R
    for (const s of this.screws) {
      if (s.type !== 'frozen') continue;
      const own = this.plates[s.plate], w = this.screwPos(s);
      for (const p of this.plates) {
        if (p === own || (p.z < own.z && plateDist(p, w.x, w.y) < FROST_R)) p.frost.push(s.id);
      }
    }
    // Пул коробок: ровно столько коробок каждого цвета, сколько нужно
    this.pool = new Array(NCOLORS).fill(0);
    for (const s of this.screws) if (s.color < NCOLORS) this.pool[s.color]++;   // бесцветные (цвет NCOLORS) в капсулы не идут
    for (let c = 0; c < NCOLORS; c++) this.pool[c] = this.pool[c] / 3;
    // Босс: каждая коробка — слабая точка, заполнил — попал
    // Засовы двери: особые планки, уезжают вбок, когда сняты все их винтики
    this.latches = this.plates.filter(p => p.kind === 'latch').length;
    this.latchOpen = 0;
    this.hold = !!level.hold;
    if (this.hold) this.clampTiles();
    // Босс: после всех винтиков выпрыгивает из клетки; капсулы копят боезапас по цветам
    this.bossCfg = level.boss || null;
    this.phase = 'board';      // board | boss
    this.fight = null;
    this.ammo = new Array(NCOLORS).fill(0);
    this.sel = -1;
    this.boxes = [null, null];
    this.spawnBox(0);
    this.spawnBox(1);
    this.updateCoverage();
  }

  // Засов зажимает створки и накладки под ним, через которые проходит: пока он задвинут, их винтики
  // не откручиваются. На засове — когти-скобы там, где он впивается в створку (видно, что держит).
  clampTiles() {
    for (const L of this.plates) {
      if (L.kind !== 'latch') continue;
      L.claws = [];
      for (const T of this.plates) {
        if (T.kind === 'latch' || T.z > L.z) continue;   // створки и накладки под засовом
        let hit = false;
        const side = { '-1': [], '1': [] };
        const at = (x, y) => { const w = localToWorld(L, x, y); return plateDist(T, w.x, w.y); };   // засов может быть наклонён
        for (let x = -L.w / 2 + 30; x <= L.w / 2 - 30; x += 12) {
          for (const y of [-L.h / 2 + 10, 0, L.h / 2 - 10]) if (at(x, y) < -4) hit = true;
          for (const sd of [-1, 1]) if (at(x, sd * (L.h / 2 + 16)) < -4) side[sd].push(x);
        }
        if (!hit) continue;
        (T.clampBy = T.clampBy || []).push(L.id);
        for (const sd of [-1, 1]) { const xs = side[sd]; if (xs.length >= 4) L.claws.push({ lx: xs[xs.length >> 1], side: sd, tile: T.id }); }
      }
    }
  }
  clampOf(s) {
    const p = this.plates[s.plate];
    return p.clampBy ? this.plates[p.clampBy.find(id => this.plates[id].state === 'fixed' && !this.plates[id].broken && !(this.plates[id].ghost > 0))] || null : null;
  }

  emit(type, data = {}) { this.events.push({ type, ...data }); }

  screwPos(s) { return localToWorld(this.plates[s.plate], s.lx, s.ly); }

  // «Призрак» (пользователь 11-03): винтики самой прозрачной детали и всё под ней снимаются, даже если их накрывают
  // другие детали или держит засов; не отменяет только лёд и цепь (lockReason)
  ghostReach(s) {
    if (!this.ghostAny) return false;
    const own = this.plates[s.plate];
    if (own.ghost > 0) return true;
    const w = this.screwPos(s);
    return this.plates.some(p => p.ghost > 0 && p.z > own.z && plateDist(p, w.x, w.y) < HEAD_R - 2);
  }
  // Пластина, перекрывающая шляпку винтика (или null)
  // при отрисовке (memo задаёт Renderer.frame) ответ на кадр запоминается: за кадр blocker зовут по нескольку раз на винтик, а у деталей генератора это сотни вершин
  blocker(s) {
    const m = this.memo;
    if (m) { let r = m.get(s); if (r === undefined) { r = this.blockerRaw(s); m.set(s, r); } return r; }
    return this.blockerRaw(s);
  }
  blockerRaw(s) {
    if (this.ghostReach(s)) return null;
    const own = this.plates[s.plate];
    const w = this.screwPos(s);
    let best = null;
    for (const p of this.plates) {
      if (p.z <= own.z || (p.state !== 'fixed' && p.state !== 'pend') || p.ghost > 0) continue;
      if (plateDist(p, w.x, w.y) < HEAD_R - 2) { if (!best || p.z > best.z) best = p; }
    }
    return best;
  }
  blockers(s) {
    if (this.ghostReach(s)) return [];
    const own = this.plates[s.plate];
    const w = this.screwPos(s);
    const out = [];
    for (const p of this.plates) {
      if (p.z <= own.z || (p.state !== 'fixed' && p.state !== 'pend') || p.ghost > 0) continue;
      if (plateDist(p, w.x, w.y) < HEAD_R - 2) out.push(p);
    }
    return out;
  }
  // Замок: ключ ещё не вынут или пластина во льду (сам замороженный винтик не скован)
  lockReason(s, solo = false) {
    if (s.chainPrev >= 0 && this.screws[s.chainPrev].state === 'in') return 'chain';   // цепь: строго по порядку
    // пара: выкручивается только вместе со вторым — он тоже должен быть свободен
    const m = this.pairMate(s);
    if (!solo && m && (this.blocker(m) || this.lockReason(m, true) || this.charged(m))) return 'pair';
    const p = this.plates[s.plate];
    if (p.clampBy && !this.ghostReach(s) && p.clampBy.some(id => this.plates[id].state === 'fixed' && !this.plates[id].broken && !(this.plates[id].ghost > 0))) return 'latch';   // засов под «Призраком» не держит (пользователь 11-03)
    if (p.frost.some(id => id !== s.id && this.screws[id].state === 'in')) return 'ice';
    return null;
  }
  charged(s) {
    return s.type === 'spark' && this.slowT <= 0 && ((this.time + s.phase) % SPARK_T) < SPARK_ON;
  }
  isFree(s) { return s.state === 'in' && !this.blocker(s) && !this.lockReason(s); }
  pairMate(s) { const m = s.mate >= 0 ? this.screws[s.mate] : null; return m && m.state === 'in' ? m : null; }
  need(s) { return s.type === 'blank' ? 0 : this.pairMate(s) ? 2 : 1; }   // бесцветный места не занимает   // сколько мест займёт снятие (пара — два)
  // мест для винтика цвета color: свободные ячейки лотка + место в коробках этого цвета
  room(color) {
    let n = this.tray.filter(x => x === null).length;
    for (const b of this.boxes) if (this.boxCanTake(b, color)) n += 3 - b.reserved.length;
    return n;
  }
  accessible() { return this.screws.filter(s => this.isFree(s)); }

  boxCanTake(b, color) {
    return b && (b.phase === 'idle' || b.phase === 'enter') && b.color === color && b.reserved.length < 3;
  }
  findBoxFor(color) {
    let best = -1;
    for (let i = 0; i < 2; i++) {
      const b = this.boxes[i];
      if (this.boxCanTake(b, color) && (best < 0 || b.reserved.length > this.boxes[best].reserved.length)) best = i;
    }
    return best;
  }

  // ---------- Коробки ----------
  chooseColor(slot) {
    const cand = [];
    for (let c = 0; c < NCOLORS; c++) if (this.pool[c] > 0) cand.push(c);
    if (!cand.length) return -1; const magS = this.screws.find(q => q.type === 'magnet' && q.state === 'in' && this.pool[q.color] > 0 && !this.boxes.some(b => b && b.color === q.color)); if (magS) return magS.color;   // капсула под цвет магнитного: иначе ему некуда вытащить ещё двух
    const pairS = this.screws.find(q => this.pairMate(q) && this.pool[q.color] > 0 && !this.blocker(q) && !this.blocker(this.screws[q.mate]) && !this.boxes.some(b => b && b.color === q.color)); if (pairS) return pairS.color;   // капсула под цвет открытой пары — пару можно снять сразу (пользователь 11-11)
    const other = this.boxes[1 - slot];
    const trayCnt = new Array(NCOLORS).fill(0), accCnt = new Array(NCOLORS).fill(0);
    for (const id of this.tray) if (id !== null) trayCnt[this.screws[id].color]++;
    for (const s of this.accessible()) accCnt[s.color]++;
    if (this.rng() < this.randomness) {
      // случайность только среди цветов, которые можно положить сейчас: лоток цвета, которого нет ни на поле, ни в ячейках,
      // забивал ячейки и делал дверь почти непроходимой (пользователь 11-08)
      const live = cand.filter(c => trayCnt[c] + accCnt[c] > 0 && !(other && other.color === c));
      const live2 = live.length ? live : cand.filter(c => trayCnt[c] + accCnt[c] > 0);
      const pool = live2.length ? live2 : cand;
      let total = 0; for (const c of pool) total += this.pool[c];
      let r = this.rng() * total;
      for (const c of pool) { r -= this.pool[c]; if (r < 0) return c; }
      return pool[pool.length - 1];
    }
    let best = cand[0], bestScore = -Infinity;
    for (const c of cand) {
      let sc = trayCnt[c] * 25 + Math.min(accCnt[c], 6) * 6 + this.rng() * 30;   // подыгрывает слабо: шум сравним с подсказкой
      if (other && other.color === c) sc -= 45;
      if (sc > bestScore) { bestScore = sc; best = c; }
    }
    return best;
  }

  spawnBox(slot) {
    const color = this.chooseColor(slot);
    if (color < 0) { this.boxes[slot] = null; return; }
    this.pool[color]--;
    this.boxes[slot] = { uid: ++this.boxUid, color, reserved: [], arrived: 0, phase: 'enter', t: 0, bounce: 0 };
    this.emit('boxEnter', { slot });
    this.pullFromTray();
  }

  // Тупик по цвету: пустой лоток, под который сейчас нечего положить, сменяется нужным цветом — бесплатно, вместо штрафа сердцем
  swapEmptyBox() {
    const cnt = new Array(NCOLORS).fill(0);
    for (const id of this.tray) if (id !== null) cnt[this.screws[id].color]++;
    for (const s of this.accessible()) cnt[s.color]++;
    for (let i = 0; i < 2; i++) {
      const b = this.boxes[i];
      if (!b || b.phase !== 'idle' || b.reserved.length || cnt[b.color]) continue;
      let best = -1;
      for (let c = 0; c < NCOLORS; c++) if (this.pool[c] > 0 && cnt[c] > 0 && (best < 0 || cnt[c] > cnt[best])) best = c;
      if (best < 0) return false;
      this.pool[b.color]++; this.pool[best]--;
      this.boxes[i] = { uid: ++this.boxUid, color: best, reserved: [], arrived: 0, phase: 'enter', t: 0, bounce: 0 };
      this.emit('boxEnter', { slot: i });
      this.pullFromTray();
      return true;
    }
    return false;
  }

  // Пара, второй винтик которой накрыт, а других ходов нет (деталь закачалась и закрыла его): расцепляем, иначе дверь не пройти
  unpairDead() {
    const none = this.phase !== 'board' || this.isBusy() || this.screws.some(s => this.isFree(s));
    const s = none ? null : this.screws.find(q => this.pairMate(q) && !this.blocker(q) && !this.lockReason(q, true));
    if (!s) { this.pairT = 0; return; }
    this.pairT = (this.pairT || 0) + DT;
    if (this.pairT < 0.5) return;
    this.pairT = 0;
    const m = this.screws[s.mate];
    s.mate = m.mate = -1; s.wiggle = m.wiggle = 1;
    this.coverDirty = true;
    this.emit('pairBreak', { screw: s, mate: m });
  }

  pullFromTray() {
    for (let i = 0; i < this.tray.length; i++) {
      const id = this.tray[i];
      if (id === null) continue;
      const s = this.screws[id];
      if (s.state !== 'tray') continue;
      const bi = this.findBoxFor(s.color);
      if (bi < 0) continue;
      const b = this.boxes[bi];
      b.reserved.push(s.id);
      s.state = 'fly'; s.t = 0;
      s.from = { kind: 'tray', slot: i };
      s.to = { kind: 'box', box: bi, uid: b.uid, slot: b.reserved.length - 1 };
      this.tray[i] = null;
      this.emit('trayToBox', { screw: s });
    }
  }

  // ---------- Ввод ----------
  mistake(s, reason, plate = null) {
    this.mistakes++; this.slips++;
    s.wiggle = 1; if (plate) plate.wiggle = 1;
    this.streak = 0;
    this.emit('mistake', { screw: s, reason, plate });
  }

  tapAt(x, y) {
    if (this.state !== 'play') return null;
    let best = null, bestD = Infinity, bestFree = false;
    for (const s of this.screws) {
      if (s.state !== 'in') continue;
      const w = this.screwPos(s);
      const d = Math.hypot(w.x - x, w.y - y);
      if (d > TAP_R) continue;
      const free = !this.blocker(s);
      // винтик сверху (не перекрытый) приоритетнее
      if ((free && !bestFree) || (free === bestFree && d < bestD)) { best = s; bestD = d; bestFree = free; }
    }
    if (!best) return null;
    const s = best;
    const bl = this.blocker(s);
    if (bl) { this.mistake(s, 'blocked', bl); return s; }
    const lr = this.lockReason(s);
    if (lr) {
      this.mistake(s, lr, lr === 'latch' ? this.clampOf(s) : null);
      if (lr === 'chain') this.screws[s.chainPrev].wiggle = 1;
      if (lr === 'pair') this.screws[s.mate].wiggle = 1;
      if (lr === 'ice') for (const id of this.plates[s.plate].frost) if (this.screws[id].state === 'in') this.screws[id].wiggle = 1;   // покачать ледяной — «вот кто держит»
      return s;
    }
    if (this.charged(s)) { this.mistake(s, 'shock'); return s; }
    this.tapScrew(s, true);
    return s;
  }

  // «Призрак»: самая верхняя деталь под пальцем (только та, что что-то накрывает)
  plateAt(x, y) {
    let best = null;
    for (const p of this.plates) {
      if ((p.state !== 'fixed' && p.state !== 'pend') || p.ghost > 0 || plateDist(p, x, y) > 0) continue;
      if (!best || p.z > best.z) best = p;
    }
    // #89: деталь, что ничего не накрывает (часто засов), не выбирается — заряд не тратится впустую.
    // Только верхняя под пальцем: раньше тап по такой планке «проваливался» и прятал засов под ней (слон, свободный режим)
    if (best && !this.screws.some(s => s.state === 'in' && this.plates[s.plate].z < best.z && (w => plateDist(best, w.x, w.y) < HEAD_R - 2)(this.screwPos(s)))) return null;
    return best;
  }
  ghostPlate(p) { p.ghost = GHOST_T; this.ghostAny = true; this.coverDirty = true; this.emit('ghost', { plate: p }); }

  // k — сколько «капсул» заряда добавить; на пересечении единицы — событие для вспышки кнопки
  addCharge(k) {
    for (const ab in CHARGE_BOX) {
      const was = this.charge[ab];
      this.charge[ab] = Math.min(1, was + CHARGE_BOX[ab] * k * this.chargeK);
      if (was < 1 && this.charge[ab] >= 1) this.emit('charged', { ab });
    }
  }

  snapshot() {
    const keep = ['plates', 'screws', 'tray', 'boxes', 'pool', 'boxUid', 'streak', 'traySlots', 'extraSlots', 'ammo', 'latchOpen'];
    const snap = {};
    for (const k of keep) snap[k] = structuredClone(this[k]);
    this.history.push(snap);
    if (this.history.length > 300) this.history.shift();   // Перемотка бесконечна (пользователь 11-09)
  }

  tapScrew(s, user = false) {
    if (this.state !== 'play' || !this.isFree(s) || this.charged(s)) return false;
    if (s.type === 'rust' && s.hp > 1) {
      if (user) this.snapshot();
      s.hp--; s.wiggle = 1;
      this.emit('rustHit', { screw: s });
      return true;
    }
    const need = this.need(s);
    if (this.room(s.color) < need && user && this.emergency > 0) {   // аварийная ячейка вместо проигрыша
      this.emergency--; this.traySlots++; this.tray.push(null);
      this.emit('emergency');
    }
    if (this.room(s.color) < need && user && this.stuckWait && this.hearts > 1) {   // тупик ждал игрока: тап по винтику — ячейка за ❤, винтик ложится в неё
      this.stuckWait = false; this.traySlots++; this.tray.push(null);
      this.emit('stuckSlot');
      this.loseHeart('stuck');
    }
    if (this.room(s.color) < need) {
      s.wiggle = 1; if (need > 1) this.screws[s.mate].wiggle = 1;
      this.emit('noSpace', { screw: s });
      if (user) this.loseHeart('full', s);
      return false;
    }
    if (user) this.snapshot();
    const mate = this.pairMate(s);
    this.unscrew(s);
    if (mate) { this.unscrew(mate); this.emit('pairOut', { screw: s, mate }); }
    if (s.type === 'magnet') {
      const pulled = [];
      // тянет ещё два обычных винтика цветов текущих капсул (особые не трогает): сначала открытые, а если их нет — даже из-под деталей (засов, лёд и цепь держат по-прежнему)
      const can = o => o !== s && o.type === 'normal' && o.state === 'in' && !this.pairMate(o) && !(o.type === 'rust' && o.hp > 1) && !this.charged(o) && !this.lockReason(o, true) && this.findBoxFor(o.color) >= 0;
      for (let n = 0; n < 2; n++) {
        const o = this.screws.find(q => can(q) && !this.blocker(q)) || this.screws.find(can);
        if (!o) break;
        this.unscrew(o); pulled.push(o);
      }
      this.emit('magnet', { screw: s, pulled });
    }
    if (s.type === 'bomb') this.explode(s);
    return true;
  }

  // Взрыв: ломает связи в радиусе — ржавчина слетает, лёд колется, цепи рвутся. Винтики не выбивает (лоток не переполнится);
  // детали, которые уже падают, разлетаются от центра, висящие — раскачиваются, закреплённые — вздрагивают
  explode(s, delay = 0) {
    const x = s.from.x, y = s.from.y, R = BOMB_R, broke = [];
    const near = o => { const w = this.screwPos(o); return Math.hypot(w.x - x, w.y - y) < R; };
    for (const o of this.screws) {
      if (o.state !== 'in' || o === s) continue;
      const w = this.screwPos(o), prev = o.chainPrev >= 0 ? this.screws[o.chainPrev] : null;
      if (prev && prev.state === 'in' && (near(o) || near(prev))) { const a = this.screwPos(prev); o.chainPrev = -1; broke.push({ kind: 'chain', x: w.x, y: w.y, x2: a.x, y2: a.y }); }
      if (!near(o)) continue;
      if (o.type === 'rust' && o.hp > 1) { o.hp = 1; o.wiggle = 1; broke.push({ kind: 'rust', x: w.x, y: w.y }); }
      if (o.type === 'frozen' && this.plates.some(p => p.frost.includes(o.id))) {
        for (const p of this.plates) p.frost = p.frost.filter(id => id !== o.id);
        o.wiggle = 1; broke.push({ kind: 'ice', x: w.x, y: w.y });
      }
    }
    const own = this.plates[s.plate];
    // выбивает до двух открытых обычных винтиков (сначала со своей детали — чтобы она разлетелась, потом ближние) 
    const popped = [], dist = o => { const w = this.screwPos(o); return Math.hypot(w.x - x, w.y - y); };
    // со своей детали — и в лоток, если там после этого останется свободная ячейка (тупика взрыв не создаёт)
    const fits = o => o.type === 'blank' || this.findBoxFor(o.color) >= 0 || (o.plate === s.plate && this.tray.filter(v => v === null).length >= 2);
    const can = o => o.state === 'in' && (o.type === 'normal' || o.type === 'blank' || (o.type === 'rust' && o.hp <= 1)) && (dist(o) < R || o.plate === s.plate) && this.isFree(o) && !this.charged(o) && !this.pairMate(o) && fits(o);
    for (let n = 0; n < 2; n++) {
      const o = this.screws.filter(can).sort((a, b) => (a.plate === s.plate ? 0 : 1) - (b.plate === s.plate ? 0 : 1) || dist(a) - dist(b))[0];
      if (!o) break;
      o.byAbil = true; this.unscrew(o); popped.push(o);
    }
    // засов в радиусе: взрыв срывает его скобы — створки под ним свободны (винтики засова остаются на месте)
    for (const L of this.plates) {
      if (L.kind !== 'latch' || L.state !== 'fixed' || L.broken || plateDist(L, x, y) > R) continue;
      L.broken = true; L.claws = []; L.wiggle = 1;
      broke.push({ kind: 'latch', x: L.x, y: L.y });
    }
    // цепная реакция: взрывчатые в радиусе вылетают и рвутся следом (если им есть место)
    const chained = [];
    for (const o of this.screws) {
      if (o.type !== 'bomb' || o.state !== 'in' || dist(o) >= R || this.pairMate(o)) continue;
      if (this.findBoxFor(o.color) < 0 && this.tray.filter(v => v === null).length < 2) continue;
      o.byAbil = true; this.unscrew(o); chained.push(o);
    }
    // своя деталь (её держал только взрывчатый) разлетается на куски; держат другие — вздрагивает
    let shatter = null;
    if (own.state === 'fall' && own.kind !== 'latch') { shatter = { id: own.id, x: own.x, y: own.y, w: own.w, h: own.h, angle: own.angle }; own.state = 'gone'; }
    else if (own.state === 'fixed') own.wiggle = 1;
    for (const p of this.plates) {
      const d = plateDist(p, x, y); if (d > R) continue;
      const dx = p.x - x, dy = p.y - y, L = Math.hypot(dx, dy) || 1, k = 1 - Math.max(0, d) / R, sd = dx >= 0 ? 1 : -1;
      if (p.state === 'fall') { const m = Math.min(1, Math.sqrt(30000 / (p.w * p.h))); p.vx += dx / L * (450 + 550 * k) * m; p.vy += (dy / L * 350 * k - 450 - 350 * k) * m; p.omega += sd * (4 + 7 * k) * m; }   // большие створки тяжелее: отлетали слишком сильно (пользователь 11-10), мелкие — как раньше
      else if (p.state === 'pend') p.omega += sd * (3 + 4 * k);
      else if (p.state === 'fixed') p.wiggle = 1;
    }
    this.coverDirty = true;
    this.emit('boom', { screw: s, x, y, r: R, broke, shatter, popped, delay });
    chained.forEach((o, i) => this.explode(o, delay + 0.22 * (i + 1)));
  }

  unscrew(s) {
    const bi = s.type === 'blank' ? -1 : this.findBoxFor(s.color);
    let to;
    if (s.type === 'blank') {   // бесцветный: улетает с поля вверх, мимо капсул и лотка
      const w0 = this.screwPos(s); to = { kind: 'away', x: w0.x + (w0.x < BOARD_W / 2 ? -1 : 1) * 260, y: -420 };
    } else if (bi >= 0) {
      const b = this.boxes[bi];
      b.reserved.push(s.id);
      to = { kind: 'box', box: bi, uid: b.uid, slot: b.reserved.length - 1 };
    } else {
      const ti = this.tray.indexOf(null);
      this.tray[ti] = s.id;
      to = { kind: 'tray', slot: ti };
      this.streak = 0;
    }
    const p = this.plates[s.plate];
    const w = this.screwPos(s);
    s.state = 'unscrew'; s.t = 0;
    s.from = { kind: 'board', x: w.x, y: w.y, angle: p.angle + s.decor };
    s.to = to;
    this.emit('unscrew', { screw: s, toBox: to.kind === 'box' });
    if (s.type === 'frozen') this.emit('thaw', { screw: s, plates: this.plates.filter(q => q.frost.includes(s.id) && q !== p) });
    for (const h of [s, ...s.pins]) {
      const q = this.plates[h.plate];
      q.screws--;
      if (q.screws === 1 && q.kind !== 'latch') this.toPendulum(q);
      else if (q.screws === 0) this.toFall(q);
    }
    this.coverDirty = true;
    if (this.phase === 'board' && !this.screws.some(q => q.state === 'in')) this.lastScrew(w);
  }

  // Смахивание пальцем: висящая на одном винтике деталь раскачивается вслед за пальцем, падающую — подталкивает.
  // (x, y) — точка на поле, (vx, vy) — скорость пальца, ед./с. Возвращает задетую деталь
  nudge(x, y, vx, vy) {
    let top = null;
    for (const p of this.plates) if ((p.state === 'pend' || p.state === 'fall') && plateDist(p, x, y) < 14 && (!top || p.z > top.z)) top = p;
    if (!top) return null;
    if (top.state === 'pend') {
      const rx = x - top.pivot.x, ry = y - top.pivot.y, r2 = Math.max(900, rx * rx + ry * ry);
      const w = Math.max(-11, Math.min(11, (rx * vy - ry * vx) / r2));
      top.omega += (w - top.omega) * 0.35;
    } else {
      top.vx += vx * 0.12; top.vy += vy * 0.12; top.omega += (vx >= 0 ? 1 : -1) * 0.4;
    }
    return top;
  }

  // Последний винтик двери: падающие детали подлетают и разлетаются веером — салют (main даёт замедление)
  lastScrew(w) {
    for (const p of this.plates) {
      if (p.state !== 'fall') continue;
      const sd = p.x >= BOARD_W / 2 ? 1 : -1;
      p.vx += sd * (120 + this.rng() * 200); p.vy = Math.min(p.vy, 0) - 420 - this.rng() * 260; p.omega += sd * (2 + this.rng() * 3);   // тяжелее: створки разлетались слишком легко (пользователь 11-10)
    }
    this.emit('lastScrew', { x: w.x, y: w.y });
  }

  // Последний винт, держащий деталь: свой или винт стыка сверху (координаты — в этой детали)
  holdOf(p) {
    for (const s of this.screws) {
      if (s.state !== 'in') continue;
      if (s.plate === p.id) return s;
      const h = s.pins.find(h => h.plate === p.id);
      if (h) return h;
    }
    return null;
  }

  toPendulum(p) {
    const r = this.holdOf(p);
    const w = localToWorld(p, r.lx, r.ly);
    p.pivot = { x: w.x, y: w.y, lx: r.lx, ly: r.ly };
    p.state = 'pend'; p.omega = 0;
    this.emit('pendulum', { plate: p });
  }

  toFall(p) {
    if (p.kind === 'latch') {   // засов уезжает вбок с лязгом
      const dir = p.id % 2 ? 1 : -1;   // вдоль своей оси (наклонённый — по диагонали)
      p.state = 'slide'; p.vx = dir * 1500 * Math.cos(p.angle); p.vy = dir * 1500 * Math.sin(p.angle); p.fallT = 0;
      this.latchOpen++;
      // створки, которые больше ничто не держит, — свободны
      const freed = this.plates.filter(q => q.clampBy && q.clampBy.includes(p.id) && q.clampBy.every(id => this.plates[id].state !== 'fixed'));
      this.emit('latchOpen', { plate: p, boom: !!p.broken, open: this.latchOpen, total: this.latches, freed: this.screws.filter(s => s.state === 'in' && freed.includes(this.plates[s.plate])) });
      return;
    }
    let vx = 0, vy = 0;
    if (p.state === 'pend') {
      const rx = p.x - p.pivot.x, ry = p.y - p.pivot.y;
      vx = -ry * p.omega; vy = rx * p.omega;
    }
    p.vx = vx + (this.rng() - 0.5) * 140;
    p.vy = vy - 60 - this.rng() * 80;
    p.omega += (this.rng() - 0.5) * 3;
    p.state = 'fall'; p.fallT = 0;
    this.emit('plateFall', { plate: p });
    if (p.glass) this.emit('glassBreak', { plate: p });
  }

  // минус сердце (полный лоток или тупик); последнее — поражение
  loseHeart(reason, s = null) {
    this.hearts = Math.max(0, this.hearts - 1);
    this.mistakes++; this.heartsLost++; this.streak = 0;
    this.emit('heartLost', { reason, screw: s, hearts: this.hearts });
    if (this.hearts <= 0) { this.state = 'lost'; this.emit('lose', { reason: 'full' }); }
  }

  // ---------- Бустеры и способности ----------
  addSlot() {
    if (this.extraSlots >= MAX_EXTRA_SLOTS) return false;
    this.extraSlots++; this.traySlots++; this.tray.push(null);
    return true;
  }
  continueGame() {
    if (this.phase === 'boss') {
      const F = this.fight;
      F.hearts = Math.max(F.hearts, 2);
      F.cast = null; F.warn = 0; F.slowmo = 1; F.castFast = 1; F.noDamage = false;   // висящий замах ломал полосу каста
      F.gears = [];
      for (let c = 0; c < this.colors; c++) this.ammo[c] += 3;
      this.state = 'play'; this.fixPoints(); F.atkT = F.period;
      this.emit('continue');
      return;
    }
    this.traySlots += 1; this.tray.push(null);   // за рекламу на двери: +1 ячейка и +1 сердце (было +2 и полные сердца, пользователь 11-03)
    this.hearts = Math.min(this.maxHearts, this.hearts + 1);
    this.state = 'play';
    this.emit('continue');
  }

  // Финальная точка уровня: штурвал поворачивается сам через миг после последнего винтика (ручное открытие убрано по отзыву)
  turnWheel() {
    if (this.phase !== 'finale' || this.state !== 'play') return false;
    this.phase = 'turning'; this.turnT = 0;
    this.emit('turn');
    return true;
  }

  canUndo() { return this.phase === 'board' && this.history.length > 0; }
  undo() {
    const snap = this.history.pop();
    if (!snap) return false;
    for (const k in snap) this[k] = snap[k];
    // летящие винтики приземляем сразу, чтобы не было «полёта» из прошлого
    for (const s of this.screws) if (s.state === 'unscrew' || s.state === 'fly') { s.t = 1; this.arrive(s); }
    if (this.state === 'lost') { this.state = 'play'; this.hearts = Math.max(1, this.hearts); }   // перемотка спасает и от поражения
    this.coverDirty = true;
    this.emit('undo');
    return true;
  }

  // Магнит: все доступные винтики цвета активных коробок летят в них
  magnetPull() {
    let n = 0;
    for (let i = 0; i < 2; i++) {
      const b = this.boxes[i];
      if (!b || !(b.phase === 'idle' || b.phase === 'enter')) continue;
      const cand = this.screws.filter(s => s.color === b.color && this.isFree(s));
      for (const s of cand) {
        if (b.reserved.length >= 3) break;
        s.hp = 1;
        s.byAbil = true;   // винтики, снятые способностью, ману не дают — иначе магнит заряжал сам себя
        this.unscrew(s); n++;
      }
    }
    if (n) this.emit('magnetAbility', { n });
    return n > 0;
  }
  slow() { this.slowT = SLOW_TIME; this.emit('slow'); return true; }

  // Подсказка: доступный винтик под активную коробку, иначе тот, что откроет больше всего
  hint() {
    const acc = this.accessible();
    if (!acc.length) return null;
    const match = acc.filter(s => this.findBoxFor(s.color) >= 0);
    if (match.length) {
      match.sort((a, b) => (a.type === 'magnet' ? -1 : 0) - (b.type === 'magnet' ? -1 : 0) || this.plates[a.plate].screws - this.plates[b.plate].screws);
      return match[0];
    }
    const blockedBy = new Map();
    for (const s of this.screws) {
      if (s.state !== 'in') continue;
      const bl = this.blockers(s);
      if (bl.length === 1) blockedBy.set(bl[0].id, (blockedBy.get(bl[0].id) || 0) + 1);
    }
    let best = acc[0], bv = -1;
    for (const s of acc) {
      const p = this.plates[s.plate];
      const v = (blockedBy.get(p.id) || 0) / p.screws + (p.screws === 1 ? 0.5 : 0) + (s.type === 'frozen' ? 1 : 0);
      if (v > bv) { bv = v; best = s; }
    }
    return best;
  }

  // ---------- Симуляция ----------
  // Мастерская посреди уровня (кнопка в игре на широком экране): купленное действует сразу, а не со следующей двери.
  // Добавляем только прибавку к тому, что уже было при старте, — ячейки и сердца, полученные в игре, не теряются
  applyUpgrades(opt) {
    const dTray = (opt.extraTray ?? 0) - (this.upTray ?? this.baseExtra ?? 0);
    if (dTray > 0) { for (let i = 0; i < dTray; i++) { this.traySlots++; this.tray.push(null); } }
    this.upTray = opt.extraTray ?? 0;
    const dArmor = (opt.armor ?? 0) - this.armor;
    if (dArmor > 0) {
      this.armor += dArmor; this.maxHearts += dArmor; this.hearts += dArmor;
      if (this.fight && this.fight.maxHearts != null) { this.fight.maxHearts += dArmor; this.fight.hearts += dArmor; }   // в бою сердца у героя свои
    }
    this.shotK = opt.shotK ?? this.shotK;
    this.power = Math.max(this.power, opt.power ?? 0);
    this.shieldHits = Math.max(this.shieldHits, 1 + (opt.shield ?? 0));
    this.shieldCd = Math.min(this.shieldCd, (SHIELD_CD - 2 * (opt.shield ?? 0)) * 0.6);
    this.superN = Math.max(this.superN, SUPER_N + (opt.super ?? 0));
    this.superCd = Math.min(this.superCd, SUPER_CD - 3 * (opt.super ?? 0));
  }

  update(dt) {
    this.acc = (this.acc || 0) + Math.min(dt, 0.1);
    while (this.acc >= DT) { this.step(DT); this.acc -= DT; }
  }

  step(dt) {
    this.time += dt;
    if (this.slowT > 0) this.slowT = Math.max(0, this.slowT - dt);
    const pdt = this.slowT > 0 ? dt * 0.25 : dt;   // замедление: маятники еле качаются
    let pendMoving = false;
    for (const p of this.plates) {
      if (p.wiggle > 0) p.wiggle = Math.max(0, p.wiggle - dt * 3);
      if (p.ghost > 0) { p.ghost -= dt; if (p.ghost <= 0) { p.ghost = 0; this.coverDirty = true; this.ghostAny = this.plates.some(q => q.ghost > 0); this.emit('ghostEnd', { plate: p }); } }
      if (p.state === 'pend') {
        const c = Math.cos(p.angle), s = Math.sin(p.angle);
        const { lx, ly } = p.pivot;
        let rx = -(c * lx - s * ly), ry = -(s * lx + c * ly);
        const im = (p.w * p.w + p.h * p.h) / 12 + rx * rx + ry * ry;
        p.alpha = G * rx / im;
        p.omega += p.alpha * pdt;
        p.omega *= 1 - DAMP * pdt;
        p.angle += p.omega * pdt;
        const c2 = Math.cos(p.angle), s2 = Math.sin(p.angle);
        p.x = p.pivot.x - (c2 * lx - s2 * ly);
        p.y = p.pivot.y - (s2 * lx + c2 * ly);
        if (Math.abs(p.omega) > 0.05 || Math.abs(p.alpha) > 0.6) pendMoving = true;
      } else if (p.state === 'slide') {
        p.fallT += dt; p.x += p.vx * dt; p.y += (p.vy || 0) * dt;
        if (Math.hypot(p.x - BOARD_W / 2, p.y - BOARD_H / 2) > BOARD_W + p.w) p.state = 'gone';
      } else if (p.state === 'fall') {
        p.fallT += dt;
        p.vy += G * dt;
        p.x += p.vx * dt; p.y += p.vy * dt;
        p.angle += p.omega * dt;
        if (p.y - Math.max(p.w, p.h) / 2 > BOARD_H + 520) { p.state = 'gone'; }
      }
    }
    this.pendMoving = pendMoving;

    for (const s of this.screws) {
      if (s.wiggle > 0) s.wiggle = Math.max(0, s.wiggle - dt * 3);
      if (s.state === 'unscrew') {
        s.t += dt;
        if (s.t >= T_UNSCREW) { s.state = 'fly'; s.t = 0; }
      } else if (s.state === 'fly') {
        s.t += dt / T_FLY;
        if (s.t >= 1) { s.t = 1; this.arrive(s); }
      }
    }

    for (let i = 0; i < 2; i++) {
      const b = this.boxes[i];
      if (!b) continue;
      b.t += dt;
      if (b.bounce > 0) b.bounce = Math.max(0, b.bounce - dt * 4);
      if (b.phase === 'enter' && b.t >= T_ENTER) { b.phase = 'idle'; b.t = 0; }
      else if (b.phase === 'close' && b.t >= T_CLOSE) { b.phase = 'leave'; b.t = 0; this.emit('boxLeave', { slot: i }); }
      else if (b.phase === 'leave' && b.t >= T_LEAVE) {
        for (const id of b.reserved) this.screws[id].state = 'done';
        this.boxes[i] = null;
        this.spawnBox(i);
      }
    }

    if (this.phase === 'boss' && this.state === 'play') this.stepBoss(dt);
    if (this.phase === 'finale' && this.state === 'play') { this.turnT += dt; if (this.turnT >= FINALE_PAUSE) this.turnWheel(); }
    if (this.phase === 'turning' && this.state === 'play') {
      this.turnT += dt;
      if (this.turnT >= WHEEL_T) { this.state = 'won'; this.emit('win'); }
    }

    this.coverTimer -= dt;
    if (this.coverDirty || (pendMoving && this.coverTimer <= 0)) {
      this.updateCoverage();
      this.coverDirty = false; this.coverTimer = 0.3;   // только для полоски прогресса; сетка 30×40 по контурам деталей на телефоне дорогая
    }

    if (this.state === 'play') { this.checkWin(); this.checkLose(); }
  }

  // ---------- Бой с боссом ----------
  // Враг стоит перед игроком и ходит влево-вправо; на нём горят цветные точки. Выбираешь цвет
  // снаряда в пуле, оттягиваешь рогатку и отпускаешь — винтик летит по дуге. Попал в точку своего
  // цвета — урон. По таймеру враг замахивается и швыряет шестерню: её можно сбить выстрелом,
  // иначе минус сердце. Попадание в точку во время замаха сбивает бросок.
  // Только для разработчика (?dev=1, кнопка на карте): доска считается пройденной — все винтики в патроны, сразу бой.
  devSkipBoard() {
    if (!this.bossCfg || this.phase !== 'board') return;
    for (const s of this.screws) if (s.state !== 'done') { if (s.color >= 0 && s.color < NCOLORS) this.ammo[s.color]++; s.state = 'done'; }   // бесцветные (цвет NCOLORS) снарядами не становятся: было HP NaN у стража
    for (const p of this.plates) p.state = 'gone';
    this.boxes[0] = this.boxes[1] = null;
    this.startBoss();
  }
  startBoss() {
    const cfg = this.bossCfg;
    const total = this.ammo.reduce((a, b) => a + b, 0);
    const hp = cfg.hp ?? Math.max(5, Math.round(total * (cfg.hpK ?? 0.5)));   // cfg.hp — фиксированное HP (Часовщик 40, пользователь)
    // запасной ящик: снаряды поверх собранных (HP босса от них не растёт), раскладываются по собранным цветам
    const have = this.ammo.map((n, c) => n > 0 ? c : -1).filter(c => c >= 0);
    for (let k = 0; k < this.ammoBonus && have.length; k++) this.ammo[have[k % have.length]]++;
    if (!have.length && cfg.belt) for (let c = 0; c < this.colors; c++) this.ammo[c] = 1;   // ничего не собрано — лента всё равно из всех цветов
    this.phase = 'boss';
    this.sel = -1;
    this.fight = {
      ch: cfg.ch, hp, max: hp, hearts: this.maxHearts, maxHearts: this.maxHearts,
      points: [], magnetShots: 0,
      wall: cfg.ch === 1 ? { x: BOSS_CX, hp: WALL_HP, broken: 0, hitT: 0 } : null,
      period: cfg.period, attacks: cfg.attacks, nPoints: cfg.points,
      atkT: cfg.period + 1.6, warnMax: 2.4, warn: 0, cast: null, slowmo: 1, noDamage: false,
      freeze: { c: -1, t: 0 }, introT: INTRO_T, hitT: 0, lunge: 0, hold: false,
      shots: [], gears: [], ox: 0, sway: SWAY[cfg.ch], gearT: GEAR_T[cfg.ch], swayT: 0, gearTime: 1,
      belt: cfg.belt ? [] : null,
      deflect: this.deflect, volley: 0, volleyLeft: 0, clock2: 0, aval: null, oil: null, wind: null, stopT: 0,
      arc: cfg.ch === 3 ? { t: 0 } : null, webs: [],
      pend: cfg.ch === 4 ? { ph: 0, w: PEND.W } : null, rage: false,
      shield: cfg.ch >= SHIELD_AT ? { on: 0, t: 0, cd: 0 } : null, sup: cfg.ch >= SUPER_AT ? { left: 0, cd: 0 } : null,
    };
    if (this.rush) {   // босс-раш (#95): движение и шестерни на 30% быстрее, атаки чаще, замах короче
      const F = this.fight;
      F.speedK = RUSH_MOVE; F.gearT /= RUSH_K; F.period /= RUSH_K * RUSH_ATK; F.warnMax /= RUSH_K;
      F.atkT = F.warnMax + 0.4;   // бешеные (пользователь 11-03): замах почти сразу после появления, без долгой паузы
    }
    if (cfg.ch === 3 && !this.rush) this.fight.atkT += 2;   // паук начинает залпом двух шестерней (#94) — даём осмотреться
    if (this.fight.belt) this.fillBelt();
    for (let i = 0; i < cfg.points; i++) this.spawnPoint();
    this.emit('bossEnter');
  }

  // сдвиг босса по горизонтали через dt секунд (бот берёт упреждение)
  // перебежки паука: рывок 0,45 с на новое место, потом стоит; по горизонтали ±68 (шире — лапы уходят за край), по вертикали ±70
  spiderAt(t) {
    const SEG = 2.2, n = Math.floor(t / SEG), k = Math.min(1, (t - n * SEG) / 0.45), e = k * k * (3 - 2 * k);
    const X = i => i < 0 ? 0 : Math.sin(i * 2.7 + 0.4) * 68, Y = i => i < 0 ? 0 : Math.cos(i * 1.9 + 1) * 70;   // первая перебежка — из центра, где приземлился после прыжка (без скачка, #68)
    return { x: X(n - 1) + (X(n) - X(n - 1)) * e, y: Y(n - 1) + (Y(n) - Y(n - 1)) * e };
  }
  bossOy(dt = 0) { const F = this.fight; return F.ch === 3 ? this.spiderAt(F.swayT + dt).y : 0; }
  bossOx(dt = 0) {
    const F = this.fight, t = F.swayT + dt;
    if (F.ch === 3) {   // паук бегает рывками: перебежки — spiderAt (вместо телепорта)
      return this.spiderAt(t).x;
    }
    if (F.ch === 4) {   // Часовщик: три наложенных качания разной частоты — ход рваный, предугадать труднее
      const r = Math.min(1, t / 1.2);   // ход набирается за 1,2 с — приземлился в центре и оттуда пошёл (без скачка вбок)
      return (0.55 * Math.sin(t * 1.1) + 0.3 * Math.sin(t * 2.7 + 1.3) + 0.2 * Math.sin(t * 4.6 + 0.5)) * F.sway * r * r * (3 - 2 * r);
    }
    return Math.sin(t * 0.9) * F.sway;
  }
  pointPos(pt, ox = this.fight.ox, oy = this.fight.oy || 0) {
    const a = BOSS_ANCHORS[this.fight.ch][pt.a];
    const k = BOSS_KS[this.fight.ch], off = (this.fight.rigOff && this.fight.rigOff[pt.a]) || [0, 0];   // rigOff — сдвиг части рига (кладёт render; у бота его нет)
    return { x: BOSS_CX + ox + (a[0] + off[0]) * k, y: BOSS_CY + oy + (a[1] + off[1]) * k };
  }
  // где будет заслонка через dt секунд
  wallX(dt = 0) { return BOSS_CX + Math.sin((this.fight.swayT + dt) * 1.3 + 1) * 215; }
  // тесла-дуга паука: фаза цикла через dt секунд; on — под током, warn — трещит перед разрядом
  arcPhase(dt = 0) { return (this.fight.arc.t + dt) % ARC_T; }
  arcOn(dt = 0) { return !!this.fight.arc && this.arcPhase(dt) >= ARC_T - ARC_ON; }
  arcWarn() { const F = this.fight; if (!F.arc) return 0; const ph = this.arcPhase(); return ph >= ARC_T - ARC_ON - ARC_WARN && ph < ARC_T - ARC_ON ? (ph - (ARC_T - ARC_ON - ARC_WARN)) / ARC_WARN : 0; }
  // груз маятника через dt секунд
  pendPos(dt = 0) {
    const P = this.fight.pend, a = PEND.A * Math.sin(P.ph + dt * P.w);
    return { x: PEND.x + Math.sin(a) * PEND.L, y: PEND.y + Math.cos(a) * PEND.L, a };
  }
  // свободен ли путь снаряда с оттяжкой (px, py) на время T: дуга, паутина, маятник, заслонка (для бота)
  pathClear(px, py, T) {
    const F = this.fight, k = Math.min(1, PULL_MAX / Math.hypot(px, py));
    let x = SLING.x, y = SLING.y, vx = px * k * SLING_K, vy = py * k * SLING_K;
    const ax = F.wind && F.wind.t > T ? F.wind.a : 0, h = 1 / 60;
    for (let t = 0; t < T; t += h) {
      const py0 = y;
      vy += PG * h; vx += ax * h; x += vx * h; y += vy * h;
      if (F.arc && (py0 - ARC_Y) * (y - ARC_Y) <= 0 && this.arcOn(t)) return false;
      if (F.webs.some(w => w.t > t && Math.hypot(w.x - x, w.y - y) < w.r + 18)) return false;
      if (F.pend) { const b = this.pendPos(t); if (Math.hypot(b.x - x, b.y - y) < PEND.R + 26) return false; }
      if (F.wall && F.wall.broken <= 0 && Math.abs(x - this.wallX(t)) < WALL_W / 2 + 16 && Math.abs(y - WALL_Y) < WALL_H / 2 + 10) return false;
    }
    return true;
  }
  // Ярость: Часовщик — один раз на половине здоровья; Крыс — на 30% (RAT_RAGE_AT)
  enrage() {
    const F = this.fight;
    F.rage = true; F.period *= 0.72; F.nPoints = Math.min(MAX_POINTS, F.nPoints + 1); if (F.sway) F.sway *= 1.3;
    if (F.ch === 0) F.speedK = 1.8;   // Крыс в ярости мечется быстрее и атакует чаще, но по одной шестерне (пары убраны, пользователь 11-22)
    if (F.pend) F.pend.w *= 1.35;
    F.atkT = Math.min(F.atkT, F.warnMax + 1.2);
    this.fixPoints();
    this.emit('rage');
  }
  // способность «Магнит» в бою: три следующих снаряда сами доводятся до части своего цвета
  bossMagnet() { this.fight.magnetShots = 3; this.emit('bossMagnet'); return true; }
  // щит героя: заслонка перед рогаткой принимает shieldHits ударов (шестерни, часы, глыбы), времени не ограничен
  useShield() {
    const S = this.fight && this.fight.shield;
    if (!S || !this.canFire() || S.cd > 0 || S.on > 0) return false;
    S.on = this.shieldHits; S.t = Infinity;
    this.emit('shieldUp', { hits: S.on });
    return true;
  }
  // супер-снаряды: текущий и следующие летят сквозь любые преграды и бьют любую горящую часть, какого бы цвета она ни была
  useSuper() {
    const U = this.fight && this.fight.sup;
    if (!U || !this.canFire() || U.cd > 0 || U.left > 0) return false;
    U.left = this.superN;
    this.emit('superOn', { n: U.left });
    return true;
  }

  // какая горящая точка под (x, y): у боссов с частями тела — эллипс части с запасом, иначе круг HIT_R
  // color — снаряд пролетает сквозь части чужого цвета (иначе крупные части заслоняют дальние), отмечаем их в wrong
  pointAt(x, y, color = -1, shot = null) {
    const F = this.fight, parts = BOSS_PARTS[F.ch];
    let best = -1, be = 1;
    F.points.forEach((pt, i) => {
      const p = this.pointPos(pt);
      let e;
      if (parts) { const [, , rx, ry] = parts[pt.a]; const k = BOSS_KS[F.ch]; e = ((x - p.x) / (rx * k + 22)) ** 2 + ((y - p.y) / (ry * k + 22)) ** 2; }
      else e = Math.hypot(x - p.x, y - p.y) / HIT_R;
      if (e >= 1) return;
      if (color >= 0 && pt.color !== color && !pt.ice) { if (shot) shot.wrong = true; return; }
      if (e < be) { be = e; best = i; }
    });
    return best;
  }
  // снаряды цвета: в пуле, на ленте и уже в полёте
  avail(c) {
    const F = this.fight;
    return this.ammo[c] + (F ? F.shots.filter(s => s.color === c).length + (F.belt ? F.belt.filter(x => x === c).length : 0) : 0);
  }
  // Лента: добираем из боезапаса до BELT_N. Порядок случайный (вес — сколько осталось винтиков цвета),
  // но цвета горящих частей чуть вероятнее — чтобы стрелять было куда, а не только «в никуда».
  fillBelt() {
    const F = this.fight, B = F.belt;
    while (B.length < BELT_N) {
      let total = 0;
      const w = this.ammo.map((n, c) => { const v = n > 0 ? n * (F.points.some(p => p.color === c) ? 1.6 : 1) : 0; total += v; return v; });
      if (total <= 0) break;
      let r = this.rng() * total, color = 0;
      for (let c = 0; c < NCOLORS; c++) { r -= w[c]; if (w[c] > 0) color = c; if (r < 0) break; }
      B.push(color);   // снаряды бесконечные (BUGS #22): боезапас — только веса цветов, не расходуется
    }
    this.sel = B.length ? B[0] : -1;
  }
  // обучение: лента — только цвета уязвимых зон, по кругу (разные подряд), чтобы любой снаряд годился и стрелять без ожидания
  beltTint(colors) {
    const B = this.fight && this.fight.belt;
    const cs = [...new Set(colors)];
    if (!B || !cs.length) return;
    let k = Math.max(0, cs.indexOf(B[0]));
    for (let i = 0; i < B.length; i++) {
      if (i > 0 && cs.length > 1 && B[i] === B[i - 1]) B[i] = cs[(cs.indexOf(B[i - 1]) + 1) % cs.length];   // соседние — разных цветов
      else if (!cs.includes(B[i])) B[i] = cs[k++ % cs.length];
    }
    if (B.length) this.sel = B[0];
  }
  // обучение: первым в рогатке — снаряд одного из цветов colors (из ленты или боезапаса), чтобы после промаха не стрелять «не тем»
  beltFront(colors) {
    const B = this.fight && this.fight.belt;
    if (!B || !B.length || colors.includes(B[0])) return;
    const j = B.findIndex(c => colors.includes(c));
    if (j > 0) [B[0], B[j]] = [B[j], B[0]];
    else { const c = colors.find(c => this.ammo[c] > 0); if (c == null) return; B[0] = c; }
    this.sel = B[0];
  }

  spawnPoint(at = -1) {
    const F = this.fight;
    const used = new Set(F.points.map(p => p.a));
    let a = at;
    if (a < 0) {
      let free = BOSS_ANCHORS[F.ch].map((_, i) => i).filter(i => !used.has(i) && !(F.ch === 0 && i === 6));   // у крысы хвост не загорается (пользователь 11-10)
      if (!free.length) return null;
      const fresh = free.filter(i => !(F.recentA || []).includes(i));   // недавние места не повторяем, пока есть другие
      if (fresh.length) free = fresh;
      // корпус загорается вдвое чаще конечностей (пользователь: корпусу +10% за счёт конечностей); голове вес подобран так,
      // чтобы её доля осталась прежней — 1 из N частей (пользователь: проценты на голову не трогать)
      const T = BOSS_TIER[F.ch], TO = BOSS_TORSO[F.ch], wt = i => (T[i] === 3 ? 0 : TO.includes(i) ? 2 : 1);
      const hw = T.reduce((s, _, i) => s + wt(i), 0) / (T.length - 1);
      const w = free.map(i => (T[i] === 3 ? hw : wt(i))), sum = w.reduce((s, v) => s + v, 0);
      let r = this.rng() * sum; a = free[free.length - 1];
      for (let k = 0; k < free.length; k++) { r -= w[k]; if (r < 0) { a = free[k]; break; } }
      F.recentA = [a, ...(F.recentA || [])].slice(0, 3);
    }
    // на ленте: часть загорается цветом ближайшего снаряда, которому пока не во что стрелять
    // (текущий и следующий всегда найдут цель — поэтому бой с лентой честный)
    if (F.belt) {
      const have = F.points.filter(p => p.a !== a).map(p => p.color);
      for (let i = 0; i < Math.min(3, F.belt.length); i++) {
        if (F.ch === 0 && have.includes(F.belt[i])) continue;   // у крысы цвета зон не повторяются (пользователь 11-07)
        const k = have.indexOf(F.belt[i]);
        if (k >= 0) { have.splice(k, 1); continue; }
        if (i >= 2 && this.rng() < 0.5) break;
        return this.placePoint(a, F.belt[i]);
      }
    }
    // цвет — только из тех, что есть в пуле с запасом на уже горящие точки
    const need = new Array(NCOLORS).fill(0);
    for (const p of F.points) if (p.a !== a) need[p.color]++;
    const cand = [];
    let total = 0;
    for (let c = 0; c < NCOLORS; c++) { const extra = this.avail(c) - need[c]; if (extra > 0) { cand.push([c, extra]); total += extra; } }
    if (F.ch === 0 && cand.some(([c]) => !need[c])) { for (let i = cand.length - 1; i >= 0; i--) if (need[cand[i][0]]) { total -= cand[i][1]; cand.splice(i, 1); } }   // у крысы цвета зон не повторяются
    if (!cand.length) return null;
    let r = this.rng() * total, color = cand[cand.length - 1][0];
    for (const [c, w] of cand) { r -= w; if (r < 0) { color = c; break; } }
    return this.placePoint(a, color);
  }
  placePoint(a, color) {
    const F = this.fight;
    const pt = { a, color, shield: 0, pop: 1, ice: ICE[F.ch] && this.rng() < ICE[F.ch] ? 1 : 0 };
    const i = F.points.findIndex(p => p.a === a);
    if (i >= 0) F.points[i] = pt; else F.points.push(pt);
    return pt;
  }

  selectAmmo(c) {
    if (this.phase !== 'boss' || this.state !== 'play' || this.ammo[c] <= 0 || this.fight.belt) return false;
    this.sel = c;
    this.emit('select', { color: c });
    return true;
  }

  // можно ли сейчас стрелять (для рогатки в main)
  canFire() {
    const F = this.fight;
    return this.phase === 'boss' && this.state === 'play' && F.introT <= 0;
  }
  // Выстрел из рогатки: скорость = оттяжка × SLING_K (оттяжка не длиннее PULL_MAX)
  fire(px, py) {
    const F = this.fight;
    if (!this.canFire()) return false;
    if (this.sel < 0 || (F.belt ? !F.belt.length : this.ammo[this.sel] <= 0)) { this.emit('needAmmo', {}); return false; }
    if (F.freeze.t > 0 && F.freeze.c === this.sel) { this.emit('frozenAmmo', { color: this.sel }); return false; }
    const L = Math.hypot(px, py);
    if (L < 25) return false;   // слабо оттянул — не стреляем
    const k = Math.min(1, PULL_MAX / L);
    const color = this.sel;
    if (F.belt) F.belt.shift(); else this.ammo[color]--;
    const magnet = F.magnetShots > 0;
    if (magnet) F.magnetShots--;
    const sup = !!(F.sup && F.sup.left > 0);
    if (sup && --F.sup.left === 0) F.sup.cd = this.superCd;
    F.shots.push({ x: SLING.x, y: SLING.y, vx: px * k * SLING_K, vy: py * k * SLING_K, color, t: 0, magnet, sup });
    F.fired = (F.fired || 0) + 1;
    this.emit('fire', { color });
    if (F.belt) this.fillBelt();
    else if (this.ammo[color] <= 0) this.sel = -1;
    return true;
  }
  // оттяжка, которая за время T приведёт снаряд в точку (x, y) — для бота и подсказок
  aimPull(x, y, T = 0.6, ax = 0) {
    const vx = (x - SLING.x - ax * T * T / 2) / T, vy = (y - SLING.y - PG * T * T / 2) / T;
    return { px: vx / SLING_K, py: vy / SLING_K };
  }

  stepShots(dt) {
    const F = this.fight;
    if (F.stopT > 0) return;   // «Стоп-время» часовщика: снаряды висят в воздухе
    const ax = F.wind && F.wind.t > 0 ? F.wind.a : 0;   // «Метель» голема сносит снаряды вбок
    dt *= this.shotK;   // «Длинный прицел» 2: снаряд летит быстрее по той же траектории — пунктир прицела не врёт
    for (const s of [...F.shots]) {
      s.t += dt; s.vy += PG * dt; s.vx += ax * dt; s.x += s.vx * dt; s.y += s.vy * dt;
      const done = () => { F.shots.splice(F.shots.indexOf(s), 1); };
      if (s.sup) {   // супер-снаряд: сквозь заслонку, дугу, паутину, маятник и шестерни — прямо в любую часть
        const i = this.pointAt(s.x, s.y);
        if (i >= 0) { done(); this.hitPoint(i, s); continue; }
        if (s.y > BOARD_H + 80 || s.x < -80 || s.x > BOARD_W + 80 || s.t > 3) {
          done(); this.emit('shotMiss', { x: s.x, y: Math.min(s.y, BOARD_H), color: s.color });
          if (!F.hold && F.gearTime >= 1) this.misses++;
          this.fixPoints();
        }
        continue;
      }
      const W = F.wall;
      if (W && W.broken <= 0 && Math.abs(s.x - W.x) < WALL_W / 2 + 12 && Math.abs(s.y - WALL_Y) < WALL_H / 2 + 8) {   // звяк о заслонку
        done(); W.hp--; W.hitT = 0.3;
        if (W.hp <= 0) { W.broken = WALL_BROKEN; this.emit('wallBreak', { x: W.x, y: WALL_Y }); }
        else this.emit('wallHit', { x: s.x, y: WALL_Y, hp: W.hp });
        this.fixPoints();
        continue;
      }
      // тесла-дуга: снаряд пересёк линию дуги под током — сгорел
      if (F.arc && (s.y - s.vy * dt - ARC_Y) * (s.y - ARC_Y) <= 0 && this.arcOn()) {
        done(); this.emit('arcZap', { x: s.x, y: ARC_Y, color: s.color }); if (F.gearTime >= 1) this.misses++; this.fixPoints(); continue;
      }
      const web = F.webs.find(w => Math.hypot(w.x - s.x, w.y - s.y) < w.r);
      if (web) { done(); web.hit = 0.4; this.emit('webStuck', { x: s.x, y: s.y, color: s.color }); if (F.gearTime >= 1) this.misses++; this.fixPoints(); continue; }
      if (F.pend) {
        const b = this.pendPos();
        if (Math.hypot(b.x - s.x, b.y - s.y) < PEND.R + 12) { done(); F.pend.hitT = 0.3; this.emit('pendHit', { x: s.x, y: s.y }); if (F.gearTime >= 1) this.misses++; this.fixPoints(); continue; }
      }
      // показательная шестерня обучения с лентой неуязвима до стоп-кадра (gearTime < 1): сбить её можно только после объяснения
      const g = F.gears.find(g => !(g.demo && F.belt && F.gearTime >= 1) && Math.hypot(g.x - s.x, g.y - s.y) < g.r + 22);
      if (g) {
        done();
        if (g.hp > 1) { g.hp--; g.crack = 0.35; this.emit('clockCrack', { x: g.x, y: g.y, left: g.hp }); this.fixPoints(); continue; }   // часы-бомба: трещина, летят дальше
        F.gears.splice(F.gears.indexOf(g), 1);
        const refund = F.belt ? 0 : g.clock ? CLOCK_REFUND : g.rock ? AVAL_REFUND : 0;   // на ленте снаряды бесконечные (#22) — возвращать нечего; сбитые часы и глыбы возвращают снаряды: иначе на них уходил боезапас
        this.ammo[s.color] += refund;
        this.emit('gearHit', { x: g.x, y: g.y, color: s.color, refund, rock: !!g.rock, drone: !!g.drone });
        this.fixPoints();   // последний снаряд ушёл в шестерню — без этого бой без снарядов шёл дальше
        continue;
      }
      // самонаводка только у Магнита (способность); обычный снаряд летит честно — без подыгрывания игроку
      const assist = s.magnet ? 1.8 : 0;
      if (assist) {   // рядом с точкой своего цвета снаряд подтягивается к ней
        let best = null, bd = 160;
        for (const pt of F.points) { if (pt.color !== s.color || pt.shield > 0) continue; const p = this.pointPos(pt), d = Math.hypot(p.x - s.x, p.y - s.y); if (d < bd) { bd = d; best = p; } }
        if (best && bd > 1) { const a = 5200 * assist * dt; s.vx += (best.x - s.x) / bd * a; s.vy += (best.y - s.y) / bd * a; }
      }
      const i = this.pointAt(s.x, s.y, s.color, s);
      if (i >= 0) { done(); this.hitPoint(i, s); continue; }
      if (s.y > BOARD_H + 80 || s.x < -80 || s.x > BOARD_W + 80 || s.t > 3) {
        done(); this.emit('shotMiss', { x: s.x, y: Math.min(s.y, BOARD_H), color: s.color, wrong: !!s.wrong });
        if (s.wrong) this.mistakes++;
        if (!F.hold && F.gearTime >= 1) this.misses++;
        this.fixPoints();
      }
    }
  }

  hitPoint(i, s) {
    const F = this.fight, pt = F.points[i];
    const pos = this.pointPos(pt);
    const one = this.devOneShot;   // ?dev=1, кнопка 💀: любое попадание по части убивает босса
    if (s.sup || one) pt.shield = pt.ice = 0;   // супер-снаряд пробивает защиту и лёд
    if (pt.shield > 0) { this.emit('shielded', { point: pt, x: pos.x, y: pos.y }); this.fixPoints(); return; }
    if (pt.ice) { pt.ice = 0; pt.pop = 1; this.emit('iceBreak', { x: pos.x, y: pos.y }); this.fixPoints(); return; }
    const hit = pt.color === s.color || !!s.sup || one, dmg = one ? F.hp : hit ? (BOSS_TIER[F.ch][pt.a] || 1) + this.power : 1;
    if (one) F.minHp = 0;
    this.emit('shot', { color: s.color, hit, x: pos.x, y: pos.y, dmg, a: pt.a, sup: !!s.sup });
    if (hit) {
      F.hits = (F.hits || 0) + 1;
      F.hp = Math.max(F.minHp || 0, F.hp - dmg); F.hitT = 0.45;   // minHp: в обучении враг не падает раньше времени
      this.addCharge(1 / 3);
      // попадание способность босса не срывает (пользователь 2026-10-21): сбиваются только летящие снаряды
      F.points.splice(i, 1);
      if (F.hp <= 0) { this.state = 'won'; this.emit('win'); return; }
      this.spawnPoint();
      if (F.pend && !F.rage && F.hp <= F.max * RAGE_AT) this.enrage();
      // Крыс: ярость на 30% — залпы по две шестерни и атаки чаще (пользователь 11-17); не во время обучения (minHp > 0)
      if (F.ch === 0 && !F.rage && !F.minHp && F.hp <= F.max * RAT_RAGE_AT) this.enrage();
    } else {
      this.mistakes++;
      if (!F.hold && F.gearTime >= 1) this.misses++;
      this.emit('mistake', { reason: 'miss', x: pos.x, y: pos.y });
    }
    this.fixPoints();
  }

  // точки, под которые не осталось снарядов, перекрашиваются; если стрелять нечем — поражение
  fixPoints() {
    const F = this.fight;
    for (const pt of [...F.points]) if (this.avail(pt.color) <= 0 || F.points.filter(p => p.color === pt.color).length > this.avail(pt.color)) {
      F.points = F.points.filter(p => p !== pt);
      this.spawnPoint(pt.a);
    }
    while (F.points.length < F.nPoints && this.spawnPoint()) { /* добираем */ }
    if (F.nPoints > 0 && !F.points.length && !F.shots.length && F.hp > 0 && this.state === 'play') { this.state = 'lost'; this.emit('lose', { reason: 'ammo' }); }
  }

  // Показательная атака для обучения: каст начинается сразу, бросок без урона; slow — замедление замаха (1 — обычное время)
  // fast — во сколько раз быстрее идёт сам замах (обучение отбитию: на 30% короче)
  forceCast(kind, slow = 0.75, fast = 1) {
    const F = this.fight;
    F.hold = false; F.cast = kind; F.atkT = F.warnMax; F.slowmo = slow; F.castFast = fast; F.noDamage = true;
    this.emit('cast', { kind });
  }

  // враг швыряет шестерню по дуге в рогатку
  // clock — «Куранты» Часовщика: крупные часы-бомба, летят медленнее, парой с двух сторон, каждые с 1 попадания, долетели — −1 сердце (−2 было слишком: финал без прокачки 0%)
  // глыба лавины: падает сверху над полем (видна целиком) почти отвесно на рогатку
  dropRock() {
    const F = this.fight, T = F.gearT * AVAL_SLOW;
    const x0 = SLING.x + (this.rng() - 0.5) * 420, y0 = 90, tx = SLING.x + (this.rng() - 0.5) * 140, ty = SLING.y - 20;
    F.gears.push({ x: x0, y: y0, vx: (tx - x0) / T, vy: (ty - y0) / T, t: 0, T, r: 44, demo: false, spin: this.rng() < 0.5 ? -1 : 1, gg: 0, rock: true, seed: this.rng() * 10 });
    this.emit('gearThrow', { x: x0, y: y0 });
  }
  // паучок-дрон: от лапы паука к рогатке, змейкой поперёк пути (амплитуда гаснет к концам)
  sendDrone(side) {
    const F = this.fight, T = DRONE_T;
    const x0 = BOSS_CX + F.ox + side * 150, y0 = BOSS_CY + (F.oy || 0) + 150, tx = SLING.x + side * (30 + this.rng() * 40), ty = SLING.y - 30;
    const g = { x: x0, y: y0, x0, y0, tx, ty, vx: (tx - x0) / T, vy: (ty - y0) / T, gg: 0, t: 0, T, r: 34, demo: false, spin: side,
      drone: true, amp: 55 + this.rng() * 25, wig: 1.6 + this.rng() * 0.8, ph: this.rng() * 6 };
    F.gears.push(g);
    this.emit('droneOut', { x: x0, y: y0 });
  }
  dronePos(g, t) {
    const k = Math.max(0, Math.min(1, t / g.T)), dx = g.tx - g.x0, dy = g.ty - g.y0, L = Math.hypot(dx, dy) || 1;
    const w = Math.sin(k * Math.PI * 2 * g.wig + g.ph) * g.amp * Math.sin(k * Math.PI);
    return { x: g.x0 + dx * k - dy / L * w, y: g.y0 + dy * k + dx / L * w };
  }
  // где будет шестерня (паучок) через dt — для бота
  gearPos(g, dt) {
    if (g.drone) return this.dronePos(g, g.t + dt);
    return { x: g.x + g.vx * dt, y: g.y + g.vy * dt + g.gg * dt * dt / 2 };
  }
  // паучок дополз: утаскивает снаряд (с ленты, иначе из запаса) и чинит паука
  droneSteal(g) {
    const F = this.fight;
    let color = -1;
    if (F.belt && F.belt.length) { color = F.belt.pop(); this.fillBelt(); }
    else { const has = this.ammo.map((n, c) => n > 0 ? c : -1).filter(c => c >= 0); if (has.length) { color = has[Math.floor(this.rng() * has.length)]; this.ammo[color]--; if (this.ammo[color] <= 0 && this.sel === color) this.sel = -1; } }
    const heal = Math.min(DRONE_HEAL, F.max - F.hp);
    F.hp += heal;
    this.emit('droneSteal', { x: g.x, y: g.y, color, heal });
    this.fixPoints();
  }
  throwGear(demo, side = this.rng() < 0.5 ? -1 : 1, clock = false) {
    const F = this.fight, T = (demo && !F.belt ? F.gearT * 1.4 : F.gearT) * (clock ? CLOCK_SLOW : 1);
    // часы-бомба влетает сбоку, от края поля, и идёт по прямой-диагонали к рогатке; шестерни — дугой из рук босса
    const x0 = clock ? BOSS_CX + side * 300 : BOSS_CX + F.ox + side * 105, y0 = clock ? 330 + (this.rng() - 0.5) * 80 : BOSS_CY + (F.oy || 0) - 95;
    const tx = clock ? SLING.x + side * (60 + this.rng() * 40) : SLING.x + (this.rng() - 0.5) * 160, ty = SLING.y - 20;
    let gg = clock ? 0 : GG, vy = (ty - y0 - gg * T * T / 2) / T;
    const YMIN = 80;   // выше этой линии шестерня уходила за кадр: срезаем дугу, чтобы вершина была видна
    if (gg && vy < 0 && y0 - vy * vy / (2 * gg) < YMIN) { vy = -Math.sqrt(2 * gg * (y0 - YMIN)); gg = 2 * (ty - y0 - vy * T) / (T * T); }
    const g = { x: x0, y: y0, vx: (tx - x0) / T, vy, t: 0, T, r: 42, demo, spin: side, gg };
    if (clock) Object.assign(g, { clock: true, r: 56, hp: 1, maxHp: 1, dmg: 1, crack: 0 });   // пара часов — каждые с одного попадания
    F.gears.push(g);
    this.emit('gearThrow', { x: x0, y: y0 });
  }

  stepBoss(dt) {
    const F = this.fight;
    this.stepShots(dt);
    if (this.state !== 'play') return;
    if (F.belt && F.belt.length < BELT_N && this.ammo.some(n => n > 0)) this.fillBelt();   // после «Продолжить» боезапас пополнился
    if (F.cast && F.slowmo < 1) dt *= F.slowmo;
    if (F.introT > 0) { F.introT = Math.max(0, F.introT - dt); return; }
    const S = F.shield, U = F.sup;
    if (S && S.cd > 0 && S.on <= 0) S.cd = Math.max(0, S.cd - dt);   // поднятый щит стоит, пока его не собьют; перезарядка — после этого
    if (U && U.cd > 0) U.cd = Math.max(0, U.cd - dt);
    if (F.hitT > 0) F.hitT = Math.max(0, F.hitT - dt);
    if (F.lunge > 0) F.lunge = Math.max(0, F.lunge - dt);
    for (const p of F.points) { if (p.shield > 0) p.shield = Math.max(0, p.shield - dt); if (p.pop > 0) p.pop = Math.max(0, p.pop - dt * 3); }
    if (F.freeze.t > 0) F.freeze.t = Math.max(0, F.freeze.t - dt);
    if (F.stopT > 0 && (F.stopT = Math.max(0, F.stopT - dt)) === 0) this.emit('timeGo');
    if (F.oil && (F.oil.t -= dt) <= 0) F.oil = null;
    if (F.wind && (F.wind.t -= dt) <= 0) { F.wind = null; this.emit('windEnd'); }
    if (F.aval && (F.aval.t -= dt) <= 0) { this.dropRock(); F.aval = --F.aval.n > 0 ? { n: F.aval.n, t: AVAL_GAP } : null; }   // следующие глыбы лавины
    if (F.clock2 > 0 && (F.clock2 -= dt) <= 0) this.throwGear(false, F.clock2Side, true);
    if (F.drone2 > 0 && (F.drone2 -= dt) <= 0) this.sendDrone(F.drone2Side);   // второй паучок   // вторые часы «Курантов»
    if (F.volley > 0 && (F.volley -= dt) <= 0) {   // следующие шестерни залпа
      this.throwGear(false, F.volleySide); F.volleySide = -F.volleySide;
      F.volley = --F.volleyLeft > 0 ? VOLLEY_GAP : 0;
    }
    for (const w of F.webs) { w.t -= dt; if (w.hit > 0) w.hit -= dt; }
    if (F.webs.length && F.webs.some(w => w.t <= 0)) F.webs = F.webs.filter(w => w.t > 0);
    if (F.pend && F.pend.hitT > 0) F.pend.hitT -= dt;
    // шестерни летят и в замедлении (медленнее), и во время обучения
    const gdt = this.slowT > 0 ? dt * 0.35 : dt;
    for (const g of [...F.gears]) {
      const d = gdt * F.gearTime;   // обучение: main замедляет шестерню до стоп-кадра (gearTime 1 → 0), пока игрок её не собьёт
      if (d <= 0) continue;
      g.t += d; g.vy += g.gg * d; g.x += g.vx * d; g.y += g.vy * d;
      if (g.drone) Object.assign(g, this.dronePos(g, g.t));
      if (g.crack > 0) g.crack = Math.max(0, g.crack - d);
      if (!g.demo && S && S.on > 0 && g.y < SLING.y + 20 && Math.hypot(g.x - SLING.x, g.y - SLING.y - SHIELD_DY) < SHIELD_R + g.r * 0.4) {   // удар о заслонку щита
        F.gears.splice(F.gears.indexOf(g), 1);
        S.on--; if (!S.on) { S.t = 0; S.cd = this.shieldCd; }
        this.emit('shieldBlock', { x: g.x, y: g.y, left: S.on }); continue;
      }
      if (g.t < g.T) continue;
      F.gears.splice(F.gears.indexOf(g), 1);
      if (g.drone) { this.droneSteal(g); continue; }
      F.lunge = 0.3;
      if (!g.demo && F.deflect > 0) { F.deflect--; this.emit('deflect', { x: g.x, y: g.y, left: F.deflect }); continue; }   // «Отражатель»
      if (g.demo) { this.emit('heroHit', { hearts: F.hearts, demo: true }); continue; }
      // первый босс (глава 1, не Босс-раш): последнее сердце не отнять — первому бою не проиграть (BUGS #21)
      const dmg = Math.max(0, Math.min(F.hearts - (F.ch === 0 && !this.rush ? 1 : 0), g.dmg || 1));
      F.hearts -= dmg; this.heartsLost += dmg;
      this.emit('heroHit', { hearts: F.hearts });
      if (F.hearts <= 0) { this.state = 'lost'; this.emit('lose', { reason: 'hearts' }); return; }
    }
    if (this.slowT > 0 || F.hold) return;   // замедление или обучение: враг ждёт
    F.swayT += dt * (F.speedK || 1);
    F.ox = this.bossOx(); F.oy = this.bossOy();
    if (F.arc) {
      const was = this.arcOn();
      F.arc.t += dt;
      if (!was && this.arcOn()) this.emit('arcOn');
    }
    if (F.pend) F.pend.ph += dt * F.pend.w;
    if (F.wall) {   // заслонка ездит по рельсу перед стражем; разбитая — через WALL_BROKEN с вернётся
      F.wall.x = this.wallX();
      if (F.wall.hitT > 0) F.wall.hitT = Math.max(0, F.wall.hitT - dt);
      if (F.wall.broken > 0 && (F.wall.broken -= dt) <= 0) { F.wall.hp = WALL_HP; this.emit('wallBack'); }
    }
    F.atkT -= F.cast && F.castFast ? dt * F.castFast : dt;
    if (!F.cast && F.atkT <= F.warnMax) {
      F.castFast = 1;   // ускорение показательного замаха — только для него
      if (F.ch === 4) {   // Часовщик чередует: Куранты → шестерни → заклинание → шестерни (случайно шестерни почти не выпадали — пользователь)
        const spells = F.attacks.filter(k => k !== 'clock' && k !== 'strike' && k !== 'volley'), n = F.atkN = (F.atkN || 0) + 1;
        // заклинания по кругу: перемотка, остановка, перемотка — лечится в 2 из 3 (случайно — раз в ~8 атак, пользователь: слишком редко)
        const SP = ['rewind', 'timestop', 'rewind'].filter(k => spells.includes(k)), sp = SP.length ? SP[(F.spN = (F.spN || 0) + 1) % SP.length] : null;
        F.cast = n % 4 === 1 ? 'clock' : n % 4 === 3 && sp ? sp : 'strike';
      } else if (F.ch === 2 && (F.atkN = (F.atkN || 0) + 1) <= 2) F.cast = F.atkN === 1 ? 'strike' : 'avalanche';   // голем: сперва шестерня, потом лавина, дальше как выпадет
      else if (F.ch === 3 && (F.atkN = (F.atkN || 0) + 1) <= 3) F.cast = ['volley', 'drones', 'web'][F.atkN - 1];   // паук: залп двумя шестернями, паучки, паутина (#94), дальше как выпадет (пользователь)
      else {   // после кляксы — всегда настоящая атака, а не вторая клякса (пользователь 11-09)
        const hit = F.lastCast === 'oil' ? F.attacks.filter(k => k === 'strike' || k === 'volley') : [], list = hit.length ? hit : F.attacks;
        F.cast = list[Math.floor(this.rng() * list.length)];
      }
      if (F.cast === 'strike') F.throwSide = this.rng() < 0.5 ? -1 : 1;   // рука броска известна с начала замаха — риг заносит именно её
      this.emit('cast', { kind: F.cast });
    }
    F.warn = F.cast ? Math.max(0, Math.min(1, 1 - F.atkT / F.warnMax)) : 0;
    if (F.atkT > 0) return;
    const kind = F.cast;
    const demo = F.noDamage;
    F.lastCast = F.cast; F.cast = null; F.warn = 0; F.atkT = F.chain > 0 ? (F.chain--, F.warnMax + 0.2 + (F.lastCast === 'oil' ? 2.8 : 0)) : F.period; F.slowmo = 1; F.castFast = 1; F.noDamage = false;   // chain — следующая атака сразу (обучение)
    F.lunge = 0.5;   // выпад вперёд — и для броска, и для заклинаний
    if (kind === 'strike') {
      if (F.ch === 4 && !demo) {   // Часовщик кидает парой: 2 шестерни подряд с разных сторон (пользователь: одна — скучно)
        const side = this.rng() < 0.5 ? -1 : 1;
        this.throwGear(false, side);
        F.volley = VOLLEY_GAP; F.volleySide = -side; F.volleyLeft = 1;   // ровно две: тройки (даже только в ярости) роняли бота до 88–95%
      } else this.throwGear(demo, F.throwSide);
    } else if (kind === 'clock') {
      const side = this.rng() < 0.5 ? -1 : 1;   // «Куранты»: часы летят парой с обеих сторон, вторые — чуть позже
      this.throwGear(false, side, true); F.clock2 = CLOCK_GAP; F.clock2Side = -side;
      this.emit('bossSpell', { kind });
    } else if (kind === 'avalanche') {
      this.dropRock(); F.aval = { n: AVAL_N - 1, t: AVAL_GAP };
      this.emit('bossSpell', { kind });
    } else if (kind === 'shield') {
      const pt = F.points[Math.floor(this.rng() * F.points.length)];
      if (pt) pt.shield = 4;
      this.emit('bossSpell', { kind });
    } else if (kind === 'freeze') {
      const cols = F.points.map(p => p.color);
      F.freeze = { c: cols[Math.floor(this.rng() * cols.length)] ?? -1, t: 4 };
      if (this.sel === F.freeze.c) this.sel = -1;
      this.emit('bossSpell', { kind });
    } else if (kind === 'recolor' || kind === 'chain') {   // «Цепная молния» паука: молния прыгает по частям и перекрашивает их
      const from = F.points.map(pt => this.pointPos(pt));
      for (const pt of [...F.points]) this.spawnPoint(pt.a);
      this.fixPoints();
      this.emit('bossSpell', { kind, pts: from });
    } else if (kind === 'volley') {   // залп: две шестерни подряд с разных сторон
      const side = this.rng() < 0.5 ? -1 : 1;
      this.throwGear(false, side);
      F.volley = VOLLEY_GAP * (F.ch === 3 && F.atkN === 1 ? 2.5 : 1); F.volleySide = -side; F.volleyLeft = F.rage && F.ch !== 0 ? 2 : 1;   // в ярости — три шестерни (Крыс — две); первый залп паука (#94) — с паузой
      this.emit('bossSpell', { kind });
    } else if (kind === 'oil') {      // масляная клякса закрывает часть неба над рогаткой
      F.oil = { t: OIL_T, x: BOSS_CX + (this.rng() - 0.5) * 300, y: 300 + this.rng() * 220, r: 120 + this.rng() * 30, seed: this.rng() * 100 };
      this.emit('bossSpell', { kind, x: F.oil.x, y: F.oil.y });
    } else if (kind === 'blizzard') { // метель: ветер сносит снаряды вбок
      F.wind = { t: WIND_T, a: (this.rng() < 0.5 ? -1 : 1) * WIND_A };
      this.emit('bossSpell', { kind, dir: Math.sign(F.wind.a) });
    } else if (kind === 'frost') {    // ледяная корка нарастает на всех горящих частях
      for (const pt of F.points) pt.ice = 1;
      this.emit('bossSpell', { kind, pts: F.points.map(pt => this.pointPos(pt)) });
    } else if (kind === 'drones') {   // паучки-дроны: первый сразу, второй с другой стороны чуть позже
      const side = this.rng() < 0.5 ? -1 : 1;
      this.sendDrone(side); F.drone2 = DRONE_GAP; F.drone2Side = -side;
      this.emit('bossSpell', { kind });
    } else if (kind === 'web') {      // паук плюёт паутиной: липкая сеть на пути снарядов
      if (F.webs.length >= 2) F.webs.shift();
      const w = { x: SLING.x + (this.rng() - 0.5) * 300, y: 320 + this.rng() * 110, r: WEB_R, t: WEB_T, hit: 0, seed: this.rng() * 10 };
      F.webs.push(w);
      this.emit('bossSpell', { kind, x: w.x, y: w.y, from: { x: BOSS_CX + F.ox, y: BOSS_CY - 40 } });
    } else if (kind === 'blink') {    // паук телепортируется на другую сторону
      const was = F.ox;
      F.swayT += Math.PI / 0.9; F.ox = this.bossOx();
      this.emit('bossSpell', { kind, from: was, to: F.ox });
    } else if (kind === 'rewind') {   // часовщик отматывает время назад и лечится (сорвать нельзя — поэтому лечение 7%, было 12%)
      const heal = Math.max(2, Math.round(F.max * 0.07));
      F.hp = Math.min(F.max, F.hp + heal);
      this.emit('bossSpell', { kind, heal });
    } else if (kind === 'timestop') { // стоп-время: летящие снаряды замирают
      F.stopT = STOP_T;
      this.emit('bossSpell', { kind });
    }
  }

  arrive(s) {
    if (s.to.kind === 'away') { s.state = 'done'; this.checkWin(); return; }
    if (s.to.kind === 'box') {
      const b = this.boxes[s.to.box];
      s.state = 'box';
      if (!b || b.uid !== s.to.uid) return;
      b.arrived++; b.bounce = 1;
      this.emit('land', { screw: s, slot: b.arrived - 1, box: s.to.box });
      if (!s.byAbil) this.addCharge(1 / 3);   // заряд копится от каждого винтика в лотке, а не от полного лотка (#91)
      if (b.arrived === 3) {
        b.phase = 'close'; b.t = 0;
        this.streak++;
        let bonus = 0;
        if (this.streak >= 3) { bonus = this.streak === 3 ? 6 : 2; this.bonusCoins += bonus; }
        const hand = b.reserved.filter(id => !this.screws[id].byAbil).length;
        if (this.streak >= 3 && hand === 3) this.addCharge(0.5);
        if (this.bossCfg) { this.ammo[b.color] += 3; this.emit('ammo', { slot: s.to.box, color: b.color }); }
        this.emit('boxFull', { slot: s.to.box, color: b.color, streak: this.streak, bonus });
      }
    } else {
      s.state = 'tray';
      this.emit('trayLand', { screw: s, slot: s.to.slot });
      this.pullFromTray();
    }
  }

  updateCoverage() {
    // клетки под каждой деталью считаются один раз и пересчитываются, только если деталь сдвинулась:
    // полная сетка по контурам всех деталей на каждое снятие — 2–4 мс на ПК, фриз на телефоне (11-22)
    const NX = 30, NY = 40, N = NX * NY;
    const mark = this.covMark || (this.covMark = new Uint8Array(N));
    mark.fill(0);
    let covered = 0;
    for (const p of this.plates) {
      if (p.state !== 'fixed' && p.state !== 'pend') continue;
      let c = p.cov;
      if (!c || c.x !== p.x || c.y !== p.y || c.a !== p.angle) {
        const ext = (p.w + p.h) / 2 + 2, cells = [];
        const j0 = Math.max(0, Math.floor((p.y - ext) * NY / BOARD_H)), j1 = Math.min(NY - 1, Math.ceil((p.y + ext) * NY / BOARD_H));
        const i0 = Math.max(0, Math.floor((p.x - ext) * NX / BOARD_W)), i1 = Math.min(NX - 1, Math.ceil((p.x + ext) * NX / BOARD_W));
        for (let j = j0; j <= j1; j++) {
          const y = (j + 0.5) * BOARD_H / NY;
          for (let i = i0; i <= i1; i++) {
            const x = (i + 0.5) * BOARD_W / NX;
            if (Math.abs(p.x - x) <= ext && Math.abs(p.y - y) <= ext && plateDist(p, x, y) < 0) cells.push(j * NX + i);
          }
        }
        c = p.cov = { x: p.x, y: p.y, a: p.angle, cells };
      }
      for (const k of c.cells) if (!mark[k]) { mark[k] = 1; covered++; }
    }
    this.revealed = (N - covered) / N;
  }

  // цели звёзд: [дверь открыта, без потерь сердец, чистая работа]; пока идёт игра — первая считается взятой
  starGoals() { return [true, this.heartsLost === 0, this.slips === 0 && this.misses <= MISS_OK]; }
  stars() { return this.starGoals().filter(Boolean).length; }

  checkWin() {
    if (this.screws.some(s => s.state !== 'done' && (this.bossCfg || s.state !== 'box'))) return;
    // дверь: падающие пластины не ждём до края экрана — финал идёт, пока они улетают (быстрее на ~0,5 с)
    const away = (p) => p.state === 'gone' || (!this.bossCfg && (p.state === 'fall' || p.state === 'slide') && p.fallT >= 0.25);
    if (!this.plates.every(away)) return;
    // дверь: последний лоток уезжает уже во время финала (быстрее на ~0,5 с, пользователь 11-08)
    if (this.boxes.some(b => b && (this.bossCfg || (b.phase !== 'close' && b.phase !== 'leave')))) return;
    if (this.bossCfg) { if (this.phase === 'board') this.startBoss(); return; }
    if (this.phase === 'board') { this.phase = 'finale'; this.turnT = 0; this.emit('finale'); }
  }

  isBusy() {
    if (this.screws.some(s => s.state === 'unscrew' || s.state === 'fly')) return true;
    if (this.boxes.some(b => b && b.phase !== 'idle')) return true;
    return this.pendMoving;
  }

  // Тупик: лоток полон и ни один доступный винтик не подходит. Не поражение: через секунду Искра выдаёт
  // аварийную ячейку (улучшение — бесплатно, иначе за сердце). Полный лоток сам по себе — не проигрыш.
  checkLose() {
    this.unpairDead();
    // пара занимает два места: одна пустая ячейка — тупик, если доступны только пары
    const empty = this.tray.filter(x => x === null).length;
    const pairOnly = empty === 1 && this.screws.some(s => this.pairMate(s) && this.isFree(s));
    if (this.phase !== 'board' || (empty && !pairOnly) || empty > 1 || this.isBusy()) { this.stuckT = 0; this.stuckWait = false; return; }
    for (const s of this.screws) {
      if (s.state !== 'in' || !this.isFree(s)) continue;
      if (this.room(s.color) >= this.need(s) || (s.type === 'rust' && s.hp > 1)) { this.stuckT = 0; this.stuckWait = false; return; }
    }
    this.stuckT += DT;
    if (this.stuckT < 1.2) return;
    this.stuckT = 0;
    if (this.swapEmptyBox()) return;
    if (this.emergency > 0) { this.emergency--; this.traySlots++; this.tray.push(null); this.emit('emergency'); return; }
    // есть Перемотка — сердце само не снимаем (пользователь: «жизни тратятся, хотя ничего не нажимал»),
    // ждём игрока: main показывает палец; тап по винтику — ячейка за ❤. canRescue задаёт только main, у бота как раньше
    if (this.canRescue && this.canRescue()) { this.stuckWait = true; return; }
    if (this.hearts <= 1) { this.loseHeart('stuck'); return; }   // последнее сердце: проигрыш без ячейки (раньше она оставалась бесплатно)
    this.traySlots++; this.tray.push(null);
    this.emit('stuckSlot');
    this.loseHeart('stuck');
  }

  remainingScrews() { return this.screws.filter(s => s.state === 'in').length; }
}

// Бой: жадный бот сперва сбивает близкую шестерню, потом бьёт точку своего цвета с упреждением
// (с небольшим разбросом, как у живого пальца); случайный — тянет рогатку наугад
export function botBoss(game, mode, rng = Math.random) {
  const F = game.fight;
  if (!F || F.introT > 0 || game.state !== 'play') return null;
  if (F.belt) return botBelt(game, mode, rng);
  const ok = c => game.ammo[c] > 0 && !(F.freeze.t > 0 && F.freeze.c === c);
  const cols = []; for (let c = 0; c < NCOLORS; c++) if (ok(c)) cols.push(c);
  if (!cols.length) return null;
  if (mode === 'random') {
    return { color: cols[Math.floor(rng() * cols.length)], px: (rng() - 0.5) * 120, py: -60 - rng() * 110 };
  }
  const T = 0.6, noise = () => (rng() - 0.5) * 24;
  const g = F.gears.find(g => g.T - g.t < (g.clock ? 2.6 : 1.4) && g.aimed !== (g.hp || 1));
  if (g) {
    g.aimed = g.hp || 1;
    const t = Math.min(T, (g.T - g.t) * 0.6);
    const { x, y } = game.gearPos(g, t);
    const most = cols.reduce((a, c) => game.ammo[c] > game.ammo[a] ? c : a, cols[0]);
    return { color: most, ...game.aimPull(x + noise(), y + noise(), t) };
  }
  if (F.shots.length) return null;   // ждёт, пока долетит прошлый
  if (F.wall && F.wall.broken <= 0 && Math.abs(game.wallX(0.08) - SLING.x) < WALL_W / 2 + 40) return null;   // ждёт, пока заслонка отъедет
  const pt = F.points.find(p => p.shield <= 0 && (p.ice || ok(p.color)));
  if (!pt) return null;
  const most = cols.reduce((a, c) => game.ammo[c] > game.ammo[a] ? c : a, cols[0]);
  const still = F.hold || game.slowT > 0, pos = game.pointPos(pt, still ? F.ox : game.bossOx(T), still ? F.oy : game.bossOy(T));
  return { color: pt.ice ? most : pt.color, ...game.aimPull(pos.x + noise(), pos.y + noise(), T) };   // лёд бьём любым — тем, которого больше
}

// Бой с лентой: цвет не выбирается — бот стреляет текущим снарядом. Сбивает близкую шестерню, иначе
// бьёт часть цвета снаряда (голову, если она этого цвета); если такой нет — сбрасывает выстрел в сторону.
// Дуга, паутина, маятник и заслонка: бот подбирает время полёта (высоту дуги), при котором путь свободен, или ждёт.
// mode 'human' — модель живого игрока для расчёта экономики: прицел с разбросом, не каждую шестерню успевает сбить.
export const HUMAN = { aim: 90, gear: 0.6, gearAim: 40, lead: 0.5, care: 0.6 };   // разброс прицела, доля сбитых шестерён, упреждение по ходу босса, как часто ждёт, пока путь свободен
function botBelt(game, mode, rng) {
  const F = game.fight, c = game.sel;
  if (c < 0) return null;
  if (mode === 'random') return { color: c, px: (rng() - 0.5) * 120, py: -60 - rng() * 110 };
  const human = mode === 'human';
  const noise = (k = human ? HUMAN.aim : 12) => (rng() - 0.5) * 2 * k;
  // часы-бомбу («Куранты») бьёт раньше и по разу на каждое оставшееся попадание
  const g = F.gears.find(g => g.T - g.t < (g.clock ? 2.6 : 1.4) && g.aimed !== (g.hp || 1));
  if (g) {
    g.aimed = g.hp || 1;
    if (!human || rng() < HUMAN.gear) {
      const t = Math.min(0.6, (g.T - g.t) * 0.6), k = human ? HUMAN.gearAim : 12;
      const q = game.gearPos(g, t);
      return { color: c, ...game.aimPull(q.x + noise(k), q.y + noise(k), t, F.wind && F.wind.t > t ? F.wind.a : 0) };
    }
  }
  if (F.shots.length || F.stopT > 0) return null;
  const mine = F.points.filter(p => p.shield <= 0 && (p.color === c || p.ice));
  const T = BOSS_TIER[F.ch], ok = mine.filter(p => !p.ice).sort((a, b) => (T[b.a] || 1) - (T[a.a] || 1));   // целится в самую ценную часть
  const pt = ok[0] || mine[0];
  if (!pt) return { color: c, px: 90, py: -40 };   // некуда — в сторону
  // время полёта: сначала привычные 0,6 с, потом выше и ниже; оттяжка не длиннее PULL_MAX (иначе снаряд не долетит)
  let best = null;
  const careful = !human || rng() < HUMAN.care;
  for (const T of [0.6, 0.5, 0.7, 0.8, 0.42, 0.9, 0.36]) {
    const still = F.hold || game.slowT > 0, lt = T * (human ? HUMAN.lead : 1), pos = game.pointPos(pt, still ? F.ox : game.bossOx(lt), still ? F.oy : game.bossOy(lt));
    const ax = F.wind && F.wind.t > T ? F.wind.a * (human ? 0.7 : 1) : 0;
    const m = game.aimPull(pos.x, pos.y, T, ax), L = Math.hypot(m.px, m.py);
    if ((!human || careful) && !game.pathClear(m.px, m.py, T)) continue;
    if (L <= PULL_MAX) return { color: c, ...game.aimPull(pos.x + noise(), pos.y + noise(), T, ax) };
    if (!best || L < best.L) best = { L, T, pos, ax };
  }
  if (best && !(F.arc || F.webs.length || F.pend)) return { color: c, ...game.aimPull(best.pos.x + noise(), best.pos.y + noise(), best.T, best.ax) };
  return null;   // всё перекрыто — ждём
}

// ---------- Политики бота (для автотестов и автопилота) ----------
// Искру под током бот пропускает (ждёт), ржавый тапает до конца.
export function botChoose(game, mode, rng = Math.random) {
  const acc = game.accessible().filter(s => !game.charged(s) && (!game.pairMate(s) || game.room(s.color) >= 2));
  if (!acc.length) return null;
  if (mode === 'random') return acc[Math.floor(rng() * acc.length)];
  // жадный: бесцветный места не занимает — снимаем сразу
  const blank = acc.find(s => s.type === 'blank');
  if (blank) return blank;
  const match = acc.filter(s => game.findBoxFor(s.color) >= 0);
  if (match.length) {
    let best = null, bv = -Infinity;
    for (const s of match) {
      const b = game.boxes[game.findBoxFor(s.color)];
      const p = game.plates[s.plate];
      const v = b.reserved.length * 10 - p.screws + (s.type === 'frozen' ? 4 : 0) - (s.type === 'magnet' ? 3 : 0) + rng();
      if (v > bv) { bv = v; best = s; }
    }
    return best;
  }
  if (game.tray.indexOf(null) < 0) {
    const rust = acc.find(s => s.type === 'rust' && s.hp > 1);
    return rust || null;
  }
  const trayCnt = new Array(NCOLORS).fill(0), accCnt = new Array(NCOLORS).fill(0);
  for (const id of game.tray) if (id !== null) trayCnt[game.screws[id].color]++;
  for (const s of acc) accCnt[s.color]++;
  const want = new Set(game.boxes.filter(b => b && b.reserved.length < 3).map(b => b.color));
  const unlockWant = new Map(), unlockAll = new Map();
  for (const s of game.screws) {
    if (s.state !== 'in') continue;
    const bl = game.blockers(s);
    if (!bl.length) continue;
    const w = 1 / (bl.length * bl.length);
    for (const p of bl) {
      unlockAll.set(p.id, (unlockAll.get(p.id) || 0) + w);
      if (want.has(s.color)) unlockWant.set(p.id, (unlockWant.get(p.id) || 0) + w);
    }
  }
  const distinct = trayCnt.filter(n => n > 0).length;
  const freeSlots = game.tray.filter(x => x === null).length;
  let best = null, bv = -Infinity;
  for (const s of acc) {
    const p = game.plates[s.plate];
    const falls = p.screws === 1 ? 1 : 0.4 / (p.screws - 1);
    const tc = trayCnt[s.color];
    let v = (unlockWant.get(p.id) || 0) * falls * 8
      + (unlockAll.get(p.id) || 0) * falls * 1
      + accCnt[s.color] * 0.3
      + rng() * 0.2;
    if (s.type === 'frozen') v += 3;
    if (s.type === 'rust' && s.hp > 1) v += 1.5;        // сбить ржавчину заранее — бесплатно
    if (tc === 1 || tc === 2) v += 2.5;
    else if (tc >= 3) v -= 8;
    else v -= distinct * (freeSlots <= 2 ? 2.5 : 0.8);
    if (v > bv) { bv = v; best = s; }
  }
  return best;
}
