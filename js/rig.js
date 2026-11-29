// rig.js — боссы из частей на костях (нарезка: tools/bosscut.py → img/rig/boss{N}/).
// Координаты — пиксели исходной картинки 800×880; на поле она рисуется в SPRITE (scenes.js).
// Позы считаются формулами от времени: айдл + замах (бросок/заклинание) + удар + прыжок.
// Если частей нет (не загрузились) — scenes.js рисует цельную картинку, как раньше.

// части в порядке отрисовки (сзади вперёд): имя, родитель, сустав
const RIGS = {
  // Крыс-механик (tools/rigsrc/boss0_atlas.webp, образ — img/boss0.webp)
  0: {
    parts: [
      ['tail', 'hips', 588, 628],   // корень хвоста под ремнём
      ['bootL', 'root', 274, 662], ['bootR', 'root', 534, 663],   // щиколотки — у внутреннего края голенища (по отметкам пользователя)
      ['hips', 'root', 400, 640],   // низ живота между ног
      ['shoulderL', 'chest', 245, 335], ['shoulderR', 'chest', 555, 335],   // плечевые суставы — под краем груди
      ['chest', 'hips', 400, 470],   // талия — где грудь налегает на живот
      ['earL', 'head', 322, 250], ['earR', 'head', 478, 250],   // основания ушей
      ['head', 'chest', 400, 345],   // шея — подбородок над грудью
      ['cuffL', 'shoulderL', 140, 410], ['cuffR', 'shoulderR', 660, 410],   // локти — где плечо входит в перчатку
      ['fistL', 'cuffL', 170, 520], ['fistR', 'cuffR', 630, 520],   // запястья
    ],
  },
  // Ржавый страж (tools/rigsrc/boss1_atlas.webp, образ — img/boss1.webp); позы — общие с крысом (pose0)
  1: {
    parts: [
      ['bootL', 'root', 280, 560], ['bootR', 'root', 522, 560],   // колени — верх наколенника
      ['hips', 'root', 400, 600],
      ['chest', 'hips', 400, 430],
      ['shoulderL', 'chest', 250, 330], ['shoulderR', 'chest', 550, 330],   // наплечники поверх брони
      ['head', 'chest', 400, 330],
      ['fistL', 'cuffL', 143, 560], ['fistR', 'cuffR', 652, 560],   // кисти под предплечьями (пользователь)
      ['cuffL', 'shoulderL', 140, 440], ['cuffR', 'shoulderR', 660, 440],
    ],
  },
  // Морозный голем (tools/rigsrc/boss2_atlas.webp — фон снят с JPG, образ — img/boss2.webp)
  2: {
    parts: [
      ['bootL', 'root', 259, 600], ['bootR', 'root', 543, 600],
      ['hips', 'root', 400, 640],
      ['shoulderL', 'chest', 260, 310], ['shoulderR', 'chest', 540, 310],
      ['chest', 'hips', 400, 450],
      ['head', 'chest', 400, 330],
      ['cuffL', 'shoulderL', 135, 400], ['cuffR', 'shoulderR', 665, 400],
      ['fistL', 'cuffL', 146, 545], ['fistR', 'cuffR', 656, 545],
    ],
  },
  // Тесла-паук (tools/rigsrc/boss3_atlas.webp, образ — img/boss3.webp): лапы a — внешние, b — вторые, c — малые, d — под головой;
  // в каждой лапе снизу вверх: сегмент у корпуса (0) → бедро (1) → коготь (2) (пользователь); когти a, b, d — поверх головы
  3: {
    parts: [
      ['body', 'root', 400, 480],
      ['c0L', 'body', 205, 520], ['c1L', 'c0L', 169, 531], ['c2L', 'c1L', 145, 563],
      ['c0R', 'body', 595, 520], ['c1R', 'c0R', 631, 531], ['c2R', 'c1R', 655, 563],
      ['a0L', 'body', 227, 492], ['a1L', 'a0L', 187, 458],
      ['a0R', 'body', 573, 492], ['a1R', 'a0R', 613, 458],
      ['b0L', 'body', 308, 540], ['b1L', 'b0L', 266, 516],
      ['b0R', 'body', 492, 540], ['b1R', 'b0R', 534, 516],
      ['d0L', 'body', 318, 548], ['d1L', 'd0L', 300, 571],
      ['d0R', 'body', 482, 548], ['d1R', 'd0R', 500, 571],
      ['head', 'body', 400, 470],
      ['a2L', 'a1L', 42, 570], ['a2R', 'a1R', 758, 570], ['b2L', 'b1L', 180, 562], ['b2R', 'b1R', 620, 562], ['d2L', 'd1L', 298, 602], ['d2R', 'd1R', 502, 602],   // когти a, b, d — поверх всего (пользователь)
    ],
  },
  // Часовщик (tools/rigsrc/boss4_*)
  4: {
    parts: [
      ['neck', 'torso', 399, 325],   // шея с воротником из второго варианта корпуса — второй воротник, самый задний слой
      ['legL', 'root', 349, 631], ['legR', 'root', 451, 631],
      ['upperL', 'torso', 296, 352], ['upperR', 'torso', 504, 352],   // суставы — в центре шаров плеч
      ['torso', 'root', 400, 610],
      ['kneeL', 'legL', 349, 631], ['kneeR', 'legR', 451, 631],   // шарниры колен из ног — поверх пол
      ['head', 'neck', 399, 305],   // сустав — верх шеи
      // предплечья и кисти — поверх всего во всех анимациях
      ['handR', 'cuffR', 653, 524],   // стержень маятника уходит в манжету
      ['cuffL', 'upperL', 186, 436], ['cuffR', 'upperR', 609, 446],   // локти — где рукав входит в манжету
      ['handL', 'cuffL', 150, 535],   // коготь — поверх манжеты
    ],
  },
};

const IMG = {};   // 'boss0/head' → Image
const META = {};  // ch → { part: [x, y, угол°] } — левый верхний угол части в исходнике и её поворот вокруг центра
// ручные правки из rig.html (img/rig/boss{ch}/edit.json): rest — поворот части вокруг сустава в покое, °; pivot — сустав [x, y] вместо RIGS;
// off — сдвиг части [dx, dy] в системе родителя (дочерние едут следом)
const EDIT = {};
const edit = ch => { const e = EDIT[ch] || (EDIT[ch] = {}); e.rest = e.rest || {}; e.pivot = e.pivot || {}; e.off = e.off || {}; return e; };
// порядок слоёв: edit.order (ручной, rig.html) — известные имена в его порядке, новые части — на своих местах из RIGS
export function rigOrder(ch) {
  const base = RIGS[ch] ? RIGS[ch].parts.map(p => p[0]) : [], o = EDIT[ch] && EDIT[ch].order;
  if (!o || !o.length) return base;
  const out = o.filter(n => base.includes(n));
  base.forEach((n, i) => { if (!out.includes(n)) out.splice(Math.min(out.length, i), 0, n); });
  return out;
}
const offOf = (ch, n) => (EDIT[ch] && EDIT[ch].off && EDIT[ch].off[n]) || [0, 0];
const jointOf = (ch, d) => (EDIT[ch] && EDIT[ch].pivot && EDIT[ch].pivot[d[0]]) || [d[2], d[3]];
export const rigEdit = ch => edit(ch);   // rig.html правит и сохраняет этот объект
export const rigParts = ch => RIGS[ch] ? RIGS[ch].parts.map(p => p[0]) : [];
export const rigJointDef = (ch, n) => { const d = RIGS[ch].parts.find(p => p[0] === n); return d && { par: d[1], at: jointOf(ch, d), base: [d[2], d[3]], off: offOf(ch, n) }; };

