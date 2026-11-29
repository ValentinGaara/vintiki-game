// main.js — запуск, экраны, игровой цикл
import { Game, botChoose, botBoss, SLING, BELT_N, BOSS_HEAD, BOSS_ANCHORS, BOSS_TORSO, PULL_MAX } from './game.js';
import { LAYOUTS } from './layouts.js';
import { generateLevel, LEVELS, INTRO } from './levels.js';
import { Renderer, FW, FH, BX, BY, setTrayRoom, setFrameH, VIEW, setView, leftColX, rightColX, LAND_Y0, LAND_Y0_BOSS, LAND_Y1, SIDE_MIN, boxPos, BOX_H } from './render.js';
import { makePortal, makeDoor, makeCage, makeCageBack, HANDLE_CH } from './scenes.js';
import { loadArt, loadLateArt, ART } from './art.js';
import { loadRigs } from './rig.js';
import { SCREW_COLORS, loadFx } from './render.js';
import { audio } from './audio.js';
import { sdk, PLATFORM, NOADS } from './sdk.js';
import { iconifyDOM } from './icons.js';
import { save, NLEVELS } from './storage.js';
import { setLang, t, tl } from './i18n.js';
import * as ui from './ui.js';
import { UPGRADES, upPrice, gameOpts, upLevel, levelReward, endlessBonus, newUps } from './upgrades.js';
import { ACH, fromSave, fromWin, COMBO_N } from './achievements.js';

import { params } from './params.js';
const DEV = params.has('dev');
const AUTO = params.has('auto');
const SPEED = Number(params.get('speed')) || 1;
// с какой двери открыта способность: по одной на главу — на 3-й двери главы 1, дальше на второй двери главы
// (пользователь: на первой двери главы и так новый винтик — две новинки сразу много)
const ABIL_AT = { undo: 0, magnet: 6, xray: 16 };   // «Призрак» — с 17-го уровня, гл.4 (пользователь 11-03; было 12-й, гл.3)   // Замедление убрано (пользователь: 3 способности, доработаем отдельно)
const abilCh = ab => LEVELS[ABIL_AT[ab]].ch + 1;
// докуда дошёл сюжет: в свободном режиме открыты только способности, найденные в сюжете (#93)
const storyAt = () => endless ? save.data.unlocked : levelIdx;
// Подсказки по шагам: уровень → событие → ключ текста (каждая показывается один раз за уровень)
const LEVEL_TIPS = {
  0: { unscrew: 'tip1', latchOpen: 'tipLatch' },   // старт калитки — реплика Искры про засов (onLevelReady)
  1: { start: 'tipOverlap', trayLand: 'tip2' },
  2: { trayLand: 'tipTray3' },
};
const LAST = NLEVELS - 1;
// Обучение новому винтику на его первом уровне: Искра объясняет по шагам (старт → первое действие → итог).
// Ошибка «во льду / под током / заперто» объясняется и позже — один раз за игру (seen.teach_*).
const TEACH = {
  magnet: { start: 'teachMagnet1', magnet: 'teachMagnet2' },
  bomb: { start: 'teachBomb1', boom: 'teachBomb2' },
  blank: { start: 'teachBlank1' },   // коротко, без затемнения и руки (пользователь 11-10)
  rust: { start: 'teachRust1', hit: 'teachRust2', done: 'teachRust3' },
  frozen: { start: 'teachIce1', ice: 'teachIce2', thaw: 'teachIce3' },
  spark: { start: 'teachSpark1', shock: 'teachSpark2', done: 'teachSpark3' },
  chain: { start: 'teachChain1', chain: 'teachChain2', done: 'teachChain3' },
  pair: { start: 'teachPair1', pair: 'teachPair2', done: 'teachPair3' },
};
const MISS_TYPE = { ice: 'frozen', shock: 'spark', chain: 'chain', pair: 'pair' };
function teachType(ty, step, ms = 4500) {
  if (params.has('notips')) return false;   // скриншоты уровней без обучения
  const key = TEACH[ty] && TEACH[ty][step];
  if (!key || tipsShown.has(key)) return false;
  const intro = INTRO[ty] === levelIdx;
  if (!intro && (step === 'start' || save.data.seen['teach_' + key])) return false;
  tipsShown.add(key); save.data.seen['teach_' + key] = true; save.write();
  ui.say(t(key), ms); return true;
}
// звуки атак боссов
const BOSS_SFX = { clock: () => audio.tick(), oil: () => audio.splat(), blizzard: () => audio.wind(), avalanche: () => audio.bossAttack(), timestop: () => audio.tick(), rewind: () => audio.rewind(), chain: () => audio.shock(), blink: () => audio.magic(), volley: () => audio.bossAttack(), web: () => audio.splat() };

const frame = document.getElementById('frame');
const canvas = document.getElementById('cv');
const hud = document.getElementById('hud');
const renderer = new Renderer(canvas);
renderer.setHandCanvas(document.getElementById('hand'));
const levelCache = [];
const portalCache = [], doorCache = {}, cageCache = {};

let scene = 'loading';     // loading | menu | levels | game | win
let game = null, levelIdx = 0;
let userPaused = false;
const pauseReasons = new Set();
let shownReveal = 0;
let tutorial = 0;          // 0 — нет, 1 — рука, 2 — ждём лоток
let winReward = 0, x2Used = false;
let autoT = 0;
let introQueue = [];
let missTipShown = false;
let heldTip = false;   // подсказка «держит засов» — раз за дверь
let tipsShown = new Set();
let bombWait = false;   // ждём, когда взрывчатый станет доступен, чтобы показать его
let typeTut = -1, typeTutT = 0, typeTutX = -1;  // рука и подсветка на первом винтике нового типа (X — второй подсвеченный: замок к ключу)
let fightTutPending = false;     // обучение боя начнётся, когда босс приземлится
// Обучение боя по шагам: 1 — выбери снаряд, 2 — стреляй (два раза), 5 — показательный замах; 0 — нет
let bossTut = 0, tutHits = 0, fightLoreShown = false, wrongAt = -Infinity;
// обучение боя с лентой (глава 1): 1 лента → 2 тяни и целься → 3 снаряд летит → 4 голова ×2 → 5 летит в голову → 6 шестерня → 7 сердца
let beltTut = 0, beltTutT = 0, beltTutPending = false, gearFrozen = false;
const ammoEl = document.getElementById('ammo');

const setLoad = (p) => { const b = document.querySelector('.loadbar i'); if (b) b.style.width = p + '%'; };
const portal = (ch, boss = false, hero = false) => {
  const k = ch + (boss ? 'b' : '') + (hero ? 'h' : '');
  return portalCache[k] || (portalCache[k] = makePortal(ch, boss, undefined, undefined, hero));
};

// ---------- масштаб ----------
const stage = document.getElementById('stage');
// качество не запоминается (11-17, v47): запомненные 0,55 давали «мыло» на телефонах навсегда; старое значение стираем
try { localStorage.removeItem('screws_quality'); } catch (e) {}
const initQ = () => 1;
let qScale = initQ(), qT = 0, qN = 0;
// лёгкий режим — приложение Playgama (Android WebView): там фризит даже мощный планшет, в Chrome на тех же устройствах плавно (11-17).
// Без свечения shadowBlur на главном холсте каждый кадр, вдвое меньше частиц, без теней-фильтров и вечных анимаций фона в интерфейсе.
// ?lite=1 — включить на ПК, ?lite=0 — выключить в WebView
// 11-17, пользователь: облегчённые эффекты (свечение, частицы, тени-фильтры, заряд способности) — на всех устройствах;
// без анимаций фона и декораций (класс lite) — только в приложении. ?lite=0 — всё как раньше (сравнение)
const LITE_FX = params.get('lite') !== '0';
// ?rlog=1 — замеры кадров раз в 2 с на сервер разработки (POST /__log, его печатает tools/serve.mjs): отладка в WebView телефона без DevTools
const RLOG = params.has('rlog') ? { ft: [], cpu: [], t: 0, lt: 0, prev: 0 } : null;
if (RLOG && window.PerformanceObserver) try { new PerformanceObserver(l => { for (const e of l.getEntries()) RLOG.lt += e.duration; }).observe({ type: 'longtask' }); } catch (e) { /* нет longtask */ }
// WebGL-слой под холстом: фон, рама и картинка двери/боя рисуются видеокартой (в WebView приложения Canvas 2D считает процессор). ?gl=0 — выключить
const GL_ON = params.get('gl') !== '0' && !params.has('shot') && renderer.enableGL();
const LITE = params.has('lite') ? params.get('lite') !== '0' : /; wv\)/.test(navigator.userAgent);
if (LITE_FX) {
  document.documentElement.classList.add('litefx');
  renderer.lite = true;
  // свечение shadowBlur отключает render.js сам по renderer.lite (v47; подмена свойства у ctx могла замедлять все вызовы холста в WebView)
}
// тени-фильтры drop-shadow и анимации filter в CSS — в лёгком режиме убираем (grayscale/brightness состояний остаются)
function liteCss() {
  const walk = (list, inKf) => { for (const r of list) {
    const st = r.style;
    if (st && st.filter) { if (inKf) st.removeProperty('filter'); else if (/drop-shadow/.test(st.filter)) { const v = st.filter.replace(/drop-shadow\([^()]*(\([^()]*\)[^()]*)*\)/g, '').trim(); if (v) st.filter = v; else st.removeProperty('filter'); } }
    if (r.cssRules) walk(r.cssRules, inKf || r.type === 7); } };
  try { for (const sh of document.styleSheets) walk(sh.cssRules, false); } catch (e) {}
}   // адаптивное качество: средний кадр дольше ~36 мс (меньше 28 FPS) — разрешение холста ниже на 20%, до 0,55
// широкий экран: в бою рогатка и снаряды ниже рамки двери, поэтому низ кадра у боя свой (иначе рогатку срезает)
const LAND_Y1_BOSS = 1240;
// viewK: 0 — кадр двери, 1 — кадр боя; между ними плавно за VIEW_MS (BUGS #29: экран рывком съезжал в начале боя)
let viewK = 0, viewFrom = 0, viewTo = 0, viewT0 = 0, viewSnap = true;
const VIEW_MS = 600;
let layoutKey = '';
function layout(keepK = false) {
  // размер — по сцене (position: fixed на весь экран), а не window.innerWidth: на телефонах тот бывает шире экрана
  const w = stage.clientWidth || window.innerWidth, h = stage.clientHeight || window.innerHeight;
  if (!w || !h) return;   // окно ещё без размера (скрытый iframe): иначе в кадр уходит NaN и отрисовка падает
  // тот же размер — ничего не делаем: в каталоге Playgama страница вокруг iframe шлёт resize десятками (адресная строка, прокрутка),
  // и каждый пересоздавал холст и все спрайты — фризы на дверях с большим числом картинок (лёд, стекло)
  const key = w + 'x' + h + '|' + viewK + '|' + qScale + '|' + keepK + '|' + (window.devicePixelRatio || 1);
  if (key === layoutKey) return;
  layoutKey = key; posCache.clear();
  // высота кадра — под пропорции экрана (на вытянутом телефоне больше 1280), сдвиги групп — в CSS-переменные
  const shot = params.has('shot');
  let L = setFrameH(shot ? 1280 : FW * h / w);
  const sP = Math.min(w / FW, h / FH);
  // горизонтальный экран: столбец 720 по центру, видна его полоса LAND_Y0…LAND_Y1, шапка и низ — в боковых колонках;
  // берём, только если доска так заметно крупнее (квадрат и портрет остаются как были)
  const Y0 = LAND_Y0 + (LAND_Y0_BOSS - LAND_Y0) * viewK;   // в бою строки капсул нет — экран боя прежнего размера (пользователь 11-10)
  const Y1 = LAND_Y1 + (LAND_Y1_BOSS - LAND_Y1) * viewK;
  const sL = Math.min(w / (FW + 2 * SIDE_MIN), h / (Y1 - Y0));
  const land = !shot && sL > sP * 1.08;
  const s = shot ? 1 : land ? sL : sP;
  if (land) {
    L = setFrameH(1280);
    const VW = w / s, VH = h / s, y0 = Y0 - (VH - (Y1 - Y0)) / 2, ck = VH / 1280;
    setView(true, VW, VH, (VW - FW) / 2, -y0);
    frame.style.setProperty('--lc', leftColX() + 'px'); frame.style.setProperty('--rc', rightColX() + 'px');
    frame.style.setProperty('--sw', (VW - FW) / 2 + 'px'); frame.style.setProperty('--y0', y0 + 'px'); frame.style.setProperty('--y1', y0 + VH + 'px');
    frame.style.setProperty('--ck', ck); frame.style.setProperty('--cx', (VW - FW * ck) / 2 + 'px'); frame.style.setProperty('--cxs', (VW - FW * ck) / 2 / ck + 'px');   // меню и окна — столбцом 720×1280 по центру
  } else setView(false, FW, FH, 0, 0);
  frame.classList.toggle('land', land);
  setTextK(land ? h / 1280 : 0);
  frame.style.width = canvas.style.width = VIEW.w + 'px';
  frame.style.height = canvas.style.height = VIEW.h + 'px';
  frame.style.setProperty('--dt', L.top + 'px'); frame.style.setProperty('--db', L.board + 'px'); frame.style.setProperty('--dd', L.bottom + 'px'); frame.style.setProperty('--de', (FH - 1280 - L.bottom) + 'px');
  frame.style.left = '0px'; frame.style.top = '0px';
  frame.style.transform = shot ? 'none' : `translate(${(w - VIEW.w * s) / 2}px, ${(h - VIEW.h * s) / 2}px) scale(${s})`;
  // keepK — кадр в движении (переход дверь ↔ бой): чёткость прежняя, спрайты не пересобираем каждый кадр
  renderer.resize(keepK && renderer.k ? renderer.k : Math.round(Math.max(0.5, Math.min(1.6, s * Math.min(window.devicePixelRatio || 1, 2)) * qScale) * 20) / 20, keepK);   // шаг 0,05: дрожание высоты (адресная строка) не пересобирает спрайты   // потолок 1,6 и qScale — авто-снижение при низком FPS
}
// CrazyGames проверяет читаемость в окнах 16:9 на ПК при DPR 1 (907×510, 821×462): в горизонтальном режиме столбец экранов
// 720×1280 ужат по высоте до ×0,36–0,4, подписи выходят 8–11 px. Мелкий текст экранов и окон поднимаем до MIN_TEXT_PX на экране.
const MIN_TEXT_PX = 13;
let textK = 0;   // экранных px на px столбца (h/1280 в горизонтальном режиме); 0 — не поднимаем
function boostText() {
  const root = document.getElementById('screens');
  if (!root) return;
  for (const el of root.querySelectorAll('[data-fs]')) { el.style.fontSize = ''; delete el.dataset.fs; }
  if (!textK) return;
  const need = MIN_TEXT_PX / textK;
  for (const el of root.querySelectorAll('*')) {
    if (!el.firstChild || ![...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()) || el.textContent.trim().length <= 2) continue;   // цифры в значках (медали) — по размеру значка, не трогаем
    const fs = parseFloat(getComputedStyle(el).fontSize);
    if (fs && fs < need - 0.5) { el.dataset.fs = fs; el.style.fontSize = Math.min(need, fs * 1.4).toFixed(1) + 'px'; }   // не больше ×1,4: подписи в рамках фиксированного размера (карточки меню) иначе обрезаются
  }
}
let boostQueued = false;
const boostSoon = () => { if (!boostQueued) { boostQueued = true; requestAnimationFrame(() => { boostQueued = false; boostText(); }); } };
function setTextK(k) { if (k && k * 28 >= MIN_TEXT_PX * 1.6) k = 0; if (k === textK) return; textK = k; boostSoon(); }
new MutationObserver(() => { if (textK) boostSoon(); }).observe(document.getElementById('screens'), { childList: true, subtree: true });
// resize приходят пачками (анимация адресной строки, страница каталога вокруг iframe) — раскладка один раз, когда размер устоялся
let layoutTimer = 0;
const layoutSoon = () => { clearTimeout(layoutTimer); layoutTimer = setTimeout(() => layout(), 120); };
window.addEventListener('resize', layoutSoon);
// поворот телефона и адресная строка, которая прячется и появляется, не всегда дают resize вовремя
window.addEventListener('orientationchange', () => setTimeout(layout, 250));
if (window.visualViewport) window.visualViewport.addEventListener('resize', layoutSoon);
window.addEventListener('load', () => { layout(); setTimeout(layout, 300); });

// ---------- защита от жестов / меню ----------
document.addEventListener('contextmenu', e => e.preventDefault());
// CrazyGames сам просит повернуть телефон по ориентациям из анкеты и проверяет телефон в 800×450 — своя заглушка «поверните» там мешает
if (PLATFORM === 'crazygames') document.getElementById('rotate')?.remove();
document.addEventListener('selectstart', e => e.preventDefault());
document.addEventListener('dragstart', e => e.preventDefault());
document.addEventListener('gesturestart', e => e.preventDefault());
document.addEventListener('dblclick', e => e.preventDefault(), { passive: false });
// свайп глушится везде, кроме ползунков и прокручиваемых списков (Мастерская, карта уровней)
document.addEventListener('touchmove', e => { if (!(e.target.closest && e.target.closest('input[type=range], .panel.shop, .lmap, .fmap'))) e.preventDefault(); }, { passive: false });
document.addEventListener('wheel', e => { if (e.ctrlKey) e.preventDefault(); }, { passive: false });
document.addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && ['+', '-', '=', '0'].includes(e.key)) e.preventDefault(); });

// звук разрешён только после первого касания
let userActive = false;
document.addEventListener('pointerdown', () => {
  userActive = true;
  const first = !audio.ctx;
  audio.unlock();
  if (first) audio.playTheme(scene === 'game' || scene === 'win' ? levelIdx : 'menu');
}, true);
// iOS: после звонка или сворачивания звук «interrupted/suspended», а pointerdown жестом для WebKit не считается —
// оживляем на touchend/click (так советует CrazyGames)
const reviveAudio = () => { if (audio.ctx && audio.ctx.state !== 'running') audio.unlock(); };
document.addEventListener('touchend', reviveAudio, true);
document.addEventListener('click', reviveAudio, true);

// ---------- паузы: реклама, вкладка, платформа ----------
function pauseFor(reason) { pauseReasons.add(reason); audio.pause(); }
function resumeFor(reason) { pauseReasons.delete(reason); if (pauseReasons.size === 0) audio.resume(); }
sdk.onPause = pauseFor;
sdk.onResume = resumeFor;
sdk.onMute = on => audio.setMuted(on);   // звук выключила платформа — главнее настроек игры
document.addEventListener('visibilitychange', () => { if (document.hidden) pauseFor('hidden'); else resumeFor('hidden'); });
// потеря фокуса (клик вне игры на ПК) — звук тоже стоп, п. 1.3
window.addEventListener('blur', () => pauseFor('blur'));
window.addEventListener('focus', () => resumeFor('blur'));

