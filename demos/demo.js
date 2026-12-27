(function () {
  'use strict';

  var root = document.documentElement;
  var toggle = document.querySelector('[data-theme-toggle]');

  function syncThemeButton() {
    if (!toggle) return;
    var isDark = root.dataset.theme === 'dark';
    toggle.setAttribute('aria-label', isDark ? '切换到浅色模式' : '切换到深色模式');
    toggle.setAttribute('title', isDark ? '切换到浅色模式' : '切换到深色模式');
  }

  if (toggle) {
    syncThemeButton();
    toggle.addEventListener('click', function () {
      var next = root.dataset.theme === 'dark' ? 'light' : 'dark';
      root.dataset.theme = next;
      try {
        localStorage.setItem('yxy-theme', next);
      } catch (error) {
        /* 隐私模式下 localStorage 不可用时，主题切换依然生效。 */
      }
      syncThemeButton();
    });
  }
})();
