/* 广告模块：加载 pipygames 官方 SDK（远程优先/本地兜底），插屏与激励视频封装
 * 兼容线上真实 SDK（window.PipyGames）与本地兜底桩（window.PipySDK） */
import { analytics } from './analytics.js';

const CFG = window.GR_ADS || { slots: {} };

function loadScript(src) {
  return new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = src;
    s.onload = resolve;
    s.onerror = reject;
    document.head.appendChild(s);
  });
}

/** 取当前可用的 SDK 门面：线上 PipyGames 优先，本地桩 PipySDK 兜底 */
function api() {
  return window.PipyGames || window.PipySDK || null;
}

export const ads = {
  ready: false,
  _roundCount: 0,

  async init() {
    if (!CFG.enabled) return;
    const s = CFG.sdk || {};
    try { await loadScript(s.src || 'https://pipygames.com/sdk/pipysdk.min.js'); }
    catch (e) {
      try { if (s.localSrc) await loadScript(s.localSrc); } catch (e2) { /* ignore */ }
    }
    const sdk = api();
    if (!sdk) return;
    try {
      if (sdk.ready) {
        const r = typeof sdk.ready === 'function' ? await Promise.resolve(sdk.ready()) : await Promise.resolve(sdk.ready);
        void r;
      }
      if (sdk.init) sdk.init({ gameId: s.gameId || 'gin-rummy-stars' });
      this.ready = true;
    } catch (e) { /* SDK 内部错误不阻塞游戏 */ }
  },

  /** 局间结算插屏（每 N 局一次，不打断牌局节奏） */
  maybeInterstitialOnRoundEnd(cb) {
    const slot = (CFG.slots || {}).interstitialOnRoundEnd;
    if (!slot || !slot.enabled) { cb && cb(); return; }
    this._roundCount++;
    if (this._roundCount % (slot.everyNRounds || 2) !== 0) { cb && cb(); return; }
    this.showInterstitial(cb);
  },

  /** 输掉整桌后激励视频：赢回一半赌注 */
  maybeRewardedComeback(cb) {
    const slot = (CFG.slots || {}).rewardedComeback;
    if (!slot || !slot.enabled) { cb && cb(false); return; }
    this.showRewarded((ok) => cb && cb(!!ok));
  },

  /** 包一层安全兜底：无论 SDK 内部行为如何，回调保证触发 */
  _safeCall(fn, cb, timeoutMs = 25000) {
    let done = false;
    const fire = () => { if (!done) { done = true; cb && cb(); } };
    const timer = setTimeout(fire, timeoutMs);
    try {
      fn((() => { clearTimeout(timer); fire(); }));
    } catch (e) { clearTimeout(timer); fire(); }
  },

  showInterstitial(cb) {
    const sdk = api();
    if (!sdk || !sdk.ads || !sdk.ads.showInterstitial) { cb && cb(); return; }
    analytics.adShown('interstitial');
    this._safeCall((done) => sdk.ads.showInterstitial({ gameId: (CFG.sdk || {}).gameId }, done), cb);
  },

  showRewarded(cb) {
    const sdk = api();
    if (!sdk || !sdk.ads || !sdk.ads.showRewarded) { cb && cb(false); return; }
    analytics.adShown('rewarded');
    this._safeCall((done) => sdk.ads.showRewarded({ gameId: (CFG.sdk || {}).gameId }, (res) => {
      const ok = res === true || (res && (res.completed || res.rewarded || res.ok));
      cb(!!ok);
    }), 45000);
  },
};
