/* ============================================================
 * 游戏引擎：牌局状态机 + 卡牌实体动画 + 输入判定
 * 流程：发牌 → 玩家(摸牌→弃牌) ↔ AI → 敲牌/GIN → 结算 → 下一局
 * 所有布局基于 1280x720 设计坐标，主循环每帧调用 update+render。
 * ============================================================ */
import { newDeck, bestLayout, sortHand, scoreShowdown, cardValue, sameCard, cardId, deadwood } from './rules.js';
import { aiDrawChoice, aiDiscard, aiShouldKnock } from './ai.js';
import { drawCardFace, drawCardBack, CARD_W, CARD_H } from '../art/cards.js';
import { images } from '../art/assets.js';
import { audio } from '../core/audio.js';
import { analytics } from '../core/analytics.js';
import { rand, lerp } from '../core/utils.js';

const CFG = window.GR_CONFIG;

/* ---------- 设计坐标锚点 ---------- */
const DECK = { x: 968, y: 292 };        // 牌堆左上角
const DISC = { x: 826, y: 292 };        // 弃牌堆左上角
const OPP_Y = 128;                      // 对手手牌基线
const HAND_Y = 582;                     // 玩家手牌基线（左上角 y）
const HAND_CX = 600;                    // 玩家手牌中心 x
const OPP_CX = 640;

const DECK_W = CARD_W * 0.94, DECK_H = CARD_H * 0.94;

function now() { return performance.now(); }

export class Engine {
  constructor(canvas, hooks = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.hooks = hooks;
    this.state = 'idle';
    this.paused = false;
    this.scale = 1; this.dpr = 1;

    this.playerHand = [];   // 实体 {card,x,y,rot,scale,tx,ty,trot,faceUp,z,select}
    this.oppHand = [];
    this.discard = [];      // 弃牌堆（实体）
    this.stock = [];        // 牌值数组
    this.playerScore = 0;
    this.oppScore = 0;
    this.round = 0;
    this.selected = -1;
    this.tableN = 1;
    this.table = null;
    this.streak = 0;
    this.multiplier = 1;
    this.tutorialStep = -1;
    this.tutorialActive = false;
    this.seenCards = new Set();
    this.particles = [];
    this.banner = null;      // {text, sub, t0, dur}
    this._id = 0;
  }

  /* ================= 桌次 / 流程 ================= */

  startTable(n) {
    this.tableN = n;
    this.table = window.GR_LEVELS.table(n);
    this.playerScore = 0;
    this.oppScore = 0;
    this.round = 0;
    this.streak = 0;
    this.multiplier = 1;
    this._knockInfo = null;
    this._knockDirty = true;
    analytics.gameStart(n);
    this.startRound();
  }

  startRound() {
    this.round++;
    this.state = 'dealing';
    this.selected = -1;
    this.playerHand = [];
    this.oppHand = [];
    this.discard = [];
    this.particles = [];
    this.showdownData = null;
    this.seenCards = new Set();

    const deck = newDeck();
    this.stock = deck;
    // 发牌动画：交替发 10 张
    this._dealQueue = [];
    for (let i = 0; i < CFG.rules.handSize * 2; i++) {
      this._dealQueue.push({ to: i % 2 === 0 ? 'player' : 'opp', card: this.stock.pop(), t: i * CFG.pace.dealCardDelay });
    }
    this._dealT0 = now();
    this._dealt = false;
    audio.play('deal');
    this._setBanner(i18nFmt('roundN', { n: this.round }));
  }

  _finishDeal() {
    // 翻开首张弃牌
    const c = this.stock.pop();
    this._addDiscard(c, true, 0);
    audio.play('flip');
    this.seenCards.add(cardId(c));
    // 首攻：奇数局玩家先，偶数局 AI 先
    setTimeout(() => {
      if (this._destroyed) return;
      if (this.round % 2 === 1) this._beginPlayerTurn(true);
      else this._beginAiTurn();
    }, 420);
  }

  _beginPlayerTurn(first) {
    this.state = 'playerDraw';
    this._drawnThisTurn = false;
    this._turnFirst = !!first;
    // 引导
    if (this.tutorialActive && this.tutorialStep === 0) this._tut(0);
    this.hooks.onHud && this.hooks.onHud();
  }