function vibrate(ms) {
  if (!save.data.sound || !userActive) return;
  // без настоящего касания браузер пишет в консоль ошибку (видно проверяющим площадки); на ПК вибрации нет — не зовём
  if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return;
  if (window.matchMedia && !matchMedia('(pointer: coarse)').matches) return;
  try { navigator.vibrate && navigator.vibrate(ms); } catch (e) {}
}

function setCoins(delta = 0) {
  save.data.coins = Math.max(0, save.data.coins + delta);
  ui.setCoins(save.data.coins);
  if (save.data.coins >= 1000) award(['rich']);
}

// ---------- достижения ----------
// Новое — плашка сверху (по одной, если несколько сразу); silent — засчитать молча (старые сохранения при запуске)
const achQueue = [];
let achBusy = false;
function award(ids, silent = false) {
  let got = false;
  for (const id of ids) {
    if (save.data.ach[id]) continue;
    save.data.ach[id] = Date.now(); got = true;
    if (!silent) achQueue.push(id);
  }
  if (got) save.write();
  pumpAch();
}
function pumpAch() {
  if (achBusy || !achQueue.length) return;
  achBusy = true;
  const id = achQueue.shift();
  ui.achToast(ACH.find(a => a.id === id).icon, tl('achName', id));
  audio.coin();
  setTimeout(() => { achBusy = false; pumpAch(); }, 2800);
}

// Подсказка не должна закрывать винтики: на двери она ищет по высоте доски полосу без винтиков
// (открытые весят втрое больше накрытых), при равенстве — ближе к низу доски
ui.setTipPlacer((h) => {
  // обучение отбитию: подсказка узкой плашкой справа от головы — не на рогатке и не на полосе замаха
  // портрет: прямо над пальцем (BUGS #31 — слева у рогатки было далеко от руки); на ПК рука у джойстика — как было
  if (game && game.phase === 'boss' && [2, 4].includes(beltTut)) return joyCenter() ? { y: BY + SLING.y - 270, side: true, left: true }
    : { y: Math.max(BY + 40, BY + SLING.y + TUT_FAR.y - h - 60), side: true, left: BX + SLING.x + TUT_FAR.x < FW / 2 };
  if (game && game.phase === 'boss' && beltTut === 6) return { y: BY + 130, side: true };
  if (!game || game.phase !== 'board') return null;
  const ys = game.screws.filter(s => s.state === 'in').map(s => [BY + game.screwPos(s).y, game.blocker(s) ? 1 : 3]);
  let best = null, bc = Infinity;
  for (let top = BY + 8; top + h <= BY + 872; top += 8) {
    let c = 0;
    for (const [y, w] of ys) if (y > top - 36 && y < top + h + 36) c += w;
    c += (BY + 872 - h - top) / 2000;
    if (c < bc) { bc = c; best = top; }
  }
  return best;
});

// ---------- экраны ----------
const heroURLs = [];
function goMenu() {
  sdk.track('screen', { name: 'menu' });
  save.endSandbox(); rush = null; endlessOff();
  scene = 'menu'; game = null; userPaused = false;
  ui.markShopNew(newUps(save.data).length > 0);   // метка «Новое!» на кнопке Магазина в меню
  sdk.gameplayStop();
  hud.classList.add('hidden'); ui.hideTip();
  renderer.reset();
  renderer.setTheme(LEVELS[save.data.current].ch);
  const hch = LEVELS[save.data.current].ch;   // картинка главы в меню — один раз на главу (toDataURL при каждом возврате в меню — пролаг)
  ui.menuScreen(save.data, heroURLs[hch] || (heroURLs[hch] = portal(hch).toDataURL('image/jpeg', 0.8)));
  audio.playTheme('menu');
}
let flowList = null;   // [{n, ch}] дверей Потока для карты (#118) — endless.js грузится лениво
// пул Фриплея загрузился — плитки готовой карты (в том числе спрятанной под меню) дорисовываются на месте: цвет главы у обводки
function gotFlow(m) {
  if (flowList) return;
  flowList = m.ENDLESS.map(D => ({ n: D.n, ch: D.ch }));
  const gEl = document.querySelector('#levels .fgrid'); if (gEl) gEl.innerHTML = ui.flowGrid(save.data, flowList);
}
let levelsTok = 0;
async function goLevels() {
  const tok = ++levelsTok;
  if (scene === 'menu') { await ui.mapReady(save.data, flowList); if (tok !== levelsTok || scene !== 'menu') return; }   // из меню: карта — сразу целиком, когда готовы картинки
  sdk.track('screen', { name: 'map' });
  save.endSandbox(); endlessOff(); scene = 'levels'; ui.levelsScreen(save.data, flowList);
  // пул ещё не загружен: дорисовываем только плитки Фриплея, а не весь экран (перестройка экрана мигала)
  if (!flowList) import('./endless.js').then(gotFlow);
}

let chargeCarry = null;   // { idx: следующая дверь главы, c: заряд способностей с прошлой }
// аналитика: дверь/бой с режимом и номером (Фриплей — номер своей двери)
let boxTracked = false, firstTapTracked = false;
// воронка по руководству телеметрии Playgama: имена событий постоянные, уровень — в данных (level_id строкой, step_index числом)
const PROGRESSION = { door_start: 'progression_started', door_win: 'progression_completed', door_lose: 'progression_failed' };
function trackDoor(name, extra) {
  const free = endless && endless.list[save.data.endless.k];
  const level = free ? free.n : levelIdx + 1, mode = rush ? 'rush' : endless ? 'free' : 'story';
  // level_id — строкой: по строкам Playgama считает каждое значение, по числам только минимум/медиану/максимум
  sdk.track(PROGRESSION[name] || name, { mode, level_id: (mode === 'free' ? 'F' : 'L') + level, step_index: level,
    kind: LEVELS[levelIdx].boss && !free ? 'boss' : 'door', phase: game && game.phase === 'boss' ? 'fight' : 'board', ...extra });
}
// глава 1: четыре двери → Крыса → подарок. Цель и награда видны с первой секунды, чтобы хотелось дойти
function chapStrip(i) {
  // все главы: четыре двери → босс главы (11-17: в главах 2–5 был только номер уровня, а нужно «сколько до босса»)
  const ch = LEVELS[i].ch, el = document.getElementById('chapStrip'), on = !rush && !endless;
  el.classList.toggle('hidden', !on);
  if (!on) return;
  const j0 = LEVELS.findIndex(l => l.ch === ch), j = i - j0, bossCur = !!LEVELS[i].boss;
  const dots = [0, 1, 2, 3].map(d => `<i class="${d < j ? 'done' : d === j ? 'cur' : ''}"></i>`).join('');
  if (ch > 0) { el.innerHTML = dots + `<span class="bhead${bossCur ? ' cur' : ''}"><img src="img/rig/boss${ch}/head.webp" alt=""></span>`; return; }
  el.innerHTML = dots + `<span class="rat${bossCur ? ' cur' : ''}"><img src="img/rig/boss0/earL.webp" style="left:0;top:.5px;width:25px" alt=""><img src="img/rig/boss0/earR.webp" style="left:43px;top:0;width:25.2px" alt=""><img src="img/rig/boss0/head.webp" style="left:5.8px;top:8.4px;width:56px" alt=""></span>` + (save.data.seen.shopTut ? '' : `<b>+${SHOP_TUT_GIFT}</b>`);
}
function startLevel(i) {
  levelIdx = i;
  const cfg = LEVELS[i];
  chapStrip(i);
  if (!levelCache[i]) levelCache[i] = generateLevel(i);
  renderer.reset();
  renderer.setTheme(cfg.ch);
  renderer.comboFmt = t('combo');
  renderer.setPicture(cfg.boss ? (cageCache[cfg.ch] ||= makeCage(cfg.ch)) : (doorCache[cfg.ch] ||= makeDoor(cfg.ch)));   // кэш: рисовались кодом заново на каждой двери — пауза при переходе (пользователь 11-17)
  if (cfg.boss) lateLoad().then(() => renderer.warmBoss(cfg.ch));   // части и эффекты босса — на видеокарту ещё на двери, а не в появлении/смерти
  renderer.handle = !cfg.boss && HANDLE_CH[cfg.ch] ? cfg.ch : -1;
  renderer.winPicture = cfg.boss ? null : portal(cfg.ch, false, true);   // за дверью — герой в портале
  renderer.ammoPos = (c) => { const p = ammoScreenPos(c); return p && { x: p.x, y: p.y + 34 }; };
  renderer.labels = { trayFull: t('trayFull'), trayLast: t('trayLast'), stuck: t('stuckLabel'), iceBreak: t('iceBreak'), wallBreak: t('wallBreak'), emergency: t('emergency'), roar: tl('roars', cfg.ch), latch: t('latch'), held: t('held'), freed: t('freed'), interrupt: t('interrupt'), gearHit: t('gearHit'), clockCrack: t('clockCrack'), shield: t('shield'), freeze: t('freeze'), recolor: t('recolor'), cast_strike: t('cast_strike'), cast_strike2: t('cast_strike2'), cast_shield: t('cast_shield'), cast_freeze: t('cast_freeze'), cast_recolor: t('cast_recolor'), ...Object.fromEntries(['volley', 'clock', 'oil', 'blizzard', 'avalanche', 'frost', 'chain', 'blink', 'rewind', 'timestop', 'web', 'drones'].flatMap(k => [[k, t(k)], ['cast_' + k, t('cast_' + k)]])), deflect: t('deflect'), shieldBlock: t('shieldBlock'), superOn: t('superOn'), webStuck: t('webStuck'), droneSteal: t('droneSteal'), droneHit: t('droneHit'), rage: t('rage'), bossName: tl('bosses', cfg.ch) };
  ammoEl.classList.add('hidden'); ammoEl.innerHTML = '';
  tipsShown = new Set(); heartTips = 0; typeTut = -1; bossTut = 0; tutHits = 0; fightLoreShown = false; fightTutPending = false; fabTut = null; fabWait = false; fabCache = ''; ratFirstHit = false; contUsed = false; beltTut = 0; beltTutPending = false; gearFrozen = false;
  game = new Game(levelCache[i], gameOpts(save.data));
  renderer.warmPlates(game);   // картинки всех деталей — сразу, на смене экрана: по частям в первых кадрах дверь заметно дёргалась (11-22)
  // #92: неистраченный заряд прошлой двери главы переходит на следующую (и на её перезапуск)
  if (chargeCarry && chargeCarry.idx === i) for (const ab in chargeCarry.c) game.charge[ab] = Math.max(game.charge[ab], chargeCarry.c[ab]);
  else chargeCarry = null;
  for (const ab in ABIL_AT) if (ABIL_AT[ab] === i && !save.data.seen['try_' + ab]) game.charge[ab] = 1;   // новая способность — сразу заряжена (пользователь 11-03)
  game.canRescue = () => true;   // тупик ждёт игрока, а не снимает ❤ сам (пользователь): Перемотка или тап по винтику — ячейка за ❤
  setTrayRoom(!!endless || storyAt() >= ABIL_AT.undo);
  document.getElementById('devKill').classList.toggle('hidden', !(DEV && cfg.boss));   // ?dev=1: босс с одного выстрела
  game.devOneShot = devOneShot;
  document.getElementById('devNext').classList.toggle('hidden', !(DEV && endless));   // есть способности — лоток между Перемоткой и Магнитом
  heldTip = false;
  renderer.aimLong = upLevel(save.data, 'aim') > 0;
  dangerOn = false; dangerTipped = false; stuckTipped = false; lossStreak = 0; typeTutX = -1; ghostPick = false; abilTut = null; handMoves = 0;
  game.events.length = 0;
  shownReveal = 0; userPaused = false; x2Used = false;
  boxTracked = firstTapTracked = false; trackDoor('door_start', { first: !save.data.completed[i] });
  scene = 'game'; viewSnap = true; quipHalf = false; quipNext = 0; renderer.quip = null;
  ui.clearScreens(); ui.hideTip();
  hud.classList.remove('hidden');
  heartsCache = '';
  setCoins(0);
  tutorial = (i === 0 && !save.data.tutorial && !params.has('notips')) ? 1 : 0;
  audio.playTheme(i);
  // очередь сюжета и обучения перед стартом
  const S = save.data.seen;
  introQueue = [];
  if (i === 0 && !S.intro0) introQueue.push({ key: 'intro0', kind: 'comic', k: 0 });
  // начало главы 2–5: карточка главы сразу с боссом в клетке — игрок знает, ради кого проходит главу (пользователь 11-17);
  // отдельная карточка босса перед боем тогда не нужна (seen boss — в nextIntro)
  else if (i > 0 && LEVELS.findIndex(L => L.ch === cfg.ch) === i && !S['ch' + cfg.ch]) introQueue.push({ key: 'ch' + cfg.ch, kind: 'story' });
  // глава 1: Крыс — после первой двери, а не перед ней (перед первой дверью лишнее окно)
  else if (i === 1 && !rush && !endless && !S.boss0) introQueue.push({ key: 'boss0', kind: 'boss', ch: 0 });
  if (cfg.boss && !rush && !S['boss' + cfg.ch]) introQueue.push({ key: 'boss' + cfg.ch, kind: 'boss' });
  for (const ab in ABIL_AT) if (ABIL_AT[ab] === i && !S['ab_' + ab] && i > 0) introQueue.push({ key: 'ab_' + ab, kind: 'abil', ab });
  updateAbilities();
  if (introQueue.length) { userPaused = true; nextIntro(); }
  else { sdk.gameplayStart(); onLevelReady(); }
}

// после всех карточек: стартовая подсказка и рука на новом типе винтика
// Обучение способности на двери, где она открылась: после пары ходов, когда она реально пригодится,
// Искра предлагает попробовать, мана доливается (первая — бесплатно), кнопка мигает, рука показывает на неё.
// В бою со стражем — подсказка про Магнит-самонаводку.
let abilTut = null, handMoves = 0;
// Боевые способности героя (щит — с главы 2, супер-снаряды — с главы 3). Обучение при первой встрече:
// карточка «Новая способность», потом рука на кнопке; щит учим на первой летящей шестерне (она замедляется до нажатия)
let fabTut = null, fabWait = false, fabCache = '';
const FA_KEY = { shield: 'shield', super: 'sup' };
function fabBtn(fa) { return document.querySelector('.fab[data-fa="' + fa + '"]'); }
function fabBtnPos(fa) {
  if (!fabBtn(fa).offsetWidth) { posCache.delete('fab:' + fa); return null; }   // кнопка ещё скрыта: offsetLeft = 0 — рука прыгала влево и висела там 0,4 с кэша (11-27)
  return cachedPos('fab:' + fa, () => {
    const bar = document.getElementById('fightAbil'), b = fabBtn(fa);
    return { x: bar.offsetLeft + b.offsetLeft + b.offsetWidth / 2, y: bar.offsetTop + b.offsetTop + b.offsetHeight / 2 };
  });
}
function updateFightAbil() {
  const F = game && game.phase === 'boss' ? game.fight : null;
  let st = '';
  for (const fa in FA_KEY) {
    const X = F && F[FA_KEY[fa]], show = !!X && F.introT <= 0 && (fabTut === fa ? !fabWait : save.data.seen['fab_' + fa]) && game.state === 'play';
    const on = show && (fa === 'shield' ? X.on > 0 : X.left > 0), cd = show && !on && X.cd > 0;
    const p = !show ? 1 : on ? 1 : cd ? 1 - X.cd / (fa === 'shield' ? game.shieldCd : game.superCd) : 1;
    const em = !show ? '' : on ? (fa === 'shield' ? '🛡×' + X.on : '×' + X.left) : cd ? Math.ceil(X.cd) + '' : '';
    st += [show, on, cd, Math.round(p * 50), em, fabTut === fa && !fabWait].join() + ';';
  }
  if (st === fabCache) return;
  fabCache = st;
  for (const fa in FA_KEY) {
    const b = fabBtn(fa), X = F && F[FA_KEY[fa]], show = !!X && F.introT <= 0 && (fabTut === fa ? !fabWait : save.data.seen['fab_' + fa]) && game.state === 'play';
    b.classList.toggle('hidden', !show);
    if (!show) continue;
    const on = fa === 'shield' ? X.on > 0 : X.left > 0, cd = !on && X.cd > 0;
    b.style.setProperty('--p', on || !cd ? 1 : 1 - X.cd / (fa === 'shield' ? game.shieldCd : game.superCd));
    b.classList.toggle('on', on); b.classList.toggle('cd', cd); b.classList.toggle('ready', !on && !cd);
    b.classList.toggle('pulse', fabTut === fa && !fabWait);
    b.querySelector('em').textContent = on ? (fa === 'shield' ? '×' + X.on : '×' + X.left) : cd ? Math.ceil(X.cd) + '' : '';
  }
}
function useFightAbil(fa) {
  if (!game || game.phase !== 'boss' || userPaused || scene !== 'game') return;
  const ok = fa === 'shield' ? game.useShield() : game.useSuper();
  if (!ok) { audio.click(); return; }
  audio.magic(); vibrate(25);
  if (fabTut === fa) {
    const F = game.fight;
    if (fa === 'shield') F.shield.on = Math.max(F.shield.on, F.gears.length + F.volleyLeft);   // обучение: залп целиком в щит, без потери сердца
    fabTut = null; F.gearTime = 1; F.hold = false;
    ui.say(t(fa === 'shield' ? 'fabDone_shield' : 'fabDone_super'), 3500);
    if (fa === 'shield' && F.ch === 1) {   // страж: после учебной атаки сразу клякса, за ней сразу обычная атака (пользователь 11-07)
      const oil = () => {
        if (!game || !game.fight || game.state !== 'play') return;
        const G = game.fight;
        if (G.gears.length || G.cast) { setTimeout(oil, 400); return; }
        G.cast = 'oil'; G.atkT = G.warnMax; G.chain = 1; game.emit('cast', { kind: 'oil' });
      };
      setTimeout(oil, 1200);
    }
  }
  updateFightAbil();
}
for (const b of document.querySelectorAll('.fab')) {
  b.querySelector('b').innerHTML = ui.FA_ICON[b.dataset.fa];
  b.addEventListener('pointerdown', e => e.stopPropagation());
  b.addEventListener('click', () => useFightAbil(b.dataset.fa));
}
// первая встреча со способностью: карточка, затем рука (щит — когда полетит шестерня)
function watchFabTut() {
  const F = game.fight;
  if (rush || !F || F.introT > 0 || renderer.bossBanner > 0 || game.state !== 'play' || bossTut || beltTut || beltTutPending) return;   // после плашки с именем босса
  if (!fabTut) {
    const fa = Object.keys(FA_KEY).find(fa => F[FA_KEY[fa]] && !save.data.seen['fab_' + fa]);
    if (!fa) return;
    fabTut = fa; fabWait = fa === 'shield'; fightLoreShown = true;
    save.data.seen['fab_' + fa] = true; save.write();
    pauseFor('fab');
    ui.introModal(`${t('newAbil')} ${t('fabName')[fa]}`, t('fabDesc')[fa], ui.FA_ICON[fa], 'fabGot');
    return;
  }
  if (pauseReasons.has('fab')) return;
  // шестерня вылетела — стоп-кадр: она и босс замирают, поле темнеет, светится только кнопка щита
  if (fabTut === 'shield' && fabWait && F.gears.some(g => !g.demo)) { fabWait = false; ui.say(t('fabTry_shield'), 60000); }
  if (fabTut === 'shield' && !fabWait) { F.gearTime = 0; F.hold = true; }
  if (fabTut === 'shield' && !fabWait && !F.gears.length) { fabTut = null; F.gearTime = 1; F.hold = false; }
}
// рука сверху; у кнопки в левой половине — тянется справа (пользователь: слева палец уходит за край)
// offsetLeft/offsetWidth каждый кадр заставляли браузер пересчитывать раскладку страницы (палец над «Отменой» висит долго) —
// положения кнопок берём из кеша, обновляем раз в 0,4 с
const posCache = new Map();
function cachedPos(key, read) {
  const now = performance.now(), c = posCache.get(key);
  if (c && now - c.t < 400) return c.v;
  const v = read(); posCache.set(key, { t: now, v }); return v;
}
const handAbove = (p) => ({ ...p, top: true, flip: p.x < cachedPos('frameW', () => document.getElementById('frame').offsetWidth) / 2 });
function abilBtnPos(ab) {
  return cachedPos('ab:' + ab, () => {
    const bar = document.getElementById('abilities'), b = bar.querySelector('[data-ab="' + ab + '"]');
    return { x: bar.offsetLeft + b.offsetLeft + b.offsetWidth / 2, y: bar.offsetTop + b.offsetTop + b.offsetHeight / 2 };
  });
}
function teach(ab, key) {
  abilTut = ab; game.charge[ab] = 1; abilCache = '';
  if (ab === 'magnet') save.data.seen.manaTip = true;   // вторая надпись «Магнит заряжен» не нужна
  ui.say(t(key), 6000);
}
function watchAbilTut() {
  if (!game || game.state !== 'play' || ui.hasModal() || userPaused) return;
  const S = save.data.seen;
  if (!abilTut && game.phase === 'board' && (handMoves >= 3 || ABIL_AT.magnet === levelIdx)) {   // «Магнит» — палец сразу со старта двери, а не после взрыва (пользователь 11-11)
    const ab = Object.keys(ABIL_AT).find(a => a !== 'undo' && ABIL_AT[a] === levelIdx && !S['try_' + a]);   // Перемотка открыта сразу, без представления (пользователь 11-09)
    const useful = ab === 'undo' ? game.canUndo()
      : ab === 'magnet' ? handMoves < 3 || game.boxes.some(b => b && game.screws.filter(s => s.color === b.color && game.isFree(s)).length >= 2)
        : ab === 'xray' ? game.screws.some(s => s.state === 'in' && game.blocker(s))
          : ab === 'slow' ? game.screws.some(s => s.state === 'in' && s.type === 'spark') : false;
    if (ab && useful) teach(ab, 'try_' + ab);
  }
  if (!abilTut && game.phase === 'boss' && !game.fight.belt && !S.bossMagnetTip && levelIdx >= ABIL_AT.magnet && game.fight.introT === 0 && game.fight.swayT > 7 && bossTut === 0) {
    S.bossMagnetTip = true; save.write(); teach('magnet', 'tipBossMagnet');
  }
}

