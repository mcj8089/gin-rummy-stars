/* ============================================================
 * AI 对手（Vera）：摸牌 / 弃牌 / 敲牌决策
 * skill ∈ [0,1]：低分段会犯错（随机弃牌、漏看好牌），高分段接近贪心最优
 * ============================================================ */
import { cardValue, bestLayout, sameCard } from './rules.js';
import { rand, randInt } from '../core/utils.js';

/** 是否拿弃牌堆顶：拿后死牌是否更低 / 能否入组合 */
export function wantDiscard(hand, top, skill) {
  if (!top) return { take: false, gain: 0 };
  const withOut = bestLayout(hand).deadwood;
  const withIn = bestLayout(hand.concat([top])).deadwood;
  const gain = withOut - withIn;
  // 明显好牌必拿；边缘牌按技能概率判断
  const take = gain > 0 ? true : (gain === 0 && rand(0, 1) < 0.25 * skill);
  return { take: gain > 0 || (gain === 0 && Math.random() < 0.2 * skill), gain };
}

/** 摸牌堆牌不可见：直接从手牌期望出发（不偷看） */
export function aiDrawChoice(hand, top, skill) {
  const r = wantDiscard(hand, top, skill);
  return r.take ? 'discard' : 'stock';
}

/** 弃牌选择：枚举弃哪张死牌最小（平手弃高值牌），低技能加噪声 */
export function aiDiscard(hand, skill) {
  let best = null, bestDw = Infinity;
  const order = hand.slice().sort(() => Math.random() - 0.5);
  for (const c of order) {
    const rest = hand.filter((x) => !sameCard(x, c));
    const dw = bestLayout(rest).deadwood * 100 - cardValue(c); // 同死牌时弃高牌
    if (dw < bestDw) { bestDw = dw; best = c; }
  }
  // 低技能：一定概率弃次优
  if (Math.random() > skill * 0.9 + 0.08) {
    const rest = hand.filter((x) => !sameCard(x, best));
    const safe = rest.filter((c) => bestLayout(rest.filter((x) => !sameCard(x, c))).deadwood <= bestLayout(rest).deadwood + 2);
    if (safe.length) return safe[randInt(0, safe.length - 1)];
  }
  return best || hand[0];
}

/** 是否敲牌：死牌 ≤10 即可；高手死牌很低时更倾向等 GIN */
export function aiShouldKnock(hand, skill) {
  const layout = bestLayout(hand);
  if (layout.deadwood === 0) return { knock: true, gin: true, layout };
  if (layout.deadwood > 10) return { knock: false, gin: false, layout };
  // 死牌 ≤2 且技艺高：继续等 GIN 的概率
  const greedy = layout.deadwood <= 2 ? skill * 0.45 : 0;
  if (Math.random() < greedy) return { knock: false, gin: false, layout };
  return { knock: true, gin: false, layout };
}

/** AI 一整步（思考后调用）：返回 {action:'take'|'stock'|'knock', discard} */
export function aiStep(hand, top, skill) {
  const choice = aiDrawChoice(hand, top, skill);
  let next = hand.slice();
  if (choice === 'discard') next.push(top);
  const k = aiShouldKnock(next, skill);
  if (k.knock) return { action: 'knock', gin: k.gin };
  const drop = aiDiscard(next, skill);
  return { action: choice, discard: drop };
}