  _beginAiTurn() {
    this.state = 'aiThink';
    this._aiTimer = rand(CFG.pace.aiThinkMin, CFG.pace.aiThinkMax);
    this.hooks.onHud && this.hooks.onHud();
  }

  /* ================= 实体与布局 ================= */

  _mkEntity(card, faceUp) {
    return { id: ++this._id, card, x: DECK.x, y: DECK.y, rot: 0, scale: 1, tx: DECK.x, ty: DECK.y, trot: 0, faceUp, z: 0, select: 0, w: CARD_W, h: CARD_H };
  }

  _layoutPlayerHand() {
    const n = this.playerHand.length;
    const overlap = n > 10 ? 54 : 60;
    const total = (n - 1) * overlap + CARD_W;
    const x0 = HAND_CX - total / 2;
    this.playerHand.forEach((e, i) => {
      const t = n > 1 ? (i / (n - 1)) - 0.5 : 0;
      e.tx = x0 + i * overlap;
      e.ty = HAND_Y - Math.abs(t) * 26 - (e.select ? 34 : 0);
      e.trot = t * 0.12;
      e.z = 10 + i;
    });
  }

  _layoutOppHand() {
    const n = this.oppHand.length;
    const w = 62, h = 88, overlap = n > 10 ? 34 : 38;
    const total = (n - 1) * overlap + w;
    const x0 = OPP_CX - total / 2;
    this.oppHand.forEach((e, i) => {
      const t = n > 1 ? (i / (n - 1)) - 0.5 : 0;
      e.tx = x0 + i * overlap;
      e.ty = OPP_Y - Math.abs(t) * 10;
      e.trot = t * 0.1;
      e.z = 10 + i;
      e.w = w; e.h = h;
    });
  }

  _addPlayerCard(card, faceUp = true) {
    const e = this._mkEntity(card, faceUp);
    this.playerHand.push(e);
    this._layoutPlayerHand();
    return e;
  }

  _addOppCard(card) {
    const e = this._mkEntity(card, false);
    this.oppHand.push(e);
    this._layoutOppHand();
    return e;
  }

  _addDiscard(card, faceUp, delay = 0) {
    const e = this._mkEntity(card, faceUp);
    e.tx = DISC.x + rand(-3, 3);
    e.ty = DISC.y + rand(-3, 3);
    e.trot = rand(-0.06, 0.06);
    e.z = 5 + this.discard.length;
    if (delay > 0) {
      e.x = DISC.x + 260; e.y = DISC.y + 420; e.rot = 0.6;
    }
    this.discard.push(e);
    if (faceUp) this.seenCards.add(cardId(card));
    return e;
  }

  /** 把已有实体转入弃牌堆（保留实体避免重复创建） */
  _toDiscard(e, faceUp) {
    e.select = 0;
    e.tx = DISC.x + rand(-3, 3);
    e.ty = DISC.y + rand(-3, 3);
    e.trot = rand(-0.06, 0.06);
    e.z = 100 + this.discard.length;
    e.w = CARD_W; e.h = CARD_H;
    this.discard.push(e);
    if (faceUp) this.seenCards.add(cardId(e.card));
    return e;
  }

  /* ================= 玩家操作 ================= */

  onTap(x, y) {
    if (this.paused) return;
    if (this.state === 'playerDraw') {
      // 摸牌堆
      if (this._inRect(x, y, DECK.x - 10, DECK.y - 10, DECK_W + 20, DECK_H + 20)) {
        this._playerDraw('stock');
        return;
      }
      // 弃牌堆顶
      const top = this.discard[this.discard.length - 1];
      if (top && !top._flying && this._inRect(x, y, DISC.x - 10, DISC.y - 10, DECK_W + 20, DECK_H + 20)) {
        this._playerDraw('discard');
        return;
      }
      // PASS 逻辑兜底（点中央区域=过牌摸堆）
    } else if (this.state === 'playerDiscard') {
      // 手牌选择：从最上层往下
      for (let i = this.playerHand.length - 1; i >= 0; i--) {
        const e = this.playerHand[i];
        if (this._inCard(x, y, e)) {
          if (this.selected === i) this._playerDiscard(i);
          else {
            this.selected = i;
            this.playerHand.forEach((p, j) => { p.select = j === i ? 1 : 0; });
            this._layoutPlayerHand();
            audio.play('ui_hover');
            if (this.tutorialActive && this.tutorialStep === 1) this._tut(1.5);
          }
          return;
        }
      }
    }
  }