// Лоток почти полон, а подходящих винтиков нет — мигают Перемотка и Рентген, Искра подсказывает (раз за дверь).
// Мана впервые накопилась на Магнит — Искра напоминает о способностях.
let ghostPick = false;   // «Призрак»: способность нажата, ждём тап по детали
let dangerOn = false, dangerTipped = false, stuckTipped = false, lossStreak = 0;   // lossStreak — сердца, потерянные подряд (без винтика в капсулу между ними)
function watchDanger() {
  if (!game || game.state !== 'play') return;
  let d = false;
  if (game.phase === 'board') {
    const used = game.tray.filter(x => x !== null).length;
    d = used >= game.traySlots - 1 && !game.accessible().some(s => game.findBoxFor(s.color) >= 0);
  }
  if (d !== dangerOn) { dangerOn = d; abilCache = ''; }
  if (game.stuckWait && !stuckTipped) { stuckTipped = true; ui.say(t(undoHelps() ? 'tipStuckWait' : 'tipStuckTap'), 5000); }
  if (d && !dangerTipped && lossStreak >= 2) { dangerTipped = true; ui.say(t(abilityState('undo') !== 'locked' ? 'tipDanger' : 'tipDangerNoAbil'), 4500); }
  if (!save.data.seen.manaTip && storyAt() >= ABIL_AT.magnet && game.phase === 'board' && game.charge.magnet >= 1) {
    save.data.seen.manaTip = true; save.write(); ui.say(t('tipManaFull'), 4500);
  }
}

function endFightTut(key) {
  bossTut = 0; ui.say(t(key), 3500);
  save.data.seen.bossTut = true; save.write();
  if (game && game.fight) { game.fight.hold = false; game.fight.atkT = game.fight.period; }
}

// ---------- обучение боя с лентой ----------
// ---------- характер босса: реплики и смех (пока только Крыс, глава 1; пользователь 11-17 — «туша для битья») ----------
let quipNext = 0, quipHalf = false;
function bossQuip(key, laugh = false, force = false) {
  const F = game && game.fight;
  if (!F || F.ch !== 0 || rush || beltTut || beltTutPending || F.introT > 0 || game.state !== 'play') return;
  const now = performance.now();
  if (!force && now < quipNext) return;
  quipNext = now + 3500;   // не болтает без умолку
  const L = t(key), s = Array.isArray(L) ? L[Math.floor(Math.random() * L.length)] : L;
  renderer.quip = { text: s, t: 0 };
  if (laugh) F.laugh = true;
}
function bossQuipShot(e) {
  const F = game && game.fight;
  if (!F || F.ch !== 0) return;
  if (!e.hit) { if (Math.random() < 0.6) bossQuip('quipMiss', true); return; }
  if (e.a === BOSS_HEAD[F.ch]) bossQuip('quipHead');
}
function beltStep(n, key, ms = 4500) { beltTut = n; beltTutT = 0; ui.say(t(key), ms); sdk.track('fight_tut', { step: 's' + n }); }
// голова загорается цветом снаряда в рогатке — показать удар ×2
function paintHead() {
  const F = game && game.fight;
  if (!F || game.sel < 0) return;
  const h = BOSS_HEAD[F.ch];
  // точка того же цвета «переезжает» на голову — чтобы не путать, куда бить
  let i = F.points.findIndex(p => p.a !== h && p.color === game.sel);
  if (i < 0 && F.points.length >= F.nPoints) i = F.points.findIndex(p => p.a !== h);
  if (i >= 0 && !F.points.some(p => p.a === h)) F.points.splice(i, 1);
  game.placePoint(h, game.sel);
}
// шаг «по голове ×2»: горит только голова, цветом снаряда в рогатке (пользователь 11-04) — лента вся этого цвета (beltTint)
function headOnly() {
  const F = game && game.fight;
  if (!F) return;
  const prev = F.points[0] ? F.points[0].color : game.sel;   // у головы — другой цвет, чем у зоны тела
  const alt = [...new Set([...(F.belt || []), 0, 1, 2, 3, 4])].find(c => c !== prev && game.avail(c) > 0);
  F.nPoints = 1; F.points = []; game.placePoint(BOSS_HEAD[F.ch], alt ?? (game.sel >= 0 ? game.sel : 0));
}
function beltShot(e) {
  // промах: снова «стреляй» (лента и так цвета зон); второй снаряд в полёте шаг не откатывает дважды
  if (!e.hit) { if (beltTut === 3 || beltTut === 5) { beltTut--; ui.say(t('tipBeltWrong'), 3000); } return; }
  // первое попадание по единственной зоне — показываем вторую, голову ×2
  if (beltTut <= 3) { beltStep(4, 'tipBelt3', 6000); headOnly(); return; }
  // попал (в голову или нет — не застреваем: при minHp = 1 застревание выглядело как неуязвимость) — показательная атака.
  // Замах не сорвать (noInterrupt), но щита нет: урон по крысу идёт как обычно
  // на первой атаке уязвимых мест нет — только шестерня; вернутся после обучения защите
  beltStep(6, e.step ? 'tipBelt4c' : e.dmg > 1 ? 'tipBelt4' : 'tipBelt4b', 5000); game.fight.noInterrupt = true; game.fight.nPoints = 0; game.fight.points = [];
  // замах — в обычном времени: игрок видит, как враг готовит атаку; замедление будет на подлёте шестерни
  setTimeout(() => { if (game && game.fight && game.state === 'play' && beltTut === 6) game.forceCast('strike', 1, 1 / 0.56); }, 350);   // замах короче: 30% (10-27) и ещё 20% (11-09), пользователь
}
// оттяжка, которой снаряд собьёт замершую шестерню (не длиннее предела рогатки)
function targetPull(target) {
  let m = null, best = Infinity;
  for (let T = 0.3; T <= 1; T += 0.02) {
    const c = game.aimPull(target.x, target.y, T), L = Math.hypot(c.px, c.py);
    if (L <= PULL_MAX * 0.95) return c;
    if (L < best) { best = L; m = c; }
  }
  return m;
}
// шестерню сбили — обучение кончилось, дальше бой без подсказок
function gearDown() {
  const F = game.fight;
  F.gearTime = 1; F.noInterrupt = false; F.nPoints = 2; game.fixPoints();
  endBeltTut('tipBelt5');
}
// следующий шаг обучения боя без действия игрока (тап по подсказке): шаги-действия засчитываются как выполненные
function nextBeltStep() {
  const F = game.fight;
  if (beltTut === 2 || beltTut === 3) { beltStep(4, 'tipBelt3', 6000); headOnly(); }   // как будто попал в зону
  else if (beltTut === 4 || beltTut === 5) beltShot({ hit: true, dmg: 1, step: true });   // как будто попал — показательная атака
  else if (beltTut === 6) { F.gears = []; F.cast = null; F.warn = 0; F.slowmo = 1; F.noDamage = false; gearFrozen = false; F.gearTime = 1; F.noInterrupt = false; F.nPoints = 2; game.fixPoints(); endBeltTut('tipBelt7'); }   // защита
  else if (beltTut === 7) endBeltTut(null);
}
// пропуск обучения боя (зажатый палец): сразу обычный бой (2 горящие части, без стоп-кадра и подсказок)
function skipBeltTut() {
  const F = game && game.fight;
  if (!F || (!beltTut && !beltTutPending)) return;
  beltTutPending = false; gearFrozen = false;
  F.gearTime = 1; F.noInterrupt = false; F.nPoints = 2; game.fixPoints();
  endBeltTut(null); ui.hideTip();
}
// тап по экрану убирает плашку подсказки, сам тап работает как обычно (зажатие для пропуска убрано по просьбе пользователя)
window.addEventListener('pointerdown', (e) => { if (scene === 'game' && e.target.id !== 'tip' && ![2, 4].includes(beltTut) && !gearFrozen) ui.hideTip(); }, true);
// пропустить подсказку: тап по плашке — только этот шаг обучения боя (дальше следующий), зажатый палец — всё обучение;
// на двери — плашку и руку
function skipHint(all = false) {
  if (!game || scene !== 'game') return;
  audio.click();
  if (game.fight && (beltTut || beltTutPending)) {
    if (sling) { sling = null; renderer.aim = null; renderer.touch = null; joyKnob(); document.body.classList.remove('aiming'); }   // это был не выстрел
    if (all) skipBeltTut(); else nextBeltStep();
  }
  else { ui.hideTip(); typeTut = -1; if (tutorial === 1) tutorial = 2; }
}
document.getElementById('tip').addEventListener('pointerdown', (e) => { e.stopPropagation(); skipHint(); });
// Кнопка «?» (глава 1): обучение этого экрана заново — если игрок случайно пропустил подсказку
function replayTutorial() {
  if (!game || scene !== 'game' || game.state !== 'play') return;
  audio.click();
  const F = game.fight;
  if (F && F.belt) {   // бой: обучение с первого шага, текущая атака отменяется
    if (F.introT > 0) return;
    beltTut = 0; beltTutPending = true; gearFrozen = false;
    F.hold = true; F.cast = null; F.warn = 0; F.slowmo = 1; F.noDamage = false; F.gears = []; F.gearTime = 1; F.noInterrupt = false;
    return;
  }
  if (game.phase !== 'board') return;
  tipsShown = new Set(); missTipShown = false; heldTip = false;
  tutorial = 1;   // рука на следующем полезном винтике
  if (game.hold) ui.say(t(levelIdx === 0 ? 'tipHold0' : 'tipHold1'), 6000);
  else levelTip('start');
}
document.getElementById('btnHelp').addEventListener('click', replayTutorial);
let ratFirstHit = false;
function endBeltTut(key = 'tipBelt7') {
  sdk.track('fight_tut', { step: 'done' });
  beltTut = 0; gearFrozen = false; fightLoreShown = true; if (key) ui.say(t(key), 3500);
  if (game && game.fight && game.fight.ch === 0 && !rush) ratFirstHit = true;   // первое самостоятельное попадание — крыс сразу отвечает атакой
  save.data.seen.beltTut = true; save.write();
  if (game && game.fight) { game.fight.hold = false; game.fight.minHp = 0; game.fight.noInterrupt = false; game.fight.atkT = game.fight.period; game.fight.gearTime = 1; }   // gearTime: шестерню пропустили на замедлении — дальше обычная скорость
}
function beltTutTick(dt) {
  const F = game.fight;
  if (beltTutPending && F && F.introT === 0) {
    beltTutPending = false; F.minHp = 1;   // пока учимся, крыс не падает
    // сначала одна уязвимая зона (не голова) цвета снаряда в рогатке
    const h = BOSS_HEAD[F.ch], pt = F.points.find(p => p.a !== h) || F.points[0];
    // одна зона за раз (пользователь 11-07): винтики ленты подстраиваются под её цвет (beltTint), у головы — под другой
    // первая зона — на животе и синяя (пользователь 11-10): жёлтая сливалась с золотым пунктиром прицела, а с кулака/хвоста её не замечали
    F.nPoints = 1; F.points = []; const a0 = F.ch === 0 ? BOSS_TORSO[0][0] : pt.a === h ? (h + 1) % 2 : pt.a;
    game.placePoint(a0, F.ch === 0 ? 1 : game.sel); game.beltTint([F.points[0].color]);
    beltStep(2, joyCenter() ? 'tipBelt2pc' : 'tipBelt2', 7000);   // сразу стрелять: четыре вводные подсказки подряд давали ~24 с без действий до первого выстрела
  }
  if (!beltTut || !F) return;
  beltTutT += dt;
  if (beltTut >= 2 && beltTut <= 5 && F.points.length) game.beltTint(F.points.map(p => p.color));   // любой снаряд ленты — цвета горящей зоны
  // по порядку: здоровье крыса → наши сердца → уязвимая зона → лента → выстрел → голова ×2 → атака и защита
  if (beltTut === 7 && beltTutT > 4) endBeltTut();
  // рука: вдоль ленты к рогатке → «потяни вниз» → на голову → на шестерню → на сердца
  const now = performance.now();
  if (beltTut === 2 || beltTut === 4) {
    renderer.blinkPoint = true;
    if (!sling && F.points[0]) showTutorialPull(targetPull(game.pointPos(F.points[0])), now);
    if (!document.getElementById('tip').classList.contains('show')) ui.say(t(beltTut === 2 ? (joyCenter() ? 'tipBelt2pc' : 'tipBelt2') : 'tipBelt3'), 600000);
  } else if (beltTut === 6 && F.gears[0]) {
    // шестерня летит на нас: на подлёте время плавно замирает (фон темнеет, шестерня подсвечена), враг ждёт.
    // Стоп-кадр держится, пока игрок её не собьёт, — промахи не страшны. Рука показывает оттяжку, пунктир — куда полетит снаряд.
    // (11-17: пробовали замедление вместо стоп-кадра — пользователю «ломано выглядит», вернули)
    const gr = F.gears[0];
    if (!gearFrozen) F.gearTime = 1.2;   // до стоп-кадра шестерня летит быстрее: подлёт казался слишком долгим (пользователь 11-09)
    if (!gearFrozen && gr.vy > 0 && gr.y > 300) {
      gearFrozen = true;
      F.hold = true;
      ui.say(t('tipBeltFreeze'), 600000, true);
    }
    if (gearFrozen) F.gearTime = Math.max(0, F.gearTime - dt * 3);
    if (F.gearTime === 0) {
      if (!document.getElementById('tip').classList.contains('show')) ui.say(t('tipBeltFreeze'), 600000, true);
      if (!sling) showTutorialPull(targetPull(gr), now);
    }
  }
}

