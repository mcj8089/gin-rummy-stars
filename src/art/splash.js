/* ============================================================
 * 开屏动画：紫金赌场霓虹跑马灯 + 飞牌环绕 + pipygames.com 流光
 * 非静态进度条，纯 Canvas 程序化动画，与游戏风格统一。
 * ============================================================ */
export function drawSplash(ctx, W, H, t, alpha) {
  ctx.save();
  ctx.globalAlpha = alpha;

  // 深紫夜幕
  const bg = ctx.createRadialGradient(W / 2, H * 0.42, 40, W / 2, H * 0.42, H);
  bg.addColorStop(0, '#4a2385');
  bg.addColorStop(0.55, '#2a1150');
  bg.addColorStop(1, '#140826');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // 星尘
  for (let i = 0; i < 70; i++) {
    const sx = (i * 173.3) % W;
    const sy = (i * 97.7) % H;
    const tw = 0.4 + 0.6 * Math.abs(Math.sin(t * 1.8 + i));
    ctx.fillStyle = 'rgba(255,235,180,' + (0.14 + tw * 0.4) + ')';
    ctx.beginPath();
    ctx.arc(sx, sy, 1.1 + tw * 1.6, 0, 7);
    ctx.fill();
  }

  // 霓虹光束（旋转扫掠）
  ctx.save();
  ctx.translate(W / 2, H * 0.42);
  ctx.globalAlpha = alpha * 0.10;
  ctx.rotate(t * 0.35);
  for (let i = 0; i < 5; i++) {
    ctx.rotate(Math.PI * 2 / 5);
    const beam = ctx.createLinearGradient(0, 0, 700, 0);
    beam.addColorStop(0, 'rgba(255,215,120,0.55)');
    beam.addColorStop(1, 'rgba(255,215,120,0)');
    ctx.fillStyle = beam;
    ctx.beginPath();
    ctx.moveTo(0, -8); ctx.lineTo(700, -90); ctx.lineTo(700, 90); ctx.lineTo(0, 8);
    ctx.closePath(); ctx.fill();
  }
  ctx.restore();

  // 环绕飞牌（程序化牌背，圆周运动）
  const cx0 = W / 2, cy0 = H * 0.42;
  for (let i = 0; i < 6; i++) {
    const ang = t * 0.9 + (i / 6) * Math.PI * 2;
    const rx = 300, ry = 110;
    const px = cx0 + Math.cos(ang) * rx;
    const py = cy0 + Math.sin(ang) * ry * 0.75;
    const s = 0.5 + 0.22 * Math.sin(ang);
    const tilt = Math.sin(ang) * 0.35;
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(tilt);
    ctx.scale(s, s);
    ctx.globalAlpha = alpha * (0.35 + 0.4 * Math.abs(Math.cos(ang)));
    // 迷你牌背
    const w = 52, h = 73;
    const g = ctx.createLinearGradient(-w / 2, -h / 2, w / 2, h / 2);
    g.addColorStop(0, '#5b2b9e'); g.addColorStop(1, '#31135c');
    ctx.fillStyle = g;
    roundRect(ctx, -w / 2, -h / 2, w, h, 6);
    ctx.fill();
    ctx.strokeStyle = '#d4af5e';
    ctx.lineWidth = 1.6;
    roundRect(ctx, -w / 2, -h / 2, w, h, 6);
    ctx.stroke();
    // 中心星徽
    ctx.fillStyle = '#ffd166';
    star(ctx, 0, 0, 7, 12);
    ctx.restore();
  }

  // 霓虹跑马灯标题牌
  const bw = 560, bh = 190;
  const bx = W / 2 - bw / 2, by = cy0 - bh / 2 - 10;
  ctx.save();
  // 外框菱形霓虹
  ctx.lineWidth = 5;
  ctx.strokeStyle = '#ff4fd8';
  ctx.shadowColor = '#ff4fd8';
  ctx.shadowBlur = 22;
  diamond(ctx, W / 2, cy0 - 10, bw / 2 + 34, bh / 2 + 30);
  ctx.stroke();
  // 内框
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#38e8ff';
  ctx.shadowColor = '#38e8ff';
  ctx.shadowBlur = 14;
  diamond(ctx, W / 2, cy0 - 10, bw / 2 + 16, bh / 2 + 14);
  ctx.stroke();
  ctx.shadowBlur = 0;

  // 跑马灯灯泡
  const bulbs = 26;
  for (let i = 0; i < bulbs; i++) {
    const p = i / bulbs;
    const pos = diamondPoint(W / 2, cy0 - 10, bw / 2 + 25, bh / 2 + 22, p);
    const on = (Math.floor(t * 6) + i) % 3 !== 0;
    ctx.fillStyle = on ? '#fff3c4' : '#8a6a3a';
    if (on) { ctx.shadowColor = '#ffd166'; ctx.shadowBlur = 8; }
    ctx.beginPath(); ctx.arc(pos.x, pos.y, 3.4, 0, 7); ctx.fill();
    ctx.shadowBlur = 0;
  }

  // 标题文字
  ctx.textAlign = 'center';
  ctx.font = 'italic 900 58px "Arial Black", Arial';
  const tg = ctx.createLinearGradient(bx, cy0 - 46, bx + bw, cy0 - 2);
  tg.addColorStop(0, '#ffe9a8'); tg.addColorStop(0.5, '#ffb347'); tg.addColorStop(1, '#ff8a3d');
  ctx.fillStyle = tg;
  ctx.strokeStyle = 'rgba(40,10,70,0.9)';
  ctx.lineWidth = 8;
  ctx.strokeText('GIN RUMMY', W / 2, cy0 - 18);
  ctx.fillText('GIN RUMMY', W / 2, cy0 - 18);
  ctx.font = 'italic 900 34px "Arial Black", Arial';
  const tg2 = ctx.createLinearGradient(bx, cy0, bx + bw, cy0 + 40);
  tg2.addColorStop(0, '#c86bfa'); tg2.addColorStop(1, '#38e8ff');
  ctx.fillStyle = tg2;
  ctx.strokeText('STARS', W / 2, cy0 + 32);
  ctx.fillText('STARS', W / 2, cy0 + 32);
  ctx.restore();

  // pipygames.com 品牌流光
  const by2 = H * 0.80;
  const text = 'pipygames.com';
  ctx.textAlign = 'center';
  ctx.font = '900 40px "Arial Black", Arial';
  const tw = ctx.measureText(text).width;
  const tx = W / 2 - tw / 2;
  ctx.fillStyle = '#1c0f33';
  ctx.fillText(text, W / 2, by2);
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.fillText(text, W / 2, by2);
  const sweep = (t * 0.5) % 1.5 - 0.25;
  ctx.save();
  ctx.beginPath(); ctx.rect(tx, by2 - 38, tw, 52); ctx.clip();
  const sg = ctx.createLinearGradient(tx + sweep * tw, 0, tx + sweep * tw + 80, 0);
  sg.addColorStop(0, 'rgba(120,240,255,0)'); sg.addColorStop(0.5, 'rgba(120,240,255,0.9)'); sg.addColorStop(1, 'rgba(120,240,255,0)');
  ctx.fillStyle = sg;
  ctx.fillText(text, W / 2, by2);
  ctx.restore();

  // 加载进度（霓虹胶囊，非单调进度条：带流光与灯泡点缀）
  const pw = 340, ph = 14;
  const px = W / 2 - pw / 2, py = H * 0.88;
  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  roundRect(ctx, px, py, pw, ph, 7); ctx.fill();
  ctx.strokeStyle = 'rgba(212,175,90,0.8)';
  ctx.lineWidth = 1.5;
  roundRect(ctx, px, py, pw, ph, 7); ctx.stroke();
  const pg = ctx.createLinearGradient(px, 0, px + pw, 0);
  pg.addColorStop(0, '#38e8ff'); pg.addColorStop(1, '#ff4fd8');
  ctx.fillStyle = pg;
  roundRect(ctx, px + 2, py + 2, Math.max(6, (pw - 4) * alpha), ph - 4, 5); ctx.fill();
  const bub = (t * 3) % 1;
  ctx.fillStyle = 'rgba(255,255,255,' + (0.85 - bub * 0.5) + ')';
  ctx.beginPath();
  ctx.arc(px + 2 + (pw - 4) * alpha - 4, py + ph / 2, 3 + bub * 3, 0, 7);
  ctx.fill();

  ctx.restore();
}

function diamond(ctx, cx, cy, rx, ry) {
  ctx.beginPath();
  ctx.moveTo(cx, cy - ry);
  ctx.lineTo(cx + rx, cy);
  ctx.lineTo(cx, cy + ry);
  ctx.lineTo(cx - rx, cy);
  ctx.closePath();
}

function diamondPoint(cx, cy, rx, ry, p) {
  const seg = p * 4;
  if (seg < 1) { const k = seg; return { x: cx - rx + 2 * rx * k, y: cy - ry }; }
  if (seg < 2) { const k = seg - 1; return { x: cx + rx, y: cy - ry + 2 * ry * k }; }
  if (seg < 3) { const k = seg - 2; return { x: cx + rx - 2 * rx * k, y: cy + ry }; }
  const k = seg - 3;
  return { x: cx - rx, y: cy + ry - 2 * ry * k };
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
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

function star(ctx, cx, cy, r1, r2) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? r2 : r1;
    const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
    ctx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
  }
  ctx.closePath();
  ctx.fill();
}
