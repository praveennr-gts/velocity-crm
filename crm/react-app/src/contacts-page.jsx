// @ts-nocheck
import React, { useState, useEffect, useMemo, useRef } from 'react';
// ── useUnreadCount(email) ─────────────────────────────────────────────────
// Subscribes to vRealtime (the in-memory unread-message tracker fed by
// SSE events). Returns the number of distinct listings this contact has
// unread visitor messages on, and re-renders the calling component when
// it changes. Used to drive the red dot next to the contact's name.
function useUnreadCount(email){
  const initial = (window.vRealtime && window.vRealtime.countUnreadFor(email)) || 0;
  const[n,setN]=useState(initial);
  useEffect(()=>{
    if(!window.vRealtime) return;
    const update=()=>setN(window.vRealtime.countUnreadFor(email));
    update();
    return window.vRealtime.subscribe(update);
  },[email]);
  return n;
}

// ── UnreadDot — small red badge next to a contact's name in the list.
// Renders nothing when count is zero so the row layout doesn't shift.
function UnreadDot({email}){
  const n=useUnreadCount(email);
  if(!n) return null;
  return<span title={n+" unread message"+(n===1?"":"s")} style={{
    display:"inline-flex",alignItems:"center",justifyContent:"center",
    minWidth:18,height:18,padding:"0 5px",borderRadius:9,
    background:"#ef4444",color:"#fff",fontSize:10,fontWeight:700,
    flexShrink:0,boxShadow:"0 0 0 2px #fff"
  }}>{n>9?"9+":n}</span>;
}

// ── usePresence(email) ───────────────────────────────────────────────
// Subscribes to vRealtime presence state. Returns:
//   { state:'online'|'offline', currentListingId, since } | null
// Components use this to render the green-dot + "Viewing X" sub-line.
function usePresence(email){
  const initial=(window.vRealtime && window.vRealtime.getPresence(email))||null;
  const[p,setP]=useState(initial);
  useEffect(()=>{
    if(!window.vRealtime) return;
    const update=()=>setP(window.vRealtime.getPresence(email));
    update();
    return window.vRealtime.subscribe(update);
  },[email]);
  return p;
}

// ── useOnlineCount — total visitors currently marked online ──────────
// Subscribes to vRealtime and re-renders the calling component whenever
// presence state changes. Used by the OnlineFilterButton to drive its
// 3-state visual + by the top-nav indicator (added separately) to show
// an ambient count.
function useOnlineCount(){
  const get=()=>{
    if(!window.vRealtime||!window.vRealtime.snapshot)return 0;
    const s=window.vRealtime.snapshot();
    let n=0;
    for(const k in (s.presence||{})) if(s.presence[k]&&s.presence[k].state==="online") n+=1;
    return n;
  };
  const[n,setN]=useState(get);
  useEffect(()=>{
    if(!window.vRealtime)return;
    const update=()=>setN(get());
    update();
    return window.vRealtime.subscribe(update);
  },[]);
  return n;
}

// ── OnlineFilterButton — three-state toolbar toggle ──────────────────
// • Inactive (no one online) → dim icon, no dot, no-op on click
// • Active (≥1 online, filter off) → normal icon + green dot in corner
// • Selected (filter engaged) → green button background, white people
//   icon + white dot inside; click clears the filter
//
// The component receives the current filter state + setter from the
// parent so multiple instances (one per view-mode toolbar) stay in sync.
function OnlineFilterButton({active, onToggle}){
  const n=useOnlineCount();
  const state=active?"selected":(n>0?"active":"inactive");
  // Closed-bottom user glyph — same path as the 'Created' icon in
  // icons.jsx for visual consistency.
  const UserIcon=({color})=>(
    <svg width="15" height="15" viewBox="0 0 24 24" fill={color} style={{display:"block"}}>
      <path d="M12 12c2.7 0 4.8-2.1 4.8-4.8S14.7 2.4 12 2.4 7.2 4.5 7.2 7.2 9.3 12 12 12zm0 2.4c-3.2 0-9.6 1.6-9.6 4.8v2.4h19.2v-2.4c0-3.2-6.4-4.8-9.6-4.8z"/>
    </svg>
  );
  const tooltip = state==="inactive" ? "No Clients Are Currently Online"
                : state==="active"   ? n+" "+(n===1?"client":"clients")+" online — click to filter"
                : "Showing online clients only — click to clear";
  // Match the .vbtn / .vbtn-add toolbar button shape. Background is
  // explicit per state so the green icon pops against white.
  const cls = state==="selected" ? "vbtn on vbtn-add" : "vbtn";
  const inlineStyle =
      state==="inactive" ? {cursor:"default"}
    // Active: white bg makes the green icon stand out clearly.
    : state==="active"   ? {background:"#fff",borderColor:"#d4d4e8"}
    // Selected: solid green bg + white icon, no border (matches Add Contact).
    : /* selected */       {background:"#22c55e",borderColor:"#22c55e"};
  // Color encodes presence: gray when no one's online, green when ≥1
  // is online, white when the filter is engaged.
  const iconColor = state==="inactive" ? "#cbd5e1"
                  : state==="active"   ? "#22c55e"
                  : /* selected */       "#fff";
  const click = ()=>{
    if(state==="inactive") return;
    onToggle();
  };
  return<Tip text={tooltip} pos="top">
    <button className={cls} onClick={click} style={inlineStyle}>
      <UserIcon color={iconColor}/>
    </button>
  </Tip>;
}

// ── PresenceDot — green dot when the contact's visitor is online.
// Renders as an absolutely-positioned overlay anchored to the bottom-right
// of its parent (the avatar). The parent MUST be position:relative; every
// current call site wraps an avatar in a relative container.
// Tooltip shows "Viewing 159 Jennings Rd" if currentListingId is known.
// Resolves the listing address via window.LISTING_DATA so the dot stays
// informative even before the agent navigates anywhere.
function PresenceDot({email,noBorder,inset,size}){
  const p=usePresence(email);
  if(!p || p.state!=="online") return null;
  let title="Online";
  if(p.currentListingId && window.LISTING_DATA){
    const m=window.LISTING_DATA.find(l=>l.id===p.currentListingId);
    if(m) title="Viewing "+m.addr;
  }
  // The 2px ring matches the surrounding background so the dot reads as a
  // sticker on the avatar. `noBorder` strips the ring for dark surfaces
  // (e.g. the detail-page hero), keeping the soft glow so the dot still
  // feels alive. `inset` nudges the dot inward from the corner — useful
  // on larger circular avatars where the square corner sits outside the
  // circle's perimeter (geometry: at 45° the circle edge is ~14.6% of D
  // from the corner, so a 46x46 avatar needs ~2px to land on the edge).
  // `size` overrides the dot diameter — use ~25-30% of the avatar diameter
  // (default 10 reads at 34-36 avatars; pass 8 for 30, 12 for 46).
  const shadow = noBorder
    ? "0 0 6px rgba(34,197,94,.6)"
    : "0 0 0 2px #fff, 0 0 6px rgba(34,197,94,.6)";
  const off=inset||0;
  const sz=size||10;
  return<span title={title} style={{
    position:"absolute",bottom:off,right:off,
    width:sz,height:sz,borderRadius:"50%",
    background:"#22c55e",boxShadow:shadow,
    pointerEvents:"none"
  }}/>;
}

// ContactForm moved to js/contact-form.jsx

// ── Single source of truth for syncable contact fields ─────────────────
//
// Every code path that reads, writes, compares, or detects-change on
// contact fields for sync purposes pulls its field list from SYNC_FIELDS.
// Adding a new sync field to the CRM is a one-line change here, plus
// matching Google/Microsoft mapper updates in gmail.js / outlook.js (those
// stay hand-written because they translate to provider-specific API shapes
// like Google's structured `addresses[0].streetAddress`).
//
// Drift between any of the consumers below was the root cause of multiple
// bugs (auto-push snapshot missing fields → silent push skips, mkC's
// positional args dropping fields → stranded data on import). Centralizing
// here prevents that whole class of bug.
//
// Consumers (must stay aligned with this list):
//   1. flattenPeopleForPush  — CRM contact → wire shape (top-level + sub-people)
//   2. runTwoWaySync         — fieldsToCheck for the three-way merge
//   3. The auto-push snapshot — per-contact diff signature for the debounce effect
//   4. The createContact / updateContact payloads sent to emailProvider
//
// "Identity" fields (name/email/phone) MUST be present here; the merge
// logic uses them as the same primitives it uses for matching. Adding a
// non-identity field is the more common case (address parts, birthday, etc).
const SYNC_FIELDS=[
  "name","email",
  "phone1","phone1Type","phone2","phone2Type",
  "company","title",
  "address","city","state","zip","country",
  "birthday",
  "social","socialType",
];

