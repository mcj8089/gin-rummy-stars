/* ============================================================
 * 卡牌渲染：程序化牌面（矢量花色/经典点数阵型）+ AI 生成 J/Q/K 人像
 * 牌背使用 AI 生成图。全部离线绘制，无外部资源依赖。
 * ============================================================ */
import { images } from './assets.js';
import { SUIT_RED } from '../game/rules.js';

export const CARD_W = 96;
export const CARD_H = 136;

const COURT_KEY = { H: { 11: 'court_HJ', 12: 'court_HQ', 13: 'court_HK' }, D: { 11: 'court_DJ', 12: 'court_DQ', 13: 'court_DK' }, C: { 11: 'court_CJ', 12: 'court_CQ', 13: 'court_CK' }, S: { 11: 'court_SJ', 12: 'court_SQ', 13: 'court_SK' } };
export const RANK_TXT = { 1: 'A', 11: 'J', 12: 'Q', 13: 'K' };

const RED = '#c8102e';
const BLACK = '#232838';

/* ---------- 圆角矩形（不 beginPath，可追加子路径） ---------- */
export function pathRoundRect(ctx, x, y, w, h, r) {
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.arcTo(x + w, y, x + w, y + r, r);
  ctx.lineTo(x + w, y + h - r);
  ctx.arcTo(x + w, y + h, x + w - r, y + h, r);
  ctx.lineTo(x + r, y + h);
  ctx.arcTo(x, y + h, x, y + h - r, r);
  ctx.lineTo(x, y + r);
  ctx.arcTo(x, y, x + r, y, r);
  ctx.closePath();
}

/* ---------- 矢量花色 ---------- */
export function drawSuit(ctx, suit, x, y, s, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s / 100, s / 100);   // 以 100 为基准尺寸
  ctx.fillStyle = color;
  ctx.beginPath();
  if (suit === 'H') {
    ctx.moveTo(0, 34);
    ctx.bezierCurveTo(-52, -14, -34, -48, 0, -22);
    ctx.bezierCurveTo(34, -48, 52, -14, 0, 34);
  } else if (suit === 'D') {
    ctx.moveTo(0, -46);
    ctx.lineTo(30, 0);
    ctx.lineTo(0, 46);
    ctx.lineTo(-30, 0);
    ctx.closePath();
  } else if (suit === 'S') {
    ctx.moveTo(0, -44);
    ctx.bezierCurveTo(-44, -6, -36, 22, -4, 18);
    ctx.bezierCurveTo(-10, 32, -16, 38, -22, 42);
    ctx.lineTo(22, 42);
    ctx.bezierCurveTo(16, 38, 10, 32, 4, 18);
    ctx.bezierCurveTo(36, 22, 44, -6, 0, -44);
  } else { // C 梅花：三圆+茎
    ctx.arc(0, -18, 20, 0, Math.PI * 2);
    ctx.moveTo(-20, 8); ctx.arc(-18, 8, 20, 0, Math.PI * 2);
    ctx.moveTo(2, 8); ctx.arc(18, 8, 20, 0, Math.PI * 2);
    ctx.moveTo(0, 8); ctx.arc(0, 6, 14, 0, Math.PI * 2);
    ctx.moveTo(-5, 10); ctx.quadraticCurveTo(-8, 32, -16, 42);
    ctx.lineTo(8, 42); ctx.quadraticCurveTo(4, 30, 5, 10);
  }
  ctx.fill();
  ctx.restore();
}

function suitColor(suit) { return SUIT_RED[suit] ? RED : BLACK; }

/* ---------- 点数阵型（单位坐标） ---------- */
const PIPS = {
  2: [[.5, .18], [.5, .82, 1]],
  3: [[.5, .18], [.5, .5], [.5, .82, 1]],
  4: [[.28, .18], [.72, .18], [.28, .82, 1], [.72, .82, 1]],
  5: [[.28, .18], [.72, .18], [.5, .5], [.28, .82, 1], [.72, .82, 1]],
  6: [[.28, .18], [.72, .18], [.28, .5], [.72, .5], [.28, .82, 1], [.72, .82, 1]],
  7: [[.28, .18], [.72, .18], [.5, .34], [.28, .5], [.72, .5], [.28, .82, 1], [.72, .82, 1]],
  8: [[.28, .18], [.72, .18], [.5, .34], [.28, .5], [.72, .5], [.5, .66, 1], [.28, .82, 1], [.72, .82, 1]],
  9: [[.28, .16], [.72, .16], [.28, .39], [.72, .39], [.5, .5], [.28, .61, 1], [.72, .61, 1], [.28, .84, 1], [.72, .84, 1]],
  10: [[.28, .16], [.72, .16], [.5, .275], [.28, .39], [.72, .39], [.28, .61, 1], [.72, .61, 1], [.5, .725, 1], [.28, .84, 1], [.72, .84, 1]],
};

