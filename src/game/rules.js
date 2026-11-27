/* ============================================================
 * Gin Rummy 规则引擎（严格经典规则）
 * - 牌: {s:'H'|'D'|'C'|'S', r:1..13}  r1=A r11=J r12=Q r13=K
 * - 组合: 刻子 set（3-4 同点）+ 顺子 run（同花 3+ 连续，A 只作低张 A23）
 * - 死牌: 组合外的牌面值（A=1, J/Q/K=10）
 * - 敲牌: 死牌 ≤10；GIN: 死牌=0；贴牌: 对手可将死牌贴到敲牌者组合上（GIN 不可贴）
 * - 流局: 牌堆 ≤2 张
 * ============================================================ */
import { shuffle } from '../core/utils.js';

export const SUITS = ['H', 'D', 'C', 'S'];
export const SUIT_RED = { H: true, D: true, C: false, S: false };

export function newDeck() {
  const d = [];
  for (const s of SUITS) for (let r = 1; r <= 13; r++) d.push({ s, r });
  return shuffle(d);
}

export function cardValue(c) { return c.r === 1 ? 1 : (c.r > 10 ? 10 : c.r); }

export function cardId(c) { return c.s + c.r; }
export function sameCard(a, b) { return a.s === b.s && a.r === b.r; }

/* ---------------- 组合枚举 ---------------- */

/** 枚举手牌中所有可能的组合（不重叠约束由搜索处理） */
export function enumerateMelds(cards) {
  const melds = [];

  // 刻子：同点 3 张 / 4 张
  const byRank = {};
  for (const c of cards) (byRank[c.r] = byRank[c.r] || []).push(c);
  for (const r in byRank) {
    const g = byRank[r];
    if (g.length >= 3) melds.push(g.slice(0, 3));
    if (g.length >= 4) melds.push(g.slice(0, 4));
  }

  // 顺子：同花连续 ≥3（A 只作 1）
  for (const s of SUITS) {
    const suited = cards.filter((c) => c.s === s).sort((a, b) => a.r - b.r);
    for (let i = 0; i < suited.length; i++) {
      const run = [suited[i]];
      for (let j = i + 1; j < suited.length; j++) {
        if (suited[j].r === run[run.length - 1].r + 1) {
          run.push(suited[j]);
          if (run.length >= 3) melds.push(run.slice());
        } else if (suited[j].r !== run[run.length - 1].r) break;
      }
    }
  }
  return melds;
}

/** 生成melds 的去重键 */
function meldKey(m) { return m.map(cardId).sort().join(','); }

/**
 * 最优摆牌：DFS + (索引, 牌占用位图) 记忆化，精确最小化死牌（平手取组合数多者）
 * 返回 { melds: [][], deadwood: number, deadCards: [] }
 */