function GridView({contacts,onViewContact,activities,sel,togSel}){return<div style={{display:"grid",gridTemplateColumns:"repeat(auto-fill,minmax(260px,1fr))",gap:14,padding:"0 24px 24px"}}>{contacts.map(c=>{const isCo=c.displayAs==="company"&&c.company;const dispName=isCo?c.company:c.name;const dispSub=isCo?c.name:c.email;const ini=dispName?dispName.split(" ").map(w=>w[0]).join("").slice(0,2):"?";const sc=sColor(c.status);const la=getLastAction(c.id,activities);const isSel=sel&&sel.has(c.id);return<div key={c.id} className="grid-card" onClick={()=>onViewContact(c)} style={isSel?{outline:"2px solid #5a52e0",outlineOffset:-2}:{}}><div className="gc-top"><div className={"sel-av"+(isSel?" sel-on":"")} onClick={e=>{e.stopPropagation();togSel&&togSel(c.id);}} style={{position:"relative",width:36,height:36,flexShrink:0,cursor:"pointer"}}><div className="gc-av" style={{width:36,height:36}}>{ini}</div><div className="sel-chk" style={{position:"absolute",inset:0,borderRadius:"50%",background:"#5a52e0",display:"flex",alignItems:"center",justifyContent:"center"}}><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12"/></svg></div><PresenceDot email={c.email}/></div><div style={{flex:1,minWidth:0}}><div className="gc-name">{dispName}</div><div className="gc-email">{dispSub}</div></div></div><div className="gc-row">{c.phone1?<PhI type={c.phone1Type}/>:null}{c.phone1}</div><div className="gc-row" style={{gap:8}}><span style={{display:"flex",alignItems:"center",gap:4}}><SDot status={c.status} size={8}/><span style={{fontSize:10.5,fontWeight:600}}>{c.status||"——"}</span></span><span style={{color:"#cbd5e1"}}>·</span><span style={{fontSize:11}}>{c.source}</span></div>{c.types.length>0&&<div className="gc-tags">{c.types.map(t=><span key={t} className="gc-tag">{t}</span>)}</div>}<div className="gc-score-bar"><div className="gc-score-fill" style={{width:c.score+"%",background:sc}}/></div><div className="gc-footer"><span style={{fontSize:10,color:TXTSUB}}>Score: {c.score}</span><span style={{fontSize:10,color:TXTSUB}}>{la?<span style={{display:"inline-flex",alignItems:"center",gap:3}}><ActIc type={la.t} size={10} style={{color:TXTSUB}}/>{la.sub} · {fmtD(la.d)}</span>:fmtD(c.lastContact)}</span></div></div>})}{contacts.length===0&&<div style={{gridColumn:"1/-1",textAlign:"center",padding:60,color:TXTSUB}}>No contacts found</div>}</div>;}

function ContactsPage({contacts,setContacts,tags,setTags,sources,setSources,types,setTypes,onViewContact,filteredRef,onLogActivity,onContactCreated,activities,onDeleteContact,onPersonTransfer,emailUser,connectProvider,disconnectProvider,setToast,onContactAction,openConnectModal,contactsConnectIntentRef}){
const[search,setSearch]=useState("");const[fS,setFS]=useState([]);const[fT,setFT]=useState([]);const[fTg,setFTg]=useState([]);const[fSo,setFSo]=useState([]);const[modal,setModal]=useState(null);const[modalAnchorTop,setModalAnchorTop]=useState(null);const[cfManage,setCfManage]=useState(null);const[deleteContactTarget,setDeleteContactTarget]=useState(null);const[page,setPage]=useState(1);const[vm,setVm]=useState("list");const[sk,setSk]=useState("name");const[sd2,setSd2]=useState("asc");const[syncList,setSyncList]=useState([]);const[showImp,setShowImp]=useState(false);const[actModal,setActModal]=useState(null);const[sel,setSel]=useState(new Set());const[peopleOpen,setPeopleOpen]=useState(null);const peopleRef=useRef(null);const[subNameW,setSubNameW]=useState(188);
const[syncLoading,setSyncLoading]=useState(false);const[syncNextPage,setSyncNextPage]=useState(null);const[syncTotal,setSyncTotal]=useState(0);
// ── Dismissed set: backend-backed, localStorage-cached ──────────────────
// The dismissed-provider-contacts table is the source of truth (so a tester
// dismissing on laptop carries over to phone, and so the data survives a
// browser cache wipe). localStorage is a write-through cache for instant UI
// response and offline resilience. The in-memory Set is what the sync code
// reads against on every pull — kept hot for O(1) `has()` checks.
//
// Mutations (addDismissed / removeDismissed) update all three layers:
// in-memory Set, localStorage cache, API POST/DELETE (fire-and-forget). On
// boot and persona change, hydrateDismissedFromApi() refetches the canonical
// set from the server and reconciles any local-only entries via bulk push.
const dismissedIdsRef=React.useRef(()=>{try{const stored=localStorage.getItem("syncDismissed");return stored?new Set(JSON.parse(stored)):new Set();}catch(e){return new Set();}});
const getDismissed=()=>{if(typeof dismissedIdsRef.current==="function")dismissedIdsRef.current=dismissedIdsRef.current();return dismissedIdsRef.current;};
const persistDismissedCache=(s)=>{try{localStorage.setItem("syncDismissed",JSON.stringify([...s]));}catch(e){}};
const currentProviderName=()=>(window.emailProvider&&window.emailProvider.getProviderName&&window.emailProvider.getProviderName())||null;
const addDismissed=(id)=>{
  const s=getDismissed();s.add(id);persistDismissedCache(s);
  // Fire-and-forget API write. Failure is non-fatal (cache survives on next
  // load and a future hydrate will reconcile). We log but don't surface.
  const provider=currentProviderName();
  // Diagnostic trace gated on a flag — set window.__velocityDebugDismissed=true
  // in DevTools to re-enable the per-call stack trace. Default off so normal
  // user activity doesn't fill the console with red error-styled stacks (each
  // import / dismiss / merge fired one). The window.__velocityDismissed()
  // inspector remains always available for snapshot debugging.
  if(window.__velocityDebugDismissed){
    console.log("[velocity:dismissed] addDismissed",id,"provider=",provider,"stack:",new Error().stack);
  }
  if(provider&&window.vApi&&window.vApi.addDismissed){
    window.vApi.addDismissed(provider,id).catch(e=>console.warn("[velocity:dismissed] API add failed:",e.message||e));
  }
};
const removeDismissed=(id)=>{
  const s=getDismissed();s.delete(id);persistDismissedCache(s);
  const provider=currentProviderName();
  if(provider&&window.vApi&&window.vApi.removeDismissed){
    window.vApi.removeDismissed(provider,id).catch(e=>console.warn("[dismissed] API remove failed:",e.message||e));
  }
};
// Hydrate the in-memory Set from the API on boot / persona change.
// SERVER IS THE SOURCE OF TRUTH. Earlier versions bulk-pushed local-only
// IDs from localStorage up to the server (intended as a pre-backend
// migration aid). That logic leaked dismissals across personas: switching
// agents in the same browser would push the previous agent's dismissed
// IDs into the new agent's server record, and the new agent's Dismissed
// view would show contacts they never dismissed (because their CRM rows
// don't match those provider IDs, so loadDismissed's CRM-match filter
// can't hide them). Trust the server: replace local with server, full
// stop. localStorage is now strictly a read-through cache.
const hydrateDismissedFromApi=async()=>{
  const provider=currentProviderName();
  if(!provider||!window.vApi||!window.vApi.listDismissed)return;
  try{
    const resp=await window.vApi.listDismissed(provider);
    const serverIds=new Set((resp&&resp.data||[]).map(r=>r.providerId));
    console.log("[velocity:dismissed] hydrate fetched",serverIds.size,"ids from server (provider="+provider+"):",[...serverIds]);
    dismissedIdsRef.current=serverIds;
    persistDismissedCache(serverIds);
    setDismissedCount(serverIds.size);
  }catch(e){
    console.warn("[dismissed] hydrate failed; falling back to local cache:",e.message||e);
  }
};
// Clear in-memory + localStorage dismissed cache. Called on logout and
// persona change to prevent the previous session's IDs from leaking into
// the next one before the API hydrate completes.
const clearDismissedCache=()=>{
  console.log("[velocity:dismissed] clearDismissedCache (in-memory + localStorage wiped)");
  dismissedIdsRef.current=new Set();
  try{localStorage.removeItem("syncDismissed");}catch(e){}
  setDismissedCount(0);
  setDismissedContacts([]);
};
// Diagnostic inspector. Run `window.__velocityDismissed()` in DevTools to
// print the three sources of truth (in-memory Set, localStorage cache, server
// table) plus a CRM-match cross-check showing which dismissed entries the
// loadDismissed filter would and wouldn't hide. Use this to confirm whether
// orphaned entries in the Dismissed view are server-side or local-only, and
// whether the CRM-match filter is working.
React.useEffect(()=>{
  window.__velocityDismissed=async()=>{
    const provider=currentProviderName();
    const memSet=getDismissed();
    let localCache=[];
    try{localCache=JSON.parse(localStorage.getItem("syncDismissed")||"[]");}catch(e){}
    let serverIds=[];
    if(provider&&window.vApi&&window.vApi.listDismissed){
      try{const r=await window.vApi.listDismissed(provider);serverIds=(r&&r.data||[]).map(x=>x.providerId);}
      catch(e){console.warn("[velocity:dismissed] inspector: server fetch failed",e);}
    }
    const crmIds=new Set();const crmEmails=new Set();const crmPhones=new Set();
    contactsRef.current.forEach(c=>{
      if(c.syncId)crmIds.add(c.syncId);if(c.resourceName)crmIds.add(c.resourceName);
      if(c.email)crmEmails.add(c.email.toLowerCase());
      if(c.phone1)crmPhones.add(c.phone1.replace(/\D/g,""));
      if(c.phone2)crmPhones.add(c.phone2.replace(/\D/g,""));
      (c.people||[]).forEach(p=>{
        if(p.syncId)crmIds.add(p.syncId);if(p.resourceName)crmIds.add(p.resourceName);
        if(p.email)crmEmails.add(p.email.toLowerCase());
        if(p.phone1)crmPhones.add(p.phone1.replace(/\D/g,""));
        if(p.phone2)crmPhones.add(p.phone2.replace(/\D/g,""));
      });
    });
    console.log("=== Velocity Dismissed Inspector ===");
    console.log("provider:",provider);
    console.log("in-memory Set ("+memSet.size+"):",[...memSet]);
    console.log("localStorage ("+localCache.length+"):",localCache);
    console.log("server table  ("+serverIds.length+"):",serverIds);
    console.log("CRM linkage ids ("+crmIds.size+"): syncId+resourceName from contacts and sub-people");
    const orphaned=serverIds.filter(id=>!crmIds.has(id));
    console.log("server entries with NO CRM linkage match ("+orphaned.length+"):",orphaned);
    console.log("(These are what loadDismissed will display in the Dismissed view, unless email/phone matches.)");
    return{provider,inMemory:[...memSet],localCache,serverIds,crmIds:[...crmIds],orphaned};
  };
  return()=>{delete window.__velocityDismissed;};
},[]);
const allSyncRef=React.useRef([]);
// Tracks sync card IDs the user has already seen during this ContactsPage
// lifetime. Survives SyncBoard mount/unmount on view-switches, so cards
// already rendered once don't re-trigger the slide-in animation when the
// user navigates List → Sync. Genuinely new cards (first sync pull, new
// arrivals after refresh, etc.) are NOT in this set and DO animate in.
const seenSyncIdsRef=React.useRef(new Set());
// Same idea for the Dismissed view. Tracked separately so a card moving
// between views (dismiss, then restore) animates in each destination — its
// presence in the seenSync set doesn't suppress its dismissed-view animation,
// and vice versa. When a card is dismissed we clear it from seenSync (so if
// it ever returns to sync via Restore, it animates back in); when restored
// we clear it from seenDismissed for symmetry.
const seenDismissedIdsRef=React.useRef(new Set());
const contactsRef=React.useRef(contacts);useEffect(()=>{contactsRef.current=contacts;window.__contacts=contacts;window.__syncList=()=>contactsRef.current;window.__seedSync=(n=10)=>{const FN=["Alex","Jordan","Taylor","Morgan","Casey","Riley","Avery","Quinn","Sage","Reese","Drew","Parker"];const LN=["Bennett","Carter","Hayes","Lopez","Reyes","Singh","Nguyen","Parker","Foster","Brooks","Khan","Walsh"];const SRC=["Google","Microsoft 365"];const list=Array.from({length:n},(_,i)=>{const fn=FN[i%FN.length],ln=LN[(i*3)%LN.length];const name=fn+" "+ln;const id="dev_"+i+"_"+(fn+ln).toLowerCase();return{id,resourceName:"people/c"+(100000+i),name,email:fn.toLowerCase()+"."+ln.toLowerCase()+"@example.com",phone:"(555) 010-"+String(1000+i).slice(-4),phone1:"(555) 010-"+String(1000+i).slice(-4),phone1Type:"mobile",phone2:"",phone2Type:"",company:"",title:"",source:SRC[i%2],updatedAt:new Date(Date.now()-i*86400000).toISOString()};});allSyncRef.current=list;setSyncList(list);setSyncTotal(list.length);return list.length+" seeded";};});
// Sync data only exists when a provider is connected. We deliberately do NOT
// auto-seed mock contacts when disconnected — a "Sync Contacts" view full of
// fake data misled testers about how the system actually behaves. The
// __seedSync function is still exposed on window for manual dev use, but the
// app no longer calls it automatically.
// Hydrate the dismissed set from the API whenever the email provider changes
// (initial connect or provider switch). Local cache is the immediate read
// path; this brings us in line with the server-of-record. Also fires on
// persona change so a freshly switched agent sees their own blocklist.
// Also rehydrates after a Reset Demo Data — handler clears the in-memory
// Set immediately so the Dismissed view doesn't show stale entries while
// the (now-empty) server response comes back.
useEffect(()=>{
  // emailUser transitions: null→user (login/connect), user→null (logout/disconnect),
  // user→other-user (persona switch in same browser). In ALL cases, scrub the
  // local cache first — never trust localStorage across these boundaries — then
  // re-hydrate from the server (which is now the only source of truth for
  // dismissed entries). See hydrateDismissedFromApi comment for the cross-
  // persona leakage bug this prevents.
  clearDismissedCache();
  if(emailUser)hydrateDismissedFromApi();
  const onAgentChange=()=>{
    clearDismissedCache();
    if(emailUser)hydrateDismissedFromApi();
  };
  const onDismissedCleared=()=>{
    // Reset Demo Data wiped both server + localStorage. Wipe in-memory too
    // so the UI updates without needing a page reload.
    dismissedIdsRef.current=new Set();
    setDismissedCount(0);
    setDismissedContacts([]);
    seenSyncIdsRef.current=new Set();
    seenDismissedIdsRef.current=new Set();
  };
  window.addEventListener("velocity:active-agent-changed",onAgentChange);
  window.addEventListener("velocity:dismissed-cleared",onDismissedCleared);
  return()=>{
    window.removeEventListener("velocity:active-agent-changed",onAgentChange);
    window.removeEventListener("velocity:dismissed-cleared",onDismissedCleared);
  };
// eslint-disable-next-line react-hooks/exhaustive-deps
},[emailUser]);
// Sync column initial display + Load More chunk size. Bumped from 10 to 50
// after sync slice was verified end-to-end. The provider fetch batch
// (`pageSize: 100` in doSyncContacts) is independent of this and stays as-is
// — that's a network concern, not a display concern. 50 is a comfortable
// scroll length on the average phonebook without being overwhelming.
const RECENT_PAGE_SIZE=50;
const[recentLimit,setRecentLimit]=useState(RECENT_PAGE_SIZE);
const applySyncFilter=(list,limit)=>list.slice().sort((a,b)=>{const da=a.updatedAt?new Date(a.updatedAt).getTime():0;const db=b.updatedAt?new Date(b.updatedAt).getTime():0;return db-da;}).slice(0,limit||recentLimit);
const doSyncContacts=async(pageToken)=>{if(!emailUser)return;try{setSyncLoading(true);const result=await emailProvider.fetchContacts({pageSize:100,pageToken:pageToken||null});const dismissed=getDismissed();const existingEmails=new Set();const existingPhones=new Set();const existingRns=new Set();const existingSyncIds=new Set();contactsRef.current.forEach(c=>{if(c.email)existingEmails.add(c.email.toLowerCase());if(c.phone1)existingPhones.add(c.phone1.replace(/\D/g,""));if(c.phone2)existingPhones.add(c.phone2.replace(/\D/g,""));if(c.resourceName)existingRns.add(c.resourceName);if(c.syncId)existingSyncIds.add(c.syncId);(c.people||[]).forEach(p=>{if(p.email)existingEmails.add(p.email.toLowerCase());if(p.phone1)existingPhones.add(p.phone1.replace(/\D/g,""));if(p.phone2)existingPhones.add(p.phone2.replace(/\D/g,""));if(p.resourceName)existingRns.add(p.resourceName);if(p.syncId)existingSyncIds.add(p.syncId);});});
// NOTE: previous versions of this code "restored" any dismissed id that
// didn't have a matching CRM contact, on the assumption that an unmatched
// dismissal meant the user had deleted the imported record and now wanted
// it back. That broke pure dismissals — if the user just dismissed a
// provider contact without importing, every refresh undid the dismissal.
// The legitimate restore paths are:
//   1) `del()` — explicit delete of a synced CRM contact, which clears its
//      dismissal and pushes the record back into the sync list inline.
//   2) `restoreSync()` — user clicks "Restore" in the Dismissed view.
// So we DO NOT auto-restore here. Dismissals are sticky until one of the
// above clears them.
let fresh=result.contacts.filter(c=>{if(dismissed.has(c.id))return false;if(existingSyncIds.has(c.id))return false;if(c.resourceName&&existingRns.has(c.resourceName))return false;if(c.email&&existingEmails.has(c.email.toLowerCase()))return false;const cPhone=c.phone1||c.phone2||c.phone;if(cPhone&&existingPhones.has(cPhone.replace(/\D/g,"")))return false;return true;});
if(pageToken){const ids=new Set(allSyncRef.current.map(x=>x.id));allSyncRef.current=[...allSyncRef.current,...fresh.filter(c=>!ids.has(c.id))];setSyncList(applySyncFilter(allSyncRef.current));}else{allSyncRef.current=fresh;setSyncList(applySyncFilter(fresh));}setSyncNextPage(result.nextPageToken);setSyncTotal(result.totalPeople||0);}catch(e){console.error("Contact sync error:",e);}finally{setSyncLoading(false);}};

useEffect(()=>{const h=e=>{if(peopleRef.current&&!peopleRef.current.contains(e.target)){const nav=e.target.closest&&e.target.closest('.grp-av');if(!nav)setPeopleOpen(null);}if(mergeRoleRef.current&&!mergeRoleRef.current.contains(e.target))setMergeRoleOpen(false);};document.addEventListener("mousedown",h);return()=>document.removeEventListener("mousedown",h);},[]);
useEffect(()=>{if(!peopleOpen)return;requestAnimationFrame(()=>{const row=document.querySelector('.trow');if(!row)return;const nameCell=row.querySelector('.name-cell');const phoneCell=row.querySelectorAll('td')[2];if(nameCell&&phoneCell){const phoneTxt=phoneCell.querySelector('span');if(phoneTxt){const w=phoneTxt.getBoundingClientRect().left-nameCell.getBoundingClientRect().left-48;if(w>50)setSubNameW(Math.round(w));}}});},[peopleOpen]);
const handleSearchSelect=(contact,result)=>{setSearch(result.matchedName);if(result&&result.matchType==="secondary"&&result.person&&contact.people&&contact.people.length>1){setPeopleOpen({cid:contact.id,mode:"search",personId:result.person.id});}};
const togSel=id=>setSel(p=>{const n=new Set(p);if(n.has(id))n.delete(id);else n.add(id);return n;});
const clearSel=()=>setSel(new Set());
// Bulk status setter. The bulk bar passes the literal "None" sentinel from
// the dropdown when the user picks the no-status row; we map it to "" so
// the data model stays clean (we never store the string "None").
const bulkSetStatus=s=>{const v=s==="None"?"":s;setContacts(p=>p.map(c=>sel.has(c.id)?{...c,status:v,score:snapScore(v,c.score)}:c));clearSel();};
const bulkSetType=t=>{setContacts(p=>p.map(c=>sel.has(c.id)?{...c,types:c.types.includes(t)?c.types:[...c.types,t]}:c));clearSel();};
const bulkSetTag=t=>{setContacts(p=>p.map(c=>sel.has(c.id)?{...c,tags:(c.tags||[]).includes(t)?c.tags:[...(c.tags||[]),t]}:c));clearSel();};
const bulkApplyTags=ts=>{setContacts(p=>p.map(c=>sel.has(c.id)?{...c,tags:[...new Set([...(c.tags||[]),...ts])]}:c));clearSel();};
const bulkReplaceTags=ts=>{setContacts(p=>p.map(c=>sel.has(c.id)?{...c,tags:[...ts]}:c));clearSel();};
// Bulk delete. For any selected contact with sync linkage (syncId on the
// top-level contact OR on any sub-person), clear the dismissed-set entries
// so the contacts return to the sync column on next pull. Without this
// cleanup, bulk-deleted synced contacts leave dangling dismissed entries
// and end up stranded in the Dismissed view forever.
const bulkDel=()=>{
  contacts.forEach(c=>{
    if(!sel.has(c.id))return;
    if(c.syncId)removeDismissed(c.syncId);
    (c.people||[]).forEach(p=>{if(p.syncId)removeDismissed(p.syncId);});
  });
  setDismissedCount(getDismissed().size);
  setContacts(p=>p.filter(c=>!sel.has(c.id)));
  clearSel();
};
const togSort=k=>{if(sk===k)setSd2(d=>d==="asc"?"desc":"asc");else{setSk(k);setSd2(k==="name"?"asc":"desc");}};
// "Online only" filter — toggled by the OnlineFilterButton in the
// toolbar. Independent axis from Status / Types / Tags / Sources so
// the agent can combine "Hot AND online", etc. Cleared when the agent
// clicks the button again or navigates away.
const[onlineFilter,setOnlineFilter]=useState(false);
// Subscribe to vRealtime so changes in presence state cause `fl` to
// re-evaluate (recomputing which contacts are online without a refresh).
const[onlineRev,setOnlineRev]=useState(0);
useEffect(()=>{
  if(!window.vRealtime)return;
  const update=()=>setOnlineRev(r=>r+1);
  return window.vRealtime.subscribe(update);
},[]);
// Cross-page entry: top-nav indicator (added separately) dispatches
// 'velocity:set-online-filter' to engage the filter when the agent
// clicks the global pill from another page.
useEffect(()=>{
  const handler=(e)=>{
    if(e&&e.detail&&typeof e.detail.on==="boolean") setOnlineFilter(e.detail.on);
    else setOnlineFilter(true);
  };
  window.addEventListener("velocity:set-online-filter", handler);
  return ()=>window.removeEventListener("velocity:set-online-filter", handler);
},[]);
// Active Clients entry — the nav's "Active Clients" submenu under
// Contacts dispatches this event to apply the working-pipeline status
// filter (New / Warm / Hot / Cold). Implemented as an event rather
// than a prop so the nav doesn't need to reach into ContactsPage's
// internal filter state. Also clears the other filter axes so the
// agent sees the pure "active clients" view, not a stale combination.
useEffect(()=>{
  const handler=()=>{
    setFS(Array.isArray(ACTIVE_STATUSES)?[...ACTIVE_STATUSES]:[]);
    setFT([]);setFTg([]);setFSo([]);
    setOnlineFilter(false);
    setSearch("");
  };
  window.addEventListener("velocity:apply-active-filter", handler);
  return ()=>window.removeEventListener("velocity:apply-active-filter", handler);
},[]);
// Contacts parent-nav click dispatches this to clear narrower views
// (Active Clients) back to the full contacts list. Only clears axes
// that are currently engaged so an in-flight manual filter the agent
// is mid-applying isn't wiped accidentally.
useEffect(()=>{
  const handler=()=>{
    setFS([]);setFT([]);setFTg([]);setFSo([]);
    setOnlineFilter(false);
    setSearch("");
  };
  window.addEventListener("velocity:clear-active-filter", handler);
  return ()=>window.removeEventListener("velocity:clear-active-filter", handler);
},[]);
const fl=useMemo(()=>{let f2=contacts.filter(c=>{if(search&&search.length>=3){const q=search.toLowerCase();const topMatch=c.name.toLowerCase().includes(q)||(c.company||"").toLowerCase().includes(q);const peopleMatch=(c.people||[]).some(p=>(p.name||"").toLowerCase().includes(q)||(p.company||"").toLowerCase().includes(q));if(!topMatch&&!peopleMatch)return false;}if(fS.length&&!fS.some(s=>s==="None"?!c.status:s===c.status))return false;if(fT.length&&!fT.some(t=>t==="None"?c.types.length===0:c.types.includes(t)))return false;if(fTg.length&&!fTg.some(t=>t==="None"?(c.tags||[]).length===0:(c.tags||[]).includes(t)))return false;if(fSo.length&&!fSo.some(s=>s==="None"?!c.source:c.source===s))return false;if(onlineFilter && window.vRealtime && !window.vRealtime.isOnline(c.email))return false;return true;});return sortC(f2,sk,sd2);},[contacts,search,fS,fT,fTg,fSo,sk,sd2,onlineFilter,onlineRev]);
useEffect(()=>{if(filteredRef)filteredRef.current=fl;},[fl]);useEffect(()=>setPage(1),[search,fS,fT,fTg,fSo,onlineFilter]);
const pg=fl.slice((page-1)*PP,page*PP);
const save=result=>{// Draft import: when the user saves the edit modal on the in-progress draft,
// merge the form result INTO the draft and commit it. The integrator's POST
// happens inside commitDraftImport — see the seam comment above.
if(draftImport&&result.action==="update"&&result.contactId===draftImport.id){const p=result.person||{};const merged={...draftImport,status:result.status!==undefined?result.status:draftImport.status,types:result.types||draftImport.types,groups:result.groups||draftImport.groups,tags:result.tags||draftImport.tags,source:result.source!==undefined?result.source:draftImport.source,displayAs:result.displayAs||draftImport.displayAs,name:p.name||draftImport.name,email:p.email||draftImport.email,phone1:p.phone1||draftImport.phone1,phone1Type:p.phone1Type||draftImport.phone1Type,phone2:p.phone2||draftImport.phone2,phone2Type:p.phone2Type||draftImport.phone2Type,company:p.company||draftImport.company,title:p.title||draftImport.title,birthday:p.birthday||draftImport.birthday,address:p.address||draftImport.address,city:p.city||draftImport.city,state:p.state||draftImport.state,zip:p.zip||draftImport.zip,country:p.country||draftImport.country};if(result.status!==undefined)merged.score=snapScore(result.status,draftImport.score);delete merged._draft;const sid=merged.syncId;addDismissed(sid);setDismissedCount(getDismissed().size);setContacts(prev=>{const existing=sid?prev.findIndex(c=>c.syncId===sid):-1;if(existing>=0){const next=prev.slice();next[existing]=merged;return next;}return [...prev,merged];});allSyncRef.current=allSyncRef.current.filter(c=>c.id!==sid);setSyncList(prev=>prev.filter(c=>c.id!==sid));setDraftImport(null);setModal(null);pendingImportRef.current=null;return;}
if(result.action==="deleteContact"&&result.contactId){
  const victim=contacts.find(c=>c.id===result.contactId);
  const commitDelete=()=>{
    if(onContactAction)onContactAction(result);
    else if(onDeleteContact)onDeleteContact(result.contactId);
    else setContacts(prev=>prev.filter(c=>c.id!==result.contactId));
  };
  if(victim&&victim.syncId&&victim.syncSource){
    if(result.alsoDeleteRemote){
      // Deleting from the provider too: contact is gone everywhere, no fly-back.
      allSyncRef.current=allSyncRef.current.filter(x=>x.id!==victim.syncId);
      setSyncList(p=>p.filter(x=>x.id!==victim.syncId));
      removeDismissed(victim.syncId);
      setDismissedCount(getDismissed().size);
      commitDelete();
    }else{
      // CRM-only delete: contact returns to the sync rail. Bring the sync
      // row back into the list FIRST, then fly the kanban card back to it
      // (same animation as Quick/Detailed view cancel). The actual contact
      // removal is deferred until the ghost lands, so the source card stays
      // visible during flight.
      removeDismissed(victim.syncId);
      setDismissedCount(getDismissed().size);
      const ids=new Set(allSyncRef.current.map(x=>x.id));
      if(!ids.has(victim.syncId))allSyncRef.current=[victim.syncSource,...allSyncRef.current];
      setSyncList(applySyncFilter(allSyncRef.current));
      // Drop from seenSyncIds so the returning row plays the slide-in
      // animation if the user dismisses-then-restores it later.
      seenSyncIdsRef.current.delete(victim.syncId);
      // Two rAFs so the new sync row has rendered before flyCardBack tries
      // to find it as the landing target.
      requestAnimationFrame(()=>requestAnimationFrame(()=>{
        if(window.__crmFlyBack){
          window.__crmFlyBack(result.contactId,{commit:commitDelete,syncId:victim.syncId});
        }else{
          commitDelete();
        }
      }));
    }
  }else{
    // No provider linkage — straight delete, no animation.
    commitDelete();
  }
}
else if((result.action==="transferPrimary"||result.action==="deletePerson"||result.action==="makeStandalone"||result.action==="moveToContact")&&onContactAction){onContactAction(result);}else if(result.action==="transferPrimary"&&result.contactId&&result.newPrimaryId){setContacts(prev=>prev.map(c=>{if(c.id!==result.contactId)return c;const oldPrimary=c.people.find(p=>p.role==="Primary");const newPeople=c.people.filter(p=>p.id!==(oldPrimary?.id)).map(p=>p.id===result.newPrimaryId?{...p,role:"Primary"}:p);if(newPeople.length<=1){const rest={...c,people:[]};if(newPeople.length===1){const p=newPeople[0];rest.name=p.name;rest.email=p.email||"";rest.phone1=p.phone1||"";rest.phone1Type=p.phone1Type||"mobile";rest.phone2=p.phone2||"";rest.phone2Type=p.phone2Type||"mobile";rest.company=p.company||"";rest.title=p.title||"";rest.birthday=p.birthday||"";rest.address=p.address||"";rest.city=p.city||"";rest.state=p.state||"";rest.zip=p.zip||"";rest.country=p.country||"";}return rest;}const upd={...c,people:newPeople};const np=newPeople.find(p=>p.role==="Primary");if(np){upd.name=np.name;upd.email=np.email;upd.phone1=np.phone1;upd.phone1Type=np.phone1Type;upd.phone2=np.phone2;upd.phone2Type=np.phone2Type;upd.company=np.company;upd.title=np.title;upd.birthday=np.birthday;upd.address=np.address;upd.city=np.city;upd.state=np.state;upd.zip=np.zip;upd.country=np.country;}return upd;}));}else if(result.action==="moveToContact"&&result.contactId&&result.personId&&result.targetContactId){const src=contacts.find(c=>c.id===result.contactId);const tgt=contacts.find(c=>c.id===result.targetContactId);if(!src||!src.people||!tgt)return;const person=src.people.find(p=>p.id===result.personId);if(!person)return;const movingPerson={...person,id:uid(),role:"Other"};if(onPersonTransfer)onPersonTransfer(result.contactId,result.personId,result.targetContactId,movingPerson.id);setContacts(prev=>prev.map(c=>{if(c.id===result.contactId){const remaining=c.people.filter(p=>p.id!==result.personId);if(remaining.length<=1){const rest={...c,people:[]};if(remaining.length===1){const p=remaining[0];rest.name=p.name;rest.email=p.email||"";rest.phone1=p.phone1||"";rest.phone1Type=p.phone1Type||"mobile";rest.phone2=p.phone2||"";rest.phone2Type=p.phone2Type||"mobile";rest.company=p.company||"";rest.title=p.title||"";rest.birthday=p.birthday||"";rest.address=p.address||"";rest.city=p.city||"";rest.state=p.state||"";rest.zip=p.zip||"";rest.country=p.country||"";}return rest;}const wasPrimary=person.role==="Primary";let newPeople=remaining;if(wasPrimary){const chosenId=result.newPrimaryId;const promoted=chosenId?newPeople.find(pp=>pp.id===chosenId):newPeople.find(pp=>pp.role!=="Primary");if(promoted)newPeople=newPeople.map(pp=>pp.id===promoted.id?{...pp,role:"Primary"}:pp);}const upd={...c,people:newPeople};const primary=newPeople.find(pp=>pp.role==="Primary");if(primary){upd.name=primary.name;upd.email=primary.email;upd.phone1=primary.phone1;upd.phone1Type=primary.phone1Type;upd.phone2=primary.phone2;upd.phone2Type=primary.phone2Type;upd.company=primary.company;upd.title=primary.title;upd.birthday=primary.birthday;upd.address=primary.address;upd.city=primary.city;upd.state=primary.state;upd.zip=primary.zip;upd.country=primary.country;}return upd;}if(c.id===result.targetContactId){const existing=c.people&&c.people.length>0?[...c.people]:[{id:uid(),name:c.name,company:c.company||"",title:c.title||"",birthday:c.birthday||"",phone1:c.phone1||"",phone1Type:c.phone1Type||"mobile",phone2:c.phone2||"",phone2Type:c.phone2Type||"mobile",email:c.email||"",address:c.address||"",city:c.city||"",state:c.state||"",zip:c.zip||"",country:c.country||"",role:"Primary"}];return{...c,people:[...existing,movingPerson]};}return c;}));}else if(result.action==="deletePerson"&&result.contactId&&result.personId){if(onPersonTransfer)onPersonTransfer(result.contactId,result.personId,null,null);setContacts(prev=>prev.map(c=>{if(c.id!==result.contactId)return c;const person=c.people?.find(p=>p.id===result.personId);if(!person)return c;const remaining=c.people.filter(p=>p.id!==result.personId);if(remaining.length<=1){const rest={...c,people:[]};if(remaining.length===1){const p=remaining[0];rest.name=p.name;rest.email=p.email||"";rest.phone1=p.phone1||"";rest.phone1Type=p.phone1Type||"mobile";rest.phone2=p.phone2||"";rest.phone2Type=p.phone2Type||"mobile";rest.company=p.company||"";rest.title=p.title||"";rest.birthday=p.birthday||"";rest.address=p.address||"";rest.city=p.city||"";rest.state=p.state||"";rest.zip=p.zip||"";rest.country=p.country||"";}return rest;}const wasPrimary=person.role==="Primary";let newPeople=remaining;if(wasPrimary){const chosenId=result.newPrimaryId;const promoted=chosenId?newPeople.find(pp=>pp.id===chosenId):newPeople.find(pp=>pp.role!=="Primary");if(promoted)newPeople=newPeople.map(pp=>pp.id===promoted.id?{...pp,role:"Primary"}:pp);}const upd={...c,people:newPeople};const primary=newPeople.find(pp=>pp.role==="Primary");if(primary){upd.name=primary.name;upd.email=primary.email;upd.phone1=primary.phone1;upd.phone1Type=primary.phone1Type;upd.phone2=primary.phone2;upd.phone2Type=primary.phone2Type;upd.company=primary.company;upd.title=primary.title;upd.birthday=primary.birthday;upd.address=primary.address;upd.city=primary.city;upd.state=primary.state;upd.zip=primary.zip;upd.country=primary.country;}return upd;}));}else if(result.action==="makeStandalone"&&result.contactId&&result.personId){const src=contacts.find(c=>c.id===result.contactId);if(!src||!src.people)return;const person=src.people.find(p=>p.id===result.personId);if(!person)return;const td=new Date().toISOString().slice(0,10);const nc=mkC(person.name||"",person.email||"",person.phone1||"",person.phone1Type||"mobile",person.phone2||"",person.phone2Type||"mobile",[...(src.types||[])],src.status||"",src.source||"",[...(src.groups||[])],snapScore(src.status||"",50),"",td,td,person.birthday||"",person.address||"",person.city||"",person.state||"",person.company||"",person.title||"");nc.zip=person.zip||"";nc.country=person.country||"";nc.tags=[...(src.tags||[])];nc.displayAs="person";if(onPersonTransfer)onPersonTransfer(result.contactId,result.personId,nc.id,null);if(onContactCreated)onContactCreated(nc.id);setContacts(prev=>{const updated=prev.map(c=>{if(c.id!==result.contactId)return c;const remaining=c.people.filter(p=>p.id!==result.personId);if(remaining.length<=1){const rest={...c,people:[]};if(remaining.length===1){const p=remaining[0];rest.name=p.name;rest.email=p.email||"";rest.phone1=p.phone1||"";rest.phone1Type=p.phone1Type||"mobile";rest.phone2=p.phone2||"";rest.phone2Type=p.phone2Type||"mobile";rest.company=p.company||"";rest.title=p.title||"";rest.birthday=p.birthday||"";rest.address=p.address||"";rest.city=p.city||"";rest.state=p.state||"";rest.zip=p.zip||"";rest.country=p.country||"";}return rest;}const wasPrimary=person.role==="Primary";let newPeople=remaining;if(wasPrimary){const chosenId=result.newPrimaryId;const promoted=chosenId?newPeople.find(p=>p.id===chosenId):newPeople.find(p=>p.role!=="Primary");if(promoted)newPeople=newPeople.map(p=>p.id===promoted.id?{...p,role:"Primary"}:p);}const upd={...c,people:newPeople};const primary=newPeople.find(p=>p.role==="Primary");if(primary){upd.name=primary.name;upd.email=primary.email;upd.phone1=primary.phone1;upd.phone1Type=primary.phone1Type;upd.phone2=primary.phone2;upd.phone2Type=primary.phone2Type;upd.company=primary.company;upd.title=primary.title;upd.birthday=primary.birthday;upd.address=primary.address;upd.city=primary.city;upd.state=primary.state;upd.zip=primary.zip;upd.country=primary.country;}return upd;});return[...updated,nc];});}else if(result.action==="create"){const p=result.person;const td=new Date().toISOString().slice(0,10);const nc=mkC(p.name,p.email,p.phone1,p.phone1Type,p.phone2,p.phone2Type,result.types||["Buyer"],result.status||"",result.source||"",[],snapScore(result.status||"",50),"",td,td,p.birthday||"",p.address||"",p.city||"",p.state||"",p.company||"",p.title||"");nc.zip=p.zip||"";nc.country=p.country||"";nc.groups=result.groups||[];nc.tags=result.tags||[];nc.displayAs=result.displayAs||"person";setContacts(prev=>[...prev,nc]);if(onContactCreated)onContactCreated(nc.id);}else if(result.action==="update"&&result.contactId){setContacts(prev=>prev.map(c=>{if(c.id!==result.contactId)return c;const upd={...c,status:result.status!==undefined?result.status:c.status,types:result.types||c.types,groups:result.groups||c.groups,tags:result.tags||c.tags,source:result.source!==undefined?result.source:c.source,displayAs:result.displayAs||c.displayAs};if(result.status!==undefined)upd.score=snapScore(result.status,c.score);const p=result.person;if(c.people&&c.people.length>0&&result.personId){{if(result.peopleUpdates&&result.peopleUpdates.length){const updatesMap=new Map(result.peopleUpdates.map(u=>[u.personId,u.p]));const newPrimaryUpdate=result.peopleUpdates.find(u=>u.p.role==="Primary");const currentPrimary=c.people.find(pp=>pp.role==="Primary");const demoteOldPrimary=newPrimaryUpdate&&currentPrimary&&newPrimaryUpdate.personId!==currentPrimary.id&&!updatesMap.has(currentPrimary.id);upd.people=c.people.map(pp=>{const update=updatesMap.get(pp.id);if(update)return{...pp,...update};if(demoteOldPrimary&&pp.id===currentPrimary.id){const incomingOldRole=c.people.find(ppp=>ppp.id===newPrimaryUpdate.personId)?.role;return{...pp,role:incomingOldRole||"Other"};}return pp;});}else{const oldIncoming=c.people.find(pp=>pp.id===result.personId);const oldPrimary=c.people.find(pp=>pp.role==="Primary");const promotingToPrimary=p.role==="Primary"&&oldIncoming&&oldIncoming.role!=="Primary";upd.people=c.people.map(pp=>{if(pp.id===result.personId)return{...pp,...p};if(promotingToPrimary&&oldPrimary&&pp.id===oldPrimary.id)return{...pp,role:oldIncoming.role||"Other"};return pp;});}}const primary=upd.people.find(pp=>pp.role==="Primary");if(primary){upd.name=primary.name;upd.email=primary.email;upd.phone1=primary.phone1;upd.phone1Type=primary.phone1Type;upd.phone2=primary.phone2;upd.phone2Type=primary.phone2Type;upd.company=primary.company;upd.title=primary.title;upd.birthday=primary.birthday;upd.address=primary.address;upd.city=primary.city;upd.state=primary.state;upd.zip=primary.zip;upd.country=primary.country;}}else{upd.name=p.name;upd.email=p.email;upd.phone1=p.phone1;upd.phone1Type=p.phone1Type;upd.phone2=p.phone2;upd.phone2Type=p.phone2Type;upd.company=p.company;upd.title=p.title;upd.birthday=p.birthday;upd.address=p.address;upd.city=p.city;upd.state=p.state;upd.zip=p.zip||"";upd.country=p.country||"";}return upd;}));}else if(result.action==="link"&&result.linkContactId){const p=result.person;const newPerson={id:uid(),name:p.name,company:p.company||"",title:p.title||"",birthday:p.birthday||"",phone1:p.phone1||"",phone1Type:p.phone1Type||"mobile",phone2:p.phone2||"",phone2Type:p.phone2Type||"mobile",email:p.email||"",website:"",address:p.address||"",city:p.city||"",state:p.state||"",zip:p.zip||"",country:p.country||"",role:result.role||"Other"};setContacts(prev=>prev.map(c=>{if(c.id!==result.linkContactId)return c;const existing=c.people&&c.people.length>0?[...c.people]:[{id:uid(),name:c.name,company:c.company||"",title:c.title||"",birthday:c.birthday||"",phone1:c.phone1||"",phone1Type:c.phone1Type||"mobile",phone2:c.phone2||"",phone2Type:c.phone2Type||"mobile",email:c.email||"",website:"",address:c.address||"",city:c.city||"",state:c.state||"",zip:c.zip||"",country:c.country||"",role:"Primary"}];return{...c,people:[...existing,newPerson]};}));}setModal(null);};
const del=id=>{const victim=contacts.find(c=>c.id===id);if(victim&&victim.syncId&&victim.syncSource){removeDismissed(victim.syncId);setDismissedCount(getDismissed().size);const ids=new Set(allSyncRef.current.map(x=>x.id));if(!ids.has(victim.syncId))allSyncRef.current=[victim.syncSource,...allSyncRef.current];setSyncList(applySyncFilter(allSyncRef.current));}if(onDeleteContact)onDeleteContact(id);else setContacts(p=>p.filter(c=>c.id!==id));};
const chSt=(id,ns)=>setContacts(p=>p.map(c=>c.id!==id?c:{...c,status:ns,score:snapScore(ns,c.score)}));
const uF=(id,k,v)=>setContacts(p=>p.map(c=>c.id===id?{...c,[k]:v}:c));
const uTags=(id,nt)=>setContacts(p=>p.map(c=>c.id===id?{...c,tags:nt}:c));
// Dedup INSIDE the updater so successive calls in the same tick (e.g. bulk
// import calling this once per contact) all see the freshest queued state.
// Previous version checked `tags.includes(v)` against the stale closure
// snapshot, which let N parallel calls all pass the gate and produce N copies.
const addTag=v=>setTags(p=>p.includes(v)?p:[...p,v].sort());
const delTag=v=>{setTags(p=>p.filter(t=>t!==v));setContacts(p=>p.map(c=>c.tags?.includes(v)?{...c,tags:c.tags.filter(t=>t!==v)}:c));};
const doImp=(filter)=>{if(emailUser){doSyncContacts(null,filter);}else{if(openConnectModal)openConnectModal();}};
const disSync=id=>{addDismissed(id);setDismissedCount(getDismissed().size);setSyncList(p=>p.filter(c=>c.id!==id));
// Card has left the sync column → drop from seenSync so a future Restore
// makes it animate back in. Don't pre-add to seenDismissed; if the user
// opens the Dismissed view, this card should animate as a fresh arrival.
seenSyncIdsRef.current.delete(id);
seenDismissedIdsRef.current.delete(id);};
const delSync=async id=>{const c=syncList.find(x=>x.id===id);setSyncList(p=>p.filter(x=>x.id!==id));allSyncRef.current=allSyncRef.current.filter(x=>x.id!==id);try{if(emailProvider.deleteContact&&c&&c.resourceName)await emailProvider.deleteContact(c.resourceName);if(typeof onLogActivity==="function"&&c)console.log("Deleted from provider:",c.name);}catch(e){console.error("Delete from provider failed:",e);}};
// === Sync import: draft-then-commit pattern =========================
// TODO(backend integration): When wiring this to a real API, the seam is here.
//   - createDraftImport: builds an in-memory contact object, NO API call.
//     Renders in the kanban via `draftImport` so the user can edit it.
//   - commitDraftImport: this is where you POST /contacts. On success,
//     splice into `contacts`, remove from `syncList`, mark dismissed.
//   - cancelImport: discards the draft. Should NOT call DELETE — there
//     was no POST to undo. (Legacy fallback handles old sync-flagged
//     contacts that pre-date the draft pattern.)
//   - bulk import + fast import skip the draft step (no confirmation UI).
// =====================================================================
const[draftImport,setDraftImport]=useState(null);
const buildSyncContact=(sc,ts,type,source,impGroups,impTags)=>{
  const td=new Date().toISOString().slice(0,10);
  // mkC's positional signature only accepts a subset of fields and the
  // existing call here was passing empty strings for address/city/state/zip
  // (positions 15-18) and omitting birthday entirely. That dropped real
  // provider data on import. We now build the contact via mkC for the
  // base shape, then explicitly copy every sync field from the sync card
  // (sc) onto the new CRM contact. Keep this aligned with the field set in
  // _gmailMapPersonToContact / outbound push so the round-trip is lossless.
  const nc=mkC(sc.name,sc.email||"",sc.phone1||sc.phone||"",sc.phone1Type||"mobile",sc.phone2||"",sc.phone2Type||"mobile",type?[type]:[],ts,source||"",[],snapScore(ts,50),"",td,td,"","","","",sc.company||"",sc.title||"");
  nc.address=sc.address||"";
  nc.city=sc.city||"";
  nc.state=sc.state||"";
  nc.zip=sc.zip||"";
  // Override mkC's hardcoded "United States" country default with whatever
  // the provider actually had (often empty). Otherwise contacts imported
  // from a provider that doesn't track country end up with a phantom
  // country, which then triggers the country-row visibility logic in the
  // edit form even when no other address fields are set.
  nc.country=sc.country||"";
  nc.birthday=sc.birthday||"";
  nc.social=sc.social||"";
  nc.socialType=sc.socialType||"website";
  nc.fromSync=true;
  nc.syncId=sc.id;
  nc.syncSource={...sc};
  nc.resourceName=sc.resourceName||"";
  if(impGroups&&impGroups.length)nc.groups=impGroups.slice();
  if(impTags&&impTags.length)nc.tags=impTags.slice();
  return nc;
};
// Create a draft (Quick popup / Detailed modal flows). NOT yet committed.
const createDraftImport=(sid,ts,type,source,impGroups,impTags)=>{const sc=syncList.find(c=>c.id===sid);if(!sc)return null;const nc=buildSyncContact(sc,ts,type,source,impGroups,impTags);nc._draft=true;setDraftImport(nc);return nc;};
// Commit the current draft (or, if called with a contact id that's already
// in `contacts` from a legacy path, this is a no-op and returns the contact).
const commitDraftImport=(cid)=>{const d=draftImport;if(d&&d.id===cid){const sid=d.syncId;addDismissed(sid);setDismissedCount(getDismissed().size);const final={...d};delete final._draft;const wasNew=sid?contactsRef.current.findIndex(c=>c.syncId===sid)<0:true;setContacts(prev=>{const existing=sid?prev.findIndex(c=>c.syncId===sid):-1;if(existing>=0){const next=prev.slice();next[existing]=final;return next;}return [...prev,final];});if(wasNew&&onContactCreated)onContactCreated(final.id);allSyncRef.current=allSyncRef.current.filter(c=>c.id!==sid);setSyncList(p=>p.filter(c=>c.id!==sid));setDraftImport(null);return final;}return contacts.find(c=>c.id===cid)||null;};
// Direct commit (used by Fast and Bulk paths — no draft step).
const impSync=(sid,ts,type,source,impGroups,impTags)=>{
  const sc=syncList.find(c=>c.id===sid);
  if(!sc)return null;
  addDismissed(sid);
  setDismissedCount(getDismissed().size);
  const nc=buildSyncContact(sc,ts,type,source,impGroups,impTags);
  // Register any tags applied during import in the global tags list so they
  // appear in filter dropdowns and other Tag UI. Without this, a tag set on
  // a contact by buildSyncContact (e.g. the bulk-import date stamp) exists
  // on the contact but isn't selectable anywhere else. addTag is idempotent.
  if(impTags&&impTags.length){impTags.forEach(t=>{if(t)addTag(t);});}
  const wasNew=sid?contactsRef.current.findIndex(c=>c.syncId===sid)<0:true;
  setContacts(prev=>{
    const existing=sid?prev.findIndex(c=>c.syncId===sid):-1;
    if(existing>=0){const next=prev.slice();next[existing]=nc;return next;}
    return [...prev,nc];
  });
  if(wasNew&&onContactCreated)onContactCreated(nc.id);
  allSyncRef.current=allSyncRef.current.filter(c=>c.id!==sid);
  setSyncList(p=>p.filter(c=>c.id!==sid));
  return nc;
};
const pendingImportRef=React.useRef(null);
const markPendingImport=cid=>{pendingImportRef.current=cid;};
// Cancel only ever discards the in-progress draft. Anything already committed
// must be removed via the normal Delete flow — re-running an "uncommit" path
// from a stale callback (e.g. quick Save/Cancel/Save cycles) was causing
// duplicates between syncList and contacts.
const cancelImport=cid=>{if(draftImport&&(!cid||draftImport.id===cid)){setDraftImport(null);}pendingImportRef.current=null;};
const updateImported=(cid,type,source)=>{if(draftImport&&draftImport.id===cid){setDraftImport(d=>d?{...d,types:type?[type]:d.types,source:source!==undefined?source:d.source}:d);return;}setContacts(p=>p.map(c=>c.id===cid?{...c,types:type?[type]:c.types,source:source!==undefined?source:c.source}:c));};
const[pushLoading,setPushLoading]=useState(false);
const[showDismissed,setShowDismissed]=useState(false);
const[dismissedContacts,setDismissedContacts]=useState([]);
const[dismissedCount,setDismissedCount]=useState(()=>getDismissed().size);
// Populate the "Dismissed" view. Subtle gotcha: the `syncDismissed` set is
// used for TWO things — (a) genuine user dismissals, and (b) imported-contact
// blocklist entries (so an imported contact doesn't reappear in the sync
// column). The Dismissed VIEW should only show (a). We filter out (b) by
// checking each provider record against existing CRM contacts (matching on
// syncId / resourceName / email / phone, walking sub-people too) — anything
// that resolves to a real CRM contact is an import, not a dismissal.
const loadDismissed=async()=>{
  const dismissed=getDismissed();
  if(dismissed.size===0){setDismissedContacts([]);return;}
  try{
    // Source of truth for display data: the in-memory sync batch
    // (allSyncRef.current). This works in BOTH connected mode (where the
    // batch comes from the real provider) and dev/disconnected mode (where
    // it comes from the __seedSync mock). Without this, the Dismissed view
    // was empty whenever the user wasn't connected — but they could still
    // dismiss seeded contacts, which then had no place to be reviewed.
    //
    // When connected, ALSO fetch a fresh page from the provider so dismissed
    // IDs that aren't yet in the local sync batch (e.g. dismissed in a prior
    // session, beyond Load More's reach) still appear. This is best-effort —
    // if a dismissed ID is past the first provider page AND not in the local
    // cache, it won't display until the user paginates further. Acceptable
    // tradeoff vs. fetching the entire provider directory on view-toggle.
    //
    // NOTE: we deliberately removed an "orphan-prune" step that previous
    // versions ran here. It removed any dismissed id not in the first 100
    // provider results — destructive false-positive that silently un-dismissed
    // anything past page 1 of the sync column. If a real cleanup is ever
    // needed, it must walk the entire provider directory before deciding
    // anything is missing.
    let pool=[...allSyncRef.current];
    if(emailUser){
      try{
        const result=await emailProvider.fetchContacts({pageSize:100});
        const seen=new Set(pool.map(c=>c.id));
        result.contacts.forEach(c=>{if(!seen.has(c.id))pool.push(c);});
      }catch(e){console.error("[Dismissed] provider fetch failed; falling back to local sync batch:",e.message||e);}
    }
    const result={contacts:pool};
// Build a lookup of every provider linkage living in the CRM.
const crmSyncIds=new Set();const crmRns=new Set();const crmEmails=new Set();const crmPhones=new Set();
contactsRef.current.forEach(c=>{if(c.syncId)crmSyncIds.add(c.syncId);if(c.resourceName)crmRns.add(c.resourceName);if(c.email)crmEmails.add(c.email.toLowerCase());if(c.phone1)crmPhones.add(c.phone1.replace(/\D/g,""));if(c.phone2)crmPhones.add(c.phone2.replace(/\D/g,""));(c.people||[]).forEach(p=>{if(p.syncId)crmSyncIds.add(p.syncId);if(p.resourceName)crmRns.add(p.resourceName);if(p.email)crmEmails.add(p.email.toLowerCase());if(p.phone1)crmPhones.add(p.phone1.replace(/\D/g,""));if(p.phone2)crmPhones.add(p.phone2.replace(/\D/g,""));});});
const dc=result.contacts.filter(c=>{
  if(!dismissed.has(c.id))return false;
  // Imported contacts (have a CRM match) are filtered out of the Dismissed view.
  if(crmSyncIds.has(c.id))return false;
  if(c.resourceName&&crmRns.has(c.resourceName))return false;
  if(c.email&&crmEmails.has(c.email.toLowerCase()))return false;
  const cPhone=c.phone1||c.phone2||c.phone;
  if(cPhone&&crmPhones.has(cPhone.replace(/\D/g,"")))return false;
  return true;
});
// Alphabetical sort by name — easier to scan a long dismissed list than the
// provider's default ordering (typically last-modified). Locale-aware so
// names with diacritics order naturally.
dc.sort((a,b)=>(a.name||"").localeCompare(b.name||"",undefined,{sensitivity:"base"}));
setDismissedContacts(dc);}catch(e){console.error("Load dismissed error:",e);}};
const toggleDismissed=()=>{const next=!showDismissed;setShowDismissed(next);if(next)loadDismissed();};
const[mergeModal,setMergeModal]=useState(null);
const MERGE_ROLES=["Primary","Spouse","Partner","Co-Signer","Attorney","Family Member","Other"];
const[mergeRole,setMergeRole]=useState("");const[mergeRoleOpen,setMergeRoleOpen]=useState(false);const mergeRoleRef=React.useRef(null);
const mergeSync=(syncId,targetContactId)=>{const sc=syncList.find(c=>c.id===syncId);const tc=contacts.find(c=>c.id===targetContactId);if(!sc||!tc)return;setMergeRole("");setMergeRoleOpen(false);setMergeModal({syncContact:sc,targetContact:tc});};
// Sub-person shape mirrors the top-level contact's syncable fields. Note
// `social`+`socialType` (matching the contact form's URL+type discriminator),
// not the legacy `website` string. The full set of contact-info fields is
// here so a sub-person carries the same data weight as a primary contact.
const mkPersonFromContact=c=>({id:uid(),name:c?.name||"",company:c?.company||"",title:c?.title||"",birthday:c?.birthday||"",phone1:c?.phone1||c?.phone||"",phone1Type:c?.phone1Type||"mobile",phone2:c?.phone2||"",phone2Type:c?.phone2Type||"office",email:c?.email||"",social:c?.social||"",socialType:c?.socialType||"website",address:c?.address||"",city:c?.city||"",state:c?.state||"",zip:c?.zip||"",country:c?.country||"United States",role:c?.role||"",resourceName:c?.resourceName||""});
const confirmMerge=()=>{if(!mergeModal||!mergeRole)return;const{syncContact:sc,targetContact:tc}=mergeModal;const newPerson=mkPersonFromContact(sc);newPerson.resourceName=sc.resourceName||"";newPerson.syncId=sc.id||"";const isPrimary=mergeRole==="Primary";newPerson.role=isPrimary?"Primary":mergeRole;let existing=tc.people&&tc.people.length>0?[...tc.people]:[{...mkPersonFromContact(tc),role:"Primary"}];if(isPrimary)existing=existing.map(p=>p.role==="Primary"?{...p,role:"Other"}:p);const updated=[...existing,newPerson];setContacts(p=>p.map(c=>c.id===tc.id?{...c,people:updated}:c));addDismissed(sc.id);setDismissedCount(getDismissed().size);setSyncList(p=>p.filter(c=>c.id!==sc.id));setMergeModal(null);};
const restoreSync=id=>{removeDismissed(id);setDismissedCount(getDismissed().size);setDismissedContacts(p=>p.filter(c=>c.id!==id));const restored=dismissedContacts.find(c=>c.id===id);if(restored)setSyncList(p=>[...p,restored]);
// Symmetric to disSync: card has left the dismissed view → drop from both
// seen sets so it animates wherever it next surfaces.
seenSyncIdsRef.current.delete(id);
seenDismissedIdsRef.current.delete(id);};
// Wire the App's connect-modal intent ref so the modal can flag userConnectRef when this page is mounted.
useEffect(()=>{if(contactsConnectIntentRef){contactsConnectIntentRef.current=()=>{userConnectRef.current=true;};return()=>{contactsConnectIntentRef.current=null;};}},[contactsConnectIntentRef]);
// View-switcher click. We deliberately let users navigate to Sync even while
// disconnected — they should be able to see what the page looks like, read
// the right-side "Connect Provider" CTA, and decide on their own time. An
// effect below handles auto-prompting them with the Connect modal once on
// arrival; if they dismiss it, the page is fully usable in its empty state.
const handleViewClick=(v)=>{setVm(v);};
// Arriving on the Sync view while disconnected auto-opens the Connect
// modal as a friendly prompt, plus flags user-intent so the post-connect
// logic auto-pulls. Fires on every transition INTO the sync view (the
// effect's [vm, emailUser] deps only re-run when one of those changes — so
// a user who dismisses the modal, navigates away, then comes back gets the
// prompt again, but ambient re-renders while sitting on the sync view do
// not re-fire it).
//
// We deliberately do NOT gate this with sessionStorage. An earlier version
// did, but sessionStorage survives page reloads — so a user who'd seen the
// prompt once, reloaded, and clicked Sync would get nothing, which feels
// like a broken button. The right behavior: every explicit navigation to
// Sync while disconnected gets the prompt.
useEffect(()=>{
  if(vm!=="sync"||emailUser)return;
  userConnectRef.current=true;
  if(openConnectModal)openConnectModal();
},[vm,emailUser,openConnectModal]);
const[syncSearch,setSyncSearch]=useState("");
const[syncApiSearching,setSyncApiSearching]=useState(false);
// Debounced API search: when query is 3+ chars, call provider's searchContacts
// and merge any new results into syncList so they're findable even if not
// present in the paginated set. Once merged, results stick until dismissed/imported.
const syncSearchSeqRef=React.useRef(0);
useEffect(()=>{
  const q=(syncSearch||"").trim();
  if(q.length<3||!emailUser){setSyncApiSearching(false);return;}
  const seq=++syncSearchSeqRef.current;
  setSyncApiSearching(true);
  let cancelled=false;
  const t=setTimeout(async()=>{
    try{
      const res=await emailProvider.searchContacts(q);
      if(cancelled||seq!==syncSearchSeqRef.current)return;
      const found=(res&&res.contacts)||[];
      if(found.length){
        const dismissed=getDismissed();
        const existingIds=new Set(allSyncRef.current.map(x=>x.id));
        const existingEmails=new Set();const existingPhones=new Set();const existingRns=new Set();
        contacts.forEach(c=>{if(c.email)existingEmails.add(c.email.toLowerCase());if(c.phone1)existingPhones.add(c.phone1.replace(/\D/g,""));if(c.phone2)existingPhones.add(c.phone2.replace(/\D/g,""));if(c.resourceName)existingRns.add(c.resourceName);(c.people||[]).forEach(p=>{if(p.email)existingEmails.add(p.email.toLowerCase());if(p.phone1)existingPhones.add(p.phone1.replace(/\D/g,""));if(p.phone2)existingPhones.add(p.phone2.replace(/\D/g,""));if(p.resourceName)existingRns.add(p.resourceName);});});
        const fresh=found.filter(c=>{
          if(existingIds.has(c.id))return false;
          if(dismissed.has(c.id))return false;
          if(c.resourceName&&existingRns.has(c.resourceName))return false;
          if(c.email&&existingEmails.has(c.email.toLowerCase()))return false;
          if(c.phone&&existingPhones.has(c.phone.replace(/\D/g,"")))return false;
          return true;
        });
        if(fresh.length){
          allSyncRef.current=[...allSyncRef.current,...fresh];
          // Append fresh matches to the visible list so they appear in the search
          // results. They stick around even after the user clears the query.
          setSyncList(prev=>{
            const ids=new Set(prev.map(x=>x.id));
            return [...prev,...fresh.filter(c=>!ids.has(c.id))];
          });
        }
      }
    }catch(e){/* ignore */}
    finally{if(!cancelled&&seq===syncSearchSeqRef.current)setSyncApiSearching(false);}
  },300);
  return()=>{cancelled=true;clearTimeout(t);};
},[syncSearch,emailUser]);
const prevVmRef=React.useRef(vm);const prevEmailRef=React.useRef(emailUser);const userConnectRef=React.useRef(false);
useEffect(()=>{
  const wasSync=prevVmRef.current==="sync";
  const wasConnected=!!prevEmailRef.current;
  prevVmRef.current=vm;
  prevEmailRef.current=emailUser;
  if(emailUser&&!wasConnected&&userConnectRef.current){
    // User just connected via intent (e.g. clicked Connect from sync view) →
    // switch to sync and fetch immediately, regardless of cache state.
    userConnectRef.current=false;
    setVm("sync");
    if(!syncLoading)doSyncContacts(null);
  }else if(vm==="sync"&&emailUser&&!syncLoading&&!wasSync){
    // Navigated INTO the sync view from another view. Only fetch when we
    // have no cached data — otherwise render the existing batch instantly
    // (avoids the visible "shift / reload" the user noticed on every
    // tab-flip back to Sync). Freshness is handled separately by:
    //   - the 14-min auto-pull interval while tab is visible
    //   - the tab-refocus pull (if last pull > 5 min ago)
    //   - the manual "Sync Now" button
    //   - persona switch / browser refresh (which wipe allSyncRef)
    if(allSyncRef.current.length===0){
      doSyncContacts(null);
    }
  }
},[vm,emailUser]);
// Flatten a contact into the set of "people" we push to the provider. Ungrouped
// contacts push as a single person (the contact itself). Grouped contacts push
// every person in people[] as its own provider record.
// Flatten a CRM contact into the set of "people" to push to the provider.
// Each person maps 1:1 to a provider contact record. Multi-person households
// produce one push per sub-person; standalone contacts produce one push.
// Sub-people inherit company/title from the parent contact when their own
// values are empty (e.g. spouse who works at the same firm).
//
// IMPORTANT: keep this field set in lockstep with `gmailUpdateContact` /
// `gmailCreateContact` and the `changed` comparison in runTwoWaySync. If you
// add a syncable field, all three must include it or you'll see "looks
// different but won't push" or "pushed but didn't change anything" bugs.
// Flatten a CRM contact into the wire-shape array sent to the provider.
// Multi-person households produce one entry per sub-person; standalone
// contacts produce one. Pulls field values straight from SYNC_FIELDS so any
// future field addition flows through without touching this function.
//
// Sub-people don't inherit from the parent: the detail-page exposes an
// editable form per sub-person, so empty values stay empty.
//
// Compatibility shim: socialType defaults to "website" (the wire format
// requires a type label, and historical sub-person records have `website`
// only with no type). The legacy `p.website` field is read as a fallback
// for `social` so any pre-shape-change sub-person data still pushes.
const flattenPeopleForPush=c=>{
  const wireFromRecord=(r,isSubPerson)=>{
    const o={};
    for(const f of SYNC_FIELDS){
      if(f==="social"&&isSubPerson)o.social=r.social||r.website||"";
      else if(f==="socialType")o.socialType=r.socialType||"website";
      else o[f]=r[f]||"";
    }
    return o;
  };
  if(c.people&&c.people.length){
    return c.people.map(p=>({
      ownerContactId:c.id,personId:p.id,resourceName:p.resourceName||"",
      ...wireFromRecord(p,true),
    }));
  }
  return[{
    ownerContactId:c.id,personId:null,resourceName:c.resourceName||"",
    ...wireFromRecord(c,false),
  }];
};
const runTwoWaySync=async()=>{if(!emailUser||pushLoading)return;setPushLoading(true);let created=0;let updated=0;const linkUpdates=[];try{const existingResult=await emailProvider.fetchContacts({pageSize:100});let allExisting=[...existingResult.contacts];let npt=existingResult.nextPageToken;while(npt){const more=await emailProvider.fetchContacts({pageSize:100,pageToken:npt});allExisting=[...allExisting,...more.contacts];npt=more.nextPageToken;}
const rnMap=new Map();const emailMap=new Map();const phoneMap=new Map();allExisting.forEach(gc=>{if(gc.resourceName)rnMap.set(gc.resourceName,gc);if(gc.email)emailMap.set(gc.email.toLowerCase(),gc);if(gc.phone)phoneMap.set(gc.phone.replace(/\D/g,""),gc);});
for(const c of contacts){const flat=flattenPeopleForPush(c);
for(const pp of flat){const byRn=pp.resourceName?rnMap.get(pp.resourceName):null;const byEmail=!byRn&&pp.email?emailMap.get(pp.email.toLowerCase()):null;const byPhone=!byRn&&!byEmail&&pp.phone1?phoneMap.get(pp.phone1.replace(/\D/g,"")):null;const match=byRn||byEmail||byPhone;
if(match&&match.resourceName){
  // ── Field-level merge with deletion-aware semantics ──────────────────
  // We can't tell "I never set this" from "I cleared this" by looking at
  // current values alone — both look empty. So we compare each field
  // against the PREVIOUS sync's value (stored in syncSource) to figure out
  // who changed what:
  //
  //   prev=A, crm=A, google=B  → only Google changed     → take Google
  //   prev=A, crm=B, google=A  → only CRM changed        → take CRM
  //   prev=A, crm="", google=A → CRM cleared the field   → take "" (push empty)
  //   prev=A, crm=A, google="" → Google cleared the field → take "" (pull empty)
  //   prev=A, crm=B, google=C  → both edited, conflict   → record-level last-write-wins
  //   prev="", crm="", google=X → Google added new       → take Google
  //   prev="", crm=X, google="" → CRM added new          → take CRM
  //
  // The merged record is pushed to Google AND patched into CRM so both
  // sides converge. syncSource is updated to the merged values so the next
  // sync has a fresh baseline.
  // Compare every syncable field. Comes from SYNC_FIELDS so the merge
  // automatically picks up any new field added later — no drift between
  // the push side and the detection side.
  const fieldsToCheck=SYNC_FIELDS;
  const prev=(c.syncSource||{});
  const lastSyncedAt=prev.updatedAt||null;
  const googleUpdated=match.updatedAt||null;
  // True conflict resolution (both sides changed since last sync) uses
  // Google's record-level updateTime vs our last-known sync baseline.
  const googleNewerOnConflict=!!(googleUpdated&&lastSyncedAt&&googleUpdated>lastSyncedAt);
  const merged={};
  let crmChanged=false;       // CRM needs Google's winning values patched in
  let googleChanged=false;    // Google needs CRM's winning values pushed up
  for(const f of fieldsToCheck){
    const pv=prev[f]||"";
    const cv=pp[f]||"";
    const gv=match[f]||"";
    if(cv===gv){merged[f]=cv;continue;}
    const crmEdited=cv!==pv;
    const googleEdited=gv!==pv;
    if(crmEdited&&!googleEdited){
      // Only CRM changed (including clears) → push CRM's value
      merged[f]=cv;googleChanged=true;
    }else if(googleEdited&&!crmEdited){
      // Only Google changed (including clears) → pull Google's value
      merged[f]=gv;crmChanged=true;
    }else if(!crmEdited&&!googleEdited){
      // Defensive: cv !== gv but neither edited from prev. Should be
      // impossible since prev is the last-synced state. Keep CRM as a
      // safe default.
      merged[f]=cv;
    }else{
      // Both edited → record-level last-write-wins
      if(googleNewerOnConflict){merged[f]=gv;crmChanged=true;}
      else{merged[f]=cv;googleChanged=true;}
    }
  }
  if(googleChanged){
    try{
      // Build the update payload by pulling exactly the SYNC_FIELDS from
      // the merged result. Same shape, no manual list to keep in sync.
      const payload={};
      for(const f of SYNC_FIELDS){payload[f]=merged[f];}
      await emailProvider.updateContact(match.resourceName,payload);
      updated++;
    }catch(e){console.warn("[velocity] provider update failed for",pp.name,e?.message||e,e);}
  }
  // Queue CRM-side patches; applied in one setContacts batch after the loop
  // (avoids many React re-renders, and avoids racing with the loop's reads
  // of `contacts`). Always update syncSource to the merged values so the
  // next sync has a clean baseline for deletion detection — even when
  // nothing visible changed, syncSource.updatedAt needs to advance so
  // googleUpdated > lastSyncedAt comparisons stay sane next time.
  if(crmChanged||googleChanged){
    linkUpdates.push({
      ownerContactId:pp.ownerContactId,personId:pp.personId,
      resourceName:match.resourceName,
      mergedFields:crmChanged?merged:null,
      newSyncSource:{...merged,updatedAt:new Date().toISOString()},
    });
  }
if(!pp.resourceName&&match.resourceName)linkUpdates.push({ownerContactId:pp.ownerContactId,personId:pp.personId,resourceName:match.resourceName});}
else{try{
  // createContact payload: pluck SYNC_FIELDS from the wire-shape pp.
  const createPayload={};
  for(const f of SYNC_FIELDS){createPayload[f]=pp[f];}
  const res=await emailProvider.createContact(createPayload);
  created++;
  if(res&&res.resourceName)linkUpdates.push({ownerContactId:pp.ownerContactId,personId:pp.personId,resourceName:res.resourceName});
}catch(e){console.warn("[velocity] provider create failed for",pp.name,e?.message||e,e);}}}}
if(linkUpdates.length){setContacts(prev=>prev.map(c=>{
  const ups=linkUpdates.filter(u=>u.ownerContactId===c.id);
  if(!ups.length)return c;
  let next={...c};
  for(const u of ups){
    if(u.personId==null){
      // Top-level contact: link the resourceName, optionally apply Google's
      // winning field values, and refresh syncSource to the merged record
      // (the new "last synced state" for deletion-detection on next sync).
      if(u.resourceName)next.resourceName=u.resourceName;
      if(u.mergedFields){Object.assign(next,u.mergedFields);}
      if(u.newSyncSource){next.syncSource={...(next.syncSource||{}),...u.newSyncSource};}
    }else if(next.people){
      next.people=next.people.map(p=>{
        if(p.id!==u.personId)return p;
        const pp={...p};
        if(u.resourceName)pp.resourceName=u.resourceName;
        if(u.mergedFields)Object.assign(pp,u.mergedFields);
        return pp;
      });
    }
  }
  return next;
}));}
const parts=[];if(created)parts.push("Added "+created+" new");if(updated)parts.push("Updated "+updated);const msg=parts.length>0?parts.join(", ")+" contact"+(created+updated!==1?"s":"")+" in "+(emailProvider.providerLabel()||"provider"):"Everything is in sync \u2014 no changes needed";if(setToast)setToast(msg);}catch(e){console.error("Two-way sync error:",e);if(setToast)setToast("Sync error: "+e.message);}finally{setPushLoading(false);}};

// Diagnostic: force the bidirectional sync to run NOW, bypassing the auto-
// push 3s debounce + auto-pull 14-min interval / 5-min visibility throttle.
// Useful for manual testing of Google→CRM merge without waiting. Same code
// path as auto-push, so anything it does in production runs here too.
React.useEffect(()=>{window.__velocityForceSync=()=>{console.log("[velocity:sync] force-trigger runTwoWaySync");return runTwoWaySync();};return()=>{delete window.__velocityForceSync;};},[runTwoWaySync]);
const addSource=v=>setSources(p=>[...p,v].sort());const addType=v=>setTypes(p=>[...p,v].sort());
const renSource=(old,nw)=>{setSources(p=>p.map(x=>x===old?nw:x).sort());setContacts(p=>p.map(ct=>ct.source===old?{...ct,source:nw}:ct));};
const delSource=(v,reassign)=>{setSources(p=>p.filter(x=>x!==v));setContacts(p=>p.map(ct=>ct.source===v?{...ct,source:reassign||""}:ct));};
const renType=(old,nw)=>{setTypes(p=>p.map(x=>x===old?nw:x).sort());setContacts(p=>p.map(ct=>({...ct,types:ct.types.map(t=>t===old?nw:t)})));};
const delType=(v,reassign)=>{setTypes(p=>p.filter(x=>x!==v));setContacts(p=>p.map(ct=>{if(!(ct.types||[]).includes(v))return ct;const nt=ct.types.filter(t=>t!==v);return{...ct,types:reassign&&!nt.includes(reassign)?[...nt,reassign]:nt};}));};
const pgs=Math.ceil(fl.length/PP);
const BC="#d5d9e2";
// ── Auto-sync: debounced push on contact changes, periodic pull while tab visible ──
const autoPushTimerRef=React.useRef(null);const lastPushedRef=React.useRef(null);const autoPullTimerRef=React.useRef(null);const lastPulledRef=React.useRef(0);
// Auto-push debounce. Builds a snapshot of every SYNC_FIELDS value across
// every contact (and sub-person), keyed by id. When the snapshot string
// changes, schedule a push 10s later.
//
// Critically: this draws from SYNC_FIELDS, the same source the merge and
// flatten logic use. Earlier versions hand-listed snapshot fields, which
// drifted from the actual sync set and silently dropped pushes for fields
// like phone1Type/phone2Type/company/etc. With a derived snapshot, that
// class of bug is structurally impossible — any change touches the same
// list everywhere.
useEffect(()=>{if(!emailUser)return;
  const snapOf=(r)=>{
    const o={};
    for(const f of SYNC_FIELDS){o[f]=r[f]||"";}
    return o;
  };
  const snapshot=JSON.stringify((contacts||[]).map(c=>({
    id:c.id,
    ...snapOf(c),
    pe:(c.people||[]).map(pp=>({id:pp.id,...snapOf(pp)})),
  })));
  if(lastPushedRef.current===null){lastPushedRef.current=snapshot;return;}
  if(snapshot===lastPushedRef.current)return;
  if(autoPushTimerRef.current)clearTimeout(autoPushTimerRef.current);
  // Debounce window. Was 10s, dropped to 3s — long enough to coalesce a
  // burst of typing on a single field, short enough that a user who edits
  // and refreshes a few seconds later still gets their push fired.
  const PUSH_DEBOUNCE_MS=3000;
  autoPushTimerRef.current=setTimeout(async()=>{
    // Only mark this snapshot as "pushed" once runTwoWaySync resolves. If
    // the sync throws (network blip, provider error, ReferenceError in a
    // refactored push helper, etc.), the next contact change will re-attempt
    // from the same baseline instead of being permanently skipped.
    try{await runTwoWaySync();lastPushedRef.current=snapshot;}
    catch(e){console.warn("[velocity] auto-push wrapper error",e?.message||e,e);}
  },PUSH_DEBOUNCE_MS);
  // beforeunload safety net. If the user refreshes / closes the tab during
  // the debounce window, fire the push immediately as a one-shot. Uses the
  // current snapshot's contacts so any in-flight edits aren't lost on
  // unload. Async/await isn't reliable here (browser kills pending fetches),
  // so the push is best-effort fire-and-forget — the request lands on the
  // wire even if the response is never read.
  const onUnload=()=>{
    if(!autoPushTimerRef.current)return;
    clearTimeout(autoPushTimerRef.current);
    autoPushTimerRef.current=null;
    try{runTwoWaySync();}catch(e){}
  };
  window.addEventListener("beforeunload",onUnload);
  return()=>{
    if(autoPushTimerRef.current)clearTimeout(autoPushTimerRef.current);
    window.removeEventListener("beforeunload",onUnload);
  };
},[contacts,emailUser]);
useEffect(()=>{if(!emailUser)return;const tick=()=>{if(document.hidden)return;const now=Date.now();if(now-lastPulledRef.current<14*60*1000)return;lastPulledRef.current=now;doSyncContacts();};const iv=setInterval(tick,60000);const onVis=()=>{if(!document.hidden){const now=Date.now();if(now-lastPulledRef.current>5*60*1000){lastPulledRef.current=now;doSyncContacts();}}};document.addEventListener("visibilitychange",onVis);return()=>{clearInterval(iv);document.removeEventListener("visibilitychange",onVis);};},[emailUser]);
const TH={textAlign:"left",padding:`12px ${COL_PAD}px`,fontSize:11,fontWeight:600,color:TXTSUB,textTransform:"uppercase",letterSpacing:.5,background:"#eef1f6",position:"sticky",top:0,zIndex:10,boxShadow:`inset 0 1px 0 ${BC}, inset 0 -1px 0 ${BC}`};
const TD={padding:`12.5px ${COL_PAD}px`,fontSize:13,color:TXT,boxShadow:`inset 0 -1px 0 #e5e7eb`};
const[syncMode,setSyncMode]=useState(()=>{try{const v=localStorage.getItem("syncMode");return v&&v!=="bulk"&&["quick","fast","detailed"].includes(v)?v:"quick";}catch(e){return "quick";}});useEffect(()=>{try{if(syncMode!=="bulk")localStorage.setItem("syncMode",syncMode);}catch(e){}},[syncMode]);const syncModeRef=React.useRef(null);const[syncModeOpen,setSyncModeOpen]=useDrop(syncModeRef);const provRef=React.useRef(null);const[provOpen,setProvOpen]=useDrop(provRef);
return<div style={{display:"flex",flexDirection:"column",height:"100%",paddingBottom:sel.size>0?60:0}}>{vm==="sync"?<div style={{background:"#eef1f6",borderBottom:"1px solid #dde1e8",padding:"12px 24px",flexShrink:0}}><div style={{display:"flex",gap:10,alignItems:"center"}}>
<div className="sw" style={{flex:1,minWidth:0}}><div className="sb"><Ic name="Search" size={16} style={{color:"#818cf8"}}/><input placeholder="Name or Company" value={syncSearch} onChange={e=>setSyncSearch(e.target.value)}/>{syncApiSearching&&<span style={{display:"inline-flex",alignItems:"center",marginRight:4}}><span style={{width:12,height:12,border:"2px solid #c4b5fd",borderTopColor:"transparent",borderRadius:"50%",animation:"spin 0.7s linear infinite"}}/></span>}{syncSearch&&<span className="fclear" onClick={()=>setSyncSearch("")}><Ic name="X" size={14}/></span>}</div></div>
<div className="fdd" ref={syncModeRef}><div className={"ftrig"+(syncModeOpen?" open":"")} onClick={()=>setSyncModeOpen(!syncModeOpen)}><div style={{display:"flex",alignItems:"center",gap:8,overflow:"hidden",flex:1}}><Ic name={SYNC_MODES.find(m=>m.key===syncMode).icon} size={SYNC_MODES.find(m=>m.key===syncMode).size||15} style={{color:"#818cf8"}}/><span style={{fontSize:12,color:TXT,whiteSpace:"nowrap",fontWeight:400,overflow:"hidden",textOverflow:"ellipsis"}}>{(()=>{const m=SYNC_MODES.find(m=>m.key===syncMode);return<>{m.label}{m.desc&&<><span>:&nbsp;</span><span style={{color:"#94a3b8"}}>{m.desc}</span></>}</>;})()}</span></div><Ic name="ChevronDown" size={13} style={{color:"#94a3b8",flexShrink:0}}/></div>{syncModeOpen&&<div className="fmenu" style={{maxHeight:"none"}}>{SYNC_MODES.filter(m=>m.key!==syncMode).map(m=><div key={m.key} style={{display:"flex",alignItems:"center",gap:8,padding:"8px 12px",cursor:"pointer",fontSize:12,borderBottom:"1px solid #e8eaef",transition:"background .1s"}} onMouseEnter={e=>{e.currentTarget.style.background="#f5f3ff";}} onMouseLeave={e=>{e.currentTarget.style.background="transparent";}} onClick={()=>{setSyncMode(m.key);setSyncModeOpen(false);}}><Ic name={m.icon} size={m.size||15} style={{color:"#94a3b8"}}/><div style={{flex:1,fontSize:12,color:TXT,fontWeight:400,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>{m.label}{m.desc&&<><span>:&nbsp;</span><span style={{color:"#94a3b8",fontWeight:400}}>{m.desc}</span></>}</div></div>)}</div>}</div>
<div className="fdd"><div className="ftrig" onClick={toggleDismissed}><div style={{display:"flex",alignItems:"center",gap:8,overflow:"hidden",flex:1}}><Ic name="Ban" size={14} style={{color:showDismissed?"#f59e0b":"#818cf8"}}/><span style={{fontSize:12,color:showDismissed?"#f59e0b":TXT,whiteSpace:"nowrap",fontWeight:400}}>{showDismissed?"Hide Dismissed":"Show Dismissed"}</span></div></div></div>
{emailUser?<div className="fdd" ref={provRef}><div className={"ftrig"+(provOpen?" open":"")} onClick={()=>setProvOpen(!provOpen)}><div style={{display:"flex",alignItems:"center",gap:8,overflow:"hidden",flex:1}}>{emailProvider.providerLabel()==="Google"?<svg width="15" height="15" viewBox="0 0 48 48" style={{flexShrink:0}}><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>:<svg width="15" height="15" viewBox="0 0 48 48" style={{flexShrink:0}}><rect fill="#F25022" x="1" y="1" width="21" height="21"/><rect fill="#7FBA00" x="26" y="1" width="21" height="21"/><rect fill="#00A4EF" x="1" y="26" width="21" height="21"/><rect fill="#FFB900" x="26" y="26" width="21" height="21"/></svg>}<span style={{fontSize:12,color:"#22c55e",whiteSpace:"nowrap",fontWeight:400}}>Connected</span></div><Ic name="ChevronDown" size={13} style={{color:"#94a3b8",flexShrink:0}}/></div>{provOpen&&<div className="fmenu"><div className="fopt" style={{color:TXT}} onClick={()=>{setProvOpen(false);if(openConnectModal)openConnectModal();}}>Switch Provider</div><div className="fopt" style={{color:"#ef4444"}} onClick={()=>{setProvOpen(false);if(disconnectProvider)disconnectProvider();}}>Disconnect</div></div>}</div>:<div className="fdd"><div className="ftrig" onClick={()=>{if(openConnectModal)openConnectModal();}}><div style={{display:"flex",alignItems:"center",gap:8,overflow:"hidden",flex:1}}><Ic name="Globe" size={15} style={{color:"#818cf8"}}/><span style={{color:"#94a3b8",fontSize:12,fontWeight:400}}>Connect Provider</span></div></div></div>}
</div></div>:<div style={{background:"#eef1f6",borderBottom:"1px solid #dde1e8",padding:"12px 24px",flexShrink:0}}><div style={{display:"flex",gap:10,alignItems:"center"}}><SearchBox search={search} setSearch={setSearch} contacts={contacts} onSelect={handleSearchSelect}/><StatusFilter selected={fS} onChange={setFS}/><MultiFilter label="Type" icon="UserType" options={types} selected={fT} onChange={setFT}/><MultiFilter label="Tags" icon="Tag" options={tags} selected={fTg} onChange={setFTg}/><MultiFilter label="Source" icon="Globe" options={sources} selected={fSo} onChange={setFSo}/></div></div>}
{vm==="sync"?<><div style={{padding:"20px 24px",display:"flex",alignItems:"center"}}>
  <div style={{display:"flex",gap:6,width:130}}>{["list","grid","pipeline","sync"].map(v=><Tip key={v} text={v==="list"?"List View":v==="grid"?"Grid View":v==="pipeline"?"Client Pipeline":"Sync Contacts"} pos="top"><button className={"vbtn"+(vm===v?" on":"")} onClick={()=>handleViewClick(v)}><Ic name={v==="list"?"List":v==="grid"?"Grid":v==="pipeline"?"Signal":"Sync"} size={v==="pipeline"?15:13}/></button></Tip>)}</div>
  <div style={{flex:1,textAlign:"center"}}>{(()=>{
    // Title rules:
    //   Dismissed view → straight count of dismissed cards
    //   Sync view, column empty → "All Contacts Synced" (the body restates this)
    //   Sync view, column populated → "X Synced <Provider> Contacts" with a
    //     tooltip explaining the meaning + sort. Earlier versions tried "X of
    //     Y" but Y (total provider directory size) couldn't honestly report
    //     progress: it ignored dismissed and contacts matched on email/phone.
    //     Provider label is included for clarity when an agent has both Google
    //     and Microsoft 365 personas across sessions.
    const dismissedTitle=()=>(dismissedContacts||[]).length+" Dismissed Contact"+((dismissedContacts||[]).length!==1?"s":"");
    if(showDismissed)return<span style={{fontSize:13,fontWeight:600,color:"#94a3b8"}}>{dismissedTitle()}</span>;
    if(syncList.length===0)return<span style={{fontSize:13,fontWeight:600,color:"#94a3b8"}}>All Contacts Synced</span>;
    const provider=(emailProvider&&emailProvider.providerLabel&&emailProvider.providerLabel())||"";
    const titleText=syncList.length+" Synced "+(provider?provider+" ":"")+"Contact"+(syncList.length!==1?"s":"");
    // Title carries the count; the (i) info-icon to the right reveals the
    // qualifier on hover. Discoverable but unobtrusive — no other titles in
    // the app have hover behavior, so an explicit affordance is needed to
    // signal "more info available." Mirrors the dashboard module-title
    // pattern (see dashboard-page.jsx — same Ic name="Info" inside a Tip).
    // Info pill — identical to the dashboard's New Leads info button (see
    // dashboard-page.jsx ModuleCard's headerRight for the canonical version).
    // Gray circle with a white italic Times "i", turns brand-purple on hover.
    // Persistent tooltip stays open as long as the cursor is on the pill.
    return<span style={{display:"inline-flex",alignItems:"center",gap:5}}>
      <span style={{fontSize:13,fontWeight:600,color:"#94a3b8"}}>{titleText}</span>
      <Tip text="Contacts Not Yet Imported or Dismissed · Sorted by Date Last Updated" pos="top" delay={400} portal={true} persistent={true}>
        <span style={{display:"inline-flex",alignItems:"center",justifyContent:"center",width:17,height:17,borderRadius:"50%",background:"#cbd5e1",color:"#fff",cursor:"pointer",fontSize:11,fontWeight:700,fontFamily:"'Times New Roman', Georgia, serif",lineHeight:1,fontStyle:"italic",userSelect:"none",paddingTop:1,boxSizing:"border-box",transition:"background .15s"}} onMouseEnter={e=>{e.currentTarget.style.background="#5a52e0";}} onMouseLeave={e=>{e.currentTarget.style.background="#cbd5e1";}}>i</span>
      </Tip>
    </span>;
  })()}</div>
  <div style={{width:200,display:"flex",justifyContent:"flex-end",gap:6}}><Tip text="Sync Now" pos="top"><button className="vbtn" onClick={()=>{if(!emailUser){if(openConnectModal)openConnectModal();return;}if(syncLoading)return;lastPulledRef.current=Date.now();doSyncContacts(null);}} style={syncLoading?{opacity:.6,cursor:"wait"}:{}}><Ic name="Sync" size={13} style={syncLoading?{animation:"spin 1s linear infinite"}:{}}/></button></Tip>{false&&<button onClick={()=>{try{const ds=JSON.parse(localStorage.getItem("syncDismissed")||"[]");const dups=[];const bySyncId=new Map();contacts.forEach(c=>{if(c.syncId){if(bySyncId.has(c.syncId))dups.push({syncId:c.syncId,name:c.name});bySyncId.set(c.syncId,c);}});const inBoth=[];syncList.forEach(s=>{const m=contacts.find(c=>c.syncId===s.id||(c.email&&s.email&&c.email.toLowerCase()===s.email.toLowerCase()));if(m)inBoth.push({syncId:s.id,name:s.name,contactId:m.id,contactSyncId:m.syncId||"(none)"});});const out={dismissed:ds,contactsCount:contacts.length,syncListCount:syncList.length,allSyncRefCount:(allSyncRef.current||[]).length,draftImport:draftImport?{id:draftImport.id,syncId:draftImport.syncId,name:draftImport.name}:null,duplicateContactsBySyncId:dups,inBothSyncListAndContacts:inBoth};const txt=JSON.stringify(out,null,2);const overlay=document.createElement("div");overlay.style.cssText="position:fixed;inset:0;background:rgba(0,0,0,.7);z-index:99999;display:flex;align-items:center;justify-content:center;padding:40px";const box=document.createElement("div");box.style.cssText="background:#0f1720;color:#a7f3d0;border-radius:10px;width:100%;max-width:900px;max-height:90vh;display:flex;flex-direction:column;box-shadow:0 24px 60px rgba(0,0,0,.6)";const header=document.createElement("div");header.style.cssText="display:flex;justify-content:space-between;align-items:center;padding:14px 20px;border-bottom:1px solid #1f2937";header.innerHTML='<div style="color:#fff;font-weight:700;font-size:14px">Debug State</div>';const btns=document.createElement("div");btns.style.cssText="display:flex;gap:8px";const copyBtn=document.createElement("button");copyBtn.textContent="Copy";copyBtn.style.cssText="padding:6px 14px;background:#5a52e0;color:#fff;border:none;border-radius:5px;cursor:pointer;font-weight:600;font-size:12px";copyBtn.onclick=()=>{navigator.clipboard.writeText(txt).then(()=>{copyBtn.textContent="Copied!";setTimeout(()=>copyBtn.textContent="Copy",1500);});};const closeBtn=document.createElement("button");closeBtn.textContent="Close";closeBtn.style.cssText="padding:6px 14px;background:#374151;color:#fff;border:none;border-radius:5px;cursor:pointer;font-weight:600;font-size:12px";closeBtn.onclick=()=>overlay.remove();btns.appendChild(copyBtn);btns.appendChild(closeBtn);header.appendChild(btns);const pre=document.createElement("pre");pre.textContent=txt;pre.style.cssText="margin:0;padding:20px;overflow:auto;font-size:12px;line-height:1.6;font-family:monospace;flex:1;white-space:pre-wrap;user-select:text";box.appendChild(header);box.appendChild(pre);overlay.appendChild(box);overlay.onclick=e=>{if(e.target===overlay)overlay.remove();};document.body.appendChild(overlay);}catch(err){alert("Debug error: "+err.message);}}} style={{height:30,padding:"0 12px",fontSize:11,fontWeight:700,letterSpacing:".04em",border:"2px solid #dc2626",borderRadius:5,background:"#dc2626",color:"#fff",cursor:"pointer",textTransform:"uppercase"}}>Debug</button>}<Tip text="Add Contact" pos="top"><button className="vbtn on vbtn-add" onClick={()=>setModal("add")}><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg></button></Tip></div>
</div><SyncBoard contacts={draftImport?[...fl,draftImport]:fl} onChangeStatus={chSt} onClickContact={onViewContact} syncContacts={syncList} onOpenImport={doImp} onDismissSync={disSync} onDeleteSync={delSync} onDeleteCrmContact={del} onContactAction={save} onImportSync={impSync} onCreateDraftImport={createDraftImport} onCommitDraftImport={commitDraftImport} draftImportId={draftImport?draftImport.id:null} draftSyncId={draftImport?draftImport.syncId:null} onCancelImport={cancelImport} onMarkPendingImport={markPendingImport} editModalContact={modal} onUpdateImported={updateImported} onMergeSync={mergeSync} syncLoading={syncLoading} syncNextPage={allSyncRef.current.length>recentLimit?"more":syncNextPage} onLoadMoreSync={()=>{if(allSyncRef.current.length>recentLimit){const nl=recentLimit+RECENT_PAGE_SIZE;setRecentLimit(nl);setSyncList(applySyncFilter(allSyncRef.current,nl));}else{doSyncContacts(syncNextPage);}}} emailUser={emailUser} seenSyncIdsRef={seenSyncIdsRef} seenDismissedIdsRef={seenDismissedIdsRef} dismissedContacts={dismissedContacts} dismissedCount={dismissedCount} showDismissed={showDismissed} onToggleDismissed={toggleDismissed} onRestoreSync={restoreSync} syncSearch={syncSearch} onSyncSearchChange={setSyncSearch} syncApiSearching={syncApiSearching} tags={tags} sources={sources} types={types} mode={syncMode} onModeReset={()=>setSyncMode("quick")} onOpenEditModal={(c,anchor)=>{if(c){setModal(c);setModalAnchorTop(anchor||null);}}} onManageTypes={()=>setCfManage({title:"Manage Types",items:types,onAdd:addType,onRename:renType,onDelete:delType,contacts,contactKey:"types",icon:"UserType"})} onManageSources={()=>setCfManage({title:"Manage Sources",items:sources,onAdd:addSource,onRename:renSource,onDelete:delSource,contacts,contactKey:"source",icon:"Globe"})} onAddTag={addTag}/></>:vm==="pipeline"?<><div style={{padding:"20px 24px",display:"flex",alignItems:"center"}}>
  <div style={{display:"flex",gap:6,width:130}}>{["list","grid","pipeline","sync"].map(v=><Tip key={v} text={v==="list"?"List View":v==="grid"?"Grid View":v==="pipeline"?"Client Pipeline":"Sync Contacts"} pos="top"><button className={"vbtn"+(vm===v?" on":"")} onClick={()=>handleViewClick(v)}><Ic name={v==="list"?"List":v==="grid"?"Grid":v==="pipeline"?"Signal":"Sync"} size={v==="pipeline"?15:13}/></button></Tip>)}</div>
  <div style={{flex:1,textAlign:"center"}}><span style={{fontSize:13,fontWeight:600,color:"#94a3b8"}}>{fl.length} Contact{fl.length!==1?"s":""}</span></div>
  <div style={{width:130,display:"flex",justifyContent:"flex-end",gap:8,alignItems:"center"}}>
    <OnlineFilterButton active={onlineFilter} onToggle={()=>setOnlineFilter(v=>!v)}/>
    <Tip text="Add Contact" pos="top"><button className="vbtn on vbtn-add" onClick={()=>setModal("add")}><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg></button></Tip>
  </div>
</div><ClientBoard contacts={fl} onChangeStatus={chSt} onClickContact={onViewContact}/></>:vm==="grid"?<><div style={{padding:"20px 24px",display:"flex",alignItems:"center"}}>
  <div style={{display:"flex",gap:6,width:130}}>{["list","grid","pipeline","sync"].map(v=><Tip key={v} text={v==="list"?"List View":v==="grid"?"Grid View":v==="pipeline"?"Client Pipeline":"Sync Contacts"} pos="top"><button className={"vbtn"+(vm===v?" on":"")} onClick={()=>handleViewClick(v)}><Ic name={v==="list"?"List":v==="grid"?"Grid":v==="pipeline"?"Signal":"Sync"} size={v==="pipeline"?15:13}/></button></Tip>)}</div>
  <div style={{flex:1,textAlign:"center"}}><span style={{fontSize:13,fontWeight:600,color:"#94a3b8"}}>{fl.length} Contact{fl.length!==1?"s":""}</span></div>
  <div style={{width:130,display:"flex",justifyContent:"flex-end",gap:8,alignItems:"center"}}>
    <OnlineFilterButton active={onlineFilter} onToggle={()=>setOnlineFilter(v=>!v)}/>
    <Tip text="Add Contact" pos="top"><button className="vbtn on vbtn-add" onClick={()=>setModal("add")}><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg></button></Tip>
  </div>
</div><div style={{flex:1,overflow:"auto"}}><GridView contacts={fl} onViewContact={onViewContact} activities={activities} sel={sel} togSel={togSel}/></div></>:
<div style={{flex:1,display:"flex",flexDirection:"column",minHeight:0}}>
<div style={{padding:"20px 24px",display:"flex",alignItems:"center",flexShrink:0}}>
  <div style={{display:"flex",gap:6,width:130}}>{["list","grid","pipeline","sync"].map(v=><Tip key={v} text={v==="list"?"List View":v==="grid"?"Grid View":v==="pipeline"?"Client Pipeline":"Sync Contacts"} pos="top"><button className={"vbtn"+(vm===v?" on":"")} onClick={()=>handleViewClick(v)}><Ic name={v==="list"?"List":v==="grid"?"Grid":v==="pipeline"?"Signal":"Sync"} size={v==="pipeline"?15:13}/></button></Tip>)}</div>
  <div style={{flex:1,textAlign:"center"}}><span style={{fontSize:13,fontWeight:600,color:"#94a3b8"}}>{fl.length} Contact{fl.length!==1?"s":""}</span></div>
  <div style={{width:130,display:"flex",justifyContent:"flex-end",gap:8,alignItems:"center"}}>
    <OnlineFilterButton active={onlineFilter} onToggle={()=>setOnlineFilter(v=>!v)}/>
    <Tip text="Add Contact" pos="top"><button className="vbtn on vbtn-add" onClick={()=>setModal("add")}><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg></button></Tip>
  </div>
</div>
<div className="tbl-scroll" style={{flex:1,minHeight:0}}>
<div style={{marginLeft:24,paddingRight:16}}>{(()=>{
const SH=({l,k,w,pl})=>{const a=sk===k;return<th style={{...TH,width:w||COL_REST,paddingLeft:pl!==undefined?pl:COL_PAD,cursor:"pointer",userSelect:"none"}} onClick={()=>togSort(k)}><div style={{display:"flex",alignItems:"center",gap:4}}>{l}<span className="th-arrow" style={{display:"inline-flex",color:a?"#5a52e0":"#cbd5e1",transform:a&&sd2==="desc"?"rotate(180deg)":"",opacity:a?1:0}}><Ic name="ChevronDown" size={11}/></span></div></th>;};
const allSel=pg.length>0&&pg.every(c=>sel.has(c.id));
return<table style={{width:"100%",borderCollapse:"separate",borderSpacing:0,tableLayout:"fixed"}}><colgroup><col style={{width:40}}/><col style={{width:COL_NAME}}/><col style={{width:COL_REST}}/><col style={{width:COL_REST}}/><col style={{width:COL_REST}}/><col style={{width:COL_REST}}/><col style={{width:COL_REST}}/><col style={{width:COL_REST}}/></colgroup><thead><tr>
  <th className="th-first" style={{...TH,width:40,padding:"12px 0",textAlign:"center",cursor:"pointer",borderRadius:"8px 0 0 0",boxShadow:`inset 0 1px 0 ${BC}, inset 0 -1px 0 ${BC}, inset 1px 0 0 ${BC}`}} onClick={()=>{if(allSel){clearSel();}else{const nSel=new Set([...sel,...pg.map(c=>c.id)]);setSel(nSel);}}}><div className={"tbl-chk"+(allSel?" checked":"")}>{allSel?<svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3"><polyline points="20 6 9 17 4 12"/></svg>:<svg className="chk-ghost" width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="#94a3b8" strokeWidth="3"><polyline points="20 6 9 17 4 12"/></svg>}</div></th>
  <SH l="Name" k="name" w={COL_NAME}/>
  <SH l="Phone" k="phone"/>
  <SH l="Status" k="status" pl={16}/>
  <SH l="Type" k="type" pl={16}/>
  <SH l="Source" k="source" pl={16}/>
  <SH l="Last Action" k="lastContact"/>
  <th className="th-last" style={{...TH,width:COL_REST,borderRadius:"0 8px 0 0",boxShadow:`inset 0 1px 0 ${BC}, inset 0 -1px 0 ${BC}, inset -1px 0 0 ${BC}`}}></th>
</tr></thead><tbody>
{pg.map((c,i)=>{
  const la=getLastAction(c.id,activities);
  const isLast=i===pg.length-1;
  const tdFirst={boxShadow:`inset 1px 0 0 ${BC}, inset 0 -1px 0 #e5e7eb`};
  const tdLast={boxShadow:`inset -1px 0 0 ${BC}, inset 0 -1px 0 #e5e7eb`};
  const tdFirstL={boxShadow:`inset 1px 0 0 ${BC}, inset 0 -1px 0 ${BC}`,borderRadius:"0 0 0 8px"};
  const tdLastL={boxShadow:`inset -1px 0 0 ${BC}, inset 0 -1px 0 ${BC}`,borderRadius:"0 0 8px 0"};
  const tdMidL={boxShadow:`inset 0 -1px 0 ${BC}`};
  return<tr key={c.id} className={"trow"+(i%2?" trow-even":"")}>
    <td style={{...TD,padding:"12.5px 0",textAlign:"center",width:40,...(isLast?tdFirstL:tdFirst)}} onClick={e=>{e.stopPropagation();togSel(c.id);}} className="chk-cell">
      <div className={"tbl-chk"+(sel.has(c.id)?" checked":"")}>{sel.has(c.id)?<svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3"><polyline points="20 6 9 17 4 12"/></svg>:<svg className="chk-ghost" width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="#94a3b8" strokeWidth="3"><polyline points="20 6 9 17 4 12"/></svg>}</div>
    </td>
    <td style={{...TD,...(isLast?tdMidL:{}),padding:`12.5px ${ROW_PAD}px 12.5px 4px`,position:"relative"}} className="name-cell">
      <div style={{display:"flex",alignItems:"center",gap:10}}>
        {c.people&&c.people.length>1?(()=>{const po=peopleOpen&&peopleOpen.cid===c.id;const isClick=po&&peopleOpen.mode==="click";const isSearch=po&&peopleOpen.mode==="search";const iconActive=isClick;const subPeople=isSearch?c.people.filter(p=>p.id===peopleOpen.personId):c.people.filter(p=>p.role!=="Primary");return<div style={{position:"relative"}}><div className="nav grp-av" onClick={e=>{e.stopPropagation();if(isClick){setPeopleOpen(null);}else{setPeopleOpen({cid:c.id,mode:"click"});}}} style={{width:34,height:34,borderRadius:"50%",display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0,border:iconActive?"1.5px solid #c7d2fe":"1.5px solid #e2e8f0",cursor:"pointer",transition:"background .15s,border-color .15s,color .15s",color:iconActive?"#5a52e0":"#c0c8d4",...(iconActive?{background:"#eef0ff"}:{})}}><svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" style={{display:"block"}}><path d="M16 11c1.66 0 2.99-1.34 2.99-3S17.66 5 16 5c-1.66 0-3 1.34-3 3s1.34 3 3 3zm-8 0c1.66 0 2.99-1.34 2.99-3S9.66 5 8 5C6.34 5 5 6.34 5 8s1.34 3 3 3zm0 2c-2.33 0-7 1.17-7 3.5V19h14v-2.5c0-2.33-4.67-3.5-7-3.5zm8 0c-.29 0-.62.02-.97.05 1.16.84 1.97 1.97 1.97 3.45V19h6v-2.5c0-2.33-4.67-3.5-7-3.5z"/></svg></div><PresenceDot email={c.email}/>
        {po&&subPeople.length>0&&<div style={{position:"absolute",top:"100%",left:-24,marginTop:12,zIndex:100,overflow:"hidden",padding:"0 20px 24px 20px",transform:"translateY(-1px)"}} onMouseEnter={e=>{const nc=e.currentTarget.closest(".name-cell");if(nc)nc.classList.add("sub-hov");}} onMouseLeave={e=>{const nc=e.currentTarget.closest(".name-cell");if(nc)nc.classList.remove("sub-hov");}}><div ref={peopleRef} style={{background:"#fff",border:"1px solid #d4d4e8",borderRadius:"0 0 6px 6px",boxShadow:"0 10px 24px rgba(0,0,0,.18), -3px 4px 12px rgba(0,0,0,.07), 3px 4px 12px rgba(0,0,0,.07)",whiteSpace:"nowrap"}}>{subPeople.map((p,pi,arr)=><div key={p.id} style={{display:"flex",alignItems:"center",padding:"11px 14px 11px 0",cursor:"pointer",fontSize:12,transition:"background .1s",borderBottom:pi<arr.length-1?"1px solid #e8eaef":"none",borderRadius:pi===arr.length-1?"0 0 6px 6px":""}} onClick={e=>{e.stopPropagation();setPeopleOpen(null);onViewContact(c,p.id);}} onMouseEnter={e=>{e.currentTarget.style.background="#f5f3ff";const ic=e.currentTarget.querySelector('.sub-link');if(ic)ic.style.color="#5a52e0";}} onMouseLeave={e=>{e.currentTarget.style.background="";const ic=e.currentTarget.querySelector('.sub-link');if(ic)ic.style.color=isSearch?"#5a52e0":"#b0b8c4";}}><div style={{width:47,display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0,paddingRight:4}}><span className="sub-link" style={{display:"inline-flex",color:isSearch?"#5a52e0":"#b0b8c4",transition:"color .15s"}}><Ic name="Link" size={14}/></span></div><span style={{fontWeight:600,color:TXTNAME,display:"inline-block",width:subNameW}}>{p.name||"Unnamed"}</span><span style={{display:"flex",alignItems:"center",gap:5,fontSize:12,color:TXT}}>{p.phone1?<PhI type={p.phone1Type}/>:null}{p.phone1||""}</span></div>)}</div></div>}</div>;})():<div style={{position:"relative"}}><AV name={c.name}/><PresenceDot email={c.email}/></div>}
        <div style={{minWidth:0,cursor:"pointer",display:"flex",alignItems:"center",gap:8,flex:1}} onClick={()=>onViewContact(c)}>
          <div style={{minWidth:0,flex:1}}>
            <div className="cname" style={{fontWeight:600,color:TXTNAME,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>{c.displayAs==="company"&&c.company?c.company:c.name}</div>
            <div style={{fontSize:11,color:TXTSUB,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>{c.displayAs==="company"&&c.company?c.name:c.email}</div>
          </div>
          <UnreadDot email={c.email}/>
        </div>
      </div>
    </td>
    <td style={{...TD,...(isLast?tdMidL:{})}}><span style={{display:"flex",alignItems:"center",gap:5,fontSize:12}}>{c.phone1?<PhI type={c.phone1Type}/>:null}{c.phone1}</span></td>
    <td style={{...TD,...(isLast?tdMidL:{}),padding:"8px 4px 8px 4px"}}><StatusCell value={c.status} options={STATUSES} onUpdate={v=>chSt(c.id,v)}/></td>
    <td style={{...TD,...(isLast?tdMidL:{}),padding:"8px 4px 8px 4px"}}><MultiCell values={c.types} options={types} onUpdate={v=>uF(c.id,"types",v)} manageProps={{title:"Manage Types",items:types,onAdd:addType,onRename:renType,onDelete:delType,contacts:contacts,contactKey:"types",icon:"UserType"}}/></td>
    <td style={{...TD,...(isLast?tdMidL:{}),padding:"8px 4px 8px 4px"}}><SourceCell value={c.source} options={sources} onUpdate={v=>uF(c.id,"source",v)} manageProps={{title:"Manage Sources",items:sources,onAdd:addSource,onRename:renSource,onDelete:delSource,contacts:contacts,contactKey:"source",icon:"Globe"}}/></td>
    <td style={{...TD,...(isLast?tdMidL:{}),cursor:la?"pointer":"default"}}
      onClick={e=>{e.stopPropagation();if(la&&ACT_TYPE_TO_KEY[la.t])setActModal({contact:c,action:ACT_TYPE_TO_KEY[la.t]});}}
      onMouseEnter={e=>{if(la){const inner=e.currentTarget.querySelector('.la-inner');if(inner)inner.style.color="#5a52e0";const sub=e.currentTarget.querySelector('.la-sub');if(sub)sub.style.color="rgba(90,82,224,0.55)";const ic=e.currentTarget.querySelector('.la-ic');if(ic)ic.style.opacity="1";}}}
      onMouseLeave={e=>{const inner=e.currentTarget.querySelector('.la-inner');if(inner)inner.style.color=TXT;const sub=e.currentTarget.querySelector('.la-sub');if(sub)sub.style.color=TXTSUB;const ic=e.currentTarget.querySelector('.la-ic');if(ic)ic.style.opacity=".5";}}>
      {la?<div className="la-inner" style={{display:"flex",alignItems:"center",gap:5,color:TXT,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis",transition:"color .15s"}}>
        <span className="la-ic" style={{opacity:.5,display:"inline-flex",alignItems:"center",flexShrink:0,width:14,height:14,transition:"opacity .15s"}}><ActIc type={la.t} size={14} style={{color:"currentColor"}}/></span>
        <span style={{fontSize:12}}>{fmtD(la.d)}</span>
        <span className="la-sub" style={{fontSize:12,color:TXTSUB,transition:"color .15s"}}>{la.sub||la.t}</span>
      </div>:<span style={{fontSize:12,color:TXT}}>{fmtD(c.lastContact)}</span>}
    </td>
    <td style={{...TD,padding:`10px ${ROW_PAD}px 10px 6px`,...(isLast?tdLastL:tdLast)}}>
      <div style={{display:"flex",gap:6,alignItems:"center",justifyContent:"flex-end"}}>
        <QuickActions contact={c} onAction={(c2,act)=>setActModal({contact:c2,action:act})}/>
        <TagIconBtn contact={c} allTags={tags} onUpdate={uTags} onAddTag={addTag} onDeleteTag={delTag}/>
        <Tip text="Edit" pos="top"><button className="aicon" onClick={()=>setModal(c)}><Ic name="Edit" size={13}/></button></Tip>
        <Tip text="Delete" pos="top"><button className="aicon aicon-danger" onClick={()=>setDeleteContactTarget(c)}><Ic name="Trash" size={13}/></button></Tip>
      </div>
    </td>
  </tr>;
})}
{!fl.length&&<tr><td colSpan={8} style={{...TD,padding:40,textAlign:"center",color:TXTSUB,boxShadow:`inset 1px 0 0 ${BC}, inset -1px 0 0 ${BC}, inset 0 -1px 0 ${BC}`,borderRadius:"0 0 8px 8px"}}>No contacts found</td></tr>}
</tbody></table>;})()}</div>
{pgs>1&&<div style={{display:"flex",justifyContent:"center",padding:"24px 0",gap:4}}><button className="pbtn" disabled={page===1} onClick={()=>setPage(page-1)}><Ic name="ChevronLeft" size={15}/></button>{Array.from({length:Math.min(pgs,5)},(_,i)=>i+Math.max(1,Math.min(page-2,pgs-4))).map(p2=><button key={p2} className={"pbtn"+(p2===page?" on":"")} onClick={()=>setPage(p2)}>{p2}</button>)}<button className="pbtn" disabled={page===pgs} onClick={()=>setPage(page+1)}><Ic name="ChevronRight" size={15}/></button></div>}
</div></div>}
{showImp&&<Modal title="Import Contacts" onClose={()=>setShowImp(false)} wide><p style={{fontSize:13,color:TXT,marginBottom:16}}>Choose a source to import contacts.</p><div style={{display:"grid",gridTemplateColumns:"repeat(3,1fr)",gap:12,marginBottom:20}}>{IMP_SRC.map(src=>{const isGoogle=src.key==="google";const connected=isGoogle&&emailUser;return<div key={src.key} style={{display:"flex",flexDirection:"column",alignItems:"center",gap:10,padding:"20px 16px",borderRadius:8,border:connected?"1.5px solid #22c55e":"1.5px solid #e2e8f0",background:"#fff",cursor:"pointer",position:"relative"}} onClick={()=>{if(isGoogle&&emailUser){doSyncContacts();setShowImp(false);}else{doImp();setShowImp(false);}}} onMouseEnter={e=>e.currentTarget.style.borderColor=connected?"#16a34a":"#a5b4fc"} onMouseLeave={e=>e.currentTarget.style.borderColor=connected?"#22c55e":"#e2e8f0"}>{connected&&<div style={{position:"absolute",top:8,right:8,width:8,height:8,borderRadius:"50%",background:"#22c55e"}}/>}<div style={{width:44,height:44,borderRadius:10,background:src.color+"14",display:"flex",alignItems:"center",justifyContent:"center",fontSize:22}}>{src.emoji}</div><div style={{fontSize:11,fontWeight:600,color:TXTNAME}}>{src.label}</div><div style={{fontSize:10,color:TXTSUB}}>{connected?"Connected":src.sub}</div></div>;})}</div></Modal>}
{deleteContactTarget&&<DeleteContactModal contact={deleteContactTarget} person={null} onClose={()=>setDeleteContactTarget(null)} onConfirm={r=>{setDeleteContactTarget(null);save(r);}}/>}
{modal&&<ContactForm contact={modal==="add"?null:modal} personId={modal&&modal.personId?modal.personId:null} anchorTop={modalAnchorTop} onSave={r=>{pendingImportRef.current=null;save(r);}} onClose={()=>{const pid=pendingImportRef.current;const mid=modal&&modal.id;setModal(null);setModalAnchorTop(null);if(pid&&mid&&pid===mid){requestAnimationFrame(()=>{requestAnimationFrame(()=>{if(typeof window.__crmFlyBack==="function"){window.__crmFlyBack(pid);}else{cancelImport(pid);}});});}}} sources={sources} types={types} tags={tags} contacts={contacts}
onManageTypes={()=>setCfManage({title:"Manage Types",items:types,onAdd:addType,onRename:renType,onDelete:delType,contacts,contactKey:"types",icon:"UserType"})}
onManageTags={()=>setCfManage({title:"Manage Tags",items:tags,onAdd:addTag,onRename:(o,n)=>{setTags(p=>p.map(x=>x===o?n:x).sort());setContacts(p=>p.map(c=>c.tags?.includes(o)?{...c,tags:c.tags.map(t=>t===o?n:t)}:c));},onDelete:delTag,contacts,contactKey:"tags",icon:"Tag"})}
onManageSources={()=>setCfManage({title:"Manage Sources",items:sources,onAdd:addSource,onRename:renSource,onDelete:delSource,contacts,contactKey:"source",icon:"Globe"})}
/>}
{cfManage&&<ManageListModal open={true} onClose={()=>setCfManage(null)} title={cfManage.title} icon={cfManage.icon} items={cfManage.items} onAdd={cfManage.onAdd} onRename={cfManage.onRename} onDelete={cfManage.onDelete} contacts={cfManage.contacts} contactKey={cfManage.contactKey} zIndex={1100}/>}
{actModal&&actModal.action==="email"&&<EmailComposer contact={actModal.contact} onClose={()=>setActModal(null)} onLog={onLogActivity}/>}
{actModal&&actModal.action!=="email"&&<ActivityModalShared contact={actModal.contact} action={actModal.action} onClose={()=>setActModal(null)} onLog={onLogActivity}/>}
{sel.size>0&&<ContactsBulkBar count={sel.size} onClear={clearSel} onStatus={bulkSetStatus} onType={bulkSetType} onTag={bulkSetTag} onDelete={bulkDel} statuses={STATUSES} types={types} tags={tags} onAddTag={addTag} onDeleteTag={delTag} onBulkApplyTags={bulkApplyTags} onBulkReplaceTags={bulkReplaceTags}/>}
{mergeModal&&(()=>{const STAR_M=<svg width="12" height="12" viewBox="0 0 24 24" fill="#F4BD58" stroke="none" style={{flexShrink:0}}><path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"/></svg>;const tName=mergeModal.targetContact.displayAs==="company"&&mergeModal.targetContact.company?mergeModal.targetContact.company:mergeModal.targetContact.name;return<div style={{position:"fixed",inset:0,background:"rgba(0,0,0,.35)",display:"flex",alignItems:"center",justifyContent:"center",zIndex:1000,padding:24}} onClick={()=>setMergeModal(null)}><div style={{borderRadius:12,width:"100%",maxWidth:420,boxShadow:"0 20px 60px rgba(0,0,0,.2)",display:"flex",flexDirection:"column",overflow:"hidden"}} onClick={e=>e.stopPropagation()}>
<div style={{background:"#5a52e0",padding:"16px 18px",display:"flex",alignItems:"center",flexShrink:0,position:"relative",WebkitFontSmoothing:"antialiased"}}><div style={{display:"flex",alignItems:"center",gap:8}}><Ic name="Users" size={16} style={{color:"#fff"}}/><span style={{fontSize:12,fontWeight:700,color:"#fff",letterSpacing:".3px",textTransform:"uppercase"}}>Add Person</span></div><span style={{position:"absolute",left:0,right:0,textAlign:"center",fontSize:12,fontWeight:600,color:"rgba(255,255,255,.85)",pointerEvents:"none"}}>{tName}</span><div style={{marginLeft:"auto",cursor:"pointer",color:"rgba(255,255,255,.85)",display:"flex",borderRadius:4,padding:2,transition:"all .15s"}} onMouseEnter={e=>{e.currentTarget.style.color="#fff";e.currentTarget.style.background="rgba(255,255,255,.15)";}} onMouseLeave={e=>{e.currentTarget.style.color="rgba(255,255,255,.85)";e.currentTarget.style.background="transparent";}} onClick={()=>setMergeModal(null)}><Ic name="X" size={15}/></div></div>
<div style={{padding:20,background:"#fafbfc"}}>
<div style={{background:"#fff",borderRadius:8,border:"1px solid #e2e8f0",padding:"14px 16px",marginBottom:16}}><div style={{display:"flex",alignItems:"center",gap:10}}><div style={{width:36,height:36,borderRadius:"50%",background:"#ede9fe",display:"flex",alignItems:"center",justifyContent:"center",fontSize:12,fontWeight:700,color:"#5a52e0",flexShrink:0}}>{(mergeModal.syncContact.name||"?").split(" ").map(w=>w[0]).join("").slice(0,2)}</div><div style={{flex:1,minWidth:0}}><div style={{fontSize:13,fontWeight:600,color:TXTNAME}}>{mergeModal.syncContact.name}</div>{mergeModal.syncContact.email&&<div style={{fontSize:11,color:TXTSUB,marginTop:1}}>{mergeModal.syncContact.email}</div>}{(mergeModal.syncContact.phone1||mergeModal.syncContact.phone)&&<div style={{fontSize:11,color:TXTSUB,marginTop:1}}>{mergeModal.syncContact.phone1||mergeModal.syncContact.phone}</div>}</div></div></div>
<label style={{fontSize:11,fontWeight:600,color:"#94a3b8",marginBottom:8,display:"block",letterSpacing:".5px",textTransform:"uppercase"}}>Relationship</label>
<div ref={mergeRoleRef} style={{position:"relative",marginBottom:0}}><div onClick={()=>setMergeRoleOpen(!mergeRoleOpen)} style={{width:"100%",padding:"9px 12px",borderRadius:6,border:"1px solid "+(mergeRoleOpen?"#a5b4fc":"#d4d4e8"),fontSize:13,color:mergeRole?TXTNAME:"#94a3b8",background:"#fff",cursor:"pointer",display:"flex",alignItems:"center",justifyContent:"space-between",transition:"border-color .15s"}}><span>{mergeRole==="Primary"?"Change to Primary Contact":mergeRole||"Select"}</span><span style={{color:"#94a3b8",display:"flex",transition:"transform .2s",transform:mergeRoleOpen?"rotate(180deg)":"",marginRight:2}}><Ic name="ChevronDown" size={13}/></span></div>{mergeRoleOpen&&<div style={{position:"absolute",top:"100%",left:0,right:0,marginTop:4,background:"#fff",borderRadius:6,border:"1px solid #e2e8f0",boxShadow:"0 4px 12px rgba(0,0,0,.1)",zIndex:10,maxHeight:200,overflowY:"auto"}}>{MERGE_ROLES.map(r=><div key={r} onClick={()=>{setMergeRole(r);setMergeRoleOpen(false);}} style={{padding:"8px 12px",fontSize:12,color:mergeRole===r?"#5a52e0":"#64748b",fontWeight:mergeRole===r?600:400,background:mergeRole===r?"#f5f3ff":"",cursor:"pointer",display:"flex",alignItems:"center",gap:6,transition:"background .1s"}} onMouseEnter={e=>{if(mergeRole!==r)e.currentTarget.style.background="#f8fafc";}} onMouseLeave={e=>{if(mergeRole!==r)e.currentTarget.style.background="";}}>{r==="Primary"&&STAR_M}<span>{r==="Primary"?"Change to Primary Contact":r}</span></div>)}</div>}</div>
</div>
<div style={{borderTop:"1px solid #d4d4e8",padding:"14px 24px",display:"flex",justifyContent:"center",background:"#e6e9f0",flexShrink:0,borderRadius:"0 0 12px 12px"}}><button onClick={()=>{if(!mergeRole)return;confirmMerge();}} style={{height:34,padding:"0 28px",fontSize:11,fontWeight:600,letterSpacing:".04em",border:"1px solid #b0b8c4",borderRadius:5,background:"#f8f9fb",color:mergeRole?"#a0a8b8":"#ccc",cursor:mergeRole?"pointer":"default",display:"inline-flex",alignItems:"center",justifyContent:"center",transition:"all .15s",textTransform:"uppercase"}} onMouseEnter={e=>{if(mergeRole){e.currentTarget.style.background="#5a52e0";e.currentTarget.style.color="#fff";e.currentTarget.style.borderColor="#5a52e0";}}} onMouseLeave={e=>{e.currentTarget.style.background="#f8f9fb";e.currentTarget.style.color=mergeRole?"#a0a8b8":"#ccc";e.currentTarget.style.borderColor="#b0b8c4";}}>ADD PERSON</button></div>
</div></div>;})()}
</div>;}

function ContactsBulkBar({count,onClear,onStatus,onType,onTag,onDelete,statuses,types,tags,onAddTag,onDeleteTag,onBulkApplyTags,onBulkReplaceTags}){
const ref=React.useRef(null);const[dd,setDd]=useState(null);
const[tagModal,setTagModal]=useState(false);
const TAG_ICON=<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M20.59 13.41l-7.17 7.17a2 2 0 01-2.83 0L2 12V2h10l8.59 8.59a2 2 0 010 2.82z"/><line x1="7" y1="7" x2="7.01" y2="7"/></svg>;
const selLabel=count+" Contact"+(count!==1?"s":"");
const actions=[
  {key:"status",label:"Status",icon:"Signal",sz:15,opts:statuses,onPick:onStatus},
  {key:"type",label:"Type",icon:"UserType",sz:16,opts:types,onPick:onType},
  {key:"tag",label:"Tags",icon:"Tag",sz:15},
  {key:"delete",label:"Delete",icon:"Trash",sz:16},
];
return<div style={{position:"fixed",left:0,right:0,bottom:0,zIndex:1100,padding:"18px 34px",background:"#1A1A1A",borderTop:"2px solid #5a52e0",display:"flex",alignItems:"center",gap:16}}>
  <div style={{display:"flex",alignItems:"center",gap:8,minWidth:0}}>
    <div style={{minWidth:24,height:24,borderRadius:999,background:"#F4BD58",display:"flex",alignItems:"center",justifyContent:"center",padding:"0 7px",fontSize:11,fontWeight:700,color:"#1A1A1A",lineHeight:1}}>{count}</div>
    <span style={{fontSize:11,fontWeight:700,color:"#fff",letterSpacing:".04em",textTransform:"uppercase"}}>Contacts</span>
  </div>
  <div style={{flex:1,display:"flex",justifyContent:"center",gap:16,flexWrap:"wrap",position:"relative"}}>
    {actions.map(a=><div key={a.key} style={{position:"relative"}}>
      <button type="button" onClick={()=>{if(a.key==="delete"){onDelete();return;}if(a.key==="tag"){setTagModal(true);return;}setDd(dd===a.key?null:a.key);}} style={{height:36,minWidth:132,padding:"0 14px",borderRadius:5,border:"1px solid #414141",background:"#1A1A1A",color:"#fff",display:"flex",alignItems:"center",justifyContent:"center",gap:8,fontSize:11,fontWeight:700,letterSpacing:".04em",textTransform:"uppercase",cursor:"pointer",transition:"all .15s"}} onMouseEnter={e=>{e.currentTarget.style.background="#000";e.currentTarget.style.color="#F4BD58";const svg=e.currentTarget.querySelector('.bulk-ic svg');if(svg)svg.style.color="#F4BD58";}} onMouseLeave={e=>{e.currentTarget.style.background="#1A1A1A";e.currentTarget.style.color="#fff";const svg=e.currentTarget.querySelector('.bulk-ic svg');if(svg)svg.style.color="#818cf8";}}>
        <span className="bulk-ic" style={{display:"flex",alignItems:"center"}}><Ic name={a.icon} size={a.sz} style={{color:"#818cf8"}}/></span>
        <span>{a.label}</span>
      </button>
      {dd===a.key&&a.opts&&<div style={{position:"absolute",bottom:"100%",left:0,marginBottom:6,background:"#fff",borderRadius:8,boxShadow:"0 4px 20px rgba(0,0,0,.18)",minWidth:160,maxHeight:240,overflow:"auto",zIndex:10}}>
        {a.opts.map(o=><div key={o} onClick={()=>{a.onPick(o);setDd(null);}} style={{padding:"8px 14px",fontSize:12,color:TXTNAME,cursor:"pointer"}} onMouseEnter={e=>e.currentTarget.style.background="#f0f4ff"} onMouseLeave={e=>e.currentTarget.style.background="transparent"}>{o}</div>)}
      </div>}
    </div>)}
  </div>
  <button type="button" onClick={onClear} style={{width:36,height:36,borderRadius:5,border:"1px solid #414141",background:"#1A1A1A",display:"flex",alignItems:"center",justifyContent:"center",cursor:"pointer",flexShrink:0,transition:"all .15s"}} onMouseEnter={e=>{e.currentTarget.style.background="#000";e.currentTarget.querySelector('svg').style.color="#F4BD58";}} onMouseLeave={e=>{e.currentTarget.style.background="#1A1A1A";e.currentTarget.querySelector('svg').style.color="#fff";}}>
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{color:"#fff"}}><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
  </button>
  {tagModal&&<TwoColModal open={tagModal} onClose={()=>setTagModal(false)} title="Tags" icon={TAG_ICON} contactName={selLabel} allItems={tags} assigned={[]} onToggle={()=>{}} onAddNew={onAddTag} onDelete={onDeleteTag} singularLabel="Tag" newPlaceholder="Add Tag" batchMode onBulkApply={onBulkApplyTags} onBulkReplace={onBulkReplaceTags}/>}
</div>;}

Object.assign(window,{ContactForm,GridView,ContactsPage,UnreadDot,PresenceDot});
