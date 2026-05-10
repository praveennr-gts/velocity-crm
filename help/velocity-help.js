/**
 * velocity-help.js — engine for the Velocity CRM in-app help/tour layer.
 *
 * This file is the GENERIC ENGINE. Each page registers its own tour
 * data file (e.g. help/tours/dashboard.js) which calls
 * VelocityHelp.registerTour(id, definition); the engine handles the
 * rest — backdrop, popover, animations, FAB, banner, navigation.
 *
 * ── Architecture ──────────────────────────────────────────────────────
 *   help/
 *     velocity-help.js     ← THIS FILE. The engine.
 *     tours/dashboard.js   ← Step content for Dashboard.
 *     tours/contacts.js    ← (future) Step content for Contacts.
 *
 *   Adding a tour for a new page = creating one data file with
 *   sections + steps. No engine changes required.
 *
 * ── Tour registration API ────────────────────────────────────────────
 *   VelocityHelp.registerTour("dashboard", {
 *     match: () => location.pathname.endsWith("velocity_crm.html"),
 *     sections: [
 *       { id, label, icon, iconSvg?, selector?, side?, align?, steps: [
 *         { icon, heading, body, tip?, element?, side?, align?,
 *           popoverPlacement?, nextBtnText?, onDeselected? }
 *       ]}
 *     ],
 *   });
 *
 *   sections[].iconSvg     → gold SVG drawn in the popover header
 *                            (falls back to sections[].icon emoji)
 *   step.element           → CSS selector to anchor on. Overrides
 *                            section.selector. If a TH, engine auto-
 *                            applies column-walk (cutout = full column).
 *   step.popoverPlacement  → function(popoverEl, targetEl) — custom
 *                            popover positioning. Overrides default.
 *
 * ── Discovery model ───────────────────────────────────────────────────
 *   • The "Help" item in the top nav summons a floating purple "?" FAB
 *     at bottom-right (animated fly-in from the nav). The FAB is
 *     opt-in — it does NOT appear at boot.
 *   • The FAB:
 *       – Click body  → run the tour
 *       – Hover        → reveals a small ✕ close button
 *       – Click ✕     → flies back to the Help nav with a hint pop
 *   • First-time visitors: tour auto-runs ~1s after the dashboard
 *     mounts. The FAB stays hidden; the tour's last step explains the
 *     Help nav as the re-entry path.
 *
 * ── Card design ───────────────────────────────────────────────────────
 *   Black header  · gold section icon + gold section title + close ✕
 *   Indigo gradient accent stripe
 *   White body    · detail icon (left) + detail title (right) + body
 *                   text + optional 💡 Tip + within-section dots
 *   Black footer  · ⏪ prev-section · ◀ Back · Next ▶ · ⏩ next-section
 *
 *   Buttons in the footer are dark by default; only the active hover
 *   state gets purple+white. Disabled states fade. Standard CRM
 *   12px / 600-weight / 6px-radius sizing.
 *
 * ── Hierarchical content ──────────────────────────────────────────────
 *   The tour is organized into SECTIONS. Each section has an OVERVIEW
 *   step plus optional DETAIL steps. The footer's section-skip arrows
 *   let users jump section by section; Back/Next walks step by step.
 *
 *   The Active Clients section is intentionally the most detailed —
 *   one step per column header plus one for the row-action cluster —
 *   to demonstrate what a thorough column-by-column walkthrough feels
 *   like. Other sections will mature to similar depth once the pattern
 *   is validated.
 *
 * ── Other integrations ────────────────────────────────────────────────
 *   • Connect-modal handling: if the email Connect modal is up at tour
 *     start, the FIRST step explains it; "Skip for now" closes it.
 *   • Chat-toast suppression: while the tour runs we add the body
 *     class `velocity-help-tour-active`; CSS hides #velocity-toast-host.
 *   • Scroll-to-center: every highlight scrolls the target into the
 *     viewport's vertical center (smooth) so popovers never anchor to
 *     an above-the-fold element.
 *
 * ── Removing this feature cleanly ─────────────────────────────────────
 *   1. Delete the help/ folder
 *   2. Remove the <script> tag from crm/velocity_crm.html
 *   3. (Optional) Remove data-tour="..." attributes from
 *      dashboard-page.jsx, connect-modal.jsx, and the Help nav
 *      special-case in app.jsx — all inert without this code.
 */