export function loadRigs() {   // пути от модуля: работает и из /tools/rig.html
  if (typeof Image === 'undefined') return Promise.resolve();
  return Promise.all(Object.keys(RIGS).map(async ch => {
    try {
      const m = await (await fetch(new URL(`../img/rig/boss${ch}/parts.json`, import.meta.url))).json();
      // clock — циферблат с груди для часов-бомб (render.drawClockBomb), есть только у Часовщика; head_cast — если появится в parts.json (иначе 404 в консоли)
      const names = [...RIGS[ch].parts.map(p => p[0]), ...(m.head_cast ? ['head_cast'] : []), ...(ch === '4' ? ['clock'] : [])];
      await Promise.all(names.map(n => new Promise(res => {
        const im = new Image(); im.onload = () => (im.decode ? im.decode().catch(() => {}) : Promise.resolve()).then(() => { IMG[`boss${ch}/${n}`] = im; res(); }); im.onerror = res;   // decode() — в фоне, а не при первом кадре боя
        im.src = new URL(`../img/rig/boss${ch}/${n}.webp`, import.meta.url);
      })));
      if (RIGS[ch].parts.every(p => IMG[`boss${ch}/${p[0]}`])) META[ch] = m;
      try { const e = await fetch(new URL(`../img/rig/boss${ch}/edit.json`, import.meta.url)); if (e.ok) EDIT[ch] = await e.json(); } catch (e) { /* правок нет */ }
    } catch (e) { /* нет нарезки — цельная картинка */ }
  }));
}

let TEST = false, JOINTS = false, STILL = false, SEL = null, HIDE = new Set();   // rig.html: тестовые риги, точки суставов, покой без анимации (правка), выбранная часть
export const setRigTest = (v, joints = false) => { TEST = v; JOINTS = joints; };
export const setRigStill = (v, sel = null, hide = null) => { STILL = v; SEL = sel; HIDE = hide || new Set(); };   // hide — скрытые слои (только rig.html)
export const rigImage = (ch, n) => IMG[`boss${ch}/${n}`] || null;
export const hasRig = ch => !!META[ch] && (!RIGS[ch].test || TEST);

// ---------- состояние анимации по бою (рендер вызывает раз в кадр) ----------
// o: { warn 0..1, cast: 'strike'|заклинание|null, side: рука броска ±1, lunge }
const ST = new WeakMap();
const LAUGH_T = 1.3;
const ACT_T = { 4: { spell: 0.9 } };
const INTRO_T_ = 4.0, CAGE_T_ = 1.3, JUMP_T_ = 2.5;   // как INTRO_T (game.js) и CAGE_T, JUMP_T (render.js)   // длительность ударов, с; остальное — 0.7
export function rigTrack(F, dt) {
  let s = ST.get(F);
  if (!s) { s = { cast: null, side: 1, act: null, t: 9, gears: 0, lunge: 0, kicks: [] }; ST.set(F, s); }
  for (const k of s.kicks) k.t += dt;
  s.kicks = s.kicks.filter(k => k.t < 0.6);
  if (F.laugh) { F.laugh = false; s.lt = 0; }   // смех (main: промах игрока, попадание по нему) — 1,3 с
  if (s.lt != null) s.lt += dt;
  if (F.cast) { s.cast = F.cast; if (F.throwSide) s.side = F.throwSide; }
  else if (s.cast) {   // замах закончился ударом
    s.act = s.cast === 'strike' ? 'throw' : 'spell'; s.t = 0; s.cast = null;
  }
  s.t += dt;
  // прыжок — только в начале боя: босс выпрыгивает из клетки (render: решётка уехала к CAGE_T, приземление к JUMP_T)
  // время прыжка рига растянуто под полёт заставки; подъём и приближение делает заставка, риг — позы
  if (F.introT > 0) {
    const u = INTRO_T_ - F.introT, at = u < CAGE_T_ ? 0.3 * (u - CAGE_T_ + 0.4) / 0.4
      : u < JUMP_T_ ? 0.3 + 0.51 * (u - CAGE_T_) / (JUMP_T_ - CAGE_T_) : 0.81 + (u - JUMP_T_);
    return { ch: F.ch, warn: 0, cast: null, side: s.side, act: at >= 0 ? 'leap' : null, at, intro: true, kicks: [] };
  }
  const dur = (ACT_T[F.ch] && ACT_T[F.ch][s.act]) || 0.7;
  return { ch: F.ch, warn: F.warn, cast: F.cast, side: s.side, act: s.t < dur ? s.act : null, at: s.t, kicks: s.kicks, laugh: s.lt != null && s.lt < LAUGH_T ? s.lt : -1 };
}
// попадание в уязвимое место a (индекс BOSS_ANCHORS): эту часть подкидывает, k — сила (чужой цвет — слабее)
export function rigKick(F, a, k = 1) {
  rigTrack(F, 0);   // состояние боя могло ещё не завестись (новый бой, rig.html)
  ST.get(F).kicks.push({ a, t: 0, k });
}

// ---------- позы ----------
const ease = x => x < 0 ? 0 : x > 1 ? 1 : x * x * (3 - 2 * x);
const bump = (x, a, b) => x <= a || x >= b ? 0 : Math.sin(Math.PI * (x - a) / (b - a));

