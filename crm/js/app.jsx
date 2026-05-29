const{useState,useRef,useCallback,useEffect}=React;

// ── OnlineNavIndicator ───────────────────────────────────────────────
// Small pill in the top nav, left of the avatar. Visible only when at
// least one visitor (across the agent's portfolio) is currently online.
// Click → navigates to Contacts > Active Clients with the Online filter
// engaged via the 'velocity:set-online-filter' custom event consumed
// by ContactsPage.
function OnlineNavIndicator({onClick, contacts}){
  // Read presence + resolve a friendly name for each online email by
  // matching against the loaded contacts list. Falls back to email
  // when no name is available.
  const resolve=()=>{
    if(!window.vRealtime||!window.vRealtime.snapshot)return[];
    const s=window.vRealtime.snapshot();
    const out=[];
    for(const emailLower in (s.presence||{})){
      const p=s.presence[emailLower];
      if(!p||p.state!=="online")continue;
      const c=(contacts||[]).find(x=>String(x.email||"").toLowerCase().trim()===emailLower);
      out.push({email:emailLower, name:c?c.name:emailLower});
    }
    return out;
  };
  const[list,setList]=useState(resolve);
  useEffect(()=>{
    if(!window.vRealtime)return;
    const update=()=>setList(resolve());
    update();
    return window.vRealtime.subscribe(update);
  },[contacts]);
  const[hover,setHover]=useState(false);
  // Tiny delay before hiding so the cursor has time to transit from
  // the icon down to the popover. Without this, the popover is
  // unreachable — moving the mouse into it triggers the icon's
  // mouseLeave first and the popover unmounts.
  const hideTimerRef=useRef(null);
  const cancelHide=()=>{ if(hideTimerRef.current){ clearTimeout(hideTimerRef.current); hideTimerRef.current=null; } };
  const scheduleHide=()=>{ cancelHide(); hideTimerRef.current=setTimeout(()=>setHover(false),180); };
  if(list.length===0)return null;
  return<div
    style={{position:"relative",display:"inline-flex"}}
    onMouseEnter={()=>{ cancelHide(); setHover(true); }}
    onMouseLeave={scheduleHide}
  >
    <button
      onClick={onClick}
      aria-label={list.length+" online"}
      style={{display:"inline-flex",alignItems:"center",justifyContent:"center",width:32,height:32,padding:0,background:"transparent",border:"none",cursor:"pointer",borderRadius:6,position:"relative",zIndex:5}}
      onMouseEnter={e=>{e.currentTarget.style.background="rgba(255,255,255,.10)";}}
      onMouseLeave={e=>{e.currentTarget.style.background="transparent";}}
    >
      {/* Filled green user — matches the OnlineFilterButton glyph
          (closed-bottom user from icons.jsx) for visual consistency. */}
      <svg width="15" height="15" viewBox="0 0 24 24" fill="#22c55e" style={{display:"block",filter:"drop-shadow(0 0 3px rgba(34,197,94,.5))"}}>
        <path d="M12 12c2.7 0 4.8-2.1 4.8-4.8S14.7 2.4 12 2.4 7.2 4.5 7.2 7.2 9.3 12 12 12zm0 2.4c-3.2 0-9.6 1.6-9.6 4.8v2.4h19.2v-2.4c0-3.2-6.4-4.8-9.6-4.8z"/>
      </svg>
    </button>
    {/* Portal: render the popover into document.body so it escapes the
        ancestor with `transform: translateY(-50%)`. A transformed
        ancestor creates a containing block for position:fixed
        descendants, which would otherwise position the popover
        relative to the wrapper instead of the viewport. */}
    {hover && ReactDOM.createPortal(
      <div
        onMouseEnter={cancelHide}
        onMouseLeave={scheduleHide}
        onClick={()=>{ cancelHide(); setHover(false); onClick&&onClick(); }}
        style={{position:"fixed",top:60,right:98,minWidth:200,background:"#0f1720",color:"#fff",border:"1px solid #2a3444",borderRadius:8,boxShadow:"0 12px 32px rgba(15,23,32,.4)",padding:"10px 12px",fontSize:12,fontFamily:"'Open Sans',sans-serif",zIndex:9999,cursor:"pointer"}}
      >
      <div style={{fontSize:10.5,fontWeight:700,color:"#94a3b8",letterSpacing:".06em",textTransform:"uppercase",marginBottom:6}}>{list.length} Online</div>
      <div style={{display:"flex",flexDirection:"column",gap:4}}>
        {list.slice(0,6).map(p=><div key={p.email} style={{display:"flex",alignItems:"center",gap:8}}>
          <span style={{width:7,height:7,borderRadius:"50%",background:"#22c55e",boxShadow:"0 0 4px rgba(34,197,94,.7)",flexShrink:0}}/>
          <span style={{whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis",maxWidth:200}}>{p.name}</span>
        </div>)}
        {list.length>6 && <div style={{fontSize:11,color:"#94a3b8",marginTop:2}}>+{list.length-6} more</div>}
      </div>
      <div style={{fontSize:10.5,color:"#5a52e0",marginTop:8,fontWeight:600,letterSpacing:".04em",textTransform:"uppercase",borderTop:"1px solid #2a3444",paddingTop:6}}>Click to filter</div>
    </div>,
    document.body)}
  </div>;
}


// Read-only viewer for a Google Calendar event the agent doesn't own in
// the CRM (no matching contact). Surfaced from the conflict alert when the
// user clicks an orphan event. Lets them see the details without leaving
// the page; an "Open in Google Calendar" link launches the full edit flow
// in a new tab if they need to make changes.
function GoogleEventViewer({event,onClose}){
  const fmtTimeRange=()=>{
    if(!event||!event.dt)return"";
    try{
      const start=new Date(event.dt);
      const end=new Date(start.getTime()+(event.duration||30)*60000);
      const optsDate={weekday:"short",month:"short",day:"numeric"};
      const optsTime={hour:"2-digit",minute:"2-digit"};
      return start.toLocaleDateString("en-US",optsDate)+", "+start.toLocaleTimeString("en-US",optsTime)+" – "+end.toLocaleTimeString("en-US",optsTime);
    }catch(e){return event.d||"";}
  };
  const gcalUrl=event&&event.googleEventId?"https://calendar.google.com/calendar/event?eid="+encodeURIComponent(event.googleEventId):"https://calendar.google.com/";
  return<div style={{position:"fixed",inset:0,background:"rgba(0,0,0,.45)",display:"flex",alignItems:"center",justifyContent:"center",zIndex:1300,padding:24}} onClick={onClose}>
    <div style={{position:"relative",borderRadius:12,width:"100%",maxWidth:440,boxShadow:"0 20px 60px rgba(0,0,0,.25)",display:"flex",flexDirection:"column",maxHeight:"85vh",overflow:"hidden",background:"#fff"}} onClick={e=>e.stopPropagation()}>
      <div style={{background:"#4285F4",padding:"14px 18px",display:"flex",alignItems:"center",gap:10,color:"#fff"}}>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M19 3h-1V1h-2v2H8V1H6v2H5c-1.11 0-2 .9-2 2v14c0 1.1.89 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm0 16H5V8h14v11z"/></svg>
        <span style={{fontSize:12,fontWeight:700,letterSpacing:".3px",textTransform:"uppercase",flex:1}}>Google Calendar Event</span>
        <span onClick={onClose} style={{cursor:"pointer",display:"inline-flex",padding:4,borderRadius:4,opacity:.85,transition:"opacity .15s"}} onMouseEnter={e=>e.currentTarget.style.opacity=1} onMouseLeave={e=>e.currentTarget.style.opacity=.85}>
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
        </span>
      </div>
      <div style={{padding:"18px 20px",display:"flex",flexDirection:"column",gap:14,overflow:"auto",background:"#fafbfc"}}>
        <div>
          <div style={{fontSize:10,fontWeight:600,color:"#94a3b8",letterSpacing:".5px",textTransform:"uppercase",marginBottom:4}}>Title</div>
          <div style={{fontSize:14,color:"#334155",fontWeight:600}}>{event.subject||"(No title)"}</div>
        </div>
        <div>
          <div style={{fontSize:10,fontWeight:600,color:"#94a3b8",letterSpacing:".5px",textTransform:"uppercase",marginBottom:4}}>When</div>
          <div style={{fontSize:13,color:"#475569"}}>{fmtTimeRange()}</div>
        </div>
        {event.location&&<div>
          <div style={{fontSize:10,fontWeight:600,color:"#94a3b8",letterSpacing:".5px",textTransform:"uppercase",marginBottom:4}}>Location</div>
          <div style={{fontSize:13,color:"#475569"}}>{event.location}</div>
        </div>}
        {Array.isArray(event.invitees)&&event.invitees.length>0&&<div>
          <div style={{fontSize:10,fontWeight:600,color:"#94a3b8",letterSpacing:".5px",textTransform:"uppercase",marginBottom:4}}>Attendees</div>
          <div style={{display:"flex",flexDirection:"column",gap:3}}>
            {event.invitees.slice(0,8).map((a,i)=><div key={i} style={{fontSize:12,color:"#475569"}}>{a.name||a.email}{a.name&&a.email&&a.name!==a.email?" — "+a.email:""}</div>)}
            {event.invitees.length>8&&<div style={{fontSize:11,color:"#94a3b8",fontStyle:"italic"}}>+ {event.invitees.length-8} more</div>}
          </div>
        </div>}
        {event.m&&<div>
          <div style={{fontSize:10,fontWeight:600,color:"#94a3b8",letterSpacing:".5px",textTransform:"uppercase",marginBottom:4}}>Description</div>
          <div style={{fontSize:12,color:"#475569",lineHeight:1.5,whiteSpace:"pre-wrap"}}>{event.m}</div>
        </div>}
      </div>
      <div style={{borderTop:"1px solid #d4d4e8",padding:"12px 20px",display:"flex",justifyContent:"space-between",alignItems:"center",background:"#e6e9f0"}}>
        <span style={{fontSize:10,color:"#94a3b8"}}>Read-only — to edit, open in Google Calendar</span>
        <a href={gcalUrl} target="_blank" rel="noopener" style={{fontSize:11,fontWeight:600,color:"#4285F4",textDecoration:"none",display:"inline-flex",alignItems:"center",gap:4,letterSpacing:".3px",textTransform:"uppercase"}}>Open in Google<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M18 13v6a2 2 0 01-2 2H5a2 2 0 01-2-2V8a2 2 0 012-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg></a>
      </div>
    </div>
  </div>;
}

function App(){
  const[cp,setCp]=useState("contacts");const[tn,setTn]=useState("Dashboard");const[hv,setHv]=useState(null);

  // ── App-level chat surface (lifted from PortfolioTab/ListingsTab) ────
  // Holds the currently-open ListingChatPanel so the panel survives
  // navigation (Dashboard → Contacts → another contact → back). Also
  // supports a minimized "bubble" form so the agent can keep the chat
  // accessible without it dominating the screen while they browse.
  // Shape: { contact, listing, account, minimized:boolean } | null
  const[activeChat,setActiveChat]=useState(null);
  const openChat   =React.useCallback((args)=>setActiveChat({...args, minimized:false}),[]);
  const closeChat  =React.useCallback(()=>setActiveChat(null),[]);
  const minimizeChat=React.useCallback(()=>setActiveChat(p=>p?{...p,minimized:true}:null),[]);
  const expandChat =React.useCallback(()=>setActiveChat(p=>p?{...p,minimized:false}:null),[]);
  React.useEffect(()=>{
    // Expose the chat helpers globally so toast click-through and the
    // tab components can drive the panel without prop drilling.
    window.__velocityChat = { open: openChat, close: closeChat, minimize: minimizeChat, expand: expandChat };
  },[openChat,closeChat,minimizeChat,expandChat]);
  // Initial state: in-memory IC seed, replaced on mount (and on persona
  // change) by an API fetch when the API is reachable. On API failure we
  // keep the seed so the app remains usable offline.
  const[contacts,_setContactsRaw]=useState(()=>IC.map(c=>c.status==="General"?{...c,status:""}:c));
  const[contactsSource,setContactsSource]=useState("seed");
  // Wrap setContacts so every mutation auto-persists to the API. Diffs the
  // next state against the previous and fires POST / PATCH / DELETE calls
  // for the changed rows. No call site changes needed.
  // - When contactsSource is "seed" (API unreachable) we skip persistence so
  //   the seed-based fallback stays purely local.
  // - Persistence is fire-and-forget; failures log a warning but the UI
  //   keeps the optimistic state. Reload pulls authoritative state from API.
  const sourceRef=React.useRef(contactsSource);
  React.useEffect(()=>{sourceRef.current=contactsSource;},[contactsSource]);
  const setContacts=React.useCallback((updater)=>{
    _setContactsRaw(prev=>{
      const next=typeof updater==="function"?updater(prev):updater;
      // Only persist when contacts came from the API (otherwise we'd push
      // seed data into someone else's database on first interaction).
      if(sourceRef.current!=="seed"&&window.vApi){
        const prevById=new Map(prev.map(c=>[c.id,c]));
        const nextById=new Map(next.map(c=>[c.id,c]));
        const adds=next.filter(c=>!prevById.has(c.id));
        const updates=next.filter(c=>{
          const old=prevById.get(c.id);
          if(!old)return false;
          return JSON.stringify(old)!==JSON.stringify(c);
        });
        const deletes=prev.filter(c=>!nextById.has(c.id));
        for(const c of adds){
          window.vApi.post("/contacts",{id:c.id,...window.vApi.contactToApi(c)})
            .catch(e=>console.warn("[velocity] persist add failed",c.id,e.message||e,e.body||""));
          // Brand-new contact may already have people attached (e.g. household
          // import). Persist each as a /people POST.
          (c.people||[]).forEach(p=>{
            if(!p||!p.id)return;
            window.vApi.post("/people",{id:p.id,contactId:c.id,...window.vApi.personToApi(p)})
              .catch(e=>console.warn("[velocity] persist person add failed",p.id,e.message||e,e.body||""));
          });
        }
        for(const c of updates){
          window.vApi.patch("/contacts/"+c.id,window.vApi.contactToApi(c))
            .catch(e=>console.warn("[velocity] persist update failed",c.id,e.message||e,e.body||""));
          // Also diff the contact's people sub-records and persist changes.
          const oldPeople=(prevById.get(c.id)||{}).people||[];
          const newPeople=c.people||[];
          const oldPMap=new Map(oldPeople.map(p=>[p.id,p]));
          const newPMap=new Map(newPeople.map(p=>[p.id,p]));
          for(const p of newPeople){
            if(!p||!p.id)continue;
            if(!oldPMap.has(p.id)){
              window.vApi.post("/people",{id:p.id,contactId:c.id,...window.vApi.personToApi(p)})
                .catch(e=>console.warn("[velocity] persist person add failed",p.id,e.message||e,e.body||""));
            }else{
              const old=oldPMap.get(p.id);
              if(JSON.stringify(old)!==JSON.stringify(p)){
                window.vApi.patch("/people/"+p.id,window.vApi.personToApi(p))
                  .catch(e=>console.warn("[velocity] persist person update failed",p.id,e.message||e,e.body||""));
              }
            }
          }
          for(const p of oldPeople){
            if(p&&p.id&&!newPMap.has(p.id)){
              window.vApi.delete("/people/"+p.id)
                .catch(e=>console.warn("[velocity] persist person delete failed",p.id,e.message||e));
            }
          }
        }
        for(const c of deletes){
          window.vApi.delete("/contacts/"+c.id)
            .catch(e=>console.warn("[velocity] persist delete failed",c.id,e.message||e));
          // Server-side ON DELETE CASCADE handles people rows; no explicit /people DELETE needed.
        }
      }
      return next;
    });
  },[]);
  const fetchContactsFromApi=React.useCallback(async()=>{
    try{
      if(!window.vApi)return;
      const[cRes,aRes,lRes,pRes]=await Promise.all([
        window.vApi.get("/contacts",{limit:200}),
        window.vDotnetApi.get("/api/activities",{limit:5000}),
        window.vApi.get("/leads",{limit:200}),
        window.vApi.get("/people"),
      ]);
      const list=(cRes.items||cRes.data||[]).map(window.vApi.contactFromApi);
      const acts=(Array.isArray(aRes)?aRes:aRes&&aRes.data||[]).map(window.vApi.activityFromApi);
      const byCid={};
      for(const a of acts){
        if(!a.cid)continue;
        if(!byCid[a.cid])byCid[a.cid]=[];
        byCid[a.cid].push(a);
      }
      // Partition API-fetched leads against the freshly fetched contacts:
      // anyone whose email matches an existing contact (or sub-person) gets
      // auto-routed to the Inbox as a "Lead" subtype rather than the New
      // Leads queue. Mirrors the original seed-time partitioning so the UX
      // is identical whether leads come from seed or API.
      const allLeads=(lRes.data||[]).map(window.vApi.leadFromApi);
      const{matched:matchedLeads,unmatched:leadsList}=partitionLeadsByMatch(allLeads,list);
      // Attach people to their parent contacts so multi-person households render.
      const peopleByCid={};
      for(const p of (pRes.data||[]).map(window.vApi.personFromApi)){
        if(!p.contactId)continue;
        if(!peopleByCid[p.contactId])peopleByCid[p.contactId]=[];
        peopleByCid[p.contactId].push(p);
      }
      list.forEach(c=>{
        const ppl=peopleByCid[c.id];
        if(ppl&&ppl.length){
          c.people=ppl.sort((a,b)=>{
            // Primary first, then by sortOrder.
            if(a.role==="Primary"&&b.role!=="Primary")return -1;
            if(b.role==="Primary"&&a.role!=="Primary")return 1;
            return (a.sortOrder||0)-(b.sortOrder||0);
          });
        }
      });
      // Bypass the persisting wrappers — this is an inbound sync, not a user
      // mutation. Otherwise we'd PATCH/DELETE/POST every row on every reload.
      _setContactsRaw(list);
      _setActivitiesRaw(byCid);
      _setLeadsRaw(leadsList);
      // Rebuild the global tags list from the union of seed tags + every
      // tag actually used on a loaded contact (or its sub-people). Without
      // this, tags applied during import (like "Imported MMM D, YYYY") are
      // stored on the contact records but missing from the filter dropdown
      // and Tag-management UI on every reload, because those read from the
      // global tags state which was previously only seeded once at startup.
      const allTags=new Set();
      list.forEach(c=>{
        (c.tags||[]).forEach(t=>{if(t)allTags.add(t);});
        (c.people||[]).forEach(p=>(p.tags||[]).forEach(t=>{if(t)allTags.add(t);}));
      });
      setTags(prev=>{
        const seedSet=new Set(prev);
        allTags.forEach(t=>seedSet.add(t));
        return [...seedSet].sort();
      });
      // Refresh the Inbox so matched leads appear there. Keep any non-Lead
      // inbox items that were already present (real seeded inbox messages).
      setInbox(prev=>{
        const nonLead=(prev||[]).filter(i=>!i.id||!i.id.startsWith("in_lead_"));
        return[...nonLead,...matchedLeads];
      });
      setContactsSource(list.length>0?"api":"api-empty");
    }catch(e){
      console.warn("[velocity] contacts/activities/leads API fetch failed; staying on seed data:",e.message||e);
    }
  },[]);
  React.useEffect(()=>{fetchContactsFromApi();},[fetchContactsFromApi]);

  // ── velocity:open-contact-chat — routing handler for toast click-through.
  // The realtime-toast.js dispatches this DOM event with detail
  // {visitorEmail, listingId, accountId} when the agent clicks a "new
  // message" toast.
  //
  // Behavior is intentionally minimal: we only open the chat panel —
  // we do NOT navigate to the contact's detail page. The agent stays
  // wherever they are (Dashboard, another contact, etc.) so their flow
  // isn't disrupted. From the chat panel they can click the listing
  // tile to drill into the listing's detail page if they want — that
  // dispatches velocity:navigate-to-listing (handled below).
  //
  // We DO resolve the Portfolio account synchronously here (via
  // listAccountsForAgent + members lookup) so the chat panel opens with
  // a real account on first paint — without this we hit a race where
  // the panel mounted before any async hook had loaded the account,
  // showing the "Contact has no Portfolio account yet" disabled-reply
  // empty state.
  React.useEffect(()=>{
    const handler=async(e)=>{
      const detail=(e&&e.detail)||{};
      const wantEmail=String(detail.visitorEmail||"").toLowerCase().trim();
      console.log("[velocity:open-contact-chat] received", detail, "→ looking for email:", wantEmail);
      if(!wantEmail){console.warn("[velocity:open-contact-chat] no visitorEmail in event detail");return;}
      const target=contactsRef.current.find(c=>String(c.email||"").toLowerCase().trim()===wantEmail);
      if(!target){
        console.warn("[velocity:open-contact-chat] no CRM contact found for", wantEmail,
          "— total contacts:", contactsRef.current.length);
        return;
      }
      try{
        const listing = (detail.listingId && Array.isArray(window.LISTING_DATA))
          ? window.LISTING_DATA.find(l=>l.id===detail.listingId) || null
          : null;

        let account = null;
        if(window.vPortfolioApi && window.vPortfolioApi.listAccountsForAgent){
          const r = await window.vPortfolioApi.listAccountsForAgent();
          const rows = (r && r.data) || [];
          if(detail.accountId){
            account = rows.find(a => a.id === detail.accountId) || null;
          }
          if(!account){
            for(const a of rows){
              try{
                const mr = await window.vPortfolioApi.getAccountMembers(a.id);
                const members = (mr && mr.data) || [];
                if(members.some(m=>String(m.email||"").toLowerCase().trim()===wantEmail)){
                  account = a; break;
                }
              }catch{}
            }
          }
        }
        if(!account){
          console.warn("[velocity:open-contact-chat] no Portfolio account resolved for",
            wantEmail, "accountId hint:", detail.accountId);
        }
        if(window.__velocityChat && window.__velocityChat.open){
          window.__velocityChat.open({contact: target, listing, account});
        }
      }catch(err){
        console.warn("[velocity:open-contact-chat] account resolution failed:",
          err && err.message || err);
      }
    };
    window.addEventListener("velocity:open-contact-chat", handler);
    return ()=>window.removeEventListener("velocity:open-contact-chat", handler);
  },[]);

  // ── velocity:navigate-to-listing — listing-tile click in chat panel.
  // Dispatched by ListingChatPanel when the agent clicks the listing
  // header tile. Routes them to the contact's detail page → Listings
  // tab and stashes a handoff so ListingsTab auto-opens the listing
  // detail overlay for that listing on mount. This is the explicit
  // "I want to dig into this property" path — we don't fire it
  // automatically because most chat opens shouldn't disrupt the
  // agent's current view.
  React.useEffect(()=>{
    const handler=(e)=>{
      const detail=(e&&e.detail)||{};
      const wantEmail=String(detail.visitorEmail||"").toLowerCase().trim();
      const listingId=detail.listingId;
      if(!wantEmail||!listingId)return;
      const target=contactsRef.current.find(c=>String(c.email||"").toLowerCase().trim()===wantEmail);
      if(!target){console.warn("[velocity:navigate-to-listing] no contact for",wantEmail);return;}
      window.__pendingListingOpen={listingId};
      setInitialDetailTab("listings");
      setDc(target);
    };
    window.addEventListener("velocity:navigate-to-listing", handler);
    return ()=>window.removeEventListener("velocity:navigate-to-listing", handler);
  },[]);

  // ── Live New Leads on website inquiry-form submissions ─────────────
  // Backend pipeline: visitor submits the listing-page form →
  // Portfolio API /lead-inquiry POSTs the CRM /leads row → fires
  // `lead_created` on portfolio_events → CRM API events-bus picks it
  // up → SSE forwards to the matching agent. Here we splice the new
  // row into local leads state (with the correct partitioning vs the
  // Inbox) so the Dashboard "New Leads" widget appears without a
  // refresh.
  //
  // Optimistic insertion (build the row from the event payload) rather
  // than refetching /leads. The event already carries every field
  // leadFromApi cares about, so a refetch would just be a slower path
  // to the same state. If we ever add server-computed fields the row
  // doesn't have, swap to a refetch — see the activities live-refresh
  // below for the pattern.
  React.useEffect(()=>{
    if(!window.vPortfolioApi || typeof window.vPortfolioApi.onEvent !== "function") return;
    const off = window.vPortfolioApi.onEvent(({type, data}) => {
      if(type !== "lead_created") return;
      if(!data || !data.leadId) return;
      const fresh = window.vApi && window.vApi.leadFromApi
        ? window.vApi.leadFromApi({
            id:         data.leadId,
            agentId:    data.agentId,
            name:       data.name,
            email:      data.email,
            phone:      data.phone,
            source:     data.source,
            message:    data.message,
            listing:    data.listing,
            receivedAt: data.receivedAt,
            status:     "new",
          })
        : null;
      if(!fresh) return;
      // If a contact already exists for this email, the lead belongs in
      // the Inbox (it's a re-engagement), not the New Leads queue.
      // Mirror the boot-time partitioning logic for consistency.
      const matchEmail = String(fresh.email||"").toLowerCase().trim();
      const matched = matchEmail && contactsRef.current.some(c =>
        String(c.email||"").toLowerCase().trim() === matchEmail);
      if(matched){
        // Mint an Inbox row using the EXACT shape `partitionLeadsByMatch`
        // emits at boot — channel='email', subtype='Lead', id prefixed
        // with 'in_lead_'. Without matching shapes, downstream rendering
        // (subject column, type icon, rollup grouping) would treat boot
        // and live rows differently. The contactName is required for
        // the InboxSection's contact-by-name lookup to succeed.
        const matchContact = contactsRef.current.find(c =>
          String(c.email||"").toLowerCase().trim() === matchEmail);
        if(!matchContact) return;
        const inboxRow = {
          id:          "in_lead_" + fresh.id,
          contactId:   matchContact.id,
          contactName: matchContact.name,
          channel:     "email",
          subtype:     "Lead",
          subject:     "Lead from " + (fresh.source || "website"),
          snippet:     fresh.message || "",
          listing:     fresh.listing || "",
          // Use the full receivedAt timestamp so same-day rows order by
          // submission time. Falls back to "<date>T09:00:00" if the
          // upstream payload lacks a timestamp (legacy seed compat).
          dt:          fresh.receivedAt || ((fresh.date || "") + "T09:00:00"),
          leadId:      fresh.id,
          email:       fresh.email,
          // Phone submitted on the lead form — kept on the inbox row so
          // the dashboard can compare it against the matched contact's
          // phone1/phone2 and render mismatches in amber. Mirrors the
          // same field on the boot-time partition (data.js).
          phone:       fresh.phone || "",
        };
        setInbox(prev => prev.some(i => i.id === inboxRow.id)
          ? prev
          : [inboxRow, ...prev]);
      } else {
        _setLeadsRaw(prev => prev.some(l => l.id === fresh.id) ? prev : [fresh, ...prev]);
      }
      // Toast — same UX as the chat / email toasts. Click opens the
      // inquiry in EmailReader (matched or unmatched both route to a
      // `velocity:open-lead` event handled below). Volume is low and
      // the action is unambiguous, so leads are a strong fit for the
      // realtime-toast surface.
      if(window.__velocityToast && window.__velocityToast.showToast){
        const displayName = (matched ? matched : fresh.name) || fresh.email || "New lead";
        const initials = (typeof displayName === "string" ? displayName : "?").split(/\s+/)
          .map(w=>w[0]||"").join("").slice(0,2).toUpperCase() || "?";
        window.__velocityToast.showToast({
          initials,
          title: typeof displayName === "string" ? displayName : (fresh.name || "New lead"),
          subtitle: "New lead — " + (fresh.source || "website"),
          body: fresh.message || (fresh.listing ? "Inquiry about " + fresh.listing : ""),
          cta: "Click to open →",
          eventName: "velocity:open-lead",
          payload: {
            leadId: fresh.id,
            contactEmail: fresh.email || "",
            contactName: fresh.name || "",
            message: fresh.message || "",
            source: fresh.source || "",
            listing: fresh.listing || "",
            dt: fresh.receivedAt || ((fresh.date || "") + "T09:00:00"),
          },
        });
      }
    });
    return () => { try{off();}catch{} };
  },[]);

  // Toast-click handler for new leads — opens the lead's inquiry in
  // EmailReader regardless of whether the lead matched a CRM contact.
  // Matched: pull the in_lead_<id> row from inbox state (it has the
  // full shape `partitionLeadsByMatch` emits). Unmatched: build a
  // stub from the toast payload so the reader still has something to
  // render — REPLY then opens the composer pre-addressed to the lead.
  useEffect(()=>{
    const handler=e=>{
      const detail=e.detail||{};
      if(!detail.leadId)return;
      let item=(inbox||[]).find(i=>i.id==="in_lead_"+detail.leadId);
      if(!item){
        item={
          id:"toast_lead_"+detail.leadId,
          channel:"lead",
          subtype:"Lead",
          contactEmail:detail.contactEmail||"",
          contactName:detail.contactName||detail.contactEmail||"New lead",
          subject:detail.listing?"Lead — "+detail.listing:("Lead from "+(detail.source||"website")),
          snippet:detail.message||"",
          listing:detail.listing||"",
          dt:detail.dt||new Date().toISOString(),
        };
      }
      setToastEmail(item);
    };
    window.addEventListener("velocity:open-lead",handler);
    return()=>window.removeEventListener("velocity:open-lead",handler);
  },[inbox]);

  // ── Live activity refresh on incoming chat messages ─────────────────
  // Activities are loaded once at boot. Without this, a Chat row written
  // by the Portfolio bridge wouldn't appear in the agent's Activity tab
  // until they navigated away and back. We subscribe to the existing
  // listing_message_created SSE event and refetch ONLY this contact's
  // Chat-type activities — a cheap indexed query (`(contact_id, dt DESC)
  // WHERE type='Chat'` partial index added in migration 0008).
  //
  // We replace all Chat rows for the contact rather than diff-merge,
  // because the bridge collapses bursts at write time: an existing row
  // may have been UPDATEd in place rather than a new one inserted, and
  // a wholesale replace handles both cases without manual reconciliation.
  React.useEffect(()=>{
    if(!window.vPortfolioApi || typeof window.vPortfolioApi.onEvent !== "function") return;
    const off = window.vPortfolioApi.onEvent(({type, data}) => {
      if(type !== "listing_message_created") return;
      if(!data || !data.visitorEmail) return;
      const wantEmail = String(data.visitorEmail).toLowerCase().trim();
      const target = contactsRef.current.find(c =>
        String(c.email||"").toLowerCase().trim() === wantEmail);
      if(!target || !window.vApi) return;
      (async () => {
        try{
          const r = await window.vDotnetApi.get("/api/activities", {
            contactId: target.id, type: "Chat", limit: 100,
          });
          const rows = (Array.isArray(r)?r:r&&r.data||[]).map(window.vApi.activityFromApi);
          _setActivitiesRaw(prev => {
            const existing = prev[target.id] || [];
            const nonChat = existing.filter(a => a.t !== "Chat");
            return {...prev, [target.id]: [...nonChat, ...rows]};
          });
        }catch(err){
          console.warn("[velocity] live activity refresh failed:",
            err && err.message || err);
        }
      })();
    });
    return () => { try{off();}catch{} };
  },[]);

  // ── Live contact ingest from Portfolio events ──────────────────────────
  // When a visitor posts a chat message, the SSE event includes their
  // email. If that email doesn't match any contact in our local React
  // state — typical when the lead-capture bridge created the contact
  // AFTER the CRM page loaded — fetch the missing contact from the CRM
  // API and append it. This is what makes brand-new leads appear in
  // Active Clients without a refresh.
  React.useEffect(()=>{
    if(!window.vPortfolioApi || typeof window.vPortfolioApi.onEvent !== "function") return;
    const off=window.vPortfolioApi.onEvent(async ({type, data}) => {
      if(type !== "listing_message_created") return;
      const email=String(data.visitorEmail||"").toLowerCase().trim();
      if(!email) return;
      const known=contactsRef.current.find(c=>String(c.email||"").toLowerCase().trim()===email);
      if(known) return;
      try{
        if(!window.vApi || !window.vApi.get) return;
        const r=await window.vApi.get("/contacts",{search:email,limit:5});
        const rawRows=(r&&r.data)||[];
        const rows=rawRows.map(c=>window.vApi.contactFromApi?window.vApi.contactFromApi(c):c);
        const match=rows.find(c=>String(c.email||"").toLowerCase().trim()===email);
        if(!match) return;
        setContacts(prev=>{
          if(prev.some(c=>c.id===match.id)) return prev;
          return [match, ...prev];
        });
        console.log("[live-ingest] added new contact from event:", match.name, match.email);
      }catch(e){
        console.warn("[live-ingest] fetch failed:", e?.message||e);
      }
    });
    return off;
  },[]);
  React.useEffect(()=>{
    const h=()=>fetchContactsFromApi();
    window.addEventListener("velocity:active-agent-changed",h);
    return()=>window.removeEventListener("velocity:active-agent-changed",h);
  },[fetchContactsFromApi]);
  // contactsRef mirrors the contacts state so async callbacks (like calendar
  // sync) can read the latest contacts list without going stale via closures.
  const contactsRef=React.useRef(contacts);
  React.useEffect(()=>{contactsRef.current=contacts;},[contacts]);
  // Dedup the initial tag list. A prior version of `addTag` had a closure-
  // capture race that let bulk imports add the same tag N times — older
  // localStorage / state may carry those duplicates. One-shot dedup on init
  // cleans them up; the new addTag prevents new duplicates.
  const[tags,setTags]=useState(()=>[...new Set(IT)].sort());
  const[sources,setSources]=useState([...IS].sort());const[types,setTypes]=useState(TYPES);
  const[activities,_setActivitiesRaw]=useState(()=>{
    const past=seedActivities(IC);
    const upcoming=seedUpcomingActivities(IC);
    const demo=seedEventsTabDemo(IC);
    // Merge: each contact's array gets past + upcoming + events-tab demo.
    const merged={...past};
    Object.entries(upcoming).forEach(([cid,acts])=>{merged[cid]=(merged[cid]||[]).concat(acts);});
    Object.entries(demo).forEach(([cid,acts])=>{merged[cid]=(merged[cid]||[]).concat(acts);});
    return merged;
  });
  // Wrap setActivities with the same diff-based persistence pattern used for
  // contacts. Activities are stored as {[cid]: Activity[]}; we flatten both
  // sides into id-keyed maps to compute the add / update / delete sets.
  const setActivities=React.useCallback((updater)=>{
    _setActivitiesRaw(prev=>{
      const next=typeof updater==="function"?updater(prev):updater;
      if(sourceRef.current!=="seed"&&window.vDotnetApi){
        const flat=(obj)=>{
          const m=new Map();
          Object.entries(obj||{}).forEach(([cid,list])=>{
            (list||[]).forEach(a=>{if(a&&a.id)m.set(a.id,{...a,cid:a.cid||cid});});
          });
          return m;
        };
        const prevMap=flat(prev);
        const nextMap=flat(next);
        for(const[id,a]of nextMap){
          if(!prevMap.has(id)){
            const body=window.vApi.activityToApi(a);
            if(!body)continue; // unsupported type (e.g. "Created"), skip
            window.vDotnetApi.post("/api/activities",{id,...body})
              .catch(e=>console.warn("[velocity] persist activity add failed",id,e.message||e));
          }else{
            const old=prevMap.get(id);
            if(JSON.stringify(old)!==JSON.stringify(a)){
              const body=window.vApi.activityToApi(a);
              if(!body)continue;
              window.vDotnetApi.patch("/api/activities/"+id,body)
                .catch(e=>console.warn("[velocity] persist activity update failed",id,e.message||e));
            }
          }
        }
        for(const[id]of prevMap){
          if(!nextMap.has(id)){
            window.vDotnetApi.delete("/api/activities/"+id)
              .catch(e=>console.warn("[velocity] persist activity delete failed",id,e.message||e));
          }
        }
      }
      return next;
    });
  },[]);
  // Partition seed leads against the seed contacts: any lead whose email matches
  // an existing contact (or one of their sub-people) is auto-attached to the
  // Inbox as a "Lead" subtype, mirroring the production flow where matched
  // leads bypass the New Leads queue and land directly in Inbox + history.
  const[leads,_setLeadsRaw]=useState(()=>{
    const{unmatched}=partitionLeadsByMatch(SEED_LEADS,IC);
    return unmatched;
  });
  // Persisting wrapper for leads — same pattern as contacts/activities.
  const setLeads=React.useCallback((updater)=>{
    _setLeadsRaw(prev=>{
      const next=typeof updater==="function"?updater(prev):updater;
      if(sourceRef.current!=="seed"&&window.vApi){
        const prevById=new Map(prev.map(l=>[l.id,l]));
        const nextById=new Map(next.map(l=>[l.id,l]));
        for(const l of next){
          if(!prevById.has(l.id)){
            window.vApi.post("/leads",{id:l.id,...window.vApi.leadToApi(l)})
              .catch(e=>console.warn("[velocity] persist lead add failed",l.id,e.message||e));
          }else{
            const old=prevById.get(l.id);
            if(JSON.stringify(old)!==JSON.stringify(l)){
              window.vApi.patch("/leads/"+l.id,window.vApi.leadToApi(l))
                .catch(e=>console.warn("[velocity] persist lead update failed",l.id,e.message||e));
            }
          }
        }
        for(const l of prev){
          if(!nextById.has(l.id)){
            window.vApi.delete("/leads/"+l.id)
              .catch(e=>console.warn("[velocity] persist lead delete failed",l.id,e.message||e));
          }
        }
      }
      return next;
    });
  },[]);
  const[inbox,setInbox]=useState(()=>{
    const{matched}=partitionLeadsByMatch(SEED_LEADS,IC);
    return[...SEED_INBOX,...matched];
  });
  const[dcId,setDcId]=useState(null);const dc=dcId?contacts.find(c=>c.id===dcId)||null:null;const setDc=c=>setDcId(c?c.id:null);const scrollToPersonRef=useRef(null);
  // Holds the tab a contact-detail navigation should land on (e.g. Inbox
  // routes name clicks to the Activity tab so the agent sees the inbound
  // message in conversation context). Cleared when the detail page closes.
  const[initialDetailTab,setInitialDetailTab]=useState(null);
  const filteredRef=useRef([]);const[toast,setToast]=useState(null);
  // Email provider integration state (Microsoft 365 or Gmail)
  const[emailUser,setEmailUser]=useState(null);const[emailLoading,setEmailLoading]=useState(false);const[emailWarning,setEmailWarning]=useState(null);
  // Brief flag that adds the pulse-out animation class to the dot during
  // logout. handleLogout sets true, awaits the animation, then unmounts.
  const[dotLeaving,setDotLeaving]=useState(false);
  // Provider Connect modal — lifted here so any page (Contacts, Detail) can trigger it.
  const[showConnectModal,setShowConnectModal]=useState(false);
  // ContactsPage uses this ref to know an intentional connect happened (auto-switches to sync view).
  const contactsConnectIntentRef=useRef(null);
  const openConnectModal=useCallback(()=>setShowConnectModal(true),[]);
  // Closing the modal just hides it for this page render. We deliberately do
  // NOT persist a "dismissed" flag — the user can always reopen the modal
  // via the avatar submenu (Google / Microsoft 365 items), and on the next
  // page load if they're still unconnected we prompt again. This is more
  // predictable than session-scoped dismissal flags, which proved brittle
  // (stale flags survived in sessionStorage and silently suppressed the
  // modal during testing).
  const closeConnectModal=useCallback(()=>{setShowConnectModal(false);},[]);
  // Silent re-auth on boot. If the user previously authorized a provider
  // and the token can be refreshed quietly, emailProvider.init() returns
  // the account without any UI. If init returns nothing AND there's an
  // active persona AND the user hasn't dismissed the connect prompt this
  // session, we auto-open the ConnectProviderModal as a friendly
  // overlay. Dashboard data is NOT blocked — the modal just covers it
  // until the user connects or dismisses.
  useEffect(()=>{(async()=>{
    let acct=null;
    try{acct=await emailProvider.init();}catch(e){console.error("Email init:",e);}
    if(acct){
      // Auto-reconnect: on the FIRST load of a new browser session, run the
      // orbit animation so the user gets the "we're connecting you back"
      // feedback. On within-session reloads we skip it (instant) to avoid
      // making power-users wait 3s on every refresh.
      let shownThisSession=false;
      try{shownThisSession=sessionStorage.getItem("velocity-orbit-shown")==="1";}catch(e){}
      if(!shownThisSession){
        setEmailLoading(true);
        await new Promise(r=>setTimeout(r,3300));
        try{sessionStorage.setItem("velocity-orbit-shown","1");}catch(e){}
      }
      setEmailUser(acct);
      setEmailLoading(false);
      return;
    }
    // Not connected. Auto-prompt unless there's no active persona (in which
    // case the InviteGate handles the unauthenticated visitor).
    const hasAgent=!!(window.vApi&&window.vApi.getActiveAgent());
    if(!hasAgent)return;
    // Belt-and-suspenders: clear any stale dismissal flag from prior builds
    // so old sessionStorage keys can't silently suppress the modal.
    try{sessionStorage.removeItem("velocity-connect-modal-dismissed");}catch(e){}
    setShowConnectModal(true);
  })();},[]);
  // Connect flow:
  //   1. Open OAuth popup (NO orbit shown — user is interacting with the
  //      provider's window, not waiting on us)
  //   2. Popup closes after consent → orbit fires, signaling our app is
  //      finalizing the connection
  //   3. Hold orbit for a minimum ~900ms so the animation is actually
  //      visible (the actual work — fetching profile — is much faster)
  //   4. Set emailUser, fade orbit, settle to static dot
  const connectProvider=async(name)=>{
    setEmailWarning(null);
    let acct=null;
    try{
      acct=await emailProvider.connect(name);
    }catch(e){
      console.error("Email connect error:",e);
      setToast("Connection failed: "+e.message);
      setTimeout(()=>setToast(null),4000);
      return;
    }
    // OAuth succeeded — show the connecting orbit. The CSS animation runs
    // exactly 2 full rotations (1.6s × 2 = 3.2s); we hold here for ~3.3s so
    // the orbit completes its second pass and lands cleanly before the
    // static connected-dot replaces it.
    setEmailLoading(true);
    await new Promise(r=>setTimeout(r,3300));
    setEmailUser(acct);
    setEmailLoading(false);
    if(acct.warning){
      setEmailWarning(acct.warning);
      setToast("Warning: "+acct.warning);
      setTimeout(()=>setToast(null),5000);
    }else{
      setToast(emailProvider.providerLabel()+" connected!");
      setTimeout(()=>setToast(null),2800);
    }
  };
  const disconnectProvider=async()=>{const label=emailProvider.providerLabel();await emailProvider.disconnect();setEmailUser(null);setEmailWarning(null);setToast(label+" disconnected");setTimeout(()=>setToast(null),2800);};

  // ── Gmail → Inbox bridge ────────────────────────────────────────────────
  // When Gmail connects, pull recent unread inbox messages and merge them
  // into the in-memory `inbox` state so the Dashboard's Inbox section + the
  // "Unread Inbox" KPI reflect REAL mail, not just SEED_INBOX. Also fans
  // the same messages into vRealtime so the per-contact UnreadDot lights up.
  //
  // CRM-contacts filter:
  //   - We only surface messages whose sender email matches an existing CRM
  //     contact (top-level c.email OR any sub-person's email). System mail
  //     like `google-noreply@google.com` or random marketing senders stay
  //     in Gmail's inbox but never appear in the CRM. The intent is "show me
  //     mail from people I'm tracking" — not a generic email reader.
  //
  // Persistence:
  //   - `velocity:gmail-inbox-dismissed` — array of Gmail msgIds the user
  //     has actioned (clicked Reply/Call/etc). Filtered out on every pull
  //     so dismissed items don't re-appear on refresh while still unread in
  //     Gmail itself.
  //
  // Dedupe:
  //   - Items are keyed by id ("in_gm_<last-12-of-msgId>"); we replace any
  //     pre-existing entry with the same id (refresh-safe) but never touch
  //     SEED_INBOX rows or matched-leads.
  //
  // Re-trigger model:
  //   - Raw Gmail pull happens once on emailUser change (no auto-refresh
  //     yet — that's a future polish). The merge re-runs when contacts
  //     change too, so a Gmail message from a freshly-added CRM contact
  //     surfaces without requiring a full reconnect.
  const rawGmailRef=useRef([]);
  const[rawGmailVer,setRawGmailVer]=useState(0);
  // Track which msgIds we've already surfaced via a toast notification so a
  // second poll doesn't re-pop them. Seeded from the FIRST pull at connect
  // (those are "already there" mail, not "just arrived" — toasting them
  // would dump ~20 notifications on every page load). Persisted across
  // reloads so the agent doesn't get re-toasted after a refresh.
  const TOASTED_KEY="velocity:gmail-toasted";
  const TOASTED_MAX_AGE_MS=30*24*60*60*1000; // 30 days
  const toastedRef=useRef(null);
  if(toastedRef.current===null){
    // Storage shape: array of [msgId, timestampMs]. Older string-array
    // entries (pre-pruning rollout) survive as a Set without timestamps —
    // we treat those as "ancient" and let the next prune drop them.
    try{
      const raw=JSON.parse(localStorage.getItem(TOASTED_KEY)||"[]");
      const now=Date.now();
      const fresh=new Map();
      raw.forEach(entry=>{
        if(Array.isArray(entry)&&entry.length===2){
          if(now-entry[1]<TOASTED_MAX_AGE_MS)fresh.set(entry[0],entry[1]);
        }
        // legacy string-only entries: skip (effectively pruning them)
      });
      toastedRef.current=fresh;
      // Write back the pruned set so the file shrinks immediately.
      try{localStorage.setItem(TOASTED_KEY,JSON.stringify([...fresh.entries()]));}catch(e){}
    }catch(e){toastedRef.current=new Map();}
  }
  // Helper to atomically mark a Gmail item as fully-read across all
  // surfaces: inbox state, vRealtime, dismissed-set, and Gmail-side
  // labels. Used by the toast-click handler and (indirectly via
  // InboxSection.dismiss) by the action buttons.
  const markGmailItemRead=useCallback((item)=>{
    if(!item)return;
    if(item.source==="gmail"&&item.msgId){
      try{
        const arr=JSON.parse(localStorage.getItem("velocity:gmail-inbox-dismissed")||"[]");
        if(!arr.includes(item.msgId)){arr.push(item.msgId);localStorage.setItem("velocity:gmail-inbox-dismissed",JSON.stringify(arr));}
      }catch(e){}
      if(window.gmailMarkRead)window.gmailMarkRead(item.msgId);
    }
    if(item.contactEmail&&window.vRealtime?.markRead){
      window.vRealtime.markRead(item.contactEmail,item.msgId);
    }
    setInbox(prev=>(prev||[]).filter(i=>i.id!==item.id));
  },[]);
  // First-pull marker per emailUser session: when this is false, we seed
  // the toasted set with every item we see (silent batch load). After
  // the first poll completes it flips true and subsequent polls produce
  // toasts for genuinely new arrivals.
  const firstPollRef=useRef(true);
  useEffect(()=>{
    if(!emailUser)return;
    if(emailProvider.providerLabel()!=="Google")return;
    if(typeof window.gmailFetchRecentInbox!=="function")return;
    firstPollRef.current=true;
    let cancelled=false;
    const doPull=async()=>{
      if(document.hidden)return; // pause polling when tab isn't visible
      const items=await window.gmailFetchRecentInbox(20);
      if(cancelled)return;
      rawGmailRef.current=items;
      setRawGmailVer(v=>v+1);
    };
    doPull();
    // Periodic refresh — 5 min cadence is conservative for Gmail's rate
    // limits and matches the existing contact-sync auto-pull. Higher would
    // delay incoming-mail awareness; lower would burn quota.
    const id=setInterval(doPull,5*60*1000);
    // Visibility resume — if the agent backgrounded the tab for a while,
    // catch up immediately when they return instead of waiting up to 5
    // minutes for the next tick.
    const onVis=()=>{if(!document.hidden)doPull();};
    document.addEventListener("visibilitychange",onVis);
    return()=>{cancelled=true;clearInterval(id);document.removeEventListener("visibilitychange",onVis);};
  },[emailUser]);
  useEffect(()=>{
    const items=rawGmailRef.current;
    if(!items.length)return;
    let dismissed=[];
    try{dismissed=JSON.parse(localStorage.getItem("velocity:gmail-inbox-dismissed")||"[]");}catch(e){}
    const dismissedSet=new Set(dismissed);
    const crmEmails=new Set();
    (contacts||[]).forEach(c=>{
      if(c.email)crmEmails.add(c.email.toLowerCase());
      (c.people||[]).forEach(p=>{if(p.email)crmEmails.add(p.email.toLowerCase());});
    });
    const fresh=items.filter(i=>{
      const em=(i.contactEmail||"").toLowerCase();
      return em && crmEmails.has(em) && !dismissedSet.has(i.msgId);
    });
    setInbox(prev=>{
      // Drop any prior Gmail items so we can re-apply with the latest
      // filter (e.g. user just added a CRM contact whose email is in the
      // pull, or just disabled one). Seed + matched-lead rows untouched.
      const next=(prev||[]).filter(p=>p.source!=="gmail");
      const existingIds=new Set(next.map(p=>p.id));
      const added=fresh.filter(f=>!existingIds.has(f.id));
      if(!added.length&&next.length===(prev||[]).length)return prev;
      return[...added,...next];
    });
    if(window.vRealtime&&window.vRealtime.addUnread){
      fresh.forEach(i=>{if(i.contactEmail)window.vRealtime.addUnread(i.contactEmail,i.msgId);});
    }
    // Toast notifications for genuinely-new mail (skipping the first
    // poll's "already there" batch). Cap at 3 per cycle to avoid
    // flooding the corner of the screen if a burst of mail arrives.
    if(window.__velocityToast&&window.__velocityToast.showToast){
      const seen=toastedRef.current;
      const now=Date.now();
      if(firstPollRef.current){
        fresh.forEach(i=>seen.set(i.msgId,now));
        try{localStorage.setItem(TOASTED_KEY,JSON.stringify([...seen.entries()]));}catch(e){}
        firstPollRef.current=false;
      } else {
        const newOnes=fresh.filter(i=>!seen.has(i.msgId));
        newOnes.slice(0,3).forEach(item=>{
          const initials=(item.contactName||"?").split(/\s+/).map(w=>w[0]||"").join("").slice(0,2).toUpperCase()||"?";
          window.__velocityToast.showToast({
            initials,
            title: item.contactName||item.contactEmail,
            subtitle: item.subject?("Re: "+item.subject).replace(/^Re: Re:/,"Re:"):"New email",
            body: item.snippet||"",
            cta: "Click to read →",
            eventName: "velocity:open-email-activity",
            payload: { contactEmail: item.contactEmail, msgId: item.msgId },
          });
        });
        newOnes.forEach(i=>seen.set(i.msgId,now));
        try{localStorage.setItem(TOASTED_KEY,JSON.stringify([...seen.entries()]));}catch(e){}
      }
    }
  },[rawGmailVer,contacts]);

  // Toast-click → open EmailReader inline (no page navigation). We render
  // both EmailReader and EmailComposer at the app level for this flow so
  // the modal pops over whatever page the agent is on. Falls back to a
  // synthetic stub item if the msgId isn't in the current inbox state
  // (e.g. dismissed between toast and click).
  const[toastEmail,setToastEmail]=useState(null);
  const[toastReply,setToastReply]=useState(null);
  useEffect(()=>{
    const handler=e=>{
      const detail=e.detail||{};
      const wantEmail=(detail.contactEmail||"").toLowerCase().trim();
      if(!wantEmail)return;
      // Try to locate the inbox row by msgId first — it has the snippet
      // for the stub-render fallback inside EmailReader. If missing, build
      // a minimal stub so the reader still has something to render.
      let item=(inbox||[]).find(i=>i.msgId===detail.msgId);
      if(!item){
        item={
          id:"toast_"+(detail.msgId||"x"),
          msgId:detail.msgId,
          channel:"email",
          contactEmail:detail.contactEmail,
          contactName:detail.contactEmail,
          subject:"",
          snippet:"",
          source:"gmail",
        };
      }
      setToastEmail(item);
      // Clicking the toast = "I read it." Mark fully read across every
      // surface (inbox state, vRealtime, dismissed-set, Gmail labels) so
      // the KPI/UnreadDot/inbox row stay consistent with the agent's
      // intent. Without this, the count stayed inflated and a future
      // poll could re-toast the same message.
      markGmailItemRead(item);
    };
    window.addEventListener("velocity:open-email-activity",handler);
    return()=>window.removeEventListener("velocity:open-email-activity",handler);
  },[inbox,markGmailItemRead]);
  // Logout = sign out of the connected email/calendar provider only.
  // Does NOT clear the CRM session — the platform's auth owns that. After
  // logout the user stays where they were in the CRM, just no longer
  // connected to Google/Outlook (same state as if they'd closed the
  // connect modal without connecting).
  const handleLogout=async()=>{
    setUserMenu(false);
    if(!emailUser)return; // no-op when nothing's connected
    // Pulse-out animation: trigger the .tn-user-dot-leaving CSS class via
    // state, hold for the animation duration (~420ms), then unmount the
    // dot by clearing emailUser. Without this, the dot just blinks out
    // instantly when emailUser flips to null, which feels abrupt for a
    // status indicator the user has been seeing for a while.
    setDotLeaving(true);
    await new Promise(r=>setTimeout(r,850));
    try{await emailProvider.disconnect();}catch(e){}
    setEmailUser(null);
    setEmailWarning(null);
    setDotLeaving(false);
    // Reset the orbit-shown flag so the next reconnect (or auto-reconnect on
    // next browser session) plays the connecting animation cleanly.
    try{sessionStorage.removeItem("velocity-orbit-shown");}catch(e){}
  };
  // Smart upsert — if an activity with the same id already exists in the
  // contact's list, replace it (edit-in-place); otherwise append (new log).
  // The Schedule "Mark Complete" flow opens the modal with an existing
  // activity; saving must update the same record, not create a duplicate.
  // Push calendar-eligible PLANNED activities (Call/Tour/Meeting/Task with
  // a date) to the user's Google Calendar in the background. Failures are
  // non-blocking — the local CRM record always saves regardless of whether
  // the Google API is reachable or the user is signed in.
  // Detect which calendar provider is currently authenticated. Returns
  // "google", "outlook", or null. If both happen to be active (rare),
  // Google wins as the primary.
  // Circuit-breaker for stale calendar tokens. When pullCalendar gets a 401
  // we set this to true and detectCalProvider starts returning null. Without
  // it, the probe (every 500ms for 10s) and the visibility-change handler
  // both kept calling the API with the same expired token, spamming the
  // console with `[Calendar pull] failed: undefined` 401s. Reset on a fresh
  // sign-in (handled below in the auto-pull effect).
  const calAuthFailRef=React.useRef(false);
  const detectCalProvider=useCallback(()=>{
    if(calAuthFailRef.current)return null;
    const gtok=(typeof gapi!=="undefined"&&gapi.client&&gapi.client.getToken&&gapi.client.getToken())||null;
    if(gtok&&gtok.access_token)return "google";
    if(typeof msalAccount!=="undefined"&&msalAccount)return "outlook";
    return null;
  },[]);
  const syncToCalendar=useCallback(async(act)=>{
    const provider=detectCalProvider();
    if(!provider)return;
    const eligible=["Call","Tour","Meeting","Task"].includes(act.t);
    if(!eligible||!act.d)return;
    const linkKey=provider==="outlook"?"outlookEventId":"googleEventId";
    const create=provider==="outlook"?window.outlookCreateCalendarEvent:window.createCalendarEvent;
    const update=provider==="outlook"?window.outlookUpdateCalendarEvent:window.updateCalendarEvent;
    const del=provider==="outlook"?window.outlookDeleteCalendarEvent:window.deleteCalendarEvent;
    try{
      // Cancelled or completed activities should not clutter the agent's
      // forward-looking calendar. If the CRM record was previously synced
      // (has a *EventId from this provider), remove the matching event so
      // both systems stay aligned.
      if((act.status==="cancelled"||act.status==="completed")&&act[linkKey]){
        const sendUpdates=act.invitees&&act.invitees.length?"all":"none";
        await del(act[linkKey],sendUpdates);
        setActivities(p=>{const list=p[act.cid]||[];return{...p,[act.cid]:list.map(a=>a.id===act.id?{...a,[linkKey]:null}:a)};});
        return;
      }
      if(act.status!=="planned")return;
      const c=contactsRef.current?.find(x=>x.id===act.cid)||null;
      if(act[linkKey]){
        const updated=await update(act[linkKey],act,c);
        return updated;
      }
      const created=await create(act,c);
      if(created&&created.id){
        setActivities(p=>{const list=p[act.cid]||[];return{...p,[act.cid]:list.map(a=>a.id===act.id?{...a,[linkKey]:created.id}:a)};});
      }
      return created;
    }catch(e){
      console.warn("[Calendar sync] skipped:",e.message);
    }
  },[detectCalProvider]);
  // Pull Google Calendar events for the agent's window (~30 days back, 90
  // days forward), match each event to a CRM contact via attendee email or
  // velocity-stamped extendedProperties, and merge into the activities store.
  // For events that match a contact, we update in place if a Velocity-id
  // already exists (avoids duplication), or append as a new fitted record.
  // Orphaned events (no contact match) are kept aside for the future
  // full-calendar view; they currently do not surface in any contact tab.
  const[gCalOrphans,setGCalOrphans]=React.useState(SEED_ORPHAN_GCAL_EVENTS||[]);
  const[gCalSyncing,setGCalSyncing]=React.useState(false);
  const[gCalLastSync,setGCalLastSync]=React.useState(null);
  const pullCalendar=useCallback(async()=>{
    const provider=detectCalProvider();
    if(!provider)return;
    const pullFn=provider==="outlook"?window.outlookPullCalendarEvents:window.pullGoogleCalendarEvents;
    if(typeof pullFn!=="function")return;
    setGCalSyncing(true);
    try{
      const res=await pullFn(contactsRef.current||[]);
      // Merge matched events: dedupe by Google event id, prefer existing
      // Velocity record if one is already linked (so user-edited fields stay).
      setActivities(prev=>{
        const next={...prev};
        res.matched.forEach(act=>{
          const list=next[act.cid]||[];
          const existingIdx=list.findIndex(a=>a.googleEventId===act.googleEventId||(a.id&&a.id===act.id));
          if(existingIdx>=0){
            list[existingIdx]={...list[existingIdx],...act};
          }else{
            list.push(act);
          }
          next[act.cid]=[...list];
        });
        return next;
      });
      setGCalOrphans(res.orphaned);
      setGCalLastSync(new Date());
      setToast("Calendar synced — "+res.matched.length+" matched"+(res.orphaned.length?", "+res.orphaned.length+" other":""));
      setTimeout(()=>setToast(null),3000);
    }catch(e){
      // Detect 401 / Unauthorized and trip the circuit-breaker so subsequent
      // ticks (probe, visibility, periodic) stop firing until the user
      // reconnects. The error shape from gapi.client.calendar varies — check
      // status, message string, and result.error.code to be safe.
      const status=e&&(e.status||e.code||(e.result&&e.result.error&&e.result.error.code));
      const msg=(e&&(e.message||(e.result&&e.result.error&&e.result.error.message)))||"unknown";
      if(status===401||/unauthorized|invalid.*credentials/i.test(msg)){
        calAuthFailRef.current=true;
        console.warn("[Calendar pull] auth expired, suspending pulls until reconnect:",msg);
      }else{
        console.warn("[Calendar pull] failed:",msg,e);
      }
    }finally{
      setGCalSyncing(false);
    }
  },[]);
  // Calendar auto-pull triggers (in priority order):
  //   1. On sign-in completion event from gmail.js — fires the moment the
  //      user finishes the Google OAuth consent flow.
  //   2. On mount, IF a token is already cached in sessionStorage AND
  //      gapi.client has finished initializing.
  //   3. On tab-visibility change (returning to the tab after being away).
  //   4. Periodic 15-min refresh while the tab is visible.
  React.useEffect(()=>{
    let mounted=true;
    const attemptIfReady=()=>{
      if(!mounted||document.hidden)return;
      // Only fire if a provider is authenticated; otherwise we'd just log
      // the same "Not authenticated" warning over and over.
      if(detectCalProvider())pullCalendar();
    };
    const onSignedIn=()=>{
      // Reset the auth-fail circuit-breaker on fresh sign-in. The new token
      // may be valid even if the previous one had expired.
      calAuthFailRef.current=false;
      if(mounted)pullCalendar();
    };
    // Also reset the circuit-breaker when gmail.js silently refreshes the
    // access token mid-session. Without this, the calendar would stay
    // suspended even though we have a working token again.
    const onTokenRefreshed=()=>{
      calAuthFailRef.current=false;
      if(mounted)pullCalendar();
    };
    window.addEventListener("velocity:google-token-refreshed",onTokenRefreshed);
    const onVisible=()=>{if(!document.hidden)attemptIfReady();};
    window.addEventListener("velocity:google-signed-in",onSignedIn);
    window.addEventListener("velocity:outlook-signed-in",onSignedIn);
    document.addEventListener("visibilitychange",onVisible);
    // Probe periodically during initial load — gapi.client may take 1-3s
    // to initialize after page load. Stop polling once the first pull
    // succeeds (we'll know via gCalLastSync going non-null) or after 10s.
    let probes=0;
    const probe=setInterval(()=>{
      probes++;
      if(probes>20||gCalLastSync){clearInterval(probe);return;}
      attemptIfReady();
    },500);
    const periodic=setInterval(attemptIfReady,15*60*1000);
    return()=>{
      mounted=false;
      clearInterval(probe);
      clearInterval(periodic);
      window.removeEventListener("velocity:google-signed-in",onSignedIn);
      window.removeEventListener("velocity:outlook-signed-in",onSignedIn);
      window.removeEventListener("velocity:google-token-refreshed",onTokenRefreshed);
      document.removeEventListener("visibilitychange",onVisible);
    };
  },[pullCalendar,gCalLastSync,detectCalProvider]);
  // Expose for ad-hoc manual trigger from dev console / future Sync button.
  React.useEffect(()=>{window.__velocityPullCalendar=pullCalendar;},[pullCalendar]);
  // Expose a conflict-checker for use by the scheduling modal. Given a
  // proposed date / start time / duration, return any activities (across
  // ALL contacts — agent's full schedule) whose time range overlaps. The
  // excludeId param skips the activity being edited so it doesn't conflict
  // with itself.
  React.useEffect(()=>{
    window.__velocityGetConflicts=(date,startTime,durationMin,excludeId)=>{
      if(!date||!startTime)return[];
      const start=new Date(date+"T"+startTime+":00").getTime();
      const dur=durationMin||30;
      const end=start+dur*60*1000;
      const conflicts=[];
      const all=activities;
      Object.entries(all).forEach(([cid,list])=>{
        const c=contactsRef.current?.find(x=>x.id===cid);
        (list||[]).forEach(a=>{
          if(!a||a.id===excludeId)return;
          if(a.status==="cancelled"||a.status==="completed")return;
          if(!["Call","Tour","Meeting","Task"].includes(a.t))return;
          if(!a.dt||!a.dt.includes("T"))return;
          const aStart=new Date(a.dt).getTime();
          const aDur=a.duration||30;
          const aEnd=aStart+aDur*60*1000;
          // overlap test: NOT (this ends before other starts OR this starts after other ends)
          if(end>aStart&&start<aEnd){
            conflicts.push({activity:a,contactName:c?.name||"Unknown"});
          }
        });
      });
      // Also include orphan Google events — they don't belong to any CRM
      // contact but still occupy the agent's calendar.
      (gCalOrphans||[]).forEach(a=>{
        if(!a||!a.dt||!a.dt.includes("T"))return;
        const aStart=new Date(a.dt).getTime();
        const aDur=a.duration||30;
        const aEnd=aStart+aDur*60*1000;
        if(end>aStart&&start<aEnd){
          conflicts.push({activity:a,contactName:null,orphan:true});
        }
      });
      return conflicts;
    };
  },[activities,gCalOrphans]);
  // When a user clicks a conflict line in the activity modal, open the
  // conflicting event in a stacked viewer so they can review/cancel/edit
  // without losing context. CRM activities open in the standard
  // ActivityModalShared (with `existing` set so it edits in place).
  // Google-only events (orphans) open in a lightweight read-only viewer
  // with a deep-link to Google Calendar for changes.
  const[conflictOpen,setConflictOpen]=React.useState(null);
  React.useEffect(()=>{
    window.__velocityOpenConflict=(c)=>{setConflictOpen(c);};
    return()=>{window.__velocityOpenConflict=null;};
  },[]);
  const logActivity=useCallback(act=>{setActivities(p=>{const list=p[act.cid]||[];const idx=list.findIndex(a=>a.id===act.id);const ca=idx>=0?list.map(a=>a.id===act.id?act:a):[...list,act];return{...p,[act.cid]:ca};});setContacts(p=>p.map(c=>c.id===act.cid?{...c,lastContact:act.d>c.lastContact?act.d:c.lastContact}:c));setToast(act.t+" · "+act.sub+" logged");setTimeout(()=>setToast(null),2800);syncToCalendar(act);},[syncToCalendar]);
  const deleteActivity=useCallback((cid,actId)=>{
    // Capture the activity (with any googleEventId) before removing it,
    // so we can also remove the matching Google Calendar event.
    let removed=null;
    setActivities(p=>{const list=p[cid]||[];removed=list.find(a=>a.id===actId)||null;return{...p,[cid]:list.filter(a=>a.id!==actId)};});
    if(removed&&removed.googleEventId&&typeof window.deleteCalendarEvent==="function"){
      window.deleteCalendarEvent(removed.googleEventId,removed.invitees&&removed.invitees.length?"all":"none").catch(e=>console.warn("[Calendar delete] skipped:",e.message));
    }
  },[]);
  // Delete a Google-Calendar-only event (no CRM contact match). Removes from
  // local orphans state AND from Google Calendar if signed in.
  const deleteGCalOrphan=useCallback(id=>{
    let orphan=null;
    setGCalOrphans(p=>{orphan=p.find(o=>o.id===id)||null;return p.filter(o=>o.id!==id);});
    if(orphan&&orphan.googleEventId&&typeof window.deleteCalendarEvent==="function"){
      window.deleteCalendarEvent(orphan.googleEventId).catch(e=>console.warn("[Calendar orphan delete] skipped:",e.message));
    }
  },[]);
  // Centralized contact deletion — scrubs all related per-contact stores.
  // Add new stores here (events, tasks, notes, deals, etc.) as they come online.
  const deleteContactCascade=useCallback(cid=>{
    setContacts(prev=>{
      const victim=prev.find(c=>c.id===cid);
      // If the deleted contact had a sync linkage, also clear the provider
      // dismissal so it returns to the sync column on next pull. Without
      // this any caller of deleteContactCascade (Dashboard, ContactsBulkBar,
      // etc.) would leave a dangling dismissed entry that strands the
      // contact in the Dismissed view forever.
      if(victim){
        const provider=window.emailProvider&&window.emailProvider.getProviderName&&window.emailProvider.getProviderName();
        const syncIds=[];
        if(victim.syncId)syncIds.push(victim.syncId);
        (victim.people||[]).forEach(p=>{if(p.syncId)syncIds.push(p.syncId);});
        if(provider&&window.vApi&&window.vApi.removeDismissed){
          syncIds.forEach(sid=>{
            window.vApi.removeDismissed(provider,sid).catch(e=>console.warn("[delete] dismissed clear failed:",e.message||e));
          });
        }
        // Also keep the local cache in sync so the next hydrate doesn't
        // re-push these as "local-only" entries to the server.
        if(syncIds.length){
          try{
            const stored=JSON.parse(localStorage.getItem("syncDismissed")||"[]");
            const filtered=stored.filter(id=>!syncIds.includes(id));
            if(filtered.length!==stored.length)localStorage.setItem("syncDismissed",JSON.stringify(filtered));
          }catch(e){}
        }
      }
      return prev.filter(c=>c.id!==cid);
    });
    setActivities(p=>{if(!p[cid])return p;const n={...p};delete n[cid];return n;});
  },[]);
  // Transfer planned activities when a person is removed from a group.
  // - dstContactId=null → pure delete (planned activities dropped).
  // - dstContactId set  → move (planned activities re-keyed to destination; history stays with source).
  // dstPersonId is the person's new id in the destination contact (null if destination is standalone).
  const transferPlannedActivities=useCallback((srcContactId,srcPersonId,dstContactId,dstPersonId)=>{setActivities(prev=>{const srcList=prev[srcContactId]||[];const toMove=srcList.filter(a=>a.personId===srcPersonId&&a.status==="planned");if(toMove.length===0)return prev;const kept=srcList.filter(a=>!(a.personId===srcPersonId&&a.status==="planned"));const next={...prev,[srcContactId]:kept};if(dstContactId){const reassigned=toMove.map(a=>({...a,cid:dstContactId,personId:dstPersonId||null}));next[dstContactId]=[...(prev[dstContactId]||[]),...reassigned];}return next;});},[]);
  // Centralized person-mutation dispatcher. Handles the 5 action types that remove
  // or reassign a person: deleteContact, transferPrimary, deletePerson, makeStandalone,
  // moveToContact. Both ContactsPage and DetailPage route through this so that activity
  // cascade and contact mutation stay in sync.
  const handleContactAction=useCallback((result)=>{
    if(!result||!result.action)return;
    if(result.action==="deleteContact"&&result.contactId){
      if(result.alsoDeleteRemote){
        setContacts(prev=>{const v=prev.find(c=>c.id===result.contactId);if(v&&emailProvider.deleteContact){const rns=new Set();if(v.resourceName)rns.add(v.resourceName);if(v.syncSource&&v.syncSource.resourceName)rns.add(v.syncSource.resourceName);(v.people||[]).forEach(p=>{if(p.resourceName)rns.add(p.resourceName);});rns.forEach(rn=>{emailProvider.deleteContact(rn).catch(e=>console.error("Delete from provider failed:",e));});}return prev;});
        // Also remove this contact's events from Google Calendar.
        const list=activities[result.contactId]||[];
        if(typeof window.deleteCalendarEvent==="function"){
          list.forEach(a=>{if(a.googleEventId)window.deleteCalendarEvent(a.googleEventId).catch(e=>console.warn("[Calendar delete on contact-delete] skipped:",e.message));});
        }
      }
      deleteContactCascade(result.contactId);
      return;
    }
    if(result.action==="transferPrimary"&&result.contactId&&result.newPrimaryId){
      setContacts(prev=>prev.map(c=>{if(c.id!==result.contactId)return c;const oldPrimary=c.people.find(p=>p.role==="Primary");const newPeople=c.people.filter(p=>p.id!==(oldPrimary?.id)).map(p=>p.id===result.newPrimaryId?{...p,role:"Primary"}:p);if(newPeople.length<=1){const rest={...c,people:[]};if(newPeople.length===1){const p=newPeople[0];Object.assign(rest,{name:p.name,email:p.email||"",phone1:p.phone1||"",phone1Type:p.phone1Type||"mobile",phone2:p.phone2||"",phone2Type:p.phone2Type||"mobile",company:p.company||"",title:p.title||"",birthday:p.birthday||"",address:p.address||"",city:p.city||"",state:p.state||"",zip:p.zip||"",country:p.country||""});}return rest;}const upd={...c,people:newPeople};const np=newPeople.find(p=>p.role==="Primary");if(np)Object.assign(upd,{name:np.name,email:np.email,phone1:np.phone1,phone1Type:np.phone1Type,phone2:np.phone2,phone2Type:np.phone2Type,company:np.company,title:np.title,birthday:np.birthday,address:np.address,city:np.city,state:np.state,zip:np.zip,country:np.country});return upd;}));
      if(oldPrimaryPersonIdFromResult(result))transferPlannedActivities(result.contactId,oldPrimaryPersonIdFromResult(result),null,null);
      return;
    }
    if(result.action==="deletePerson"&&result.contactId&&result.personId){
      if(result.alsoDeleteRemote&&result.resourceName&&emailProvider.deleteContact){try{emailProvider.deleteContact(result.resourceName);}catch(e){console.warn("Remote person delete failed:",e);}}
      transferPlannedActivities(result.contactId,result.personId,null,null);
      setContacts(prev=>prev.map(c=>{if(c.id!==result.contactId)return c;const person=c.people?.find(p=>p.id===result.personId);if(!person)return c;const remaining=c.people.filter(p=>p.id!==result.personId);if(remaining.length<=1){const rest={...c,people:[]};if(remaining.length===1){const p=remaining[0];Object.assign(rest,{name:p.name,email:p.email||"",phone1:p.phone1||"",phone1Type:p.phone1Type||"mobile",phone2:p.phone2||"",phone2Type:p.phone2Type||"mobile",company:p.company||"",title:p.title||"",birthday:p.birthday||"",address:p.address||"",city:p.city||"",state:p.state||"",zip:p.zip||"",country:p.country||""});}return rest;}const wasPrimary=person.role==="Primary";let newPeople=remaining;if(wasPrimary){const chosenId=result.newPrimaryId;const promoted=chosenId?newPeople.find(pp=>pp.id===chosenId):newPeople.find(pp=>pp.role!=="Primary");if(promoted)newPeople=newPeople.map(pp=>pp.id===promoted.id?{...pp,role:"Primary"}:pp);}const upd={...c,people:newPeople};const primary=newPeople.find(pp=>pp.role==="Primary");if(primary)Object.assign(upd,{name:primary.name,email:primary.email,phone1:primary.phone1,phone1Type:primary.phone1Type,phone2:primary.phone2,phone2Type:primary.phone2Type,company:primary.company,title:primary.title,birthday:primary.birthday,address:primary.address,city:primary.city,state:primary.state,zip:primary.zip,country:primary.country});return upd;}));
      return;
    }
    if(result.action==="makeStandalone"&&result.contactId&&result.personId){
      setContacts(prev=>{const src=prev.find(c=>c.id===result.contactId);if(!src||!src.people)return prev;const person=src.people.find(p=>p.id===result.personId);if(!person)return prev;const td=new Date().toISOString().slice(0,10);const nc=mkC(person.name||"",person.email||"",person.phone1||"",person.phone1Type||"mobile",person.phone2||"",person.phone2Type||"mobile",[...(src.types||[])],src.status||"",src.source||"",[...(src.groups||[])],snapScore(src.status||"",50),"",td,td,person.birthday||"",person.address||"",person.city||"",person.state||"",person.company||"",person.title||"");nc.zip=person.zip||"";nc.country=person.country||"";nc.tags=[...(src.tags||[])];nc.displayAs="person";transferPlannedActivities(result.contactId,result.personId,nc.id,null);const updated=prev.map(c=>{if(c.id!==result.contactId)return c;const remaining=c.people.filter(p=>p.id!==result.personId);if(remaining.length<=1){const rest={...c,people:[]};if(remaining.length===1){const p=remaining[0];Object.assign(rest,{name:p.name,email:p.email||"",phone1:p.phone1||"",phone1Type:p.phone1Type||"mobile",phone2:p.phone2||"",phone2Type:p.phone2Type||"mobile",company:p.company||"",title:p.title||"",birthday:p.birthday||"",address:p.address||"",city:p.city||"",state:p.state||"",zip:p.zip||"",country:p.country||""});}return rest;}const wasPrimary=person.role==="Primary";let newPeople=remaining;if(wasPrimary){const chosenId=result.newPrimaryId;const promoted=chosenId?newPeople.find(p=>p.id===chosenId):newPeople.find(p=>p.role!=="Primary");if(promoted)newPeople=newPeople.map(p=>p.id===promoted.id?{...p,role:"Primary"}:p);}const upd={...c,people:newPeople};const primary=newPeople.find(p=>p.role==="Primary");if(primary)Object.assign(upd,{name:primary.name,email:primary.email,phone1:primary.phone1,phone1Type:primary.phone1Type,phone2:primary.phone2,phone2Type:primary.phone2Type,company:primary.company,title:primary.title,birthday:primary.birthday,address:primary.address,city:primary.city,state:primary.state,zip:primary.zip,country:primary.country});return upd;});return[...updated,nc];});
      return;
    }
    if(result.action==="moveToContact"&&result.contactId&&result.personId&&result.targetContactId){
      setContacts(prev=>{const src=prev.find(c=>c.id===result.contactId);const tgt=prev.find(c=>c.id===result.targetContactId);if(!src||!src.people||!tgt)return prev;const person=src.people.find(p=>p.id===result.personId);if(!person)return prev;const movingPerson={...person,id:uid(),role:"Other"};transferPlannedActivities(result.contactId,result.personId,result.targetContactId,movingPerson.id);return prev.map(c=>{if(c.id===result.contactId){const remaining=c.people.filter(p=>p.id!==result.personId);if(remaining.length<=1){const rest={...c,people:[]};if(remaining.length===1){const p=remaining[0];Object.assign(rest,{name:p.name,email:p.email||"",phone1:p.phone1||"",phone1Type:p.phone1Type||"mobile",phone2:p.phone2||"",phone2Type:p.phone2Type||"mobile",company:p.company||"",title:p.title||"",birthday:p.birthday||"",address:p.address||"",city:p.city||"",state:p.state||"",zip:p.zip||"",country:p.country||""});}return rest;}const wasPrimary=person.role==="Primary";let newPeople=remaining;if(wasPrimary){const chosenId=result.newPrimaryId;const promoted=chosenId?newPeople.find(pp=>pp.id===chosenId):newPeople.find(pp=>pp.role!=="Primary");if(promoted)newPeople=newPeople.map(pp=>pp.id===promoted.id?{...pp,role:"Primary"}:pp);}const upd={...c,people:newPeople};const primary=newPeople.find(pp=>pp.role==="Primary");if(primary)Object.assign(upd,{name:primary.name,email:primary.email,phone1:primary.phone1,phone1Type:primary.phone1Type,phone2:primary.phone2,phone2Type:primary.phone2Type,company:primary.company,title:primary.title,birthday:primary.birthday,address:primary.address,city:primary.city,state:primary.state,zip:primary.zip,country:primary.country});return upd;}if(c.id===result.targetContactId){const existing=c.people&&c.people.length>0?[...c.people]:[{id:uid(),name:c.name,company:c.company||"",title:c.title||"",birthday:c.birthday||"",phone1:c.phone1||"",phone1Type:c.phone1Type||"mobile",phone2:c.phone2||"",phone2Type:c.phone2Type||"mobile",email:c.email||"",address:c.address||"",city:c.city||"",state:c.state||"",zip:c.zip||"",country:c.country||"",role:"Primary"}];return{...c,people:[...existing,movingPerson]};}return c;});});
      return;
    }
  },[deleteContactCascade,transferPlannedActivities,activities]);
  // Helper to avoid closure issues with oldPrimary (used by transferPrimary branch).
  function oldPrimaryPersonIdFromResult(r){return r.oldPrimaryId||null;}
  // Apply an "update" action from ContactForm onSave. Mirrors the same-named
  // branch in ContactsPage.save so the dashboard can edit a contact without
  // depending on the contacts-page save closure.
  const applyContactUpdate=useCallback(result=>{
    if(!result||result.action!=="update"||!result.contactId)return;
    setContacts(prev=>prev.map(c=>{
      if(c.id!==result.contactId)return c;
      const upd={...c,
        status:result.status!==undefined?result.status:c.status,
        types:result.types||c.types,
        groups:result.groups||c.groups,
        tags:result.tags||c.tags,
        source:result.source!==undefined?result.source:c.source,
        displayAs:result.displayAs||c.displayAs};
      if(result.status!==undefined)upd.score=snapScore(result.status,c.score);
      const p=result.person;
      if(c.people&&c.people.length>0&&result.personId){
        if(result.peopleUpdates&&result.peopleUpdates.length){
          const updatesMap=new Map(result.peopleUpdates.map(u=>[u.personId,u.p]));
          const newPrimaryUpdate=result.peopleUpdates.find(u=>u.p.role==="Primary");
          const currentPrimary=c.people.find(pp=>pp.role==="Primary");
          const demoteOldPrimary=newPrimaryUpdate&&currentPrimary&&newPrimaryUpdate.personId!==currentPrimary.id&&!updatesMap.has(currentPrimary.id);
          upd.people=c.people.map(pp=>{
            const update=updatesMap.get(pp.id);
            if(update)return{...pp,...update};
            if(demoteOldPrimary&&pp.id===currentPrimary.id){
              const incomingOldRole=c.people.find(ppp=>ppp.id===newPrimaryUpdate.personId)?.role;
              return{...pp,role:incomingOldRole||"Other"};
            }
            return pp;
          });
        }else{
          upd.people=c.people.map(pp=>pp.id===result.personId?{...pp,...p}:pp);
        }
        const primary=upd.people.find(pp=>pp.role==="Primary");
        if(primary)Object.assign(upd,{name:primary.name,email:primary.email,phone1:primary.phone1,phone1Type:primary.phone1Type,phone2:primary.phone2,phone2Type:primary.phone2Type,company:primary.company,title:primary.title,birthday:primary.birthday,address:primary.address,city:primary.city,state:primary.state,zip:primary.zip,country:primary.country});
      }else if(p){
        Object.assign(upd,{name:p.name,email:p.email,phone1:p.phone1,phone1Type:p.phone1Type,phone2:p.phone2,phone2Type:p.phone2Type,company:p.company,title:p.title,birthday:p.birthday,address:p.address,city:p.city,state:p.state,zip:p.zip||"",country:p.country||""});
      }
      return upd;
    }));
  },[]);
  // Log a "Created" activity for a freshly-added contact. When `beforeDt` is
  // passed (e.g. lead → activity flow which logs both Created + the user's
  // activity), Created is backdated 1 minute earlier so the user's activity
  // — not Created — appears as the contact's Last Action.
  // Newly-created contacts flash purple in the dashboard's Active Clients
  // table — same visual language as Sync Contacts kanban "settle" glow.
  // Auto-clears after the animation duration (~1.8s) so the row settles back.
  const[glowIds,setGlowIds]=useState(()=>new Set());
  // Reset signal — tells the dashboard's Active Clients to snap to All Status
  // sorted by Days (asc) so a freshly-imported contact lands in view. Without
  // this, a user filtering Hot or sorting by Name would never see the new
  // row arrive. Carries a timestamp so repeated triggers re-fire the reset.
  const[viewReset,setViewReset]=useState(null);
  const logContactCreated=useCallback((contactId,beforeDt)=>{
    if(!contactId)return;
    const ref=beforeDt?new Date(beforeDt):new Date();
    if(beforeDt)ref.setMinutes(ref.getMinutes()-1);
    const dStr=ref.getFullYear()+"-"+String(ref.getMonth()+1).padStart(2,"0")+"-"+String(ref.getDate()).padStart(2,"0");
    const tStr=String(ref.getHours()).padStart(2,"0")+":"+String(ref.getMinutes()).padStart(2,"0");
    const dtStr=dStr+"T"+tStr+":"+String(ref.getSeconds()).padStart(2,"0");
    logActivity({id:uid(),cid:contactId,personId:null,n:"Michael Gabriel",d:dStr,dt:dtStr,t:"Created",sub:"",status:"completed",l:"",subject:"",m:"Contact created"});
    setGlowIds(p=>{const n=new Set(p);n.add(contactId);return n;});
    setTimeout(()=>{setGlowIds(p=>{if(!p.has(contactId))return p;const n=new Set(p);n.delete(contactId);return n;});},1800);
    setViewReset({t:Date.now()});
  },[logActivity]);
  const updateContactTags=useCallback((cid,nt)=>setContacts(p=>p.map(c=>c.id===cid?{...c,tags:nt}:c)),[]);
  const updateContactTypes=useCallback((cid,nt)=>setContacts(p=>p.map(c=>c.id===cid?{...c,types:nt}:c)),[]);
  const changeContactStatus=useCallback((cid,ns)=>setContacts(p=>p.map(c=>c.id!==cid?c:{...c,status:ns,score:snapScore(ns,c.score)})),[]);
  const addTag=useCallback(v=>setTags(p=>p.includes(v)?p:[...p,v].sort()),[]);
  const deleteTag=useCallback(v=>{setTags(p=>p.filter(t=>t!==v));setContacts(p=>p.map(c=>c.tags?.includes(v)?{...c,tags:c.tags.filter(t=>t!==v)}:c));},[]);
  // Page title resolves against whichever submenu the current tab uses.
  // Contacts top-level shows "Contacts" by default, or the submenu
  // label (Active Clients / Inbox / Calendar) when one is selected.
  // Marketing top-level shows the selected submenu label.
  const pt=(()=>{
    if(tn==="Contacts"){
      if(cp==="contacts")return "Contacts";
      return CONTACTS_NAV.find(p=>p.key===cp)?.label||"Contacts";
    }
    if(tn==="Marketing"){
      return MARKETING_NAV.find(p=>p.key===cp)?.label||"Marketing";
    }
    return "Contacts";
  })();
  const[userMenu,setUserMenu]=useState(false);
  // Close-delay timer for the avatar dropdown. Without a delay, slipping the
  // cursor a few pixels off the avatar (especially toward the page-title to
  // the left) closes the menu immediately, which feels twitchy. ~180ms gives
  // the user time to overshoot or change direction without losing the menu.
  const userMenuTimerRef=useRef(null);
  // Anchor for the Connected-row tooltip so it centers over the provider
  // icon (left edge of the row) rather than the row's geometric center —
  // the icon is the visual focal point so the arrow should land there.
  const connectedIconRef=useRef(null);
  const openUserMenu=()=>{if(userMenuTimerRef.current){clearTimeout(userMenuTimerRef.current);userMenuTimerRef.current=null;}setUserMenu(true);};
  const closeUserMenuSoon=()=>{if(userMenuTimerRef.current)clearTimeout(userMenuTimerRef.current);userMenuTimerRef.current=setTimeout(()=>setUserMenu(false),180);};
  // Active persona — drives the navbar avatar initials and the API-client headers.
  // During beta this is set by the magic-link handler in api-client.js. When host
  // platform auth lands, this state will be hydrated from a JWT decode instead.
  const[activeAgent,setActiveAgent]=useState(()=>(typeof window!=="undefined"&&window.vApi?window.vApi.getActiveAgent():null));
  React.useEffect(()=>{const h=e=>setActiveAgent(e.detail);window.addEventListener("velocity:active-agent-changed",h);return()=>window.removeEventListener("velocity:active-agent-changed",h);},[]);
  // Beta admin mode — toggled via ?admin=1 in URL. Gates ACCOUNT > Users.
  const[adminMode,setAdminMode]=useState(()=>(typeof window!=="undefined"&&window.vApi?window.vApi.getAdminMode():false));
  React.useEffect(()=>{const h=e=>setAdminMode(!!e.detail);window.addEventListener("velocity:admin-mode-changed",h);return()=>window.removeEventListener("velocity:admin-mode-changed",h);},[]);
  const[usersModalOpen,setUsersModalOpen]=useState(false);
  const M365_IC=<svg width="15" height="15" viewBox="0 0 48 48" style={{flexShrink:0}}><rect fill="#F25022" x="1" y="1" width="21" height="21"/><rect fill="#7FBA00" x="26" y="1" width="21" height="21"/><rect fill="#00A4EF" x="1" y="26" width="21" height="21"/><rect fill="#FFB900" x="26" y="26" width="21" height="21"/></svg>;
  const GMAIL_IC=<svg width="15" height="15" viewBox="0 0 48 48" style={{flexShrink:0}}><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>;
  const CHK_IC=<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>;
  const providerLabel=emailProvider.providerLabel()||"";
  // Pick the provider's brand icon for the "Connected" row, mirroring the
  // logged-out submenu where the same icons sit next to "Google" / "Microsoft 365".
  const providerIc=emailProvider.getProviderName()==="gmail"?GMAIL_IC:(emailProvider.getProviderName()==="microsoft365"?M365_IC:CHK_IC);
  const avatarInitials=activeAgent&&activeAgent.initials?activeAgent.initials:"—";
  // Users management is admin-only — visible when admin mode is on AND the
  // active persona is the seed agent (TA). Switching to a tester persona
  // hides the menu so testers never see Users management. Switching back to
  // TA re-enables it (admin permission lives in localStorage, gated by
  // active persona for UI). Reset Demo Data is available to everyone.
  const isAdminOnSeed=adminMode&&activeAgent&&window.vApi&&activeAgent.id===window.vApi.seedAgentId;
  const ACCOUNT_NAV=[
    ...(isAdminOnSeed?[{key:"users",label:"Users",icon:"TabUser"}]:[]),
    {key:"reset",label:"Reset Demo Data",icon:"Sync"},
  ];
  const handleResetDemoData=async()=>{
    // Confirmation copy + post-reset toast vary by agent type:
    //   • Tester agents → wipe + reclone (destructive, "Cannot be undone").
    //   • Seed agent (TA) → restore any soft-deleted seed rows (non-
    //     destructive; new entries are preserved). The seed agent can't
    //     wipe-and-reclone itself because it IS the source — instead
    //     the server falls back to a "resurrect everything that was
    //     soft-deleted" path. See api/src/routes/admin.ts.
    const active=window.vApi.getActiveAgent();
    const isSeed=!!(active&&active.id===window.vApi.seedAgentId);
    const confirmMsg=isSeed
      ?"Restore demo data?\n\nYou're signed in as the Test Agent (TA) — this is the source of demo data, so we don't wipe it. Instead, any contacts, activities, or leads you've soft-deleted will be restored. Entries you added stay put."
      :"Reset demo data?\n\nThis wipes ALL of your contacts, activities, and leads, and reclones them from the seed agent. Cannot be undone.";
    if(!window.confirm(confirmMsg))return;
    try{
      const r=await window.vApi.post("/admin/reset-demo",{});
      // Server-side reset already cleared dismissed_provider_contacts for
      // this agent (see api/src/lib/demo-clone.ts wipeAgentData). But the
      // browser's localStorage still has the per-agent dismissed cache —
      // if we don't clear it, the next page-load hydrate sees "server: 0,
      // local: N" and bulk-pushes the local cache BACK to the server,
      // resurrecting the entries we just wiped. Clear local cache too so
      // the cleanup actually sticks.
      try{localStorage.removeItem("syncDismissed");}catch(e){}
      // Also clear social-marketing localStorage so the social grid
      // resets cleanly. Posts list + seeded flag both go — next visit
      // to Social Marketing re-seeds the demo posts via SEED_SOCIAL_
      // POSTS_FACTORY. Connected-accounts mock state stays untouched.
      try{
        localStorage.removeItem("velocity:social-posts");
        localStorage.removeItem("velocity:social-posts-seeded");
        localStorage.removeItem("velocity:inbox-last-opened");
      }catch(e){}
      // Response shape: { mode: "restore"|"reclone", counts: {contacts,activities,leads[,people]} }
      // Legacy callers expected counts directly on the response root —
      // tolerate both shapes for safety.
      const c=(r&&r.counts)?r.counts:r;
      const verb=(r&&r.mode==="restore")?"Restored":"Reset complete —";
      setToast(`${verb} ${c.contacts||0} contacts, ${c.activities||0} activities, ${c.leads||0} leads`);
      setTimeout(()=>setToast(null),3500);
      await fetchContactsFromApi();
      // Re-hydrate the dismissed cache from the (now-empty) server so the
      // in-memory Set in ContactsPage matches reality without requiring a
      // page reload. fetchContactsFromApi triggers a velocity:active-agent-
      // changed event flow that ContactsPage listens for to refresh
      // dismissed via hydrateDismissedFromApi.
      window.dispatchEvent(new CustomEvent("velocity:dismissed-cleared"));
    }catch(e){
      const msg=e&&e.body&&e.body.message?e.body.message:(e.message||"Reset failed");
      window.alert(msg);
    }
  };
  const nav=<div className="top-nav"><div className="tn-logo"><img src="gabriels_logowhite.png" alt="Gabriels Digital Marketing Suite" style={{height:38}}/></div><div className="tn-center">{TN.map(n=>{const isC=n==="Contacts";const isM=n==="Marketing";const isA=n==="Account";const isHelp=n==="Help";
// Help nav item is special: clicking summons the floating help FAB
// (purple "?" bottom-right). The FAB is the user's persistent quick-
// access — they can hover it for a close button, or click to run the
// dashboard tour. data-tour="help-nav" lets the FAB animate to/from
// this nav item position so the relationship is obvious.
return<div key={n} className="tn-wrap" onMouseEnter={()=>setHv(n)} onMouseLeave={()=>setHv(null)}><div className="tn-item" data-tour={isHelp?"help-nav":undefined} onClick={()=>{
  if(isA)return;
  if(isHelp){
    // Show the FAB. If we're not on the Dashboard, navigate there
    // first so the FAB's tour target (the dashboard widgets) exists.
    if(tn!=="Dashboard"){ setTn("Dashboard"); setDc(null); }
    if(window.VelocityHelp && typeof window.VelocityHelp.showFab === "function"){
      setTimeout(()=>window.VelocityHelp.showFab({source:"nav"}), tn!=="Dashboard"?300:0);
    }
    return;
  }
  if(n==="Websites"){
    // The Websites product is a separate codebase that will be
    // integrated as its own surface later. For now we serve the
    // /website static demo on port 8001 and pop it in a new tab so
    // testers can click into it without leaving the CRM. This URL
    // will be swapped for the real product link when integration
    // lands — see project plan.
    window.open("http://localhost:8001/affinity_listings.html","_blank","noopener,noreferrer");
    return;
  }
  setTn(n);setDc(null);
  // Default landing for each top-level. Contacts lands on the full
  // contacts list; Marketing lands on Social Media (the only built
  // surface — Campaigns is "coming soon"). Submenu items override
  // these defaults below.
  if(isC){
    setCp("contacts");
    // Parent-click semantics: "show me everything". If the agent was
    // previously on Active Clients (or any narrower submenu view),
    // clear the per-axis filters so they actually see all contacts.
    // ContactsPage listens for this and resets status/type/tag/source
    // axes only if they're set — manual mid-filter selections stay
    // untouched in normal flows.
    requestAnimationFrame(()=>window.dispatchEvent(new CustomEvent("velocity:clear-active-filter")));
  }
  else if(isM)setCp("social");
}}>{n}</div>{isC&&hv==="Contacts"&&<div className="tn-dd">{CONTACTS_NAV.map(p2=><div key={p2.key} className={"tn-dd-item"+(cp===p2.key?" active":"")} onClick={()=>{
  setCp(p2.key);setTn("Contacts");setHv(null);setDc(null);
  // Active Clients = contacts list with the working-pipeline status
  // filter applied. Dispatched as an event so ContactsPage applies it
  // without us reaching into its internal filter state from here.
  if(p2.key==="active"){
    requestAnimationFrame(()=>window.dispatchEvent(new CustomEvent("velocity:apply-active-filter")));
  }
}}><Ic name={p2.icon} size={15}/> {p2.label}</div>)}</div>}{isM&&hv==="Marketing"&&<div className="tn-dd">{MARKETING_NAV.map(p2=><div key={p2.key} className={"tn-dd-item"+(cp===p2.key?" active":"")+(p2.comingSoon?" coming-soon":"")} onClick={()=>{
  // Coming-soon items are non-interactive — the parent shows a "Soon"
  // badge so agents see what's on the roadmap without false hope.
  if(p2.comingSoon)return;
  setCp(p2.key);setTn("Marketing");setHv(null);setDc(null);
}}><Ic name={p2.icon} size={15}/> {p2.label}{p2.comingSoon&&<span style={{marginLeft:"auto",fontSize:9,fontWeight:700,color:"#5a52e0",background:"rgba(90,82,224,.12)",border:"1px solid rgba(90,82,224,.3)",borderRadius:3,padding:"1px 6px",letterSpacing:".4px"}}>SOON</span>}</div>)}</div>}{isA&&hv==="Account"&&<div className="tn-dd">{ACCOUNT_NAV.map(p2=><div key={p2.key} className="tn-dd-item" onClick={()=>{setHv(null);if(p2.key==="users")setUsersModalOpen(true);else if(p2.key==="reset")handleResetDemoData();}}><Ic name={p2.icon} size={15}/> {p2.label}</div>)}</div>}</div>;})}</div>{/* Live online-clients indicator — sits just left of the avatar.
    The avatar wrap below is intentionally narrowed to ~90px so the
    avatar-menu hover doesn't eat the indicator's own hover/click. */}
<div style={{position:"absolute",right:98,top:"50%",transform:"translateY(-50%)",height:48,display:"flex",alignItems:"center",zIndex:5}}>
  <OnlineNavIndicator contacts={contacts} onClick={()=>{
    setTn("Contacts");
    setCp("contacts");
    setDc(null);
    requestAnimationFrame(()=>window.dispatchEvent(new CustomEvent("velocity:set-online-filter",{detail:{on:true}})));
  }}/>
</div>
<div className="tn-user-wrap" onMouseEnter={openUserMenu} onMouseLeave={closeUserMenuSoon} style={{position:"absolute",right:0,top:"50%",transform:"translateY(-50%)",height:48,width:90,display:"flex",alignItems:"center",justifyContent:"flex-end",paddingRight:38}}><div className="tn-user" style={{position:"relative",right:0,top:0,transform:"none"}} onClick={()=>setUserMenu(p=>!p)}><svg width="48" height="48" viewBox="0 0 48 48" style={{position:"absolute",inset:0,pointerEvents:"none"}}><circle cx="24" cy="24" r="23" fill="none" stroke="#fff" strokeOpacity="0.25" strokeWidth="2" vectorEffect="non-scaling-stroke"/></svg>{avatarInitials}{emailLoading&&<span className="tn-user-orbit"/>}{emailUser&&!emailLoading&&<span className={"tn-user-dot"+(dotLeaving?" tn-user-dot-leaving":"")} style={emailWarning?{background:"#f59e0b",boxShadow:"0 0 6px rgba(245,158,11,.7)"}:undefined}/>}</div>{userMenu&&<div style={{position:"absolute",right:38,top:"calc(50% + 30px)",zIndex:200}}><div className="tn-dd" style={{position:"relative",right:0,left:"auto",minWidth:0,width:"max-content",top:0,padding:0,borderRadius:6}}>{emailUser?[<Tip key="s" text={emailUser.username||""} pos="top" delay={500} gap={24} portal={true} anchorRef={connectedIconRef} wrapStyle={{display:"block"}} tipStyle={{background:"#262626",border:"1px solid #404040",color:"#e5e5e5",padding:"7px 14px",boxShadow:"0 4px 12px rgba(0,0,0,.5)"}} arrowBg="#262626" arrowBorder="#404040"><div className="tn-dd-item" style={{color:emailWarning?"#f59e0b":"#F4BD58",cursor:"pointer",width:"100%",borderTopLeftRadius:6,borderTopRightRadius:6}}><span ref={connectedIconRef} style={{display:"inline-flex",alignItems:"center"}}>{providerIc}</span>Connected</div></Tip>,emailWarning&&<div key="w" className="tn-dd-item" style={{fontSize:10,color:"#f59e0b",cursor:"default",padding:"4px 18px",lineHeight:1.4,whiteSpace:"normal"}}>{emailWarning}</div>,<div key="d" className="tn-dd-item" style={{borderBottomLeftRadius:6,borderBottomRightRadius:6}} onClick={handleLogout}><Ic name="LogOut" size={15}/>Logout</div>]:[<div key="gmail" className="tn-dd-item" style={{borderTopLeftRadius:6,borderTopRightRadius:6}} onClick={()=>{setUserMenu(false);connectProvider("gmail");}}>{GMAIL_IC}{emailLoading?"Connecting...":"Google"}</div>,<div key="m365" className="tn-dd-item" style={{borderBottomLeftRadius:6,borderBottomRightRadius:6}} onClick={()=>{setUserMenu(false);connectProvider("microsoft365");}}>{M365_IC}{emailLoading?"Connecting...":"Microsoft 365"}</div>]}</div></div>}</div></div>;
  const pageTitle=tn==="Dashboard"?"Dashboard":((tn==="Contacts"||tn==="Marketing")?pt:tn);
  const showPtb=tn==="Dashboard"||tn==="Contacts"||tn==="Marketing";
  // Detail page renders as an overlay on top of the originating list/dashboard
  // page. The list page stays mounted underneath, so its scroll position,
  // filters, sort, FLIP refs, and any other view state survive untouched.
  // Back navigation just unmounts the overlay — no remount or state restore
  // needed. This mirrors how production CRMs (Salesforce, Follow Up Boss,
  // KvCORE) preserve list state when drilling into a record. NOTE: in a real
  // deployment this should be a proper React Router route (`/contacts/:id`)
  // with URL-based state — see CLAUDE.md for the production migration path.
  // Compact relative time string ("just now", "2m ago", "1h ago", "3d ago")
  // for the calendar sync indicator. Pure function, safe to inline-compute
  // on every render — input is a Date or null.
  const fmtRelative=(d)=>{if(!d)return"never";const ms=Date.now()-d.getTime();const s=Math.round(ms/1000);if(s<5)return"just now";if(s<60)return s+"s ago";const m=Math.round(s/60);if(m<60)return m+"m ago";const h=Math.round(m/60);if(h<24)return h+"h ago";return Math.round(h/24)+"d ago";};
  return<div style={{display:"flex",flexDirection:"column",height:"100vh",overflow:"hidden"}}>{nav}{showPtb&&!dc&&<div className="ptb"><h1>{pageTitle}</h1><div style={{display:"flex",alignItems:"center",gap:18}}><span style={{fontSize:12,color:"rgba(255,255,255,.55)"}}>{new Date().toLocaleDateString("en-US",{weekday:"long",year:"numeric",month:"long",day:"numeric"})}</span></div></div>}{showConnectModal&&<ConnectProviderModal onClose={closeConnectModal} connectProvider={connectProvider} onIntentionalConnect={()=>{if(contactsConnectIntentRef.current)contactsConnectIntentRef.current();}}/>}<div style={{flex:1,position:"relative",display:"flex",flexDirection:"column",minHeight:0}}><div style={{flex:1,overflow:"auto",overflowAnchor:"none",display:"flex",flexDirection:"column",minHeight:0,visibility:dc?"hidden":"visible"}}>{/* ContactsPage is ALWAYS mounted whenever an email provider is connected,
    even if the user is on Dashboard or has the detail overlay open. Reason:
    the auto-push debounce + auto-pull interval effects live inside this
    component, and historically only fired when the user was actively on
    the Contacts tab. Editing a contact via the detail page (opened from
    Dashboard / Recent / etc.) silently dropped the push because ContactsPage
    wasn't mounted to observe the contacts-state change. Hidden via display:
    none when not active so its UI doesn't render but its effects keep
    running. When emailUser is null we still render it so persona-change
    hydration runs as soon as a provider is connected. */}
<div style={{display:(tn==="Contacts"&&(cp==="contacts"||cp==="active"))?"flex":"none",flex:1,flexDirection:"column",minHeight:0,width:"100%"}}><ContactsPage contacts={contacts} setContacts={setContacts} tags={tags} setTags={setTags} sources={sources} setSources={setSources} types={types} setTypes={setTypes} onViewContact={(c,personId)=>{scrollToPersonRef.current=personId||null;setDc(c);}} filteredRef={filteredRef} onLogActivity={logActivity} onContactCreated={logContactCreated} activities={activities} onDeleteContact={deleteContactCascade} onPersonTransfer={transferPlannedActivities} onContactAction={handleContactAction} emailUser={emailUser} connectProvider={connectProvider} disconnectProvider={disconnectProvider} openConnectModal={openConnectModal} contactsConnectIntentRef={contactsConnectIntentRef}/></div>
{tn==="Dashboard"?<DashboardPage contacts={contacts} setContacts={setContacts} activities={activities} setActivities={setActivities} tags={tags} sources={sources} types={types} leads={leads} setLeads={setLeads} inbox={inbox} setInbox={setInbox} glowIds={glowIds} viewReset={viewReset} onViewContact={(c,personId,tab)=>{scrollToPersonRef.current=personId||null;setInitialDetailTab(tab||null);setDc(c);}} onLogActivity={logActivity} onContactCreated={logContactCreated} onUpdateContactTags={updateContactTags} onUpdateContactTypes={updateContactTypes} onAddTag={addTag} onDeleteTag={deleteTag} onEditContact={applyContactUpdate} onDeleteContact={deleteContactCascade} onContactAction={handleContactAction} onChangeStatus={changeContactStatus} onToast={(m,d)=>{setToast(m);setTimeout(()=>setToast(null),d||2500);}}/>:tn==="Contacts"&&(cp==="contacts"||cp==="active")?null:tn==="Marketing"&&cp==="social"?<SocialMarketingPage
  /* In production this list will be the agent's EXCLUSIVE listings
     (a small subset of the MLS feed they hold the listing agreement
     for), pulled from the listings service filtered by agent_id /
     org_id. For the demo we pass the full LISTING_DATA seed since
     it's small and all listings are notionally the agent's. */
  listings={typeof LISTING_DATA!=="undefined"?LISTING_DATA:[]}
  agent={activeAgent}
  setToast={(m,d)=>{setToast(m);setTimeout(()=>setToast(null),d||2500);}}/>:tn==="Contacts"&&cp==="inbox"&&typeof InboxPage==="function"?<InboxPage contacts={contacts} activities={activities} inbox={inbox} setInbox={setInbox} onViewContact={(c,personId,tab)=>{setInitialDetailTab(tab||null);setDc(c);}} setActivities={setActivities} onLogActivity={logActivity} emailUser={emailUser}/>:tn==="Contacts"&&cp==="calendar"&&typeof CalendarPage==="function"?<CalendarPage contacts={contacts} activities={activities} onViewContact={(c)=>setDc(c)}/>:(tn==="Contacts"||tn==="Marketing")?<div style={{padding:40,textAlign:"center",color:TXTSUB}}>{pt} — coming soon</div>:<div style={{padding:40,textAlign:"center",color:TXTSUB}}>{tn}</div>}</div>{dc&&<div style={{position:"absolute",inset:0,background:"#fff",display:"flex",flexDirection:"column",zIndex:10}}><DetailPage contact={dc} scrollToPersonRef={scrollToPersonRef} initialTab={initialDetailTab} tags={tags} onAddTag={addTag} onBack={()=>{setInitialDetailTab(null);setDc(null);}} onSave={u=>{setContacts(p=>p.map(c=>c.id===u.id?u:c));setDc(u);}} contacts={filteredRef.current} allContacts={contacts} onNavigate={c=>setDc(c)} activities={activities} gCalOrphans={gCalOrphans} onLogActivity={logActivity} onDeleteActivity={deleteActivity} onDeleteOrphan={deleteGCalOrphan} onDeleteContact={()=>{deleteContactCascade(dc.id);setDc(null);setToast("Contact deleted");}} onContactAction={r=>{handleContactAction(r);}} emailUser={emailUser} connectProvider={connectProvider} disconnectProvider={disconnectProvider} openConnectModal={openConnectModal}/></div>}</div>{!activeAgent&&!adminMode&&typeof InviteGate==="function"&&<InviteGate/>}{usersModalOpen&&typeof UsersModal==="function"&&<UsersModal onClose={()=>setUsersModalOpen(false)}/>}{typeof ApiTestPanel==="function"&&<ApiTestPanel/>}{/* App-level chat panel — rendered here so it persists across navigation
   (Dashboard ↔ Contacts ↔ contact detail). Minimized state collapses
   it to a small floating bubble bottom-right; click to re-expand. */}
{activeChat&&!activeChat.minimized&&typeof ListingChatPanel==="function"&&
  <ListingChatPanel
    listing={activeChat.listing}
    contact={activeChat.contact}
    account={activeChat.account}
    onClose={closeChat}
    onMinimize={minimizeChat}/>}
{activeChat&&activeChat.minimized&&typeof ChatBubble==="function"&&
  <ChatBubble
    contact={activeChat.contact}
    listing={activeChat.listing}
    onExpand={expandChat}
    onClose={closeChat}/>}
{toast&&<Toast msg={toast} onDone={()=>setToast(null)}/>}{conflictOpen&&conflictOpen.orphan&&<GoogleEventViewer event={conflictOpen.activity} onClose={()=>setConflictOpen(null)}/>}{conflictOpen&&!conflictOpen.orphan&&(()=>{const a=conflictOpen.activity;const c=contactsRef.current?.find(x=>x.id===a.cid);const actionKey={Call:"call",Tour:"tour",Meeting:"meeting",Text:"sms",Task:"task"}[a.t];if(!actionKey||!c)return null;return<ActivityModalShared contact={c} action={actionKey} existing={a} zIndex={1200} onClose={()=>setConflictOpen(null)} onLog={(rec)=>{logActivity(rec);setConflictOpen(null);}}/>;})()}
{/* App-level EmailReader + EmailComposer — driven by email-toast clicks
    so the inbox can be read from any page without navigating away. Pulls
    the matching contact (by email) for reply attribution; falls back to
    a stub if the contact isn't in the CRM. */}
{toastEmail&&typeof window.EmailReader==="function"&&(()=>{
  const target=(toastEmail.contactEmail||"").toLowerCase().trim();
  const c=contacts.find(x=>(x.email||"").toLowerCase()===target
    ||(x.people||[]).some(p=>(p.email||"").toLowerCase()===target))
    ||{name:toastEmail.contactName||toastEmail.contactEmail,email:toastEmail.contactEmail};
  return<window.EmailReader email={toastEmail} contact={c} emailUser={emailUser?emailProvider.providerLabel():null} onClose={()=>setToastEmail(null)} onReply={({to,subject,origBody,origIsHtml,origFrom,origDate})=>{setToastReply({contact:c,to,subject,origBody,origIsHtml,origFrom,origDate,sourceItem:toastEmail});setToastEmail(null);}}/>;
})()}
{toastReply&&typeof window.EmailComposer==="function"&&<window.EmailComposer contact={toastReply.contact} replyTo={toastReply.to||toastReply.contact.email||""} replySubject={toastReply.subject||""} origBody={toastReply.origBody||toastReply.sourceItem?.snippet||""} origIsHtml={toastReply.origIsHtml||false} origFrom={toastReply.origFrom||toastReply.sourceItem?.contactName||""} origDate={toastReply.origDate||toastReply.sourceItem?.dt||""} emailUser={emailUser} onClose={()=>setToastReply(null)} onLog={rec=>{logActivity(rec);setToastReply(null);}}/>}</div>;
}

// ── Listings boot gate ───────────────────────────────────────────────
// crm/js/data.js exposes window.LISTINGS_READY, a promise that resolves
// once the boot-time GET /listings call against the CRM API either
// succeeds (LISTING_DATA replaced with live API data) or falls back to
// the JS const seed. We block the initial React mount on it so the very
// first render already sees a populated LISTING_DATA — no flash-of-empty,
// no race between components that read window.LISTING_DATA and the
// async fetch that populates it. Resolves in a few hundred ms when the
// API is up; falls through to the seed almost instantly when it isn't.
(async function mountWhenListingsReady(){
  // Loading splash shown while LISTINGS_READY resolves. Inline so it can't
  // race with React itself. Kept deliberately minimal.
  const root=document.getElementById("root");
  if(root){
    root.innerHTML='<div style="display:flex;align-items:center;justify-content:center;height:100vh;font-family:\'Open Sans\',sans-serif;color:#94a3b8;font-size:13px"><div style="display:flex;flex-direction:column;align-items:center;gap:12px"><div style="width:28px;height:28px;border:3px solid #e2e8f0;border-top-color:#5a52e0;border-radius:50%;animation:vel-spin .8s linear infinite"></div><div>Loading listings…</div></div><style>@keyframes vel-spin{to{transform:rotate(360deg)}}</style></div>';
  }
  try{
    // 5s hard ceiling so we never block forever if the API hangs without
    // responding. After timeout the seed fallback is already in place,
    // so the CRM still works — just with the JS const data.
    await Promise.race([
      window.LISTINGS_READY||Promise.resolve(),
      new Promise(res=>setTimeout(res,5000)),
    ]);
  }catch(e){
    console.warn("[app.jsx] LISTINGS_READY rejected — proceeding with seed:",e);
  }
  ReactDOM.render(<App/>,document.getElementById("root"));
})();
