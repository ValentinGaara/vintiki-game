// ui.js — меню и окна на HTML поверх холста
import { ENDLESS_N } from './endless-n.js';
import { t, tl, LANGS, getLang } from './i18n.js';
import { LEVELS } from './levels.js';
import { THEMES, makeDoor } from './scenes.js';

const INK = '#3b2645';
export const ICON = {
  pause: `<svg viewBox="0 0 40 40"><image href="img/ui/i_pause.webp" width="40" height="40"/></svg>`,
  gear: `<svg viewBox="0 0 40 40"><image href="img/ui/i_settings.webp" width="40" height="40"/></svg>`,
  back: `<svg viewBox="0 0 40 40"><image href="img/ui/i_back.webp" width="40" height="40"/></svg>`,
  clock: `<svg viewBox="0 0 40 40" width="40" height="40"><image href="img/ui/i_clock.webp" width="40" height="40"/></svg>`,
  play: `<svg viewBox="0 0 40 40" width="40" height="40"><image href="img/ui/i_play.webp" width="40" height="40"/></svg>`,
  lock: `<svg class="lock" viewBox="0 0 40 40"><image href="img/ui/i_lock.webp" width="40" height="40"/></svg>`,
  ad: `<svg viewBox="0 0 40 40" width="24" height="24"><image href="img/ui/i_ad.webp" width="40" height="40"/></svg>`,
  undo: `<svg viewBox="0 0 40 40"><image href="img/ui/a_undo.webp" width="40" height="40"/></svg>`,
  magnet: `<svg viewBox="0 0 40 40"><image href="img/ui/a_magnet.webp" width="40" height="40"/></svg>`,
  slow: `<svg viewBox="0 0 40 40"><image href="img/ui/a_slow.webp" width="40" height="40"/></svg>`,
  xray: `<svg viewBox="0 0 40 40"><image href="img/ui/a_xray.webp" width="40" height="40"/></svg>`,
  heart: `<svg viewBox="0 0 40 40"><image href="img/ui/i_heart.webp" width="40" height="40"/></svg>`,
  skull: `<svg viewBox="0 0 40 40" width="34" height="34"><image href="img/ui/i_skull.webp" width="40" height="40"/></svg>`,
};

const screens = document.getElementById('screens');
let handler = () => {};
export function setHandler(fn) { handler = fn; }
// стрелки (режимы в меню, Сюжет ⇄ Фриплей на карте) — сразу на касании, а не при отпускании: по видео пользователя палец держали
// ~0,2 с, и отклик шёл только после отпускания — казалось, что тормозит (11-07); их click дальше не обрабатывается
const FAST = new Set(['heroPage', 'mapPage', 'levels']);   // «Карта» — тоже на касании (пользователь: отклик как у магазина)
screens.addEventListener('pointerdown', (e) => {
  const b = e.target.closest('[data-act]');
  if (b && !b.disabled && FAST.has(b.dataset.act) && e.button === 0) { swallow = performance.now() + 800; handler(b.dataset.act, b.dataset.arg, b); }
});
// отпускание того же касания не должно нажать то, что открылось под пальцем (плитку карты)
let swallow = 0;
window.addEventListener('pointerdown', () => { swallow = 0; }, true);   // новое касание — защита снята (иначе быстрый следующий тап, например ✕, проглатывался)
window.addEventListener('click', e => { if (performance.now() < swallow) { swallow = 0; e.stopPropagation(); e.preventDefault(); } }, true);
screens.addEventListener('click', (e) => {
  const b = e.target.closest('[data-act]');
  if (b && FAST.has(b.dataset.act)) return;
  if (b && !b.disabled && b.dataset.act === 'lpage') flipPage(b);
  if (b && !b.disabled) handler(b.dataset.act, b.dataset.arg, b);
});
// ползунки громкости: input — пока тянешь, change — отпустил (сохранить)
for (const ev of ['input', 'change']) screens.addEventListener(ev, (e) => {
  const r = e.target.closest('input[data-vol]');
  if (!r) return;
  r.closest('.vol').style.setProperty('--p', r.value + '%');
  handler(ev === 'input' ? 'vol' : 'volDone', r.dataset.vol, r);
});

// карта (#levels) — постоянный слой: строится один раз и держится отрисованной под меню (класс park), открытие — смена прозрачности,
// как окно магазина; на телефоне пересборка и растеризация карты при каждом входе давала задержку (пользователь 11-07). В игре — sleep
const mapEl = () => screens.querySelector(':scope > #levels');
function clearBut(keep) { for (const c of [...screens.children]) if (c !== keep) c.remove(); }   // не через innerHTML: отцепленная карта теряет отрисовку
export function showScreen(id, html) {
  document.getElementById('loading')?.classList.remove('show');
  const lv = mapEl(); clearBut(lv);
  if (lv) { lv.classList.add('park'); lv.classList.toggle('sleep', id !== 'menu'); }
  screens.insertAdjacentHTML('beforeend', `<div id="${id}" class="screen show">${html}</div>`);
}
export function clearScreens() { const lv = mapEl(); clearBut(lv); if (lv) lv.classList.add('park', 'sleep'); document.getElementById('loading')?.classList.remove('show'); }
export function modal(html, cls = '') {
  closeModal();
  const m = document.createElement('div');
  m.className = 'modal ' + cls;
  m.innerHTML = html;
  screens.appendChild(m);
  return m;
}
export function closeModal() { screens.querySelectorAll('.modal').forEach(m => m.remove()); }
export function hasModal() { return !!screens.querySelector('.modal'); }

