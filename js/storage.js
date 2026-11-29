// storage.js — сохранения в localStorage и в облаке Яндекса. При расхождении берётся больший прогресс.
import { sdk } from './sdk.js';
import { refundRemoved } from './upgrades.js';

const KEY = 'vintiki_save_v2';
export const NLEVELS = 25;

function fresh() {
  return { v: 9, t: 0, unlocked: 0, current: 0, completed: new Array(NLEVELS).fill(false), stars: new Array(NLEVELS).fill(0), coins: 50, music: 1, sound: 1, tutorial: false, seen: {}, up: {}, ach: {} };
}

function normalize(d) {
  const f = fresh();
  if (!d || typeof d !== 'object') return f;
  // v2 → v3: в начало главы 1 добавлена учебная калитка, старые двери сдвинулись на одну
  if ((d.v | 0) < 3 && Array.isArray(d.completed)) {
    const st = Array.isArray(d.stars) ? d.stars : [];
    d = { ...d, v: 3, completed: [d.completed[0], ...d.completed], stars: [st[0] | 0, ...st], unlocked: d.unlocked ? (d.unlocked | 0) + 1 : 0, current: d.current ? (d.current | 0) + 1 : 0 };
  }
  // v3 → v4: в главы 2 и 3 добавлено по вводной двери (уровни 5 и 9); старые двери сдвинулись
  if ((d.v | 0) === 3 && Array.isArray(d.completed)) {
    const map = i => i < 4 ? i : i < 7 ? i + 1 : i + 2;
    const move = (arr, def) => { const out = new Array(35).fill(def); (arr || []).forEach((v, i) => { if (map(i) < 35) out[map(i)] = v; }); return out; };
    const comp = move(d.completed, false), st = move(d.stars, 0);
    // новая дверь перед уже пройденными считается пройденной (без звёзд) — прогресс не теряется
    for (const k of [4, 8]) if (comp[k + 1]) { comp[k] = true; st[k] = st[k] || 1; }
    d = { ...d, v: 4, completed: comp, stars: st, unlocked: map(d.unlocked | 0), current: map(d.current | 0) };
  }
  // v4 → v5: в главы 4 и 5 добавлено по вводной двери (уровни 13 и 17); старые двери сдвинулись
  if ((d.v | 0) === 4 && Array.isArray(d.completed)) {
    const map = i => i < 12 ? i : i < 15 ? i + 1 : i + 2;
    const move = (arr, def) => { const out = new Array(35).fill(def); (arr || []).forEach((v, i) => { if (i < 18 && map(i) < 35) out[map(i)] = v; }); return out; };
    const comp = move(d.completed, false), st = move(d.stars, 0);
    for (const k of [12, 16]) if (comp[k + 1]) { comp[k] = true; st[k] = st[k] || 1; }
    d = { ...d, v: 5, completed: comp, stars: st, unlocked: map(d.unlocked | 0), current: map(d.current | 0) };
  }
  // v5 → v6: в каждую главу добавлена 4-я дверь перед клеткой босса (уровни 4, 9, 14, 19, 24); клетки сдвинулись
  if ((d.v | 0) === 5 && Array.isArray(d.completed)) {
    const map = i => Math.floor(i / 4) * 5 + (i % 4 === 3 ? 4 : i % 4);
    const move = (arr, def) => { const out = new Array(35).fill(def); (arr || []).forEach((v, i) => { if (i < 20) out[map(i)] = v; }); return out; };
    const comp = move(d.completed, false), st = move(d.stars, 0);
    for (const k of [3, 8, 13, 18, 23]) if (comp[k + 1]) { comp[k] = true; st[k] = st[k] || 1; }
    d = { ...d, v: 6, completed: comp, stars: st, unlocked: map(d.unlocked | 0), current: map(d.current | 0) };
  }
  // v6 → v7 (BUGS 70): 10 новых дверей — гл.3 до 7 уровней (13–14), гл.4 до 8 (20–22), гл.5 до 10 (28–32)
  if ((d.v | 0) === 6 && Array.isArray(d.completed)) {
    const map = i => i < 13 ? i : i < 18 ? i + 2 : i < 23 ? i + 5 : i + 10;
    const NEW = new Set([13, 14, 20, 21, 22, 28, 29, 30, 31, 32]);
    const move = (arr, def) => { const out = new Array(35).fill(def); (arr || []).forEach((v, i) => { if (i < 25) out[map(i)] = v; }); return out; };
    const comp = move(d.completed, false), st = move(d.stars, 0);
    // новые двери перед уже пройденной считаются пройденными (без звёзд) — прогресс не теряется
    for (const [k0, k1, next] of [[13, 14, 15], [20, 22, 23], [28, 32, 33]]) if (comp[next]) for (let k = k0; k <= k1; k++) { comp[k] = true; st[k] = st[k] || 1; }
    // открытая дверь не перескакивает непройденные новые: игрок начинает с первой новой двери главы
    const back = i => { while (i > 0 && NEW.has(i - 1) && !comp[i - 1]) i--; return i; };
    d = { ...d, v: 7, completed: comp, stars: st, unlocked: back(map(d.unlocked | 0)), current: back(map(d.current | 0)) };
  }
  // v7 → v8 (BUGS 79–84): убраны 14, 15, 20, 22 (конёк, олень, ЛЭП, батарейка), 33–34 ушли в бесконечный режим;
  // гл.4: 24-й стал 2-м, 19-й — 3-м; гл.5: 26 и 27 поменялись местами. Пройденное — по дверям, а не по номерам
  if ((d.v | 0) === 7 && Array.isArray(d.completed)) {
    const OLD = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 15, 16, 17, 23, 18, 20, 22, 24, 26, 25, 27, 28, 29, 30, 31, 34];   // 29 уровней v8   // новый номер → старый
    const st0 = Array.isArray(d.stars) ? d.stars : [];
    const comp = OLD.map(o => !!d.completed[o]), st = OLD.map(o => st0[o] | 0);
    // перестановка не должна оставлять дыр: всё до последней пройденной двери считается пройденным
    const last = comp.lastIndexOf(true);
    for (let k = 0; k < last; k++) if (!comp[k]) { comp[k] = true; st[k] = st[k] || 1; }
    const at = i => { let k = OLD.findIndex(o => o >= (i | 0)); return k < 0 ? OLD.length - 1 : k; };
    const un = Math.max(at(d.unlocked), last + 1);
    d = { ...d, v: 8, completed: comp, stars: st, unlocked: un, current: Math.min(un, at(d.current)) };
  }
  // v8 → v9 (BUGS 101–105): убрана катушка (18-й), маятник, кукушка, подзорная труба (23, 26, 27) ушли в свободный режим
  if ((d.v | 0) === 8 && Array.isArray(d.completed)) {
    const OLD = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 18, 19, 20, 21, 23, 24, 27, 28];   // новый номер → старый
    const st0 = Array.isArray(d.stars) ? d.stars : [];
    const comp = OLD.map(o => !!d.completed[o]), st = OLD.map(o => st0[o] | 0);
    const at = i => { const k = OLD.findIndex(o => o >= (i | 0)); return k < 0 ? OLD.length - 1 : k; };
    d = { ...d, v: 9, completed: comp, stars: st, unlocked: at(d.unlocked), current: at(d.current) };
  }
  const out = { ...f, ...d };
  out.completed = f.completed.map((_, i) => !!(d.completed && d.completed[i]));
  out.stars = f.stars.map((_, i) => Math.max(0, Math.min(3, (d.stars && d.stars[i]) | 0)));
  out.seen = d.seen && typeof d.seen === 'object' ? d.seen : {};
  out.up = d.up && typeof d.up === 'object' ? d.up : {};   // улучшения мастерской
  out.ach = d.ach && typeof d.ach === 'object' ? d.ach : {};   // достижения: id → когда получено
  out.unlocked = Math.max(0, Math.min(NLEVELS - 1, out.unlocked | 0));
  out.current = Math.max(0, Math.min(out.unlocked, out.current | 0));
  out.coins = Math.max(0, out.coins | 0);
  refundRemoved(out);   // убранные из Магазина улучшения — монетами обратно
  // громкость 0..1 (раньше были флаги вкл/выкл: true → 1, false → 0)
  const vol = v => typeof v === 'number' ? Math.max(0, Math.min(1, v || 0)) : (v === false ? 0 : 1);
  out.music = vol(out.music); out.sound = vol(out.sound);
  return out;
}
const progress = d => d.completed.filter(Boolean).length * 100 + d.unlocked;