  _inRect(x, y, rx, ry, rw, rh) { return x >= rx && x <= rx + rw && y >= ry && y <= ry + rh; }
  _inCard(x, y, e) {
    const w = CARD_W, h = CARD_H;
    // 简化包围盒（旋转角很小）
    return this._inRect(x, y, e.x - 6, e.y - 30, w + 12, h + 44);
  }

  _playerDraw(from) {
    if (this._drawnThisTurn) return;
    this._drawnThisTurn = true;
    let card;
    if (from === 'discard') {
      const top = this.discard.pop();
      card = top.card;
      audio.play('draw');
    } else {
      if (!this.stock.length) return this._endRoundDraw();
      card = this.stock.pop();
      audio.play('draw');
    }
    const e = this._addPlayerCard(card, true);
    e.x = from === 'discard' ? DISC.x : DECK.x;
    e.y = from === 'discard' ? DISC.y : DECK.y;
    e.faceUp = true;
    this.selected = -1;
    this.playerHand.forEach((p) => { p.select = 0; });
    this.state = 'playerDiscard';
    this._knockDirty = true;
    if (this.tutorialActive && this.tutorialStep === 0) this._tut(1);
    this.hooks.onHud && this.hooks.onHud();
  }

  /** PASS 按钮：弃掉明牌直接摸堆 */
  passAction() {
    if (this.state !== 'playerDraw' || this._drawnThisTurn) return;
    if (this.stock.length <= CFG.rules.drawStockLimit) {
      // 拒绝明牌且牌堆见底 → 流局判定放在弃牌后；此处直接摸堆
    }
    this._playerDraw('stock');
  }

  _playerDiscard(idx) {
    const e = this.playerHand.splice(idx, 1)[0];
    this._toDiscard(e, true);
    this.selected = -1;
    audio.play('discard');
    this._layoutPlayerHand();
    this.state = 'aiWait';
    this._knockDirty = true;
    if (this.tutorialActive && this.tutorialStep === 1) this._tut(2);
    this._afterDiscard(() => this._beginAiTurn());
  }

  _afterDiscard(next) {
    // 牌堆只剩 2 张 → 流局
    if (this.stock.length <= CFG.rules.drawStockLimit) {
      setTimeout(() => { if (!this._destroyed) this._endRoundDraw(); }, 600);
      return;
    }
    setTimeout(() => { if (!this._destroyed) next(); }, 500);
  }

  /** 玩家敲牌：选择最优弃牌（面朝下），进入结算 */
  knockAction() {
    if (this.state !== 'playerDiscard' || this.playerHand.length !== CFG.rules.handSize + 1) return;
    let bestIdx = -1, bestDw = Infinity, bestV = -1;
    for (let i = 0; i < this.playerHand.length; i++) {
      const rest = this.playerHand.filter((_, j) => j !== i).map((e) => e.card);
      const dw = bestLayout(rest).deadwood;
      if (dw < bestDw || (dw === bestDw && cardValue(this.playerHand[i].card) > bestV)) {
        bestDw = dw; bestIdx = i; bestV = cardValue(this.playerHand[i].card);
      }
    }
    if (bestDw > CFG.rules.knockLimit) return;
    const gin = bestDw === 0;
    const e = this.playerHand.splice(bestIdx, 1)[0];
    this._toDiscard(e, false);   // 敲牌弃牌面朝下
    audio.play(gin ? 'gin' : 'knock');
    analytics.knock(this.tableN, gin);
    if (gin) this._burst(true);
    if (this.tutorialActive) this._tut(2);   // 敲牌即视为引导完成
    this._layoutPlayerHand();
    this.state = 'showdown';
    this._knockDirty = true;
    setTimeout(() => { if (!this._destroyed) this._showdown('player', gin); }, 900);
    this.hooks.onHud && this.hooks.onHud();
  }

  _endRoundDraw() {
    this.state = 'roundEnd';
    audio.play('flip');
    this._setBanner(tr('drawHand'), '');
    analytics.roundEnd(this.tableN, this.round, 'draw');
    setTimeout(() => { if (!this._destroyed) this.hooks.onRoundEnd && this.hooks.onRoundEnd({ result: 'draw' }); }, 1400);
  }

