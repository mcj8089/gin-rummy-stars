/* 图片加载器：开发模式从 assets/images 读取，single.html 打包模式读内嵌 base64 */
const CFG = window.GR_CONFIG;

/** 游戏用到的全部图片（键 = 资产名） */
export const IMAGE_KEYS = [
  'bg_table', 'card_back', 'avatar_opp', 'avatar_you',
  'court_HJ', 'court_HQ', 'court_HK',
  'court_DJ', 'court_DQ', 'court_DK',
  'court_CJ', 'court_CQ', 'court_CK',
  'court_SJ', 'court_SQ', 'court_SK',
];

export const images = {};

export function loadImage(key) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    const base = document.baseURI;
    let src;
    try { src = new URL('assets/images/' + key + '.jpg', base).href; }
    catch (e) { src = 'assets/images/' + key + '.jpg'; }
    img.src = src;
  });
}

export function loadPng(key) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    const base = document.baseURI;
    let src;
    try { src = new URL('assets/images/' + key + '.png', base).href; }
    catch (e) { src = 'assets/images/' + key + '.png'; }
    img.src = src;
  });
}

/** 批量加载；进度回调 0~1 */
export async function loadAllImages(onProgress) {
  // single.html 打包：全部来自内嵌 base64
  const packed = window.GR_IMG_DATA || null;
  let done = 0;
  const jobs = IMAGE_KEYS.map(async (key) => {
    const img = await new Promise((resolve) => {
      const im = new Image();
      im.onload = () => resolve(im);
      im.onerror = () => resolve(null);
      if (packed && packed[key]) im.src = packed[key];
      else {
        const ext = key.startsWith('avatar') ? '.png' : '.jpg';
        const base = document.baseURI;
        let src;
        try { src = new URL('assets/images/' + key + ext, base).href; }
        catch (e) { src = 'assets/images/' + key + ext; }
        im.src = src;
      }
    });
    if (img) images[key] = img;
    done++;
    if (onProgress) onProgress(done / IMAGE_KEYS.length);
  });
  await Promise.all(jobs);
  return images;
}