let toastT = 0;
export function toast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg; el.classList.remove('lore'); el.classList.add('show');
  clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('show'), 1800);
}
let tipT = 0, placer = () => '';
export function setTipPlacer(fn) { placer = fn; }
// placer: число — верх плашки; { y, side } — узкая плашка сбоку (обучение отбитию); null — место по умолчанию
function place(el) {
  el.style.top = ''; el.classList.remove('side', 'left');
  const y = placer(el.offsetHeight);
  if (y && typeof y === 'object') { el.classList.toggle('side', !!y.side); el.classList.toggle('left', !!y.left); el.style.top = y.y + 'px'; }
  else if (y != null) el.style.top = y + 'px';
}
// ?notips — скриншоты уровней без подсказок
import { params as URLP } from './params.js';
const NOTIPS = URLP.has('notips');
export function tip(msg, ms = 3500) {
  if (NOTIPS) return;
  const el = document.getElementById('tip');
  el.textContent = msg; el.classList.remove('lore', 'passive'); place(el); el.classList.add('show');
  clearTimeout(tipT); tipT = setTimeout(() => el.classList.remove('show'), ms);
}
// подсказка обучения (раньше — реплика Искры; пользователь попросил просто подсказки)
export function say(msg, ms = 3500, passive = false) {
  if (NOTIPS) return;
  const el = document.getElementById('tip');
  el.textContent = msg; el.classList.remove('lore'); el.classList.toggle('passive', passive); place(el); el.classList.add('show');
  clearTimeout(tipT); tipT = setTimeout(() => el.classList.remove('show'), ms);
}
export function hideTip() { document.getElementById('tip').classList.remove('show'); }

// иконки game-icons.net (img/icons, CC BY 3.0) — маской, цвет берут из currentColor
// значки-маски game-icons; у кого есть рисованная замена (img/ui/i_*.webp) — картинка как есть, без перекраски
const GI_PIC = { 'trophy-cup': 'trophy', 'gear-hammer': 'workshop', 'position-marker': 'map', 'crossed-swords': 'swords', speaker: 'sound', 'musical-notes': 'music', infinity: 'infinity', padlock: 'lock', cog: 'settings' };
export const gi = (n, cls = '') => GI_PIC[n] ? `<i class="gi pic ${cls}" style="--gi:url(img/ui/i_${GI_PIC[n]}.webp)"></i>` : `<i class="gi ${cls}" style="--gi:url(img/icons/${n}.svg)"></i>`;
// узор главы на плитках карты: трубы, завод, снег, ток, часы
const CH_DECO = ['screw', 'robot-grab', 'snowflake-2', 'power-lightning', 'clockwork'];
// часовые узоры фона меню и настроек (идея — фон 5-й главы): циферблаты и шестерни медленно вращаются
const clockDeco = () => `<div class="clockdeco" aria-hidden="true"><b class="cd1"></b><b class="cd2"></b>${gi('gears', 'cd3')}${gi('clockwork', 'cd4')}</div>`;

const coins = (n) => `<div class="coins"><b class="coin"></b><span class="cval">${n}</span></div>`;
// длинное название (переводы) — шрифт мельче, чтобы не вылезало за кадр и не наезжало на кнопки
function fitText(el, maxW, min = 20) {
  if (!el) return;
  el.style.fontSize = ''; el.style.whiteSpace = 'nowrap';
  // сразу нужный размер по пропорции, а не шагами по 2 px: каждый шаг — перерасчёт раскладки всего экрана (на карте ~100 мс на телефоне)
  const fs = parseFloat(getComputedStyle(el).fontSize), w = el.offsetWidth;
  if (w <= maxW) return;
  let f = Math.max(min, Math.floor(fs * maxW / w));
  el.style.fontSize = f + 'px';
  if (el.offsetWidth > maxW && f > min) el.style.fontSize = Math.max(min, f - 2) + 'px';
}
function fitTitles() {
  const go = () => {
    fitText(document.querySelector('#menu .logo .l1'), 660);
    fitText(document.querySelector('#menu .logo .l2'), 600);
    document.querySelectorAll('#levels .tb-title').forEach(e => fitText(e, 350));
    // «Карта» / «Мастерская» в меню: поле 322 − поля 72 − иконка 46 − зазор 10 = 194, запас от заклёпки → 184 (длинное слово налезало на заклёпку)
    // обе кнопки — одним размером (по меньшей), иначе «Карта» крупнее «Мастерской» рядом
    const lbs = [...document.querySelectorAll('#menu .row .btn .lb')];
    lbs.forEach(e => fitText(e, 184));
    const fsMin = Math.min(...lbs.map(e => parseFloat(getComputedStyle(e).fontSize)));
    lbs.forEach(e => { e.style.fontSize = fsMin + 'px'; });   // оба заголовка (Сюжет и Фриплей) подогнаны заранее
  };
  go(); if (document.fonts && document.fonts.ready) document.fonts.ready.then(go);
}
const logo = () => `<div class="logo"><span class="l1">${t('title')}</span><span class="l2">${t('subtitle')}</span></div>`;
const starRow = (n, cls = '') => `<div class="stars ${cls}">${[0, 1, 2].map(i => `<i class="${i < n ? 'on' : ''}">★</i>`).join('')}</div>`;

// звёзды главы: сколько собрано из возможных (для перфекционистов — на карте рядом с названием главы)
export const chStars = (d, ch) => LEVELS.reduce((a, L, i) => a + (L.ch === ch ? d.stars[i] : 0), 0);

