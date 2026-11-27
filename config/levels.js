/* ============================================================
 * 牌桌等级（levels.js）：60 桌渐进难度
 * level = 牌桌档次：赌注递增、倍数递增、AI 牌技递增、目标分递增
 * ============================================================ */
window.GR_LEVELS = {
  TOTAL: 60,

  /** 由关卡号生成牌桌参数（1 起） */
  table(levelN) {
    const n = Math.max(1, Math.min(window.GR_LEVELS.TOTAL, levelN | 0));
    const tier = Math.floor((n - 1) / 5);              // 每 5 桌一个阶梯
    const antes = [50, 100, 200, 400, 800, 1500, 3000, 5000, 8000, 12000, 20000, 35000];
    const ante = antes[Math.min(tier, antes.length - 1)];
    return {
      level: n,
      ante: ante,                                       // 本桌赌注
      multiplier: 1 + Math.min(3, Math.floor(tier / 3)),// 最大倍数（连赢加成上限）
      aiSkill: Math.min(0.95, 0.35 + n * 0.011),        // AI 强度 0.35→0.95
      target: n <= 10 ? 30 : (n <= 30 ? 50 : 75),       // 先到目标分赢本桌
      name: 'T' + n,
    };
  },
};