/** 绘制一张正面朝上的牌（x,y 为左上角，w/h 目标尺寸） */
export function drawCardFace(ctx, card, x, y, w, h, opts = {}) {
  const r = Math.max(6, w * 0.1);
  ctx.save();
  // 底板：白色微渐变 + 描边（含材质高光）
  const g = ctx.createLinearGradient(x, y, x, y + h);
  g.addColorStop(0, '#fffdf6');
  g.addColorStop(0.55, '#ffffff');
  g.addColorStop(1, '#f3ecdd');
  ctx.beginPath();
  pathRoundRect(ctx, x, y, w, h, r);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.lineWidth = Math.max(1, w * 0.02);
  ctx.strokeStyle = 'rgba(90,70,40,0.35)';
  ctx.stroke();
  // 内框金线
  ctx.beginPath();
  pathRoundRect(ctx, x + w * 0.045, y + h * 0.03, w * 0.91, h * 0.94, r * 0.72);
  ctx.strokeStyle = 'rgba(190,150,60,0.35)';
  ctx.lineWidth = Math.max(0.8, w * 0.012);
  ctx.stroke();

  const col = suitColor(card.s);
  const rt = RANK_TXT[card.r] || String(card.r);

  // 左上角标（rank + suit）
  const ix = x + w * 0.1, iy = y + h * 0.085;
  ctx.fillStyle = col;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.font = '900 ' + Math.round(w * 0.21) + 'px "Arial Black", Arial';
  ctx.fillText(rt, ix, iy + h * 0.075);
  drawSuit(ctx, card.s, ix, iy + h * 0.115, w * 0.15, col);

  // 右下角标（旋转 180°）
  ctx.save();
  ctx.translate(x + w * 0.9, y + h * 0.915);
  ctx.rotate(Math.PI);
  ctx.fillStyle = col;
  ctx.fillText(rt, 0, h * 0.075);
  drawSuit(ctx, card.s, 0, h * 0.115, w * 0.15, col);
  ctx.restore();

  // 中央区域
  const cx = x + w / 2, cy = y + h / 2;
  if (card.r >= 11) {
    // J/Q/K：AI 生成人像
    const img = images[COURT_KEY[card.s][card.r]];
    if (img) {
      const iw = w * 0.74, ih = h * 0.56;
      ctx.drawImage(img, cx - iw / 2, y + h * 0.185, iw, ih);
    } else {
      drawSuit(ctx, card.s, cx, cy, w * 0.4, col);
    }
    // 花色徽记点缀
    drawSuit(ctx, card.s, cx, y + h * 0.815, w * 0.13, col);
  } else if (card.r === 1) {
    // A：中央大花色
    drawSuit(ctx, card.s, cx, cy, w * 0.42, col);
  } else {
    const pips = PIPS[card.r];
    const pw = w * 0.16;
    for (const p of pips) {
      const flip = p[2] === 1;
      const px = x + w * p[0], py = y + h * p[1];
      ctx.save();
      ctx.translate(px, py);
      if (flip) ctx.rotate(Math.PI);
      drawSuit(ctx, card.s, 0, 0, pw, col);
      ctx.restore();
    }
  }
  ctx.restore();
}

/** 牌背（AI 生成图 + 金边） */
export function drawCardBack(ctx, x, y, w, h) {
  const r = Math.max(6, w * 0.1);
  ctx.save();
  ctx.beginPath();
  pathRoundRect(ctx, x, y, w, h, r);
  const img = images['card_back'];
  if (img) {
    ctx.save();
    ctx.clip();
    // cover 模式
    const ir = img.width / img.height, tr = w / h;
    let dw, dh;
    if (ir > tr) { dh = h; dw = h * ir; } else { dw = w; dh = w / ir; }
    ctx.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
    ctx.restore();
  } else {
    ctx.fillStyle = '#3a1d6e';
    ctx.fill();
  }
  ctx.lineWidth = Math.max(1, w * 0.025);
  ctx.strokeStyle = 'rgba(212,175,90,0.9)';
  ctx.stroke();
  ctx.restore();
}

/** 盖着的暗牌（对手弃牌的背面朝上那类） */
export function drawCardSlot(ctx, x, y, w, h) {
  ctx.save();
  ctx.beginPath();
  pathRoundRect(ctx, x, y, w, h, w * 0.1);
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.restore();
}

/** 生成 mini 卡面 dataURL（DOM 结算面板/记牌板用） */
export function cardToDataURL(card, w = 60, h = 84) {
  const cv = document.createElement('canvas');
  const dpr = 2;
  cv.width = w * dpr; cv.height = h * dpr;
  const x = cv.getContext('2d');
  x.scale(dpr, dpr);
  drawCardFace(x, card, 0, 0, w, h);
  return cv.toDataURL('image/png');
}

export function backToDataURL(w = 60, h = 84) {
  const cv = document.createElement('canvas');
  const dpr = 2;
  cv.width = w * dpr; cv.height = h * dpr;
  const x = cv.getContext('2d');
  x.scale(dpr, dpr);
  drawCardBack(x, 0, 0, w, h);
  return cv.toDataURL('image/png');
}