export function bestLayout(cards) {
  const n = cards.length;
  // 去重组合
  const seen = new Set();
  const melds = enumerateMelds(cards).filter((m) => {
    const k = meldKey(m);
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
  // 每张牌的位
  const bit = new Map();
  cards.forEach((c, i) => bit.set(cardId(c), i));

  const full = (1 << n) - 1;
  const visited = new Set();
  let best = null;
  const chosen = [];

  function dfs(idx, mask) {
    const key = idx * (full + 1) + mask;
    if (visited.has(key)) return;
    visited.add(key);
    if (idx >= melds.length) {
      const dw = n - popcount(mask);
      if (!best || dw < best.deadwood || (dw === best.deadwood && chosen.length > best.melds.length)) {
        const remCards = cards.filter((c, i) => !(mask & (1 << i)));
        best = { melds: chosen.map((m) => m.slice()), deadwood: dw, deadCards: remCards };
      }
      return;
    }
    dfs(idx + 1, mask);                       // 不选 melds[idx]
    const m = melds[idx];
    let mMask = 0, ok = true;
    for (const c of m) {
      const b = bit.get(cardId(c));
      if (mask & (1 << b)) { ok = false; break; }
      mMask |= (1 << b);
    }
    if (ok) {                                  // 选 melds[idx]
      chosen.push(m);
      dfs(idx + 1, mask | mMask);
      chosen.pop();
    }
  }
  dfs(0, 0);
  if (!best) best = { melds: [], deadwood: n, deadCards: cards.slice() };
  return best;
}

function popcount(x) { let c = 0; while (x) { x &= x - 1; c++; } return c; }

/** 手牌死牌值（快捷） */
export function deadwood(cards) { return bestLayout(cards).deadwood; }

/* ---------------- 贴牌（layoff） ---------------- */

/** 判断 card 能否贴入 melds；返回 {meldIndex, extendCard} 或 null */
export function findLayoff(card, melds) {
  for (let i = 0; i < melds.length; i++) {
    const m = melds[i];
    if (m[0].r === m[1].r && m[1].r === m[2].r) {
      // 刻子：同点且不足 4 张可贴
      if (card.r === m[0].r && m.length < 4) return { meldIndex: i };
    } else {
      // 顺子：同花且正好接在两端
      if (card.s !== m[0].s) continue;
      const rs = m.map((c) => c.r);
      const mn = Math.min(...rs), mx = Math.max(...rs);
      if (card.r === mn - 1 || card.r === mx + 1) return { meldIndex: i };
    }
  }
  return null;
}

/**
 * 对手的死牌自动贴牌（贪心：先贴高值牌）
 * 返回 { layoffs: [{card, meldIndex}], melds, remainDeadCards, deadwood }
 */
export function autoLayoff(deadCards, meldsIn) {
  const melds = meldsIn.map((m) => m.slice());
  const rest = deadCards.slice().sort((a, b) => cardValue(b) - cardValue(a));
  const layoffs = [];
  for (const c of rest) {
    const hit = findLayoff(c, melds);
    if (hit) {
      melds[hit.meldIndex].push(c);
      layoffs.push({ card: c, meldIndex: hit.meldIndex });
    }
  }
  const remain = rest.filter((c) => !layoffs.some((l) => sameCard(l.card, c)));
  const dw = remain.reduce((s, c) => s + cardValue(c), 0);
  return { layoffs, melds, deadCards: remain, deadwood: dw };
}

/* ---------------- 结算 ---------------- */

/**
 * 一局结算。knocker 携带 knockerHand（含已弃牌后的 10 张）
 * gin: knocker 死牌为 0
 * 返回 { knockerPoints, defenderPoints, reason:'gin'|'knock'|'undercut', detail }
 */
export function scoreShowdown(knockerHand, defenderHand, knockerIsPlayer, gin) {
  const kLayout = bestLayout(knockerHand);
  const dLayout = bestLayout(defenderHand);
  let kDead = kLayout.deadwood, dDead = dLayout.deadwood;
  let layoffs = [];
  let defenderDeadCards = dLayout.deadCards;
  if (!gin) {
    const off = autoLayoff(dLayout.deadCards, kLayout.melds);
    layoffs = off.layoffs;
    dDead = off.deadwood;
    defenderDeadCards = off.deadCards;
  }
  let knockerPoints, defenderPoints, reason;
  if (gin) {
    knockerPoints = window.GR_CONFIG.rules.ginPoints + dDead;
    defenderPoints = 0;
    reason = 'gin';
  } else if (dDead < kDead) {
    // 反敲 undercut
    defenderPoints = window.GR_CONFIG.rules.undercutBonus + (kDead - dDead);
    knockerPoints = 0;
    reason = 'undercut';
  } else {
    // 敲牌得分 = 对手死牌 − 敲牌者死牌
    knockerPoints = dDead - kDead;
    defenderPoints = 0;
    reason = 'knock';
  }
  return {
    knockerPoints, defenderPoints, reason,
    knockerLayout: kLayout, defenderLayout: dLayout,
    layoffs, defenderDeadCards, knockerDead: kDead, defenderDead: dDead, knockerIsPlayer,
  };
}

/* ---------------- 手牌排序（理牌：组合优先） ---------------- */
export const SUIT_ORDER = { S: 0, H: 1, C: 2, D: 3 };

export function sortHand(hand) {
  const layout = bestLayout(hand);
  const inMeld = new Set(layout.melds.flat().map(cardId));
  const suitRank = { S: 1, H: 2, D: 3, C: 4 };
  return hand.slice().sort((a, b) => {
    const am = inMeld.has(cardId(a)) ? 0 : 1;
    const bm = inMeld.has(cardId(b)) ? 0 : 1;
    if (am !== bm) return am - bm;
    if (am === 0) {
      const mi = layout.melds.findIndex((m) => m.some((c) => sameCard(c, a)));
      const mj = layout.melds.findIndex((m) => m.some((c) => sameCard(c, b)));
      if (mi !== mj) return mi - mj;
      return a.r - b.r;
    }
    if (suitRank[a.s] !== suitRank[b.s]) return suitRank[a.s] - suitRank[b.s];
    return a.r - b.r;
  });
}
