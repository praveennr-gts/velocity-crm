/**
 * tours/dashboard.js — guided tour content for the Velocity CRM Dashboard.
 *
 * This file contains ONLY the dashboard tour's data: section / step
 * copy, the gold SVG icons that mirror each module's icon on the page,
 * and one custom popover placement (the Active Clients overview step
 * sits above the widget, aligned left).
 *
 * The engine (help/velocity-help.js) handles backdrop, popover render,
 * navigation, animations, FAB, banner, keyboard control, etc. We just
 * call VelocityHelp.registerTour("dashboard", { ... }) on load.
 *
 * To add a new tour for another page, copy this file as a template
 * (e.g. tours/contacts.js), swap the sections/steps for the page's
 * widgets, and add a <script> tag for it in the page's HTML.
 */
(function(){
  "use strict";

  // Engine must already be loaded — index.html loads
  // velocity-help.js BEFORE this file.
  if(!window.VelocityHelp || typeof window.VelocityHelp.registerTour !== "function"){
    console.warn("[tours/dashboard] VelocityHelp not loaded; skipping tour registration");
    return;
  }
  const VH = window.VelocityHelp;
  const GOLD = VH.GOLD || "#f4bd58";

  // ── Section icons drawn from the CRM's own iconset ─────────────────
  // Match the icons used on each module's ModuleCard header so the
  // visual tie-back is instant (the agent sees the same shape they
  // see on the dashboard, just rendered in gold against black inside
  // the help card). Stroke icons inherit currentColor; filled icons
  // are explicitly gold to match the gold popover title.
  const ICONS = {
    welcome: `<svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="${GOLD}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l1.9 5.8a2 2 0 001.3 1.3L21 12l-5.8 1.9a2 2 0 00-1.3 1.3L12 21l-1.9-5.8a2 2 0 00-1.3-1.3L3 12l5.8-1.9a2 2 0 001.3-1.3z"/></svg>`,
    connect: `<svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="${GOLD}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 014 10 15.3 15.3 0 01-4 10 15.3 15.3 0 01-4-10 15.3 15.3 0 014-10z"/></svg>`,
    stats:   `<svg viewBox="0 0 24 24" width="28" height="28" fill="${GOLD}" stroke="${GOLD}" stroke-width="2" stroke-linejoin="round"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>`,
    leads:   `<svg viewBox="0 0 24 24" width="28" height="28" fill="${GOLD}" stroke="none"><path d="M3 3h18a1 1 0 01.78 1.62L15 13.2V20a1 1 0 01-1.45.9l-4-2A1 1 0 019 18v-4.8L2.22 4.62A1 1 0 013 3z"/></svg>`,
    active:  `<svg viewBox="0 0 24 24" width="28" height="28" fill="${GOLD}" stroke="none"><path d="M12 12c2.7 0 4.8-2.1 4.8-4.8S14.7 2.4 12 2.4 7.2 4.5 7.2 7.2 9.3 12 12 12zm0 2.4c-3.2 0-9.6 1.6-9.6 4.8v2.4h19.2v-2.4c0-3.2-6.4-4.8-9.6-4.8z"/></svg>`,
    inbox:   `<svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="${GOLD}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="4" width="20" height="16" rx="2"/><polyline points="22,6 12,13 2,6"/></svg>`,
    schedule:`<svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="${GOLD}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>`,
    outro:   `<svg viewBox="0 0 24 24" width="28" height="28" fill="${GOLD}" stroke="none"><path d="M12 2L9.4 8.6 2 9.3l5.5 5L6 22l6-3.2 6 3.2-1.5-7.7L22 9.3l-7.4-.7L12 2z"/></svg>`,
  };

  // Helper: dismiss the email Connect modal if it's currently open.
  // Used by the connect step's onDeselected so advancing past the
  // step closes the modal underneath cleanly.
  function dismissConnectModalIfOpen(){
    const overlay = document.querySelector("[data-tour='connect-modal-overlay']");
    if(!overlay) return;
    try{ overlay.click(); }catch{}
  }

  // ── Section / step builder ─────────────────────────────────────────
  // Function (not array) so the conditional logic — "include the
  // Connect Email section only if the modal is mounted" — runs each
  // time the tour is launched, against the current DOM.
  function buildSections(){
    const sections = [];

    // ── Welcome ──
    sections.push({
      id: "welcome", label: "Welcome", icon: "⭐",
      iconSvg: ICONS.welcome,
      selector: null,
      steps: [{
        icon: "👋",
        heading: "Welcome to Velocity",
        body: "Sixty seconds to learn your dashboard. Use <b>Next</b> to walk every detail, or skip ahead with <b>⏩</b> at the bottom-right to jump section by section. Press <b>Esc</b> to close — and reopen anytime by clicking <b>Help</b> in the top navigation.",
      }],
    });

    // ── Connect email (conditional) ──
    if(document.querySelector("[data-tour='connect-modal']")){
      sections.push({
        id: "connect", label: "Connect Email", icon: "🔗",
        iconSvg: ICONS.connect,
        selector: "[data-tour='connect-modal']",
        side: "left", align: "start",
        steps: [{
          icon: "📨",
          heading: "Connect your email",
          body: "Velocity can sync emails and contacts from <b>Gmail</b> or <b>Microsoft 365</b> — every reply becomes a timeline entry on the right contact.",
          tip: "We never store your password. OAuth is read-only by default until you grant send permission.",
          nextBtnText: "Skip for now",
          onDeselected: () => dismissConnectModalIfOpen(),
        }],
      });
    }

    // ── Stats cards ──
    if(document.querySelector("[data-tour='dashboard-stats']")){
      sections.push({
        id: "stats", label: "Stats", icon: "📊",
        iconSvg: ICONS.stats,
        selector: "[data-tour='dashboard-stats']",
        side: "bottom", align: "start",
        steps: [
          { icon: "📊", heading: "Your at-a-glance pulse",
            body: "Seven cards across the top of your dashboard summarize where every client and channel stands <b>right now</b>. Click any card to filter or jump to that section below." },
          { icon: "🌡️", heading: "Client tiers — New, Warm, Hot",
            body: "The first three cards tier your <b>active</b> clients by engagement. <b>New</b> = recent inquiry, <b>Warm</b> = in dialogue, <b>Hot</b> = touring or under contract.",
            tip: "Tier promotion is automatic by activity recency, but you can override from any contact's status dropdown." },
          { icon: "⚡", heading: "Action queues — Inbox & Schedule",
            body: "The next two cards count what needs your attention <b>today</b>: <b>Unread Inbox</b> tallies replies you owe, and <b>Schedule</b> counts tours, calls, and meetings on your calendar." },
          { icon: "🌐", heading: "Website status",
            body: "The final two cards confirm your <b>Agent Website</b> and <b>Property Websites</b> are live and capturing leads. A red badge means a site is offline — usually a quick fix in your hosting." },
        ],
      });
    }

    // ── New Leads ──
    if(document.querySelector("[data-tour='dashboard-leads']")){
      sections.push({
        id: "leads", label: "New Leads", icon: "📥",
        iconSvg: ICONS.leads,
        selector: "[data-tour='dashboard-leads']",
        side: "bottom", align: "start",
        steps: [
          { icon: "📥", heading: "New Leads",
            body: "Inquiries from your website land here <b>in real time</b> as anonymous leads. They aren't yet contacts; they're tips waiting for you to qualify." },
          { icon: "🪄", heading: "Same email rolls up",
            body: "If the same person submits multiple inquiries, they <b>collapse into one row</b>. Click the count badge on the left to expand and see every inquiry, with each one showing the listing it was about.",
            tip: "If a lead's email matches an <i>existing contact</i>, it routes to your Inbox as a re-engagement signal instead." },
          { icon: "➕", heading: "Convert when ready",
            body: "Click the <b>+</b> button on any lead to convert it into a full contact with status='New'. Use <b>Call</b>, <b>Email</b>, or <b>Text</b> to reach out without converting first." },
        ],
      });
    }

    // ── Active Clients (the deep-dive demo) ──
    // The overview step uses a custom popover placement so it sits
    // ABOVE the widget aligned to its left edge (popover and cutout
    // visibly stacked as one block). Per-column TH steps inherit the
    // engine's auto column-walk behaviour — backdrop wraps the full
    // column, popover anchors beside it.
    if(document.querySelector("[data-tour='dashboard-active']")){
      sections.push({
        id: "active", label: "Active Clients", icon: "👥",
        iconSvg: ICONS.active,
        selector: "[data-tour='dashboard-active']",
        side: "top", align: "start",
        steps: [
          { icon: "👥", heading: "Active Clients overview",
            body: "Your full client roster, filtered to active follow-up tiers (excluding Closed and Inactive). Sortable, filterable, and each row is a one-click jump to the contact's detail page. Let's walk every column.",
            // Engine auto-detects this as a non-TH step and would
            // place the popover at Driver's default. Override with
            // the engine's built-in "above target left" placement so
            // the card sits stacked above the widget cutout.
            popoverPlacement: VH.placements.aboveTargetLeft },
          { icon: "🪪", heading: "Name & avatar",
            element: "[data-tour='ac-col-name']", side: "bottom", align: "start",
            body: "Initials avatar, the contact's display name, plus two live indicators. A <span style=\"color:#22c55e;font-weight:700\">green dot</span> means they're on your website right now; a <span style=\"color:#ef4444;font-weight:700\">red dot</span> means they have unread messages.",
            tip: "Click anywhere on the name cell to open the contact's full detail page." },
          { icon: "📞", heading: "Phone — quick dial context",
            element: "[data-tour='ac-col-phone']", side: "bottom", align: "start",
            body: "The contact's primary phone with a small icon showing whether it's a <b>mobile</b> or <b>office</b> line. Click the number from the detail page to log a call activity automatically." },
          { icon: "🌡️", heading: "Status — inline editor",
            element: "[data-tour='ac-col-status']", side: "bottom", align: "start",
            body: "Color-coded status pill: <span style=\"color:#22c55e;font-weight:700\">New</span>, <span style=\"color:#f59e0b;font-weight:700\">Warm</span>, <span style=\"color:#ef4444;font-weight:700\">Hot</span>, <span style=\"color:#3b82f6;font-weight:700\">Cold</span>, plus Closed and Inactive.",
            tip: "Click the pill to change status without leaving the dashboard — the dropdown opens inline." },
          { icon: "🏷️", heading: "Type — multi-tag",
            element: "[data-tour='ac-col-type']", side: "bottom", align: "start",
            body: "Multi-select tags like <i>Buyer, Seller, Investor, Renter</i>. Click to add or remove. Used for filtering and bulk actions across the contact list." },
          { icon: "🕒", heading: "Last Action",
            element: "[data-tour='ac-col-lastaction']", side: "bottom", align: "start",
            body: "The most recent activity logged on this contact: type icon (📞 call, ✉️ email, 🚪 tour, etc.), date, and a short label. <b>Click the cell</b> to log a follow-up of the same type — saves a trip to the contact's detail page." },
          { icon: "⏱️", heading: "Days — your follow-up nudge",
            element: "[data-tour='ac-col-days']", side: "bottom", align: "center",
            body: "Days since the last logged action. The number turns <span style=\"color:#dc2626;font-weight:700\">red</span> when the contact is overdue per their status threshold (New: 1 day, Hot: 7, Warm: 15, Cold: 30).",
            tip: "Sort by Days descending to find every client who's gone quiet." },
          { icon: "⚙️", heading: "Row actions",
            element: "[data-tour='ac-actions']", side: "left", align: "start",
            body: "Four buttons per row: <b>Quick Actions</b> (Call, Email, Text, Tour, Meeting), <b>Tag</b> (assign tags inline), <b>Edit</b> (open the contact in a side modal), and <b>Delete</b> (with confirmation).",
            tip: "Quick Actions log activities WITHOUT opening the contact's full detail page — fastest path for high-volume agents." },
        ],
      });
    }

    // ── Unread Inbox ──
    if(document.querySelector("[data-tour='dashboard-inbox']")){
      sections.push({
        id: "inbox", label: "Inbox", icon: "✉️",
        iconSvg: ICONS.inbox,
        selector: "[data-tour='dashboard-inbox']",
        side: "top", align: "start",
        steps: [
          { icon: "✉️", heading: "Unread Inbox",
            body: "Every channel, one queue. <b>Email</b> replies, <b>Text</b> messages, <b>Chat</b> threads, and <b>Lead</b> re-engagements all land here in the order they arrived." },
          { icon: "🔀", heading: "Lead rollup",
            body: "If an existing contact submits another inquiry from your website, it lands here as a Lead row. Multiple inquiries from the same person <b>collapse into one row</b>. Click the count badge to expand." },
          { icon: "↩️", heading: "Reply, call, mark read",
            body: "Each row has channel-appropriate actions: <b>Reply</b> for email/text/chat, <b>Call</b> on every row, and <b>Mark Read</b> to dismiss without responding. Replying logs an Activity automatically." },
        ],
      });
    }

    // ── Today's Schedule ──
    if(document.querySelector("[data-tour='dashboard-schedule']")){
      sections.push({
        id: "schedule", label: "Schedule", icon: "📅",
        iconSvg: ICONS.schedule,
        selector: "[data-tour='dashboard-schedule']",
        side: "top", align: "start",
        steps: [{
          icon: "📅", heading: "Today's Schedule",
          body: "Tours, calls, and meetings on your calendar today, sorted by time. Click an item to open the contact for context.",
          tip: "Mark complete as you finish each item — it drops off the queue but stays in the contact's Activity history forever.",
        }],
      });
    }

    // ── Outro ──
    // Anchored on the FAB if it exists (during a tour the FAB is
    // hidden, but the selector is computed at runTour-time so the
    // outro can fall back to the Help nav if the FAB never mounted —
    // e.g. banner-triggered first-run). Engine handles the
    // FAB-rebound animation when the tour ends.
    const fabId = "velocity-help-fab";
    const helpNavSel = "[data-tour='help-nav']";
    sections.push({
      id: "outro", label: "Done", icon: "🎉",
      iconSvg: ICONS.outro,
      selector: document.getElementById(fabId) ? "#" + fabId :
                (document.querySelector(helpNavSel) ? helpNavSel : null),
      side: document.getElementById(fabId) ? "left" : "bottom",
      align: "end",
      steps: [{
        icon: "🎉", heading: "You're all set",
        body: document.getElementById(fabId)
          ? "Hover this <b>help button</b> to reveal the close ✕, or click it to take the tour again. Closing it sends it back to the <b>Help</b> menu in the top nav."
          : "Click <b>Help</b> in the top navigation to summon the floating help button. Click it to take the tour again, or close it when you're done.",
      }],
    });

    return sections;
  }

  // ── Register the tour with the engine ──────────────────────────────
  VH.registerTour("dashboard", {
    // Match: this tour activates on the CRM dashboard page. Today
    // there is only one tour, so this is informational; once we add
    // contacts/listings tours, the FAB will pick the matching one.
    match: () => /velocity_crm\.html/i.test(location.pathname) || true,
    sections: buildSections,
  });
})();