  /* ================= AI ================= */

  _aiUpdate(dt) {
    this._aiTimer -= dt * 1000;
    if (this.state === 'aiThink' && this._aiTimer <= 0) {
      const skill = this.table.aiSkill;
      const top = this.discard.length ? this.discard[this.discard.length - 1].card : null;
      const hand = this.oppHand.map((e) => e.card);
      const choice = aiDrawChoice(hand, top, skill);
      // 摸牌
      if (choice === 'discard' && top) {
        this.discard.pop();
        this._addOppCard(top);
        this.oppHand[this.oppHand.length - 1].faceUp = false;
      } else {
        if (!this.stock.length) return this._endRoundDraw();
        this._addOppCard(this.stock.pop());
      }
      audio.play('draw');
      this.state = 'aiDiscard';
      this._aiTimer = CFG.pace.aiActionGap;
    } else if (this.state === 'aiDiscard' && this._aiTimer <= 0) {
      const skill = this.table.aiSkill;
      const hand = this.oppHand.map((e) => e.card);
      const k = aiShouldKnock(hand, skill);
      if (k.knock) {
        // 敲牌：弃一张死牌（面朝下）
        let bestCard = null, bestDw = Infinity, bestV = -1;
        for (const c of hand) {
          const rest = hand.filter((x) => !sameCard(x, c));
          const dw = bestLayout(rest).deadwood;
          if (dw < bestDw || (dw === bestDw && cardValue(c) > bestV)) { bestDw = dw; bestCard = c; bestV = cardValue(c); }
        }
        const gin = bestDw === 0;
        const idx = this.oppHand.findIndex((e) => sameCard(e.card, bestCard));
        const e = this.oppHand.splice(idx, 1)[0];
        this._toDiscard(e, false);
        this._layoutOppHand();
        audio.play(gin ? 'gin' : 'knock');
        analytics.knock(this.tableN, gin);
        if (gin) this._burst(false);
        if (this.tutorialActive) this._tut(2);
        this.state = 'showdown';
        setTimeout(() => { if (!this._destroyed) this._showdown('opp', gin); }, 900);
      } else {
        const drop = aiDiscard(hand, skill);
        const idx = this.oppHand.findIndex((e) => sameCard(e.card, drop));
        const e = this.oppHand.splice(idx, 1)[0];
        this._toDiscard(e, true);
        this._layoutOppHand();
        audio.play('discard');
        this.state = 'playerWait';
        this._afterDiscard(() => this._beginPlayerTurn(false));
      }
      this.hooks.onHud && this.hooks.onHud();
    }
  }

  /* ================= 结算 ================= */

  _showdown(knocker, gin) {
    const knockerIsPlayer = knocker === 'player';
    const kHand = knockerIsPlayer ? this.playerHand.map((e) => e.card) : this.oppHand.map((e) => e.card);
    const dHand = knockerIsPlayer ? this.oppHand.map((e) => e.card) : this.playerHand.map((e) => e.card);
    const res = scoreShowdown(kHand, dHand, knockerIsPlayer, gin);
    this.showdownData = res;
    // 记分
    if (knockerIsPlayer) this.playerScore += res.knockerPoints;
    else this.oppScore += res.knockerPoints;
    if (res.reason === 'undercut') {
      if (knockerIsPlayer) this.oppScore += res.defenderPoints;
      else this.playerScore += res.defenderPoints;
    }
    this.state = 'roundEnd';
    analytics.roundEnd(this.tableN, this.round, res.reason);
    const target = this.table.target;
    const matchOver = this.playerScore >= target || this.oppScore >= target;
    setTimeout(() => {
      if (this._destroyed) return;
      this.hooks.onRoundEnd && this.hooks.onRoundEnd({ result: res.reason, data: res, matchOver });
    }, 1500);
  }

  /** 下一局（结算面板按钮触发） */
  nextRound() {
    if (this.playerScore >= this.table.target) return this.endMatch(true);
    if (this.oppScore >= this.table.target) return this.endMatch(false);
    this.startRound();
  }

