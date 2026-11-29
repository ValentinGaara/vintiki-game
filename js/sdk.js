// sdk.js — платформенный слой: Яндекс Игры (SDK v2), CrazyGames (SDK v3), Playgama (Bridge), Пикабу Игры (PkbSDK). Без платформы (локально) работает заглушка.
// Платформа задаётся сборкой (tools/build.mjs --platform=…) через window.__PLATFORM; по умолчанию — Яндекс.
import { t } from './i18n.js';

import { params, isLocalHost } from './params.js';
export const PLATFORM = window.__PLATFORM || 'yandex';   // 'yandex' | 'crazygames' | 'playgama' | 'pikabu'
// Заглушка рекламы (экран «AD») — только при локальном запуске: на Яндексе это была бы имитация рекламы (п. 1.16)
const LOCAL = isLocalHost() || params.has('stub');
// сборка без рекламы (build --noads): CrazyGames Basic Launch — реклама там отключена, кнопки «за рекламу» не показываем
export const NOADS = !!window.__NOADS;

function loadScript(src) {
  return new Promise((res, rej) => {
    const s = document.createElement('script');
    s.src = src; s.async = true;
    s.onload = res; s.onerror = rej;
    document.head.appendChild(s);
  });
}
const timeout = (ms) => new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), ms));

class SDK {
  constructor() {
    this.ysdk = null; this.player = null; this.stub = true;
    this.lastFullscreen = -Infinity;
    this.gameplay = false;
    this.onPause = () => {}; this.onResume = () => {}; this.onMute = () => {};
    this.lastRewarded = -Infinity;
  }

  async init() {
    try {
      if (PLATFORM === 'crazygames') return await this.initCG();
      if (PLATFORM === 'playgama') return await this.initPG();
      if (PLATFORM === 'pikabu') return await this.initPK();
      if (location.protocol === 'file:') throw new Error('file');
      if (!window.YaGames) await Promise.race([loadScript('/sdk.js'), timeout(LOCAL ? 3000 : 10000)]);
      if (!window.YaGames) throw new Error('no YaGames');
      this.ysdk = await Promise.race([window.YaGames.init(), timeout(LOCAL ? 3000 : 10000)]);
      this.stub = false;
      this.ysdk.on?.('game_api_pause', () => this.onPause('platform'));
      this.ysdk.on?.('game_api_resume', () => this.onResume('platform'));
      try { this.player = await Promise.race([this.ysdk.getPlayer({ scopes: false }), timeout(3000)]); } catch (e) { this.player = null; }
    } catch (e) {
      this.stub = true;
      window.__sdkStub = this;
    }
  }

  // CrazyGames SDK v3: скрипт стоит в <head> index.html; init на экране загрузки
  async initCG() {
    const CG = window.CrazyGames && window.CrazyGames.SDK;
    if (!CG) throw new Error('no CrazyGames');
    await Promise.race([CG.init(), timeout(10000)]);
    if (CG.environment === 'disabled') throw new Error('cg disabled');
    this.cg = CG; this.stub = false;
    try { CG.game.loadingStart(); } catch (e) {}
    // адблок: за награду реклама не придёт — кнопки «за рекламу» прячем (CG: не оставлять их кликабельными без эффекта)
    if (!NOADS) try { this.adblock = !!(await Promise.race([CG.ad.hasAdblock(), timeout(3000)])); } catch (e) { this.adblock = false; }   // без рекламы проверка не нужна — до 3 с загрузки
    // muteAudio платформы главнее любых настроек игры
    try {
      this.onMute(!!CG.game.settings.muteAudio);
      // SDK v3 передаёт весь объект настроек ({ muteAudio, disableChat }), а не (значение, ключ) — иначе кнопка звука CrazyGames не работала (QA 11-28)
      CG.game.addSettingsChangeListener?.(s => { if (s && 'muteAudio' in s) this.onMute(!!s.muteAudio); });
    } catch (e) {}
  }

