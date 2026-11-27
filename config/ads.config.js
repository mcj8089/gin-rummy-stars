/* ============================================================
 * 广告 / 埋点配置（对接 pipygames 官方 SDK）
 * SDK 远程优先，加载失败自动回落本地 lib/pipysdk.min.js
 * ============================================================ */
window.GR_ADS = {
  enabled: true,
  sdk: {
    src: 'https://pipygames.com/sdk/pipysdk.min.js',   // 线上 SDK
    localSrc: 'lib/pipysdk.min.js',                    // 本地兜底
    gameId: 'gin-rummy-stars',
  },
  analytics: {
    enabled: true,
    debug: false,
  },
  slots: {
    /* 每赢 2 局插一次插屏（不打断牌局节奏，只在局间结算后触发） */
    interstitialOnRoundEnd: { enabled: true, everyNRounds: 2 },
    /* 输掉整桌后看激励视频赢回一半赌注（可选） */
    rewardedComeback: { enabled: true },
  },
};