export const save = {
  data: fresh(),
  async load() {
    let local = null;
    if (sdk.ownStorage) try { local = JSON.parse(localStorage.getItem(KEY)); } catch (e) {}
    const cloud = await sdk.getData();
    const a = normalize(local), b = normalize(cloud && cloud.save ? cloud.save : null);
    const hasA = !!local, hasB = !!(cloud && cloud.save);
    let main = a;
    if (hasB && (!hasA || progress(b) > progress(a) || (progress(b) === progress(a) && b.t > a.t))) main = b;
    // пройденные двери и звёзды никогда не теряются
    main.completed = main.completed.map((c, i) => c || a.completed[i] || b.completed[i]);
    main.unlocked = Math.max(a.unlocked, b.unlocked, main.unlocked);
    main.stars = main.stars.map((s, i) => Math.max(s, a.stars[i], b.stars[i]));
    main.seen = { ...a.seen, ...b.seen, ...main.seen };
    main.up = { ...main.up }; for (const k of new Set([...Object.keys(a.up), ...Object.keys(b.up)])) main.up[k] = Math.max(a.up[k] | 0, b.up[k] | 0, main.up[k] | 0);
    this.data = normalize(main);
    if (hasA !== hasB || main !== a) this.write();
    return this.data;
  },
  // сброс прогресса: всё с нуля (двери, звёзды, монеты, улучшения, обучение), настройки звука остаются
  reset() {
    const { music, sound, lang } = this.data;
    this.data = { ...fresh(), music, sound, lang };
    this.write();
  },
  // ?dev=1 «играть как впервые»: настоящий прогресс отложен в sandbox, игра идёт на временной копии и ничего не пишет
  sandbox: null,
  startSandbox(patch) {
    if (!this.sandbox) this.sandbox = this.data;
    this.data = { ...JSON.parse(JSON.stringify(this.sandbox)), ...patch };
  },
  endSandbox() { if (this.sandbox) { this.data = this.sandbox; this.sandbox = null; } },
  write() {
    if (this.sandbox) return;
    this.data.t = Date.now();
    if (sdk.ownStorage) try { localStorage.setItem(KEY, JSON.stringify(this.data)); } catch (e) {}
    sdk.setData({ save: this.data });
  },
};
