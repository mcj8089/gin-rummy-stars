/* ============================================================
 * UI 层：主菜单 / HUD（赌注·比分·死牌）/ 引导 / 局间结算 / 整桌胜负 /
 *        记牌板 / 分享 / 玩法说明。DOM 覆盖画布，紫金赌场霓虹风。
 * ============================================================ */
import { i18n } from '../core/i18n.js';
import { storage } from '../core/storage.js';
import { audio } from '../core/audio.js';
import { ads } from '../core/ads.js';
import { analytics } from '../core/analytics.js';
import { sdk, PLATFORMS } from '../sdk/sdk.js';
import { cardToDataURL, backToDataURL } from '../art/cards.js';
import { cardId } from '../game/rules.js';

const CFG = window.GR_CONFIG;
const $ = (id) => document.getElementById(id);

function show(id) { $(id).classList.remove('hidden'); }
function hide(id) { $(id).classList.add('hidden'); }

export const ui = {
  engine: null,
  _lastCoins: -1,
  _dwCacheKey: '',
  _dwCacheVal: null,
  _counterTimer: null,

  init(engine) {
    this.engine = engine;
    this._wireMenu();
    this._wireHud();
    this._wireModals();
    this._wireShare();
    this.applyText();
  },

  applyText() { i18n.apply(document); },

  /* ================= 主菜单 ================= */
  _wireMenu() {
    $('btn-play').addEventListener('click', () => {
      audio.unlock(); this.click();
      hide('menu'); show('hud');
      // 引导（仅第一次）
      if (!storage.data.tutorialSeen && CFG.guide.enabled) {
        this.engine.tutorialActive = true;
        this.engine.tutorialStep = 0;
        show('btn-skip-tut');
      }
      this.engine.startTable(storage.data.table);
      audio.bgm('bgm_game');
    });
    $('btn-howto').addEventListener('click', () => { this.click(); this.openHowto(); });
    $('btn-howto-badge').addEventListener('click', () => { this.click(); this.openHowto(); });
    $('btn-share').addEventListener('click', () => { this.click(); this.openShare(); });
    $('btn-sound').addEventListener('click', () => {
      const on = !storage.data.settings.sound;
      storage.data.settings.sound = on; storage.save();
      audio.setSound(on); this.updateSoundBtn(); this.click();
    });
    this.updateSoundBtn();
  },

  updateSoundBtn() {
    const on = storage.data.settings.sound;
    const b1 = $('btn-sound'); if (b1) b1.innerHTML = (on ? '🔊 ' : '🔇 ') + i18n.t(on ? 'soundOn' : 'soundOff');
    const b2 = $('btn-sound-hud'); if (b2) b2.textContent = on ? '🔊' : '🔇';
    const b3 = $('pause-sound'); if (b3) b3.textContent = on ? '🔊' : '🔇';
  },

  updateMenuCoins() {
    $('menu-coins').textContent = storage.data.coins;
    $('menu-table').textContent = i18n.t('menuLevel', { n: storage.data.table });
  },

  /* ================= HUD ================= */
  _wireHud() {
    $('btn-pause').addEventListener('click', () => { this.click(); this.engine.setPaused(true); show('pause'); });
    $('btn-share-hud').addEventListener('click', () => { this.click(); this.openShare(); });
    $('btn-sound-hud').addEventListener('click', () => {
      const on = !storage.data.settings.sound;
      storage.data.settings.sound = on; storage.save();
      audio.setSound(on); this.updateSoundBtn(); this.click();
    });
    $('btn-help').addEventListener('click', () => { this.click(); this.openHowto(); });
    $('btn-howto-badge').addEventListener('click', () => { this.click(); this.openHowto(); });

    $('btn-pass').addEventListener('click', () => { this.click(); this.engine.passAction(); });
    $('btn-knock').addEventListener('click', () => { this.click(); this.engine.knockAction(); });
    $('btn-gin').addEventListener('click', () => { this.click(); this.engine.knockAction(); });
    $('btn-sort').addEventListener('click', () => { this.click(); this.engine.sortAction(); });

    $('btn-skip-tut').addEventListener('click', () => {
      this.click();
      hide('btn-skip-tut');
      hide('tut-bubble');
      show('btn-help');
      this.engine.skipTutorial();
      this.toast(i18n.t('guideSkipHint'));
    });

    $('btn-counter').addEventListener('click', () => { this.click(); this.toggleCounter(); });
    $('counter-close').addEventListener('click', () => { this.click(); this.toggleCounter(false); });
  },

  /** 每帧刷新（内部有 diff，避免频繁写 DOM） */
  refreshHud() {
    const e = this.engine;
    if (!e.table) return;
    // 赌注面板
    const key = e.tableN + ':' + e.round + ':' + e.multiplier;
    if (key !== this._hudKey) {
      this._hudKey = key;
      $('hud-bet').textContent = e.table.ante;
      $('hud-mult').textContent = 'x' + e.table.multiplier;
      $('hud-target').textContent = e.table.target;
      $('hud-round').textContent = e.round;
      $('score-you').textContent = e.playerScore + '/' + e.table.target;
      $('score-opp').textContent = e.oppScore + '/' + e.table.target;
    }
    // 筹码
    const c = storage.data.coins;
    if (c !== this._lastCoins) { this._lastCoins = c; $('hud-coins').textContent = c; }

    // 回合标签 + 动作按钮
    const st = e.state;
    const turnEl = $('turn-label');
    const isPlayer = st === 'playerDraw' || st === 'playerDiscard';
    const tl = isPlayer ? i18n.t('yourTurn') : (st === 'aiThink' || st === 'aiDiscard' ? i18n.t('oppTurn') : '');
    if (tl !== this._lastTurn) {
      this._lastTurn = tl;
      turnEl.textContent = tl;
      turnEl.classList.toggle('opp', !isPlayer && !!tl);
    }
    const showPass = st === 'playerDraw';
    if (showPass !== this._lastPass) { this._lastPass = showPass; $('btn-pass').classList.toggle('hidden', !showPass); }

    const kn = e.canKnock();
    const showKnock = st === 'playerDiscard' && kn.ok && !kn.gin;
    const showGin = st === 'playerDiscard' && kn.ok && kn.gin;
    if (showKnock !== this._lastKnock) { this._lastKnock = showKnock; $('btn-knock').classList.toggle('hidden', !showKnock); }
    if (showGin !== this._lastGin) { this._lastGin = showGin; $('btn-gin').classList.toggle('hidden', !showGin); }

    // 死牌计数（带缓存）
    if (st === 'playerDraw' || st === 'playerDiscard') {
      const sig = e.playerHand.map((p) => p.card.s + p.card.r).join(',') + '|' + (e.selected + 1);
      if (sig !== this._dwCacheKey) {
        this._dwCacheKey = sig;
        const dw = e.playerDeadwood();
        this._dwCacheVal = dw;
        const pill = $('deadwood-pill');
        $('deadwood-num').textContent = dw + '/' + CFG.rules.knockLimit;
        pill.classList.toggle('good', dw <= 5);
        pill.classList.toggle('bad', dw > CFG.rules.knockLimit);
      }
    } else if (this._dwCacheVal !== null) {
      this._dwCacheVal = null;
      $('deadwood-num').textContent = '–';
    }
  },

  toast(msg) {
    const t = $('toast');
    t.textContent = msg;
    t.classList.remove('hidden');
    clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => t.classList.add('hidden'), 1900);
  },

  /* ================= 引导 ================= */
  onTutorial(step) {
    const bub = $('tut-bubble');
    if (step === null || step === undefined || step < 0) { hide('tut-bubble'); return; }
    const txt = step === 0
      ? i18n.t('guideDraw') + ' / ' + i18n.t('guideTake')
      : i18n.t('guideKeep');
    $('tut-text').textContent = txt;
    bub.style.top = step === 0 ? '452px' : '468px';
    show('tut-bubble');
  },

  /* ================= 局间结算 ================= */
  onRoundEnd(result) {
    const e = this.engine;
    if (result.result === 'draw') {
      this.toast(i18n.t('drawHand'));
      setTimeout(() => e.nextRound(), 1200);
      return;
    }
    const d = result.data;
    const knockerIsYou = d.knockerIsPlayer;
    const reasonTxt = i18n.t(d.reason === 'gin' ? 'ginWin' : d.reason === 'undercut' ? 'undercut' : 'knockWin');
    $('sd-title').textContent = reasonTxt;

    // 得分
    let youPts = 0, oppPts = 0;
    if (d.reason === 'undercut') {
      if (knockerIsYou) oppPts = d.defenderPoints; else youPts = d.defenderPoints;
    } else {
      if (knockerIsYou) youPts = d.knockerPoints; else oppPts = d.knockerPoints;
    }
    const winnerName = knockerIsYou ? i18n.t('you') : i18n.t('opponent');
    const winPts = knockerIsYou ? youPts : oppPts;
    $('sd-sub').textContent = winnerName + ' +' + winPts;

    // 双方组合牌展示
    const youKnocker = knockerIsYou;
    const kMelds = d.knockerLayout.melds;
    const dMelds = d.defenderLayout.melds.filter((m) => !kMelds.includes(m));
    this._fillMelds($('sd-you-melds'), youKnocker ? kMelds : dMelds);
    this._fillMelds($('sd-opp-melds'), youKnocker ? dMelds : kMelds);

    // 贴牌提示
    const layTag = d.layoffs && d.layoffs.length
      ? '<span class="layoff-tag">+' + d.layoffs.length + ' layoff</span>' : '';

    const youDead = youKnocker ? d.knockerDead : d.defenderDead;
    const oppDead = youKnocker ? d.defenderDead : d.knockerDead;
    $('sd-you-dead').innerHTML = i18n.t('deadwood') + ': <b>' + youDead + '</b>' + (youKnocker ? '' : layTag);
    $('sd-opp-dead').innerHTML = i18n.t('deadwood') + ': <b>' + oppDead + '</b>' + (youKnocker ? layTag : '');

    $('sd-points').innerHTML = i18n.t('you') + ' <b style="color:#7dffb0">+' + youPts + '</b> — ' +
      i18n.t('opponent') + ' <b style="color:#ff9a9a">+' + oppPts + '</b>';
    $('sd-score').textContent = i18n.t('score') + '   ' + i18n.t('you') + ' ' + e.playerScore + ' : ' + e.oppScore + ' ' + i18n.t('opponent');
    $('btn-sd-next').textContent = result.matchOver ? i18n.t('ok') : i18n.t('next');
    show('showdown');
  },

  _fillMelds(el, melds) {
    el.innerHTML = '';
    if (!melds || !melds.length) { el.innerHTML = '<span style="color:#8a7ab0;font-size:12.5px">—</span>'; return; }
    for (const m of melds) {
      const row = document.createElement('div');
      row.className = 'meld-row';
      for (const c of m) {
        const img = document.createElement('img');
        img.src = cardToDataURL(c);
        row.appendChild(img);
      }
      el.appendChild(row);
    }
  },

  _wireSdNext() {
    $('btn-sd-next').addEventListener('click', () => {
      this.click();
      const matchOver = this._sdMatchOver;
      hide('showdown');
      if (matchOver) this.engine.nextRound();  // 触发 endMatch → onMatchEnd
      else this.engine.nextRound();
    });
  },

  /* ================= 整桌胜负 ================= */
  onMatchEnd(info) {
    const e = this.engine;
    $('me-title').textContent = info.win ? i18n.t('matchWon') : i18n.t('matchLost');
    const delta = $('me-delta');
    delta.textContent = (info.delta >= 0 ? '+' : '') + info.delta;
    delta.className = 'me-delta ' + (info.delta >= 0 ? 'plus' : 'minus');
    $('me-score').textContent = i18n.t('score') + '  ' + e.playerScore + ' : ' + e.oppScore;
    hide('btn-me-next');
    if (info.win) show('btn-me-next');
    show('matchend');
    this.updateMenuCoins();
  },

  /* ================= 暂停 / 弹窗 ================= */
  _wireModals() {
    this._sdMatchOver = false;
    $('btn-sd-next').addEventListener('click', () => {
      this.click();
      hide('showdown');
      this.engine.nextRound();
    });
    // 拦截 matchOver 信息
    const origRoundEnd = this.onRoundEnd.bind(this);
    this.onRoundEnd = (result) => { this._sdMatchOver = !!result.matchOver; origRoundEnd(result); };

    $('btn-resume').addEventListener('click', () => { this.click(); hide('pause'); this.engine.setPaused(false); });
    $('btn-restart-pause').addEventListener('click', () => { this.click(); hide('pause'); this.engine.setPaused(false); this.engine.startTable(this.engine.tableN); });
    $('btn-quit').addEventListener('click', () => { this.click(); this.goMenu(); });
    $('pause-sound').addEventListener('click', () => {
      const on = !storage.data.settings.sound;
      storage.data.settings.sound = on; storage.save();
      audio.setSound(on); this.updateSoundBtn(); this.click();
    });

    $('btn-me-next').addEventListener('click', () => { this.click(); hide('matchend'); this.engine.startTable(this.engine.tableN + 1); });
    $('btn-me-replay').addEventListener('click', () => { this.click(); hide('matchend'); this.engine.startTable(this.engine.tableN); });
    $('btn-me-menu').addEventListener('click', () => { this.click(); this.goMenu(); });
    $('btn-me-share').addEventListener('click', () => { this.click(); this.openShare(); });

    $('howto-close').addEventListener('click', () => { this.click(); hide('howto'); });
  },

  goMenu() {
    hide('hud'); hide('pause'); hide('matchend'); hide('showdown');
    hide('tut-bubble'); hide('btn-skip-tut'); hide('counter-panel');
    this.engine.setPaused(false);
    this.engine.state = 'idle';
    this.engine.table = null;
    audio.stopBgm(); audio.bgm('bgm_menu');
    this.updateMenuCoins();
    show('menu');
  },

  openHowto() {
    const keys = ['guideMeld', 'guideDraw', 'guideTake', 'guideKeep', 'guideKnock'];
    const body = $('howto-body');
    body.innerHTML = keys.map((k, i) =>
      '<div class="ht-row"><span class="ht-num">' + (i + 1) + '</span><span>' + i18n.t(k) + '</span></div>'
    ).join('');
    show('howto');
  },

  click() { audio.unlock(); audio.play('ui_click'); },

  /* ================= 记牌板 ================= */
  toggleCounter(force) {
    const panel = $('counter-panel');
    const open = force !== undefined ? force : panel.classList.contains('hidden');
    if (open) {
      this._buildCounter();
      show('counter-panel');
      clearInterval(this._counterTimer);
      this._counterTimer = setInterval(() => {
        if (!panel.classList.contains('hidden')) this._buildCounter();
      }, 600);
    } else {
      hide('counter-panel');
      clearInterval(this._counterTimer);
    }
  },

  _buildCounter() {
    const grid = $('counter-grid');
    const seen = this.engine.seenCards;
    const suits = [
      { s: 'S', red: false }, { s: 'H', red: true }, { s: 'C', red: false }, { s: 'D', red: true },
    ];
    const RT = { 1: 'A', 11: 'J', 12: 'Q', 13: 'K' };
    let html = '<div class="cg-rank"></div>';
    for (let r = 1; r <= 13; r++) html += '<div class="cg-rank">' + (RT[r] || r) + '</div>';
    for (const su of suits) {
      html += '<div class="cg-rank" style="justify-content:center;color:' + (su.red ? '#ff9aa8' : '#b9c6ff') + '">' +
        ({ S: '♠', H: '♥', C: '♣', D: '♦' })[su.s] + '</div>';
      for (let r = 1; r <= 13; r++) {
        const isSeen = seen.has(su.s + r);
        html += '<div class="cg-cell ' + (su.red ? 'r' : 'b') + (isSeen ? ' seen' : '') + '">' +
          (isSeen ? (RT[r] || r) : '') + '</div>';
      }
    }
    grid.innerHTML = html;
  },

  /* ================= 分享 ================= */
  openShare() {
    $('share-step1').classList.remove('hidden');
    $('share-step2').classList.add('hidden');
    $('share-tip').textContent = '';
    show('share');
  },

  _wireShare() {
    $('share-go').addEventListener('click', () => {
      this.click();
      const nick = ($('share-nick').value || 'Player').trim().slice(0, 16) || 'Player';
      this._nick = nick;
      try { localStorage.setItem('grs_nick', nick); } catch (e) { /* ignore */ }
      $('share-step1').classList.add('hidden');
      $('share-step2').classList.remove('hidden');
      this._buildPlatforms();
    });
    try { $('share-nick').value = localStorage.getItem('grs_nick') || ''; } catch (e) { /* ignore */ }
    $('share-copy').addEventListener('click', async () => {
      this.click();
      await sdk.copyLink(CFG.shareUrl);
      $('share-tip').textContent = i18n.t('shareCopied');
    });
    $('share-back').addEventListener('click', () => { this.click(); hide('share'); });
  },

  _buildPlatforms() {
    const grid = $('share-platforms');
    grid.innerHTML = '';
    for (const p of PLATFORMS) {
      const b = document.createElement('button');
      b.className = 'share-btn';
      b.style.setProperty('--pc', p.color);
      b.innerHTML = '<span class="share-ico">' + p.icon + '</span><span class="share-name">' + p.name + '</span>';
      b.addEventListener('click', () => this._doShare(p));
      grid.appendChild(b);
    }
    if (navigator.share) {
      const b = document.createElement('button');
      b.className = 'share-btn native';
      b.style.setProperty('--pc', '#3f8f4f');
      b.innerHTML = '<span class="share-ico">⤴</span><span class="share-name">' + i18n.t('shareGo') + '</span>';
      b.addEventListener('click', () => this._doShare(null));
      grid.prepend(b);
    }
  },

  async _doShare(platform) {
    this.click();
    const res = await sdk.share(platform, this._nick || 'Player', this.engine.canvas);
    if (res && res.card) $('share-tip').textContent = i18n.t('shareCardTip');
    else if (res && res.ok && !platform) $('share-tip').textContent = i18n.t('shareNativeTip');
  },
};