function onLevelReady() {
  if (levelIdx === 0 && !rush && !endless) trackDoor('door_ready');
  levelTip('start');
  // глава 1: засов держит створки — Искра объясняет на калитке и напоминает на первой настоящей двери
  if (game && game.plates.some(p => p.clampBy)) {
    if (levelIdx === 0 && !save.data.seen.hold0) { save.data.seen.hold0 = true; save.write(); ui.say(t('tipHold0'), 7000); }
    if (levelIdx === 0) tutorial = 1;   // первая дверь: рука показывает, какой винтик откручивать
    if (levelIdx === 1 && !game.screws.some(x => x.type === 'bomb') && !save.data.seen.hold1) { save.data.seen.hold1 = true; save.write(); setTimeout(() => ui.say(t('tipHold1'), 5000), 4500); }
  }
  const ty = params.has('notips') ? null : Object.keys(INTRO).find(k => INTRO[k] === levelIdx);
  // новый винтик: затемнение, подсветка и рука на нём, подсказка висит, пока игрок не сделает, что сказано
  // взрывчатый спрятан глубже: подсказка и рука — когда до него добрались (bombWait)
  bombWait = ty === 'bomb' && !!game;
  if (ty && game && ty !== 'bomb') setTimeout(() => { if (game && game.state === 'play') teachType(ty, 'start', ty === 'blank' ? 5000 : 40000); }, 600);
  if (ty && game && ty !== 'bomb') {   // бесцветный — рука на одном, без затемнения (пользователь 11-11)
    const open = x => x.state === 'in' && !game.blocker(x);
    let s = null, x2 = null;
    // уровень-знакомство: если все винтики нового типа на детали под засовом (их не снять — ур.16, пользователь),
    // тип переносится на свободный обычный винтик сверху, чтобы обучение было на активном
    if ((ty === 'spark' || ty === 'rust') && !game.screws.some(x => x.type === ty && game.isFree(x))) {
      const n = game.screws.find(x => x.state === 'in' && x.type === 'normal' && game.isFree(x));
      const o = game.screws.find(x => x.type === ty);
      if (n && o) { Object.assign(n, { type: ty, phase: o.phase, hp: o.hp }); Object.assign(o, { type: 'normal', hp: 1 }); }
    }
    s = game.screws.find(x => x.type === ty && game.isFree(x)) || game.screws.find(x => x.type === ty && open(x));
    if (s && ty === 'chain') x2 = game.screws.find(k => k.chainPrev === s.id);
    if (s && ty === 'pair') x2 = game.screws[s.mate];
    if (s) { typeTut = s.id; typeTutX = x2 ? x2.id : -1; typeTutT = 40; }
  }
}
function levelTip(ev) {
  const key = (LEVEL_TIPS[levelIdx] || {})[ev];
  if (!key || tipsShown.has(key)) return;
  tipsShown.add(key); ui.tip(t(key), 4200);
}

const COMIC_MS = 3000;
let comicT = 0;
function nextIntro() {
  clearTimeout(comicT);
  const it = introQueue.shift();
  if (!it) { ui.closeModal(); userPaused = false; sdk.gameplayStart(); onLevelReady(); return; }
  const ch = LEVELS[levelIdx].ch;
  sdk.track('intro_step', { kind: it.kind, key: it.key, step: it.k | 0 });
  if (it.kind === 'comic') {
    ui.comicModal('img/comic/intro2.jpg', tl('comic', 0)[1], 0, 1, 'closeStory', COMIC_MS);
    comicT = setTimeout(nextIntro, COMIC_MS);
  } else if (it.kind === 'story') {
    // глава + её босс в клетке: картинка босса вместо портала, под текстом главы — кто ждёт в конце
    ui.storyModal(`${t('chapter', { n: ch + 1 })}: ${tl('chapters', ch)}`, `${tl('story', ch)}<br><b class="boss-ahead">${t('bossAhead', { name: tl('bosses', ch) })}</b>`, `img/cage_art${ch}.webp`);
    save.data.seen['boss' + ch] = true;
  }
  else if (it.kind === 'boss') { const bc = it.ch ?? ch; ui.storyModal(tl('bosses', bc), tl('bossLines', bc), `img/cage_art${bc}.webp`); }   // босс за решёткой крупным планом (арт Codex, 11-04)
  else ui.introModal(`${t('newAbil')} ${t('abil')[it.ab]}`, t('abilDesc')[it.ab], ui.ICON[it.ab]);
  save.data.seen[it.key] = true; save.write();
}

// Финал после Часовщика: три рисованных кадра (img/comic/outro1–3: повержен, уходит в портал-часы, герой уходит домой),
// затем окно «Поздравляем! Ты выбрался!»
let outroK = -1;
function outroNext() {
  const txt = tl('outro', 0);
  if (++outroK >= txt.length) { outroK = -1; ui.finalModal(); return; }
  ui.comicModal(`img/comic/outro${outroK + 1}.jpg`, txt[outroK], outroK, txt.length, 'outroNext');
}
// рисованные кадры комикса (промты — docs/comic-prompts.md) — заранее в кэш после загрузки (boot), чтобы окно не открывалось пустым


// картинка винтика для карточки обучения
function typeIcon(type) {
  const cv = document.createElement('canvas'); cv.width = cv.height = 140;
  const c = cv.getContext('2d');
  const k = renderer.k; renderer.k = 1;
  c.scale(2, 2);
  const s = { id: 1, type, hp: 3, lock: 0, tag: 0, phase: 0, color: 1 };
  const fake = { charged: () => true, screws: [{ state: 'in' }] };
  renderer.drawScrew(c, 1, 35, 37, 0.3, 1.2);
  renderer.drawScrewFx(c, s, 35, 37, fake);
  renderer.k = k;
  return cv.toDataURL();
}

// ---------- пул снарядов (бой) ----------
function buildAmmo() {
  ammoEl.innerHTML = '';
  for (let c = 0; c < game.colors; c++) {
    const b = document.createElement('button');
    b.className = 'am'; b.dataset.c = c; b.style.background = SCREW_COLORS[c];
    b.innerHTML = '<span></span>';
    b.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      if (!game || userPaused || pauseReasons.size) return;
      // зажал винтик — он прилипает к пальцу; донёс до рогатки — защёлкнулся, тянешь вниз и отпускаешь
      if (game.phase === 'boss' && game.canFire() && game.selectAmmo(c)) {
        audio.click();
        const [fx, fy] = toFrame(e);
        sling = { id: e.pointerId, mode: 'carry', color: c };
        renderer.carry = { x: fx, y: fy, color: c };
        document.body.classList.add('aiming');
      }
    });
    ammoEl.appendChild(b);
  }
  ammoEl.classList.remove('hidden');
}
function updateAmmo() {
  if (!game || game.phase !== 'boss') return;
  const F = game.fight;
  for (const b of ammoEl.children) {
    const c = +b.dataset.c, n = game.ammo[c];
    b.querySelector('span').textContent = n;
    b.classList.toggle('sel', game.sel === c);
    b.classList.toggle('empty', n <= 0);
    b.classList.toggle('frozen', F.freeze.t > 0 && F.freeze.c === c);
  }
}
function ammoScreenPos(c) {
  return cachedPos('ammo:' + c, () => {
    const b = ammoEl.querySelector(`[data-c="${c}"]`);
    return b ? { x: ammoEl.offsetLeft + b.offsetLeft + b.offsetWidth / 2, y: ammoEl.offsetTop + b.offsetTop - 34 } : null;
  });
}

// ---------- способности ----------
// улучшения боевых способностей видны в Магазине, только когда способность уже найдена
// боевые способности до находки — под замком (?dev=1 — всё открыто); открытый Магазин гасит метки «Новое!»
const shopUps = () => {
  // #97: «Длинный прицел» появляется в Магазине с обучением после крыса
  const ups = UPGRADES.map(u => ({ ...u, locked: !!u.need && !save.data.seen[u.need], fresh: !!u.need && save.data.seen[u.need] && !save.data.seen['shop_' + u.id] }));
  for (const u of ups) if (u.fresh) save.data.seen['shop_' + u.id] = true;
  save.write(); ui.markShopNew(false);
  return ups;
};
const undoHelps = () => abilityState('undo') !== 'locked' && game.canUndo();   // в тупике Перемотка выручит
function abilityState(ab) {
  if (storyAt() < ABIL_AT[ab]) return 'locked';
  if (ab === 'undo') return 'ready';   // Перемотка без заряда и без рекламы, сколько угодно (пользователь 11-09)
  if (game && game.charge[ab] >= 1) return 'ready';
  return 'ad';   // способности только за заряд или рекламу (пользователь: монеты — на Мастерскую)
}
let abilCache = '';
function updateAbilities() {
  if (!game) return;
  const st = Object.keys(ABIL_AT).map(ab => abilityState(ab)).join() + '|' + Object.keys(ABIL_AT).map(ab => Math.floor(game.charge[ab] * 40)).join() + '|' + dangerOn + game.phase + abilTut;
  if (st === abilCache) return;
  abilCache = st;
  // на первых дверях способностей ещё нет — панель скрыта, чтобы не отвлекать
  document.getElementById('abilities').classList.toggle('hidden', !endless && storyAt() < ABIL_AT.undo);   // в свободном режиме панель видна всегда: неоткрытые — под замком
  for (const b of document.querySelectorAll('.abil')) {
    const ab = b.dataset.ab, s = abilityState(ab), em = b.querySelector('em');
    b.style.setProperty('--p', s === 'locked' ? 0 : ab === 'undo' ? 1 : Math.min(1, game.charge[ab]));   // кольцо заряда вокруг кнопки
    b.classList.toggle('off', s === 'locked');
    const na = game.phase === 'boss' && (ab === 'undo' || ab === 'xray');   // в бою не действуют
    b.classList.toggle('na', na);
    b.classList.toggle('ready', s === 'ready' && !na);
    b.classList.toggle('pulse', (dangerOn && s !== 'locked' && (ab === 'undo' || ab === 'xray')) || abilTut === ab);
    if (s === 'locked') { em.className = 'lk'; em.textContent = t('chShort', { n: abilCh(ab) }); }
    else if (s === 'ready') { em.className = 'hide'; em.textContent = ''; }
    else if (!sdk.rewardedInPlay) { em.className = 'hide'; em.textContent = ''; }   // без рекламы за награду (или CrazyGames: не на экране игры) — только заряд
    else { em.className = 'ad'; em.innerHTML = ui.ICON.ad; }
  }
}

async function rewarded() {
  const inGame = scene === 'game' && !userPaused && game && game.state === 'play';
  if (inGame) sdk.gameplayStop();
  const ok = await sdk.showRewarded();
  if (inGame) sdk.gameplayStart();
  return ok;
}

async function useAbility(ab) {
  if (!game || game.state !== 'play' || userPaused || scene !== 'game') return;
  audio.click();
  const st = abilityState(ab);
  if (st === 'locked') { ui.toast(t('lockedAt', { n: abilCh(ab) })); return; }
  // в бою работает только Магнит (три самонаводящихся снаряда)
  if (game.phase === 'boss' && ab !== 'magnet') { ui.toast(t('noMoveBoss')); return; }
  const can = ab === 'undo' ? game.canUndo()
    : ab === 'magnet' ? game.phase === 'boss' || game.boxes.some(b => b && game.screws.some(s => s.color === b.color && game.isFree(s)))
      : ab === 'xray' ? !ghostPick && game.screws.some(s => s.state === 'in' && game.blocker(s))
      : true;
  if (!can) { ui.toast(t('noMove')); return; }
  if (ab === 'undo') { /* без заряда */ } else if (st === 'ready') game.charge[ab] = 0;
  else if (!sdk.rewardedInPlay) return;   // не заряжена, а рекламы за награду в игре нет — ждём заряда
  else if (!(await rewarded())) { ui.toast(t('adFail')); return; }
  if (ab === 'undo') { game.undo(); audio.rewind(); }
  else if (ab === 'magnet') { if (game.phase === 'boss') game.bossMagnet(); else game.magnetPull(); audio.magic(); }
  else { ghostPick = true; if (abilTut !== 'xray') ui.say(t('ghostPick'), 6000); audio.magic(); }
  vibrate(20);
  if (!save.data.seen['use_' + ab]) { save.data.seen['use_' + ab] = true; save.write(); award(fromSave(save.data)); }
  if (abilTut === ab) { abilTut = null; if (game.phase === 'board') { save.data.seen['try_' + ab] = true; save.write(); } ui.say(t('used_' + ab), 3000); abilCache = ''; }
  updateAbilities();
}
for (const b of document.querySelectorAll('.abil')) {
  b.querySelector('b').innerHTML = ui.ICON[b.dataset.ab];
  b.addEventListener('click', () => useAbility(b.dataset.ab));
}
document.getElementById('btnPause').innerHTML = ui.ICON.pause;
document.getElementById('btnPause').addEventListener('click', () => {
  if (scene !== 'game' || userPaused || !game || game.state !== 'play') return;
  audio.click();
  userPaused = true; sdk.gameplayStop();
  ui.pauseModal(save.data);
});
// Мастерская из игры (широкий экран): игра на паузе, купленное действует сразу, закрыл — играешь дальше
let shopFromGame = false;
const btnShop = document.getElementById('btnShop');
function shopBtnText() { btnShop.innerHTML = ui.gi('gear-hammer') + ' ' + t('shop'); }
btnShop.addEventListener('click', () => {
  if (scene !== 'game' || userPaused || !game || game.state !== 'play' || ui.hasModal()) return;
  audio.click();
  userPaused = true; sdk.gameplayStop(); shopFromGame = true;
  sdk.track('shop_open', { source: 'game' });
  ui.shopModal(save.data, shopUps());
});

// ---------- Испытания: босс-раш ----------
// После прохождения игры: все боссы подряд, от первого к последнему, без дверей. Патроны — все винтики двери
// (как dev-кнопка ⚔), поэтому HP боссов как в обычном бою. Сердца — по прокачке брони, между боями
// не восстанавливаются, за победу +1 (решение пользователя). Прогресс, звёзды и монеты не начисляются.
const RUSH = LEVELS.map((L, i) => L.boss ? i : -1).filter(i => i >= 0);
let rush = null;   // { k: сколько боссов повержено, hearts: с чем идём в следующий бой }
function rushStart() { rush = { k: 0, hearts: null }; rushFight(); }
function rushFight() {
  startLevel(RUSH[rush.k]);
  game.rush = true;   // #95: без обучений, боссы быстрее и злее (game.startBoss)
  game.devSkipBoard();
  if (rush.hearts != null) game.fight.hearts = Math.min(rush.hearts, game.fight.maxHearts);
}
function rushWin() {
  scene = 'win';
  sdk.gameplayStop(); vibrate(40);
  hud.classList.add('hidden'); ui.hideTip();
  const F = game.fight, ch = F.ch;
  rush.hearts = Math.min(F.maxHearts, F.hearts + 1);
  rush.k++;
  renderer.startDeath(ch); audio.bossHit(); audio.bossDeath(ch); audio.battle(false);
  if (ch === 4) for (let i = 0; i < 4; i++) setTimeout(() => { if (scene === 'win') audio.tick(); }, 3200 + i * 500);
  const done = rush.k >= RUSH.length;
  if (done && !save.data.seen.rushDone) { save.data.seen.rushDone = true; save.write(); award(fromSave(save.data)); }
  setTimeout(() => { if (scene !== 'win' || !rush) return; if (done) audio.win(); ui.rushModal(done ? 'win' : 'next', rush.k, RUSH.length, rush.hearts, F.maxHearts); }, Renderer.DEATH_T[ch] * 1000);
}

// ---------- Испытания: бесконечный режим ----------
// Двери пула генератора (js/endless.js, грузится при входе) по кругу в постоянном порядке (номер двери = место в списке,
// как на листе генератора — для проверки), позиция k — в сейве. Дверь ставится во временный слот LEVELS[NLEVELS] (карта и сейв уровней его не видят), фон —
// глава по теме двери. Звёзды и прогресс глав не идут, монеты — как за повтор уровня. ?dev=1 — стрелка ▶ в HUD: следующая.
const E_SLOT = NLEVELS;
let endless = null;   // { list: двери пула по номерам }
let freeAt = null;   // дверь, к которой вернуться после окна-знакомства с Фриплеем
async function endlessStart(at = null) {
  if (!save.data.seen.freeIntro) { freeAt = at; ui.storyModal(t('endless'), t('freeIntro'), 'img/mode_flow.webp', 'freeIntroGo'); return; }
  const { ENDLESS } = await import('./endless.js');
  save.data.endless ||= { k: 0 };
  if (at !== null) save.data.endless.k = at;   // дверь, выбранная на карте Потока (#118)
  save.data.endless.total = ENDLESS.length;   // для карточки режима — без загрузки пула
  endless = { list: ENDLESS, hearts: null, adN: 0 };
  endlessDoor();
}
function endlessDoor() {
  const E = save.data.endless;
  if (!(E.k < endless.list.length)) E.k = 0;   // круг пройден — снова с первой
  const D = endless.list[E.k];
  if (D.layout) LEVELS[E_SLOT] = { ...D.cfg, ch: D.ch, layout: D.layout };   // ручная дверь из layouts.js
  else {
    // в пуле винты — в координатах деталей; мировые точки (pts) нужны раскладке особых винтиков
    const pts = D.screws.map(s => { const p = D.plates[s.plate], c = Math.cos(p.angle), n = Math.sin(p.angle); return { x: p.x + c * s.lx - n * s.ly, y: p.y + n * s.lx + c * s.ly }; });
    LAYOUTS.__endless = () => ({ plates: structuredClone(D.plates), screws: structuredClone(D.screws), pts: structuredClone(pts) });
    LEVELS[E_SLOT] = { ...D.cfg, ch: D.ch, layout: '__endless' };
  }
  delete levelCache[E_SLOT];
  startLevel(E_SLOT);
  if (endless.hearts != null) game.hearts = Math.max(1, Math.min(endless.hearts, game.maxHearts));   // сердца идут с прошлой двери; «Заново» — полные
  if (endless.healed) { endless.healed = false; setTimeout(() => ui.say(t('endlessHeal'), 3500), 800); }
}
function endlessNext() { save.data.endless.k++; save.write(); endlessDoor(); }
let devOneShot = false;   // ?dev=1: кнопка 💀 на уровнях с боссом — любое попадание убивает (переключатель, на всю сессию)
const devKillBtn = document.getElementById('devKill');
devKillBtn.addEventListener('pointerdown', e => e.stopPropagation());
devKillBtn.addEventListener('click', () => { devOneShot = !devOneShot; devKillBtn.classList.toggle('on', devOneShot); if (game) game.devOneShot = devOneShot; audio.click(); ui.toast(devOneShot ? 'Босс с одного выстрела: ВКЛ' : 'Босс с одного выстрела: ВЫКЛ'); });
document.getElementById('devNext').addEventListener('click', () => { if (endless && scene === 'game') { audio.click(); sdk.gameplayStop(); endlessNext(); } });   // ?dev=1: следующая дверь
function endlessOff() { if (!endless) return; endless = null; LEVELS.length = E_SLOT; delete levelCache[E_SLOT]; delete LAYOUTS.__endless; }
function endlessWin() {
  scene = 'win';
  sdk.gameplayStop(); vibrate(40);
  hud.classList.add('hidden'); ui.hideTip();
  const stars = game.stars(), secs = Math.round(game.time);
  const E = save.data.endless, n = endless.list[E.k].n;
  E.done ||= []; const fresh = !E.done.includes(n); if (fresh) E.done.push(n);   // для карточки режима: пройдено N из M, общее время (#86)
  E.stars ||= {}; E.stars[n] = Math.max(E.stars[n] | 0, stars);   // лучшие звёзды двери — на плитке карты
  E.time = (E.time | 0) + secs;
  E.wins = (E.wins | 0) + 1;
  award(fromSave(save.data));   // «Мастер замков» — все двери свободного режима
  endless.healed = E.wins % 5 === 0 && game.hearts < game.maxHearts;
  endless.hearts = Math.min(game.maxHearts, game.hearts + (E.wins % 5 === 0 ? 1 : 0));   // #96: каждые 5 дверей — +1 ❤
  chargeCarry = { idx: E_SLOT, c: { ...game.charge } };   // заряд способностей — на следующую дверь Фриплея, как в сюжете (пользователь 11-08)
  const bonus = fresh ? endlessBonus(save.data) : 0;   // первое открытие двери (+15)
  winReward = levelReward(save.data, LEVELS[E_SLOT].ch, false, stars, false) + bonus;
  setCoins(winReward);
  save.write();
  audio.win(); renderer.startWin();
  lastWin = { boss: false, stars, secs, bonus };
  setTimeout(() => { if (scene === 'win') ui.winModal(false, stars, winReward, secs, false, bonus); }, 650);
}