  endMatch(win) {
    this.state = 'matchEnd';
    const eco = CFG.economy;
    let delta;
    if (win) {
      this.streak++;
      this.multiplier = Math.min(this.table.multiplier, 1 + (this.streak - 1));
      delta = Math.round(this.table.ante * this.multiplier * eco.rewardFactor);
      storageRef().addCoins(delta);
      storageRef().addWin();
      audio.play('win');
      this._burst(true);
      analytics.gameEnd(this.tableN, true);
    } else {
      this.streak = 0;
      this.multiplier = 1;
      delta = -this.table.ante;
      storageRef().addCoins(delta);
      audio.play('lose');
      analytics.gameEnd(this.tableN, false);
    }
    storageRef().setTable(win ? this.tableN + 1 : this.tableN);
    this.hooks.onMatchEnd && this.hooks.onMatchEnd({ win, delta, mult: this.multiplier });
  }

  /** 激励视频赢回一半赌注 */
  comebackReward() {
    const back = Math.round(this.table.ante / 2);
    storageRef().addCoins(back);
    return back;
  }

  /* ================= 引导 / 状态辅助 ================= */

  startTutorial() {
    this.tutorialActive = true;
    this.tutorialStep = 0;
  }

  skipTutorial() {
    this.tutorialActive = false;
    this.tutorialStep = -1;
    storageRef().data.tutorialSeen = true;
    storageRef().save();
    this.hooks.onTutorial && this.hooks.onTutorial(null);
  }

  _tut(step) {
    this.tutorialStep = step;
    this.hooks.onTutorial && this.hooks.onTutorial(step);
    if (step >= 2) {
      // 引导完成
      this.tutorialActive = false;
      this.tutorialStep = -1;
      storageRef().data.tutorialSeen = true;
      storageRef().save();
      this.hooks.onTutorial && this.hooks.onTutorial(null);
    }
  }

  /** 玩家当前死牌（10 或 11 张时的最优） */
  playerDeadwood() {
    return deadwood(this.playerHand.map((e) => e.card));
  }

  /** 敲牌可行性（带缓存，仅在摸牌/弃牌后重算） */
  canKnock() {
    if (!this._knockDirty && this._knockInfo) return this._knockInfo;
    this._knockDirty = false;
    let info = { ok: false, gin: false, dw: 999 };
    if (this.state === 'playerDiscard') {
      const cards = this.playerHand.map((e) => e.card);
      let best = Infinity;
      for (let i = 0; i < cards.length; i++) {
        const rest = cards.filter((_, j) => j !== i);
        best = Math.min(best, bestLayout(rest).deadwood);
      }
      info = { ok: best <= CFG.rules.knockLimit, gin: best === 0, dw: best };
    }
    this._knockInfo = info;
    return info;
  }

  sortAction() {
    if (this.state !== 'playerDraw' && this.state !== 'playerDiscard') return;
    const cards = sortHand(this.playerHand.map((e) => e.card));
    // 按排序结果重排实体
    for (const c of cards) {
      const e = this.playerHand.find((p) => sameCard(p.card, c));
      const i = this.playerHand.indexOf(e);
      this.playerHand.splice(i, 1);
      this.playerHand.push(e);
    }
    this.playerHand.forEach((p) => { p.select = 0; });
    this.selected = -1;
    this._layoutPlayerHand();
    audio.play('flip');
  }

  setPaused(p) { this.paused = p; }

  _setBanner(text, sub) { this.banner = { text, sub: sub || '', t0: now(), dur: 1800 }; }

  _burst(big) {
    for (let i = 0; i < (big ? 60 : 30); i++) {
      const a = rand(0, Math.PI * 2), sp = rand(60, big ? 420 : 260);
      this.particles.push({
        x: this.canvas.width / (2 * (this.dpr || 1)), y: 300,
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 80,
        life: rand(0.6, 1.4), t: 0, size: rand(3, big ? 9 : 6),
        hue: rand(35, 60), star: Math.random() < 0.5,
      });
    }
  }

  /* ================= 主循环 ================= */

