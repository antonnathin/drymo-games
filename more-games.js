/* Shared cross-promo module («Поиграть в другие игры автора») — classic browser script.
   Exposes window.StudioMoreGames. Safe across VK (VKWebAppOpenApp), OK (hidden if no live OK peers),
   and RuStore (RuStore catalog deep links + optional background catalog.json refresh). */
(function (root) {
  'use strict';

  var DEFAULT_REMOTE = 'https://antonnathin.github.io/drymo-games/catalog.json';
  var CACHE_KEY = 'drymo_studio_catalog_v1';

  var FALLBACK_CATALOG = {
    version: 1,
    updatedAt: '2026-12-30',
    baseUrl: 'https://antonnathin.github.io/drymo-games/',
    games: [
      {
        id: 'arrows',
        title: 'Стрелки. Пазл',
        tagline: '600 уютных головоломок — выведи все стрелки с поля',
        icon: 'icons/arrows.webp',
        priority: 100,
        boostFrom: { tarot: 120, atelier: 115, durak: 105 },
        platforms: {
          vk: { appId: 54801829, live: true },
          ok: { appId: 512004957387, live: true },
          rustore: { package: 'com.drymo.arrowspuzzle', live: true }
        }
      },
      {
        id: 'skanvordy',
        title: 'Сканворды',
        tagline: '600 классических газетных сканвордов на русском',
        icon: 'icons/skanvordy.webp',
        priority: 90,
        boostFrom: { arrows: 115 },
        platforms: {
          vk: { appId: 0, live: false },
          ok: { appId: 0, live: false },
          rustore: { package: 'com.drymo.skanvordy', live: false }
        }
      },
      {
        id: 'durak',
        title: 'Дурак',
        tagline: 'Подкидной и переводной против умных ботов',
        icon: 'icons/durak.webp',
        priority: 85,
        boostFrom: { arrows: 105 },
        platforms: {
          vk: { appId: 0, live: false },
          ok: { appId: 0, live: false },
          rustore: { package: 'com.drymo.durak', live: true }
        }
      },
      {
        id: 'tarot',
        title: 'Таро Судьбы',
        tagline: 'Карта дня, гадания на любовь, будущее и школа Таро',
        icon: 'icons/tarot.webp',
        priority: 60,
        platforms: {
          vk: { appId: 54861630, live: true },
          ok: { appId: 0, live: false },
          rustore: { package: 'com.drymo.tarot', live: true }
        }
      },
      {
        id: 'atelier',
        title: 'Ателье пуговок',
        tagline: 'Пуговичный пазл-сказка: 120 заказов и уютные комнаты',
        icon: 'icons/atelier.webp',
        priority: 50,
        boostFrom: { tarot: 75 },
        platforms: {
          vk: { appId: 54844088, live: false },
          ok: { appId: 0, live: false },
          rustore: { package: 'com.drymo.atelier', live: true }
        }
      }
    ]
  };

  function loadCached() {
    try {
      var raw = localStorage.getItem(CACHE_KEY);
      if (!raw) return null;
      var parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.games) && parsed.games.length) return parsed;
    } catch (_) {}
    return null;
  }

  function saveCached(cat) {
    try { localStorage.setItem(CACHE_KEY, JSON.stringify(cat)); } catch (_) {}
  }

  function escapeHtml(s) {
    return String(s || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function getScore(game, currentGameId) {
    if (game.boostFrom && typeof game.boostFrom[currentGameId] === 'number') {
      return game.boostFrom[currentGameId];
    }
    return typeof game.priority === 'number' ? game.priority : 0;
  }

  function create(opts) {
    var cfg = Object.assign({
      currentGameId: '',
      platform: 'web', // 'vk' | 'ok' | 'rustore' | 'web'
      localIconsBase: 'assets/promo/',
      remoteCatalogUrl: DEFAULT_REMOTE,
      allowRemote: false,
      openVKApp: null,
      openStoreUrl: null,
      onTrack: null,
      onChange: null
    }, opts || {});

    // On RuStore (Android) allow remote catalog refresh so new games appear without an APK update.
    // On VK/OK keep everything local (zero external requests, zero CSP risk, free VK deploys).
    var useRemote = cfg.allowRemote || cfg.platform === 'rustore';
    var catalog = (useRemote && loadCached()) || FALLBACK_CATALOG;
    var modalEl = null;

    function effectivePlatform() {
      // For local web preview, show rustore catalog (or vk if requested) so devs can test the shelf.
      return cfg.platform === 'web' ? 'rustore' : cfg.platform;
    }

    function getGames() {
      var plat = effectivePlatform();
      if (plat === 'ok' && typeof cfg.openOKApp !== 'function') return [];
      var list = (catalog && Array.isArray(catalog.games) ? catalog.games : []).filter(function (g) {
        if (!g || g.id === cfg.currentGameId) return false;
        var p = g.platforms && g.platforms[plat];
        if (!p || !p.live) return false;
        if (plat === 'vk' || plat === 'ok') return Number(p.appId) > 0;
        if (plat === 'rustore') return Boolean(p.package);
        return false;
      });
      list.sort(function (a, b) {
        return getScore(b, cfg.currentGameId) - getScore(a, cfg.currentGameId);
      });
      return list;
    }

    function hasGames() {
      return getGames().length > 0;
    }

    function iconSrc(game) {
      var file = (game.icon || '').split('/').pop();
      if (!file) return '';
      if (cfg.localIconsBase) {
        var base = cfg.localIconsBase.replace(/\/+$/, '');
        return base + '/' + file;
      }
      var remoteBase = (catalog.baseUrl || 'https://antonnathin.github.io/drymo-games/').replace(/\/+$/, '');
      return remoteBase + '/' + game.icon.replace(/^\/+/, '');
    }

    function remoteIconFallback(game) {
      var remoteBase = (catalog.baseUrl || 'https://antonnathin.github.io/drymo-games/').replace(/\/+$/, '');
      return remoteBase + '/' + String(game.icon || '').replace(/^\/+/, '');
    }

    function openGame(game, where) {
      var plat = effectivePlatform();
      var p = game.platforms && game.platforms[plat];
      if (!p) return;
      try {
        if (typeof cfg.onTrack === 'function') {
          cfg.onTrack('cross_promo_click', { target: game.id, where: where || 'menu', platform: plat });
        }
      } catch (_) {}

      if (plat === 'ok') {
        var okId = Number(p.appId);
        if (okId && typeof cfg.openOKApp === 'function') cfg.openOKApp(okId, game);
        return;
      }

      if (plat === 'vk') {
        var appId = Number(p.appId);
        if (!appId) return;
        if (typeof cfg.openVKApp === 'function') {
          cfg.openVKApp(appId, game);
          return;
        }
        if (root.vkBridge && typeof root.vkBridge.send === 'function') {
          root.vkBridge.send('VKWebAppOpenApp', { app_id: appId }).catch(function () {});
          return;
        }
        try { root.open('https://vk.com/app' + appId, '_blank', 'noopener'); } catch (_) {}
        return;
      }

      if (plat === 'rustore' && p.package) {
        var url = 'https://www.rustore.ru/catalog/app/' + encodeURIComponent(p.package);
        if (typeof cfg.openStoreUrl === 'function') {
          cfg.openStoreUrl(url, game);
        } else {
          try { root.open(url, '_blank', 'noopener'); } catch (_) { location.href = url; }
        }
      }
    }

    function renderCardsHtml(games, showSoon) {
      var html = games.map(function (g) {
        var src = escapeHtml(iconSrc(g));
        var fb = useRemote ? escapeHtml(remoteIconFallback(g)) : '';
        var onerr = fb ? ' onerror="if(!this.dataset.fb){this.dataset.fb=1;this.src=\'' + fb + '\';}"' : '';
        return (
          '<button type="button" class="mg-card" data-mg-id="' + escapeHtml(g.id) + '">' +
            '<img class="mg-icon" src="' + src + '" alt="' + escapeHtml(g.title) + '" loading="lazy"' + onerr + '>' +
            '<div class="mg-meta">' +
              '<div class="mg-name">' + escapeHtml(g.title) + '</div>' +
              '<div class="mg-desc">' + escapeHtml(g.tagline) + '</div>' +
            '</div>' +
            '<span class="mg-cta">Играть</span>' +
          '</button>'
        );
      }).join('');

      if (showSoon) {
        html += (
          '<div class="mg-soon">' +
            '<div class="mg-soon-badge" aria-hidden="true">' +
              '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
                '<path d="M12 3l1.9 4.6L19 9.5l-4.6 1.9L12 16l-1.9-4.6L5 9.5l5.1-1.9L12 3z"/>' +
                '<path d="M19 16l.9 2.1L22 19l-2.1.9L19 22l-.9-2.1L16 19l2.1-.9L19 16z"/>' +
              '</svg>' +
            '</div>' +
            '<div class="mg-meta">' +
              '<div class="mg-soon-title">Скоро будут ещё игры</div>' +
              '<div class="mg-soon-sub">Новые головоломки и карточные игры уже в разработке</div>' +
            '</div>' +
          '</div>'
        );
      }
      return html;
    }

    function wireClicks(container, games, where) {
      var map = {};
      games.forEach(function (g) { map[g.id] = g; });
      container.querySelectorAll('[data-mg-id]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          var g = map[btn.getAttribute('data-mg-id')];
          if (g) openGame(g, where);
        });
      });
    }

    function ensureModal() {
      if (modalEl) return modalEl;
      modalEl = document.createElement('div');
      modalEl.className = 'mg-backdrop';
      modalEl.setAttribute('role', 'dialog');
      modalEl.setAttribute('aria-modal', 'true');
      modalEl.setAttribute('aria-label', 'Другие игры автора');
      modalEl.innerHTML =
        '<div class="mg-dialog">' +
          '<div class="mg-head">' +
            '<h3 class="mg-title">Другие игры автора</h3>' +
            '<button type="button" class="mg-close" aria-label="Закрыть">&times;</button>' +
          '</div>' +
          '<div class="mg-list"></div>' +
        '</div>';
      modalEl.addEventListener('click', function (e) {
        if (e.target === modalEl || e.target.closest('.mg-close')) closeModal();
      });
      document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape' && modalEl && modalEl.classList.contains('is-open')) closeModal();
      });
      document.body.appendChild(modalEl);
      return modalEl;
    }

    function openModal(where) {
      var games = getGames();
      if (!games.length) return false;
      var el = ensureModal();
      var listEl = el.querySelector('.mg-list');
      listEl.innerHTML = renderCardsHtml(games, true);
      wireClicks(listEl, games, where || 'menu');
      el.classList.add('is-open');
      try {
        if (typeof cfg.onTrack === 'function') {
          cfg.onTrack('cross_promo_open', { where: where || 'menu', count: games.length, platform: effectivePlatform() });
        }
      } catch (_) {}
      return true;
    }

    function closeModal() {
      if (modalEl) modalEl.classList.remove('is-open');
    }

    function finishMessage() {
      var plat = effectivePlatform();
      var whereFeedback = plat === 'rustore' ? 'в отзывах' : 'в комментариях';
      return 'Вот это да, вы прошли всю игру! Если хотите ещё уровней — оставляйте пожелания ' + whereFeedback + ', а пока можете посмотреть другие мои игры:';
    }

    function renderFinishShelf(container) {
      if (!container) return false;
      var games = getGames();
      if (!games.length) {
        container.innerHTML = '';
        container.style.display = 'none';
        return false;
      }
      container.style.display = '';
      container.innerHTML =
        '<div class="mg-finish">' +
          '<p class="mg-finish-msg">' + escapeHtml(finishMessage()) + '</p>' +
          '<div class="mg-finish-list">' + renderCardsHtml(games.slice(0, 3), true) + '</div>' +
        '</div>';
      wireClicks(container, games, 'finish');
      return true;
    }

    function refreshRemote() {
      if (!useRemote || !cfg.remoteCatalogUrl || typeof fetch !== 'function') return Promise.resolve(false);
      var ctrl = typeof AbortController === 'function' ? new AbortController() : null;
      var timer = ctrl ? setTimeout(function () { ctrl.abort(); }, 2500) : null;
      return fetch(cfg.remoteCatalogUrl, ctrl ? { signal: ctrl.signal, cache: 'no-cache' } : { cache: 'no-cache' })
        .then(function (r) { return r.ok ? r.json() : null; })
        .then(function (data) {
          if (timer) clearTimeout(timer);
          if (data && Array.isArray(data.games) && data.games.length) {
            catalog = data;
            saveCached(data);
            if (typeof cfg.onChange === 'function') cfg.onChange(getGames());
            return true;
          }
          return false;
        })
        .catch(function () {
          if (timer) clearTimeout(timer);
          return false;
        });
    }

    if (useRemote) {
      setTimeout(refreshRemote, 800);
    }

    return {
      getGames: getGames,
      hasGames: hasGames,
      openModal: openModal,
      closeModal: closeModal,
      renderFinishShelf: renderFinishShelf,
      refreshRemote: refreshRemote,
      openGame: openGame
    };
  }

  root.StudioMoreGames = {
    create: create,
    FALLBACK_CATALOG: FALLBACK_CATALOG
  };
})(typeof window !== 'undefined' ? window : globalThis);
