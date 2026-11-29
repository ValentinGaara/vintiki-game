import { SCORES, scoreGrid } from './music-score.js';
import { LEVELS } from './levels.js';

// тема уровня → глава и номер двери в главе (главы разной длины: 5, 5, 7, 8, 10)
const chOf = th => Math.min(4, LEVELS[th] ? LEVELS[th].ch : Math.floor(th / 5));
const inCh = th => th - LEVELS.findIndex(L => L.ch === chOf(th));

// audio.js — эффекты WebAudio, главы и общий бой из MP3.
// Прежние синтезаторные темы остаются резервом при ошибке загрузки файла.
const mtof = m => 440 * Math.pow(2, (m - 69) / 12);
const M7 = [0, 4, 7, 11], m7 = [0, 3, 7, 10], D7 = [0, 4, 7, 10], A9 = [0, 4, 7, 14], MA = [0, 4, 7], MI = [0, 3, 7];
const SCALE = {
  penta: [0, 2, 4, 7, 9], major: [0, 2, 4, 5, 7, 9, 11], blues: [0, 3, 5, 7, 10], dorian: [0, 2, 3, 5, 7, 9, 10],
  lydian: [0, 2, 4, 6, 7, 9, 11], phryg: [0, 1, 3, 5, 7, 8, 10], minor: [0, 2, 3, 5, 7, 8, 10], hminor: [0, 2, 3, 5, 7, 8, 11],
};
// sp — шагов (шестнадцатых) в такте; lens — длительности нот мелодии в шагах
// Главы (2026-11-01, #42): по образцу трека меню — спокойный тёплый стимпанк (пиццикато, контрабас, шкатулка,
// тиканье, мягкие щётки, чистый звук), а атмосфера главы — лад, темп и «свой» инструмент.
const STYLES = {
  menu:    { bpm: 84,  sp: 16, key: 60, scale: 'penta',  swing: 0,    lp: 3500, wet: 0.35, lens: [2, 4, 4, 6, 8],
             prog: [[0, M7], [5, M7], [4, m7], [5, A9]] },
  // 1 Трущобы: уютная улочка — контрабас с проходящими, пиццикато на слабые доли, щётки, мягкая гармошка
  slums:   { bpm: 92,  sp: 16, key: 65, scale: 'major',  swing: 0.12, lp: 3000, wet: 0.3,  lens: [2, 2, 4, 4, 6],
             prog: [[0, MA], [-3, m7], [5, MA], [7, D7]] },
  // 2 Робозавод: ровный конвейер — остинато пиццикато восьмыми, лёгкий звон металла, приглушённая медь
  factory: { bpm: 100, sp: 16, key: 62, scale: 'dorian', swing: 0,    lp: 3200, wet: 0.26, lens: [2, 2, 2, 4, 4],
             prog: [[0, m7], [5, D7], [0, m7], [-2, MA]] },
  // 3 Ледяной цех: челеста переливами, шкатулка, тёплый пэд, редкие тики и вьюга
  ice:     { bpm: 84,  sp: 16, key: 64, scale: 'lydian', swing: 0,    lp: 5200, wet: 0.5,  lens: [4, 4, 6, 8, 8],
             prog: [[0, M7], [2, MA], [-3, m7], [-5, A9]] },
  // 4 Электростанция: пульсация арфой, гул трансформатора, вибрафон, искры
  plant:   { bpm: 104, sp: 16, key: 57, scale: 'minor',  swing: 0,    lp: 3800, wet: 0.32, lens: [2, 2, 4, 4, 6],
             prog: [[0, MI], [-4, MA], [3, MA], [-2, MA]] },
  // 5 Башня Часовщика: вальс 3/4 — ум-па-па пиццикато, тик-так, шкатулка, колокол раз в четыре такта
  clock:   { bpm: 96,  sp: 12, key: 67, scale: 'hminor', swing: 0,    lp: 6000, wet: 0.4,  lens: [2, 2, 4, 4, 6],
             prog: [[0, MI], [5, MI], [7, D7], [0, MI], [-4, MA], [5, MI], [7, D7], [0, MI]] },
  // бой с боссом (#76, 11-01): злой и тяжёлый — фригийский лад, глухой «перегруженный» риф восьмыми,
  // бочка и малый барабан, удары медью на сильную долю, мелодия — низкая медь в две октавы; «подпись» главы осталась
  boss:    { bpm: 132, sp: 16, key: 0,  scale: 'phryg',  swing: 0,    lp: 5200, wet: 0.16, lens: [2, 2, 4, 4, 6],
             prog: [[0, MI], [1, MA], [0, MI], [-2, MA], [0, MI], [1, MA], [3, MA], [1, MA]] },
};
const CHAPTERS = ['slums', 'factory', 'ice', 'plant', 'clock'];
const BOSS_KEY = [53, 50, 52, 57, 55];   // тональность боя по главам (ниже темы главы — мрачнее)
// Готовые аранжировки: глава 1 — принятая v4, главы 2–5 — v1, бой один на всех.
// Меню сохранено; прежние записи и исходники — archive/music/2026-11-01/.
const TRACKS = {
  menu: 'music/menu.mp3', boss: 'music/boss.mp3',
  0: 'music/slums.mp3', 1: 'music/factory.mp3', 2: 'music/ice.mp3',
  3: 'music/plant.mp3', 4: 'music/clock.mp3',
};
const TRACK_VOL = { menu: 0.039, boss: 0.22, 0: 0.18, 1: 0.18, 2: 0.18, 3: 0.18, 4: 0.18 };
const TRACK_RATE = {};   // скорость файловых треков (1 — как в файле); меню замедляли — пользователь вернул
const FILE_VOL = 0.55;
// Записанные эффекты sfx/*.ogg (рендер синтеза: node tools/sfx-render.mjs). Ключ → число вариантов; land0–3 и bossDeath0–4 — по номеру.
// Если файл не загрузился — играет прежний синтез ниже (Playgama 3.3.2 требует записанный звук, поэтому по умолчанию — файлы).
export const SFX_SPEC = { unscrew: 4, land0: 1, land1: 1, land2: 1, land3: 1, boxFull: 1, tray: 1, blocked: 1, creak: 2, fall: 1, reveal: 1, click: 1, coin: 1, combo: 1,
  win: 1, lose: 1, shock: 3, rustHit: 3, thaw: 3, magic: 1, rewind: 1, bossDeath0: 1, bossDeath1: 1, bossDeath2: 1, bossDeath3: 1, bossDeath4: 1,
  bossHit: 2, splat: 1, wind: 1, tick: 1, gong: 1, bossAttack: 1, blast: 1, glassBreak: 1 };
export const sfxFile = (key, n, cnt) => 'sfx/' + (cnt > 1 ? key + '_' + (n + 1) : key) + '.ogg';
const TRANS = [0, 2, -2, 0];   // сдвиг тональности по дверям главы
// форма на 16 тактов: тема, ответ, проигрыш без мелодии, снова тема
const FORM = ['A', 'A', 'A2', 'A2', 'B', 'B', 'A2', 'A2', null, null, null, null, 'B', 'B', 'A2', 'A2'];