// ---------- победа / поражение ----------
function onWin() {
  trackDoor('door_win', { stars: game.stars(), secs: Math.round(game.time), hearts: game.hearts });
  if (rush) return rushWin();
  if (endless) return endlessWin();
  scene = 'win';
  sdk.gameplayStop();
  vibrate(40);
  hud.classList.add('hidden'); ui.hideTip();
  const first = !save.data.completed[levelIdx];
  chargeCarry = LEVELS[levelIdx + 1] && LEVELS[levelIdx + 1].ch === LEVELS[levelIdx].ch && levelIdx + 1 < NLEVELS ? { idx: levelIdx + 1, c: { ...game.charge } } : null;
  const stars = game.stars();
  const secs = Math.round(game.time);   // время прохождения (игровое: пауза не идёт)
  winReward = levelReward(save.data, LEVELS[levelIdx].ch, !!LEVELS[levelIdx].boss, stars, first);
  save.data.completed[levelIdx] = true;
  save.data.stars[levelIdx] = Math.max(save.data.stars[levelIdx], stars);
  save.data.unlocked = Math.max(save.data.unlocked, Math.min(LAST, levelIdx + 1));
  const nextOpen = save.data.completed.findIndex(c => !c);
  save.data.current = nextOpen >= 0 ? nextOpen : Math.min(LAST, levelIdx + 1);
  save.data.tutorial = true;
  setCoins(winReward);
  save.write();
  award([...fromSave(save.data), ...fromWin(levelIdx, game)]);
  const boss = !!LEVELS[levelIdx].boss;
  // босс сначала гибнет (своя анимация у каждого), потом обычная победа
  let wait = 0;
  if (boss && game.fight) {
    // победа начинается, пока догорают обломки, а не после полной анимации: был ~1 с пустой портал (пользователь 11-17); Часовщик — целиком (тиканье)
    const ch = game.fight.ch; wait = (ch === 4 ? Renderer.DEATH_T[ch] : Math.min(Renderer.DEATH_T[ch], 2.0)) * 1000;
    renderer.startDeath(ch); audio.bossHit(); audio.bossDeath(ch); audio.battle(false);
    if (ch === 4) for (let i = 0; i < 4; i++) setTimeout(() => { if (scene === 'win') audio.tick(); }, 3200 + i * 500);
  }
  setTimeout(() => { if (scene !== 'win') return; audio.win(); if (boss) renderer.setPicture(portal(LEVELS[levelIdx].ch, true, true)); renderer.startWin(); }, wait);   // после босса — герой снова в проёме
  lastWin = { boss, stars, secs };
  setTimeout(() => {
    if (scene !== 'win') return;
    showStoryWin();
  }, wait + (boss ? 350 : 650));
  // пока игрок смотрит на окно победы — заранее рисуем следующую дверь/клетку (иначе пауза на «Дальше», особенно на новой главе)
  // три шага по отдельности, каждый в простое: одним куском на слабом телефоне это ~0,3 с зависания прямо на окне победы («Дальше» не нажималась)
  setTimeout(() => {
    const i = levelIdx + 1, n = LEVELS[i]; if (!n || scene !== 'win') return;
    const idle = window.requestIdleCallback ? f => requestIdleCallback(f, { timeout: 800 }) : f => setTimeout(f, 60);
    const steps = [
      () => { if (!levelCache[i]) levelCache[i] = generateLevel(i); },
      () => { if (n.boss) cageCache[n.ch] ||= makeCage(n.ch); else doorCache[n.ch] ||= makeDoor(n.ch); },
      () => { if (!n.boss) portal(n.ch, false, true); },
    ];
    const run = () => { if (scene !== 'win' || levelIdx + 1 !== i || !steps.length) return; steps.shift()(); idle(run); };
    idle(run);
  }, wait + 1600);
}
let contUsed = false;   // «продолжить за рекламу» — один раз за попытку на CrazyGames и Playgama (их правила)
let contOfferAt = -Infinity;   // CrazyGames: когда последний раз предлагали продолжить за рекламу
// Крыса и страж (главы 1–2): первое поражение — «Продолжить бесплатно», второе подряд — «Пропустить босса» (Крыса бесплатно, страж за рекламу),
// без «продолжить за рекламу»; боссы глав 3–5: продолжение за рекламу, со второго поражения — ещё «Пропустить босса» за рекламу (пользователь 11-27)
const freeBossCont = () => !rush && !endless && !!LEVELS[levelIdx].boss && LEVELS[levelIdx].ch <= 1 && (LEVELS[levelIdx].ch === 0 || game.phase === 'boss') && !contUsed;
// поражения в бою с боссом этого уровня подряд (новый уровень — с нуля)
let bossLoss = { i: -1, n: 0 };
function onLose(reason) {
  trackDoor('door_lose', { reason: String(reason || 'other'), secs: Math.round(game.time) });
  audio.lose(); vibrate(60);
  sdk.gameplayStop();
  if (rush) { setTimeout(() => { if (rush && scene === 'game' && game && game.state === 'lost') ui.rushModal('lose', rush.k, RUSH.length); }, 900); return; }
  const text = { hearts: t('loseHearts'), ammo: t('loseAmmo'), full: t('loseFull') }[reason] || t('loseText');
  const cont = reason === 'hearts' || reason === 'ammo' ? t('continueBoss') : t('continueAd');
  // сердца кончились на двери — можно перемотать ход назад (заряд или реклама)
  let rewind = null;
  if (reason === 'full' && game.canUndo() && abilityState('undo') !== 'locked') {
    const st = abilityState('undo');
    rewind = st === 'ready' ? '⟲' : ui.ICON.ad;
  }
  const free = freeBossCont();
  if (!endless && LEVELS[levelIdx].boss && game.phase === 'boss') { if (bossLoss.i !== levelIdx) bossLoss = { i: levelIdx, n: 0 }; bossLoss.n++; }
  const early = !endless && !rush && LEVELS[levelIdx].boss && LEVELS[levelIdx].ch <= 1 && game.phase === 'boss';   // Крыса, страж
  const skipFree = (early && LEVELS[levelIdx].ch === 0 && PLATFORM !== 'pikabu') || NOADS;   // Пикабу: пропуск Крысы тоже за рекламу (пользователь 11-29)   // сборка без рекламы (CrazyGames Basic Launch): со второго поражения босса пропуск бесплатный — иначе застревают
  const skip = !endless && !rush && LEVELS[levelIdx].boss && bossLoss.i === levelIdx && bossLoss.n >= 2 && (skipFree || sdk.rewardedOk) ? (skipFree ? 'free' : 'ad') : null;
  // CrazyGames: «продолжить за рекламу» не при каждом проигрыше — не чаще раза в 3 минуты, без рекламы (Basic Launch, адблок) — не предлагаем
  let adCont = sdk.rewardedOk && !(PLATFORM !== 'yandex' && contUsed) && !early;
  if (PLATFORM === 'crazygames' && adCont) {
    if (performance.now() - contOfferAt < 180000) adCont = false; else contOfferAt = performance.now();
  }
  if (rewind === ui.ICON.ad && !adCont) rewind = null;
  setTimeout(() => { if (scene === 'game' && game && game.state === 'lost') ui.loseModal(text, free ? t('continueFree') : adCont ? cont : null, rewind,reason === 'full' || reason === 'hearts' ? t('loseHeartsTitle') : undefined, free, skip); }, 900);
}

// Обучение Мастерской — один раз, после победы над первым боссом: Искра ведёт в Мастерскую и просит купить
// недорогой «Длинный прицел» (не хватает монет — доплачивает). Почему так: игрок видит, на что идут монеты,
// и что прокачка нужна для поздних боёв, до того как начнёт копить.
const SHOP_TUT_LEVEL = 4, SHOP_TUT_GIFT = 50;
let lastWin = null;   // окно победы — чтобы вернуть его после магазина
function showStoryWin() {
  const early = !endless && !rush && levelIdx < SHOP_TUT_LEVEL;
  const firstBoss = !endless && !rush && levelIdx === SHOP_TUT_LEVEL;
  const { boss, stars, secs, bonus } = lastWin;
  if (firstBoss && !save.data.seen.shopTut) {
    save.data.seen.shopTut = true;
    setCoins(SHOP_TUT_GIFT);
    lastWin.gift = SHOP_TUT_GIFT;
    save.write();
  }
  // после босса сюжета — тизер следующей главы: её название и силуэт следующего босса (пользователь 11-17: уходили после Крыса)
  const nch = LEVELS[levelIdx].ch + 1;
  const next = boss && !endless && !rush && nch < 5 ? { ch: nch, title: `${t('chapter', { n: nch + 1 })}: ${tl('chapters', nch)}` } : null;
  ui.winModal(boss, stars, winReward, secs, x2Used, bonus, { early, next, gift: lastWin.gift });
  ui.markShopNew(newUps(save.data).length > 0);
}
async function nextAfterWin() {
  ui.closeModal();
  // Фриплей: реклама раз в 4 пройденные двери (было 3, пользователь 11-27); счётчик сбрасывается, только когда реклама реально показалась
  if (endless) { if (++endless.adN >= 4 && await sdk.showFullscreen()) endless.adN = 0; endlessNext(); return; }
  if (levelIdx === LAST) { outroK = -1; outroNext(); return; }   // финал: три кадра, потом «Ты выбрался»
  // в первой главе сюжета рекламы нет (пользователь 11-07); Пикабу — с выхода из 2-й двери (пользователь 11-29), интервал 120 с держит сама площадка
  if (LEVELS[levelIdx].ch > 0 || (PLATFORM === 'pikabu' && levelIdx >= 1)) await sdk.showFullscreen();
  startLevel(Math.min(LAST, levelIdx + 1));
}

// боевой арт и риги: грузятся в фоне после меню; бой, начатый раньше, ждёт их на экране загрузки (иначе босс и задник — заглушки кодом)
let late = null, lateDone = false;
const lateLoad = () => late || (late = (loadFx(), Promise.all([loadLateArt(), loadRigs()])).then(() => { lateDone = true; }));
async function needArt() {
  if (lateDone) return;
  const L = document.getElementById('loading'); L.classList.add('show');
  await lateLoad(); L.classList.remove('show');
}
const ART_ACTS = new Set(['story', 'level', 'rush', 'devboss', 'devfresh', 'restart', 'next', 'finalRush']);

// ---------- действия UI ----------
ui.setHandler(async (act, arg, el) => {
  if (act !== 'vol' && act !== 'volDone') audio.click();
  if (ART_ACTS.has(act)) await needArt();
  switch (act) {
    case 'play': ui.modeModal(save.data); break;
    case 'story': ui.closeModal(); startLevel(save.data.current); break;
    case 'levels': ui.closeModal(); goLevels(); break;
    case 'menu': ui.closeModal(); goMenu(); break;
    case 'settings': ui.settingsModal(save.data); break;
    case 'langAsk': ui.langModal(); break;
    case 'lang': save.data.lang = arg; save.write(); applyLang(arg); goMenu(); ui.settingsModal(save.data); break;
    case 'resetAsk': ui.resetModal(); break;
    case 'resetYes': save.reset(); ui.closeModal(); ui.setCoins(save.data.coins); goMenu(); break;
    case 'closeModal': ui.closeModal(); break;
    case 'closeStory': nextIntro(); break;
    case 'outroNext': outroNext(); break;
    case 'fabGot': ui.closeModal(); resumeFor('fab');
      if (fabTut === 'super') ui.say(t('fabTry_super'), 6000);
      if (fabTut === 'shield' && game && game.fight && !game.fight.cast) {   // обучение щиту: босс сразу замахивается и бросает
        const F = game.fight; F.cast = 'strike'; F.throwSide = 1; F.atkT = F.warnMax; game.emit('cast', { kind: 'strike' });
      }
      break;
    case 'level': startLevel(Number(arg)); break;
    case 'trials': ui.trialsModal(save.data); break;
    case 'rush': ui.closeModal(); rushStart(); break;
    case 'finalRush': ui.closeModal(); ui.heroAtMode('rush'); goMenu(); break;   // из финала — в главное меню, сразу на картинке Босс-раша
    case 'endless': ui.closeModal(); endlessStart(); break;
    case 'flowDoor': endlessStart(+arg); break;
    case 'freeIntroGo': save.data.seen.freeIntro = true; save.write(); ui.closeModal(); endlessStart(freeAt); break;
    case 'mapPage': ui.mapPage(+arg || 1); break;
    case 'heroPage': ui.heroPage(+arg); break;
    case 'rushNext': ui.closeModal(); rushFight(); break;
    case 'rushAgain': ui.closeModal(); sdk.gameplayStop(); await sdk.showFullscreen('restart'); rushStart(); break;
    case 'devboss': startLevel(Number(arg)); game.devSkipBoard(); break;   // ?dev=1: сразу бой без двери
    // ?dev=1: любая дверь «как впервые» — все карточки, подсказки и обучение заново; прогресс не меняется (временная копия сейва)
    case 'devfresh': save.startSandbox({ seen: {}, tutorial: false }); startLevel(Number(arg)); break;
    case 'vol': {   // ползунок громкости тянется
      const v = el.value / 100;
      save.data[arg] = v;
      if (arg === 'music') audio.setMusic(v); else audio.setSound(v);
      break;
    }
    case 'volDone': if (arg === 'sound') audio.click(); save.write(); break;   // отпустил: пример звука и сохранение
    case 'resume': ui.closeModal(); userPaused = false; sdk.gameplayStart(); break;
    case 'restart': ui.closeModal(); sdk.gameplayStop(); if (rush || endless || LEVELS[levelIdx].ch > 0) await sdk.showFullscreen('restart'); if (rush) rushStart(); else {
      const refight = !endless && game && game.phase === 'boss';   // проиграл боссу — повторяется только бой: дверь с винтиками уже пройдена
      startLevel(levelIdx);
      if (refight) { sdk.track('fight_retry', { door: 'L' + (levelIdx + 1) }); game.devSkipBoard(); }
    } break;
    case 'skipBoss': {   // со второго поражения: босс засчитан без звёзд и монет, дальше — следующий уровень
      el.disabled = true;
      const free = (LEVELS[levelIdx].ch === 0 && PLATFORM !== 'pikabu') || NOADS;   // Крыса — пропуск бесплатно; сборка без рекламы (CG Basic Launch) — тоже, кнопка там без значка рекламы
      const ok = free || await sdk.showRewarded();
      el.disabled = false;
      if (!ok || !game) { ui.toast(t('adFail')); break; }
      sdk.track('boss_skip', { level_id: 'L' + (levelIdx + 1), losses: bossLoss.n });
      ui.closeModal(); bossLoss = { i: -1, n: 0 };
      save.data.completed[levelIdx] = true;
      save.data.unlocked = Math.max(save.data.unlocked, Math.min(LAST, levelIdx + 1));
      const nextOpen = save.data.completed.findIndex(c => !c);
      save.data.current = nextOpen >= 0 ? nextOpen : Math.min(LAST, levelIdx + 1);
      save.write();
      if (levelIdx === LAST) { outroK = -1; outroNext(); } else startLevel(levelIdx + 1);
      break;
    }
    case 'continue': {
      el.disabled = true;
      const ok = freeBossCont() || await sdk.showRewarded();
      el.disabled = false;
      if (ok && game) { contUsed = true; ui.closeModal(); game.continueGame(); renderer.trayFlash = 0; sdk.gameplayStart(); }
      else ui.toast(t('adFail'));
      break;
    }
    case 'x2': {
      if (x2Used) return;
      el.disabled = true;
      const ok = await sdk.showRewarded();
      if (ok) {
        x2Used = true; setCoins(winReward); save.write(); audio.coin();
        const rv = document.querySelector('.rv'); if (rv) rv.textContent = '+' + (winReward * 2 + ((lastWin && lastWin.gift) || 0));
        el.style.opacity = 0.4;
      } else { el.disabled = false; ui.toast(t('adFail')); }
      break;
    }
    case 'next': if (scene === 'win') trackDoor('win_next'); nextAfterWin(); break;
    case 'rewind': {
      const st = abilityState('undo');
      if (st === 'ready') { /* Перемотка бесплатна */ }
          else { el.disabled = true; const ok = await sdk.showRewarded(); el.disabled = false; if (!ok) { ui.toast(t('adFail')); break; } }
      ui.closeModal(); game.undo(); renderer.trayFlash = 0; audio.rewind(); sdk.gameplayStart();
      ui.say(t('tipRewound'), 3000);
      break;
    }
    case 'shop': sdk.track('shop_open', { source: 'menu' }); ui.shopModal(save.data, shopUps()); break;
    case 'winShop': sdk.track('shop_open', { source: 'win' }); ui.shopModal(save.data, shopUps()); break;   // магазин прямо с экрана победы, между уровнями
    case 'ach': ui.achModal(save.data, ACH); break;
    case 'closeShop':
      ui.closeModal();
      if (shopFromGame) { shopFromGame = false; if (game) game.applyUpgrades(gameOpts(save.data)); userPaused = false; sdk.gameplayStart(); updateAbilities(); break; }
      if (scene === 'win' && lastWin) { showStoryWin(); break; }
      if (scene === 'menu') goMenu(); else if (scene === 'levels') goLevels(); break;
    case 'buy': {
      const p = upPrice(save.data, arg);
      if (p == null) break;
      // ?dev=1 — бесконечные монеты: покупка бесплатная, сейв с монетами не трогаем (режим открывают и на обычном сохранении)
      if (!DEV && save.data.coins < p) { ui.toast(t('noCoins')); break; }
      if (!DEV) setCoins(-p); save.data.up = { ...(save.data.up || {}), [arg]: upLevel(save.data, arg) + 1 }; save.write();
      audio.coin(); vibrate(20);
      award(fromSave(save.data));
      ui.shopModal(save.data, shopUps());
      break;
    }
  }
});

