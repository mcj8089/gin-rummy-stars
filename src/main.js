/* ============================================================
 * 入口：域名锁 → 开屏动画（资产加载） → 音频/SDK → 主菜单 / 牌局
 * 固定 16:9 横屏，#stage 整体等比缩放。
 * ============================================================ */
import { Engine } from './game/engine.js';
import { ui } from './ui/ui.js';
import { sdk } from './sdk/sdk.js';
import { audio } from './core/audio.js';
import { storage } from './core/storage.js';
import { i18n } from './core/i18n.js';
import { loadAllImages } from './art/assets.js';
import { drawSplash } from './art/splash.js';

const CFG = window.GR_CONFIG;
const stage = document.getElementById('stage');
const canvas = document.getElementById('game-canvas');
const splashCv = document.getElementById('splash-canvas');
const splashCtx = splashCv.getContext('2d');

// 语言必须最先初始化：ui.init 会立即把 data-i18n 文案写入 DOM
i18n.init();

/* ---------- 全局引用（引擎内 storageRef 使用） ---------- */
storage.load();
window.__GRS = { engine: null, ui, storage };

/* ---------- 尺寸适配（固定 16:9，等比缩放居中） ---------- */
function resize() {
  const vw = window.innerWidth, vh = window.innerHeight;
  const s = Math.min(vw / CFG.designWidth, vh / CFG.designHeight);
  stage.style.transform = 'translate(-50%, -50%) scale(' + s + ')';
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = CFG.designWidth * dpr;
  canvas.height = CFG.designHeight * dpr;
  canvas.style.width = CFG.designWidth + 'px';
  canvas.style.height = CFG.designHeight + 'px';
  if (engine) { engine.dpr = dpr; }
}
window.addEventListener('resize', resize);

/* ---------- 引擎 & UI ---------- */
const engine = new Engine(canvas, {
  onHud: () => ui.refreshHud(),
  onRoundEnd: (r) => ui.onRoundEnd(r),
  onMatchEnd: (info) => ui.onMatchEnd(info),
  onTutorial: (step) => ui.onTutorial(step),
});
engine.dpr = Math.min(2, window.devicePixelRatio || 1);
window.__GRS.engine = engine;
ui.init(engine);

/* ---------- 输入：设计坐标换算后交给引擎 ---------- */
function toDesign(e) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (e.clientX - rect.left) * CFG.designWidth / rect.width,
    y: (e.clientY - rect.top) * CFG.designHeight / rect.height,
  };
}
canvas.addEventListener('pointerdown', (e) => {
  audio.unlock();
  const p = toDesign(e);
  engine.onTap(p.x, p.y);
});

/* ---------- 开屏启动流程 ---------- */
let splashOn = true;
let loadProgress = 0;

async function boot() {
  resize();
  requestAnimationFrame(loop);

  // i18n 先行（域名锁遮罩需要文案）
  i18n.init();

  // 并行：图片 + SDK（含域名锁）
  const imgJob = loadAllImages((p) => { loadProgress = p; });
  const sdkJob = sdk.boot();
  await Promise.all([imgJob, sdkJob]);
  loadProgress = 1;
  await audio.init();
  audio.setSound(storage.data.settings.sound);

  // 加载完成 → 停留一小段展示开屏 → 进主菜单
  setTimeout(() => {
    splashOn = false;
    splashCv.classList.add('hidden');
    ui.updateMenuCoins();
    document.getElementById('menu').classList.remove('hidden');
    audio.bgm('bgm_menu');
  }, 900);
}

/* ---------- 主循环 ---------- */
let lastT = performance.now();
function loop(t) {
  const dt = Math.min(0.05, (t - lastT) / 1000);
  lastT = t;
  if (splashOn) {
    drawSplash(splashCtx, CFG.designWidth, CFG.designHeight, t / 1000, Math.max(0.05, loadProgress));
  } else {
    engine.update(dt);
    engine.render();
    ui.refreshHud();
  }
  requestAnimationFrame(loop);
}

boot();