  update(dt) {
    if (this.paused) return;
    // 发牌推进
    if (this.state === 'dealing') {
      const t = now() - this._dealT0;
      while (this._dealQueue.length && this._dealQueue[0].t <= t) {
        const d = this._dealQueue.shift();
        if (d.to === 'player') {
          const e = this._addPlayerCard(d.card, true);
          e.x = DECK.x; e.y = DECK.y;
          audio.play('deal', { vol: 0.5 });
        } else {
          const e = this._addOppCard(d.card);
          e.x = DECK.x; e.y = DECK.y;
          audio.play('deal', { vol: 0.35 });
        }
      }
      if (!this._dealQueue.length && !this._dealt) {
        this._dealt = true;
        setTimeout(() => { if (!this._destroyed) this._finishDeal(); }, 350);
        this.state = 'dealing2';
      }
    }
    if (this.state === 'aiThink' || this.state === 'aiDiscard') this._aiUpdate(dt);

    // 实体缓动
    const k = 1 - Math.pow(0.0008, dt);
    for (const e of this.playerHand.concat(this.oppHand, this.discard)) {
      e.x = lerp(e.x, e.tx, k);
      e.y = lerp(e.y, e.ty, k);
      e.rot = lerp(e.rot, e.trot, k);
    }
    // 粒子
    for (const p of this.particles) {
      p.t += dt;
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.vy += 500 * dt;
    }
    this.particles = this.particles.filter((p) => p.t < p.life);
  }

  render() {
    const ctx = this.ctx;
    const W = CFG.designWidth, H = CFG.designHeight;
    ctx.save();
    ctx.scale(this.dpr, this.dpr);
    // 背景
    const bg = images['bg_table'];
    if (bg) ctx.drawImage(bg, 0, 0, W, H);
    else {
      const g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, '#241040'); g.addColorStop(1, '#0d5c33');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    }

    // ---- 对手手牌 ----
    for (const e of this.oppHand) this._drawEntity(ctx, e, false);
    // ---- 牌堆 ----
    const stockN = this.stock.length;
    for (let i = 0; i < Math.min(3, stockN); i++) {
      drawCardBack(ctx, DECK.x + i * 2.5, DECK.y - i * 2.5, DECK_W, DECK_H);
    }
    if (stockN > 0) {
      // 牌堆数量徽标
      ctx.save();
      ctx.fillStyle = 'rgba(20,8,40,0.85)';
      ctx.beginPath();
      ctx.roundRect ? ctx.roundRect(DECK.x + 14, DECK.y + DECK_H - 6, 66, 26, 13) : ctx.rect(DECK.x + 14, DECK.y + DECK_H - 6, 66, 26);
      ctx.fill();
      ctx.strokeStyle = 'rgba(212,175,90,0.9)';
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.fillStyle = '#ffe9a8';
      ctx.font = '700 15px Arial';
      ctx.textAlign = 'center';
      ctx.fillText('▶ ' + stockN, DECK.x + 47, DECK.y + DECK_H + 13);
      ctx.restore();
    }
    // ---- 弃牌堆 ----
    for (const e of this.discard) this._drawEntity(ctx, e, true);

    // ---- 可摸提示光圈 ----
    if (this.state === 'playerDraw' && !this._drawnThisTurn) {
      const pulse = (Math.sin(now() / 300) + 1) / 2;
      const top = this.discard[this.discard.length - 1];
      ctx.save();
      ctx.lineWidth = 3 + pulse * 2;
      ctx.strokeStyle = 'rgba(255,230,120,' + (0.45 + pulse * 0.4) + ')';
      ctx.beginPath();
      this._rr(ctx, DECK.x - 6, DECK.y - 6, DECK_W + 12, DECK_H + 12, 10);
      ctx.stroke();
      if (top && !top._flying) {
        ctx.strokeStyle = 'rgba(140,255,180,' + (0.35 + pulse * 0.35) + ')';
        ctx.beginPath();
        this._rr(ctx, DISC.x - 6, DISC.y - 6, DECK_W + 12, DECK_H + 12, 10);
        ctx.stroke();
      }
      ctx.restore();
    }

    // ---- 玩家手牌 ----
    for (const e of this.playerHand) this._drawEntity(ctx, e, true);

    // ---- 玩家手牌阴影托盘 ----
    // （略：由背景提供）

    // ---- 敲牌可用提示 ----
    const kn = this.canKnock();
    if (kn.ok && this.state === 'playerDiscard') {
      const pulse = (Math.sin(now() / 260) + 1) / 2;
      ctx.save();
      ctx.strokeStyle = 'rgba(120,255,170,' + (0.5 + pulse * 0.5) + ')';
      ctx.lineWidth = 3;
      ctx.font = '800 17px Arial';
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(120,255,170,' + (0.75 + pulse * 0.25) + ')';
      const label = kn.gin ? tr('ginReady') : tr('knockReady');
      ctx.fillText(label, HAND_CX, HAND_Y - 92);
      ctx.restore();
    }

