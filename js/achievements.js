// achievements.js — достижения: список и проверки по сохранению. Полученные хранятся в save.data.ach { id: время }.
// Стандартные: каждый босс, вся игра, глава на все звёзды. Креативные — за стиль игры (без потерь, быстро, комбо…).
import { LEVELS } from './levels.js';
import { ENDLESS_N } from './endless-n.js';

export const ACH = [
  ...[0, 1, 2, 3, 4].map(ch => ({ id: 'boss' + ch, icon: `img/rig/boss${ch}/head.webp`, kind: 'boss', ch })),
  { id: 'escape', icon: 'img/portal4.webp' },
  ...[0, 1, 2, 3, 4].map(ch => ({ id: 'stars' + ch, icon: 'img/ui/i_trophy.webp', kind: 'stars', ch })),
  { id: 'flawless', icon: 'img/ui/w_shield.webp' },   // босс (дверь и бой) без единого потерянного сердца
  { id: 'speed', icon: 'img/ui/i_clock.webp' },      // дверь главы 2+ быстрее 90 секунд
  { id: 'clean', icon: 'img/ui/w_aim.webp' },        // дверь главы 3+ без промахов, срывов и потерь
  { id: 'combo', icon: 'img/ui/w_power.webp' },      // 5 капсул подряд без лотка
  { id: 'allAbil', icon: 'img/ui/w_super.webp' },    // применить все три способности
  { id: 'rich', icon: 'img/ui/w_coins.webp' },       // накопить 1000 монет
  { id: 'hands', icon: 'img/ui/i_workshop.webp' },   // купить 5 улучшений
  { id: 'rush', icon: 'img/ui/i_swords.webp' },      // пройти босс-раш целиком (save.data.seen.rushDone)
  { id: 'endless', icon: 'img/ui/i_infinity.webp' }, // открыть все двери свободного режима (save.data.endless.done)
];
export const SPEED_T = 90;
export const COMBO_N = 5;

const chStarsFull = (d, ch) => LEVELS.every((L, i) => L.ch !== ch || d.stars[i] === 3);
const bossIdx = ch => LEVELS.findIndex(L => L.ch === ch && L.boss);

// что можно засчитать прямо по сохранению (в том числе задним числом для старых сохранений)
export function fromSave(d) {
  const out = [];
  for (let ch = 0; ch < 5; ch++) {
    if (d.completed[bossIdx(ch)]) out.push('boss' + ch);
    if (chStarsFull(d, ch)) out.push('stars' + ch);
  }
  if (d.completed[bossIdx(4)]) out.push('escape');
  if (d.coins >= 1000) out.push('rich');
  if (Object.values(d.up || {}).reduce((a, b) => a + (b | 0), 0) >= 5) out.push('hands');
  if (d.seen.rushDone) out.push('rush');
  if (((d.endless && d.endless.done) || []).length >= ENDLESS_N) out.push('endless');
  if (['undo', 'magnet', 'xray'].every(ab => d.seen['use_' + ab])) out.push('allAbil');
  return out;
}

// после победы: уровень, игра (время, потери, промахи)
export function fromWin(idx, g) {
  const L = LEVELS[idx], out = [];
  if (L.boss && g.heartsLost === 0) out.push('flawless');
  if (!L.boss && L.ch >= 1 && g.time < SPEED_T) out.push('speed');
  if (!L.boss && L.ch >= 2 && g.heartsLost === 0 && g.slips === 0 && g.misses === 0) out.push('clean');
  return out;
}