  // Playgama Bridge: скрипт первым в <head>, до initialize() ничего не вызываем
  async initPG() {
    const B = window.bridge;
    if (!B) throw new Error('no bridge');
    await Promise.race([B.initialize(), timeout(10000)]);
    this.pg = B; this.stub = false;
    try {
      this.onMute(B.platform.isAudioEnabled === false);
      B.platform.on(B.EVENT_NAME.AUDIO_STATE_CHANGED, on => this.onMute(!on));
      B.platform.on(B.EVENT_NAME.PAUSE_STATE_CHANGED, p => { if (p) this.onPause('platform'); else this.onResume('platform'); });
    } catch (e) {}
  }

  // Пикабу Игры: скрипт https://games.pikabu.ru/sdk/sdk.js в <head>; работает только на странице игры Пикабу или в тестовом окружении Студии
  async initPK() {
    const P = window.PkbSDK;
    if (!P) throw new Error('no PkbSDK');
    this.pk = await Promise.race([P.init(), timeout(LOCAL ? 3000 : 12000)]);
    this.stub = false;
    try { this.pk.on('storageSaveError', r => console.warn('[pkb] save', r)); } catch (e) {}
  }
  // реклама Пикабу: show() → { rendered, reward? }; интервал fullscreen (≥120 с) держит сама платформа
  async pkAd(type) {
    const ad = this.pk.ads?.[type];
    if (!ad?.isSupported) return false;
    let paused = false;
    try {
      if (!await ad.canShow()) return false;
      this.onPause('ad'); paused = true;
      const r = await ad.show();
      return !!r?.rendered && (type !== 'rewarded' || r.reward === true);
    } catch (e) { return false; }
    finally { if (paused) this.onResume('ad'); }
  }

  lang() {
    if (params.get('lang')) return params.get('lang');
    if (this.cg) return String(this.cg.user?.systemInfo?.locale || 'en').slice(0, 2);
    if (this.pg) return this.pg.platform.language || 'en';
    if (this.pk) return 'ru';
    if (this.ysdk) return this.ysdk.environment?.i18n?.lang || 'en';
    return (navigator.language || 'ru').slice(0, 2);
  }

  ready() {
    try { this.ysdk?.features?.LoadingAPI?.ready(); } catch (e) {}
    try { this.cg?.game.loadingStop(); } catch (e) {}
    try { this.pg?.platform.sendMessage('game_ready'); } catch (e) {}
    try { this.pk?.gameStarted(); } catch (e) {}
  }

  // свои события аналитики: только Playgama (bridge.analytics). Данные — плоский объект; ?track в адресе пишет их в консоль
  track(name, data) {
    if (params.has('track')) console.log('[track]', name, JSON.stringify(data || {}));
    try { this.pg?.analytics?.send(name, data); } catch (e) {}
  }

  gameplayStart() {
    if (this.gameplay) return;
    this.gameplay = true;
    try { this.ysdk?.features?.GameplayAPI?.start(); } catch (e) {}
    try { this.cg?.game.gameplayStart(); } catch (e) {}
    try { this.pg?.platform.sendMessage('level_started'); } catch (e) {}
  }
  gameplayStop() {
    if (!this.gameplay) return;
    this.gameplay = false;
    try { this.ysdk?.features?.GameplayAPI?.stop(); } catch (e) {}
    try { this.cg?.game.gameplayStop(); } catch (e) {}
    try { this.pg?.platform.sendMessage('level_paused'); } catch (e) {}
  }