// Крыс-механик: тяжёлый драчун — пузо дышит, кулаки висят и покачиваются, уши подёргиваются, хвост виляет.
// Рука: плечо (shoulder) → локоть (cuff) → запястье (fist)
function pose0(time, st) {
  const P = {}, add = (n, r = 0, x = 0, y = 0, sy = 0) => {
    const p = P[n] || (P[n] = { r: 0, x: 0, y: 0, sy: 1 });
    p.r += r; p.x += x; p.y += y; p.sy += sy;
  };
  const vis = (n, y, sy = 0) => { const v = (P.vis || (P.vis = {}))[n] || (P.vis[n] = { y: 0, sy: 0 }); v.y += y; v.sy += sy; };
  const br = Math.sin(time * 2.4), br2 = Math.sin(time * 2.4 - 0.7);
  add('hips', 0, 0, 0, 0.012 * br);   // пузо надувается от низа
  add('chest', 0.008 * Math.sin(time * 1.2), 0, -2.5 * br);
  add('head', 0.04 * Math.sin(time * 1.3), 0, -1.5 * br2);
  add('shoulderL', 0.02 * br); add('shoulderR', -0.02 * br);
  add('cuffL', -0.04 * br2); add('cuffR', 0.04 * br2);
  add('fistL', -0.05 * Math.sin(time * 2.4 - 1.3)); add('fistR', 0.05 * Math.sin(time * 2.4 - 1.3));
  const tw = t => bump(t % 3.7, 0, 0.18);   // уши дёргаются раз в 3,7 с, правое чуть позже
  add('earL', -0.03 * br2 - 0.18 * tw(time)); add('earR', 0.03 * br2 + 0.18 * tw(time + 3.45));
  add('tail', 0.12 * Math.sin(time * 3.1));
  if (!st) return P;

  // попадания: часть подкидывает, плавно оседает (место → кость по RIG_ANCHORS)
  for (const { a, t, k: kk } of st.kicks || []) {
    const n = RIG_ANCHORS[st.ch] && RIG_ANCHORS[st.ch][a];
    const k = kk * (t < 0.05 ? t / 0.05 : Math.exp(-(t - 0.05) * (n === 'head' ? 7 : 9)));
    if (n === 'head') { add('head', 0.325 * kk * Math.sin(Math.PI * 2 * t / 0.45) * (1 - ease(t / 0.45)), 0, -20.8 * k); add('earL', -0.39 * k); add('earR', 0.39 * k); }   // голова, ноги +30%, пузо +35% (пользователь)
    else if (n === 'fistL') { add('shoulderL', 0.08 * k); add('cuffL', 0.25 * k); add('fistL', 0.3 * k); }   // кулак отбросило наружу
    else if (n === 'fistR') { add('shoulderR', -0.08 * k); add('cuffR', -0.25 * k); add('fistR', -0.3 * k); }
    else if (n === 'shoulderL') { add('shoulderL', 0.15 * k, 0, -8 * k); add('cuffL', -0.08 * k); }   // плечо вскинуло, рука отстаёт
    else if (n === 'shoulderR') { add('shoulderR', -0.15 * k, 0, -8 * k); add('cuffR', 0.08 * k); }
    else if (n === 'hips') { vis('hips', -13 * k, 0.13 * k * Math.cos(t * 30)); add('chest', 0, 0, -5 * k); }   // удар снизу: пузо подкинуло вверх и колышется, грудь следом (было вниз — пользователь)
    else if (n === 'bootL') add('bootL', 0.234 * k, 0, -15.6 * k);
    else if (n === 'bootR') add('bootR', -0.234 * k, 0, -15.6 * k);
    else if (n === 'tail') add('tail', -0.5 * k);
  }

  // смех: голова запрокинута, пузо трясётся, кулаки к животу, уши торчком (пользователь 11-17: «туша для битья» — дать характер)
  if (st.laugh >= 0) {
    const u = st.laugh, e = Math.sin(Math.PI * Math.min(1, u / LAUGH_T)), sh = Math.sin(u * 30) * e;
    add('head', -0.14 * e + 0.04 * sh, 0, -4 * e); add('chest', 0, 0, 2.5 * sh); vis('hips', 1.5 * sh, 0.025 * sh);
    add('cuffL', 0.2 * e); add('cuffR', -0.2 * e); add('fistL', 0.3 * e); add('fistR', -0.3 * e);
    add('earL', -0.2 * e); add('earR', 0.2 * e);
  }

  // бросок одной рукой (s: −1 левая, +1 правая; −s·угол — рука наружу-вверх): замах — кулак над головой, удар — хлёст вниз-внутрь
  const arm = (s, k, sh = 0) => {   // k: >0 — занесена, <0 — довёрт после удара
    const A = s < 0 ? 'L' : 'R', B = s < 0 ? 'R' : 'L', up = Math.max(0, k), dn = Math.max(0, -k);
    add('shoulder' + A, -s * (0.55 * up - 0.2 * dn) + sh, 0, -6 * up);
    add('cuff' + A, -s * (0.75 * up - 0.25 * dn));
    add('fist' + A, -s * (0.6 * up - 0.4 * dn));
    add('cuff' + B, s * 0.1 * up);
    add('chest', -s * (0.05 * up - 0.06 * dn), -s * 4 * up, -3 * up);
    add('head', s * (0.05 * up - 0.03 * dn), 0, 4 * up);
    add('hips', 0, 0, 4 * up + 2 * dn, -0.02 * (up + dn));
  };
  if (st.cast === 'strike') arm(st.side, ease(st.warn / 0.8), Math.sin(time * 38) * st.warn * 0.03);
  if (st.act === 'throw') {
    const t = st.at / 0.45;
    arm(st.side, t < 0.25 ? 1 - 2.2 * ease(t / 0.25) : -1.2 + 1.2 * ease((t - 0.25) / 0.75));
  }
  // заклинание: обе руки вверх (кулаки над плечами) → удар кулаками вниз, присел
  const raise = (w, sh = 0) => {
    add('shoulderL', 0.6 * w + sh, 0, -8 * w); add('shoulderR', -0.6 * w - sh, 0, -8 * w);
    add('cuffL', 0.6 * w); add('cuffR', -0.6 * w);
    add('fistL', 0.4 * w); add('fistR', -0.4 * w);
    add('chest', 0, 0, -6 * w); add('head', 0, 0, -3 * w); add('tail', 0.25 * w);
  };
  const slam = k => {
    add('shoulderL', -0.12 * k); add('shoulderR', 0.12 * k);
    add('cuffL', -0.2 * k); add('cuffR', 0.2 * k); add('fistL', -0.2 * k); add('fistR', 0.2 * k);
    add('root', 0, 0, 10 * k); add('hips', 0, 0, 0, -0.05 * k); add('chest', 0, 0, 5 * k); add('head', 0, 0, 4 * k);
    add('earL', -0.2 * k); add('earR', 0.2 * k);
  };
  if (st.cast && st.cast !== 'strike') raise(ease(st.warn / 0.8), Math.sin(time * 38) * st.warn * 0.03);
  else if (st.act === 'spell') { const t = st.at, q = ease(t / 0.15); raise(1 - q); slam(q * (1 - ease((t - 0.35) / 0.35))); }
  else if (st.act === 'death') {   // проиграл: сжался и дрожит, дальше — смерть главы (render.drawDeath)
    const q = ease(st.at / 0.35), tr = Math.sin(time * 41) * 0.025 * q;
    slam(q); add('cuffL', tr); add('cuffR', -tr); add('head', tr * 1.5);
  } else if (st.act === 'leap') {
    // крыс, страж и голем — как у Часовщика (пользователь): сжатие (присед, руки к корпусу) → взлёт → раскрытие в полёте → падение → тяжёлое приземление → айдл
    const t = st.at, up = leapUp(t);
    const squeeze = k => {   // локти к бокам, кулаки к пузу, всё оседает на ноги
      add('shoulderL', -0.32 * k); add('shoulderR', 0.32 * k);
      add('cuffL', -0.7 * k); add('cuffR', 0.7 * k);
      add('fistL', -0.35 * k); add('fistR', 0.35 * k);
      add('chest', 0, 0, 8 * k, -0.03 * k); add('head', 0, 0, 7 * k);
      add('hips', 0, 0, 26 * k, -0.08 * k);   // ноги сжались: корпус осел между ботинками, ботинки стоят на полу
      add('bootL', 0.16 * k, -6 * k); add('bootR', -0.16 * k, 6 * k);   // колени в стороны
      add('earL', -0.3 * k); add('earR', 0.3 * k); add('tail', -0.25 * k);
    };
    const open = w => {   // наверху: руки раскинуты вверх-в стороны, грудь колесом, ноги врозь
      add('shoulderL', 0.95 * w, 0, -12 * w); add('shoulderR', -0.95 * w, 0, -12 * w);
      add('cuffL', 1.0 * w); add('cuffR', -1.0 * w);
      add('fistL', 0.5 * w); add('fistR', -0.5 * w);
      add('hips', 0, 0, -10 * w, 0.03 * w); add('chest', 0, 0, -10 * w, 0.05 * w); add('head', 0, 0, -6 * w);
      add('earL', 0.25 * w); add('earR', -0.25 * w); add('tail', 0.5 * w);
    };
    const land = ease((t - 0.77) / 0.08) * (1 - ease((t - 0.95) / 0.4));
    const hold = ease((t - 0.82) / 0.13) * (1 - ease((t - 0.95) / 0.4));
    const prep = ease(t / 0.25) * (1 - ease((t - 0.25) / 0.12));
    const sq = prep + 0.7 * land;
    const op = ease((t - 0.3) / 0.15) * (1 - ease((t - 0.67) / 0.14));
    squeeze(sq); open(op);
    // оверлап: на взлёте руки и уши отстают, наверху догоняют позу
    const ov = -0.3 * ease((t - 0.3) / 0.12) * (1 - ease((t - 0.44) / 0.16));
    add('shoulderL', 0.5 * ov); add('shoulderR', -0.5 * ov);
    add('cuffL', ov); add('cuffR', -ov); add('fistL', 0.8 * ov); add('fistR', -0.8 * ov);
    add('earL', -0.6 * ov); add('earR', 0.6 * ov);
    if (!st.intro) add('root', 0, 0, -90 * up);   // в заставке высоту даёт её дуга полёта
    // ноги: в приседе ботинки подогнуты, в полёте расходятся в стороны
    const lg = 0.4 * ease((t - 0.3) / 0.12) * (1 - ease((t - 0.7) / 0.14));
    add('bootL', -lg, -8 * lg, -22 * lg); add('bootR', lg, 8 * lg, -22 * lg);   // в полёте ботинки поджаты и врозь
    add('hips', 0, 0, 8 * land + 4 * hold); add('head', 0, 0, 6 * land + 2 * hold);
    add('chest', 0, 0, 10 * land + 4 * hold);   // отдача: грудь с руками оседает на пузо
    vis('hips', 4 * land, -0.05 * land);   // пузо сплющилось об землю
  }
  return P;
}
// Тесла-паук: идея та же, что у драчунов, но «руки» — передние лапы. Лапа: 0 — у корпуса, 1 — бедро, 2 — коготь.
// lift(лапа, сторона, u): u > 0 — лапа поднимается наружу-вверх (левая — по часовой), коготь остаётся смотреть вниз
function pose3(time, st) {
  const P = {}, add = (n, r = 0, x = 0, y = 0, sy = 0) => {
    const p = P[n] || (P[n] = { r: 0, x: 0, y: 0, sy: 1 });
    p.r += r; p.x += x; p.y += y; p.sy += sy;
  };
  const vis = (n, y, sy = 0) => { const v = (P.vis || (P.vis = {}))[n] || (P.vis[n] = { y: 0, sy: 0 }); v.y += y; v.sy += sy; };
  const lift = (l, S, u, claw = 0.6) => { const g = S === 'L' ? 1 : -1; add(l + '0' + S, g * 0.45 * u); add(l + '1' + S, g * 0.55 * u); add(l + '2' + S, -g * claw * u); };
  const br = Math.sin(time * 2.6);
  // айдл: корпус покачивается на лапах, лапы по очереди переступают, нижние лапки под головой шевелятся часто
  add('body', 0.01 * Math.sin(time * 1.1), 0, 3 * br);
  vis('body', -2 * br, 0.04 * br);   // корпус дышит заметно (пользователь): раздувается вверх от низа, лапы не тянет
  add('head', 0.04 * Math.sin(time * 1.4), 0, 2 * Math.sin(time * 2.6 - 0.6));
  [['a', 0], ['b', 1.6], ['c', 3.1]].forEach(([l, ph]) => ['L', 'R'].forEach((S, j) => {
    lift(l, S, 0.12 * Math.max(0, Math.sin(time * 2.6 + ph + j * Math.PI)));
  }));
  add('d1L', 0.12 * Math.sin(time * 7)); add('d1R', -0.12 * Math.sin(time * 7 + 1));
  if (!st) return P;

  // попадания (место → кость по RIG_ANCHORS): лапу подкидывает вверх, корпус и голову — как у драчунов
  for (const { a, t, k: kk } of st.kicks || []) {
    const n = RIG_ANCHORS[3][a], k = kk * (t < 0.05 ? t / 0.05 : Math.exp(-(t - 0.05) * (n === 'head' ? 7 : 9)));
    if (n === 'head') add('head', 0.3 * kk * Math.sin(Math.PI * 2 * t / 0.45) * (1 - ease(t / 0.45)), 0, -20 * k);
    else if (n === 'body') { vis('body', -14 * k, 0.1 * k * Math.cos(t * 30)); add('head', 0, 0, -4 * k); }
    else lift(n[0], n.slice(-1), 0.55 * k);
  }

  // бросок: передняя лапа со стороны броска заносится вверх и рубит вниз, корпус отклоняется в другую сторону
  const strike = (s, k, sh = 0) => {   // s: −1 левая, +1 правая; k > 0 — занесена, < 0 — удар
    const S = s < 0 ? 'L' : 'R', up = Math.max(0, k), dn = Math.max(0, -k);
    lift('a', S, 1.2 * up - 0.45 * dn, 0.2); add('a0' + S, sh);
    lift('b', S, 0.35 * up - 0.15 * dn);
    add('body', -s * (0.04 * up - 0.05 * dn), -s * 6 * up + s * 4 * dn, -4 * up + 3 * dn);
    add('head', s * (0.06 * up - 0.04 * dn), 0, 3 * up);
  };
  if (st.cast === 'strike') strike(st.side, ease(st.warn / 0.8), Math.sin(time * 38) * st.warn * 0.03);
  if (st.act === 'throw') { const t = st.at / 0.45; strike(st.side, t < 0.25 ? 1 - 2.2 * ease(t / 0.25) : -1.2 + 1.2 * ease((t - 0.25) / 0.75)); }
  // заклинание: встаёт на дыбы — передние лапы вверх, корпус выше; удар — падает на все лапы, лапы разъезжаются
  const rear = (w, sh = 0) => {
    lift('a', 'L', 0.9 * w + sh, 0.3); lift('a', 'R', 0.9 * w + sh, 0.3); lift('b', 'L', 0.6 * w); lift('b', 'R', 0.6 * w);
    add('body', 0, 0, -14 * w, 0.03 * w); add('head', 0, 0, -6 * w);
  };
  const slam = k => {
    ['a', 'b', 'c'].forEach(l => { lift(l, 'L', -0.25 * k); lift(l, 'R', -0.25 * k); });
    add('root', 0, 0, 12 * k); add('body', 0, 0, 6 * k, -0.06 * k); add('head', 0, 0, 5 * k);
  };
  if (st.cast && st.cast !== 'strike') rear(ease(st.warn / 0.8), Math.sin(time * 38) * st.warn * 0.03);
  else if (st.act === 'spell') { const t = st.at, q = ease(t / 0.15); rear(1 - q); slam(q * (1 - ease((t - 0.35) / 0.35))); }
  else if (st.act === 'death') {   // поджимает лапы под себя и дрожит
    const q = ease(st.at / 0.35), tr = Math.sin(time * 41) * 0.03 * q;
    ['a', 'b', 'c', 'd'].forEach(l => { lift(l, 'L', -0.5 * q + tr, -0.4); lift(l, 'R', -0.5 * q - tr, -0.4); });
    add('root', 0, 0, 14 * q); add('head', tr);
  } else if (st.act === 'leap') {
    // как у Часовщика (пользователь): сжался на лапах → взлёт → лапы раскинуты в полёте → тяжёлое приземление
    const t = st.at, up = leapUp(t);
    const squeeze = k => {   // все лапы поджаты под корпус, корпус осел и сплющился
      lift('a', 'L', -0.45 * k, -0.4); lift('a', 'R', -0.45 * k, -0.4);
      lift('b', 'L', -0.35 * k, -0.3); lift('b', 'R', -0.35 * k, -0.3);
      lift('c', 'L', -0.3 * k, -0.3); lift('c', 'R', -0.3 * k, -0.3);
      add('root', 0, 0, 14 * k); add('body', 0, 0, 10 * k, -0.06 * k); vis('body', 4 * k, -0.05 * k);
      add('head', 0, 0, 8 * k);
    };
    const open = w => {   // наверху: передние лапы вскинуты, остальные раскинуты веером, корпус вытянут
      lift('a', 'L', 1.5 * w, 0.3); lift('a', 'R', 1.5 * w, 0.3);
      lift('b', 'L', 0.75 * w, 0.2); lift('b', 'R', 0.75 * w, 0.2);
      lift('c', 'L', 0.5 * w); lift('c', 'R', 0.5 * w);
      add('body', 0, 0, -12 * w, 0.04 * w); add('head', 0, 0, -6 * w);
      add('d1L', 0.3 * w * Math.sin(time * 14)); add('d1R', -0.3 * w * Math.sin(time * 14 + 1));   // лапки под головой сучат в воздухе
    };
    const land = ease((t - 0.77) / 0.08) * (1 - ease((t - 0.95) / 0.4));
    const hold = ease((t - 0.82) / 0.13) * (1 - ease((t - 0.95) / 0.4));
    const prep = ease(t / 0.25) * (1 - ease((t - 0.25) / 0.12));
    squeeze(prep + 0.3 * land); open(ease((t - 0.3) / 0.15) * (1 - ease((t - 0.67) / 0.14)));
    // оверлап: на взлёте лапы отстают — тянутся вниз, наверху догоняют позу
    const ov = -0.35 * ease((t - 0.3) / 0.12) * (1 - ease((t - 0.44) / 0.16));
    ['a', 'b', 'c'].forEach((l, i) => { lift(l, 'L', ov * (1 - 0.25 * i)); lift(l, 'R', ov * (1 - 0.25 * i)); });
    if (!st.intro) add('root', 0, 0, -110 * up);   // в заставке высоту даёт её дуга полёта
    // приземление: лапы разъехались в стороны от удара, корпус шлёпнулся
    ['a', 'b', 'c'].forEach(l => { lift(l, 'L', 0.35 * land, -0.3); lift(l, 'R', 0.35 * land, -0.3); });
    add('root', 0, 0, 6 * land + 4 * hold); add('body', 0, 0, 12 * land + 4 * hold); add('head', 0, 0, 6 * land + 2 * hold);
  }
  return P;
}
// Часовщик, айдл: качается как маятник — маятник-рука идёт по часам, коготь и голова с запаздыванием
function pose4(time, st) {
  const P = {}, add = (n, r = 0, x = 0, y = 0, sy = 0) => {
    const p = P[n] || (P[n] = { r: 0, x: 0, y: 0, sy: 1 });
    p.r += r; p.x += x; p.y += y; p.sy += sy;
  };
  const br = Math.sin(time * 2.2), br2 = Math.sin(time * 2.2 - 0.8);
  const sw = Math.sin(time * Math.PI), sw2 = Math.sin(time * Math.PI - 0.9);   // такт маятника — 1 с
  add('root', 0, 0, 3 * br);
  add('legL', 0, 0, 0, -0.02 * br); add('legR', 0, 0, 0, -0.02 * br);
  add('torso', 0.006 * sw, 2 * sw, 0, 0.012 * br);   // качается больше сдвигом, чем наклоном — плечи остаются на одной высоте
  add('head', -0.035 * sw2 + 0.015 * Math.sin(time * 0.7));   // только наклон на шее: сдвиг отрывал голову
  add('upperL', 0.03 * br2 - 0.02 * sw); add('upperR', -0.03 * br2 - 0.02 * sw);
  add('cuffL', 0.05 * br2); add('cuffR', -0.05 * br2);
  add('handL', 0.08 * Math.sin(time * 1.7 - 1.2));
  add('handR', 0.22 * Math.sin(time * Math.PI - 1.6));
  if (!st) return P;

  // попадания: часть резко подкидывает и она плавно оседает обратно (без качания)
  for (const { a, t, k: kk } of st.kicks || []) {
    const k = kk * (t < 0.05 ? t / 0.05 : Math.exp(-(t - 0.05) * (a === 0 ? 7 : 9)));   // голова оседает на 30% дольше
    if (a === 0) {   // голова: вздёрнулась и за одно движение мотнулась в одну сторону и в другую, 0,45 с
      add('head', 0.277 * kk * Math.sin(Math.PI * 2 * t / 0.45) * (1 - ease(t / 0.45)), 0, -18.5 * k);
    } else if (a === 1 || a === 2) {   // часы, шестерня: вздрагивает только картинка корпуса — голова, воротник и руки на месте
      const v = (P.vis || (P.vis = {})).torso || (P.vis.torso = { y: 0, sy: 0 });
      v.y += -18.5 * k;   // подлетает целиком, без сплющивания
    }
    else if (a === 3) { add('cuffL', 0.25 * k); add('handL', 0.35 * k); add('upperL', 0.06 * k); }   // коготь подбросило вверх-наружу
    else if (a === 4) { add('cuffR', -0.25 * k); add('handR', -0.45 * k); add('upperR', -0.06 * k); }   // маятник отлетел вверх
    else if (a === 5) { add('legL', 0.19 * k, 0, -12.6 * k); }                            // ногу подбило
    else if (a === 6) { add('legR', -0.19 * k, 0, -12.6 * k); }
    else if (a === 7) { add('upperL', 0.2 * k, 0, -6 * k); add('cuffL', 0.1 * k); }   // плечо вскинуло вверх-наружу, рука следом
    else if (a === 8) { add('upperR', -0.2 * k, 0, -6 * k); add('cuffR', -0.1 * k); }
  }

  // замах и бросок одной рукой (s: −1 — коготь слева, +1 — маятник справа); s·угол — рука внутрь, к груди
  // замах: рука заводится поперёк груди (поверх корпуса), бросок — мах наружу, из кисти летят шестерни
  const arm = (s, k, sh = 0) => {   // k: >0 — рука у груди, <0 — мах наружу
    const A = s < 0 ? 'L' : 'R', B = s < 0 ? 'R' : 'L', back = Math.max(0, k), fwd = Math.max(0, -k);
    add('upper' + A, s * (0.55 * back - 0.5 * fwd) + sh, 0, -4 * back);
    add('cuff' + A, s * (1.3 * back - 0.3 * fwd));   // предплечье складывается поперёк груди
    add('hand' + A, s * (0.6 * back - 0.6 * fwd));   // кисть / маятник хлёстко догоняют мах
    add('upper' + B, -s * 0.08 * back);
    add('torso', s * (0.04 * back - 0.06 * fwd), s * (5 * back - 7 * fwd));
    add('head', -s * (0.05 * back - 0.04 * fwd));
    add('root', 0, 0, 5 * back + 3 * fwd);
    add('legL', 0, 0, 0, -0.025 * (back + fwd)); add('legR', 0, 0, 0, -0.025 * (back + fwd));
  };
  if (st.cast === 'strike') {
    const w = ease(st.warn / 0.8);
    arm(st.side, w, Math.sin(time * 38) * st.warn * 0.03);   // к концу замаха рука дрожит от натуги
  }
  if (st.act === 'throw') {
    const t = st.at / 0.45;
    arm(st.side, t < 0.25 ? 1 - 2.2 * ease(t / 0.25) : -1.2 + 1.2 * ease((t - 0.25) / 0.75));   // у груди → мах наружу → покой
  }
  // позы заклинания — их же берёт прыжок: «разжатие» (локти вниз-в стороны, предплечья вверх) и «сжатие» (локти к бокам, кисти к поясу)
  const open = (w, sh = 0) => {
    add('upperL', 0.4 * w + sh, 0, -5 * w); add('upperR', -0.4 * w - sh, 0, -5 * w);
    add('cuffL', 1.25 * w); add('cuffR', -1.25 * w);
    add('handL', 0.2 * w); add('handR', -0.3 * w + 0.25 * w * Math.sin(time * 9));   // маятник в руке раскачивается быстрее
    add('torso', 0, 0, -6 * w, 0.03 * w);
  };
  const squeeze = k => {
    add('upperL', -0.35 * k); add('upperR', 0.35 * k);
    add('cuffL', -0.8 * k); add('cuffR', 0.8 * k);
    add('handL', -0.3 * k); add('handR', 0.4 * k);
    add('torso', 0, 0, 6 * k, -0.03 * k);
    add('head', 0, 0, 5 * k);   // голова чуть оседает на шею
    add('root', 0, 0, 12 * k); add('legL', 0, 0, 0, -0.06 * k); add('legR', 0, 0, 0, -0.06 * k);
  };
  // присед прыжка — как у крыса (пользователь): корпус оседает между ногами и сплющивается, ступни стоят, колени в стороны
  const crouch = k => {
    add('upperL', -0.35 * k); add('upperR', 0.35 * k);
    add('cuffL', -0.8 * k); add('cuffR', 0.8 * k);
    add('handL', -0.3 * k); add('handR', 0.4 * k);
    add('torso', 0, 0, 28 * k, -0.08 * k); add('head', 0, 0, 8 * k);
    add('legL', 0.16 * k, -6 * k, 0, -0.1 * k); add('legR', -0.16 * k, 6 * k, 0, -0.1 * k);
  };
  if (st.cast && st.cast !== 'strike') {
    const w = ease(st.warn / 0.8);
    open(w, Math.sin(time * 38) * st.warn * 0.03); add('root', 0, 0, -4 * w);   // руки дрожат от натуги
  } else if (st.act === 'spell') {   // разжатие перетекает в сжатие за 0.2 с, держится и отпускает
    const t = st.at, q = ease(t / 0.2);
    open(1 - q); add('root', 0, 0, -4 * (1 - q));
    squeeze(q * (1 - ease((t - 0.4) / 0.5)));
  } else if (st.act === 'death') {   // проиграл: за 0,35 с сжимается и дрожит в этой позе, дальше — смерть главы (render.drawDeath)
    const t = st.at, q = ease(t / 0.35), tr = Math.sin(time * 41) * 0.025 * q;
    squeeze(q); add('upperL', tr); add('upperR', -tr); add('head', tr * 1.5);
  } else if (st.act === 'leap') {
    // сжатие (присед) → взлёт → зависание в разжатии → падение → сжатие на 60% → айдл
    const t = st.at, up = leapUp(t);
    const land = ease((t - 0.77) / 0.08) * (1 - ease((t - 0.95) / 0.4));         // приземлился, держит позу
    const hold = ease((t - 0.82) / 0.13) * (1 - ease((t - 0.95) / 0.4));         // мувинг-холд: в позе продолжает чуть оседать
    const prep = ease(t / 0.25) * (1 - ease((t - 0.25) / 0.12));                 // присел перед прыжком
    const sq = prep + 0.7 * land;                                                  // и после
    const op = ease((t - 0.3) / 0.15) * (1 - ease((t - 0.67) / 0.14));             // наверху — разжатие
    crouch(sq); open(op);
    // оверлап: на взлёте руки отстают, корпус встал наверху — руки плавно догоняют позу, без перелёта
    const ov = -0.3 * ease((t - 0.3) / 0.12) * (1 - ease((t - 0.44) / 0.16));
    add('upperL', 0.5 * ov); add('upperR', -0.5 * ov);
    add('cuffL', ov); add('cuffR', -ov);
    add('handL', 0.8 * ov); add('handR', -1.1 * ov);
    if (!st.intro) add('root', 0, 0, -110 * up);   // в заставке высоту даёт её дуга полёта
    // ноги: в полёте поджаты и врозь (как у крыса)
    const lg = 0.4 * ease((t - 0.3) / 0.12) * (1 - ease((t - 0.7) / 0.14));
    add('legL', lg, -8 * lg, -22 * lg, 0.05 * up); add('legR', -lg, 8 * lg, -22 * lg, 0.05 * up);
    add('head', 0.04 * sq, 0, 6 * land + 2 * hold);
    add('torso', 0, 0, 10 * land + 4 * hold);   // отдача: корпус с руками и головой оседает на ноги
    const v = (P.vis || (P.vis = {})).torso || (P.vis.torso = { y: 0, sy: 0 }); v.y += 4 * land; v.sy -= 0.05 * land;   // корпус сплющился об землю
  }
  return P;
}
const POSES = { 0: pose0, 1: pose0, 2: pose0, 3: pose3, 4: pose4 };   // страж и голем двигаются как крыс (те же части без ушей и хвоста)
// уязвимые места (BOSS_ANCHORS) едут вместе с частями: к какой кости привязано каждое
// Крыс: голова, кулаки, пузо, ботинки, хвост. Часовщик: голова, часы, шестерня-маятник, коготь, маятник-рука, ботинки, плечи
export const RIG_ANCHORS = { 0: ['head', 'fistL', 'fistR', 'hips', 'bootL', 'bootR', 'tail'],
  3: ['head', 'body', 'b1L', 'b1R', 'b2L', 'b2R', 'a2L', 'a2R'],   // паук: голова, колба, передние лапы, клешни, задние (внешние) лапы
  1: ['head', 'shoulderL', 'shoulderR', 'hips', 'fistL', 'fistR', 'bootL', 'bootR'], 2: ['head', 'shoulderL', 'shoulderR', 'hips', 'fistL', 'fistR', 'bootL', 'bootR'], 4: ['head', 'torso', 'torso', 'handL', 'handR', 'legL', 'legR', 'upperL', 'upperR'] };