// начат ли режим: для кнопки «Продолжить» / «Начать» (#109, #116)
const storyBegun = d => d.current > 0 || !!d.completed[0];
const flowBegun = E => ((E && E.done) || []).length > 0 || ((E && E.k) | 0) > 0;
// главный экран: картинка режима листается стрелками — сюжет, Поток, Босс-раш (#119); на картинке — название, номер и «Продолжить» (#115)
let heroAt = 0;
export function heroAtMode(act) { heroAt = { story: 0, endless: 1, rush: 2 }[act] ?? 0; }   // какую картинку показать при следующем открытии меню
// «Играть» на картинке запускает выбранный режим; Босс-раш до прохождения — кнопка неактивна
// начатый сюжет или Фриплей — «Продолжить», Босс-раш всегда с первого боя — «Играть»
const heroPlay = (act, go) => {
  const b = document.querySelector('#menu .hplay'); if (!b) return;
  b.dataset.act = act || ''; b.disabled = !act; b.innerHTML = ICON.play + `<span>${t(go ? 'continueGo' : 'play')}</span>`;
  // длинное слово («Продолжить», переводы) — шрифт мельче, чтобы не налезало на заклёпки
  b.style.fontSize = ''; const sp = b.lastChild;
  // в один шаг по пропорции (шагами по 2 px каждый шаг пересчитывал раскладку меню — пролаг при возврате в меню)
  const fs = parseFloat(getComputedStyle(b).fontSize), room = b.clientWidth - 150, w = sp.offsetWidth;
  if (w > room || b.scrollWidth > b.clientWidth + 1) b.style.fontSize = Math.max(28, Math.floor(fs * Math.min(room / w, b.clientWidth / b.scrollWidth))) + 'px';
};
export function heroPage(dir) {
  const s = document.querySelectorAll('#menu .hero .slide');
  if (!s.length) return;
  heroAt = (heroAt + dir + s.length) % s.length;
  s.forEach((e, k) => { e.classList.toggle('on', k === heroAt); e.dataset.pos = heroPos(k, s.length); });
  heroPlay(s[heroAt].dataset.mode, s[heroAt].dataset.go === '1');
}
// карусель режимов: центр и две карточки по краям; листается свайпом, тап по боковой выбирает её
const heroPos = (k, n) => ['c', 'r', 'l'][(k - heroAt + n) % n];
function heroSwipe() {
  const box = document.querySelector('#menu .hero'); if (!box) return;
  let start = null, dx = 0;
  const end = e => {
    if (!start) return;
    const side = start.side, moved = Math.abs(dx) > 14, far = Math.abs(dx) > 56;
    start = null; dx = 0; box.classList.remove('drag'); box.style.removeProperty('--dx');
    if (e.type === 'pointercancel') return;
    if (far) heroPage(e.dx < 0 ? 1 : -1); else if (!moved && side) heroPage(side === 'l' ? -1 : 1);
  };
  box.addEventListener('pointerdown', e => {
    if (e.target.closest('.hplay')) return;
    const r = box.getBoundingClientRect();
    start = { x: e.clientX, k: box.offsetWidth / r.width, id: e.pointerId, side: e.target.closest('.slide')?.dataset.pos };
    if (start.side === 'c') start.side = '';
  });
  box.addEventListener('pointermove', e => {
    if (!start || e.pointerId !== start.id) return;
    dx = (e.clientX - start.x) * start.k;
    if (Math.abs(dx) < 14) return;
    if (!box.classList.contains('drag')) { box.classList.add('drag'); box.setPointerCapture(e.pointerId); }
    box.style.setProperty('--dx', Math.max(-300, Math.min(300, dx)) + 'px');
  });
  const up = e => { e.dx = dx; end(e); };
  box.addEventListener('pointerup', up); box.addEventListener('pointercancel', up);
}
export function menuScreen(d, heroURL) {
  const idx = d.current, ch = LEVELS[idx].ch, E = d.endless || {}, open = d.completed.every(Boolean) || DEV;
  const slides = [
    // tag — ленточка внизу карточки: сюжет — новичкам, Босс-раш — после сюжета (пользователь 11-17)
    { img: heroURL, name: t('storyMode'), badge: `${t('chapter', { n: ch + 1 })} · ${t('level', { n: idx + 1 })}`, act: 'story', go: storyBegun(d), tag: d.completed.every(Boolean) ? '' : t('tagNew'), tagCls: 'new' },
    { img: 'img/mode_flow.webp', name: t('endless'), badge: t('freeSub', { k: (E.done || []).length, n: ENDLESS_N }), act: 'endless', go: flowBegun(E) },
    { cls: 'srush', img: 'img/mode_rush.webp', name: t('bossRush'), badge: t('bossRushSub2'), act: open ? 'rush' : '', go: false, tag: open ? '' : t('tagAfterStory') },
  ];
  const slide = (s, k) => `<div class="slide ${s.cls || ''}${k === heroAt ? ' on' : ''}${s.act ? '' : ' off'}" data-pos="${heroPos(k, slides.length)}" data-mode="${s.act}" data-go="${s.go ? 1 : 0}"><img draggable="false" src="${s.img}">
      <div class="ch-name">${s.name}<div class="lvl-badge">${s.badge}</div>${s.tag ? `<div class="mtag ${s.tagCls || 'after'}">${s.tag}</div>` : ''}</div>
      ${s.act ? '' : gi('padlock', 'hlock')}</div>`;   // «Откроется после сюжета» — под плашкой, внизу её закрывала кнопка «Играть» (пользователь 11-28)
  showScreen('menu', `
    ${clockDeco()}
    ${coins(d.coins).replace('class="coins"', 'class="coins" data-act="shop" role="button"')}
    <button class="icon-btn gear" data-act="settings" aria-label="settings">${gi('cog')}</button>
    <button class="icon-btn trophy" data-act="ach" aria-label="achievements">${gi('trophy-cup')}${Object.keys(d.ach || {}).length ? `<i>${Object.keys(d.ach).length}</i>` : ''}</button>
    ${logo()}
    <div class="hero-wrap"><div class="hero">${slides.map(slide).join('')}<button class="btn green play hplay" data-act="${slides[heroAt].act}"${slides[heroAt].act ? '' : ' disabled'}>${ICON.play}${t(slides[heroAt].go ? 'continueGo' : 'play')}</button></div></div>
    <div class="row"><button class="btn blue" data-act="levels">${gi('position-marker')}<span class="lb">${t('levels')}</span></button><button class="btn blue${shopNew ? ' has-new' : ''}" data-act="shop" data-new="${t('newUp')}">${gi('gear-hammer')}<span class="lb">${t('shop')}</span></button></div>
  `);
  heroPlay(slides[heroAt].act, slides[heroAt].go);
  heroSwipe();
  fitTitles();
}