  // Полноэкранная реклама — только в паузах геймплея, не чаще раза в 60 с
  // why: 'restart' — кнопка в меню паузы; CrazyGames и Playgama не разрешают рекламу на кнопках навигации и «рекламу + продолжить за награду» между теми же уровнями
  showFullscreen(why = 'level') {
    if (NOADS) return Promise.resolve(false);
    const now = performance.now();
    // Playgama: частоту решает Bridge (minimumDelayBetweenInterstitial в конфиге), свои таймеры запрещены — шаг 7 Required steps
    if (!this.pg && now - this.lastFullscreen < 60000) return Promise.resolve(false);
    if (why === 'restart' || (PLATFORM !== 'yandex' && !this.pg && now - this.lastRewarded < 60000)) return Promise.resolve(false);   // «Заново» — без рекламы везде (локально заглушка = Яндекс показывала её, 11-27)
    this.lastFullscreen = now;
    return new Promise((resolve) => {
      if (this.cg) {
        const unblock = blockUI();
        this.cg.ad.requestAd('midgame', { adStarted: () => this.onPause('ad'), adFinished: () => { unblock(); this.onResume('ad'); resolve(true); }, adError: () => { unblock(); this.onResume('ad'); resolve(false); } });
        return;
      }
      if (this.pk) { this.pkAd('fullscreen').then(resolve); return; }
      if (this.pg) {
        const B = this.pg;
        if (!B.advertisement.isInterstitialSupported) { resolve(false); return; }
        let opened = false;
        const h = state => {
          if (state === 'opened') { opened = true; this.onPause('ad'); }
          else if (state === 'closed' || state === 'failed') { B.advertisement.off?.(B.EVENT_NAME.INTERSTITIAL_STATE_CHANGED, h); if (opened) this.onResume('ad'); resolve(opened); }
        };
        B.advertisement.on(B.EVENT_NAME.INTERSTITIAL_STATE_CHANGED, h);
        try { B.advertisement.showInterstitial(); } catch (e) { h('failed'); }
        return;
      }
      if (this.stub) {
        if (!LOCAL || params.get('noads')) { resolve(false); return; }
        this.onPause('ad');
        stubOverlay(t('adStub'), null, () => { this.onResume('ad'); resolve(true); });
        return;
      }
      this.ysdk.adv.showFullscreenAdv({ callbacks: {
        onOpen: () => this.onPause('ad'),
        onClose: (shown) => { this.onResume('ad'); resolve(shown); },
        onError: () => { this.onResume('ad'); resolve(false); },
        onOffline: () => { resolve(false); },
      } });
    });
  }

  // есть ли реклама за награду: на Playgama без неё кнопки «за рекламу» прячем (шаг 8 Required steps)
  // CrazyGames: в Basic Launch реклама выключена (сборка --noads), при адблоке rewarded не приходит
  get rewardedOk() { if (NOADS || this.adblock) return false; try { return this.pg ? !!this.pg.advertisement.isRewardedSupported : this.pk ? !!this.pk.ads?.rewarded?.isSupported : true; } catch (e) { return false; } }
  // кнопка «за рекламу» на экране активной игры (способности): CrazyGames запрещает — только заряд
  get rewardedInPlay() { return this.rewardedOk && PLATFORM !== 'crazygames'; }

  // Реклама за награду — только по кнопке
  showRewarded() {
    if (NOADS) return Promise.resolve(false);   // сборка без рекламы: SDK не трогаем (CG Basic Launch — реклама отключена)
    this.lastRewarded = performance.now();
    return new Promise((resolve) => {
      let rewarded = false;
      if (this.cg) {
        const unblock = blockUI();
        this.cg.ad.requestAd('rewarded', { adStarted: () => this.onPause('ad'), adFinished: () => { unblock(); this.onResume('ad'); resolve(true); }, adError: () => { unblock(); this.onResume('ad'); resolve(false); } });
        return;
      }
      if (this.pk) { this.pkAd('rewarded').then(resolve); return; }
      if (this.pg) {
        const B = this.pg;
        if (!B.advertisement.isRewardedSupported) { resolve(false); return; }
        let opened = false;
        const h = state => {
          if (state === 'opened') { opened = true; this.onPause('ad'); }
          else if (state === 'rewarded') rewarded = true;
          else if (state === 'closed' || state === 'failed') { B.advertisement.off?.(B.EVENT_NAME.REWARDED_STATE_CHANGED, h); if (opened) this.onResume('ad'); resolve(rewarded); }
        };
        B.advertisement.on(B.EVENT_NAME.REWARDED_STATE_CHANGED, h);
        try { B.advertisement.showRewarded(); } catch (e) { h('failed'); }
        return;
      }
      if (this.stub) {
        const mode = params.get('ad');
        if (!LOCAL || mode === 'error') { resolve(false); return; }
        if (mode === 'success') { resolve(true); return; }
        this.onPause('ad');
        stubOverlay(t('adStubReward'), mode === 'cancel' ? 'cancel' : 'choose', (ok) => { this.onResume('ad'); resolve(!!ok); });
        return;
      }
      this.ysdk.adv.showRewardedVideo({ callbacks: {
        onOpen: () => this.onPause('ad'),
        onRewarded: () => { rewarded = true; },
        onClose: () => { this.onResume('ad'); resolve(rewarded); },
        onError: () => { this.onResume('ad'); resolve(false); },
      } });
    });
  }