    // ---- 横幅 ----
    if (this.banner) {
      const t = (now() - this.banner.t0) / this.banner.dur;
      if (t < 1) {
        const a = t < 0.15 ? t / 0.15 : (t > 0.8 ? (1 - t) / 0.2 : 1);
        ctx.save();
        ctx.globalAlpha = a * 0.95;
        ctx.textAlign = 'center';
        ctx.font = '900 46px "Arial Black", Arial';
        ctx.lineWidth = 8;
        ctx.strokeStyle = 'rgba(30,10,50,0.8)';
        const g = ctx.createLinearGradient(0, 250, 0, 310);
        g.addColorStop(0, '#ffe9a8'); g.addColorStop(1, '#f7b733');
        ctx.fillStyle = g;
        ctx.strokeText(this.banner.text, W / 2, 300);
        ctx.fillText(this.banner.text, W / 2, 300);
        if (this.banner.sub) {
          ctx.font = '700 24px Arial';
          ctx.fillStyle = '#fff';
          ctx.strokeText(this.banner.sub, W / 2, 336);
          ctx.fillText(this.banner.sub, W / 2, 336);
        }
        ctx.restore();
      } else this.banner = null;
    }

    // ---- 粒子 ----
    for (const p of this.particles) {
      const a = 1 - p.t / p.life;
      ctx.save();
      ctx.globalAlpha = a;
      ctx.translate(p.x, p.y);
      ctx.fillStyle = 'hsl(' + p.hue + ',95%,' + (60 + a * 20) + '%)';
      if (p.star) {
        ctx.rotate(p.t * 6);
        const s = p.size;
        ctx.beginPath();
        for (let i = 0; i < 5; i++) {
          const ang = (i / 5) * Math.PI * 2 - Math.PI / 2;
          ctx.lineTo(Math.cos(ang) * s * 2, Math.sin(ang) * s * 2);
          const a2 = ang + Math.PI / 5;
          ctx.lineTo(Math.cos(a2) * s * 0.9, Math.sin(a2) * s * 0.9);
        }
        ctx.closePath(); ctx.fill();
      } else {
        ctx.beginPath(); ctx.arc(0, 0, p.size, 0, 7); ctx.fill();
      }
      ctx.restore();
    }

    ctx.restore();
  }

  _rr(ctx, x, y, w, h, r) {
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y); ctx.arcTo(x + w, y, x + w, y + r, r);
    ctx.lineTo(x + w, y + h - r); ctx.arcTo(x + w, y + h, x + w - r, y + h, r);
    ctx.lineTo(x + r, y + h); ctx.arcTo(x, y + h, x, y + h - r, r);
    ctx.lineTo(x, y + r); ctx.arcTo(x, y, x + r, y, r);
    ctx.closePath();
  }

  _drawEntity(ctx, e, allowFace) {
    const w = e.w || CARD_W, h = e.h || CARD_H;
    ctx.save();
    ctx.translate(e.x + w / 2, e.y + h / 2);
    ctx.rotate(e.rot);
    const sc = e.scale || 1;
    ctx.scale(sc, sc);
    ctx.shadowColor = 'rgba(0,0,0,0.4)';
    ctx.shadowBlur = 10;
    ctx.shadowOffsetY = 5;
    if (e.faceUp && allowFace) drawCardFace(ctx, e.card, -w / 2, -h / 2, w, h);
    else drawCardBack(ctx, -w / 2, -h / 2, w, h);
    ctx.restore();
  }
}

/* ---------- 引擎侧文案快捷（避免与 core/i18n 模块重名） ---------- */
function tr(key, vars) {
  let s = (window.GR_LOCALES[(window.GR_CONFIG.language === 'zh') ? 'zh' : 'en'] || {})[key]
    || window.GR_LOCALES.en[key] || key;
  if (vars) for (const k in vars) s = s.replace('{' + k + '}', vars[k]);
  return s;
}
function i18nFmt(key, vars) { return tr(key, vars); }
function storageRef() {
  // 避免循环依赖：从 window 上取（main.js 挂载）
  return window.__GRS.storage;
}