// «Играть» (#86): сюжет (крупно, рекомендуем), свободный режим (пройдено N из M, общее время), босс-раш после сюжета
const hms = s => { s = s | 0; const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, c = String(s % 60).padStart(2, '0'); return h ? `${h}:${String(m).padStart(2, '0')}:${c}` : `${m}:${c}`; };
export function modeModal(d) {
  const open = d.completed.every(Boolean) || DEV, idx = d.current, E = d.endless || {};
  const free = `<small>${t('freeSub', { k: (E.done || []).length, n: ENDLESS_N })}</small>`;   // сразу, без первого захода в режим
  const goTag = `<span class="btn green go">${ICON.play}${t('continueGo')}</span>`;   // вся карточка — кнопка, это её «лицо» (#115, #116)
  modal(`<div class="panel trials modes">${xclose('closeModal')}<h2>${t('modeTitle')}</h2>
    <button class="tcard storyc" data-act="story"><img class="bg" src="img/portal${LEVELS[idx].ch}.webp"><b>${t('storyMode')}</b><small>${t('chapter', { n: LEVELS[idx].ch + 1 })} · ${t('level', { n: idx + 1 })}</small>${storyBegun(d) ? goTag : `<small class="rec">${t('storySub')}</small>`}</button>
    <button class="tcard flowc" data-act="endless"><img class="bg" src="img/mode_flow.webp"><b>${t('endless')}</b>${free}${E.time ? `<small>${t('freeTime', { t: hms(E.time) })}</small>` : ''}${flowBegun(E) ? goTag : ''}</button>
    <button class="tcard rushc${open ? '' : ' off'}" ${open ? 'data-act="rush"' : 'disabled'}><img class="bg" src="img/mode_rush.webp"><b>${t('bossRush')}</b><small>${t(open ? 'bossRushSub2' : 'bossRushLock')}</small></button></div>`);
}
// Испытания: кнопка всегда в меню, босс-раш открывается после прохождения игры, бесконечный режим открыт сразу
export function trialsModal(d) {
  const open = d.completed.every(Boolean) || DEV;
  const bosses = [3, 1, 4, 0, 2].map(c => `<img src="img/boss${c}.webp">`).join('');
  modal(`<div class="panel trials">${xclose('closeModal')}<h2>${t('trials')}</h2>
    <button class="tcard rushc${open ? '' : ' off'}" ${open ? 'data-act="rush"' : 'disabled'}><span class="tbosses">${bosses}</span><b>${t('bossRush')}</b><small>${t(open ? 'bossRushSub' : 'bossRushLock')}</small></button>
    <button class="tcard" data-act="endless"><img class="bg" src="img/door2.webp">${gi('infinity', 'ti')}<b>${t('endless')}</b><small>${t('endlessSub')}</small></button></div>`);
}
// Босс-раш: между боями (next), поражение (lose), финал (win). k — сколько боссов повержено
export function rushModal(kind, k, n, hearts = 0, max = 0) {
  const T = { next: ['rushNextTitle', 'rushNextText'], lose: ['rushLoseTitle', 'rushLoseText'], win: ['rushWinTitle', 'rushWinText'] }[kind];
  const hs = kind === 'next' ? `<div class="rush-h">${Array.from({ length: max }, (_, i) => `<i class="${i < hearts ? '' : 'off'}">${ICON.heart}</i>`).join('')}</div>` : '';
  const btns = kind === 'next' ? `<button class="btn green" data-act="rushNext">${t('rushGo')}</button>`
    : kind === 'lose' ? `${noAd ? '' : `<button class="btn green" data-act="continue">${ICON.ad}${t('continueBoss')}</button>`}<button class="btn yellow" data-act="rushAgain">${t('restart')}</button><button class="btn blue" data-act="menu">${t('menu')}</button>`
    : `<button class="btn yellow" data-act="rushAgain">${t('rushAgain')}</button><button class="btn green" data-act="menu">${t('menu')}</button>`;
  modal(`<div class="panel rush"><img class="rush-boss${kind === 'win' ? ' dead' : ''}" src="img/boss${Math.min(k, n - 1)}.webp"><h2>${t(T[0])}</h2><p>${t(T[1], { k, n })}</p>${hs}${btns}</div>`);
}

