// art.js — нарисованный арт (img/*.webp): боссы, порталы, клетки, двери, заставка. Ручки дверей — кодом (scenes.js).
// Грузится при запуске; если картинка не загрузилась — scenes.js рисует её кодом, как раньше.
export const ART = {};

// для меню, карты и дверей — ждём на экране загрузки; боевой арт (боссы, задники боёв) — догружается в фоне после меню
const NAMES = [], LATE = [];
for (let i = 0; i < 5; i++) {
  // cage${i} не грузим — клетку рисует код (makeCage); boss${i}_cast — тоже: босс из частей (rig.js), грузится вместе с LATE
  NAMES.push(`boss${i}_sil`, `portal${i}`);
  LATE.push(`boss${i}`, `portal${i}b`, `fight${i}`);
}
NAMES.push('spark', 'hand');

const load = (names, onProgress) => {
  if (typeof Image === 'undefined') return Promise.resolve();
  let done = 0;
  return Promise.all(names.map(n => new Promise(res => {
    const im = new Image();
    // decode() — распаковка в фоновом потоке до первого показа; без неё браузер распаковывал картинку синхронно при первом drawImage
    // (в каталоге арт догружается уже во время игры — отсюда фризы в первые минуты на слабых телефонах)
    im.onload = () => (im.decode ? im.decode().catch(() => {}) : Promise.resolve()).then(() => { ART[n] = im; res(); });
    im.onerror = () => res();
    im.src = new URL(`../img/${n}.webp`, import.meta.url);
  }).then(() => onProgress && onProgress(++done / names.length))));
};
export const loadArt = onProgress => load(NAMES, onProgress);
let late = null;
export const loadLateArt = () => late || (late = load(LATE));   // один раз; повторные вызовы ждут тот же

// картинка на свой холст (из холстов делаются dataURL и кэши, как у нарисованных кодом)
export function artCanvas(name, W, H) {
  const im = ART[name];
  if (!im || typeof document === 'undefined') return null;
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  cv.getContext('2d').drawImage(im, 0, 0, W, H);
  return cv;
}