// где места сейчас — в единицах босса по последнему кадру рига (до общих сдвигов рендера); sp — SPRITE (кадр 800×880 → единицы)
export function rigAnchorPoints(ch, anchors, sp) {
  const bones = RIG_ANCHORS[ch];
  if (!bones || !LAST) return null;
  const k = sp.w / 800;
  return anchors.map(([ax, ay], i) => {
    const p = rigPoint(bones[i], (ax - sp.x) / k, (ay - sp.y) / k);
    return [p.x * k + sp.x, p.y * k + sp.y];
  });
}
// откуда летит снаряд: точка кисти в кадре 800×880 по последнему кадру рига (rigPoint)
export const RIG_HANDS = { 3: { L: ['a2L', 75, 650], R: ['a2R', 725, 650] }, 0: { L: ['fistL', 170, 560], R: ['fistR', 630, 560] }, 1: { L: ['fistL', 143, 610], R: ['fistR', 652, 605] }, 2: { L: ['fistL', 146, 600], R: ['fistR', 656, 600] }, 4: { L: ['handL', 140, 650], R: ['handR', 676, 660] } };
// насколько прыжок приближает босса к экрану (масштаб поверх рига) — для рендера
export function rigLeapScale(st) {
  if (!st || st.act !== 'leap' || st.intro) return 1;
  return 1 + 0.22 * leapUp(st.at);
}
// высота прыжка Часовщика 0..1: взлёт 0.3–0.48, зависание до 0.67 (чуть плывёт), падение с разгоном до 0.81
function leapUp(t) {
  if (t < 0.3) return 0;
  if (t < 0.48) return ease((t - 0.3) / 0.18);
  if (t < 0.67) return 1 + 0.04 * Math.sin((t - 0.48) / 0.19 * Math.PI);
  if (t < 0.81) { const x = (t - 0.67) / 0.14; return 1 - x * x; }
  return 0;
}