// ?dev=1 — кнопка «⚔ сразу бой» на плитке босса (проверять бои, не проходя дверь)
const DEV = URLP.has('dev');
// задник двери главы — фон её карточки на карте (#77); рисуется один раз и кэшируется
// готовится заранее, в простое после меню (prepChapBgs), картинкой blob: — раньше 5 дверей 660×880 и toDataURL JPEG прямо
// при открытии карты давали на телефоне фриз; не готова — карточка без задника, задник встанет, когда дорисуется
const chapBgs = [], chapImgs = [];
const chapBg = c => chapBgs[c] || '';
let chapP = null;
export function prepChapBgs() {
  if (chapP) return chapP;
  let c = 0, done;
  chapP = new Promise(r => { done = r; });
  const idle = window.requestIdleCallback || (f => setTimeout(f, 60));
  const next = () => {
    if (c >= 5) { done(); return; }
    const k = c++, cv = makeDoor(k, 420, 560);
    if (!cv || !cv.toBlob) { idle(next); return; }
    cv.toBlob(b => {
      if (b) { chapBgs[k] = URL.createObjectURL(b); const im = new Image(); im.src = chapBgs[k]; im.decode?.().catch(() => {}); chapImgs.push(im);   // декодировать заранее, не при первом показе карты
        const el = document.querySelector(`#levels .chap.c${k}`); if (el) el.style.setProperty('--cbg', `url(${chapBgs[k]})`); }
      idle(next);
    }, 'image/jpeg', 0.8);
  };
  idle(next);
  return chapP;
}
// в ряду главы до PAGE плиток; если уровней больше — страницы и стрелки ‹ › по бокам (#70)
const PAGE = 5;
function flipPage(b) {
  const w = b.closest('.lwrap'), rows = w.querySelectorAll('.lrow'), dir = +b.dataset.arg;
  const cur = [...rows].findIndex(r => !r.hidden), nx = Math.max(0, Math.min(rows.length - 1, cur + dir));
  rows.forEach((r, k) => { r.hidden = k !== nx; });
  w.querySelector('.lpg.prev').disabled = nx === 0;
  w.querySelector('.lpg.next').disabled = nx === rows.length - 1;
}
export function levelsScreen(d, flow = null) {
  let html = '';
  for (let c = 0; c < 5; c++) {
    const tiles = [];
    LEVELS.forEach((L, i) => {
      if (L.ch !== c) return;
      const done = d.completed[i], open = i <= d.unlocked;
      const inner = (L.boss ? `<span class="num">${i + 1}</span><i class="skull">${ICON.skull}</i><i class="bring"></i>` : `<span class="num">${i + 1}</span>`) + (L.boss && DEV ? `<b class="devboss" data-act="devboss" data-arg="${i}">⚔</b>` : '')
        + (DEV ? `<b class="devfresh" data-act="devfresh" data-arg="${i}">▶</b>` : '');
      if (open) tiles.push({ i, h: `<button class="ltile ${done ? 'done' : 'next'} ${L.boss ? 'boss' : ''}" data-act="level" data-arg="${i}">${inner}${done ? starRow(d.stars[i], 'sm') : ''}</button>` });
      else tiles.push({ i, h: `<div class="ltile locked ${L.boss ? 'boss' : ''}">${inner}${gi('padlock', 'lock')}</div>` });
    });
    const n = tiles.length, pages = Math.ceil(n / PAGE);
    // открыта страница с текущим уровнем (у пройденной главы — последняя, у закрытой — первая)
    const at = tiles.findIndex(x => x.i >= d.unlocked), cur = at < 0 ? pages - 1 : Math.floor(at / PAGE);
    let rows = '';
    for (let p = 0; p < pages; p++) rows += `<div class="lrow"${p !== cur ? ' hidden' : ''} style="grid-template-columns:repeat(${Math.min(n, PAGE)},1fr)">${tiles.slice(p * PAGE, p * PAGE + PAGE).map(x => x.h).join('')}</div>`;
    const body = pages > 1 ? `<div class="lwrap paged"><button class="lpg prev" data-act="lpage" data-arg="-1"${cur === 0 ? ' disabled' : ''}>${ICON.back}</button>${rows}<button class="lpg next" data-act="lpage" data-arg="1"${cur === pages - 1 ? ' disabled' : ''}>${ICON.back}</button></div>` : `<div class="lwrap">${rows}</div>`;
    html += `<div class="chap c${c}" style="--g:${THEMES[c].glow}${chapBg(c) ? `;--cbg:url(${chapBg(c)})` : ''}"><div class="chap-t">${gi(CH_DECO[c], 'chi')}<span class="chn">${t('chapter', { n: c + 1 })}: ${tl('chapters', c)}</span>${c <= LEVELS[d.unlocked].ch ? `<span class="chs ${chStars(d, c) === n * 3 ? 'full' : ''}">★ ${chStars(d, c)}/${n * 3}</span>` : ''}</div>${body}</div>`;
  }
  // вторая страница — двери Потока иконками (#118); flow — [{n, ch}] из endless.js, пока не загружен — только номера
  const E = d.endless || {};
  const ftiles = flowGrid(d, flow);
  const fStars = Object.values(E.stars || {}).reduce((a, v) => a + (v | 0), 0);
  const fmap = `<div class="fmap"><div class="chap fchap"><div class="chap-t">${gi('infinity', 'chi')}<span class="chn">${t('endless')}</span><span class="chs ${fStars === ENDLESS_N * 3 ? 'full' : ''}">★ ${fStars}/${ENDLESS_N * 3}</span></div><div class="fgrid">${ftiles}</div></div></div>`;
  putLevels(d, flow, `<div class="topbar"><button class="icon-btn mapsw prev" data-act="mapPage" data-arg="-1" aria-label="prev"${mapAt ? '' : ' disabled'}>${ICON.back}</button><button class="icon-btn mapsw next" data-act="mapPage" data-arg="1" aria-label="next"${mapAt ? ' disabled' : ''}>${ICON.back}</button><span class="tb-title${mapAt ? ' off' : ''}">${t('storyMode')}</span><span class="tb-title${mapAt ? '' : ' off'}">${t('endless')}</span>${xclose('menu').replace('class="xclose"', 'class="xclose mapx"')}</div><div class="lmap${mapAt ? ' off' : ''}">${html}</div>${fmap.replace('class="fmap"', `class="fmap${mapAt ? '' : ' off'}"`)}`);
}
// плитки дверей Фриплея на карте; flow — [{n, ch}] из endless.js, пока не загружен — только номера
export function flowGrid(d, flow) {
  const E = d.endless || {}, done = new Set(E.done || []);
  return Array.from({ length: ENDLESS_N }, (_, i) => {
    // одинаковые плитки в стиле сюжетных, глава — только цветом обводки; открыты пройденные и текущая, остальные — под замком
    const D = flow && flow[i], ok = D && done.has(D.n), cur = i === ((E.k | 0) % ENDLESS_N), open = ok || i <= cur;
    const st = '', inner = `<span class="num">${i + 1}</span>`;   // без цвета главы у обводки — все плитки одинаковые (пользователь 11-07)
    return open ? `<button class="fdoor${ok ? ' done' : ''}${cur ? ' cur' : ''}" data-act="flowDoor" data-arg="${i}"${st}>${inner}${ok ? ((E.stars || {})[D.n] ? starRow(E.stars[D.n], 'sm') : `<i class="fok">✓</i>`) : ''}</button>`
      : `<div class="fdoor locked"${st}>${inner}${gi('padlock', 'lock')}</div>`;
  }).join('');
}
// карта в постоянный слой: пересобирается, только если изменился прогресс (подпись); park — спрятана под меню, но отрисована
let warmTo = false;
const pinned = new Map();   // url → Image: картинки карты держатся декодированными
function putLevels(d, flow, h) {
  document.getElementById('loading')?.classList.remove('show');
  const E = d.endless || {};
  const sig = JSON.stringify([d.completed, d.stars, d.unlocked, E.k, E.done, E.stars, getLang()]);   // mapAt не входит: стрелки сами переключают страницы в готовой карте
  let lv = mapEl();
  if (!lv) { lv = document.createElement('div'); lv.id = 'levels'; lv.className = 'screen show park'; screens.prepend(lv); }
  const fresh = lv.dataset.sig !== sig;
  if (fresh) { lv.innerHTML = h; lv.dataset.sig = sig; }
  lv.classList.remove('sleep');
  if (!warmTo) { clearBut(lv); lv.classList.remove('park'); }
  if (fresh) fitTitles();
}
// все картинки элемента и его потомков: фоны, маски, рамки, <img>
// Раньше — getComputedStyle каждого элемента и его ::before/::after: синхронный пересчёт стилей всей карты, на слабом телефоне
// ~0,3–0,5 с зависания на старте (и кнопка «Карта» ждала этот прогрев). Теперь: все картинки из таблиц стилей (один проход по правилам,
// без пересчёта) + url() из атрибутов style + <img>. Картинок в CSS немного (~0,3 МБ), держать их все в памяти не страшно.
let cssUrlsC = null;
const URL_RE = /url\(\s*['"]?([^'")]+)['"]?\s*\)/g, IMG_RE = /\.(webp|png|jpe?g|svg|gif)(\?|#|$)/i;
function cssUrls() {
  if (cssUrlsC) return cssUrlsC;
  cssUrlsC = new Set();
  const walk = (rules, base) => { for (const r of rules) {
    if (r.cssRules) walk(r.cssRules, base);
    if (r.style) for (const m of r.cssText.matchAll(URL_RE)) if (!m[1].startsWith('data:') && IMG_RE.test(m[1])) cssUrlsC.add(new URL(m[1], base).href);
  } };
  for (const sh of document.styleSheets) { let rules; try { rules = sh.cssRules; } catch (e) { continue; } walk(rules, sh.href || location.href); }
  return cssUrlsC;
}
function pageUrls(root) {
  const urls = new Set(cssUrls());
  for (const el of [root, ...root.querySelectorAll('[style]')]) { const st = el.getAttribute && el.getAttribute('style'); if (st) for (const m of st.matchAll(URL_RE)) if (!m[1].startsWith('data:')) urls.add(new URL(m[1], location.href).href); }
  for (const el of root.querySelectorAll('img')) urls.add(el.src);
  for (const el of root.querySelectorAll('image')) { const h = el.getAttribute('href'); if (h) urls.add(new URL(h, location.href).href); }
  return urls;
}
// прогрев окон (пользователь 11-10: на телефоне настройки открывались с фризом и картинки появлялись не сразу):
// окно строится невидимым, его картинки грузятся, декодируются и держатся в памяти
let warmM = false;
export function warmModals(d) {
  if (warmM) return; warmM = true;
  const m = document.createElement('div');
  m.className = 'modal'; m.style.cssText = 'visibility:hidden;pointer-events:none;animation:none';
  m.innerHTML = settingsHtml(d) + loseHtml(undefined, undefined, ICON.ad) + loseHtml(undefined, t('continueFree'), '⟲', undefined, true);
  screens.appendChild(m);
  const urls = pageUrls(m);
  m.remove();
  for (const u of urls) if (!pinned.has(u)) { const im = new Image(); im.src = u; pinned.set(u, im); im.decode && im.decode().catch(() => {}); }
}
// прогрев: карта строится заранее под меню (park), её картинки грузятся, декодируются и держатся в памяти
let warmP = null;
export function warmLevels(d, flow) {
  if (warmP) return warmP;
  warmTo = true;
  try { levelsScreen(d, flow); } finally { warmTo = false; }
  const lv = mapEl(); if (!lv) return Promise.resolve();
  const urls = pageUrls(lv);
  for (const u of urls) if (!pinned.has(u)) { const im = new Image(); im.src = u; pinned.set(u, im); }
  return (warmP = Promise.all([...pinned.values()].map(im => (im.decode ? im.decode() : Promise.resolve()).catch(() => {}))));
}
// карта показывается целиком сразу, как окно: пока её картинки не загружены и не декодированы, остаётся меню (не дольше 2 с)
export function mapReady(d, flow) { return Promise.race([Promise.all([warmLevels(d, flow), prepChapBgs()]), new Promise(r => setTimeout(r, 2000))]); }
// карта: стрелки ← → слева вверху листают Сюжет ⇄ Фриплей, справа — закрыть (#118)
let mapAt = 0;
export function mapPage(dir = 1) {
  const nx = Math.max(0, Math.min(1, mapAt + dir));
  if (nx === mapAt) return;
  mapAt = nx;
  const s = document.getElementById('levels') || document;
  s.querySelector('.lmap').classList.toggle('off', !!mapAt); s.querySelector('.fmap').classList.toggle('off', !mapAt);   // обе страницы отрисованы — переключение прозрачностью
  s.querySelectorAll('.tb-title').forEach((e, k) => e.classList.toggle('off', k !== mapAt));   // без подгонки текста — без пересчёта раскладки
  s.querySelector('.mapsw.prev').disabled = !mapAt; s.querySelector('.mapsw.next').disabled = !!mapAt;
}

const slider = (key, icon, v) => {
  const p = Math.round(v * 100);
  return `<label class="vol" style="--p:${p}%"><span class="vol-t">${icon} ${t(key)}</span><input type="range" min="0" max="100" step="5" value="${p}" data-vol="${key}"></label>`;
};
const toggles = (d) => slider('music', gi('musical-notes'), d.music) + slider('sound', gi('speaker'), d.sound);

export function settingsModal(d) { modal(settingsHtml(d)); }
// окно настроек целиком строкой — его же строим невидимым для прогрева картинок (warmModals)
function settingsHtml(d) {
  return `<div class="panel settings">${clockDeco()}<h2>${gi('cog', 'h2i')}${t('settings')}</h2>${toggles(d)}${LANGS.length < 2 ? '' : `<button class="btn ghost small langbtn" data-act="langAsk">${gi('globe', 'h2i')} ${t('language')}: ${LANGS.find(l => l[0] === getLang())[1]}</button>`}
    <button class="btn" data-act="closeModal"><span class="cl-t">${t('close')}</span></button>
    <button class="btn yellow small" data-act="resetAsk">${t('resetBtn')}</button>
    <p class="credits">${t('credits')}</p></div>`;
}
export function langModal() {
  modal(`<div class="panel settings">${clockDeco()}<h2>${gi('globe', 'h2i')}${t('language')}</h2><div class="langs">${LANGS.map(([c, n]) =>
    `<button class="btn small ${c === getLang() ? 'green' : 'ghost'}" data-act="lang" data-arg="${c}" lang="${c}">${n}</button>`).join('')}</div>
    <button class="btn" data-act="settings">${t('close')}</button></div>`);
}
export function resetModal() {
  modal(`<div class="panel"><h2>${t('resetTitle')}</h2><p>${t('resetText')}</p>
    <button class="btn yellow" data-act="resetYes">${t('resetYes')}</button>
    <button class="btn" data-act="settings">${t('resetNo')}</button></div>`);
}
export function pauseModal(d) {
  modal(`<div class="panel"><h2>${t('pause')}</h2>${toggles(d)}
    <button class="btn green" data-act="resume">${t('resume')}</button>
    <button class="btn yellow" data-act="restart">${t('restart')}</button>
    <button class="btn blue" data-act="menu">${t('menu')}</button></div>`);
}
// Сюжет: карточка главы или босса
export function storyModal(title, text, imgURL, act = 'closeStory') {
  modal(`<div class="panel story">${imgURL ? `<img class="story-img" src="${imgURL}">` : ''}<h2>${title}</h2><p>${text}</p>
    <button class="btn green" data-act="${act}">${t('go')}</button></div>`);
}
// Вступление-комикс: крупный кадр и одна строчка, точки — сколько кадров
export function comicModal(imgURL, text, k, n, act = 'closeStory', auto = 0) {
  const dots = Array.from({ length: n }, (_, i) => `<i class="${i === k ? 'on' : ''}"></i>`).join('');
  modal(`<div class="panel comic"${auto ? ` data-act="${act}"` : ''}><img class="comic-img" src="${imgURL}"><p>${text}</p>${auto ? `<div class="cbar"><i style="animation-duration:${auto}ms"></i></div>` : `<div class="cdots">${dots}</div>`}
    <button class="btn green" data-act="${act}">${k + 1 < n ? t('next') : t('go')}</button></div>`, 'comic');
}
// Обучение: новый винтик или способность. icon — dataURL картинки винтика или SVG
export function introModal(title, text, iconHTML, act = 'closeStory') {
  modal(`<div class="panel intro"><div class="intro-ico">${iconHTML}</div><h2>${title}</h2><p>${text}</p>
    <button class="btn" data-act="${act}">${t('got')}</button></div>`);
}
// x2 — награда уже удвоена (окно открыто заново после магазина): кнопки удвоения нет, сумма двойная
export function winModal(boss, stars, reward, secs = 0, x2 = false, bonus = 0, { early = false, next = null, gift = 0 } = {}) {
  const time = Math.floor(secs / 60) + ':' + String(secs % 60).padStart(2, '0');
  modal(`<div class="win-name">${boss ? t('bossWin') : t('winTitle')}</div><div class="panel"><h2>${starRow(stars, 'big')}</h2>
    <div class="win-info">${boss ? '' : `<div class="win-time">${ICON.clock}${t('winTime', { t: time })}</div>`}
    <div class="reward"><b class="coin"></b><span class="rv">+${(x2 ? reward * 2 : reward) + gift}</span>${early || x2 || noAd ? '' : `<button class="btn yellow x2b" data-act="x2">${t('x2')}<i class="adb">${ICON.ad}</i></button>`}</div></div>
    ${bonus ? `<div class="win-new">${t('endlessNew', { n: x2 ? bonus * 2 : bonus })}</div>` : ''}
    ${next ? `<div class="win-next"><small>${t('nextUp')}</small><b>${next.title}</b></div>` : ''}
    <div class="win-btns"><button class="btn green" data-act="next">${t('next')}</button></div>
    <button class="btn blue win-shop pulse" data-act="winShop">${gi('gear-hammer')} ${t('shop')}</button></div>`, 'win');
  // 11-17 (пользователь): подарок за первого босса — в одну сумму с наградой; ×2 — маленькая у денег, «Дальше» — крупно по центру, магазин мигает
}
export function loseModal(text = t('loseText'), cont = t('continueAd'), rewind = null, title = t('loseTitle'), free = false, skip = false) { modal(loseHtml(text, cont, rewind, title, free, skip)); }
// окно поражения строкой — его же прогреваем заранее (warmModals): картинки кнопок грузились в момент проигрыша, окно появлялось не сразу
// площадка без рекламы за награду: кнопки «за рекламу» не показываем
let noAd = false;
export function setNoAd(v) { noAd = !!v; }
function loseHtml(text = t('loseText'), cont = t('continueAd'), rewind = null, title = t('loseTitle'), free = false, skip = false) {
  if (noAd && !free) cont = null;
  if (noAd && rewind === ICON.ad) rewind = null;
  return (`<div class="panel"><h2>${title}</h2><p>${text}</p>
    ${rewind ? `<button class="btn violet" data-act="rewind">${ICON.undo}${t('rewindBtn')}<em class="price">${rewind}</em></button>` : ''}
    ${cont ? `<button class="btn green" data-act="continue">${free ? '' : ICON.ad}${cont}</button>` : ''}
    <button class="btn yellow" data-act="restart">${t('restart')}</button>
    ${skip === 'free' || (skip && !noAd) ? `<button class="btn blue" data-act="skipBoss">${skip === 'free' ? '' : ICON.ad}${t('skipBoss')}</button>` : ''}</div>`);
}
// красный крестик закрытия — закреплён в правом верхнем углу окна (прокручивается только список)
const xclose = (act) => `<button class="xclose" data-act="${act}" aria-label="${t('close')}"><img src="img/ui/i_close.webp" alt=""></button>`;
// Магазин (Мастерская Искры): карточки улучшений с уровнями и ценой
// tut — обучение Мастерской: доступно только улучшение tut.only, остальные притушены, «Закрыть» скрыта до покупки
// иконки улучшений Мастерской — рисованные SVG (эмодзи на части устройств были пустыми квадратами)
// боевые способности героя (кнопки в бою и улучшения в Магазине)
const FA_ICON = {
  shield: `<svg viewBox="0 0 48 48"><image href="img/ui/a_shield.webp" width="48" height="48"/></svg>`,
  super: `<svg viewBox="0 0 48 48"><image href="img/ui/a_super.webp" width="48" height="48"/></svg>`,
};
export { FA_ICON };
export const UP_ICON = {
  ...FA_ICON,
  shield: `<svg viewBox="0 0 48 48"><image href="img/ui/w_shield.webp" width="48" height="48"/></svg>`,
  super: `<svg viewBox="0 0 48 48"><image href="img/ui/w_super.webp" width="48" height="48"/></svg>`,
  power: `<svg viewBox="0 0 48 48"><image href="img/ui/w_power.webp" width="48" height="48"/></svg>`,
  armor: `<svg viewBox="0 0 48 48"><image href="img/ui/w_health.webp" width="48" height="48"/></svg>`,
  coin: `<svg viewBox="0 0 48 48"><image href="img/ui/w_coins.webp" width="48" height="48"/></svg>`,
  tray: `<svg viewBox="0 0 48 48"><image href="img/ui/w_tray.webp" width="48" height="48"/></svg>`,
  aim: `<svg viewBox="0 0 48 48"><image href="img/ui/w_aim.webp" width="48" height="48"/></svg>`,
};
export function shopModal(d, ups, tut = null) {
  // в обучении нужное улучшение — первым, чтобы не листать до низа
  if (tut && tut.only) ups = [...ups.filter(u => u.id === tut.only), ...ups.filter(u => u.id !== tut.only)];
  const cards = ups.map(up => {
    if (up.locked) return `<div class="upc locked"><div class="upi">${UP_ICON[up.id] || up.icon}</div><div class="upt"><b>${tl('upName', up.id)}</b><span>${t('upLocked', { n: up.ch })}</span></div><span class="maxed">${t('chShort', { n: up.ch })}</span></div>`;
    const lv = (d.up && d.up[up.id]) | 0, max = up.prices.length, price = up.prices[lv];
    const dots = up.prices.map((_, i) => `<i class="${i < lv ? 'on' : ''}"></i>`).join('');
    const btn = price == null ? `<span class="maxed">${t('maxed')}</span>`
      : `<button class="btn small ${DEV || d.coins >= price ? 'green' : 'ghost'}" data-act="buy" data-arg="${up.id}"><b class="coin"></b>${price}</button>`;
    const cls = tut && tut.only ? (up.id === tut.only ? ' focus' : ' dim') : '';
    return `<div class="upc${cls}"><div class="upi">${UP_ICON[up.id] || up.icon}</div><div class="upt"><b>${tl('upName', up.id)}${up.fresh ? ` <em class="newtag">${t('newUp')}</em>` : ''}</b><span>${tl('upDesc', up.id)}</span><div class="dots">${dots}</div></div>${btn}</div>`;
  }).join('');
  // после покупки в обучении — «Вперёд!» сразу под репликой Искры, вверху
  const note = tut ? `<p class="shop-tut">${tut.note}</p>${tut.only ? '' : `<button class="btn green" data-act="closeShop">${t('go')}</button>`}` : '';
  // закрыть — красный крестик в правом верхнем углу (прилипает при прокрутке)
  const close = tut && tut.only ? '' : xclose('closeShop');
  modal(`<div class="panel shop">${close}<h2>${t('shop')}</h2>${coins(d.coins)}${note || `<p class="shop-sub">${t('shopSub')}</p>`}<div class="shop-list">${cards}</div></div>`);
}
// Достижения: полученные — цветные с галочкой, остальные — серые с замком (описание видно: понятно, что делать)
// метка «Новое!» на кнопках Магазина (экран победы, главное меню, карта): после боя открылось улучшение
let shopNew = false;
export function markShopNew(on) {
  shopNew = on;
  document.querySelectorAll('[data-act="shop"], [data-act="winShop"]').forEach(b => { b.classList.toggle('has-new', on); b.dataset.new = t('newUp'); });
}
const achMedal = (icon, chapter = null) => `<span class="ach-medal"><img class="${icon.includes('/portal') ? 'portal' : ''}" src="${icon}" alt="">${chapter == null ? '' : `<small>${chapter + 1}</small>`}</span>`;
export function achModal(d, list) {
  const got = d.ach || {};
  const rows = list.map(a => `<div class="achr${got[a.id] ? ' got' : ''}"><div class="achi">${achMedal(a.icon, a.kind === 'stars' ? a.ch : null)}</div><div class="upt"><b>${tl('achName', a.id)}</b><span>${tl('achDesc', a.id)}</span></div><div class="achm">${got[a.id] ? '<i class="ach-check" aria-hidden="true"></i>' : ICON.lock}</div></div>`).join('');
  const n = list.filter(a => got[a.id]).length;
  modal(`<div class="panel shop ach">${xclose('closeModal')}<h2>${gi('trophy-cup', 'h2i')}${t('ach')}</h2><p class="shop-sub">${t('achCount', { n, m: list.length })}</p><div class="shop-list">${rows}</div></div>`);
}
// плашка «Достижение!» сверху кадра, сама уезжает
let achT = 0;
export function achToast(icon, name) {
  let el = document.getElementById('achToast');
  if (!el) { el = document.createElement('div'); el.id = 'achToast'; document.getElementById('toast').after(el); }
  el.innerHTML = `<span class="achi">${achMedal(icon)}</span><span><small>${t('achGot')}</small><b>${name}</b></span>`;
  el.classList.remove('show'); void el.offsetWidth; el.classList.add('show');
  clearTimeout(achT); achT = setTimeout(() => el.classList.remove('show'), 2500);
}
export function finalModal() {
  // заголовок двумя строками, белый/золотой с тёмной обводкой — на панели не сливается (пользователь 11-03)
  modal(`<div class="panel final"><h2 class="final-t"><span>${t('finalTitle')}</span><span>${t('finalTitle2')}</span></h2><p>${t('finalText')}</p><p class="rush-open" data-act="finalRush" role="button" tabindex="0"><b>${t('rushOpenTitle')}</b> ${t('rushOpenText')}</p>
    <button class="btn blue" data-act="levels">${t('levels')}</button>
    <button class="btn ghost" data-act="menu">${t('menu')}</button></div>`);
}

export function setCoins(n) {
  document.querySelectorAll('.cval, #hudCoins span').forEach(e => { e.textContent = DEV ? '∞' : n; });   // ?dev=1 — бесконечные монеты
}