// ---------- ввод на поле ----------
canvas.addEventListener('pointerdown', (e) => {
  if (scene !== 'game' || !game || userPaused || pauseReasons.size || game.state !== 'play') return;
  const r = canvas.getBoundingClientRect();
  const fx = (e.clientX - r.left) / r.width * VIEW.w - VIEW.x, fy = (e.clientY - r.top) / r.height * VIEW.h - VIEW.y;
  if (game.phase === 'finale' || game.phase === 'turning') return;   // дверь открывается сама
  if (game.phase === 'boss') {   // рогатка: тянешь в любом месте поля, отпускаешь — выстрел
    if (game.fight && (beltTut === 10 || beltTut === 12 || beltTut === 11 || beltTut === 1 || beltTut === 7)) { audio.click(); nextBeltStep(); return; }   // информационные шаги обучения: тап в любом месте экрана — дальше
    if (!game.canFire() || tutNoShoot()) return;
    if (game.sel < 0) autoSelect();
    sling = { x: fx, y: fy, id: e.pointerId, mode: 'pull' };
    renderer.touch = { x0: fx, y0: fy, x: fx, y: fy, t0: renderer.time };
    document.body.classList.add('aiming');
    renderer.aim = { px: 0, py: 0 };
    return;
  }
  // «Призрак»: тап выбирает деталь (верхнюю под пальцем), она на GHOST_T секунд становится прозрачной
  if (ghostPick) {
    const p = game.plateAt(fx - BX, fy - BY);
    if (p) { game.ghostPlate(p); ghostPick = false; ui.hideTip(); audio.magic(); vibrate(20); }
    else ui.say(t('ghostNone'), 2500);   // под этой деталью нет винтиков — выбор ждёт другой тап
    return;
  }
  // обучение новому винтику: пока горит подсветка, тапы мимо неё не считаются
  if (typeTut >= 0 && renderer.spots && renderer.spots.length && !renderer.spots.some(p => Math.hypot(fx - p.x, fy - p.y) < p.r)) return;
  if (levelIdx === 0 && !rush && !endless && !firstTapTracked) {
    firstTapTracked = true;
    trackDoor('door_first_tap', { secs: Math.round(game.time) });
  }
  game.tapAt(fx - BX, fy - BY);
  swipe = { id: e.pointerId, x: fx, y: fy, t: performance.now(), hit: null };
});
// смахивание: ведёшь пальцем по висящей детали — она качается за ним
let swipe = null;
canvas.addEventListener('pointermove', (e) => {
  if (!swipe || e.pointerId !== swipe.id || !game || game.phase !== 'board' || game.state !== 'play') return;
  const [fx, fy] = toFrame(e), now = performance.now(), dt = Math.max(8, now - swipe.t) / 1000;
  const vx = (fx - swipe.x) / dt, vy = (fy - swipe.y) / dt;
  const p = Math.hypot(vx, vy) > 60 ? game.nudge(fx - BX, fy - BY, vx, vy) : null;
  if (p && p !== swipe.hit && Math.hypot(vx, vy) > 500) { vibrate(8); audio.click(); }
  swipe.hit = p || swipe.hit; swipe.x = fx; swipe.y = fy; swipe.t = now;
});
for (const ev of ['pointerup', 'pointercancel']) window.addEventListener(ev, (e) => { if (swipe && e.pointerId === swipe.id) swipe = null; });
let sling = null;
// экранный джойстик прицела (горизонтальный экран, бой): зажал — повёл — отпустил = выстрел, как рогатка
const JOY_R = 74, joyEl = document.getElementById('joy');
const joyKnob = (x = 0, y = 0) => { joyEl.lastElementChild.style.transform = `translate(${x}px,${y}px)`; };
joyEl.addEventListener('pointerdown', (e) => {
  e.stopPropagation();
  if (scene !== 'game' || !game || userPaused || pauseReasons.size || game.state !== 'play' || game.phase !== 'boss') return;
  if (game.fight && [1, 7, 10, 11, 12].includes(beltTut)) { audio.click(); nextBeltStep(); return; }
  if (!game.canFire() || tutNoShoot()) return;
  if (game.sel < 0) autoSelect();
  const b = joyEl.getBoundingClientRect(), [x, y] = toFrame({ clientX: b.left + b.width / 2, clientY: b.top + b.height / 2 });
  sling = { x, y, id: e.pointerId, mode: 'joy' };
  document.body.classList.add('aiming');
  renderer.aim = { px: 0, py: 0 };
});
// рука в обучении: проводит в свободном месте экрана, а не у рогатки — тянуть можно где угодно (пользователь 11-09)
const TUT_FAR = { x: 190, y: -170 };
function tutPull() {
  const k = (performance.now() / 1100) % 1;
  const joy = joyCenter();
  if (joy) return { x: joy[0], y: joy[1] + k * JOY_R };
  return { x: BX + SLING.x + TUT_FAR.x, y: BY + SLING.y + TUT_FAR.y - 40 + k * 90 };
}
function joyCenter() {
  const b = joyEl.getBoundingClientRect();
  return b.width > 0 ? toFrame({ clientX: b.left + b.width / 2, clientY: b.top + b.height / 2 }) : null;
}
function showTutorialPull(pull, now) {
  if (!pull) return;
  renderer.aimHint = pull;
  const k = Math.min(1, ((now / 1400) % 1) * 1.4);
  // ПК: два показа — тянем прямо по полю (можно в любом месте), третий — джойстиком (пользователь 11-17)
  const joy = Math.floor(now / 1400) % 3 === 2 ? joyCenter() : null;
  if (joy) {
    const dx = -pull.px / (PULL_MAX * 0.8), dy = -pull.py / PULL_MAX;
    const d = Math.hypot(dx, dy);
    const scale = d > 0 ? JOY_R * Math.min(1, d ** (1 / 1.7)) * k / d : 0;
    renderer.tutorial = { x: joy[0] + dx * scale, y: joy[1] + dy * scale };
    return;
  }
  const x = Math.max(BX + 220, Math.min(BX + 500, BX + SLING.x + TUT_FAR.x));
  const y = BY + SLING.y + TUT_FAR.y;
  renderer.tutorial = { x: x - pull.px / AIM_GX * k, y: y - pull.py / AIM_GAIN * k };
}
// рогатка: оттяжка = смещение пальца × 2/3 — тот же выстрел требует тянуть в 1,5 раза дальше, прицел точнее (отзыв: «слишком чувствительно», 11-07)
const AIM_GAIN = 2 / 3;
// влево-вправо мягче, чем вниз (отзыв: «именно влево-вправо очень чувствительно», 11-07): боковое смещение пальца × 0,55 от вертикального
const AIM_GX = AIM_GAIN * 0.55;
const aimOf = (fx, fy) => {
  if (sling.mode !== 'joy') return { px: (sling.x - fx) * AIM_GX, py: (sling.y - fy) * AIM_GAIN };
  let dx = fx - sling.x, dy = fy - sling.y; const d = Math.hypot(dx, dy); if (d > JOY_R) { dx *= JOY_R / d; dy *= JOY_R / d; }
  joyKnob(dx, dy);
  // плавнее (пользователь 11-10: «резковато»): у центра ручка точнее — кривая r^1.7, вбок мягче (×0,8)
  const r = Math.min(1, d / JOY_R), c = r > 0 ? Math.pow(r, 1.7) / r : 0;
  return { px: -dx / JOY_R * PULL_MAX * c * 0.8, py: -dy / JOY_R * PULL_MAX * c };   // ручка ходит как оттяжка: вниз — выстрел вверх
};
// при отрыве палец дёргается на несколько пикселей — выстрел берёт прицел ~70 мс назад, если с тех пор он сдвинулся совсем чуть-чуть
const AIM_STEADY_MS = 70, AIM_JITTER = 18;
function steadyAim(fin) {
  const h = sling.hist || [], now = performance.now();
  for (let i = h.length - 1; i >= 0; i--) if (now - h[i].t >= AIM_STEADY_MS) return Math.hypot(fin.px - h[i].px, fin.py - h[i].py) < AIM_JITTER ? h[i] : fin;
  return fin;
}
// обучение боя с лентой: стрелять можно на шагах «выстрел» (2–5: зона, голова) и по замершей шестерне (6).
// Ждать, пока долетит прошлый снаряд, не нужно (пользователь 11-04: блокировка после промаха раздражала);
// крыс в обучении не падает (minHp = 1), а лента — цвета зон (beltTint)
function tutNoShoot() {
  if (fabTut === 'shield' && !fabWait) return true;   // обучение щиту: с вылета шестерни (стоп-кадр) до нажатия щита рогатка не стреляет
  const F = game && game.fight;
  if (!F || !F.belt || (!beltTut && !beltTutPending)) return false;
  return !((beltTut >= 2 && beltTut <= 5) || (beltTut === 6 && F.gearTime === 0));
}
const toFrame = (e) => { const r = canvas.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * VIEW.w - VIEW.x, (e.clientY - r.top) / r.height * VIEW.h - VIEW.y]; };   // в координатах столбца 720
window.addEventListener('pointermove', (e) => {
  if (!sling || e.pointerId !== sling.id) return;
  const [fx, fy] = toFrame(e);
  if (sling.mode === 'carry') {
    renderer.carry.x = fx; renderer.carry.y = fy;
    if (Math.hypot(fx - BX - SLING.x, fy - BY - SLING.y) < 60) {   // защёлкнулся в рогатку
      sling = { id: sling.id, mode: 'pull', x: BX + SLING.x, y: BY + SLING.y };
      renderer.carry = null; renderer.slingSnap = 1;
      audio.land(1); vibrate(20);
      if (bossTut === 1) { bossTut = 2; ui.say(t('tipFight2'), 3000); }
    } else return;
  }
  const a = aimOf(fx, fy); renderer.aim = a;
  if (renderer.touch && sling.mode === 'pull') { renderer.touch.x = fx; renderer.touch.y = fy; }
  (sling.hist ||= []).push({ t: performance.now(), px: a.px, py: a.py }); if (sling.hist.length > 16) sling.hist.shift();
});
window.addEventListener('pointerup', (e) => {
  if (!sling || e.pointerId !== sling.id) return;
  const [fx, fy] = toFrame(e);
  const carry = sling.mode === 'carry', { px, py } = carry ? { px: 0, py: 0 } : steadyAim(aimOf(fx, fy));
  sling = null; renderer.aim = null; renderer.touch = null; joyKnob(); document.body.classList.remove('aiming');
  if (carry) { renderer.dropCarry(); return; }   // не донёс — винтик вернулся в пул
  if (game && game.state === 'play' && game.phase === 'boss' && !userPaused && !tutNoShoot()) game.fire(px, py);
});
window.addEventListener('pointercancel', () => { sling = null; renderer.aim = null; renderer.touch = null; joyKnob(); renderer.carry = null; document.body.classList.remove('aiming'); });
// нет выбранного снаряда — берём цвет, нужный ближайшей точке (меньше лишних тапов)
function autoSelect() {
  const pt = game.fight.points.find(p => game.ammo[p.color] > 0);
  if (pt) game.selectAmmo(pt.color);
}

// ---------- события игры ----------
function handleEvents() {
  const evs = game.events; game.events = [];
  for (const e of evs) {
    renderer.onEvent(e, game);
    switch (e.type) {
      case 'unscrew': audio.unscrew(); vibrate(10); levelTip('unscrew'); if (!e.screw.byAbil) handMoves++;
        if (typeTut === e.screw.id) { typeTut = -1; ui.hideTip(); }
        if (e.screw.type !== 'normal') teachType(e.screw.type, 'done');
        if (tutorial === 1) { tutorial = 2; renderer.tutorial = null; ui.tip(t('tip1')); }
        break;
      case 'land': audio.land(e.slot); lossStreak = 0; break;
      case 'charged': abilCache = ''; break;
      case 'boxFull': audio.boxFull(); vibrate(25);   // первая дверь: палец ведёт до последнего винтика (пользователь 11-10), а не до первой капсулы
        if (!boxTracked) {
          boxTracked = true; trackDoor('door_first_box', { secs: Math.round(game.time) });
          if (levelIdx === 0 && !rush && !endless && !save.data.completed[0]) { renderer.text(t('firstBox'), FW / 2, 400, '#ffd23f', 1.6, 64); setTimeout(() => audio.combo(), 200); }   // первый успех новичка — на него приходится главный отвал
        }
        if (game.streak >= COMBO_N) award(['combo']);
        if (e.bonus) { setCoins(e.bonus); setTimeout(() => audio.combo(), 250); save.write(); }
        break;
      case 'trayLand': case 'trayToBox': if (e.type === 'trayLand') audio.tray();
        if (e.type === 'trayLand') { if (tutorial === 2 && levelIdx !== 0) tutorial = 0; levelTip('trayLand'); }
        break;
      case 'mistake':
        if (e.reason === 'shock') { audio.shock(true); vibrate(25); }   // мягче потери сердца — не путать (пользователь 11-11) else { audio.blocked(); vibrate(30); }
        if (e.reason === 'latch') { if (!heldTip) { heldTip = missTipShown = true; ui.say(t('tipHeld'), 5500); } }
        else if (MISS_TYPE[e.reason] && teachType(MISS_TYPE[e.reason], e.reason)) missTipShown = true;
        else if (!missTipShown && LEVELS[levelIdx].ch === 0) { missTipShown = true; ui.tip(t('tipMiss')); }
        break;
      case 'noSpace': audio.blocked(); vibrate(30); break;
      case 'heartLost': audio.shock(); vibrate(90);
        // подсказка — только если игрок теряет сердца подряд (тыкает наугад), а не за каждую ошибку
        if (e.reason !== 'stuck') lossStreak++;
        if (game.hearts > 0 && (e.reason === 'stuck' || lossStreak >= 2)) ui.say(t(e.reason === 'stuck' ? 'tipStuck' : heartTips++ ? 'tipHeart2' : 'tipHeart'), 3800);
        break;
      case 'boom': setTimeout(() => { audio.blast(); vibrate(60); }, (e.delay || 0) * 1000); if (!e.delay) setTimeout(() => teachType('bomb', 'boom', 4500), 450); break;
      case 'rustHit': audio.rustHit(); vibrate(12); if (typeTut === e.screw.id) { typeTut = -1; ui.hideTip(); } teachType('rust', 'hit', 4000); break;
      case 'latchOpen': audio.bossHit(); vibrate(40); levelTip('latchOpen'); break;
      case 'ammo': audio.coin(); break;
      case 'bossEnter':
        audio.bossAttack(); audio.battle(true); vibrate(80); renderer.onBossLand = () => { audio.bossLand(); vibrate(120); };
        trackDoor('boss_fight_started');   // дверь пройдена, начался бой: отделяет «ушёл на двери» от «ушёл в бою»
        setTimeout(() => bossQuip('quipStart', false, true), 4300);   // сразу после выхода из клетки (INTRO_T 4 с) — бой короткий, поздние реплики не успевали
        renderer.introDoor = (() => { const ch = LEVELS[levelIdx].ch, h = 880 + renderer.fightExtMax(), k = ch + ':' + h; return cageCache[k] ||= makeCageBack(ch, 660, h); })();   // кэш — без рывка при входе в бой
        renderer.setPicture(portal(LEVELS[levelIdx].ch, true)); renderer.handle = -1;   // за решёткой — дверь главы, за ней портал
        if (game.fight.belt) {   // лента: пула нет, снаряды подаются сами
          if (!rush && !save.data.seen.beltTut && game.fight.ch === 0) { game.fight.hold = true; beltTutPending = true; }   // обучение — только на крысе
        } else {
          buildAmmo();
          if (!rush && !save.data.seen.bossTut) { game.fight.hold = true; fightTutPending = true; tutHits = 0; }
        }
        break;
      case 'shot': if (e.hit) { audio.bossHit(); vibrate(e.dmg > 1 ? 70 : 40); if (e.dmg > 1) setTimeout(() => audio.combo(), 120); } else audio.blocked();
        if (beltTut >= 2 && beltTut <= 5) beltShot(e);
        bossQuipShot(e);
        if (ratFirstHit && !beltTut && e.hit && game.fight && !game.fight.cast) { ratFirstHit = false; setTimeout(() => { const F = game && game.fight; if (F && !F.cast && game.state === 'play') F.atkT = Math.min(F.atkT, F.warnMax); }, 450); }
        if (bossTut === 2 && !e.hit) ui.say(t('tipFightMiss'), 2500);
        if (bossTut === 2 && e.hit) {
          tutHits++;
          if (tutHits < 2) { bossTut = 1; ui.say(t('tipFight3'), 2500); }
          else { bossTut = 0; setTimeout(() => { if (game && game.fight && game.state === 'play') { bossTut = 5; game.forceCast('strike'); ui.say(t('tipFight4'), 4000); } }, 900); }
        }
        break;
      case 'finale': audio.reveal(); vibrate(30); break;
      case 'glassBreak': audio.glassBreak(); vibrate(15); break;
      case 'lastScrew': vibrate(40); break;
      case 'turn': audio.creak(); setTimeout(() => audio.creak(), 245); setTimeout(() => audio.boxFull(), 630); vibrate(60);
        break;
      case 'fire': audio.unscrew(); vibrate(15); if (beltTut === 2 || beltTut === 4) { sdk.track('fight_tut', { step: 'shot' + beltTut }); ui.hideTip(); beltTut++; } else if (beltTut === 6 && gearFrozen) { sdk.track('fight_tut', { step: 'gear_shot' }); } if (bossTut === 1) { bossTut = 2; if (!tutHits) ui.say(t('tipFight2'), 3000); } break;
      case 'shotMiss': audio.blocked();
        if (beltTut === 6 && game.fight.gearTime === 0) {
          game.fillBelt();
          sdk.track('fight_tut', { step: 'gear_miss' });
          ui.say(t('tipBeltFreezeMiss'), 2500, true);
          break;
        }
        if (beltTut === 3 || beltTut === 5) { beltTut--; ui.say(t(e.wrong ? 'tipBeltWrong' : 'tipFightAim'), 3000); if (beltTut === 4) paintHead(); break; }
        // «не тот цвет» — короткая надпись на месте промаха, не чаще раза в 3 с: плашка-подсказка закрывала HP и босса (пользователь 11-27)
        if (e.wrong && performance.now() - wrongAt > 3000) { wrongAt = performance.now(); renderer.text(t('wrongColor'), Math.max(150, Math.min(FW - 150, BX + e.x)), Math.max(260, BY + e.y - 40), '#ff8a7a', 1.1, 34); }
        if (bossTut === 2 && !e.wrong) ui.say(t('tipFightAim'), 2500);
        break;
      case 'gearThrow': audio.bossAttack(); break;
      case 'clockCrack': audio.bossHit(); vibrate(30); break;
      case 'iceBreak': audio.thaw(); vibrate(25); break;
      case 'gearHit': audio.bossHit(); vibrate(40); bossQuip('quipGear'); if (bossTut === 5) endFightTut('tipFight5'); if (beltTut === 6) { sdk.track('fight_tut', { step: 'gear_hit' }); gearDown(); } break;
      case 'interrupt': audio.combo();
        if (bossTut === 5) endFightTut('tipFight5');
        break;
      case 'heroHit': audio.shock(); vibrate(120); if (!e.demo) bossQuip('quipHero', true);
        if (e.demo && bossTut === 5) endFightTut('tipFight6');
        if (e.demo && beltTut === 6) beltStep(7, 'tipBelt6');
        break;
      case 'cast': audio.bossAttack(); break;   // подсказки по атакам боссов убраны (пользователь 10-27); реплика на замахе убрана — сливалась с полосой атаки (11-17)
      case 'bossSpell': (BOSS_SFX[e.kind] || (() => audio.thaw()))(); vibrate(40); break;
      case 'deflect': audio.bossHit(); vibrate(50); break;
      case 'shieldBlock': audio.bossHit(); vibrate(60); break;
      case 'arcZap': audio.shock(); vibrate(25); break;
      case 'webStuck': audio.splat(); vibrate(15); break;
      case 'droneOut': audio.bossAttack(); break;
      case 'droneSteal': audio.bossHit(); vibrate(60); break;
      case 'pendHit': audio.gong(); vibrate(30); break;
      case 'rage': audio.gong(); audio.bossAttack(); vibrate(150);
        if (game.fight && game.fight.ch === 0) bossQuip('quipHalf', false, true); else ui.say(t('tipRage'), 4200);   // Крыс — репликой, без плашки
        break;
      case 'needAmmo': ui.tip(t('needAmmo'), 2000); break;
      case 'shielded': case 'frozenAmmo': audio.blocked(); break;
      case 'thaw': audio.thaw(); teachType('frozen', 'thaw', 3500); break;
      case 'magnet': audio.magic(); teachType('magnet', 'magnet', 4000); break;
      case 'bossHit': audio.bossHit(); vibrate(50); break;
      case 'bossAttack': audio.bossAttack(); vibrate(30); break;
      case 'pendulum': audio.creak(); break;
      case 'plateFall': audio.fall(); vibrate(15); if (e.plate.kind === 'tile') audio.reveal(); break;
      case 'win': onWin(); break;
      case 'lose': onLose(e.reason); break;
    }
  }
}

