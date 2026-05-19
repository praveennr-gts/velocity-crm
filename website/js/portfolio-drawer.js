/**
 * Property Portfolio side drawer — shared between the search-results page
 * (affinity_listings.html) and the listing-detail page (affinity_listing.html)
 * so the header profile icon opens the same drawer on either page.
 *
 * Auto-binds to `#pflioBtn` on DOMContentLoaded (or immediately if the DOM
 * is already parsed). Page-specific helpers it calls — `openSavedSearchEditModal`,
 * `window.openCommentsDrawer`, `window.closeCommentsDrawer`,
 * `window.openEditProfileModal`, `window.AFFINITY.loadListings()`, the
 * `PEXELS_PHOTOS` fallback array — are all invoked behind `typeof` guards so
 * the drawer degrades gracefully on pages that don't define them.
 */
(function(){
  function init(){
    const btn = document.getElementById("pflioBtn");
    if(!btn) return;
    function escHtml(s){ return String(s||"").replace(/[&<>"]/g, c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c])); }
    function fmtD(iso){
      const d = new Date(iso); if(isNaN(d)) return "";
      const m=String(d.getMonth()+1).padStart(2,"0"), dd=String(d.getDate()).padStart(2,"0"), y=String(d.getFullYear()).slice(-2);
      return m+"-"+dd+"-"+y;
    }
    const RENTAL_THRESHOLD = 50000;
    const IC = {
      star:   '<svg viewBox="0 0 24 24" fill="currentColor"><polygon points="12 2 15 9 22 9.5 17 14 18.5 21 12 17.5 5.5 21 7 14 2 9.5 9 9"/></svg>',
      brief:  '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M9 4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2h5a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5V4zm2 2h2V5h-2v1z"/></svg>',
      chat:   '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M21 11.5a8.4 8.4 0 0 1-1.4 4.7 8.5 8.5 0 0 1-7 3.8 8.4 8.4 0 0 1-3.7-.9L3 21l1.9-5.7a8.4 8.4 0 0 1-.9-3.7 8.5 8.5 0 0 1 3.8-7 8.4 8.4 0 0 1 4.7-1.4h.5a8.5 8.5 0 0 1 8 8z"/></svg>',
      heart:  '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 1 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>',
      search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="M21 21l-4.5-4.5"/></svg>',
      user:   '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 4-7 8-7s8 3 8 7"/></svg>',
      out:    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>',
      bell:   '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8a6 6 0 1 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.7 21a2 2 0 0 1-3.4 0"/></svg>',
      pencil: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 1 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg>',
      trash:  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6M14 11v6"/></svg>'
    };
    function noteText(notes){
      if(!notes) return "";
      if(typeof notes !== "string") return notes.text || "";
      try{ const j = JSON.parse(notes); if(j && typeof j === "object") return j.text || ""; }catch{}
      return notes;
    }
    function renderPortfolio({saved, searches, byId, messages}){
      const sales = saved.filter(s=>(byId[s.listingId]?.price||Infinity) >= RENTAL_THRESHOLD);
      const rentals = saved.filter(s=>(byId[s.listingId]?.price||Infinity) < RENTAL_THRESHOLD);
      const byThread = new Map();
      const upsert = (key, entry) => {
        const cur = byThread.get(key);
        if(!cur || String(entry.date||"").localeCompare(String(cur.date||"")) > 0){
          byThread.set(key, entry);
        }
      };
      for(const s of saved){
        const txt = noteText(s.notes);
        if(txt && txt.trim()){
          const key = s.listingId || "__direct__";
          upsert(key, {date: s.statusChangedAt||s.createdAt, listingId: s.listingId, body: txt});
        }
      }
      for(const m of (messages||[])){
        if(m && m.body && m.body.trim()){
          const key = m.listingId || "__direct__";
          upsert(key, {date: m.createdAt, listingId: m.listingId, body: m.body});
        }
      }
      const comments = Array.from(byThread.values())
        .sort((a,b)=>String(b.date||"").localeCompare(String(a.date||"")));
      const secHdr = (icon, title, href)=>
        `<div class="pflio-sec-hdr"><span class="ttl">${icon}${title}</span>${href?`<a class="act" href="${href}" title="View all">${IC.search}</a>`:`<span class="act">${IC.search}</span>`}</div>`;
      const card = s => {
        const l = byId[s.listingId] || {};
        const addr = l.addr || "(Listing unavailable)";
        const cityLine = l.city ? (l.city + (l.state ? ", "+l.state : "")) : "";
        const price = l.price!=null ? "$"+Number(l.price).toLocaleString() : "—";
        const idStr = String(l.id || s.listingId || "");
        let fallbackSeed = 0;
        for (let i = 0; i < idStr.length; i++) fallbackSeed += idStr.charCodeAt(i);
        const fallback = (typeof PEXELS_PHOTOS !== "undefined" && PEXELS_PHOTOS.length)
          ? PEXELS_PHOTOS[fallbackSeed % PEXELS_PHOTOS.length] : "";
        const photo = (Array.isArray(l.photos) && l.photos[0]) || fallback;
        const thumbStyle = photo ? `style="background-image:url('${escHtml(photo)}')"` : "";
        return `<div class="pflio-card-wrap" data-saved-id="${escHtml(s.id)}" data-listing-id="${escHtml(s.listingId||"")}" style="cursor:pointer" role="link" tabindex="0" title="Open listing details">
          <div class="pflio-card-date">${fmtD(s.createdAt)}</div>
          <div class="pflio-card">
            <div class="thumb" ${thumbStyle}></div>
            <div class="meta">
              <div class="addr">${escHtml(addr)}</div>
              <div class="city">${escHtml(cityLine)}</div>
              <div class="specs">${l.beds||0} BD | ${l.baths||0} BA</div>
            </div>
            <div class="price">${price}</div>
            <button class="pflio-card-unsave" data-act="unsave-listing" data-saved-id="${escHtml(s.id)}" title="Remove from portfolio" aria-label="Remove">${IC.trash}</button>
          </div>
        </div>`;
      };
      const searchRow = s => {
        const c = (s && s.criteria) || {};
        const locs = Array.isArray(c.locations) ? c.locations.filter(Boolean) : [];
        const locText = locs.length ? locs.join(", ") : (s.name || "Saved search");
        let typeLabel = "";
        if(c.searchType === "map") typeLabel = "Map Search";
        else if(c.searchType === "radius" && c.radiusCenter) typeLabel = "Radius Center Point: " + c.radiusCenter;
        else if(c.searchType === "custom") typeLabel = "Custom Locations";
        const kind = (c.price && c.price.max && c.price.max < RENTAL_THRESHOLD) ? "Rentals" : "Sales";
        const p = c.price;
        const priceStr = (p && (p.min || p.max))
          ? (p.min ? "$"+Math.round(p.min/1000)+"K" : "$0") + " to " + (p.max ? "$"+Math.round(p.max/1000)+"K" : "Max")
          : "";
        const beds = c.beds ? (Number(c.beds) >= 5 ? "5+ Beds" : (c.beds + (Number(c.beds)===1?" Bed":" Beds"))) : "";
        const types = Array.isArray(c.types) && c.types.length ? c.types.join(", ") : "";
        const filterParts = [kind, priceStr, beds, types].filter(Boolean);
        const filterStr = filterParts.join(" · ");
        const archivedBadge = (s.archived || s.archivedAt) ? '<span style="font-size:8px;font-weight:700;color:#94a3b8;letter-spacing:.05em;text-transform:uppercase;margin-left:6px">Archived</span>' : '';
        const alertOn = !!(s.alertFrequency && s.alertFrequency !== "off");
        // Always use the filled bell silhouette (matching the search-results
        // card bell). Color is driven by the bell-on / bell-off class.
        const bellSvg = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2a2 2 0 0 0-2 2v.6A7 7 0 0 0 5 11v3.3l-1.7 2.5a1 1 0 0 0 .83 1.55h15.74a1 1 0 0 0 .83-1.55L19 14.3V11a7 7 0 0 0-5-6.4V4a2 2 0 0 0-2-2zm-2 19a2 2 0 0 0 4 0h-4z"/></svg>';
        const middleText = typeLabel || locText;
        return `<div class="pflio-search" data-search-id="${escHtml(s.id)}" style="cursor:pointer" role="button" tabindex="0" title="Run this saved search">
          <div class="row-hdr">
            <div class="row-hdr-l">
              <span class="lens">${IC.search}</span>
              <span class="date">${fmtD(s.createdAt)}${archivedBadge}</span>
            </div>
            <div class="row-hdr-r">
              <span class="bell ${alertOn?'bell-on':'bell-off'}" data-act="toggle-alert" data-search-id="${escHtml(s.id)}" title="${alertOn?'Click to turn off alerts':'Click to turn on alerts'}" role="button">${bellSvg}</span>
              <span class="trash" data-act="delete-search" data-search-id="${escHtml(s.id)}" title="Delete saved search" role="button">${IC.trash}</span>
            </div>
          </div>
          <div class="locs">${escHtml(middleText)}</div>
          ${filterStr ? `<div class="filters">${escHtml(filterStr)}</div>` : ``}
        </div>`;
      };
      const SECTION_LIMIT = 5;
      const commentHtml = c => {
        const isDirect = !c.listingId;
        const l = isDirect ? null : (byId[c.listingId] || {});
        const addrLabel = isDirect ? "💬 Direct message" : (l && l.addr || "");
        return `<div class="pflio-comment" data-listing-id="${escHtml(c.listingId||"")}" data-direct="${isDirect?"1":"0"}" style="cursor:pointer">
          <div class="row1"><span class="date">${fmtD(c.date)}</span><span class="addr">${escHtml(addrLabel)}</span></div>
          <div class="txt">${escHtml(c.body)}</div>
        </div>`;
      };
      function sectionBody(items, renderItem, emptyText, sectionKey){
        if(!items.length) return `<div class="pflio-empty">${emptyText}</div>`;
        const head = items.slice(0, SECTION_LIMIT).map(renderItem).join("");
        if(items.length <= SECTION_LIMIT) return head;
        const extra = items.slice(SECTION_LIMIT).map(renderItem).join("");
        const moreCount = items.length - SECTION_LIMIT;
        return head
          + `<div class="pflio-extra">${extra}</div>`
          + `<div class="pflio-more" data-section="${sectionKey}" data-more-count="${moreCount}" title="Show ${moreCount} more"><span class="chev">»</span></div>`;
      }
      return `
        <div class="pflio-sec" data-section="chats">
          <div class="pflio-sec-hdr"><span class="ttl">${IC.chat}Chats</span></div>
          ${sectionBody(comments, commentHtml, "No comments yet", "chats")}      </div>
        <div class="pflio-sec" data-section="sales">
          ${secHdr(IC.heart, "Saved Sales Listings", "affinity_portfolio.html?type=sales")}
          ${sectionBody(sales, card, "No saved sales listings", "sales")}      </div>
        <div class="pflio-sec" data-section="rentals">
          ${secHdr(IC.heart, "Saved Rentals Listings", "affinity_portfolio.html?type=rentals")}
          ${sectionBody(rentals, card, "No saved rentals", "rentals")}      </div>
        <div class="pflio-sec" data-section="searches">
          <div class="pflio-sec-hdr"><span class="ttl">${IC.star}Saved Searches</span></div>
          ${sectionBody(searches, searchRow, "No saved searches", "searches")}
        </div>
      `;
    }
    async function openPortfolioModal(){
      const VP = window.vPortfolioVisitor;
      if(!VP){ alert("Portfolio not available"); return; }
      let u = VP.currentUser && VP.currentUser();
      if(!u || !u.accountId){
        try{ if(typeof VP.ensureSignedIn === "function") await VP.ensureSignedIn(window.AFFINITY_DOMAIN); }
        catch(e){ return; }
        u = VP.currentUser && VP.currentUser();
        if(!u || !u.accountId) return;
      }
      const wrap = document.createElement("div");
      wrap.className = "pflio-modal-wrap";
      wrap.innerHTML = `
        <div class="pflio-modal">
          <div class="pflio-hdr">
            <span class="ttl">${IC.brief}Property Portfolio</span>
            <button class="x" aria-label="Close">&times;</button>
          </div>
          <div class="pflio-user">
            <span class="name">${escHtml(u.name || u.email || "")}</span>
            <span class="icons">
              <button title="Edit profile" id="pflioEditProfile">${IC.user}</button>
              <button title="Sign out" id="pflioSignOut">${IC.out}</button>
            </span>
          </div>
          <div id="pflioBody"></div>
        </div>`;
      document.body.appendChild(wrap);
      requestAnimationFrame(()=>requestAnimationFrame(()=>wrap.classList.add("open")));
      function close(){
        if(typeof window.closeCommentsDrawer === "function") window.closeCommentsDrawer();
        wrap.classList.remove("open");
        const onEnd = ()=>{ wrap.remove(); };
        wrap.querySelector(".pflio-modal").addEventListener("transitionend", onEnd, {once:true});
        setTimeout(()=>{ if(wrap.parentNode) wrap.remove(); }, 400);
      }
      wrap.querySelector(".x").addEventListener("click", close);
      wrap.addEventListener("click",(e)=>{ if(e.target===wrap) close(); });
      const signOutBtn = wrap.querySelector("#pflioSignOut");
      if(signOutBtn){
        signOutBtn.addEventListener("click", ()=>{
          try{ if(typeof VP.signOut === "function") VP.signOut(); }catch{}
          close();
        });
      }
      const editBtn = wrap.querySelector("#pflioEditProfile");
      if(editBtn){
        editBtn.addEventListener("click", ()=>{
          if(typeof window.openEditProfileModal === "function") window.openEditProfileModal();
        });
      }
      const body = wrap.querySelector("#pflioBody");
      body.innerHTML = `<div class="pflio-empty">Loading…</div>`;
      async function loadAndRender(){
        try{
          const [savedRes, searchesRes] = await Promise.all([
            VP.listSavedListings(u.accountId).catch(()=>({data:[]})),
            VP.listSavedSearches(u.accountId).catch(()=>({data:[]}))
          ]);
          const saved = savedRes.data || [];
          const searches = searchesRes.data || [];
          const all = (window.AFFINITY && typeof window.AFFINITY.loadListings === "function") ? window.AFFINITY.loadListings() : [];
          const byId = {}; for(const l of all) byId[l.id] = l;
          const missing = saved.map(s=>s.listingId).filter(id => id && !byId[id]);
          if(missing.length){
            const CRM_BASE = (window.AFFINITY_API_BASE || "http://localhost:3000");
            const headers = {"X-Dev-Org-Id":"00000000-0000-0000-0000-000000000001","X-Dev-Agent-Id":"00000000-0000-0000-0000-000000000002"};
            const fetched = await Promise.all(missing.map(id =>
              fetch(CRM_BASE+"/listings/"+encodeURIComponent(id),{headers})
                .then(r=>r.ok?r.json():null).then(j=>j&&j.data?j.data:null).catch(()=>null)
            ));
            for(const l of fetched){ if(l && l.id) byId[l.id] = l; }
          }
          const msgPromises = saved.map(s =>
            VP.listMessages(u.accountId, s.listingId).then(r => (r && r.data) || []).catch(()=>[])
          );
          msgPromises.push(
            VP.listMessages(u.accountId, "direct").then(r => (r && r.data) || []).catch(()=>[])
          );
          const msgResults = await Promise.all(msgPromises);
          const messages = [].concat(...msgResults);
          body.innerHTML = renderPortfolio({saved, searches, byId, messages});
          body.querySelectorAll(".pflio-comment").forEach(row => {
            row.addEventListener("click", () => {
              if(typeof window.openCommentsDrawer !== "function") return;
              if(row.dataset.direct === "1"){
                window.openCommentsDrawer({direct: true});
              } else {
                const listingId = row.dataset.listingId;
                if(listingId) window.openCommentsDrawer({listingId});
              }
            });
          });
          body.querySelectorAll('.pflio-search[data-search-id]').forEach(row => {
            row.addEventListener("click", (e)=>{
              if(e.target.closest('[data-act]')) return;
              if(e.target.closest('.right-icons')) return;
              const sid = row.dataset.searchId;
              if(!sid) return;
              const url = new URL(location.href);
              url.pathname = "/affinity_listings.html";
              url.searchParams.delete("view");
              url.searchParams.set("search", sid);
              location.href = url.toString();
            });
          });
          body.querySelectorAll('.pflio-card-wrap[data-listing-id]').forEach(row => {
            row.addEventListener("click", (e)=>{
              if(e.target.closest('[data-act]')) return;
              if(e.target.closest('.pflio-card-unsave')) return;
              const lid = row.dataset.listingId;
              if(!lid) return;
              location.href = "affinity_listing.html?id=" + encodeURIComponent(lid);
            });
          });
          body.querySelectorAll('.pflio-more[data-section]').forEach(btn => {
            btn.addEventListener("click", (e) => {
              e.stopPropagation();
              const sec = btn.closest(".pflio-sec");
              if(!sec) return;
              const expanded = sec.classList.toggle("expanded");
              const moreCount = btn.dataset.moreCount;
              btn.setAttribute("title", expanded ? "Show less" : ("Show " + moreCount + " more"));
            });
          });
          // Bell icon on a saved-search row → open the "Save Search" alert
          // editor (Email Listings Matching Search Criteria + Email
          // Frequency). The editor lives on the search-results page; on the
          // listing-detail page we navigate there with an editSearch flag.
          body.querySelectorAll('[data-act="toggle-alert"]').forEach(el => {
            el.addEventListener("click", async (e)=>{
              e.stopPropagation();
              const sid = el.dataset.searchId;
              if(!sid) return;
              const cur = searches.find(x => String(x.id) === String(sid));
              if(!cur) return;
              if(typeof openSavedSearchAlertModal === "function"){
                openSavedSearchAlertModal(cur, async () => { await loadAndRender(); });
              } else {
                location.href = "affinity_listings.html?editSearch=" + encodeURIComponent(sid);
              }
            });
          });
          body.querySelectorAll('[data-act="delete-search"]').forEach(el => {
            el.addEventListener("click", async (e)=>{
              e.stopPropagation();
              const sid = el.dataset.searchId;
              if(!sid) return;
              if(!window.confirm("Delete this saved search?")) return;
              try{
                await VP.deleteSavedSearch(sid);
                await loadAndRender();
              }catch(err){ alert("Couldn't delete: "+(err?.message||err)); }
            });
          });
          body.querySelectorAll('[data-act="edit-search"]').forEach(el => {
            el.addEventListener("click", async (e)=>{
              e.stopPropagation();
              const sid = el.dataset.searchId;
              const cur = searches.find(x => String(x.id) === String(sid));
              if(!cur) return;
              // openSavedSearchEditModal lives only on the search-results page;
              // on the listing-detail page we send the user there instead.
              if(typeof openSavedSearchEditModal === "function"){
                openSavedSearchEditModal(cur, async () => { await loadAndRender(); });
              } else {
                location.href = "affinity_listings.html?editSearch=" + encodeURIComponent(sid);
              }
            });
          });
          body.querySelectorAll('[data-act="unsave-listing"]').forEach(el => {
            el.addEventListener("click", async (e)=>{
              e.stopPropagation();
              const sid = el.dataset.savedId;
              if(!sid) return;
              if(!window.confirm("Remove this listing from your portfolio?")) return;
              try{
                await VP.deleteSavedListing(sid);
                await loadAndRender();
              }catch(err){ alert("Couldn't remove: "+(err?.message||err)); }
            });
          });
        }catch(e){
          body.innerHTML = `<div class="pflio-empty">Couldn't load portfolio: ${escHtml(e?.message||String(e))}</div>`;
        }
      }
      await loadAndRender();
    }
    btn.style.cursor = "pointer";
    btn.addEventListener("click", openPortfolioModal);
  }
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