(function(){
  "use strict";

  // ── Config ──────────────────────────────────────────────────────────
  const DRIVER_JS_URL  = "https://cdn.jsdelivr.net/npm/driver.js@1.3.1/dist/driver.js.iife.js";
  const DRIVER_CSS_URL = "https://cdn.jsdelivr.net/npm/driver.js@1.3.1/dist/driver.css";

  const LS_SEEN_KEY        = "velocity:help:dashboard-tour:seen";
  const LS_BANNER_KEY      = "velocity:help:first-run-banner-seen";
  const BANNER_DELAY_MS    = 1400; // wait for dashboard to settle before showing banner
  const HELP_NAV_SELECTOR  = "[data-tour='help-nav']";
  const FAB_ID             = "velocity-help-fab";
  const BANNER_ID          = "velocity-help-banner";

  let _activeDriver = null;
  let _flatSteps = [];

  // Tour registry — populated by VelocityHelp.registerTour(id, def).
  // Each tour gets its own entry; the engine looks up `_activeTourId`
  // on .runTour(id) and works from that tour's sections/steps.
  const _tours = {};
  let _activeTourId = null;
  // Public gold constant — exposed as VelocityHelp.GOLD so tour data
  // files can stamp gold strokes/fills into their own SVG icons.
  const GOLD = "#f4bd58";

  function escapeHtml(s){
    return String(s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;");
  }

  // ── Tour registry / lookup ─────────────────────────────────────────
  // Tour data files (help/tours/*.js) call registerTour to add their
  // sections + behaviours. The engine's runTour(id) looks up the
  // registered definition. Each tour stays self-contained — its
  // sections, custom positioners, and conditional logic live in its
  // own file.
  function registerTour(id, def){
    if(!id || !def){
      console.warn("[velocity-help] registerTour requires id + definition");
      return;
    }
    _tours[id] = def;
  }
  function getTour(id){ return _tours[id] || null; }
  // Find the first registered tour whose match() returns true. Tours
  // without a match() function are ignored unless explicitly named in
  // runTour(id). Used by the FAB / banner / Help nav so they can run
  // "the tour for this page" without hard-coding a tour id.
  function findActivePageTour(){
    for(const id of Object.keys(_tours)){
      const def = _tours[id];
      try{
        if(typeof def.match === "function" && def.match()) return id;
      }catch{}
    }
    // Fallback to the first registered tour. Single-tour deployments
    // (today: Dashboard only) work without a match() being supplied.
    const ids = Object.keys(_tours);
    return ids.length ? ids[0] : null;
  }

  function flattenSections(sections){
    const flat = [];
    sections.forEach((sec, sectionIdx) => {
      sec.steps.forEach((step, stepInSection) => {
        flat.push({
          sectionIdx,
          sectionId:      sec.id,
          sectionLabel:   sec.label,
          sectionIcon:    sec.icon,
          // Section can supply a gold SVG (drawn in the popover header)
          // to match the icon used on the actual page module. When
          // omitted the engine falls back to the section's emoji icon.
          sectionIconSvg: sec.iconSvg || null,
          stepInSection,
          sectionLength: sec.steps.length,
          // step.element overrides section.selector when present (used
          // by per-column / per-cell deep-dive walks).
          element: step.element || sec.selector || null,
          side:    step.side  || sec.side,
          align:   step.align || sec.align,
          icon:    step.icon,
          heading: step.heading,
          body:    step.body,
          tip:     step.tip,
          nextBtnText:  step.nextBtnText,
          onDeselected: step.onDeselected,
          // Custom popover placement function. Engine calls this in a
          // 300ms burst loop after the step renders so we beat any
          // re-positioning Driver.js emits on its own. Signature:
          // (popoverEl, targetEl) => void. Sets inline styles via
          // setProperty(..., 'important').
          popoverPlacement: step.popoverPlacement || null,
        });
      });
    });
    return flat;
  }

  function nextSectionIndex(currentFlatIdx){
    const cur = _flatSteps[currentFlatIdx];
    if(!cur) return null;
    for(let i = currentFlatIdx + 1; i < _flatSteps.length; i++){
      if(_flatSteps[i].sectionIdx > cur.sectionIdx) return i;
    }
    return null;
  }
  function prevSectionIndex(currentFlatIdx){
    const cur = _flatSteps[currentFlatIdx];
    if(!cur) return null;
    let targetSection = -1;
    for(let i = currentFlatIdx - 1; i >= 0; i--){
      if(_flatSteps[i].sectionIdx < cur.sectionIdx){
        targetSection = _flatSteps[i].sectionIdx; break;
      }
    }
    if(targetSection < 0) return null;
    for(let i = 0; i < _flatSteps.length; i++){
      if(_flatSteps[i].sectionIdx === targetSection) return i;
    }
    return null;
  }

  // ── Card renderer ──────────────────────────────────────────────────
  function buildCardHtml(step, flatIdx, totalFlat){
    let dots = '';
    for(let i = 0; i < step.sectionLength; i++){
      dots += `<span class="${i === step.stepInSection ? 'vh-dot vh-dot-on' : 'vh-dot'}"></span>`;
    }
    const tipBlock = step.tip
      ? `<div class="vh-tip"><span class="vh-tip-icon">💡</span><span><b>Tip:</b> ${step.tip}</span></div>`
      : '';

    const isFirst = flatIdx === 0;
    const isLast  = flatIdx === totalFlat - 1;
    const hasPrevSection = prevSectionIndex(flatIdx) !== null;
    const hasNextSection = nextSectionIndex(flatIdx) !== null;
    const nextLabel = step.nextBtnText || (isLast ? "Got it" : "Next");

    // Header — gold section icon + gold section title + close.
    // Section header omitted on the welcome step (no useful section name),
    // replaced with a slim spacer so layout stays consistent.
    const showHeader = step.sectionLabel && step.sectionLabel !== "Welcome";

    // Prefer the real CRM SVG icon when we have one mapped for this
    // section (matches the icon the agent sees on the actual module).
    // Fall back to the section's emoji for sections without a mapped
    // SVG (e.g. dynamic / future sections added by external authors).
    // Prefer the section-supplied gold SVG (matches the icon shown on
    // the actual page module). Fall back to the section's emoji icon
    // for tours that don't supply per-section SVGs.
    const headerIcon = step.sectionIconSvg || `<span class="vh-hdr-emoji">${step.sectionIcon || '✨'}</span>`;

    return `
      <div class="vh-v3">
        ${showHeader ? `
          <header class="vh-hdr">
            <span class="vh-hdr-icon">${headerIcon}</span>
            <span class="vh-hdr-title">${escapeHtml(step.sectionLabel)}</span>
            <button type="button" class="vh-hdr-close" data-vh-action="close" aria-label="Close">
              <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
            </button>
          </header>
        ` : `
          <header class="vh-hdr vh-hdr-min">
            <span class="vh-hdr-spacer"></span>
            <button type="button" class="vh-hdr-close" data-vh-action="close" aria-label="Close">
              <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
            </button>
          </header>
        `}
        <div class="vh-accent"></div>
        <div class="vh-body-area">
          <div class="vh-detail-row">
            <span class="vh-detail-icon">${step.icon || '✨'}</span>
            <h2 class="vh-detail-title">${escapeHtml(step.heading)}</h2>
          </div>
          <div class="vh-body-text">${step.body}</div>
          ${tipBlock}
          <div class="vh-section-dots" aria-hidden="true">${dots}</div>
        </div>
        <footer class="vh-ftr">
          <button type="button" class="vh-btn vh-btn-icon"
            data-vh-action="prev-section"
            title="Previous section"
            aria-label="Previous section"
            ${hasPrevSection ? '' : 'disabled'}>
            <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="11 17 6 12 11 7"/><polyline points="18 17 13 12 18 7"/></svg>
          </button>
          <div class="vh-ftr-mid">
            <button type="button" class="vh-btn vh-btn-step"
              data-vh-action="prev"
              ${isFirst ? 'disabled' : ''}>
              <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 18 9 12 15 6"/></svg><span>Back</span>
            </button>
            <button type="button" class="vh-btn vh-btn-step"
              data-vh-action="next">
              <span>${escapeHtml(nextLabel)}</span><svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"/></svg>
            </button>
          </div>
          <button type="button" class="vh-btn vh-btn-icon"
            data-vh-action="next-section"
            title="Next section"
            aria-label="Next section"
            ${hasNextSection ? '' : 'disabled'}>
            <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="13 17 18 12 13 7"/><polyline points="6 17 11 12 6 7"/></svg>
          </button>
        </footer>
      </div>
    `;
  }

  // ── Driver.js lazy-loader ──────────────────────────────────────────
  let _driverPromise = null;
  function ensureDriverLoaded(){
    if(window.driver && window.driver.js && window.driver.js.driver) return Promise.resolve();
    if(_driverPromise) return _driverPromise;
    _driverPromise = new Promise((resolve, reject) => {
      if(!document.querySelector('link[data-velocity-help="driver-css"]')){
        const link = document.createElement("link");
        link.rel = "stylesheet";
        link.href = DRIVER_CSS_URL;
        link.dataset.velocityHelp = "driver-css";
        document.head.appendChild(link);
      }
      const s = document.createElement("script");
      s.src = DRIVER_JS_URL;
      s.async = true;
      s.onload  = () => resolve();
      s.onerror = () => reject(new Error("Failed to load Driver.js from CDN"));
      document.head.appendChild(s);
    });
    return _driverPromise;
  }

  // ── Brand-color overrides + new card design ────────────────────────
  function injectBrandOverrides(){
    if(document.getElementById("velocity-help-overrides")) return;
    const css = `
      .vh-popover .driver-popover-title,
      .vh-popover .driver-popover-progress-text,
      .vh-popover .driver-popover-footer,
      .vh-popover .driver-popover-close-btn{ display: none !important; }
      .vh-popover .driver-popover-description{ margin: 0 !important; padding: 0 !important; }

      .vh-popover{
        font-family: 'Open Sans', -apple-system, BlinkMacSystemFont, sans-serif !important;
        border-radius: 14px !important;
        box-shadow:
          0 30px 70px rgba(0,0,0,.32),
          0 8px 20px rgba(0,0,0,.14),
          0 0 0 1px rgba(15,23,32,.6) !important;
        padding: 0 !important;
        max-width: 420px !important;
        background: #ffffff !important;
        overflow: hidden !important;
        /* Step-to-step transition. Driver.js destroys and re-creates
           the popover element on every Next/Back; this animation runs
           each time the new card is created. transition:none disables
           any opacity transition Driver might apply that would compete
           with our keyframe. */
        transition: none !important;
        animation: vh-pop-in .4s ease-in-out both !important;
      }
      /* Pure opacity fade-in matched to the .4s fade-out (vh-step-fade-out)
         with the same ease-in-out curve so Next/Back feels perfectly
         symmetric — no perceived "jump in" because the new card now
         takes the same time to appear as the old one took to leave. */
      @keyframes vh-pop-in {
        0%   { opacity: 0; }
        100% { opacity: 1; }
      }

      .vh-v3{ display: flex; flex-direction: column; }

      /* ── Header: gold section icon + gold section title + close ── */
      /* Header height locked to 52px so it matches the footer (52px
         too: 11px padding + 30px button + 11px padding). The matched
         heights frame the body symmetrically. */
      .vh-hdr{
        background: #0f1720;
        color: #fff;
        padding: 0 16px;
        height: 52px;
        display: flex;
        align-items: center;
        gap: 12px;
      }
      .vh-hdr-min{ padding: 0 16px; }
      .vh-hdr-spacer{ flex: 1; }
      .vh-hdr-icon{
        flex-shrink: 0;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        line-height: 1;
        filter: drop-shadow(0 2px 5px rgba(244,189,88,.32));
      }
      .vh-hdr-icon svg{ display: block; width: 20px; height: 20px; }
      .vh-hdr-emoji{ font-size: 20px; line-height: 1; }
      .vh-hdr-title{
        flex: 1;
        font-size: 15.5px;
        font-weight: 700;
        letter-spacing: -0.01em;
        color: #f4bd58;
        text-shadow: 0 1px 0 rgba(0,0,0,.4);
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .vh-hdr-close{
        flex-shrink: 0;
        background: transparent;
        border: none;
        outline: none;
        color: rgba(255,255,255,.55);
        padding: 6px;
        cursor: pointer;
        border-radius: 6px;
        display: flex; align-items: center; justify-content: center;
        transition: background .15s, color .15s, transform .15s;
        -webkit-tap-highlight-color: transparent;
      }
      .vh-hdr-close:focus,
      .vh-hdr-close:focus-visible,
      .vh-hdr-close:active{
        outline: none !important;
        box-shadow: none !important;
        border: none !important;
      }
      .vh-hdr-close:hover{
        background: rgba(255,255,255,.1);
        color: #fff;
        transform: scale(1.1);
      }

      /* Indigo→violet stripe between header and body. */
      .vh-accent{
        height: 2px;
        background: linear-gradient(90deg, #5a52e0 0%, #8b5cf6 50%, #6366f1 100%);
      }

      /* ── Body: detail icon + detail title + body text + tip + dots ── */
      .vh-body-area{
        padding: 22px 24px 18px 24px;
        background: #ffffff;
      }
      .vh-detail-row{
        display: flex;
        align-items: center;
        gap: 14px;
        margin-bottom: 12px;
      }
      .vh-detail-icon{
        flex-shrink: 0;
        font-size: 34px;
        line-height: 1;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 44px;
      }
      .vh-detail-title{
        font-size: 17px;
        font-weight: 700;
        color: #0f1720;
        letter-spacing: -0.012em;
        line-height: 1.25;
        margin: 0;
        flex: 1;
        min-width: 0;
      }
      .vh-body-text{
        font-size: 13.5px;
        line-height: 1.65;
        color: #475569;
      }
      .vh-body-text b{ color: #0f1720; font-weight: 700; }
      .vh-body-text i{ color: #1a2029; font-style: italic; }

      .vh-tip{
        margin-top: 14px;
        padding: 11px 13px;
        background: linear-gradient(180deg, #f4f3fb 0%, #ebe9ff 100%);
        border: 1px solid #e0dcfa;
        border-left: 3px solid #5a52e0;
        border-radius: 8px;
        display: flex;
        align-items: flex-start;
        gap: 10px;
        font-size: 12px;
        line-height: 1.55;
        color: #475569;
      }
      .vh-tip-icon{ flex-shrink: 0; font-size: 14px; line-height: 1.2; }
      .vh-tip b{ color: #0f1720; font-weight: 700; margin-right: 3px; }

      .vh-section-dots{
        display: flex; gap: 7px;
        justify-content: center;
        align-items: center;
        margin-top: 18px;
      }
      /* Uniform circular dots, no halo, no size change. Selected one
         is simply purple — cleanest possible "you are here" indicator
         without layout shift. */
      .vh-section-dots .vh-dot{
        width: 8px; height: 8px;
        border-radius: 50%;
        background: #d4d4e8;
        transition: background .25s ease;
      }
      .vh-section-dots .vh-dot-on{
        background: #5a52e0;
      }

      /* ── Footer: dark default buttons, purple+white on hover ────── */
      /* Footer is intentionally a touch taller than the 52px header
         so the dense 4-button row has breathing room. Top edge of the
         footer carries the same indigo→violet→purple gradient stripe
         as the bottom edge of the header — symmetric framing. */
      .vh-ftr{
        position: relative;
        background: #0f1720;
        /* Top padding 15 vs bottom 13 to optically center the buttons.
           The 2px gradient stripe (::before) at the top consumes 2px of
           the visible space above the buttons; without compensating,
           buttons read as sitting too high in the footer. */
        padding: 15px 14px 13px;
        height: 58px;
        box-sizing: border-box;
        display: flex;
        align-items: center;
        gap: 8px;
      }
      .vh-ftr::before{
        content: '';
        position: absolute;
        top: 0; left: 0; right: 0;
        height: 2px;
        background: linear-gradient(90deg, #5a52e0 0%, #8b5cf6 50%, #6366f1 100%);
      }
      .vh-ftr-mid{
        flex: 1;
        display: flex;
        justify-content: center;
        gap: 8px;
      }

      .vh-btn{
        font-family: 'Open Sans', sans-serif;
        font-size: 12px;
        font-weight: 600;
        line-height: 1;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 6px;
        border-radius: 6px;
        padding: 0 12px;
        height: 30px;
        background: rgba(255,255,255,.04);
        border: 1px solid rgba(255,255,255,.16);
        color: #cbd5e1;
        transition: background .15s, color .15s, border-color .15s, transform .12s, box-shadow .15s, opacity .15s;
        white-space: nowrap;
        vertical-align: middle;
      }
      .vh-btn svg{ display: block; }
      .vh-btn span{ line-height: 1; display: inline-block; }
      /* Hover: only the colour swap — no Y-translate or shadow lift.
         Movement on every hover felt jumpy with the dense button row. */
      .vh-btn:hover:not(:disabled){
        background: #5a52e0;
        border-color: #5a52e0;
        color: #ffffff;
      }
      .vh-btn:disabled{
        opacity: .28;
        cursor: not-allowed;
      }
      .vh-btn-icon{
        width: 36px;
        padding: 0;
      }
      .vh-btn-step{
        min-width: 76px;
      }
      .vh-btn-step span{ display: inline-block; }

      /* ── Highlighted target ring + overlay ───────────────────────── */
      .driver-active-element{
        outline: 2px solid #5a52e0 !important;
        outline-offset: 4px !important;
        border-radius: 8px !important;
        animation: vh-highlight-pulse 2.4s ease-out 1 !important;
      }
      @keyframes vh-highlight-pulse {
        0%   { box-shadow: 0 0 0 0 rgba(90,82,224,.45); }
        70%  { box-shadow: 0 0 0 14px rgba(90,82,224,0); }
        100% { box-shadow: 0 0 0 0 rgba(90,82,224,0); }
      }
      /* Hide Driver's overlay entirely — it re-renders on every step
         transition which read as a blink. We render our own
         persistent backdrop (#velocity-help-backdrop) that survives
         step transitions and just animates its cutout position. */
      .driver-overlay{ display: none !important; }

      /* Persistent backdrop for the whole tour. A 0×0 element with a
         huge box-shadow paints the page dim around it. On each step
         we move + resize this element to wrap the highlighted target;
         the box-shadow stays put so the visible dim is rock-stable
         across transitions. The element itself carries the PURPLE
         BORDER (not Driver's outline on the highlighted element) so
         the border IS the cutout boundary — no gap, no double-line.
         Cutout position is animated for a smooth glide. */
      #velocity-help-backdrop{
        position: fixed;
        pointer-events: none;
        z-index: 9997;
        border-radius: 8px;
        border: 3px solid #5a52e0;
        box-sizing: border-box;
        /* Just the border + dim — no diffuse outer glow. The glow
           was blending differently against the dark page-nav at the
           top vs the lighter page background below, making the top
           border look heavier than the bottom. Plain box-shadow
           keeps the border visually uniform on all four sides. */
        box-shadow: 0 0 0 9999px rgba(15,23,32,.66);
        /* No transition. Animating size/position made the box-shadow
           dim region slide between steps, which read as the dark
           overlay "blinking/pulsing" during Next/Back. The cutout
           snap is hidden behind the popover fade-out → fade-in. */
      }
      /* Suppress Driver's per-element outline while the tour is
         running — we don't want a second purple line drawn around
         the highlighted element when the backdrop already has one
         at its boundary. */
      body.velocity-help-tour-active .driver-active-element{
        outline: none !important;
        box-shadow: none !important;
        animation: none !important;
      }

      /* During column-walk steps the agent needs to see the highlighted
         column at FULL clarity — no dimming, no tint. We hide Driver's
         backdrop SVG entirely while a column step is active. The
         column's purple border alone draws the eye. */
      body.vh-column-step .driver-overlay{ display: none !important; }
      /* Also suppress Driver's per-element outline ring on the TH so
         the only visible highlight is our continuous column rectangle.
         Otherwise the agent sees two stacked rectangles (Driver's TH
         ring + our overlay starting just below) instead of one. */
      body.vh-column-step .driver-active-element{
        outline: none !important;
        animation: none !important;
        box-shadow: none !important;
      }

      /* ── Column-step popover position ───────────────────────────
         For Active Clients column-walk steps, the popover lives in a
         slot that's anchored to the TABLE itself but sized smaller so
         it doesn't overlap the highlighted column. We position it
         dynamically in JS (see positionColumnPopover) — the CSS here
         just locks down the geometry: fixed positioning, a max-width
         that's narrower than half the viewport so it always fits
         beside the column, and transform:none to override Driver.js's
         own translate-based positioning. */
      /* Default pinned position is top-right of the viewport. Column
         steps override this via JS (positionColumnPopover) to anchor
         the popover next to the highlighted column; the overview step
         (and any non-column step that gets pinned) inherits this
         CSS-only top:88px / right:30px slot. Without these defaults
         a position:fixed element with no inset values falls to (0,0)
         — the bug that was placing the overview popover at top-left. */
      .vh-popover.vh-popover-pinned{
        position: fixed !important;
        top: 88px !important;
        right: 30px !important;
        left: auto !important;
        bottom: auto !important;
        transform: none !important;
        margin: 0 !important;
        max-width: 360px !important;
        width: 360px !important;
      }

      /* Column-focus overlay fade-in (Active Clients walk). */
      @keyframes vh-col-fade-in {
        0%   { opacity: 0; }
        100% { opacity: 1; }
      }

      /* ── Help nav close-pulse: PURPLE border, single pulse, slow fade ─ */
      [data-tour='help-nav'].vh-help-nav-spotlight{
        position: relative;
        border-radius: 6px;
        animation: vh-help-nav-pulse 2.6s cubic-bezier(.25,.46,.45,.94) 1 forwards;
      }
      @keyframes vh-help-nav-pulse{
        0%   { box-shadow: 0 0 0 0 rgba(90,82,224,.85),
                           0 0 0 0 rgba(90,82,224,0); }
        25%  { box-shadow: 0 0 0 3px rgba(90,82,224,.85),
                           0 0 18px 4px rgba(90,82,224,.45); }
        100% { box-shadow: 0 0 0 3px rgba(90,82,224,0),
                           0 0 26px 8px rgba(90,82,224,0); }
      }

      /* ── First-run banner ───────────────────────────────────────
         Soft prompt anchored under the Help nav item, shown ONCE per
         agent (gated by localStorage). Replaces the more aggressive
         auto-running tour — respects the agent's flow while making
         the Help nav item discoverable. Dismisses by:
           – clicking its ✕
           – clicking Help in the nav (the click handler in app.jsx
             calls showFab which dismisses the banner) */
      #${BANNER_ID}{
        position: fixed;
        background: #0f1720;
        color: #fff;
        padding: 11px 12px 11px 14px;
        border-radius: 10px;
        font-family: 'Open Sans', sans-serif;
        font-size: 12.5px;
        font-weight: 500;
        line-height: 1.45;
        z-index: 4001;
        box-shadow: 0 16px 36px rgba(15,23,32,.4), 0 4px 10px rgba(15,23,32,.18);
        display: flex;
        align-items: center;
        gap: 10px;
        max-width: 320px;
        border: 1px solid rgba(244,189,88,.3);
        opacity: 0;
        transform: translateY(-6px);
        animation: vh-banner-in .42s cubic-bezier(.2,.85,.3,1.05) .1s forwards;
      }
      #${BANNER_ID}::before{
        content: '';
        position: absolute;
        left: 50%; top: -5px;
        transform: translateX(-50%) rotate(45deg);
        width: 10px; height: 10px;
        background: #0f1720;
        border-top: 1px solid rgba(244,189,88,.3);
        border-left: 1px solid rgba(244,189,88,.3);
      }
      #${BANNER_ID}.vh-banner-out{
        animation: vh-banner-out .32s ease-in both;
      }
      .vh-banner-emoji{ font-size: 18px; flex-shrink: 0; line-height: 1; }
      .vh-banner-text{ flex: 1; }
      .vh-banner-text b{ color: #f4bd58; font-weight: 700; }
      .vh-banner-close{
        flex-shrink: 0;
        background: transparent;
        border: none;
        color: rgba(255,255,255,.55);
        padding: 5px;
        cursor: pointer;
        border-radius: 4px;
        display: flex; align-items: center; justify-content: center;
        transition: background .15s, color .15s;
      }
      .vh-banner-close:hover{
        background: rgba(255,255,255,.12);
        color: #fff;
      }
      @keyframes vh-banner-in {
        to { opacity: 1; transform: translateY(0); }
      }
      @keyframes vh-banner-out {
        from { opacity: 1; transform: translateY(0); }
        to   { opacity: 0; transform: translateY(-6px); }
      }

      /* "Click Help to bring it back" hint near nav. */
      #velocity-help-hint{
        position: fixed;
        background: #0f1720; color: #fff;
        padding: 10px 14px; border-radius: 8px;
        font-family: 'Open Sans', sans-serif;
        font-size: 12.5px; font-weight: 600;
        white-space: nowrap;
        z-index: 4001;
        box-shadow: 0 12px 28px rgba(15,23,32,.32);
        opacity: 0;
        transform: translateY(-6px);
        animation: vh-hint-in .32s cubic-bezier(.2,.85,.3,1.05) .25s forwards,
                   vh-hint-out .55s ease-in 3.6s forwards;
        pointer-events: none;
      }
      #velocity-help-hint::before{
        content: '';
        position: absolute;
        left: 50%; top: -5px;
        transform: translateX(-50%) rotate(45deg);
        width: 10px; height: 10px;
        background: #0f1720;
      }
      @keyframes vh-hint-in { to { opacity: 1; transform: translateY(0); } }
      @keyframes vh-hint-out {
        from { opacity: 1; transform: translateY(0); }
        to   { opacity: 0; transform: translateY(-6px); }
      }

      /* ── Floating help FAB (opt-in via Help nav click) ──────────── */
      /* 3D-rounded FAB. Layered effects produce a spherical look:
           – radial highlight (top-left): simulates light source
           – linear gradient: base body colour
           – inset top highlight: rim catches the light
           – inset bottom shadow: rim falls into shadow
           – outer shadow: lift / floating impression */
      #${FAB_ID}{
        position: fixed;
        right: 20px; bottom: 20px;
        width: 48px; height: 48px;
        border-radius: 50%;
        background:
          radial-gradient(circle at 32% 28%, rgba(255,255,255,.42) 0%, rgba(255,255,255,0) 38%),
          linear-gradient(160deg, #7c72f5 0%, #5a52e0 55%, #4a43c4 100%);
        color: #fff;
        border: none;
        cursor: pointer;
        box-shadow:
          inset 0 1.5px 1px rgba(255,255,255,.42),
          inset 0 -2.5px 4px rgba(15,23,32,.32),
          0 14px 32px rgba(90,82,224,.42),
          0 4px 8px rgba(15,23,32,.22);
        display: flex; align-items: center; justify-content: center;
        z-index: 4000;
        font-family: 'Open Sans', sans-serif;
        font-size: 22px; font-weight: 700; line-height: 1;
        text-shadow: 0 1px 2px rgba(15,23,32,.3);
        transition: transform .2s ease, box-shadow .2s ease;
      }
      #${FAB_ID}:hover{
        transform: translateY(-2px) scale(1.05);
        box-shadow:
          inset 0 1.5px 1px rgba(255,255,255,.5),
          inset 0 -2.5px 4px rgba(15,23,32,.34),
          0 18px 42px rgba(90,82,224,.5),
          0 6px 12px rgba(15,23,32,.26);
      }
      #${FAB_ID}:active{
        transform: translateY(0) scale(1);
        box-shadow:
          inset 0 2px 4px rgba(15,23,32,.4),
          inset 0 -1px 1px rgba(255,255,255,.18),
          0 4px 10px rgba(90,82,224,.3);
      }

      #${FAB_ID} .vh-fab-close{
        position: absolute;
        top: -3px; right: -3px;
        width: 16px; height: 16px;
        border-radius: 50%;
        background: #1a2029;
        color: #fff;
        line-height: 0;
        display: flex; align-items: center; justify-content: center;
        opacity: 0;
        transform: scale(.55);
        transition: opacity .18s ease, transform .18s ease, background .15s ease;
        pointer-events: none;
        box-shadow: 0 2px 5px rgba(0,0,0,.3);
      }
      #${FAB_ID} .vh-fab-close svg{ display: block; }
      #${FAB_ID}:hover .vh-fab-close{
        opacity: 1; transform: scale(1); pointer-events: auto;
      }
      #${FAB_ID} .vh-fab-close:hover{
        background: #ef4444;
        transform: scale(1.15);
      }
      /* Suppress the close ✕ during ANY FAB flight (open / return /
         help-nav fly-in / wiggle). Without this, a hover that lands
         while the FAB is mid-air briefly shows the ✕ riding along —
         distracting and visually inconsistent. The X only belongs to
         the FAB once it has settled into its lower-right slot. */
      #${FAB_ID}.vh-fab-fly-in .vh-fab-close,
      #${FAB_ID}.vh-fab-fly-out .vh-fab-close,
      #${FAB_ID}.vh-fab-returning .vh-fab-close,
      #${FAB_ID}.vh-fab-wiggle .vh-fab-close,
      #${FAB_ID}.vh-fab-flying .vh-fab-close{
        opacity: 0 !important;
        pointer-events: none !important;
      }

      /* FAB fly-in from the Help nav item — mirrors the tour-close
         FAB return (just a different starting anchor):
           – 0–20%: FAB at the Help nav position, 1.5× scale, fading IN.
           – 20–100%: FAB flies to the lower-right, gradually shrinking
             from 1.5× → 1×.
         Same 720ms duration as the tour-open / tour-close flights so
         every "flight" in the help system uses the same cadence and
         peak size. */
      #${FAB_ID}.vh-fab-fly-in{
        animation: vh-fab-fly-in .72s cubic-bezier(.2,.85,.3,1.05) both;
      }
      @keyframes vh-fab-fly-in {
        0% {
          opacity: 0;
          transform: translate(var(--vh-fly-tx,0), var(--vh-fly-ty,-100px)) scale(1.5);
        }
        20% {
          opacity: 1;
          transform: translate(var(--vh-fly-tx,0), var(--vh-fly-ty,-100px)) scale(1.5);
        }
        100% {
          opacity: 1;
          transform: translate(0,0) scale(1);
        }
      }
      /* Fly-out is split into two visible phases so the button
         actually appears to LAND on the Help nav before vanishing —
         otherwise the shrink-and-fade are simultaneous and the
         landing feels rushed.
           0–70%: fly + shrink, full opacity (visible "landing").
           70–100%: hold position at nav, fade to invisible.
         The pulse-on-nav only fires AFTER 100% completes, so the
         visual reads as: button arrives → button fades → nav pulses. */
      #${FAB_ID}.vh-fab-fly-out{
        animation: vh-fab-fly-out .65s cubic-bezier(.5,0,.75,0) both;
        pointer-events: none;
      }
      @keyframes vh-fab-fly-out {
        0%   { opacity: 1;   transform: translate(0,0) scale(1); }
        70%  { opacity: 1;   transform: translate(var(--vh-fly-tx,0), var(--vh-fly-ty,-100px)) scale(.35); }
        100% { opacity: 0;   transform: translate(var(--vh-fly-tx,0), var(--vh-fly-ty,-100px)) scale(.3); }
      }
      #${FAB_ID}.vh-fab-wiggle{
        animation: vh-fab-wiggle .45s ease-in-out;
      }
      @keyframes vh-fab-wiggle{
        0%, 100% { transform: scale(1) rotate(0); }
        25%      { transform: scale(1.08) rotate(-6deg); }
        75%      { transform: scale(1.08) rotate(6deg); }
      }

      /* ── Tour-close FAB return ───────────────────────────────────
         Sequential phases (animation-delay so the popover fade-out
         finishes BEFORE the FAB appears):
           – 0–450ms (CSS delay):    FAB invisible (animation-fill:both
                                     applies the 0% keyframe during
                                     the delay).
           – 450–550ms (0–11% anim): FAB fades IN at popover centre,
                                     1.5× scale (matching the size at
                                     end of the open-flight). Quick,
                                     overlapping with the tail end of
                                     the popover fade.
           – 550–1270ms (11–100%):   FAB flies back to lower-right,
                                     gradually shrinking from 1.5× → 1×.
         Total close sequence ≈ 1270ms — matches the open total
         (720ms flight + 550ms popover fade-in). */
      #${FAB_ID}.vh-fab-returning{
        animation: vh-fab-return .82s cubic-bezier(.2,.85,.3,1.05) .45s both;
      }
      @keyframes vh-fab-return {
        0% {
          opacity: 0;
          transform: translate(var(--vh-return-tx, 0), var(--vh-return-ty, 0)) scale(1.5);
        }
        12% {
          opacity: 1;
          transform: translate(var(--vh-return-tx, 0), var(--vh-return-ty, 0)) scale(1.5);
        }
        100% {
          opacity: 1;
          transform: translate(0, 0) scale(1);
        }
      }

      body.velocity-help-tour-active #velocity-toast-host{ display: none !important; }

      /* Module-title help affordance: a small gold "?" pill that
         appears next to the title when the user hovers a help-enabled
         module header. Click jumps the tour straight to that section. */
      .vh-help-pill{
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 17px;
        height: 17px;
        border-radius: 50%;
        background: rgba(244,189,88,.18);
        border: 1px solid rgba(244,189,88,.45);
        color: #f4bd58;
        font-size: 10.5px;
        font-weight: 700;
        font-family: 'Open Sans', sans-serif;
        line-height: 1;
        margin-left: 4px;
        opacity: 0;
        transform: scale(.7);
        transition: opacity .18s ease, transform .18s ease, background .15s ease, color .15s ease;
        flex-shrink: 0;
        pointer-events: none;
      }
      .vh-help-trigger:hover .vh-help-pill{
        opacity: 1;
        transform: scale(1);
      }
      .vh-help-trigger:hover .vh-help-pill,
      .vh-help-trigger:focus .vh-help-pill{
        background: #f4bd58;
        color: #0f1720;
      }
      /* Disable the trigger while a tour is running — the user is
         already in help, hovering another title shouldn't flash a
         second affordance and clicking shouldn't re-launch. */
      body.velocity-help-tour-active .vh-help-trigger{
        pointer-events: none !important;
        cursor: default !important;
      }
      body.velocity-help-tour-active .vh-help-pill{
        opacity: 0 !important;
        transform: scale(.7) !important;
      }

      .driver-popover.vh-outro-shrink{
        animation: vh-outro .6s cubic-bezier(.5,0,.75,0) forwards !important;
        transform-origin: center center;
        pointer-events: none;
      }
      /* First-popover entrance — flies UP from the FAB position so
         the FAB visually transforms INTO the popover. Only applied
         to the very first step on tour open; subsequent step
         transitions use the regular .vh-pop-in. Duration is generous
         (.85s) so the agent can clearly see the FAB transform. */
      .driver-popover.vh-intro-from-fab{
        animation: vh-intro-from-fab .85s cubic-bezier(.18,.85,.3,1.04) both !important;
        transform-origin: center center;
      }
      @keyframes vh-intro-from-fab {
        0%   { opacity: 0; transform: translate(var(--vh-intro-tx,0), var(--vh-intro-ty,0)) scale(.1); }
        20%  { opacity: 1; }
        100% { opacity: 1; transform: translate(0, 0) scale(1); }
      }
      /* Outro — clean fade with a subtle scale-down. NOT a fly-to-FAB
         this time. We previously animated the popover into the FAB
         position; the new behavior asked-for is: popover fades out in
         place while the FAB animates IN at the lower-right. The two
         play simultaneously so it reads as "card → button" handoff. */
      .driver-popover.vh-outro-fade{
        animation: vh-outro-fade .35s ease-in forwards !important;
        pointer-events: none;
      }
      @keyframes vh-outro-fade {
        0%   { opacity: 1; transform: scale(1); }
        100% { opacity: 0; transform: scale(.94); }
      }
      /* Pure opacity fade for the close-clone. Replaces the
         transition+RAF approach which had a ~32ms lag before the
         fade began (browser needed two paint cycles to register the
         start state). A keyframe animation runs immediately from the
         0% state with no setup beat. */
      .vh-close-fade{
        animation: vh-close-fade .55s ease-in forwards !important;
      }
      @keyframes vh-close-fade {
        0%   { opacity: 1; }
        100% { opacity: 0; }
      }
      /* Quicker fade-out used between Next/Back step transitions so
         the sequence (fade out → render next → fade in) doesn't drag.
         300ms feels deliberate but not slow when paired with the
         550ms .vh-pop-in entrance on the next card. */
      .vh-step-fade-out{
        animation: vh-close-fade .4s ease-in-out forwards !important;
      }
      /* IMPORTANT: translate BEFORE scale in the transform list. CSS
         transforms apply right-to-left, so the order
         "translate-then-scale" means scale is applied first to a unit
         vector, then translate is added in screen-space pixels. The
         reverse order (scale-then-translate) makes the translation
         distance be scaled too — which was the bug that made the
         popover only drift ~6% of the way to the FAB instead of
         flying all the way home. */
      @keyframes vh-outro{
        0%   { opacity: 1; transform: translate(0,0) scale(1); }
        100% { opacity: 0; transform: translate(var(--vh-outro-tx, 0px), var(--vh-outro-ty, 0px)) scale(.06); }
      }
    `;
    const style = document.createElement("style");
    style.id = "velocity-help-overrides";
    style.textContent = css;
    document.head.appendChild(style);
  }

  // ── Tour-active state ──────────────────────────────────────────────
  function setTourActive(active){
    if(active) document.body.classList.add("velocity-help-tour-active");
    else       document.body.classList.remove("velocity-help-tour-active");
    window.__velocityHelpTourActive = !!active;
  }

  // ── Center-aligned auto-scroll for highlighted targets ─────────────
  // Driver.js's built-in smoothScroll often anchors elements to the
  // viewport top, which leaves the popover dangling above the fold.
  // We override by explicitly scrolling each target to vertical center.
  // Skipped when the element is already comfortably in view to avoid
  // unnecessary jitter.
  // ── Column-focus overlay (Active Clients walk) ────────────────────
  // When a step targets a single TH cell, we want the agent's eye on
  // the WHOLE column — header plus the data rows below — so they can
  // see the actual values being described, not just the column label.
  // Driver.js highlights only the TH; we paint a translucent purple
  // rectangle from the TH down to the bottom of the table to extend
  // the focus visually. Removed when the next step starts or the tour
  // ends. Repositions on scroll/resize while it's visible.
  let _columnOverlay = null;
  let _columnOverlayAnchor = null;
  // ── Persistent tour backdrop ──────────────────────────────────────
  // A single fixed-position div that covers the page dim via a huge
  // inset box-shadow. It persists for the entire tour and just gets
  // repositioned/resized between steps — no destroy/recreate cycle,
  // so the dim never blinks. The box-shadow stays at constant
  // opacity; only the small cutout element moves.
  const BACKDROP_ID = "velocity-help-backdrop";
  // Remember the most recently targeted element so we can re-pin the
  // backdrop to it whenever the page scrolls or resizes. Without
  // this, the widget moves through the viewport but the fixed-
  // position backdrop stays put — leaving the cutout offset from
  // the widget it's supposed to wrap.
  let _backdropTarget = null;
  // Optional function that returns a custom DOMRect-like {left,top,width,
  // height}. Used by column steps so the cutout wraps the full column
  // (TH top → table bottom) instead of the whole widget.
  let _backdropRectFn = null;
  function ensureBackdrop(){
    let bd = document.getElementById(BACKDROP_ID);
    if(bd) return bd;
    bd = document.createElement("div");
    bd.id = BACKDROP_ID;
    document.body.appendChild(bd);
    // Re-position on every scroll / resize so the cutout always
    // tracks the live position of the target widget. Capture
    // phase (true) catches scrolls in nested overflow containers
    // — the dashboard scrolls inside an inner div, not on window.
    window.addEventListener("scroll", repositionBackdrop, true);
    window.addEventListener("resize", repositionBackdrop);
    return bd;
  }
  // Accepts either:
  //   • an Element       → cutout wraps the element's getBoundingClientRect
  //   • a function       → cutout wraps the rect the function returns (live
  //                        each reposition; used for column steps where the
  //                        rect is computed from TH + table)
  //   • null / undefined → cutout parked offscreen (whole page dim)
  function positionBackdrop(targetOrFn){
    if(typeof targetOrFn === "function"){
      _backdropRectFn = targetOrFn;
      _backdropTarget = null;
    } else {
      _backdropTarget = targetOrFn || null;
      _backdropRectFn = null;
    }
    repositionBackdrop();
  }
  function repositionBackdrop(){
    const bd = document.getElementById(BACKDROP_ID);
    if(!bd) return;
    let r = null;
    if(_backdropRectFn){
      try{ r = _backdropRectFn(); }catch{ r = null; }
    } else if(_backdropTarget){
      r = _backdropTarget.getBoundingClientRect();
    }
    if(!r){
      bd.style.left = "-100px";
      bd.style.top  = "-100px";
      bd.style.width  = "0";
      bd.style.height = "0";
      return;
    }
    // Expand outward by PAD so the 3px border sits AROUND the widget,
    // not on top of its edges. Keeping the border inside the widget
    // rect made the top read heavier than the sides/bottom because
    // the widget's own header/shadow visually combined with it.
    const PAD = 4;
    bd.style.left   = (r.left   - PAD) + "px";
    bd.style.top    = (r.top    - PAD) + "px";
    bd.style.width  = (r.width  + PAD*2) + "px";
    bd.style.height = (r.height + PAD*2) + "px";
  }
  function removeBackdrop(){
    const bd = document.getElementById(BACKDROP_ID);
    if(bd) bd.remove();
    _backdropTarget = null;
    window.removeEventListener("scroll", repositionBackdrop, true);
    window.removeEventListener("resize", repositionBackdrop);
  }

  // Custom backdrop with a cutout over the Active Clients widget.
  // Driver's normal overlay cuts a small hole at the highlighted TH;
  // we want the WHOLE widget area to be unobscured (so column data
  // reads clearly) while the rest of the page stays dimmed. We render
  // a fixed-position div positioned exactly over the widget and use
  // a huge box-shadow spread to paint everything OUTSIDE the widget
  // dark — cheaper and more reliable than an SVG mask.
  let _widgetCutout = null;
  function applyWidgetCutout(){
    removeWidgetCutout();
    const widget = document.querySelector("[data-tour='dashboard-active']");
    if(!widget) return;
    const cutout = document.createElement("div");
    cutout.id = "velocity-help-widget-cutout";
    cutout.style.cssText = [
      "position:fixed",
      "pointer-events:none",
      "z-index:9998",
      "border-radius:8px",
      "transition:opacity .2s",
      "animation:vh-col-fade-in .25s ease-out",
    ].join(";");
    document.body.appendChild(cutout);
    _widgetCutout = cutout;
    positionWidgetCutout();
    window.addEventListener("scroll", positionWidgetCutout, true);
    window.addEventListener("resize", positionWidgetCutout);
  }
  function positionWidgetCutout(){
    if(!_widgetCutout) return;
    const widget = document.querySelector("[data-tour='dashboard-active']");
    if(!widget){ removeWidgetCutout(); return; }
    const r = widget.getBoundingClientRect();
    Object.assign(_widgetCutout.style, {
      left:   r.left + "px",
      top:    r.top  + "px",
      width:  r.width  + "px",
      height: r.height + "px",
      // Huge spread = the shadow extends beyond the viewport in every
      // direction, painting everything outside the widget rect dark.
      boxShadow: "0 0 0 9999px rgba(15,23,32,.66)",
    });
  }
  function removeWidgetCutout(){
    if(_widgetCutout){
      try{ _widgetCutout.remove(); }catch{}
      _widgetCutout = null;
    }
    window.removeEventListener("scroll", positionWidgetCutout, true);
    window.removeEventListener("resize", positionWidgetCutout);
  }

  function applyColumnFocus(thEl){
    removeColumnFocus();
    if(!thEl || thEl.tagName !== "TH") return;
    const table = thEl.closest("table");
    if(!table) return;
    _columnOverlayAnchor = thEl;
    document.body.classList.add("vh-column-step");
    // Drive the persistent backdrop's cutout to wrap the COLUMN
    // (TH top → table bottom). One layer, one purple border, one
    // dim — no stacked overlays causing darker dim or competing
    // borders. The rect is computed live each reposition so it
    // tracks scroll + resize correctly.
    positionBackdrop(() => {
      const th = _columnOverlayAnchor;
      if(!th) return null;
      const tbl = th.closest("table");
      if(!tbl) return null;
      const tR = th.getBoundingClientRect();
      const bR = tbl.getBoundingClientRect();
      return {
        left:   tR.left,
        top:    tR.top,
        width:  tR.width,
        height: Math.max(0, bR.bottom - tR.top),
      };
    });
    // Repeatedly call positionColumnPopover for ~300ms after the step
    // becomes active. Single-RAF or even setTimeout proved unreliable
    // because Driver.js sometimes re-emits its own inline positioning
    // a frame or two AFTER ours. By force-applying our position on
    // every frame for a short window, we guarantee we win the race.
    // After the burst window the popover is stable; subsequent
    // re-positions only happen on scroll / resize (handled below).
    const startedAt = performance.now();
    const burst = () => {
      positionColumnPopover();
      if(performance.now() - startedAt < 300){
        requestAnimationFrame(burst);
      }
    };
    requestAnimationFrame(burst);
    window.addEventListener("scroll", positionColumnPopover, true);
    window.addEventListener("resize", positionColumnPopover);
  }

  // ── Built-in popover placements ────────────────────────────────────
  // Tour data files reference these via:
  //   step.popoverPlacement: VelocityHelp.placements.aboveTargetLeft
  // The engine then calls (popoverEl, targetEl) in a 300ms burst loop
  // after the step renders, ensuring our position wins any race with
  // Driver.js's own auto-positioning. setProperty(..., 'important')
  // beats every Driver inline + CSS rule.
  const placements = {
    // Popover sits ABOVE the target rect, aligned to its LEFT edge.
    // Used for "section overview" steps where the popover should
    // visually stack on top of the widget it describes. Falls back to
    // BELOW the target if there's not enough vertical room above.
    aboveTargetLeft: function(popover, target){
      if(!popover || !target) return;
      const wr = target.getBoundingClientRect();
      const POP_W = 360;
      const popH = popover.offsetHeight || 320;
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const GAP = 12;
      let top  = wr.top - popH - GAP;
      let left = wr.left;
      if(top < 12) top = wr.bottom + GAP;
      left = Math.max(12, Math.min(vw - POP_W - 12, left));
      top  = Math.max(12, Math.min(vh - popH - 12, top));
      const set = (k, v) => popover.style.setProperty(k, v, "important");
      set("position", "fixed");
      set("transform", "none");
      set("top", top + "px");
      set("left", left + "px");
      set("right",  "auto");
      set("bottom", "auto");
      set("width", POP_W + "px");
      set("max-width", POP_W + "px");
      set("margin", "0");
    },
  };

  // Position the column-step popover next to the highlighted column.
  // Prefer the RIGHT side of the column (so the column data stays
  // fully visible to the LEFT of the popover). If that overflows the
  // viewport, place to the LEFT instead.
  //
  // We use setProperty(..., 'important') so the inline styles beat
  // ANY CSS rule (including Driver.js's own positioning attempts).
  // Also queries any `.driver-popover` rather than requiring our
  // pinned class — popoverClass propagation timing was flaky and
  // made the selector miss the element on some transitions.
  function positionColumnPopover(){
    if(!_columnOverlayAnchor) return;
    const popover = document.querySelector(".driver-popover");
    if(!popover) return;
    const th = _columnOverlayAnchor;
    const thRect = th.getBoundingClientRect();
    const POP_W = 360;
    const popH = popover.offsetHeight || 320;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const GAP = 14;
    // Vertical: align popover top with the TH top (so it visually
    // starts at the same row as the column header). Clamp so it
    // never goes above the page nav (~80px) or below viewport bottom.
    let top = Math.max(80, Math.min(vh - popH - 12, thRect.top));
    // Horizontal: prefer right of column. Auto-flip to left if needed.
    let left = thRect.right + GAP;
    if(left + POP_W > vw - 12){
      left = thRect.left - POP_W - GAP;
    }
    left = Math.max(12, Math.min(vw - POP_W - 12, left));
    // Force-apply with !important so Driver's own inline positioning
    // (which it may re-emit on subsequent layout passes) loses every
    // time. position:fixed + transform:none guarantee the coords are
    // viewport-relative regardless of any ancestor transforms.
    const set = (k, v) => popover.style.setProperty(k, v, "important");
    set("position", "fixed");
    set("transform", "none");
    set("top",    top + "px");
    set("left",   left + "px");
    set("right",  "auto");
    set("bottom", "auto");
    set("width",  POP_W + "px");
    set("max-width", POP_W + "px");
    set("margin", "0");
  }
  function positionColumnOverlay(){
    if(!_columnOverlay || !_columnOverlayAnchor) return;
    const th = _columnOverlayAnchor;
    const table = th.closest("table");
    if(!table){ removeColumnFocus(); return; }
    const thRect    = th.getBoundingClientRect();
    const tableRect = table.getBoundingClientRect();
    // ONE continuous rectangle from the TH top through the table
    // bottom — including the column header. Driver's per-element
    // outline on the TH is suppressed via CSS during column steps so
    // we don't get two stacked rings (TH ring + overlay below).
    Object.assign(_columnOverlay.style, {
      position: "fixed",
      left:   (thRect.left - 2) + "px",
      top:    (thRect.top - 2) + "px",
      width:  (thRect.width + 4) + "px",
      height: Math.max(0, tableRect.bottom - thRect.top + 4) + "px",
      background: "transparent",
      border: "2px solid #5a52e0",
      borderRadius: "6px",
      pointerEvents: "none",
      zIndex: 9999,
      transition: "opacity .2s",
      animation: "vh-col-fade-in .25s ease-out",
      boxSizing: "border-box",
    });
  }
  function removeColumnFocus(){
    _columnOverlayAnchor = null;
    document.body.classList.remove("vh-column-step");
    window.removeEventListener("scroll", positionColumnPopover, true);
    window.removeEventListener("resize", positionColumnPopover);
  }

  // Find the nearest scrollable ancestor (either an explicit
  // overflow:auto/scroll container, or fall back to the document).
  function getScrollAncestor(el){
    let p = el && el.parentElement;
    while(p && p !== document.body){
      const cs = getComputedStyle(p);
      if(/(auto|scroll)/.test(cs.overflowY) && p.scrollHeight > p.clientHeight) return p;
      p = p.parentElement;
    }
    return document.scrollingElement || document.documentElement;
  }

  function scrollTargetIntoCenter(el){
    if(!el) return;
    try{
      // Always scroll, always centre. Earlier we tried biasing TH
      // targets higher in the viewport to give the popover above
      // ample room — but the bias sometimes hit the scroll boundary
      // and Driver.js auto-flipped the popover below the TH where it
      // covered the column data. Plain centre is more predictable:
      // TH at 50% leaves ~50% of viewport ABOVE for the popover (more
      // than enough for our ~300px card) AND ~50% BELOW for the
      // column-overlay rows the agent wants to see.
      el.scrollIntoView({ behavior: "auto", block: "center", inline: "nearest" });
    }catch{}
  }

  // ── Floating help FAB ──────────────────────────────────────────────
  function createFab(){
    const btn = document.createElement("button");
    btn.id = FAB_ID;
    btn.type = "button";
    // No `title` attribute — the native browser tooltip looked busy
    // and the icon + hover-revealed close X are self-explanatory.
    btn.setAttribute("aria-label", "Open help tour");
    // SVG ✕ instead of the Unicode glyph — the glyph rendered slightly
    // top-heavy in the small circle (its visual center sits above its
    // geometric center). An SVG with stroked lines centers cleanly.
    btn.innerHTML =
      '<span class="vh-fab-icon">?</span>' +
      '<span class="vh-fab-close" aria-label="Close help" role="button">' +
        '<svg viewBox="0 0 24 24" width="9" height="9" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
          '<line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>' +
        '</svg>' +
      '</span>';
    btn.addEventListener("click", (e) => {
      const closeEl = btn.querySelector(".vh-fab-close");
      if(closeEl && (e.target === closeEl || closeEl.contains(e.target))) return;
      runTour(null, { source: "fab" });
    });
    const closeEl = btn.querySelector(".vh-fab-close");
    if(closeEl){
      closeEl.addEventListener("click", (e) => {
        e.stopPropagation();
        e.preventDefault();
        hideFab({ source: "fab-close" });
      });
    }
    return btn;
  }

  // ── First-run banner ───────────────────────────────────────────────
  // Soft prompt that appears once per agent under the Help nav item:
  // "New here? Click Help in the top nav for a 60-second tour."
  // Replaces the auto-running tour — agents who don't want help aren't
  // interrupted, but the Help nav becomes discoverable. Banner dismisses
  // on its ✕ click OR when the agent clicks Help in the nav (which
  // routes through showFab below and explicitly dismisses).
  function maybeShowFirstRunBanner(){
    let seen = false;
    try{ seen = !!localStorage.getItem(LS_BANNER_KEY); }catch{}
    if(seen) return;
    const started = Date.now();
    const tick = () => {
      // Wait for the dashboard to be present — the banner is anchored
      // under the Help nav item, but only makes sense once the agent
      // has landed somewhere they can take the tour from (Dashboard).
      if(document.querySelector("[data-tour='dashboard-stats']") &&
         document.querySelector(HELP_NAV_SELECTOR)){
        setTimeout(showFirstRunBanner, BANNER_DELAY_MS);
        return;
      }
      if(Date.now() - started > 6000) return;
      setTimeout(tick, 250);
    };
    tick();
  }

  function showFirstRunBanner(){
    if(document.getElementById(BANNER_ID)) return;
    injectBrandOverrides();
    const navEl = document.querySelector(HELP_NAV_SELECTOR);
    if(!navEl) return;
    const banner = document.createElement("div");
    banner.id = BANNER_ID;
    banner.innerHTML =
      '<span class="vh-banner-emoji">👋</span>' +
      '<span class="vh-banner-text">New here? Click <b>Help</b> in the top nav for a 60-second tour.</span>' +
      '<button type="button" class="vh-banner-close" aria-label="Dismiss">' +
        '<svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
          '<line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>' +
        '</svg>' +
      '</button>';
    document.body.appendChild(banner);
    // Position centered below the Help nav item with a small gap so
    // the banner's up-arrow points cleanly at the nav.
    const rect = navEl.getBoundingClientRect();
    const bannerRect = banner.getBoundingClientRect();
    const left = Math.max(8, Math.min(
      window.innerWidth - bannerRect.width - 8,
      rect.left + rect.width / 2 - bannerRect.width / 2
    ));
    banner.style.left = left + "px";
    banner.style.top  = (rect.bottom + 12) + "px";
    banner.querySelector(".vh-banner-close").addEventListener("click", () => {
      dismissFirstRunBanner();
    });
  }

  function dismissFirstRunBanner(){
    const banner = document.getElementById(BANNER_ID);
    try{ localStorage.setItem(LS_BANNER_KEY, String(Date.now())); }catch{}
    if(!banner) return;
    banner.classList.add("vh-banner-out");
    setTimeout(() => { try{ banner.remove(); }catch{} }, 350);
  }

  function showFab(opts){
    opts = opts || {};
    injectBrandOverrides();
    dismissFirstRunBanner();
    const existing = document.getElementById(FAB_ID);
    if(existing){
      // If the FAB was hidden (e.g. orphaned from a tour close
      // race), un-hide it FIRST so subsequent wiggle / fly-in is
      // visible. Without this, repeated Help-nav clicks have no
      // effect because we just wiggle an invisible element.
      if(existing.style.display === "none" || getComputedStyle(existing).display === "none"){
        existing.style.display = "";
        existing.style.transition = "";
        existing.style.transform = "";
        existing.style.opacity = "";
        // Re-run the fly-in from the Help nav as if it were brand new.
        try{
          const navEl = document.querySelector(HELP_NAV_SELECTOR);
          if(navEl){
            const navRect = navEl.getBoundingClientRect();
            const fabRect = existing.getBoundingClientRect();
            const tx = (navRect.left + navRect.width/2)  - (fabRect.left + fabRect.width/2);
            const ty = (navRect.top  + navRect.height/2) - (fabRect.top  + fabRect.height/2);
            existing.style.setProperty("--vh-fly-tx", tx + "px");
            existing.style.setProperty("--vh-fly-ty", ty + "px");
          }
        }catch{}
        existing.classList.remove("vh-fab-fly-in");
        void existing.offsetWidth;
        existing.classList.add("vh-fab-fly-in");
        setTimeout(() => existing.classList.remove("vh-fab-fly-in"), 600);
        return existing;
      }
      existing.classList.remove("vh-fab-wiggle");
      void existing.offsetWidth;
      existing.classList.add("vh-fab-wiggle");
      setTimeout(() => existing.classList.remove("vh-fab-wiggle"), 500);
      return existing;
    }
    const fab = createFab();
    document.body.appendChild(fab);
    try{
      const navEl = document.querySelector(HELP_NAV_SELECTOR);
      if(navEl){
        const navRect = navEl.getBoundingClientRect();
        const fabRect = fab.getBoundingClientRect();
        const tx = (navRect.left + navRect.width/2)  - (fabRect.left + fabRect.width/2);
        const ty = (navRect.top  + navRect.height/2) - (fabRect.top  + fabRect.height/2);
        fab.style.setProperty("--vh-fly-tx", tx + "px");
        fab.style.setProperty("--vh-fly-ty", ty + "px");
      }
    }catch{}
    fab.classList.add("vh-fab-fly-in");
    setTimeout(() => fab.classList.remove("vh-fab-fly-in"), 600);
    return fab;
  }

  function hideFab(opts){
    opts = opts || {};
    const fab = document.getElementById(FAB_ID);
    if(!fab) return;
    try{
      const navEl = document.querySelector(HELP_NAV_SELECTOR);
      if(navEl){
        const navRect = navEl.getBoundingClientRect();
        const fabRect = fab.getBoundingClientRect();
        const tx = (navRect.left + navRect.width/2)  - (fabRect.left + fabRect.width/2);
        const ty = (navRect.top  + navRect.height/2) - (fabRect.top  + fabRect.height/2);
        fab.style.setProperty("--vh-fly-tx", tx + "px");
        fab.style.setProperty("--vh-fly-ty", ty + "px");
      }
    }catch{}
    fab.classList.add("vh-fab-fly-out");
    // Wait for the fly-out (650ms) + a small beat so the button has
    // visually LANDED on the Help nav before the pulse begins. The
    // sequence reads: button shrinks toward nav (0-70% of animation)
    // → pauses at the nav (70-100%) → fades out → brief pause → pulse.
    setTimeout(() => {
      try{ fab.remove(); }catch{}
      setTimeout(() => {
        spotlightHelpNav();
        showHelpNavHint("Click Help to bring it back");
      }, 120);
    }, 670);
  }

  // Outro: popover FADES OUT in place (no fly). The FAB simultaneously
  // animates IN at the lower-right (handled in onDestroyStarted's
  // callback). Reads as "card dissolves → button materializes".
  //
  // We clone the popover so its fade survives Driver.js's synchronous
  // destroy of the original element.
  function playOutroAnimation(onComplete){
    const popover = document.querySelector(".driver-popover");
    if(!popover){ onComplete && onComplete(); return; }
    const popRect = popover.getBoundingClientRect();
    const clone = popover.cloneNode(true);
    clone.style.position = "fixed";
    clone.style.left = popRect.left + "px";
    clone.style.top  = popRect.top  + "px";
    clone.style.width  = popRect.width  + "px";
    clone.style.height = popRect.height + "px";
    clone.style.margin = "0";
    clone.style.zIndex = "100001";
    clone.style.pointerEvents = "none";
    document.body.appendChild(clone);
    // Suppress the entrance keyframe on the clone, then trigger fade.
    void clone.offsetHeight;
    clone.style.animation = "none";
    void clone.offsetHeight;
    clone.classList.add("vh-outro-fade");
    // Hide the original immediately so it doesn't double-paint.
    popover.style.opacity = "0";
    setTimeout(() => {
      try{ clone.remove(); }catch{}
      onComplete && onComplete();
    }, 360);
  }

  function showHelpNavHint(text){
    const prev = document.getElementById("velocity-help-hint");
    if(prev) prev.remove();
    const navEl = document.querySelector(HELP_NAV_SELECTOR);
    if(!navEl) return;
    const hint = document.createElement("div");
    hint.id = "velocity-help-hint";
    hint.textContent = text || "Click Help to bring it back";
    document.body.appendChild(hint);
    const rect = navEl.getBoundingClientRect();
    const hintRect = hint.getBoundingClientRect();
    const left = Math.max(8, Math.min(
      window.innerWidth - hintRect.width - 8,
      rect.left + rect.width / 2 - hintRect.width / 2
    ));
    const top  = rect.bottom + 12;
    hint.style.left = left + "px";
    hint.style.top  = top + "px";
    setTimeout(() => { try{ hint.remove(); }catch{} }, 4500);
  }

  function spotlightHelpNav(){
    const navEl = document.querySelector(HELP_NAV_SELECTOR);
    if(!navEl) return;
    navEl.classList.remove("vh-help-nav-spotlight");
    void navEl.offsetWidth;
    navEl.classList.add("vh-help-nav-spotlight");
    setTimeout(() => navEl.classList.remove("vh-help-nav-spotlight"), 2700);
  }

  // Sequential step transition: clone the current popover, fade it
  // OUT over 300ms, THEN call the supplied advance() callback (which
  // typically calls drv.moveNext / drv.movePrevious / drv.moveTo).
  // The next popover renders only after the old one is fully gone,
  // so the user sees a clean "fade out → fade in" instead of two
  // popovers overlapping at different positions.
  const STEP_FADE_OUT_MS = 400;
  // Sequential, not cross-dissolve. Cross-dissolving created a worse
  // problem than the gap it solved: the fade-out clone is locked to
  // the OLD popover position, so during overlap the user saw the
  // clone fading at one location while the new card appeared at a
  // different location (especially overview → column step, where the
  // popover moves from above-the-widget to beside-the-column). The
  // new popover's vh-pop-in starts at opacity 0, so the brief moment
  // between clone removal and new card render is invisible anyway.
  const STEP_ADVANCE_MS = 400;
  function fadeOutThenAdvance(advance){
    const popover = document.querySelector(".driver-popover");
    if(!popover){ advance(); return; }
    const popRect = popover.getBoundingClientRect();
    popover.style.setProperty("opacity", "0", "important");
    const clone = popover.cloneNode(true);
    clone.style.setProperty("position",   "fixed",    "important");
    clone.style.setProperty("left",       popRect.left + "px", "important");
    clone.style.setProperty("top",        popRect.top  + "px", "important");
    clone.style.setProperty("width",      popRect.width  + "px", "important");
    clone.style.setProperty("height",     popRect.height + "px", "important");
    clone.style.setProperty("margin",     "0", "important");
    clone.style.setProperty("z-index",    "100001", "important");
    clone.style.setProperty("pointer-events", "none", "important");
    clone.style.setProperty("transform",  "none", "important");
    clone.style.setProperty("animation",  "none", "important");
    clone.style.setProperty("transition", "none", "important");
    clone.style.setProperty("opacity",    "1",    "important");
    document.body.appendChild(clone);
    void clone.offsetHeight;
    clone.style.removeProperty("animation");
    clone.style.removeProperty("opacity");
    clone.classList.add("vh-step-fade-out");
    // Advance early — new card starts its fade-in while clone is
    // still finishing its fade-out (cross-dissolve, no gap blink).
    setTimeout(() => { advance(); }, STEP_ADVANCE_MS);
    setTimeout(() => { try{ clone.remove(); }catch{} }, STEP_FADE_OUT_MS);
  }

  // Tour-close animation, designed as the EXACT reverse of the
  // tour-open flight:
  //   1. Popover fades out in place (clone-based so it survives
  //      Driver's synchronous destroy).
  //   2. FAB materializes at the popover's centre (invisible at first).
  //   3. FAB fades in while still at the popover position.
  //   4. FAB flies back to its natural lower-right slot.
  // Steps 2–4 are baked into a single CSS animation (vh-fab-return)
  // so the timing can't desync. closeTourWithAnimation runs BEFORE
  // drv.destroy() so the popover element is still in the DOM for
  // the clone step.
  function closeTourWithAnimation(){
    const drv = _activeDriver;
    if(!drv) return;

    // ── 1. Popover fade-out via clone ───────────────────────────────
    // KEEP all original classes (vh-popover, vh-popover-pinned, etc.)
    // so the clone renders identically to the popover at click-time.
    // Earlier I tried stripping those classes and the clone reflowed
    // because nested rules like `.vh-popover .driver-popover-footer
    // { display: none }` stopped applying — Driver's default footer
    // came back, making the clone a different shape. Solution: keep
    // classes; use setProperty(...,'important') to override the
    // class-level `transition: none !important` that would otherwise
    // suppress our opacity fade.
    const popover = document.querySelector(".driver-popover");
    let popCenterX = window.innerWidth  / 2;
    let popCenterY = window.innerHeight / 2;
    if(popover){
      const popRect = popover.getBoundingClientRect();
      popCenterX = popRect.left + popRect.width  / 2;
      popCenterY = popRect.top  + popRect.height / 2;
      const clone = popover.cloneNode(true);
      // Position the clone EXACTLY where the original sits. Use
      // !important on transform:none so any inherited Driver
      // translate from inline styles doesn't shift the clone off
      // its intended coordinates.
      clone.style.setProperty("position",   "fixed",    "important");
      clone.style.setProperty("left",       popRect.left + "px", "important");
      clone.style.setProperty("top",        popRect.top  + "px", "important");
      clone.style.setProperty("width",      popRect.width  + "px", "important");
      clone.style.setProperty("height",     popRect.height + "px", "important");
      clone.style.setProperty("margin",     "0", "important");
      clone.style.setProperty("z-index",    "100001", "important");
      clone.style.setProperty("pointer-events", "none", "important");
      clone.style.setProperty("transform",  "none", "important");
      // Suppress the entrance keyframe (vh-pop-in) inherited from
      // .vh-popover and the !important transition:none that would
      // block our opacity fade.
      // Suppress the entrance keyframe + class-level transition:none
      // so our own animation drives the fade. Don't preset opacity to 0
      // here — the keyframe's 0% IS opacity 1, and animation-fill-
      // mode:forwards holds it at 0 after the run. Adding the
      // .vh-close-fade class kicks the animation off immediately, no
      // RAF lag.
      clone.style.setProperty("animation",  "none", "important");
      clone.style.setProperty("transition", "none", "important");
      clone.style.setProperty("opacity",    "1",    "important");
      document.body.appendChild(clone);
      void clone.offsetHeight;
      clone.style.removeProperty("animation"); // let .vh-close-fade win
      clone.style.removeProperty("opacity");
      clone.classList.add("vh-close-fade");
      // Hide the original so it doesn't double-paint behind the clone.
      popover.style.setProperty("opacity", "0", "important");
      setTimeout(() => { try{ clone.remove(); }catch{} }, 600);
    }

    // ── 2. Tear down Driver IMMEDIATELY ─────────────────────────────
    // Removes the dim overlay and original popover at t=0 so the user
    // doesn't see Driver's chrome lingering behind our fading clone.
    // The clone is independent (in document.body) and survives.
    try{ drv.destroy(); }catch{}

    // ── 3. FAB returns: invisible during popover fade, then appears
    //       at popover centre, then flies back. CSS animation-delay
    //       (.35s) keeps the FAB hidden during the popover fade-out,
    //       then plays the return keyframe.
    let fab = document.getElementById(FAB_ID);
    if(!fab){
      injectBrandOverrides();
      fab = createFab();
      document.body.appendChild(fab);
    }
    // Clear ALL inline state so the keyframe animation drives the
    // FAB cleanly. animation-fill-mode: both means the 0% keyframe
    // (opacity:0) applies during the delay — the FAB stays invisible
    // until the keyframe begins.
    fab.style.display = "";
    fab.style.transition = "";
    fab.style.transform = "";
    fab.style.opacity = "";
    // Measure the FAB's natural lower-right position so we know where
    // to translate FROM (popover centre back to the natural slot).
    void fab.offsetHeight;
    const fabRect = fab.getBoundingClientRect();
    const fabCx = fabRect.left + fabRect.width  / 2;
    const fabCy = fabRect.top  + fabRect.height / 2;
    const tx = popCenterX - fabCx;
    const ty = popCenterY - fabCy;
    fab.style.setProperty("--vh-return-tx", tx + "px");
    fab.style.setProperty("--vh-return-ty", ty + "px");
    // Strip + re-add class so the animation re-runs cleanly even if a
    // previous tour-close left the class behind.
    fab.classList.remove("vh-fab-returning");
    void fab.offsetHeight;
    fab.classList.add("vh-fab-returning");
    setTimeout(() => {
      fab.classList.remove("vh-fab-returning");
    }, 1320);
  }

  // ── Delegated nav-button handler ───────────────────────────────────
  document.addEventListener("click", (e) => {
    if(!_activeDriver) return;
    const btn = e.target.closest("[data-vh-action]");
    if(!btn) return;
    e.preventDefault();
    e.stopPropagation();
    if(btn.disabled) return;
    const action = btn.dataset.vhAction;
    const idx = _activeDriver.getActiveIndex ? _activeDriver.getActiveIndex() : 0;
    if(action === "next"){
      if(idx >= (_flatSteps.length - 1)) closeTourWithAnimation();
      else fadeOutThenAdvance(() => _activeDriver.moveNext());
    }
    else if(action === "prev"){
      fadeOutThenAdvance(() => _activeDriver.movePrevious());
    }
    else if(action === "next-section"){
      const t = nextSectionIndex(idx);
      if(t !== null) fadeOutThenAdvance(() => _activeDriver.moveTo(t));
    }
    else if(action === "prev-section"){
      const t = prevSectionIndex(idx);
      if(t !== null) fadeOutThenAdvance(() => _activeDriver.moveTo(t));
    }
    else if(action === "close")      closeTourWithAnimation();
  }, true);

  // ── Run the tour ────────────────────────────────────────────────────
  // Generic engine entry point. Looks up the registered tour by id,
  // flattens its sections, wires up Driver, and drives it. Page-
  // specific quirks live in the tour data file via popoverPlacement
  // callbacks and onDeselected handlers — engine stays neutral.
  async function runTour(tourId, opts){
    opts = opts || {};
    // Resolve which tour to run. Explicit id wins; otherwise pick the
    // first registered tour whose match() returns true; otherwise the
    // first registered tour at all.
    const id = tourId || findActivePageTour();
    if(!id){
      console.warn("[velocity-help] no tour registered");
      return;
    }
    const tour = getTour(id);
    if(!tour){
      console.warn("[velocity-help] unknown tour:", id);
      return;
    }
    _activeTourId = id;

    try{
      await ensureDriverLoaded();
    }catch(e){
      console.warn("[velocity-help] Driver.js load failed:", e?.message||e);
      return;
    }
    injectBrandOverrides();

    const sections = (typeof tour.sections === "function")
      ? tour.sections() : (tour.sections || []);
    _flatSteps = flattenSections(sections);
    if(_flatSteps.length === 0){
      console.warn("[velocity-help] tour has no content:", id);
      return;
    }
    const total = _flatSteps.length;
    const driverSteps = _flatSteps.map((s, i) => {
      // Pin any step that supplies a custom popoverPlacement. The
      // .vh-popover-pinned CSS provides a sensible default slot
      // (top-right) so the popover doesn't render at Driver.js's
      // default position for the brief moment before our placement
      // function runs in the burst loop.
      const isPinned = !!s.popoverPlacement;
      const popoverClass = [
        "vh-popover",
        s.element ? "" : "vh-popover-centered",
        isPinned ? "vh-popover-pinned" : "",
      ].filter(Boolean).join(" ");
      return {
        element: s.element || undefined,
        popover: {
          title: "",
          description: buildCardHtml(s, i, total),
          popoverClass,
          side: s.side, align: s.align,
        },
        onDeselected: s.onDeselected || undefined,
        // Per-step highlight hook:
        //   • Scroll target into viewport centre
        //   • TH targets → engine auto-applies column-walk behaviour
        //     (cutout wraps full column, no separate overlay)
        //   • Custom popoverPlacement → burst-call it for 300ms so it
        //     wins any race with Driver.js's own positioning
        //   • Otherwise → backdrop wraps the highlighted element
        onHighlightStarted: (el) => {
          scrollTargetIntoCenter(el);

          if(el && el.tagName === "TH"){
            // applyColumnFocus drives the persistent backdrop's cutout
            // to wrap the COLUMN (TH top → table bottom) — one layer,
            // one purple border, one dim.
            applyColumnFocus(el);
          } else {
            removeColumnFocus();
            // Backdrop wraps the highlighted element. Centred steps
            // (no element) park the cutout offscreen so the whole page
            // dims uniformly behind the popover.
            positionBackdrop(el || null);
          }

          // If the step supplied a custom popover placement, run it in
          // a 300ms burst. Driver.js sometimes re-emits its own inline
          // positioning a frame or two after ours; force-applying
          // every frame for a short window guarantees we win the race.
          if(s.popoverPlacement){
            const startedAt = performance.now();
            const burst = () => {
              const popover = document.querySelector(".driver-popover");
              if(popover) s.popoverPlacement(popover, el);
              if(performance.now() - startedAt < 300){
                requestAnimationFrame(burst);
              }
            };
            requestAnimationFrame(burst);
          }
        },
      };
    });

    setTourActive(true);
    // Pre-create the persistent backdrop so it's ready before the
    // first step renders. Parked offscreen until onHighlightStarted
    // positions it for the first step.
    ensureBackdrop();

    const driverFn = window.driver.js.driver;
    let outroPlayed = false;
    const drv = driverFn({
      // Driver.js's built-in smooth scroll competes with our instant
      // scroll-to-center and leaves popovers pointing at stale
      // positions while the page is still gliding. Disable it; we
      // handle scroll ourselves in onHighlightStarted.
      smoothScroll: false,
      allowClose:   true,
      overlayClickBehavior: "nextStep",
      stagePadding: 6,
      stageRadius:  10,
      // animate: false → stage snaps between steps instead of fading
      // in/out, which was reading as a backlight "blink" on Next/Back.
      // The popover itself still animates via our own .vh-pop-in.
      animate:      false,
      showProgress: false,
      showButtons:  [],
      steps: driverSteps,
      // Global hook fires for every step (covers cases where per-step
      // hook isn't invoked, e.g. moveTo-driven jumps).
      onHighlightStarted: (el) => scrollTargetIntoCenter(el),
      // onDestroyStarted is a no-op now — the visible close animation
      // is handled by closeTourWithAnimation (which fires on the X
      // button click and the Esc key BEFORE drv.destroy is invoked).
      // We keep this hook only as a safety net if Driver destroys for
      // some other reason (e.g. programmatic teardown by future code);
      // in that path there's no animation, just clean teardown.
      onDestroyStarted: () => { drv.destroy(); },
      onDestroyed: () => {
        setTourActive(false);
        _activeDriver = null;
        removeColumnFocus();
        removeBackdrop();
        // Safety net: guarantee the FAB is visible after the tour
        // ends, regardless of the close path. If onDestroyStarted's
        // reveal path was skipped for any reason, this catches it.
        const fab = document.getElementById(FAB_ID);
        if(fab && (fab.style.display === "none" ||
                   getComputedStyle(fab).display === "none")){
          fab.style.display = "";
        }
        try{ localStorage.setItem(LS_SEEN_KEY, String(Date.now())); }catch{}
      },
    });
    _activeDriver = drv;

    // Resolve the starting flat-step index. opts.startSection (set by
    // module-title clicks on the dashboard) jumps the tour straight to
    // that section's first step so the agent gets contextual help on
    // the widget they were looking at. Default: 0 (Welcome).
    let startIdx = 0;
    if(opts.startSection){
      const idx = _flatSteps.findIndex(s => s.sectionId === opts.startSection);
      if(idx >= 0) startIdx = idx;
    }

    // Tour-open choreography:
    //   • From FAB click: FAB flies from lower-right to the popover
    //     spot, then drv.drive() renders the popover.
    //   • From module-title click (startSection set): SKIP the flight.
    //     Contextual entry should be fast — the agent wants help NOW
    //     on this widget, not a 720ms preamble. Just hide FAB if
    //     visible and open the popover at the targeted step.
    //   • No FAB at all (banner-triggered tour): straight to drv.drive().
    const fabPreTour = document.getElementById(FAB_ID);
    const FAB_FLIGHT_MS = 720;
    const skipFlight = !!opts.startSection;
    if(fabPreTour && fabPreTour.style.display !== "none" && !skipFlight){
      const fabRect = fabPreTour.getBoundingClientRect();
      const targetCx = window.innerWidth / 2;
      const targetCy = window.innerHeight / 2;
      const tx = targetCx - (fabRect.left + fabRect.width / 2);
      const ty = targetCy - (fabRect.top  + fabRect.height / 2);
      // Add the .vh-fab-flying marker so the close ✕ stays hidden
      // even if the user is hovering the FAB at flight start.
      fabPreTour.classList.add("vh-fab-flying");
      fabPreTour.style.transition =
        "transform .72s cubic-bezier(.2,.85,.3,1.05), " +
        "opacity .25s ease " + (FAB_FLIGHT_MS - 280) + "ms";
      requestAnimationFrame(() => {
        fabPreTour.style.transform = `translate(${tx}px, ${ty}px) scale(1.5)`;
        fabPreTour.style.opacity = "0";
      });
      setTimeout(() => {
        fabPreTour.classList.remove("vh-fab-flying");
        fabPreTour.style.display = "none";
        fabPreTour.style.transition = "";
        fabPreTour.style.transform = "";
        fabPreTour.style.opacity = "";
        drv.drive(startIdx);
      }, FAB_FLIGHT_MS);
    } else {
      // Contextual entry / no FAB: hide FAB without animation, drive
      // the targeted step. Popover gets the regular vh-pop-in fade.
      if(fabPreTour) fabPreTour.style.display = "none";
      drv.drive(startIdx);
    }
  }

  // ── Keyboard navigation ────────────────────────────────────────────
  // Tour-active arrow-key controls. ← previous, → next, Esc close.
  // Suppressed when the agent is typing in an input/textarea/
  // contenteditable so we don't hijack form keystrokes.
  document.addEventListener("keydown", (e) => {
    if(!_activeDriver) return;
    const t = e.target;
    if(t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
    if(e.key === "ArrowRight"){
      e.preventDefault();
      const idx = _activeDriver.getActiveIndex ? _activeDriver.getActiveIndex() : 0;
      if(idx >= (_flatSteps.length - 1)) closeTourWithAnimation();
      else fadeOutThenAdvance(() => { try{ _activeDriver.moveNext(); }catch{} });
    } else if(e.key === "ArrowLeft"){
      e.preventDefault();
      fadeOutThenAdvance(() => { try{ _activeDriver.movePrevious(); }catch{} });
    } else if(e.key === "Escape"){
      e.preventDefault();
      closeTourWithAnimation();
    }
  });

  function boot(){
    injectBrandOverrides();
    // First-run prompt replaces the previously auto-running tour —
    // less interruptive, more discoverable, dismissable.
    maybeShowFirstRunBanner();
  }
  if(document.readyState === "loading"){
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }

  window.VelocityHelp = {
    // ── Tour registration ──
    // Tour data files (help/tours/*.js) call this once on load.
    registerTour,
    // ── Run a tour ──
    // Pass an explicit tour id, or null/undefined to auto-pick the
    // first registered tour whose match() returns true (or the only
    // registered tour, in single-tour deployments).
    runTour,
    // ── Backwards-compatible alias ──
    // app.jsx and other call sites still call runDashboardTour from
    // before the engine refactor. Forward to runTour with no id so
    // the active-page tour is auto-selected.
    runDashboardTour: (opts) => runTour(null, opts),
    // ── Discovery surface ──
    showFab,
    hideFab,
    showFirstRunBanner,
    dismissFirstRunBanner,
    // ── Built-in popover placements ──
    // Tour data files reference these in step.popoverPlacement.
    placements,
    // ── Brand constants ──
    // Exposed so tour data files can stamp gold strokes/fills into
    // their own SVG icons (matching the gold icons in the popover
    // header).
    GOLD,
    // ── Reset (testing helper) ──
    resetSeen: () => {
      try{
        localStorage.removeItem(LS_SEEN_KEY);
        localStorage.removeItem(LS_BANNER_KEY);
      }catch{}
    },
  };
})();