const hudCache = {};   // последнее записанное в DOM: текст и ширина не переписываются каждый кадр (на телефоне это лишние перерасчёты вёрстки)
const hudSet = (key, el, v, prop = 'textContent') => { if (hudCache[key] !== v) { hudCache[key] = v; if (prop === 'width') el.style.width = v; else el[prop] = v; } };
const hudBar = document.querySelector('#progress .bar i'), hudLabel = document.querySelector('#progress span'), hudTitleEl = document.getElementById('hudTitle');
// кадр дверь ↔ бой (широкий экран): до отрисовки — layout меняет размер холста, а это его очищает;
// после отрисовки весь переход был пустой экран (пользователь 11-17)
function viewTick() {
  if (!game) return;
  const vt = game.phase === 'boss' && game.fight ? 1 : 0;
  if (viewSnap) { viewSnap = false; if (viewK !== vt) { viewK = viewFrom = viewTo = vt; layout(); } }   // уровень только начался — без перехода
  else if (vt !== viewTo) { viewFrom = viewK; viewTo = vt; viewT0 = performance.now(); }
  if (viewK !== viewTo) {
    const p = Math.min(1, (performance.now() - viewT0) / VIEW_MS), e = p * p * (3 - 2 * p);
    viewK = p >= 1 ? viewTo : viewFrom + (viewTo - viewFrom) * e;
    renderer.viewMoving = p < 1;   // боковой арт в движении не пересобирается (размытие дорогое — был рывок)
    layout(p < 1 && frame.classList.contains('land'));   // портрет от viewK не зависит — там layout один раз
  }
}
function updateHud(dt) {
  if (!game || scene !== 'game') return;
  const B = game.phase === 'boss' ? game.fight : null;
  const target = B ? B.hp / B.max * 100 : (game.latches ? game.latchOpen / game.latches * 100 : game.revealed * 100);
  shownReveal += (target - shownReveal) * Math.min(1, dt * 4);
  if (Math.abs(target - shownReveal) < 0.05) shownReveal = target;
  const bar = hudBar;
  hudSet('w', bar, shownReveal.toFixed(1) + '%', 'width');
  bar.classList.toggle('boss', !!B);
  const st = game.stars();
  const label = B ? t('bossHp', { name: tl('bosses', B.ch), hp: B.hp, max: B.max }) : t('level', { n: levelIdx + 1 }) + ' · ' + t('door', { n: game.latchOpen, m: game.latches });
  hudSet('l', hudLabel, B && B.belt ? label : label + '   ' + '★'.repeat(st) + '☆'.repeat(3 - st));
  hudSet('t', hudTitleEl, rush ? t('rushHud', { k: rush.k + 1, n: RUSH.length }) : endless ? t('endlessHud', { n: save.data.endless.k + 1 }) : '');   // в сюжете вместо названия — полоска «двери → босс главы» (chapStrip)
  hud.classList.toggle('boss', !!B); hud.classList.toggle('fight', !!(B && B.belt));   // бой с лентой (глава 1): крупная полоса здоровья босса сверху, наши сердца — внизу слева
  updateAbilities();
  updateFightAbil();
  updateAmmo();
  anchorTip();
  document.getElementById('tip').classList.toggle('fight', !!B);
  document.getElementById('abilities').classList.toggle('away', !!(B && B.belt));   // в бою с лентой панель уезжает вниз — там рогатка
  // сердца: на двери — запас ошибок при полном лотке, в бою — здоровье героя
  const h = B ? B.hearts : game.hearts, hm = B ? B.maxHearts : game.maxHearts;
  if (h + '/' + hm !== heartsCache) {
    const lost = heartsCache && h < +heartsCache.split('/')[0];
    heartsCache = h + '/' + hm;
    // одно сердце с числом: потеря — вспышка, последнее — пульсирует
    heartsEl.innerHTML = `<i>${ui.ICON.heart}</i><b>${h}</b>`;
    heartsEl.className = (h <= 0 ? 'zero' : h === 1 ? 'last' : '') + (lost ? ' lost' : '');
    if (lost) setTimeout(() => heartsEl.classList.remove('lost'), 800);
  }
}
// плашка подсказки — рядом с местом обучения: над рукой (рука торчит вниз от цели), если не влезает — под ней
function anchorTip() {
  const el = document.getElementById('tip'), p = renderer.tutorial;
  if (!el.classList.contains('show') || !p || el.classList.contains('side')) return;   // боковая плашка стоит на своём месте
  const h = el.offsetHeight;
  let top = p.y - 70 - h;
  if (top < 110) top = p.y + 130;
  el.style.top = Math.max(110, Math.min(FH - h - 20, top)) + 'px';
}
let heartsCache = '', heartTips = 0;
const heartsEl = document.getElementById('hearts');

// автопилот для автотестов (?auto=1&speed=4)
function autopilot(dt) {
  autoT -= dt;
  if (autoT > 0 || !game || game.state !== 'play') return;
  if (game.phase === 'finale') { game.turnWheel(); autoT = 0.5; return; }
  if (game.phase === 'boss') { const m = botBoss(game, 'greedy'); if (m) { game.selectAmmo(m.color); game.fire(m.px, m.py); } autoT = 0.8 / SPEED; return; }
  const s = botChoose(game, 'greedy');
  if (s) game.tapScrew(s, true);
  autoT = 0.32 / SPEED;
}
setInterval(() => {
  if (!AUTO) return;
  const q = (sel) => document.querySelector(sel);
  if (q('[data-act=closeStory]')) q('[data-act=closeStory]').click();
  else if (scene === 'win' && q('[data-act=next]') && !params.has('stopwin')) q('[data-act=next]').click();
  else if (q('[data-act=restart]') && game && game.state === 'lost') q('[data-act=continue]').click();
  else if (q('.ad-btns .btn.green')) q('.ad-btns .btn.green').click();
}, 1200);

// ---------- performance_sample (руководство телеметрии Playgama): раз в ~30 с активной видимой игры — одна сводка кадров ----------
// Пауза, меню, реклама и скрытая вкладка не считаются; кадр сразу после возврата из фона — тоже (иначе фон = «зависание»).
const PERF_WINDOW = 30000;
let perfT = [], perfStart = 0, perfActive = false, perfWasOff = true;
function perfFrame(ms, active) {
  if (!active) { perfWasOff = true; return; }
  if (perfWasOff) { perfWasOff = false; if (!perfStart) perfStart = performance.now(); return; }   // первый кадр после паузы/фона не меряем
  perfT.push(ms);
  if (performance.now() - perfStart >= PERF_WINDOW && perfT.length >= 30) perfSend();
}
function perfSend() {
  const t = perfT.slice().sort((a, b) => a - b), n = t.length, q = p => t[Math.min(n - 1, Math.floor(p * n))];
  const active = t.reduce((s, x) => s + x, 0), over = lim => t.filter(x => x > lim).length;
  sdk.track('performance_sample', {
    target_fps: 60, window_ms: Math.round(performance.now() - perfStart), active_ms: Math.round(active), frame_count: n,
    fps_avg: +(1000 * n / active).toFixed(1), fps_p10: +(1000 / q(0.9)).toFixed(1),
    frame_time_p50_ms: +q(0.5).toFixed(1), frame_time_p95_ms: +q(0.95).toFixed(1), frame_time_p99_ms: +q(0.99).toFixed(1), frame_time_max_ms: +t[n - 1].toFixed(1),
    frames_over_50ms: over(50), frames_over_100ms: over(100), frames_over_250ms: over(250), frames_over_500ms: over(500), frames_over_1000ms: over(1000),
    quality_scale: +qScale.toFixed(2), webview: /; wv\)/.test(navigator.userAgent), canvas_w: canvas.width, preload: PRELOAD, text_zoom: +(window.__textZoom || 1).toFixed(2), lite: LITE, gl: GL_ON,   // webview — приложение Playgama (Android WebView): там фризы, в браузере нет (11-17)
  });
  perfT = []; perfStart = performance.now();
}

// ---------- цикл ----------
let last = performance.now();
// Цикл не должен умирать от ошибки одного кадра: раньше исключение в отрисовке останавливало игру навсегда («зависание»)
let loopErrors = 0;
let bgN = 0, bgDt = 0;
function loop(now) {
  if (!TIMER_LOOP) requestAnimationFrame(loop);
  const t0 = performance.now();
  try { step(now); } catch (err) { if (loopErrors++ < 3) console.error(err); }
  if (RLOG) rlogFrame(now, performance.now() - t0);
}
// кадр для ?rlog: интервал между кадрами и время нашего кода в кадре (остальное — стили, отрисовка, сборка кадра браузером)
function rlogFrame(now, cpu) {
  const R = RLOG; if (R.prev) { R.ft.push(now - R.prev); R.cpu.push(cpu); if (now - R.prev > 40) (R.slow ||= []).push([R.prev, now]); } R.prev = now;
  if (now - R.t < 2000 || !R.ft.length) return; R.t = now;
  if (R.slow && R.slow.length && R.prof) rlogProfile(R.prof, R.slow.splice(0));   // медленные кадры — какие функции в них работали
  else if (R.slow) R.slow.length = 0;
  if (!R.prof && window.Profiler) try { R.prof = new Profiler({ sampleInterval: 1, maxBufferSize: 30000 }); } catch (e) { R.prof = null; window.Profiler = null; }
  const srt = a => a.slice().sort((x, y) => x - y), f = srt(R.ft), c = srt(R.cpu), q = (a, p) => a[Math.min(a.length - 1, Math.floor(p * a.length))];
  const avg = a => a.reduce((x, y) => x + y, 0) / a.length, r = x => Math.round(x * 10) / 10;
  const msg = { sc: scene + (game && game.phase === 'boss' ? '/boss' : ''), lvl: levelIdx + 1, fps: Math.round(1000 / avg(f)), p50: r(q(f, 0.5)), p95: r(q(f, 0.95)), max: r(f[f.length - 1]),
    over50: f.filter(x => x > 50).length, cpu: r(avg(c)), cpu95: r(q(c, 0.95)), cpuMax: r(c[c.length - 1]), longtask: Math.round(R.lt), parts: renderer.parts.length, gl: GL_ON, q: qScale, cw: canvas.width };
  R.ft = []; R.cpu = []; R.lt = 0;
  fetch('/__log', { method: 'POST', body: JSON.stringify(msg) }).catch(() => {});
}
// ?rlog=1 и Profiler (заголовок Document-Policy: js-profiling в tools/serve.mjs): для каждого кадра > 40 мс — верхние стеки по выборкам
function rlogProfile(prof, slow) {
  RLOG.prof = null;
  prof.stop().then(tr => {
    const name = sid => { const out = []; for (let s = tr.stacks[sid], d = 0; s && d < 4; s = s.parentId != null ? tr.stacks[s.parentId] : null, d++) { const fr = tr.frames[s.frameId]; out.push((fr.name || 'anon') + (fr.line ? ':' + fr.line : '')); } return out.join('<'); };
    const frames = slow.slice(-6).map(([a, b]) => {
      const cnt = {}; let n = 0;
      for (const s of tr.samples) if (s.timestamp >= a && s.timestamp <= b) { n++; const k = s.stackId == null ? '(не наш JS: GPU, браузер, звук)' : name(s.stackId); cnt[k] = (cnt[k] || 0) + 1; }
      return { ms: Math.round(b - a), n, top: Object.entries(cnt).sort((x, y) => y[1] - x[1]).slice(0, 4).map(([k, c]) => c + ' ' + k) };
    });
    fetch('/__log', { method: 'POST', body: JSON.stringify({ slow: frames, sc: scene }) }).catch(() => {});
  }).catch(() => {});
}
function step(now) {
  document.body.classList.toggle('playing', scene === 'game' || scene === 'win' || scene === 'levels');   // и под картой: фон страницы не виден   // CSS-анимации фона страницы на паузу, пока идёт игра
  // авто-качество: только по ровной игре — кадры дольше 250 мс (реклама, сворачивание, старт уровня) и паузы не считаются,
  // иначе первый кадр после рекламы «длился» десятки секунд → снижение разрешения → холст пересоздавался (мигание, 11-07)
  const raw = now - last;
  // все экраны кроме загрузки; одиночные подвисания > 250 мс не в счёт — меньшее разрешение от них не помогает, а «мыло» даёт (v46: до 0,55 навсегда).
  // Одна ступень: 0,8 — ниже на телефонах слишком размыто (холст и так уже экрана)
  if (scene === 'loading' || pauseReasons.size || userPaused || raw > 250) { qT = 0; qN = 0; }
  else { qT += raw; qN++; }
  if (qT > 2500 && qN >= 30) { const avg = qT / qN; qT = 0; qN = 0;
    if (!document.hidden && avg > 36 && qScale > 0.81) { qScale = 0.8; layout(); } }
  diagFrame(raw, now);
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  const running = !!game && scene === 'game' && !userPaused && pauseReasons.size === 0;
  perfFrame(raw, running && !document.hidden);
  if (running) {
    game.update(dt * SPEED);
    handleEvents();
    if (fightTutPending && game.fight && game.fight.introT === 0) {
      fightTutPending = false; bossTut = 1; ui.say(t('tipFight1'), 4500);
    } else if (game.fight && game.fight.introT === 0 && !fightLoreShown && !beltTutPending && !beltTut) { fightLoreShown = true; if ((game.fight.belt ? save.data.seen.beltTut : save.data.seen.bossTut) && bossTut === 0) ui.say(t(['loreFight', 'loreWall', 'loreIce', 'loreSpider', 'loreClock'][game.fight.ch]), 4500); }
    if (AUTO && !userPaused) autopilot(dt);
    watchDanger();
    watchAbilTut();
    if (game.phase === 'boss') watchFabTut();
    renderer.tutorial = null; renderer.aimHint = null; renderer.spots = null; renderer.boxHint = null; renderer.blinkPoint = false; renderer.tutLine = null;
    if (bombWait && game.phase === 'board' && game.state === 'play' && typeTut < 0 && tutorial !== 1) {
      const b = game.screws.find(x => x.type === 'bomb' && game.isFree(x));
      if (b) { bombWait = false; typeTut = b.id; typeTutX = -1; typeTutT = 8; teachType('bomb', 'start', 8000); }
      else if (!game.screws.some(x => x.type === 'bomb' && x.state === 'in')) bombWait = false;
    }
    renderer.ghostCand = ghostPick && game.phase === 'board' ? new Set(game.screws.filter(s => s.state === 'in').map(s => game.blocker(s)).filter(Boolean)) : null;
    document.getElementById('btnHelp').classList.toggle('hidden', !(LEVELS[levelIdx].ch === 0 && game.state === 'play' && (game.phase === 'board' || (game.fight && game.fight.belt && game.fight.introT === 0))));
    if (levelIdx === 0 && (tutorial === 1 || tutorial === 2) && game.state === 'play' && game.phase === 'board') {
      // первая дверь (пользователь 11-10): палец на винтике, подсвечена капсула, куда он полетит, к ней — пунктир; до последнего винтика.
      // Пока капсула начата — палец на винтике её цвета (без перескоков), иначе — на следующем полезном
      const bi = game.boxes.findIndex(b => b && b.reserved.length > 0 && b.reserved.length < 3 && b.phase !== 'close' && b.phase !== 'leave');
      const s = (bi >= 0 && game.screws.find(x => x.state === 'in' && x.color === game.boxes[bi].color && game.isFree(x))) || game.hint();
      if (s) {
        const p = renderer.screwScreenPos(game, s), b = game.findBoxFor(s.color);
        renderer.tutorial = { x: p.x, y: p.y };
        if (b >= 0) { renderer.boxHint = b; const q = boxPos(b); renderer.tutLine = { x1: p.x, y1: p.y - 30, x2: q.x, y2: q.y + BOX_H / 2 + 14 }; }
      }
    } else if (tutorial === 1 && game.state === 'play') {
      const s = game.hint();
      renderer.tutorial = s ? renderer.screwScreenPos(game, s) : null;
    } else if (abilTut && game.phase === 'board') {
      renderer.tutorial = handAbove(abilBtnPos(abilTut));   // новая способность: палец на кнопке, пока её не нажмут — главнее подсказки винтика (пользователь 11-11)
    } else if (typeTut >= 0 && game.phase === 'board') {
      typeTutT -= dt;
      const s = game.screws[typeTut];
      if (typeTutT <= 0 || s.state !== 'in') typeTut = -1;
      else if (!game.blocker(s)) {
        const p = renderer.screwScreenPos(game, s);
        renderer.tutorial = p;
        // новый винтик: только палец, без затемнения-«катсцены» — во всех главах, и у взрывчатого (BUGS #25, пользователь 11-17)
      }
    } else if (bossTut === 1 || bossTut === 2 || bossTut === 5) {
      // рука: снаряд нужного цвета → жест «потяни вниз» у рогатки → на летящую шестерню
      const F = game.fight;
      const target = F && (F.points.find(p => p.color === game.sel && p.shield <= 0) || F.points[0]);
      const gr = F && F.gears[0];
      if (bossTut === 5 && gr) renderer.tutorial = { x: BX + gr.x, y: BY + gr.y };
      else if (target && bossTut === 1) { const a = ammoScreenPos(target.color), k = Math.min(1, ((performance.now() / 1600) % 1) * 1.3); if (a) renderer.tutorial = { x: a.x + (BX + SLING.x - a.x) * k, y: a.y + (BY + SLING.y - a.y) * k }; }
      else if (bossTut !== 5 || !F.cast) renderer.tutorial = tutPull();
    } else if (game.fight && (beltTut || beltTutPending)) {
      beltTutTick(dt);
    } else if (fabTut && !fabWait && !pauseReasons.has('fab')) {
      const p = fabBtnPos(fabTut);
      if (p) {
        renderer.tutorial = handAbove(p);
        if (fabTut === 'shield') renderer.spots = [{ x: p.x, y: p.y, r: 80 }];   // стоп-кадр: светится только кнопка щита
      }
    } else if (abilTut || (game.stuckWait && game.phase === 'board' && undoHelps())) {
      renderer.tutorial = handAbove(abilBtnPos(abilTut || 'undo'));   // кнопки способностей внизу — рука сверху, не закрывает их
    }
  }
  const frozen = pauseReasons.size > 0 || userPaused;
  // холст под картой не виден (карта непрозрачная) — не рисуем; под меню — фон, ему хватает 30 кадров/с. Каждый кадр холста — отрисовка
  // и отправка большой картинки в видеокарту: на телефоне поток был занят, касания на карте и в меню отвечали с задержкой (11-07)
  bgDt += frozen ? 0 : dt;
  const skip = scene === 'levels' || (scene === 'menu' && (++bgN & 1));
  if (scene === 'game') viewTick();
  if (!skip) { renderer.frame(scene === 'game' || scene === 'win' ? game : null, bgDt); bgDt = 0; }
  if (game) game.memo = null;
  updateHud(dt);
}
// для headless-тестов: цикл на таймере (виртуальное время Edge)
const TIMER_LOOP = params.has('timer');

