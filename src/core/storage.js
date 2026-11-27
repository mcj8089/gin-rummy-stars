/* 本地存档：筹码、牌桌进度、设置（localStorage + SDK 云存档兜底） */
const CFG = window.GR_CONFIG;

function defaults() {
  return {
    coins: CFG.economy.startCoins,     // 筹码
    table: 1,                          // 当前牌桌（1 起）
    wins: 0,                           // 总胜场
    settings: { sound: true },
    tutorialSeen: false,
  };
}

export const storage = {
  data: null,

  load() {
    let raw = null;
    try { raw = localStorage.getItem(CFG.save.key); } catch (e) { /* 隐私模式 */ }
    if (!raw && window.PipySDK && window.PipySDK.data && window.PipySDK.data.get) {
      try { raw = window.PipySDK.data.get(CFG.save.key); } catch (e) { /* ignore */ }
    }
    this.data = Object.assign(defaults(), raw ? safeParse(raw) : {});
    this.data.settings = Object.assign({ sound: true }, this.data.settings || {});
    return this.data;
  },

  save() {
    const raw = JSON.stringify(this.data);
    try { localStorage.setItem(CFG.save.key, raw); } catch (e) { /* ignore */ }
    if (window.PipySDK && window.PipySDK.data && window.PipySDK.data.set) {
      try { window.PipySDK.data.set(CFG.save.key, raw); } catch (e) { /* ignore */ }
    }
  },

  addCoins(n) {
    this.data.coins = Math.max(0, this.data.coins + n);
    // 破产补助：低于起注额自动补足，保证游戏可以继续
    if (this.data.coins < CFG.economy.minBet) {
      this.data.coins = CFG.economy.bailout;
    }
    this.save();
  },

  setTable(n) { this.data.table = Math.max(1, n); this.save(); },
  addWin() { this.data.wins++; this.save(); },

  reset() { this.data = defaults(); this.save(); },
};

function safeParse(raw) {
  try { return typeof raw === 'string' ? JSON.parse(raw) : raw; } catch (e) { return null; }
}