// ---------- отрисовка в холст исходного размера ----------
// холст с полями RIG_PAD: поднятые руки не обрезаются краем кадра 800×880
export const RIG_PAD = 220;
// смерть «на части» (render.js): картинки частей и их матрицы на последнем кадре drawRig — в кадре 800×880
export function rigPose(ch, time, st) { rigFrame(ch, time, st, false); }   // только матрицы частей (для rigPieces) — без рисования в холст 1240×1320
export function rigImages(ch) { const p = `boss${ch}/`; return Object.keys(IMG).filter(k => k.startsWith(p)).map(k => IMG[k]); }
export function rigPieces(ch) {
  const out = [], meta = META[ch];
  for (const n of rigOrder(ch)) {
    const im = IMG[`boss${ch}/${n}`];
    if (!im || !LAST || !LAST[n]) continue;
    const [x, y, a = 0] = meta[n], cx = x + im.width / 2, cy = y + im.height / 2;
    let m = new DOMMatrix().translate(-RIG_PAD, -RIG_PAD).multiply(LAST[n]);
    if (a) m = m.translate(cx, cy).rotate(a).translate(-cx, -cy);
    const c = m.transformPoint({ x: cx, y: cy });
    out.push({ im, x, y, m, cx: c.x, cy: c.y });
  }
  return out;
}
let CV = null, CVG = null, LAST = null;
export function rigPoint(part, x, y) {   // точка части после последнего drawRig — в кадре 800×880
  const p = LAST[part].transformPoint({ x, y });
  return { x: p.x - RIG_PAD, y: p.y - RIG_PAD };
}
// rig.html: какая часть под точкой кадра 800×880 (верхняя непрозрачная) — по последнему кадру
const ALPHA = {};
function alphaOf(im) {
  if (ALPHA[im.src]) return ALPHA[im.src];
  const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const g = c.getContext('2d'); g.drawImage(im, 0, 0);
  return (ALPHA[im.src] = { w: im.width, h: im.height, d: g.getImageData(0, 0, im.width, im.height).data });
}
export function rigHit(ch, fx, fy) {
  const rig = RIGS[ch], meta = META[ch]; if (!LAST || !meta) return null;
  for (const n of rigOrder(ch).reverse()) {
    if (HIDE.has(n)) continue;
    const im = IMG[`boss${ch}/${n}`], [x, y, a = 0] = meta[n]; let m = LAST[n]; if (!im || !m) continue;
    if (a) { const cx = x + im.width / 2, cy = y + im.height / 2; m = m.translate(cx, cy).rotate(a).translate(-cx, -cy); }
    const q = m.inverse().transformPoint({ x: fx + RIG_PAD, y: fy + RIG_PAD }), ix = Math.floor(q.x - x), iy = Math.floor(q.y - y), A = alphaOf(im);
    if (ix >= 0 && iy >= 0 && ix < A.w && iy < A.h && A.d[(iy * A.w + ix) * 4 + 3] > 30) return n;
  }
  return null;
}
// сустав части в кадре 800×880 и перевод точки кадра в систему родителя (для переноса пивота)
export function rigJointWorld(ch, n) {
  if (!LAST || !LAST.root) return null;
  const d = RIGS[ch].parts.find(p => p[0] === n), [px, py] = jointOf(ch, d), [ox, oy] = offOf(ch, n), p = LAST[d[1]].transformPoint({ x: px + ox, y: py + oy });
  return { x: p.x - RIG_PAD, y: p.y - RIG_PAD };
}
export function rigToParent(ch, n, fx, fy) {
  if (!LAST || !LAST.root) return [0, 0];
  const d = RIGS[ch].parts.find(p => p[0] === n), q = LAST[d[1]].inverse().transformPoint({ x: fx + RIG_PAD, y: fy + RIG_PAD });
  return [Math.round(q.x), Math.round(q.y)];
}
// позы костей и список частей с матрицами (в холсте с полями RIG_PAD) — общий для drawRig и drawRigDirect
function rigFrame(ch, time, st, cast) {
  const rig = RIGS[ch], meta = META[ch], P = STILL ? {} : POSES[ch](time, st);
  const M = { root: new DOMMatrix().translate(RIG_PAD, RIG_PAD) };
  const rp = P.root; if (rp) M.root = M.root.translate(rp.x, rp.y);
  for (const [n, par] of rig.parts) {   // родители идут раньше детей — кроме hips (родитель груди и хвоста)
    if (!M[par]) bone(rig, P, M, par, ch);
    bone(rig, P, M, n, ch);
  }
  LAST = M;
  const list = [];
  for (const n of rigOrder(ch).filter(n => !HIDE.has(n))) {
    const im = IMG[`boss${ch}/${n === 'head' && cast ? 'head_cast' : n}`] || IMG[`boss${ch}/${n}`];
    const [x, y, a = 0] = meta[n];
    let m = M[n];
    const v = P.vis && P.vis[n];   // сдвиг только картинки части — детям не передаётся
    if (v) { const [px, py] = jointOf(ch, rig.parts.find(p => p[0] === n)); m = m.translate(px, py + v.y).scale(1, 1 + v.sy).translate(-px, -py); }
    if (a) { const cx = x + im.width / 2, cy = y + im.height / 2; m = m.translate(cx, cy).rotate(a).translate(-cx, -cy); }
    list.push([im, x, y, m]);
  }
  return list;
}
// силуэт части (#000 по её альфе) — готовится один раз на картинку
const SIL = new WeakMap();
function silPart(im) {
  let c = SIL.get(im); if (c) return c;
  c = document.createElement('canvas'); c.width = im.width; c.height = im.height;
  const g = c.getContext('2d'); g.drawImage(im, 0, 0); g.globalCompositeOperation = 'source-in'; g.fillStyle = '#000'; g.fillRect(0, 0, c.width, c.height);
  SIL.set(im, c); return c;
}
// босс сразу в g, без промежуточного холста 1240×1320 (очистка + части + перенос целиком — три полноэкранные операции на кадр;
// там, где 2D рисует процессор — приложение Playgama, — это и были фризы в боях и на уровнях с клеткой, 11-17).
// Текущая матрица g — в единицах кадра 800×880 (как drawImage(drawRig(...), -RIG_PAD, -RIG_PAD)). sil — чёрный силуэт
export function drawRigDirect(g, ch, time, st, cast, sil = false) {
  const list = rigFrame(ch, time, st, cast);
  g.save(); g.translate(-RIG_PAD, -RIG_PAD);
  const base = g.getTransform();
  for (const [im, x, y, m] of list) { g.setTransform(base.multiply(m)); g.drawImage(sil ? silPart(im) : im, x, y); }
  g.restore();
}
export function drawRig(ch, time, st, cast) {
  if (!CV) { CV = document.createElement('canvas'); CV.width = 800 + 2 * RIG_PAD; CV.height = 880 + 2 * RIG_PAD; CVG = CV.getContext('2d'); }
  const g = CVG, rig = RIGS[ch];
  g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, CV.width, CV.height);
  const list = rigFrame(ch, time, st, cast), M = LAST;
  for (const [im, x, y, m] of list) { g.setTransform(m); g.drawImage(im, x, y); }
  if (JOINTS || STILL) for (const d of rig.parts) {
    const [jx, jy] = jointOf(ch, d), [ox, oy] = offOf(ch, d[0]), px = jx + ox, py = jy + oy, on = d[0] === SEL;
    g.setTransform(M[d[1]]); g.fillStyle = on ? '#f22' : '#0f0'; g.beginPath(); g.arc(px, py, on ? 9 : 6, 0, 7); g.fill();
  }
  g.setTransform(1, 0, 0, 1, 0, 0);
  return CV;
}
function bone(rig, P, M, n, ch) {
  if (M[n]) return;
  const d = rig.parts.find(p => p[0] === n); if (!d) return;
  const par = d[1], [px, py] = jointOf(ch, d), rest = (EDIT[ch] && EDIT[ch].rest && EDIT[ch].rest[n]) || 0;   // rest — ручной поворот в покое (rig.html)
  if (!M[par]) bone(rig, P, M, par, ch);
  const p = P[n] || { r: 0, x: 0, y: 0, sy: 1 };
  const [ox, oy] = offOf(ch, n);
  M[n] = M[par].translate(px + p.x + ox, py + p.y + oy).rotate(p.r * 180 / Math.PI + rest).scale(1, p.sy).translate(-px, -py);
}