function rng(seed) { let s = seed >>> 0 || 1; return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296; }
// мотив на 2 такта: ступени лада плавным шагом
function motif(r, sp, lens) {
  const notes = []; let i = 0, d = Math.floor(r() * 3) * 2;
  while (i < sp * 2) {
    const len = lens[Math.floor(r() * lens.length)];
    if (!notes.length || r() < 0.8) {
      notes.push({ at: i, d, len: Math.min(len, sp * 2 - i) });
      d = Math.max(-2, Math.min(8, d + [-2, -1, -1, 1, 1, 2, -3, 3][Math.floor(r() * 8)]));
    }
    i += len;
  }
  return notes;
}
function grid(notes, sp) { const g = new Array(sp * 2).fill(null); for (const n of notes) g[n.at] = n; return g; }

class AudioEngine {
  constructor() {
    this.ctx = null;
    this.musicOn = true; this.soundOn = true; this.musicVol = 1; this.soundVol = 1;
    this.paused = false;
    this.theme = null; this.style = STYLES.menu; this.hot = false;
    this.tracks = {}; this.trackOn = null;
    this.useScores = null; // null: новые темы гл.4–5; true/false: сравнение в tools/music.html
  }

  // Браузеры разрешают звук только после жеста пользователя
  unlock() {
    if (this.ctx) { if (!this.paused && this.ctx.state !== 'running' && this.ctx.state !== 'closed') this.ctx.resume(); return; }   // 'interrupted' — iOS после звонка
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = this.ctx = new AC();
    this.master = ctx.createGain(); this.master.gain.value = 1;
    this.mute = ctx.createGain(); this.mute.gain.value = this.muted ? 0 : 1; this.master.connect(this.mute); this.mute.connect(ctx.destination);   // mute — звук отключён платформой (CrazyGames, Playgama)
    this.buildSfx(this.master);
    this.loadSfx();
    // Музыка: ~35% громкости звуков, ФНЧ и реверберация под главу
    this.music = ctx.createGain(); this.music.gain.value = 0.32 * this.musicVol ** 2;
    this.menuBus = ctx.createGain(); this.menuBus.gain.value = 0.5; this.menuBus.connect(this.music);   // запасная музыка меню кодом (файл не загрузился) — тоже вдвое тише
    this.lp = ctx.createBiquadFilter(); this.lp.type = 'lowpass'; this.lp.Q.value = 0.5;
    const rev = ctx.createConvolver(); rev.buffer = this.impulse(2.4);
    this.wet = ctx.createGain();
    this.music.connect(this.lp); this.lp.connect(this.master); this.lp.connect(rev); rev.connect(this.wet); this.wet.connect(this.master);
    this.lp.frequency.value = this.style.lp; this.wet.gain.value = this.style.wet;
    this.fileBus = ctx.createGain(); this.fileBus.gain.value = FILE_VOL * this.musicVol ** 2; this.fileBus.connect(this.master);
    this.syncTrack();
    this.noise = this.noiseBuffer();
    this.nextTime = ctx.currentTime + 0.1; this.step = 0;
    this.timer = setInterval(() => this.schedule(), 50);
    if (this.paused) { this.master.gain.value = 0; ctx.suspend(); }
  }

  // Эффекты: компрессор для плотности + короткий «блеск»-ревер (на этой цепочке рендерятся и файлы sfx/)
  buildSfx(dest) {
    const ctx = this.ctx;
    this.sfx = ctx.createGain(); this.sfx.gain.value = 0.9 * this.soundVol ** 2;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16; comp.knee.value = 12; comp.ratio.value = 4; comp.attack.value = 0.003; comp.release.value = 0.15;
    const srev = ctx.createConvolver(); srev.buffer = this.impulse(0.9);
    const swet = ctx.createGain(); swet.gain.value = 0.16;
    this.sfx.connect(comp); comp.connect(dest); comp.connect(srev); srev.connect(swet); swet.connect(dest);
  }
  // Записанные эффекты: цепочка уже запечена в файле, поэтому идут мимо sfx-компрессора, прямо в master
  loadSfx() {
    this.files = {}; this.fileSfx = this.ctx.createGain(); this.fileSfx.gain.value = this.soundVol ** 2; this.fileSfx.connect(this.master);
    for (const [key, cnt] of Object.entries(SFX_SPEC)) {
      const list = this.files[key] = [];
      for (let n = 0; n < cnt; n++) {
        fetch(new URL('../' + sfxFile(key, n, cnt), import.meta.url).href).then(r => r.ok ? r.arrayBuffer() : Promise.reject())
          .then(b => new Promise((res, rej) => this.ctx.decodeAudioData(b, res, rej))).then(buf => list.push(buf)).catch(() => {});
      }
    }
  }
  play(key, vol = 1, rate = 1) {
    const list = this.files && this.files[key];
    if (!list || !list.length) return false;
    const src = this.ctx.createBufferSource(); src.buffer = list[Math.floor(Math.random() * list.length)];
    src.playbackRate.value = rate;
    if (vol !== 1) { const g = this.ctx.createGain(); g.gain.value = vol; src.connect(g); g.connect(this.fileSfx); } else src.connect(this.fileSfx);
    src.start(this.now());
    return true;
  }