// ---------- язык ----------
// выбранный язык: тексты вне модулей ui (заголовок вкладки, логотип экрана загрузки)
function applyLang(code) {
  setLang(code);
  document.title = t('title') + ': ' + t('subtitle');
  shopBtnText();
  const rot = document.querySelector('#rotate span'); if (rot) rot.textContent = t('rotatePhone');
  const logo = document.querySelector('#loading .logo');
  if (logo) { logo.querySelector('.l1').textContent = t('title'); logo.querySelector('.l2').textContent = t('subtitle'); }
}

// ---------- запуск ----------
// приложение Playgama (Android WebView) увеличивает текст по настройке шрифта телефона (textZoom), text-size-adjust это не отменяет:
// надписи вылезали за плашки. Меряем увеличение (ширина строки в DOM против холста, который не масштабируется) и делим все font-size
// в таблицах стилей обратно (11-17). ?textzoom=1.3 — проверка на ПК: сначала увеличивает шрифты, потом исправление их возвращает
function fixTextZoom() {
  const fake = Number(params.get('textzoom')) || 1;
  const rules = [], walk = list => { for (const r of list) { if (r.style?.fontSize) rules.push(r); if (r.cssRules) walk(r.cssRules); } };
  try { for (const sh of document.styleSheets) walk(sh.cssRules); } catch (e) { return; }
  const scale = k => { for (const r of rules) { const m = /^([\d.]+)px$/.exec(r.style.fontSize); if (m) r.style.fontSize = (m[1] * k).toFixed(2) + 'px'; } };
  if (fake !== 1) scale(fake);   // имитация textZoom на ПК
  const p = document.createElement('span'), txt = 'MMMMMMMMMMWWWWW';
  p.textContent = txt; p.style.cssText = 'position:absolute;left:-9999px;top:0;visibility:hidden;white-space:nowrap;font:100px Arial,sans-serif';
  document.body.appendChild(p); const dom = p.offsetWidth; p.remove();
  const c = document.createElement('canvas').getContext('2d'); c.font = '100px Arial,sans-serif';
  const f = dom / c.measureText(txt).width * fake;
  if (f > 1.04 && f < 3) scale(1 / f);
  return f;
}

// скрытый замер (v47): 5 быстрых касаний вверху по центру экрана — табличка FPS и подвисаний, для скриншота из приложения Playgama
const diag = { on: false, el: null, ft: [], hitch: [], taps: [] };
function diagFrame(raw, now) {
  diag.ft.push(raw); if (diag.ft.length > 300) diag.ft.shift();
  if (raw > 120 && scene !== 'loading') { diag.hitch.push(`${scene}${game?.phase === 'boss' ? '/бой' : ''} ${Math.round(raw)}мс @${Math.round(now / 1000)}с`); if (diag.hitch.length > 8) diag.hitch.shift(); }
  if (!diag.on || (diag.n = (diag.n || 0) + 1) % 30) return;
  const t = diag.ft.slice().sort((a, b) => a - b), avg = t.reduce((a, b) => a + b, 0) / t.length;
  diag.el.textContent = `fps ${(1000 / avg).toFixed(0)}  p95 ${t[Math.floor(t.length * 0.95)].toFixed(0)}мс  max ${t[t.length - 1].toFixed(0)}\n` +
    `холст ${canvas.width}×${canvas.height} k ${renderer.k} q ${qScale}  lite ${LITE} fx ${LITE_FX} gl ${GL_ON}  шрифт ×${(window.__textZoom || 1).toFixed(2)}\n` +
    `dpr ${devicePixelRatio} экран ${innerWidth}×${innerHeight}  частиц ${renderer.parts.length}  сцена ${scene}\n` + diag.hitch.join('\n') + '\n' + (diag.bench || 'тест рисования…') + '\n' + navigator.userAgent.slice(0, 90);
}
document.addEventListener('pointerdown', e => {
  if (Math.abs(e.clientX - innerWidth / 2) > 90 || e.clientY > 110) return;
  const n = performance.now(); diag.taps = diag.taps.filter(x => n - x < 2000); diag.taps.push(n);
  if (diag.taps.length < 5) return; diag.taps = [];
  if (!diag.el) { diag.el = document.createElement('pre'); diag.el.style.cssText = 'position:fixed;left:4px;top:120px;z-index:9999;margin:0;padding:6px;background:rgba(0,0,0,.75);color:#7f7;font:11px/1.3 monospace;white-space:pre-wrap;max-width:96vw;pointer-events:none'; document.body.appendChild(diag.el); }
  diag.on = !diag.on; diag.el.style.display = diag.on ? '' : 'none';
  if (diag.on && !diag.bench) setTimeout(() => { try { diag.bench = drawBench(); } catch (e) { diag.bench = 'тест: ' + e.message; } }, 300);
}, true);

// тест рисования (v48): одни и те же 200 повёрнутых картинок 128×128 на холсте размера игры — Canvas 2D против WebGL.
// Гипотеза: в приложении Playgama Canvas 2D считается процессором (игры на нём тормозят), WebGL — видеокартой (3D-игра идёт плавно)
function drawBench() {
  const W = canvas.width, H = canvas.height, N = 200, R = 15;
  const spr = document.createElement('canvas'); spr.width = spr.height = 128;
  const sg = spr.getContext('2d'), gr = sg.createRadialGradient(64, 64, 4, 64, 64, 62);
  gr.addColorStop(0, '#ffe08a'); gr.addColorStop(0.7, '#c9632a'); gr.addColorStop(1, 'rgba(0,0,0,0)'); sg.fillStyle = gr; sg.fillRect(0, 0, 128, 128);
  const pos = Array.from({ length: N }, (_, i) => [(i * 97) % W, (i * 61) % H, i * 0.37]);
  // Canvas 2D
  const c2 = document.createElement('canvas'); c2.width = W; c2.height = H; const g = c2.getContext('2d');
  let t0 = performance.now();
  for (let r = 0; r < R; r++) { g.clearRect(0, 0, W, H); for (const [x, y, a] of pos) { g.setTransform(Math.cos(a + r), Math.sin(a + r), -Math.sin(a + r), Math.cos(a + r), x, y); g.drawImage(spr, -64, -64); } }
  g.setTransform(1, 0, 0, 1, 0, 0); g.getImageData(0, 0, 1, 1);   // дождаться реального рисования
  const t2d = (performance.now() - t0) / R;
  // WebGL
  const cg = document.createElement('canvas'); cg.width = W; cg.height = H;
  const gl = cg.getContext('webgl', { antialias: false, preserveDrawingBuffer: true });
  if (!gl) return `2D ${t2d.toFixed(1)}мс/кадр, WebGL нет`;
  const sh = (type, src) => { const o = gl.createShader(type); gl.shaderSource(o, src); gl.compileShader(o); return o; };
  const pr = gl.createProgram();
  gl.attachShader(pr, sh(gl.VERTEX_SHADER, 'attribute vec2 q;uniform vec4 m;uniform vec2 p,v;varying vec2 uv;void main(){uv=q+.5;vec2 o=vec2(q.x*m.x+q.y*m.z,q.x*m.y+q.y*m.w)*128.+p;gl_Position=vec4(o/v*2.-1.,0,1);gl_Position.y=-gl_Position.y;}'));
  gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, 'precision mediump float;uniform sampler2D t;varying vec2 uv;void main(){gl_FragColor=texture2D(t,uv);}'));
  gl.linkProgram(pr); gl.useProgram(pr);
  const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-.5, -.5, .5, -.5, -.5, .5, .5, .5]), gl.STATIC_DRAW);
  const qa = gl.getAttribLocation(pr, 'q'); gl.enableVertexAttribArray(qa); gl.vertexAttribPointer(qa, 2, gl.FLOAT, false, 0, 0);
  const tx = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tx); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, spr);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.viewport(0, 0, W, H);
  const um = gl.getUniformLocation(pr, 'm'), up = gl.getUniformLocation(pr, 'p'); gl.uniform2f(gl.getUniformLocation(pr, 'v'), W, H);
  const px = new Uint8Array(4); gl.clear(gl.COLOR_BUFFER_BIT); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);   // прогрев
  t0 = performance.now();
  for (let r = 0; r < R; r++) { gl.clear(gl.COLOR_BUFFER_BIT); for (const [x, y, a] of pos) { const c = Math.cos(a + r), s2 = Math.sin(a + r); gl.uniform4f(um, c, s2, -s2, c); gl.uniform2f(up, x, y); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); } }
  gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
  const tgl = (performance.now() - t0) / R;
  let gpu = ''; try { const e = gl.getExtension('WEBGL_debug_renderer_info'); gpu = e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : ''; } catch (e) {}
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return `тест ${W}×${H}, 200 картинок: 2D ${t2d.toFixed(1)}мс/кадр, WebGL ${tgl.toFixed(1)}мс/кадр (2D/GL ×${(t2d / Math.max(tgl, 0.1)).toFixed(1)})` + (gpu ? '\nGPU ' + String(gpu).slice(0, 60) : '');
}

// предзагрузка в приложении Playgama (11-17): загрузка дольше на пару секунд, зато боевой арт, риги, эффекты и картинки текущей главы
// (дверь, клетка, порталы, задник боя) готовы и загружены на видеокарту до меню, а не собираются во время игры. ?preload=1 — проверить на ПК
const PRELOAD = params.has('preload') ? params.get('preload') !== '0' : LITE;
const pause1 = () => new Promise(r => setTimeout(r, 0));   // дать полоске загрузки перерисоваться
async function preloadAll() {
  await lateLoad(); setLoad(84); await pause1();
  const cur = Math.min(save.data.current || 0, LAST), ch = LEVELS[cur].ch;
  const steps = [() => { if (!levelCache[cur]) levelCache[cur] = generateLevel(cur); },
    () => { doorCache[ch] ||= makeDoor(ch); }, () => { cageCache[ch] ||= makeCage(ch); },
    () => portal(ch), () => portal(ch, false, true), () => portal(ch, true),
    () => { for (const c of [doorCache[ch], cageCache[ch], portal(ch), portal(ch, true)]) if (c && renderer.gl) renderer.gl.texture(c); },   // сразу на видеокарту
    () => { const L = LEVELS[cur]; if (L.boss) return; const j = LEVELS.findIndex((l, i) => i > cur && l.boss); if (j > 0 && !levelCache[j]) levelCache[j] = generateLevel(j); }];
  for (let i = 0; i < steps.length; i++) { try { steps[i](); } catch (e) {} setLoad(84 + 16 * (i + 1) / steps.length); await pause1(); }
}

async function boot() {
  try { window.__textZoom = fixTextZoom(); } catch (e) {}
  if (LITE_FX) liteCss();
  iconifyDOM();   // эмодзи в текстах → рисованные значки (js/icons.js)
  layout();
  applyLang(params.get('lang') || (PLATFORM === 'yandex' ? navigator.language : 'en'));   // до ответа SDK — по языку браузера, без вспышки чужого текста
  setLoad(20);
  await sdk.init();
  ui.setNoAd(!sdk.rewardedOk);
  setLoad(50);
  await save.load();
  applyLang(params.get('lang') || save.data.lang || sdk.lang());
  const fontsReady = Promise.all([document.fonts.load('800 32px "Exo 2"'), document.fonts.load('700 24px "Nunito"')]).catch(() => {});
  // экран загрузки ждёт только арт меню и дверей; боссы, задники боёв и риги (~2 МБ) догружаются в фоне сразу после меню
  await Promise.all([loadArt(k => setLoad(50 + (PRELOAD ? 25 : 45) * k)), fontsReady]);
  if (PRELOAD) await preloadAll();
  award(fromSave(save.data), true);   // для сохранений, сделанных до достижений
  audio.setMusic(save.data.music); audio.setSound(save.data.sound);
  setLoad(100);
  if (TIMER_LOOP) setInterval(() => loop(performance.now()), 16); else requestAnimationFrame(loop);
  if (params.has('shot')) { // промо-скриншоты: headless не композитит большой canvas, показываем его копию картинкой
    const snap = document.createElement('img'); snap.style.cssText = 'position:absolute;left:0;top:0;width:720px;height:1280px';
    canvas.after(snap); setInterval(() => { snap.src = canvas.toDataURL(); }, 250);
  }
  // тестовые параметры: ?done=N&screen=levels|pause|lose|final|settings
  if (params.has('done')) { const n = Number(params.get('done')); for (let i = 0; i < n; i++) { save.data.completed[i] = true; save.data.stars[i] = 3; } save.data.unlocked = Math.min(LAST, n); save.data.current = Math.min(LAST, n); }
  if (params.has('skipintro')) for (const k of ['intro0', 'ch0', 'ch1', 'ch2', 'ch3', 'ch4', 'boss0', 'boss1', 'boss2', 'boss3', 'boss4', 'bossTut', ...Object.keys(INTRO), ...Object.keys(ABIL_AT).map(a => 'ab_' + a)]) save.data.seen[k] = true;
  // новичок сразу в первой двери, без меню и нажатий; меню — когда уже понятно, что за игра (пользователь 11-08)
  const firstRun = !save.data.tutorial && !save.data.completed.some(Boolean) && !DEV && !AUTO && !['level', 'screen', 'shot', 'done', 'skipintro'].some(k => params.has(k));
  if (firstRun && !save.data.seen.intro0) await Promise.race([new Promise(r => { const m = new Image(); m.onload = m.onerror = r; m.src = 'img/comic/intro2.jpg'; }), new Promise(r => setTimeout(r, 1500))]);
  if (!firstRun) goMenu();
  sdk.ready();
  if (firstRun) startLevel(0);
  setTimeout(() => { lateLoad().then(() => {   // после боевого арта — комиксы, их ждать не нужно
    for (const f of ['intro2', 'outro1', 'outro2', 'outro3']) new Image().src = `img/comic/${f}.jpg`;
  }); }, 300);
  if (AUTO || params.has('level') || params.has('screen') || params.has('shot')) await lateLoad();
  // двери Фриплея (395 КБ) разбираются заранее, в простое, а не в момент старта первой двери — иначе просадка FPS на старте
  setTimeout(() => (window.requestIdleCallback || (f => setTimeout(f, 200)))(() => import('./endless.js').then(gotFlow).catch(() => {})), 2500);
  setTimeout(() => ui.prepChapBgs(), 1200);
  // карта прогревается сразу после меню (раньше — через 4 с: на телефоне её успевали открыть до прогрева)
  // прогрев карты — в простое, не раньше 1,5 с: на старте он спорил с загрузкой и меню подвисало; нажали «Карту» раньше — прогрев сразу (mapReady)
  ui.warmModals(save.data);   // картинки окна настроек — сразу: их немного, а открыть настройки могут в первую же секунду
  setTimeout(() => (window.requestIdleCallback || (f => setTimeout(f, 50)))(() => { if (scene === 'menu') ui.warmLevels(save.data, flowList); }, { timeout: 4000 }), 1500);   // задники глав для карты — заранее, по одной в простое
  if (AUTO || params.has('level')) startLevel(params.has('level') ? Number(params.get('level')) - 1 : save.data.current);
  const scr = params.get('screen');
  if (scr === 'levels') goLevels();
  else if (scr === 'settings') { goMenu(); ui.settingsModal(save.data); }
  else if (scr === 'final') { goMenu(); ui.finalModal(); }
  else if (scr === 'outro') { goMenu(); outroK = -1; outroNext(); }
  else if (scr === 'pause' || scr === 'lose') {
    if (!game) startLevel(Number(params.get('level') || 1) - 1);
    if (scr === 'pause') document.getElementById('btnPause').click();
    else { game.state = 'lost'; renderer.trayFlash = 2; ui.loseModal(); }
  }
  window.__vt = { get game() { return game; }, save, startLevel, sdk, audio, renderer, get scene() { return scene; } };
}
boot();
