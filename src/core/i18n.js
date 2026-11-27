/* 多语言：语言由 config/game.config.js 控制，页面内不提供切换按钮 */
const CFG = window.GR_CONFIG;

export const i18n = {
  lang: 'en',

  init() {
    this.lang = (CFG.language === 'zh') ? 'zh' : 'en';
    document.documentElement.lang = this.lang === 'zh' ? 'zh-CN' : 'en';
  },

  t(key, vars) {
    let s = (window.GR_LOCALES[this.lang] || window.GR_LOCALES.en)[key]
      || window.GR_LOCALES.en[key] || key;
    if (vars) for (const k in vars) s = s.replace('{' + k + '}', vars[k]);
    return s;
  },

  apply(root) {
    const scope = root || document;
    scope.querySelectorAll('[data-i18n]').forEach((n) => { n.textContent = this.t(n.getAttribute('data-i18n')); });
    scope.querySelectorAll('[data-i18n-ph]').forEach((n) => { n.setAttribute('placeholder', this.t(n.getAttribute('data-i18n-ph'))); });
  },
};
