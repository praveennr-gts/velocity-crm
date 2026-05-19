/**
 * Shared dark "marketing bar" pinned to the viewport bottom.
 *
 *   const bar = MarketingBar.mount({
 *     getCount: () => selectedSavedIds.size,
 *     getSelected: () => [...selectedSavedIds],
 *     onClear: () => { selectedSavedIds.clear(); applyFilters(); bar.update(); },
 *     actions: [
 *       { key:'compare', label:'Compare', icon: svgCompare, onClick: actionCompare },
 *       { key:'share',   label:'Share',   icon: svgShare,   onClick: actionShare   },
 *       { key:'print',   label:'Print',   icon: svgPrint,   onClick: actionPrint   }
 *     ]
 *   });
 *
 *   bar.update();   // call after the selection count changes
 *   bar.destroy();  // remove from DOM
 *
 * The bar autoshows when `getCount() > 0` and hides at 0. It owns the DOM
 * node it creates (appended to document.body) and removes it on destroy.
 */
(function(){
  "use strict";

  // SVG icons used by the affinity action set. CRM can pass its own.
  var ICONS = {
    compare: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="15" height="15"><circle cx="12" cy="12" r="9"/><path d="M12 8v8M8 12h8"/></svg>',
    share:   '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="15" height="15"><path d="M4 4h16v16H4z"/><path d="M22 6l-10 7L2 6"/></svg>',
    print:   '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="15" height="15"><polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/></svg>',
    suggest: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="15" height="15"><path d="M14 9V5a3 3 0 0 0-6 0v4H4l1 12h14l1-12h-4z"/></svg>',
    tour:    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="15" height="15"><circle cx="12" cy="12" r="10"/><polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88"/></svg>',
    close:   '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" width="16" height="16"><line x1="6" y1="6" x2="18" y2="18"/><line x1="18" y1="6" x2="6" y2="18"/></svg>'
  };

  function mount(opts){
    opts = opts || {};
    var getCount = typeof opts.getCount === "function" ? opts.getCount : function(){ return 0; };
    var actions  = Array.isArray(opts.actions) ? opts.actions : [];
    var onClear  = typeof opts.onClear === "function" ? opts.onClear : function(){};

    var root = document.createElement("div");
    root.className = "mk-bar";
    root.setAttribute("role", "toolbar");
    root.setAttribute("aria-label", "Marketing actions");

    var btnHtml = actions.map(function(a){
      var ic = a.icon || ICONS[a.key] || "";
      return ''
        + '<button type="button" class="mk-bar__btn" data-action="' + a.key + '">'
        +   '<span class="mk-bar__ic">' + ic + '</span>'
        +   '<span>' + a.label + '</span>'
        + '</button>';
    }).join("");

    root.innerHTML = ''
      + '<div class="mk-bar__count-wrap">'
      +   '<div class="mk-bar__count" data-mk-count>0</div>'
      +   '<span class="mk-bar__label">Listings</span>'
      + '</div>'
      + '<div class="mk-bar__actions">' + btnHtml + '</div>'
      + '<button type="button" class="mk-bar__close" aria-label="Clear selection">' + ICONS.close + '</button>';

    document.body.appendChild(root);

    var countEl = root.querySelector("[data-mk-count]");
    var visible = false;

    function update(){
      var n = getCount() | 0;
      countEl.textContent = String(n);
      var shouldShow = n > 0;
      if (shouldShow !== visible) {
        visible = shouldShow;
        if (shouldShow) {
          // Force a reflow before adding .open so the transform animates.
          root.offsetHeight;  // jshint ignore:line
          root.classList.add("open");
        } else {
          root.classList.remove("open");
        }
      }
    }

    // Wire action buttons
    root.querySelectorAll(".mk-bar__btn").forEach(function(btn){
      btn.addEventListener("click", function(){
        var key = btn.getAttribute("data-action");
        var def = actions.find(function(a){ return a.key === key; });
        if (def && typeof def.onClick === "function") def.onClick();
      });
    });
    root.querySelector(".mk-bar__close").addEventListener("click", function(){
      onClear();
    });

    // Initial paint
    update();

    return {
      update: update,
      destroy: function(){ if (root.parentNode) root.parentNode.removeChild(root); }
    };
  }

  window.MarketingBar = { mount: mount, ICONS: ICONS };
})();
