/* ============================================================
 * Gin Rummy Stars — 全局配置（数值、手感、经济系统全部集中在这里改）
 * 设计分辨率固定 16:9 横屏 1280x720，禁止竖屏
 * ============================================================ */
window.GR_CONFIG = {
  gameName: 'Gin Rummy Stars',
  designWidth: 1280,
  designHeight: 720,

  /* 语言：'en' | 'zh'，由配置控制，游戏内无切换按钮，单语言渲染 */
  language: 'en',

  /* 分享地址（社媒带链） */
  shareUrl: 'https://pipygames.com/game/gin-rummy-stars',

  /* 存档 */
  save: { key: 'grs_save_v1' },

  /* 经济系统：筹码 / 赌注 / 奖励 */
  economy: {
    startCoins: 500,
    minBet: 50,
    /** 每赢一局奖励 = 赌注 × 倍数 × 奖励系数 */
    rewardFactor: 1.0,
    /** 破产补助（低于此数自动补足） */
    bailout: 200,
  },

  /* Gin Rummy 规则数值（严格经典规则） */
  rules: {
    handSize: 10,          // 每人手牌数
    knockLimit: 10,        // 敲牌死牌上限（≤10）
    ginPoints: 25,         // GIN 基础分
    undercutBonus: 25,     // 反敲（undercut）奖励分
    drawStockLimit: 2,     // 牌堆剩 ≤2 张则流局
    defaultTarget: 30,     // 默认目标分数（先到者赢下本桌）
  },

  /* 节奏 / 手感 */
  pace: {
    dealCardDelay: 90,     // 发牌间隔 ms
    aiThinkMin: 550,       // AI 思考下限 ms
    aiThinkMax: 1200,      // AI 思考上限 ms
    aiActionGap: 700,      // AI 摸/弃之间间隔 ms
    flyDur: 340,           // 卡牌飞行动画 ms
    flipDur: 260,          // 翻牌动画 ms
  },

  /* 新手引导 */
  guide: { enabled: true },
};
