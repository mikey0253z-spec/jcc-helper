(function () {
  if (window.__chanyijuAppHooks) {
    if (window.__chanyijuEnsureUi) window.__chanyijuEnsureUi();
    return;
  }
  window.__chanyijuAppHooks = true;

  var origClick = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function () {
    try {
      var href = this.href || '';
      if (href.indexOf('blob:') === 0 && window.ChanyijuAndroid && window.ChanyijuAndroid.saveBase64) {
        var name = this.download || 'chanyiju-download.png';
        fetch(href).then(function (r) { return r.blob(); }).then(function (b) {
          var fr = new FileReader();
          fr.onloadend = function () {
            var s = String(fr.result || '');
            var i = s.indexOf(',');
            window.ChanyijuAndroid.saveBase64(name, i >= 0 ? s.substring(i + 1) : s);
          };
          fr.readAsDataURL(b);
        }).catch(function () {});
        return;
      }
    } catch (error) {}
    return origClick.apply(this, arguments);
  };

  document.addEventListener('click', function (e) {
    var el = e.target;
    while (el && el.tagName !== 'A') el = el.parentElement;
    if (!el) return;
    var href = el.href || '';
    if (!href) return;
    try {
      var u = new URL(href, location.href);
      if (el.target === '_blank') {
        e.preventDefault();
        if (u.hostname === location.hostname) {
          location.href = u.href;
        } else if (window.ChanyijuAndroid && window.ChanyijuAndroid.openExternal) {
          window.ChanyijuAndroid.openExternal(u.href);
        }
      }
    } catch (error) {}
  }, true);

  var backToTopEnabled = __BACK_TO_TOP_ENABLED__;
  var topBtn = null;
  var lastScroller = null;
  var TOP_THRESHOLD = 320;

  function currentScrollTop() {
    if (lastScroller && lastScroller.isConnected) return lastScroller.scrollTop || 0;
    return window.pageYOffset || document.documentElement.scrollTop || document.body.scrollTop || 0;
  }

  function updateTopButton() {
    if (!topBtn) return;
    topBtn.style.display = (backToTopEnabled && currentScrollTop() > TOP_THRESHOLD) ? 'inline-flex' : 'none';
  }

  function scrollTopSmoothly() {
    var target = null;
    if (lastScroller && lastScroller.isConnected && lastScroller.scrollTop > 0) target = lastScroller;
    if (!target) target = document.scrollingElement || document.documentElement;
    try {
      if (target && target.scrollTo) target.scrollTo({ top: 0, behavior: 'smooth' });
      else window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (error) {
      if (target) target.scrollTop = 0;
      window.scrollTo(0, 0);
    }
  }

  function handleScroll(e) {
    var t = e && e.target;
    if (t && t !== document && t !== document.documentElement && t !== document.body && t !== window) {
      lastScroller = t;
    } else {
      lastScroller = null;
    }
    updateTopButton();
  }

  function ensureUi() {
    if (document.getElementById('chanyiju-app-ui')) {
      topBtn = document.getElementById('chanyiju-top-btn');
      updateTopButton();
      return;
    }
    var style = document.createElement('style');
    style.id = 'chanyiju-app-ui-style';
    style.textContent = `
      #chanyiju-app-ui { position: fixed; right: 12px; bottom: calc(98px + env(safe-area-inset-bottom, 0px)); z-index: 2147482000; display: flex; flex-direction: column; align-items: flex-end; gap: 10px; pointer-events: none; }
      #chanyiju-app-ui .cy-fab { pointer-events: auto; display: inline-flex; align-items: center; justify-content: center; gap: 4px; height: 44px; min-width: 44px; padding: 0 13px; border-radius: 999px; border: 1px solid rgba(14, 27, 42, 0.06); background: rgba(255, 255, 255, 0.90); color: #0fa697; font: 700 12px/1 -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif; box-shadow: 0 10px 26px rgba(14, 27, 42, 0.16); -webkit-backdrop-filter: blur(16px) saturate(160%); backdrop-filter: blur(16px) saturate(160%); cursor: pointer; -webkit-tap-highlight-color: transparent; }
      #chanyiju-app-ui .cy-fab:active { transform: scale(0.95); }
      #chanyiju-app-ui .cy-settings { width: 44px; padding: 0; }
      #chanyiju-app-ui .cy-top { display: none; }
      #chanyiju-app-ui .cy-top svg { width: 16px; height: 16px; }
      html[data-theme="dark"] #chanyiju-app-ui .cy-fab { background: rgba(18, 29, 47, 0.90); color: #7fe7da; border-color: rgba(255, 255, 255, 0.08); box-shadow: 0 10px 26px rgba(0, 0, 0, 0.38); }
      @media (min-width: 821px) { #chanyiju-app-ui { bottom: 18px; } }
    `;
    (document.head || document.documentElement).appendChild(style);
    var wrap = document.createElement('div');
    wrap.id = 'chanyiju-app-ui';
    wrap.innerHTML = `
      <button type="button" id="chanyiju-top-btn" class="cy-fab cy-top" aria-label="返回顶部" title="返回顶部">
        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 19V5"></path><path d="m5 12 7-7 7 7"></path></svg>
        <span>顶部</span>
      </button>
      <button type="button" id="chanyiju-settings-btn" class="cy-fab cy-settings" aria-label="App 设置" title="App 设置">
        <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 15.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Z"></path><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1.08-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1.08 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.08a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.08a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z"></path></svg>
      </button>
    `;
    document.body.appendChild(wrap);
    topBtn = document.getElementById('chanyiju-top-btn');
    var settingsBtn = document.getElementById('chanyiju-settings-btn');
    if (topBtn) {
      topBtn.addEventListener('click', function (e) {
        e.preventDefault();
        e.stopPropagation();
        scrollTopSmoothly();
      });
    }
    if (settingsBtn) {
      settingsBtn.addEventListener('click', function (e) {
        e.preventDefault();
        e.stopPropagation();
        try {
          if (window.ChanyijuAndroid && window.ChanyijuAndroid.openSettings) window.ChanyijuAndroid.openSettings();
        } catch (error) {}
      });
    }
    updateTopButton();
  }

  window.__chanyijuSetBackToTop = function (value) {
    backToTopEnabled = !!value;
    updateTopButton();
  };
  window.__chanyijuEnsureUi = ensureUi;
  window.addEventListener('scroll', updateTopButton, { passive: true });
  document.addEventListener('scroll', handleScroll, true);
  window.addEventListener('resize', updateTopButton, { passive: true });
  ensureUi();
})();