  impulse(sec) {
    const ctx = this.ctx, len = Math.floor(ctx.sampleRate * sec);
    const buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
    }
    return buf;
  }
  noiseBuffer() {
    const ctx = this.ctx, len = ctx.sampleRate;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    return buf;
  }

  setMuted(on) { this.muted = !!on; if (this.ctx) this.mute.gain.setTargetAtTime(on ? 0 : 1, this.ctx.currentTime, 0.05); }

  // громкость 0..1 (ползунки в настройках); квадрат — чтобы ползунок ощущался ровнее на слух
  setMusic(v) {
    this.musicVol = +v; this.musicOn = this.musicVol > 0;
    if (this.ctx) {
      this.music.gain.setTargetAtTime(0.32 * this.musicVol ** 2, this.ctx.currentTime, 0.1);
      this.fileBus.gain.setTargetAtTime(FILE_VOL * this.musicVol ** 2, this.ctx.currentTime, 0.1);
    }
  }
  setSound(v) {
    this.soundVol = +v; this.soundOn = this.soundVol > 0;
    if (this.ctx) { this.sfx.gain.setTargetAtTime(0.9 * this.soundVol ** 2, this.ctx.currentTime, 0.05); this.fileSfx.gain.setTargetAtTime(this.soundVol ** 2, this.ctx.currentTime, 0.05); }
  }

  // Плавное затихание (0,3 с) и продолжение с того же места
  pause() {
    if (this.paused) return;
    this.paused = true;
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.master.gain.cancelScheduledValues(t);
    this.master.gain.setValueAtTime(this.master.gain.value, t);
    this.master.gain.linearRampToValueAtTime(0, t + 0.3);
    clearTimeout(this.suspendT);
    this.suspendT = setTimeout(() => { if (this.paused) { this.ctx.suspend(); this.tracks[this.trackOn]?.el.pause(); } }, 320);
  }
  resume() {
    if (!this.paused) return;
    this.paused = false;
    if (!this.ctx) return;
    clearTimeout(this.suspendT);
    this.tracks[this.trackOn]?.el.play().catch(() => {});
    this.ctx.resume().then(() => {
      const t = this.ctx.currentTime;
      this.master.gain.cancelScheduledValues(t);
      this.master.gain.setValueAtTime(0, t);
      this.master.gain.linearRampToValueAtTime(1, t + 0.3);
      if (this.nextTime < t) this.nextTime = t + 0.05;
    });
  }

  playTheme(theme) { // 'menu' или номер уровня
    const was = this.hot;
    this.hot = false;
    if (this.theme === theme && !was) { this.syncTrack(); return; }
    this.theme = theme;
    this.syncTrack();
    this.compose();
  }
  // Бой: общий файловый трек; при ошибке загрузки — резервная тема главы.
  battle(on) { if (this.hot === !!on) return; this.hot = !!on; this.syncTrack(); this.compose(); }
  // стиль, тональность и мелодии под текущую тему; мелодия из сида — у каждой двери и каждого боя своя
  compose() {
    const theme = this.theme, lvl = typeof theme === 'number', ch = lvl ? chOf(theme) : -1;
    if (theme === null || theme === undefined) return;
    const st = this.style = this.hot && lvl ? STYLES.boss : STYLES[lvl ? CHAPTERS[ch] : 'menu'];
    this.key = this.hot && lvl ? BOSS_KEY[ch] : st.key + (lvl ? TRANS[inCh(theme) % TRANS.length] : 0);
    this.scale = SCALE[this.hot && ch === 4 ? 'hminor' : st.scale];
    const r = rng(lvl ? theme * 7919 + 17 + (this.hot ? 101 : 0) : 5);
    const A = motif(r, st.sp, st.lens), B = motif(r, st.sp, st.lens);
    const A2 = A.map(n => ({ ...n })); A2[A2.length - 1].d = 0;   // ответ приходит в тонику
    this.mel = { A: grid(A, st.sp), A2: grid(A2, st.sp), B: grid(B, st.sp) };
    // Главы 1–3 ранее приняты: варианты 1–2 пока доступны только в прослушивании.
    const score = !this.hot && lvl && (this.useScores ?? ch >= 3) && SCORES[CHAPTERS[ch]];
    this.score = score ? { A: scoreGrid(score.A, st.sp), B: scoreGrid(score.B, st.sp) } : null;
    this.step = 0;
    if (this.ctx) {
      const t = this.ctx.currentTime;
      this.nextTime = Math.max(this.nextTime, t + 0.05);
      this.lp.frequency.setTargetAtTime(st.lp, t, 0.3); this.wet.gain.setTargetAtTime(st.wet, t, 0.3);
    }
  }

  // плавная смена файлового трека; старый затихает и встаёт на паузу
  syncTrack() {
    if (!this.ctx) return;
    const key = this.theme === null ? null : this.hot ? 'boss' : this.theme === 'menu' ? 'menu' : chOf(this.theme);
    const url = key === null ? null : TRACKS[key] ?? null;   // треки по файлу: одинаковый файл играет без перезапуска
    if (url === this.trackOn) return;
    const t = this.ctx.currentTime, old = this.tracks[this.trackOn];
    if (old) { old.g.gain.setTargetAtTime(0, t, 0.35); clearTimeout(old.stopT); old.stopT = setTimeout(() => old.el.pause(), 1800); }
    this.trackOn = url;
    if (url === null) return;
    let tr = this.tracks[url];
    if (!tr) {
      // Путь от модуля, а не от страницы: инструменты открываются из /tools/.
      const el = new Audio(new URL('../' + url, import.meta.url).href); el.loop = true; el.preload = 'auto';
      el.preservesPitch = true; el.playbackRate = TRACK_RATE[key] ?? 1;
      const g = this.ctx.createGain(); g.gain.value = 0;
      this.ctx.createMediaElementSource(el).connect(g); g.connect(this.fileBus);
      tr = this.tracks[url] = { el, g, ok: true };
      el.addEventListener('error', () => { tr.ok = false; });
    }
    clearTimeout(tr.stopT);
    if (key === 'boss') tr.el.currentTime = 0;   // каждый бой — с начала
    if (!this.paused) tr.el.play().catch(() => {});
    tr.g.gain.cancelScheduledValues(t); tr.g.gain.setTargetAtTime(TRACK_VOL[key] ?? 1, t, 0.35);
  }

  // ---------- Музыка ----------
  schedule() {
    const ctx = this.ctx;
    if (!ctx || this.paused || this.theme === null || ctx.state !== 'running') return;
    // Играет файловый трек — синтезатор молчит.
    if (this.tracks[this.trackOn]?.ok) { this.nextTime = ctx.currentTime + 0.05; return; }
    if (this.nextTime < ctx.currentTime - 0.5) this.nextTime = ctx.currentTime + 0.05;
    const st = this.style;
    while (this.nextTime < ctx.currentTime + 0.25) {
      const T = 60 / st.bpm / 4;
      this.playStep(this.step, this.nextTime + (this.step % 2 ? st.swing * T : 0), T);
      this.nextTime += T;
      this.step++;
    }
  }

  playStep(step, t, T) {
    const st = this.style, sp = st.sp, bar = Math.floor(step / sp);
    const [root, q] = st.prog[bar % st.prog.length];
    const r = this.key + root;
    const ch = this.theme === 'menu' ? -1 : chOf(this.theme);
    this[ch < 0 ? 'menu' : this.hot ? 'boss' : CHAPTERS[ch]]({
      step, s: step % sp, bar, sec: bar % 16, sp, T, t, r, ch, chord: q.map(n => r + n), hot: this.hot, out: ch < 0 ? this.menuBus : this.music,
    });
  }

  melody(a, play) {
    if (this.score) {
      // 32 такта: тема → развитие → инструментальная передышка → возвращение.
      const bar = a.bar % 32, part = bar < 8 || bar >= 24 ? 'A' : bar < 16 ? 'B' : null;
      const nt = part && this.score[part][(bar % 8) * a.sp + a.s];
      if (nt) play(this.pitch(nt.d, a.chord, nt.at), nt.len * a.T * 0.86);
      return;
    }
    const part = FORM[a.sec], m = part && this.mel[part];
    const nt = m && m[(a.sec % 2) * a.sp + a.s];
    if (nt) play(this.pitch(nt.d, a.chord, nt.at), nt.len * a.T);
  }
  // ступень лада → нота; на сильных долях притягиваем к звуку аккорда
  pitch(d, chord, at) {
    const sc = this.scale, L = sc.length, o = Math.floor(d / L);
    const n = this.key + 12 + o * 12 + sc[((d % L) + L) % L];
    if (at % 4) return n;
    let best = n, bd = 3;
    for (const c of chord) for (let k = -2; k <= 2; k++) { const m = c + k * 12, dd = Math.abs(m - n); if (dd < bd) { bd = dd; best = m; } }
    return best;
  }

  menu(a) {
    const { s, chord, r, t, T, out } = a;
    if (s === 0) for (const n of chord) this.epiano(n - 12 + (n - r > 9 ? -12 : 0), t, T * 14, out);
    if (s % 2 === 0 && Math.random() < 0.55) this.kalimba(chord[[0, 2, 1, 3, 2, 1, 3, 2][s / 2] % chord.length] + 12, t, out);
    if (s === 0 || s === 8) this.bass(r - 24, t, out, T * 5.6);
    this.melody(a, n => this.bell(n, t, out, 0.045));
  }
  slums(a) {
    const { s, bar, chord, r, t, T, out } = a;
    if (s === 0) this.upright(r - 24, t, T * 6, out);
    if (s === 8) this.upright(r - 17, t, T * 5, out);
    if (s === 14 && bar % 2) this.upright(r - 24 + (bar % 4 === 1 ? 2 : -1), t, T * 2, out, 0.7);   // проходящая к следующему аккорду
    if (s === 4 || s === 12) for (const n of chord.slice(1)) this.pizz(n, t, out, 0.03);
    if (s % 2 === 0) this.shaker(t, out, s % 4 ? 0.005 : 0.009);
    if (s === 4 || s === 12) this.brush(t, out, 0.022);
    if (s % 4 === 0) this.wood(t, out, 0.012, 1500);
    if ((this.score ? bar % 32 >= 16 && bar % 32 < 24 : a.sec >= 8 && a.sec < 12) && s % 4 === 2) this.kalimba(chord[(s >> 2) % chord.length] + 12, t, out);
    this.melody(a, (n, d) => this.reed(n, t, d, out, 0.022));
  }
  factory(a) {
    const { s, bar, chord, r, t, T, out } = a;
    if (s % 2 === 0) this.pizz(this.score ? chord[[0, 0, 2, 0, 3, 0, 2, 1][s >> 1] % chord.length] - 12 : r - 12 + [0, 0, 7, 0, 10, 0, 7, 12][s >> 1], t, out, this.score ? 0.035 : 0.045, 1600);
    if (s === 0) this.upright(r - 24, t, T * 7, out);
    if (s === 0 || s === 8) this.kick(t, out, 0.07, 95, 45);
    if (s === 4 || s === 12) this.metal(t, out, 0.012, 880);   // лёгкий звон
    if (s % 2 === 1) this.wood(t, out, 0.006, 2400);
    if (s === 10 && bar % 2) this.hiss(t, out, 0.01, 0.1);
    if (s === 0) this.softPad(chord, t, T * 15, out, 0.006);
    if ((this.score ? bar % 32 >= 16 && bar % 32 < 24 : a.sec >= 8 && a.sec < 12) && s % 4 === 2) this.bell(chord[(s >> 2) % chord.length] + 12, t, out, 0.02);
    this.melody(a, (n, d) => this.mutedBrass(n, t, Math.min(d, T * 3), out, 0.016));
  }
  ice(a) {
    const { s, bar, chord, r, t, T, out } = a;
    if (s === 0) { this.softPad(chord, t, T * 16, out, 0.009); this.voice('sine', mtof(r - 24), t, T * 14, out, 0.09, { a: 0.08 }); }
    if (s % 2 === 0) this.glass(chord[[0, 1, 2, 3, 2, 1, 3, 1][s >> 1] % chord.length] + 24, t, T * 5, out, 0.013);   // челеста
    if (s === 0 || s === 8) this.wood(t, out, 0.01, 2600);
    if (s === 0 && bar % 4 === 0) this.gust(t, out, 0.016, T * 28);
    if (Math.random() < 0.03) this.glass(this.key + 24 + [0, 4, 7, 11][Math.floor(Math.random() * 4)], t, 0.4, out, 0.008);   // капель
    this.melody(a, (n, d) => this.musicBox(n, t, out, 0.045));
  }
  plant(a) {
    const { s, bar, chord, r, t, T, out } = a;
    if (s % 2 === 0) this.harp(chord[[0, 1, 2, 1, 3, 2, 1, 2][s >> 1] % chord.length] + 12, t, out, 0.03);   // пульс (#75: чище, без синтезатора)
    if (s % 4 === 0) this.upright(r - 24 + (s % 8 ? 12 : 0), t, T * 3, out, 0.8);
    if (s === 0 || s === 8) this.kick(t, out, 0.08, 110, 45);
    if (s === 4 || s === 12) this.brush(t, out, 0.02);
    if (s % 2 === 1) this.shaker(t, out, 0.004);
    if (s === 0 && bar % 2 === 0) this.voice('sine', mtof(r - 36), t, T * 30, out, 0.03, { a: 0.4 });   // гул трансформатора
    if (s === 15 && bar % 4 === 3) this.zap(t, out, 0.012);
    this.melody(a, (n, d) => this.vibes(n, t, d, out, 0.05));
  }
  clock(a) {
    const { s, bar, chord, r, t, T, out } = a;
    if (s % 4 === 0) this.wood(t, out, 0.026, (s >> 2) % 2 ? 1250 : 1700);   // тик-так
    if (s === 0) this.upright(r - 24, t, T * 4, out);
    if (s === 4 || s === 8) for (const n of chord.slice(1)) this.pizz(n, t, out, 0.028, 3500);   // «па-па»
    if (s === 0 && bar % 4 === 0) this.bell(r - 12, t, out, 0.045);
    if ((this.score ? bar % 32 >= 16 && bar % 32 < 24 : a.sec >= 8 && a.sec < 12) && s % 2 === 0) this.pluck(chord[(s >> 1) % chord.length] + 12, t, T, out, 0.014, 5000);   // клавесин
    this.melody(a, n => this.musicBox(n + (this.score ? 0 : 12), t, out, this.score ? 0.045 : 0.05));
  }
  // бой с боссом — общая тема с подписью главы (ch)
  boss(a) {
    const { s, bar, chord, r, t, T, out, ch } = a;
    if (s === 0 || s === 8 || s === 10 || (s === 3 && bar % 2)) this.kick(t, out, 0.17, 130, 42);
    if (s === 4 || s === 12) this.snare(t, out, 0.05);
    if (s === 15 && bar % 4 === 3) { this.snare(t, out, 0.03); this.snare(t + T * 0.5, out, 0.04); }   // сбивка
    if (s % 2 === 0 && s !== 14) this.chug(r - 24 + [0, 0, 0, 1, 0, 0, -2, 0][s >> 1], t, T * 0.9, out, 0.05);   // глухой риф
    if (s === 0 && bar % 2 === 0) for (const n of [r - 12, r - 5]) this.chug(n, t, T * 6, out, 0.035, 1500);   // удар «квинтой»
    if (s === 0 && bar % 4 === 0) for (const n of chord) this.horn(n - 12, t, T * 4, out, 0.022);   // медь
    // подпись главы
    if (ch === 0 && (s === 7 || s === 15)) this.can(t, out, 0.02);
    else if (ch === 1 && (s === 4 || s === 12)) this.metal(t, out, 0.016, 520);
    else if (ch === 2 && s % 4 === 2) this.glass(chord[(s >> 2) % chord.length] + 24, t, T * 3, out, 0.011);
    else if (ch === 3 && s === 15 && bar % 2) this.zap(t, out, 0.014);
    else if (ch === 4 && s % 4 === 0) this.wood(t, out, 0.02, (s >> 2) % 2 ? 1250 : 1700);
    this.melody(a, (n, d) => { this.horn(n - 12, t, Math.min(d, T * 4), out, 0.05); this.horn(n - 24, t, Math.min(d, T * 4), out, 0.035); });   // низкая медь в две октавы
  }

  env(g, t, a, peak, dec) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + dec);
  }
  osc(type, f, t, dur, out, peak, a = 0.005, detune = 0) { return this.voice(type, f, t, dur, out, peak, { a, det: detune }); }
  // осциллятор с огибающей; o: a, det, to/glide (сдвиг высоты), cut/cutTo/cutT/ft/q (фильтр), vib/vibF (вибрато, центы), pan
  voice(type, f, t, dur, out, peak, o = {}) {
    const ctx = this.ctx, osc = ctx.createOscillator(), g = ctx.createGain(), a = o.a || 0.005, end = t + a + dur + 0.05;
    osc.type = type; osc.frequency.setValueAtTime(f, t);
    if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, t + (o.glide || dur));
    if (o.det) osc.detune.value = o.det;
    let node = osc;
    if (o.cut) {
      const fl = ctx.createBiquadFilter(); fl.type = o.ft || 'lowpass'; fl.Q.value = o.q || 0.7;
      fl.frequency.setValueAtTime(o.cut, t);
      if (o.cutTo) fl.frequency.exponentialRampToValueAtTime(o.cutTo, t + (o.cutT || dur));
      node.connect(fl); node = fl;
    }
    if (o.vib) {
      const l = ctx.createOscillator(), lg = ctx.createGain();
      l.frequency.value = o.vibF || 5.5; lg.gain.value = o.vib; l.connect(lg); lg.connect(osc.detune); l.start(t); l.stop(end);
    }
    this.env(g, t, a, peak, dur);
    node.connect(g); g.connect(this.pan(out, o.pan));
    osc.start(t); osc.stop(end);
    return osc;
  }
  pan(out, p) {
    if (!p || !this.ctx.createStereoPanner) return out;
    const n = this.ctx.createStereoPanner(); n.pan.value = p; n.connect(out); return n;
  }
  noiseHit(t, dur, out, peak, type, freq, q = 1) {
    const ctx = this.ctx, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = this.noise; s.loop = true; f.type = type; f.frequency.value = freq; f.Q.value = q;
    this.env(g, t, 0.003, peak, dur);
    s.connect(f); f.connect(g); g.connect(out);
    s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.05);
    return f;
  }

  // ---------- Инструменты ----------
  epiano(n, t, dur, out, vol = 1) {
    const f = mtof(n);
    this.voice('sine', f, t, dur, out, 0.05 * vol, { a: 0.01, det: -5 });
    this.voice('triangle', f, t, dur * 0.7, out, 0.025 * vol, { a: 0.01, det: 6 });
  }
  kalimba(n, t, out) {
    const f = mtof(n);
    this.voice('sine', f, t, 0.7, out, 0.07, { a: 0.003 });
    this.voice('sine', f * 5.4, t, 0.06, out, 0.012, { a: 0.002 });
  }
  bell(n, t, out, vol = 0.06) {
    const f = mtof(n);
    this.voice('sine', f, t, 1.2, out, vol, { a: 0.004 });
    this.voice('sine', f * 2.01, t, 0.5, out, vol * 0.3, { a: 0.004 });
  }
  glass(n, t, dur, out, vol) {
    const f = mtof(n);
    this.voice('sine', f, t, dur, out, vol, { a: 0.003 });
    this.voice('sine', f * 1.004, t, dur, out, vol * 0.5, { a: 0.003 });
    if (f < 5000) this.voice('sine', f * 2.76, t, dur * 0.4, out, vol * 0.25, { a: 0.002 });
    if (f < 2800) this.voice('sine', f * 5.4, t, 0.1, out, vol * 0.15, { a: 0.002 });
  }
  musicBox(n, t, out, vol) {
    const f = mtof(n);
    this.voice('sine', f, t, 1.0, out, vol, { a: 0.002 });
    this.voice('sine', f * 3, t, 0.25, out, vol * 0.25, { a: 0.002 });
    this.voice('sine', f * 6.04, t, 0.08, out, vol * 0.12, { a: 0.001 });
  }
  bass(n, t, out, dur) { this.voice('sine', mtof(n), t, dur, out, 0.13, { a: 0.02 }); }
  // контрабас пиццикато: круглый низ и щипок
  upright(n, t, dur, out, vol = 1) {
    const f = mtof(n);
    this.voice('sine', f, t, Math.min(dur, 0.9), out, 0.12 * vol, { a: 0.006 });
    this.voice('triangle', f * 2, t, 0.12, out, 0.025 * vol, { a: 0.003, cut: 900 });
  }
  pizz(n, t, out, vol, bright = 2200) {   // струнное пиццикато
    const f = mtof(n);
    this.voice('triangle', f, t, 0.22, out, vol, { a: 0.003, cut: bright, cutTo: 500, cutT: 0.15 });
    this.voice('sine', f * 2, t, 0.08, out, vol * 0.3, { a: 0.002 });
  }
  // перегруз для рифа боя: один на всю музыку, создаётся при первом ударе
  drive() {
    if (this.driveIn) return this.driveIn;
    const ctx = this.ctx, ws = ctx.createWaveShaper(), lp = ctx.createBiquadFilter(), g = ctx.createGain(), N = 1024, c = new Float32Array(N);
    for (let i = 0; i < N; i++) { const x = i / (N - 1) * 2 - 1; c[i] = Math.tanh(x * 6) / Math.tanh(6); }
    ws.curve = c; ws.oversample = '2x'; lp.type = 'lowpass'; lp.frequency.value = 2600; g.gain.value = 0.5;
    ws.connect(lp); lp.connect(g); g.connect(this.music);
    return (this.driveIn = ws);
  }
  chug(n, t, dur, out, vol, cut = 700) {   // «перегруженная» струна, приглушённая ладонью
    const d = this.drive();
    for (const det of [-8, 8]) this.voice('sawtooth', mtof(n), t, dur, d, vol, { a: 0.003, det, cut, cutTo: Math.max(200, cut / 3), cutT: Math.min(dur, 0.12) });
  }
  harp(n, t, out, vol) {   // арфа: мягкий щипок без фильтра
    const f = mtof(n);
    this.voice('sine', f, t, 0.6, out, vol, { a: 0.003 });
    this.voice('sine', f * 2, t, 0.2, out, vol * 0.25, { a: 0.003 });
  }
  vibes(n, t, dur, out, vol) {   // вибрафон: металлические пластины, мерцание от пары близких тонов
    const f = mtof(n), d = Math.min(1.6, Math.max(0.6, dur * 1.5));
    this.voice('sine', f, t, d, out, vol, { a: 0.003 });
    this.voice('sine', f * 1.004, t, d, out, vol * 0.4, { a: 0.003 });
    this.voice('sine', f * 4, t, 0.25, out, vol * 0.12, { a: 0.002 });
  }
  horn(n, t, dur, out, vol) {   // валторна: тёплый тон, мягкая атака
    const f = mtof(n);
    this.voice('triangle', f, t, dur, out, vol, { a: 0.018, cut: 2400, cutTo: 1300 });
    this.voice('sine', f, t, dur, out, vol * 0.5, { a: 0.02 });
  }
  reed(n, t, dur, out, vol) {   // мягкая гармошка-аккордеон
    const f = mtof(n);
    for (const det of [-6, 6]) this.voice('square', f, t, dur, out, vol, { a: 0.05, det, cut: 1100, vib: 10, vibF: 5 });
  }
  mutedBrass(n, t, dur, out, vol) {
    for (const det of [-5, 5]) this.voice('sawtooth', mtof(n), t, dur, out, vol, { a: 0.04, det, cut: 1500, cutTo: 700 });
  }
  softPad(chord, t, dur, out, vol) {
    for (const n of chord) for (const det of [-7, 7]) this.voice('triangle', mtof(n), t, dur, out, vol, { a: 0.6, det, cut: 1800 });
  }
  timpani(n, t, out, v) {
    this.voice('sine', mtof(n) * 1.5, t, 0.5, out, v, { a: 0.004, to: mtof(n), glide: 0.12 });
    this.noiseHit(t, 0.05, out, v * 0.25, 'lowpass', 600);
  }
  shaker(t, out, v) { this.noiseHit(t, 0.035, out, v, 'highpass', 6000); }
  brush(t, out, v) { this.noiseHit(t, 0.12, out, v, 'bandpass', 2600, 0.6); }
  pluck(n, t, dur, out, vol, bright) { this.voice('sawtooth', mtof(n), t, dur, out, vol, { cut: bright, cutTo: Math.max(120, bright / 5), cutT: Math.min(dur, 0.25) }); }
  acid(n, t, dur, out, vol, cut) { this.voice('sawtooth', mtof(n), t, dur, out, vol, { cut, cutTo: 150, q: 8 }); }
  harmonica(n, t, dur, out, vol) {
    const f = mtof(n);
    this.voice('square', f * 0.97, t, dur, out, vol, { a: 0.04, to: f, glide: 0.07, cut: 1500, vib: 18 });
  }
  lead(n, t, dur, out, vol) {
    const f = mtof(n);
    for (const det of [-7, 7]) this.voice('sawtooth', f, t, dur, out, vol, { a: 0.01, det, cut: 2800, cutTo: 1100, vib: 12 });
  }
  brass(n, t, dur, out, vol) {
    for (const det of [-6, 6]) this.voice('sawtooth', mtof(n), t, dur, out, vol, { a: 0.03, det, cut: 3200, cutTo: 900 });
  }
  pad(chord, t, dur, out, vol, cut) {
    for (const n of chord) for (const det of [-9, 9]) this.voice('sawtooth', mtof(n), t, dur, out, vol, { a: 0.5, det, cut });
  }

  // ---------- Ударные ----------
  kick(t, out, v = 0.16, f0 = 120, f1 = 45) {
    const ctx = this.ctx, o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + 0.12);
    this.env(g, t, 0.004, v, 0.25);
    o.connect(g); g.connect(out); o.start(t); o.stop(t + 0.3);
  }
  snare(t, out, v) {
    this.noiseHit(t, 0.14, out, v, 'bandpass', 1800, 0.8);
    this.voice('triangle', 190, t, 0.08, out, v * 0.6, { to: 140 });
  }
  hat(t, out, v, open) { this.noiseHit(t, open ? 0.16 : 0.04, out, v, 'highpass', 7500); }
  clap(t, out, v) {
    for (let i = 0; i < 3; i++) this.noiseHit(t + i * 0.012, 0.02, out, v, 'bandpass', 1200, 1.5);
    this.noiseHit(t + 0.036, 0.12, out, v * 0.8, 'bandpass', 1200, 1.5);
  }
  can(t, out, v) {
    this.noiseHit(t, 0.05, out, v, 'bandpass', 2400, 9);
    this.voice('square', 620, t, 0.03, out, v * 0.4, { cut: 2000 });
  }
  metal(t, out, v, f) {   // лязг: негармонические обертоны
    for (const k of [1, 1.47, 2.09, 2.83]) this.voice('square', f * k, t, 0.14 / k + 0.04, out, v / (k + 1), { cut: f * 3, ft: 'bandpass', q: 2 });
    this.noiseHit(t, 0.04, out, v * 1.5, 'bandpass', f * 4, 3);
  }
  wood(t, out, v, f) {
    this.voice('sine', f, t, 0.05, out, v, { a: 0.001 });
    this.noiseHit(t, 0.012, out, v * 0.8, 'bandpass', f * 2, 6);
  }
  hiss(t, out, v, dur) { this.noiseHit(t, dur, out, v, 'highpass', 3500); }
  zap(t, out, v) { this.voice('sawtooth', 3000, t, 0.18, out, v, { to: 180, cut: 3500, ft: 'bandpass', q: 3 }); }
  gust(t, out, v, dur) {   // порыв ветра: плавно нарастает и уходит
    const ctx = this.ctx, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = this.noise; s.loop = true; f.type = 'bandpass'; f.Q.value = 3;
    f.frequency.setValueAtTime(500, t); f.frequency.linearRampToValueAtTime(1700, t + dur / 2); f.frequency.linearRampToValueAtTime(600, t + dur);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + dur / 2); g.gain.linearRampToValueAtTime(0, t + dur);
    s.connect(f); f.connect(g); g.connect(out); s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.05);
  }
  sparkle(t, base, cnt, v = 0.02) {   // россыпь высоких искр
    for (let i = 0; i < cnt; i++) {
      const n = base + [0, 4, 7, 12, 16, 19][Math.floor(Math.random() * 6)];
      this.voice('sine', mtof(n), t + i * 0.035 + Math.random() * 0.02, 0.25, this.sfx, v, { a: 0.002, pan: Math.random() - 0.5 });
    }
  }

  // ---------- Эффекты ----------
  get ok() { return this.ctx && this.soundOn && !this.paused && this.ctx.state === 'running'; }
  now() { return this.ctx.currentTime + 0.005; }

  unscrew() {
    if (!this.ok) return;
    if (this.play('unscrew')) return;
    const t = this.now(), o = this.sfx, k = 1 + (Math.random() - 0.5) * 0.08;
    for (let i = 0; i < 3; i++) {   // трещотка резьбы
      this.noiseHit(t + i * 0.035, 0.02, o, 0.16, 'bandpass', 3200 + i * 500, 5);
      this.voice('square', (900 + i * 260) * k, t + i * 0.035, 0.02, o, 0.02, { cut: 3000 });
    }
    this.voice('sawtooth', 420 * k, t, 0.13, o, 0.035, { to: 1700 * k, cut: 2200, ft: 'bandpass', q: 2.5 });   // раскрутка
    this.voice('sine', 900 * k, t + 0.12, 0.09, o, 0.1, { to: 2000 * k, glide: 0.05 });   // «чпок»
    this.voice('sine', 3200 * k, t + 0.14, 0.12, o, 0.02);
  }
  land(i) {
    if (!this.ok) return;
    if (this.play('land' + i)) return;
    const t = this.now(), f = [880, 1108, 1318, 1568][i] || 1568, o = this.pan(this.sfx, Math.max(-0.6, Math.min(0.6, (i - 1) * 0.35)));
    this.voice('sine', f, t, 0.55, o, 0.12);
    this.voice('sine', f * 2.76, t, 0.22, o, 0.04);
    this.voice('sine', f * 5.4, t, 0.09, o, 0.025);
    this.voice('triangle', f * 2, t, 0.12, o, 0.02, { det: 8 });
    this.noiseHit(t, 0.02, o, 0.12, 'highpass', 5000);
  }
  boxFull() {
    if (!this.ok) return;
    if (this.play('boxFull')) return;
    const t = this.now(), o = this.sfx;
    this.noiseHit(t, 0.1, o, 0.14, 'lowpass', 900);   // хлоп крышки
    this.voice('sine', 160, t, 0.15, o, 0.15, { to: 70 });
    [72, 76, 79, 84, 88].forEach((n, i) => {
      const d = t + 0.08 + i * 0.06;
      this.voice('triangle', mtof(n), d, 0.4, o, 0.085, { pan: (i - 2) * 0.2 });
      this.voice('sine', mtof(n + 12), d, 0.3, o, 0.03);
    });
    this.sparkle(t + 0.4, 96, 5);
  }
  tray() {
    if (!this.ok) return;
    if (this.play('tray')) return;
    const t = this.now(), o = this.sfx;
    this.voice('sine', 280, t, 0.12, o, 0.2, { to: 110, glide: 0.08 });
    this.noiseHit(t, 0.05, o, 0.13, 'lowpass', 1400);
    this.voice('triangle', 620, t + 0.03, 0.05, o, 0.03);
  }
  blocked() {
    if (!this.ok) return;
    if (this.play('blocked')) return;
    const t = this.now(), o = this.sfx;
    this.voice('square', 240, t, 0.08, o, 0.06, { cut: 900 });
    this.voice('square', 180, t + 0.09, 0.14, o, 0.06, { cut: 700, to: 150 });
  }
  creak() {
    if (!this.ok) return;
    if (this.play('creak')) return;
    const t = this.now(), ctx = this.ctx;
    const o = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain(), l = ctx.createOscillator(), lg = ctx.createGain();
    o.type = 'sawtooth'; o.frequency.value = 95;
    l.frequency.value = 18; lg.gain.value = 25; l.connect(lg); lg.connect(o.frequency);
    f.type = 'bandpass'; f.frequency.value = 700; f.Q.value = 6;
    this.env(g, t, 0.05, 0.035, 0.3);
    o.connect(f); f.connect(g); g.connect(this.sfx);
    o.start(t); l.start(t); o.stop(t + 0.4); l.stop(t + 0.4);
  }
  fall() {
    if (!this.ok) return;
    if (this.play('fall')) return;
    const t = this.now();
    const f = this.noiseHit(t, 0.45, this.sfx, 0.09, 'bandpass', 2200, 1.5);
    f.frequency.setValueAtTime(2200, t); f.frequency.exponentialRampToValueAtTime(350, t + 0.45);
  }
  reveal() {
    if (!this.ok) return;
    if (this.play('reveal')) return;
    const t = this.now() + 0.05, o = this.sfx;
    // на октаву ниже и без искр — пищало (пользователь)
    [67, 72, 76, 79, 84].forEach((n, i) => this.glass(n, t + i * 0.05, 0.9 - i * 0.1, this.pan(o, (i - 2) * 0.25), 0.04));
  }
  click() {
    if (!this.ok) return;
    if (this.play('click')) return;
    const t = this.now();
    this.voice('triangle', 1300, t, 0.045, this.sfx, 0.1);
    this.voice('sine', 2600, t, 0.02, this.sfx, 0.02);
  }
  coin() {
    if (!this.ok) return;
    if (this.play('coin')) return;
    const t = this.now(), o = this.sfx;
    this.voice('square', 988, t, 0.07, o, 0.03, { cut: 5000 });
    this.voice('square', 1319, t + 0.07, 0.28, o, 0.03, { cut: 5000 });
    this.voice('sine', 2637, t + 0.07, 0.2, o, 0.025);
    this.voice('sine', 3951, t + 0.07, 0.12, o, 0.012);
  }
  combo() {
    if (!this.ok) return;
    if (this.play('combo')) return;
    const t = this.now(), o = this.sfx;
    [76, 79, 83, 88, 91].forEach((n, i) => {
      this.voice('triangle', mtof(n), t + i * 0.05, 0.28, o, 0.07, { pan: (i - 2) * 0.2 });
      this.voice('square', mtof(n), t + i * 0.05, 0.08, o, 0.012, { cut: 4000 });
    });
    this.sparkle(t + 0.25, 100, 4);
  }
  win() {
    if (!this.ok) return;
    if (this.play('win')) return;
    const t = this.now(), o = this.sfx;
    // чище (пользователь 11-03: медь звучала синтетикой): взлёт вибрафона с арфой, затем аккорд вибрафона на мягкой
    // валторне и контрабасе; лязг металла в конце — тише, без бочки
    [[67, 0], [72, 0.11], [76, 0.22], [79, 0.33]].forEach(([n, d]) => { this.vibes(n, t + d, 0.35, o, 0.05); this.harp(n - 12, t + d, o, 0.035); });
    [72, 76, 79, 84].forEach((n, i) => this.vibes(n, t + 0.5, 1.1, this.pan(o, (i - 1.5) * 0.3), 0.045));
    [60, 64, 67].forEach((n, i) => this.horn(n, t + 0.5, 1.3, this.pan(o, (i - 1) * 0.25), 0.03));
    this.upright(48, t + 0.5, 1.2, o, 1.1);
    this.metal(t + 0.5, o, 0.025, 420);
  }
  lose() {   // грустный тромбон «уа-уа-уаа»
    if (!this.ok) return;
    if (this.play('lose')) return;
    const t = this.now();
    [[62, 0, 0.22], [61, 0.26, 0.22], [60, 0.52, 0.65]].forEach(([n, d, len], i) =>
      this.voice('sawtooth', mtof(n - 12), t + d, len, this.sfx, 0.06, { a: 0.03, cut: 1400, cutTo: 350, vib: i === 2 ? 35 : 0, vibF: 6 }));
  }
  // ---------- техномагия ----------
  shock(soft = false) {   // soft — тап по заряженному винтику: тише и выше, не путать с потерей сердца
    if (!this.ok) return;
    if (this.play('shock', soft ? 0.45 : 1, soft ? 1.6 : 1)) return;
    const t = this.now(), o = this.sfx;
    this.voice('sawtooth', 65, t, 0.3, o, 0.1, { vib: 400, vibF: 30, cut: 1800 });   // гудение
    for (let i = 0; i < 7; i++) this.noiseHit(t + Math.random() * 0.25, 0.015 + Math.random() * 0.02, this.pan(o, Math.random() - 0.5), 0.25, 'bandpass', 2000 + Math.random() * 4000, 3);
    this.zap(t, o, 0.05);
  }
  rustHit() {
    if (!this.ok) return;
    if (this.play('rustHit')) return;
    const t = this.now(), o = this.sfx;
    this.metal(t, o, 0.14, 260 + Math.random() * 40);
    this.noiseHit(t, 0.08, o, 0.3, 'bandpass', 1300, 3);
    this.voice('square', 180, t, 0.06, o, 0.04, { cut: 1200 });
  }
  thaw() {
    if (!this.ok) return;
    if (this.play('thaw')) return;
    const t = this.now(), o = this.sfx;
    this.noiseHit(t, 0.06, o, 0.2, 'highpass', 4000);   // треск льда
    [100, 96, 91, 88, 84].forEach((n, i) => this.glass(n, t + 0.02 + i * 0.045, 0.3, this.pan(o, (Math.random() - 0.5) * 0.8), 0.04));
    this.noiseHit(t, 0.3, o, 0.06, 'highpass', 7000);
  }
  magic() {
    if (!this.ok) return;
    if (this.play('magic')) return;
    const t = this.now(), o = this.sfx;
    [72, 76, 79, 84, 88, 91, 96].forEach((n, i) => {
      this.voice('sine', mtof(n), t + i * 0.035, 0.5, o, 0.05, { pan: Math.sin(i) * 0.5 });
      this.voice('triangle', mtof(n + 12), t + i * 0.035, 0.15, o, 0.015);
    });
    this.voice('sine', mtof(60), t, 0.6, o, 0.035, { to: mtof(84), glide: 0.25 });   // взлёт
    this.sparkle(t + 0.25, 100, 4);
  }
  rewind() {
    if (!this.ok) return;
    if (this.play('rewind')) return;
    const t = this.now(), o = this.sfx;
    this.voice('triangle', 1500, t, 0.38, o, 0.09, { to: 260, vib: 120, vibF: 14 });
    this.voice('sine', 750, t, 0.38, o, 0.04, { to: 130 });
    this.noiseHit(t, 0.35, o, 0.04, 'bandpass', 2500, 2);
  }
  // смерть босса: звук в момент развязки анимации (render drawDeath): крыс — «пуф» (сжался и исчез),
  // страж и паук — бух взрыва, голем — шорох обвала с ударами кусков, Часовщик — вспышка и шорох праха
  bossDeath(ch) {
    if (!this.ok) return;
    if (this.play('bossDeath' + ch)) return;
    const t = this.now(), o = this.sfx;
    if (ch === 0) this.puff(t + 2.0, 0.16);
    else if (ch === 1) this.boom(t + 1.0, 0.32);
    else if (ch === 2) this.crumble(t + 1.0, 1.4, 0.2);
    else if (ch === 3) { this.boom(t + 1.8, 0.36); this.zap(t + 1.8, o, 0.05); }
    else { this.boom(t + 3.2, 0.2); this.crumble(t + 5.2, 1.0, 0.1); }
  }
  glassBreak() {   // стекло бьётся: хруст и россыпь звонких осколков
    if (!this.ok) return;
    if (this.play('glassBreak')) return;
    const t = this.now(), o = this.sfx;
    this.noiseHit(t, 0.12, o, 0.3, 'highpass', 3000);
    for (let i = 0; i < 9; i++) this.glass(96 + Math.floor(Math.random() * 14), t + Math.random() * 0.3, 0.25, this.pan(o, (Math.random() - 0.5) * 0.9), 0.035);
  }
  blast() {   // взрывчатый винтик: шипение фитиля, тяжёлый бух, звон и стук разлетающихся кусков
    if (!this.ok) return;
    if (this.play('blast')) return;
    const t = this.now(), o = this.sfx;
    this.noiseHit(t, 0.06, o, 0.12, 'highpass', 5000);
    this.boom(t + 0.03, 0.5);
    this.voice('sine', 60, t + 0.03, 0.7, o, 0.35, { a: 0.002, to: 28, glide: 0.5 });
    this.noiseHit(t + 0.03, 0.12, o, 0.35, 'bandpass', 900, 0.7);
    for (let i = 0; i < 4; i++) this.metal(t + 0.12 + i * 0.07 + Math.random() * 0.05, this.pan(o, (Math.random() - 0.5) * 0.9), 0.05, 300 + Math.random() * 500);
    this.crumble(t + 0.15, 0.6, 0.12);
  }
  boom(t, v) {   // небольшой бух: низкий удар и глухой шум
    const o = this.sfx;
    this.voice('sine', 120, t, 0.45, o, v, { a: 0.003, to: 38, glide: 0.35 });
    this.noiseHit(t, 0.55, o, v * 0.8, 'lowpass', 500);
    this.noiseHit(t, 0.08, o, v * 0.4, 'bandpass', 1800, 1.5);
  }
  crumble(t, dur, v) {   // рассыпание: глухой шорох и россыпь стуков кусков
    const o = this.sfx;
    this.noiseHit(t, dur, o, v * 0.6, 'lowpass', 350);
    for (let i = 0; i < 14; i++) {
      const at = t + Math.pow(Math.random(), 1.4) * dur;
      this.noiseHit(at, 0.04 + Math.random() * 0.05, o, v * (0.5 + Math.random() * 0.6), 'bandpass', 500 + Math.random() * 1600, 3);
      if (i % 3 === 0) this.voice('sine', 90 + Math.random() * 60, at, 0.12, o, v * 0.7, { to: 45 });
    }
  }
  puff(t, v) {   // «пуф»: короткое облачко воздуха
    this.noiseHit(t, 0.28, this.sfx, v, 'bandpass', 900, 0.8);
    this.voice('sine', 320, t, 0.2, this.sfx, v * 0.5, { to: 120 });
  }
  bossLand() {   // приземление босса: низкий удар, шум и гонг
    if (!this.ok) return;
    const t = this.now();
    this.noiseHit(t, 0.55, this.sfx, 0.5, 'lowpass', 240, 1);
    this.osc('sine', 58, t, 0.8, this.sfx, 0.6);
    this.play('gong');
  }
  bossHit() {
    if (!this.ok) return;
    if (this.play('bossHit')) return;
    const t = this.now(), o = this.sfx;
    this.kick(t, o, 0.28, 160, 40);
    this.noiseHit(t, 0.25, o, 0.3, 'lowpass', 900);
    this.noiseHit(t, 0.05, o, 0.2, 'bandpass', 2500, 2);   // хруст
    this.voice('square', 140, t, 0.22, o, 0.07, { to: 50, cut: 1200 });
    this.metal(t + 0.01, o, 0.04, 410);
  }
  // атаки боссов: шлепок масла, вой метели, тиканье часов
  splat() {
    if (!this.ok) return;
    if (this.play('splat')) return;
    const t = this.now(), o = this.sfx;
    this.noiseHit(t, 0.35, o, 0.35, 'lowpass', 500);
    this.voice('sine', 140, t, 0.3, o, 0.12);
    this.voice('sine', 90, t + 0.08, 0.25, o, 0.08);
    this.voice('sine', 320, t + 0.05, 0.08, o, 0.05, { to: 120 });   // бульк
  }
  wind() {
    if (!this.ok) return;
    if (this.play('wind')) return;
    const t = this.now();
    this.gust(t, this.sfx, 0.2, 1.4);
    this.gust(t + 0.3, this.pan(this.sfx, 0.4), 0.12, 1.1);
    this.noiseHit(t, 0.6, this.sfx, 0.05, 'highpass', 6000);
  }
  tick() {
    if (!this.ok) return;
    if (this.play('tick')) return;
    const t = this.now();
    for (let i = 0; i < 4; i++) { this.wood(t + i * 0.25, this.sfx, 0.09, i % 2 ? 1300 : 1800); this.noiseHit(t + i * 0.25, 0.03, this.sfx, 0.08, 'highpass', 6000); }
  }
  gong() {   // маятник и ярость Часовщика: низкий колокол
    if (!this.ok) return;
    if (this.play('gong')) return;
    const t = this.now(), o = this.sfx;
    this.voice('sine', 110, t, 1.6, o, 0.22); this.voice('sine', 165, t, 1.0, o, 0.1);
    this.voice('triangle', 221, t, 0.5, o, 0.06); this.voice('sine', 303, t, 0.8, o, 0.05); this.voice('sine', 594, t, 0.3, o, 0.03);
    this.noiseHit(t, 0.1, o, 0.12, 'lowpass', 1200);
  }
  bossAttack() {
    if (!this.ok) return;
    if (this.play('bossAttack')) return;
    const t = this.now(), o = this.sfx;
    this.voice('sawtooth', 180, t, 0.32, o, 0.08, { to: 900, cut: 600, cutTo: 4000, q: 4 });
    this.voice('square', 90, t, 0.3, o, 0.06, { to: 300, cut: 900 });
    const f = this.noiseHit(t, 0.3, o, 0.16, 'bandpass', 600, 2);
    f.frequency.setValueAtTime(600, t); f.frequency.exponentialRampToValueAtTime(3500, t + 0.3);
  }
}

export const audio = new AudioEngine();