  // облако: CrazyGames — data module (1 МБ JSON), Playgama — bridge.storage, Пикабу — sdk.storage (синхронный, сам уходит на сервер); localStorage на них не пишем (правила платформ)
  get ownStorage() { return !this.cg && !this.pg && !this.pk; }
  async getData() {
    if (this.cg) { try { return JSON.parse(this.cg.data.getItem('save')); } catch (e) { return null; } }
    if (this.pg) { try { const r = await Promise.race([this.pg.storage.get(['save']), timeout(3000)]); return r && r[0] ? { save: typeof r[0] === 'string' ? JSON.parse(r[0]) : r[0] } : null; } catch (e) { return null; } }
    if (this.pk) { try { const v = this.pk.storage.get('save'); return v == null ? null : { save: typeof v === 'string' ? JSON.parse(v) : v }; } catch (e) { return null; } }
    if (!this.player) return null;
    try { return await Promise.race([this.player.getData(), timeout(3000)]); } catch (e) { return null; }
  }
  setData(data) {
    if (this.cg) { try { this.cg.data.setItem('save', JSON.stringify(data)); } catch (e) {} return; }
    if (this.pg) { try { this.pg.storage.set(['save'], [JSON.stringify(data.save)]).catch(() => {}); } catch (e) {} return; }
    if (this.pk) { try { this.pk.storage.set('save', JSON.stringify(data.save)); } catch (e) {} return; }
    if (!this.player) return;
    try { this.player.setData(data, true).catch(() => {}); } catch (e) {}
  }
}

// CrazyGames: запрос рекламы идёт не сразу (аукцион) — до adFinished/adError игру не трогаем: прозрачный слой поверх кадра
// ловит нажатия (требование CG «Block the UI»). Звук не глушим — это делает adStarted, когда реклама реально пошла
function blockUI() {
  const el = document.createElement('div');
  el.style.cssText = 'position:absolute;inset:0;z-index:9999;cursor:progress';
  document.getElementById('frame').appendChild(el);
  return () => el.remove();
}

// Заглушка рекламы для локального запуска
function stubOverlay(title, mode, done) {
  const el = document.createElement('div');
  el.className = 'ad-stub';
  el.innerHTML = `<div class="ad-box"><div class="ad-tag">AD</div><div class="ad-title">${title}</div><div class="ad-bar"><i></i></div><div class="ad-btns"></div></div>`;
  document.getElementById('frame').appendChild(el);
  const btns = el.querySelector('.ad-btns');
  const finish = (v) => { el.remove(); done(v); };
  if (mode === 'choose') {
    setTimeout(() => {
      const ok = document.createElement('button'); ok.className = 'btn green'; ok.textContent = t('adGet');
      const no = document.createElement('button'); no.className = 'btn ghost'; no.textContent = t('adSkip');
      ok.onclick = () => finish(true); no.onclick = () => finish(false);
      btns.append(ok, no);
    }, 900);
  } else {
    setTimeout(() => finish(mode !== 'cancel'), 1400);
  }
}

export const sdk = new SDK();
