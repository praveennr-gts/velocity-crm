// ─────────────────────────────────────────────────────────────────
// InboxPage — Gmail/Outlook-style two-pane inbox for the Contacts
// section. Surfaces every email + text conversation the agent has
// had with their contacts, threaded by contact and sorted by most
// recent. Built on the existing activities data model — no new API
// endpoints needed.
//
// Styling matches the Contact-Details Events tab so the visual
// language stays consistent across the CRM (light theme — distinct
// from the social-marketing modal's Aubergine palette which is
// scoped to that modal only).
//
// Phase 1 (this file): read-only triage — list, conversation view,
// search, channel filters, read/unread state.
// Phase 2 (later): reply composer, attachments, multi-channel send.
// ─────────────────────────────────────────────────────────────────
function InboxPage({contacts,activities,onViewContact,setActivities}){
  const{useState,useMemo,useEffect,useRef}=React;
  // Ref on the messages scroll container so we can pin to the bottom after
  // render — matches every modern chat UI (Slack, iMessage, WhatsApp): when
  // you open a thread you land on the LATEST message, not the first one.
  const msgScrollRef=useRef(null);

  // Read state — persisted in localStorage. Two shapes coexist for
  // back-compat:
  //   legacy: { [cid]: ISOstring }                  -- contact-level only
  //   v2:     { [cid]: { _c: ISO, [thread]: ISO } } -- contact + per-thread
  // We always read/write v2 going forward; on first load we migrate the
  // legacy string-per-cid into the v2 _c slot.
  const READ_KEY="velocity:inbox-last-opened";
  const readReducer=()=>{
    try{
      const raw=JSON.parse(localStorage.getItem(READ_KEY))||{};
      const out={};
      for(const cid in raw){
        const v=raw[cid];
        out[cid]=typeof v==="string"?{_c:v}:(v||{});
      }
      return out;
    }catch{return{};}
  };
  const[readMap,setReadMap]=useState(readReducer);
  // markRead(cid) marks the contact-overall as opened.
  // markRead(cid, threadKey) marks just that chat thread as opened.
  const markRead=(cid, threadKey)=>{
    setReadMap(prev=>{
      const cur=prev[cid]||{};
      const now=new Date().toISOString();
      const next={...prev,[cid]: threadKey?{...cur,[threadKey]:now}:{...cur,_c:now}};
      try{localStorage.setItem(READ_KEY,JSON.stringify(next));}catch{}
      return next;
    });
  };
  // Helper: last-opened ts for a given (cid, threadKey) or contact overall.
  const lastOpenedFor=(cid, threadKey)=>{
    const e=readMap[cid]; if(!e) return null;
    if(threadKey&&e[threadKey]) return e[threadKey];
    return e._c||null;
  };

  // Filters + selection state.
  const[search,setSearch]=useState("");
  const[channelFilter,setChannelFilter]=useState("all"); // all | email | text | unread
  const[selectedCid,setSelectedCid]=useState(null);
  // Composer state for the active thread.
  const[replyText,setReplyText]=useState("");
  const[sending,setSending]=useState(false);
  const[sendError,setSendError]=useState(null);
  // Portfolio accountId for the active contact, resolved on demand by
  // matching the contact's email against /accounts/by-agent (cached for
  // the session).
  const accountCacheRef=React.useRef(new Map());   // email → accountId | null
  const[activeAccountId,setActiveAccountId]=useState(null);

  // Compute threads — one row per contact who has ≥1 email/text
  // activity, with their most recent message and unread flag.
  // Treat any activity with these types as a message thread. Chat (web
  // chat / direct message from the visitor portfolio) joins the original
  // Email + Text channels. For Chat rows there is no "Received"/"Sent"
  // subtype — direction is on `.direction` instead.
  const isInbound=(m)=>m.sub==="Received"||(m.t==="Chat"&&m.direction==="inbound");
  // Outbound = the agent sent it (right-side bubble).
  const isOutbound=(m)=>m.sub==="Sent"||(m.t==="Chat"&&m.direction==="outbound");
  const threads=useMemo(()=>{
    const out=[];
    contacts.forEach(c=>{
      const acts=(activities&&activities[c.id])||[];
      const messages=acts.filter(a=>a.t==="Email"||a.t==="Text"||a.t==="Chat");
      if(!messages.length)return;
      // Most recent first.
      messages.sort((a,b)=>{
        const ad=a.dt||a.d||"";
        const bd=b.dt||b.d||"";
        return bd.localeCompare(ad);
      });
      const latest=messages[0];
      // Unread = latest inbound message is newer than last-opened.
      // Uses contact-overall (_c) timestamp since the contact-list row's dot
      // represents "anything new for this contact" regardless of thread.
      const lastInbound=messages.find(isInbound);
      const lastOpened=lastOpenedFor(c.id);
      const unread=!!(lastInbound&&(!lastOpened||(lastInbound.dt||lastInbound.d||"")>lastOpened));
      out.push({
        cid:c.id,
        contact:c,
        name:c.displayAs==="company"&&c.company?c.company:c.name,
        latest,
        messages,
        unread,
        unreadCount:unread?messages.filter(m=>isInbound(m)&&(!lastOpened||(m.dt||m.d||"")>lastOpened)).length:0,
      });
    });
    return out;
  },[contacts,activities,readMap]);

  // Apply search + channel filter.
  const filtered=useMemo(()=>{
    const q=search.trim().toLowerCase();
    return threads.filter(t=>{
      if(channelFilter==="email"&&t.latest.t!=="Email")return false;
      if(channelFilter==="text"&&t.latest.t!=="Text")return false;
      if(channelFilter==="chat"&&t.latest.t!=="Chat")return false;
      if(channelFilter==="unread"&&!t.unread)return false;
      if(q){
        const inName=t.name.toLowerCase().includes(q);
        const inMsg=t.messages.some(m=>(m.m||"").toLowerCase().includes(q));
        if(!inName&&!inMsg)return false;
      }
      return true;
    }).sort((a,b)=>{
      // Unread first, then most-recent. Mirrors Gmail's priority
      // sort and matches what agents expect from a triage view.
      if(a.unread&&!b.unread)return -1;
      if(!a.unread&&b.unread)return 1;
      const ad=a.latest.dt||a.latest.d||"";
      const bd=b.latest.dt||b.latest.d||"";
      return bd.localeCompare(ad);
    });
  },[threads,search,channelFilter]);

  // Auto-select first thread on initial render (or when current
  // selection drops out of the filtered list).
  useEffect(()=>{
    if(!filtered.length){setSelectedCid(null);return;}
    if(!selectedCid||!filtered.find(t=>t.cid===selectedCid)){
      setSelectedCid(filtered[0].cid);
      markRead(filtered[0].cid);
    }
  },[filtered,selectedCid]);

  // Active thread for the right pane.
  const active=useMemo(()=>{
    if(!selectedCid)return null;
    return threads.find(t=>t.cid===selectedCid)||null;
  },[threads,selectedCid]);

  // ── Per-contact chat thread switcher ─────────────────────────────────
  // A single contact can have multiple chat threads (one per listing +
  // a direct thread). Group their Chat activities by subtype so the
  // agent can switch between them in the right pane. "Direct message"
  // is always pinned first; remaining threads sort by most-recent.
  const chatThreadsForActive=useMemo(()=>{
    if(!active)return [];
    const map=new Map();
    for(const m of active.messages){
      if(m.t!=="Chat")continue;
      const key=m.sub||"Direct message";
      const md=m.dt||m.d||"";
      if(!map.has(key)){
        map.set(key,{key, lastDt:md, lastInboundDt:isInbound(m)?md:""});
      } else {
        const ex=map.get(key);
        if(md>ex.lastDt) ex.lastDt=md;
        if(isInbound(m)&&md>(ex.lastInboundDt||"")) ex.lastInboundDt=md;
      }
    }
    // Per-thread unread = latest inbound message in this thread is newer
    // than the per-thread last-opened ts (falls back to contact-overall).
    const withUnread=[...map.values()].map(t=>{
      const opened=lastOpenedFor(active.cid, t.key);
      const unread=!!(t.lastInboundDt&&(!opened||t.lastInboundDt>opened));
      return {...t, unread};
    });
    const all=withUnread.sort((a,b)=>(b.lastDt||"").localeCompare(a.lastDt||""));
    // Pin Direct message first regardless of recency.
    const direct=all.find(t=>t.key==="Direct message");
    const rest=all.filter(t=>t.key!=="Direct message");
    return direct?[direct,...rest]:rest;
  },[active,readMap]);
  const[selectedThreadKey,setSelectedThreadKey]=useState(null);
  // Auto-select: Direct message if present, otherwise the most-recent
  // thread. Resets when the active contact changes.
  useEffect(()=>{
    if(!chatThreadsForActive.length){setSelectedThreadKey(null);return;}
    const direct=chatThreadsForActive.find(t=>t.key==="Direct message");
    const pick=direct?direct.key:chatThreadsForActive[0].key;
    setSelectedThreadKey(pick);
    // Mark the auto-selected thread as opened so the agent doesn't see a
    // phantom dot on the chip they just landed on.
    if(selectedCid) markRead(selectedCid, pick);
  },[selectedCid,chatThreadsForActive.length]);

  // Auto-scroll the conversation pane to the bottom whenever:
  //   • the active contact changes (open a different conversation)
  //   • the selected chat thread changes (switch threads on the same contact)
  //   • a new message arrives (visibleMessages.length grows)
  // We jump to scrollHeight directly (no animation) on contact/thread switch
  // so the agent doesn't see an old-message flash, and use a microtask so the
  // ref points at the just-rendered DOM. Guarded so it's a no-op if the ref
  // isn't mounted (e.g. when no conversation is selected).
  useEffect(()=>{
    const el=msgScrollRef.current;
    if(!el)return;
    // requestAnimationFrame ensures layout has settled after the message
    // bubbles render — without it scrollHeight can be the pre-paint value.
    requestAnimationFrame(()=>{ el.scrollTop=el.scrollHeight; });
  },[selectedCid,selectedThreadKey,/* recompute when message count changes */ activities&&selectedCid?(activities[selectedCid]||[]).length:0]);

  // Filter the active thread's messages by the selected chat thread.
  const visibleMessages=useMemo(()=>{
    if(!active)return [];
    if(!selectedThreadKey)return active.messages;
    return active.messages.filter(m=>m.t==="Chat"&&(m.sub||"Direct message")===selectedThreadKey);
  },[active,selectedThreadKey]);

  // Reply composer's target — the listing id (or null for direct) of
  // the currently SELECTED chat thread.
  const activeChatTarget=useMemo(()=>{
    if(!active||!selectedThreadKey)return null;
    const listingId=selectedThreadKey==="Direct message"?null:selectedThreadKey;
    return { listingId };
  },[active,selectedThreadKey]);

  // Resolve a chat-thread subtype (listing id) → display label. Tries the
  // CRM's own LISTING_DATA first, then the affinity seed (loaded via
  // affinity-data.js). Falls back to "Listing <id>" so we never show a
  // bare cryptic id.
  function resolveListingLabel(id){
    if(!id||id==="Direct message")return "Direct";
    if(window.LISTING_DATA&&Array.isArray(window.LISTING_DATA)){
      const m=window.LISTING_DATA.find(l=>l.id===id);
      if(m&&m.addr)return m.addr;
    }
    if(window.AFFINITY&&typeof window.AFFINITY.findListing==="function"){
      const m=window.AFFINITY.findListing(id);
      if(m&&m.addr)return m.addr;
    }
    return "Listing "+id;
  }

  // Resolve the portfolio accountId for the active contact (by email)
  // so we can POST replies to /listing-messages. Cached per email.
  useEffect(()=>{
    setReplyText("");
    setSendError(null);
    if(!active||!active.contact){setActiveAccountId(null);return;}
    const email=String(active.contact.email||"").trim().toLowerCase();
    if(!email){setActiveAccountId(null);return;}
    const cache=accountCacheRef.current;
    if(cache.has(email)){setActiveAccountId(cache.get(email));return;}
    setActiveAccountId(null);
    (async()=>{
      try{
        if(!window.vPortfolioApi||typeof window.vPortfolioApi.listAccountsForAgent!=="function")return;
        const r=await window.vPortfolioApi.listAccountsForAgent();
        const rows=(r&&r.data)||[];
        // Find row whose primary user / membership emails match. The shape
        // is {accountId, agentId, primaryUserEmail, ...} per row.
        const match=rows.find(row=>(row.primaryUserEmail||row.email||"").trim().toLowerCase()===email);
        const accountId=match?(match.accountId||match.id):null;
        cache.set(email,accountId);
        // Only update if the active contact hasn't changed.
        setActiveAccountId(prev=>match&&active&&(active.contact.email||"").trim().toLowerCase()===email?accountId:prev);
      }catch(err){
        // Quietly fail — composer just stays disabled.
        cache.set(email,null);
      }
    })();
  },[active]);

  async function sendReply(){
    if(!replyText.trim()||!activeAccountId||!active)return;
    setSending(true);
    setSendError(null);
    const body=replyText.trim();
    try{
      const listingId=activeChatTarget?activeChatTarget.listingId:null;
      const created=await window.vPortfolioApi.sendMessage(activeAccountId,listingId,body);
      setReplyText("");
      markRead(active.cid);
      // Optimistic append: the portfolio bridge already wrote a CRM
      // activity for this send (Chat / outbound), but the agent's own
      // listing_message_created event is filtered out of the SSE stream
      // so we don't get a live echo to refresh activities. Synthesize the
      // row locally so the conversation re-renders with the new bubble.
      if(typeof setActivities==="function"){
        const id="local:"+(created&&created.id?created.id:Math.random().toString(36).slice(2));
        const nowIso=new Date().toISOString();
        const synth={
          id,
          cid: active.cid,
          t: "Chat",
          sub: listingId ? String(listingId) : "Direct message",
          direction: "outbound",
          status: "completed",
          d: nowIso.slice(0,10),
          dt: nowIso,
          m: body,
          subject: body.slice(0,80),
          source: "portfolio",
          n: "You",
        };
        setActivities(prev=>{
          const list=prev[active.cid]||[];
          // Dedup by externalId if the bridge already pushed it.
          if(list.some(a=>a.id===id))return prev;
          return {...prev,[active.cid]:[...list,synth]};
        });
      }
    }catch(err){
      setSendError(err&&err.message?err.message:String(err));
    }finally{
      setSending(false);
    }
  }

  // Counts for filter chips.
  const counts=useMemo(()=>({
    all:threads.length,
    email:threads.filter(t=>t.latest.t==="Email").length,
    text:threads.filter(t=>t.latest.t==="Text").length,
    chat:threads.filter(t=>t.latest.t==="Chat").length,
    unread:threads.filter(t=>t.unread).length,
  }),[threads]);

  // ── Shared style tokens (match Events tab conventions) ──
  const hdrBar={background:"#283345",color:"rgba(255,255,255,.9)",padding:"10px 16px",display:"flex",alignItems:"center",justifyContent:"space-between",fontSize:11.5,fontWeight:600,letterSpacing:".5px",textTransform:"uppercase",minHeight:44,boxSizing:"border-box"};
  const cardBody={flex:1,display:"flex",flexDirection:"column",minHeight:0,background:"#fff",borderRadius:8,boxShadow:"0 1px 2px rgba(15,23,32,.04)",overflow:"hidden"};

  // Format ISO timestamp → relative time for thread list, full time
  // for conversation bubbles. Keeps the list scannable, the
  // conversation precise.
  const fmtRelative=(iso)=>{
    if(!iso)return"";
    const d=new Date(iso);
    if(isNaN(d))return"";
    const now=new Date();
    const sameDay=d.toDateString()===now.toDateString();
    const yesterday=new Date(now);yesterday.setDate(now.getDate()-1);
    const isYesterday=d.toDateString()===yesterday.toDateString();
    if(sameDay)return d.toLocaleTimeString("en-US",{hour:"numeric",minute:"2-digit"});
    if(isYesterday)return"Yesterday";
    const days=Math.floor((now-d)/(1000*60*60*24));
    if(days<7)return d.toLocaleDateString("en-US",{weekday:"short"});
    if(d.getFullYear()===now.getFullYear())return d.toLocaleDateString("en-US",{month:"short",day:"numeric"});
    return d.toLocaleDateString("en-US",{month:"short",day:"numeric",year:"numeric"});
  };
  const fmtFull=(iso)=>{
    if(!iso)return"";
    const d=new Date(iso);
    if(isNaN(d))return"";
    return d.toLocaleString("en-US",{month:"short",day:"numeric",hour:"numeric",minute:"2-digit"});
  };

  // Channel icon for thread row + conversation header.
  const channelIc=(t)=>t==="Email"?<Ic name="Mail" size={12} style={{color:"#94a3b8"}}/>:<Ic name="Mobile" size={12} style={{color:"#94a3b8"}}/>;

  // Initials from a name string — same logic as elsewhere in the app.
  const initialsOf=(name)=>{
    if(!name)return"?";
    const parts=String(name).trim().split(/\s+/).filter(Boolean);
    if(!parts.length)return"?";
    if(parts.length===1)return parts[0].slice(0,2).toUpperCase();
    return(parts[0][0]+parts[parts.length-1][0]).toUpperCase();
  };

  return (
    <div style={{display:"flex",flexDirection:"column",flex:1,minHeight:0,margin:0}}>
      {/* Top toolbar — search left, filter chips center, total count right.
          Sits inside the page chrome (above the two-pane card layout). */}
      <div style={{padding:"20px 28px",display:"flex",gap:12,alignItems:"center",flexShrink:0}}>
        <div style={{display:"flex",alignItems:"center",gap:6,padding:"0 10px",borderRadius:6,border:"1px solid #d4d4e8",background:"#fff",height:30,boxSizing:"border-box",width:280}}>
          <Ic name="Search" size={14} style={{color:"#94a3b8",flexShrink:0}}/>
          <input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search by contact or message..." style={{border:"none",outline:"none",background:"transparent",fontSize:12,color:"#1f2937",flex:1,minWidth:0,fontFamily:"inherit"}}/>
          {search&&<div onClick={()=>setSearch("")} style={{cursor:"pointer",color:"#94a3b8",display:"flex",alignItems:"center",padding:2}}><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg></div>}
        </div>
        {/* Channel filter chips — All / Unread / Email / Text. Counts in
            parens beside each label so the agent sees inventory at a
            glance. Active chip uses brand purple; rest are neutral. */}
        <div style={{display:"flex",gap:6}}>
          {[
            {key:"all",label:"All"},
            {key:"unread",label:"Unread"},
            {key:"email",label:"Email"},
            {key:"text",label:"Text"},
            {key:"chat",label:"Chat"},
          ].map(f=>{
            const on=channelFilter===f.key;
            return (
              <button
                key={f.key}
                onClick={()=>setChannelFilter(f.key)}
                style={{height:30,padding:"0 12px",borderRadius:6,border:on?"1px solid #5a52e0":"1px solid #d4d4e8",background:on?"#5a52e0":"#fff",color:on?"#fff":TXTNAME,fontSize:11.5,fontWeight:600,cursor:"pointer",fontFamily:"inherit",display:"inline-flex",alignItems:"center",gap:6,transition:"all .15s"}}
                onMouseEnter={e=>{if(!on){e.currentTarget.style.background="#f5f3ff";e.currentTarget.style.borderColor="#c4b5fd";}}}
                onMouseLeave={e=>{if(!on){e.currentTarget.style.background="#fff";e.currentTarget.style.borderColor="#d4d4e8";}}}
              >
                {f.label}
                <span style={{fontSize:10,fontWeight:700,opacity:.7}}>{counts[f.key]}</span>
              </button>
            );
          })}
        </div>
        <div style={{flex:1}}/>
      </div>
      {/* Two-pane card layout — thread list left (smaller), conversation
          right (larger). gap:28 matches Events tab side-by-side rhythm. */}
      <div style={{display:"flex",flex:1,minHeight:0,gap:28,padding:"0 28px 28px 28px"}}>

        {/* ── LEFT PANE: thread list ─────────────────────────────────── */}
        <div style={{...cardBody,width:380,flex:"none"}}>
          <div style={hdrBar}>
            <span>Conversations · {filtered.length}</span>
          </div>
          <div className="vp-scroll-light" style={{flex:1,minHeight:0,overflowY:"auto",borderLeft:"1px solid #d5d9e2",borderRight:"1px solid #d5d9e2",borderBottom:"1px solid #d5d9e2",borderRadius:"0 0 8px 8px"}}>
            {filtered.length===0?(
              <div style={{padding:"40px 20px",textAlign:"center",color:TXTSUB,fontSize:12}}>
                {search?"No conversations match your search":channelFilter==="unread"?"All caught up — no unread messages":"No conversations yet"}
              </div>
            ):filtered.map(t=>{
              const isSelected=selectedCid===t.cid;
              return (
                <div
                  key={t.cid}
                  onClick={()=>{setSelectedCid(t.cid);markRead(t.cid);}}
                  style={{
                    padding:"12px 16px",
                    borderBottom:"1px solid #eef1f6",
                    cursor:"pointer",
                    background:isSelected?"#f5f3ff":"transparent",
                    borderLeft:isSelected?"3px solid #5a52e0":"3px solid transparent",
                    transition:"background .12s",
                    display:"flex",
                    gap:10,
                    alignItems:"flex-start",
                  }}
                  onMouseEnter={e=>{if(!isSelected)e.currentTarget.style.background="#f8f9fc";}}
                  onMouseLeave={e=>{if(!isSelected)e.currentTarget.style.background="transparent";}}
                >
                  {/* Avatar with unread dot */}
                  <div style={{position:"relative",flexShrink:0}}>
                    <div style={{width:36,height:36,borderRadius:"50%",background:"#ede9fe",color:"#5a52e0",fontSize:11,fontWeight:700,display:"flex",alignItems:"center",justifyContent:"center"}}>
                      {initialsOf(t.name)}
                    </div>
                    {t.unread&&<span style={{position:"absolute",top:-2,right:-2,width:14,height:14,borderRadius:"50%",background:"#5a52e0",color:"#fff",fontSize:9,fontWeight:700,display:"flex",alignItems:"center",justifyContent:"center",border:"2px solid #fff"}}>{t.unreadCount}</span>}
                  </div>
                  {/* Name + snippet */}
                  <div style={{flex:1,minWidth:0}}>
                    <div style={{display:"flex",alignItems:"baseline",justifyContent:"space-between",gap:8,marginBottom:3}}>
                      <span style={{fontSize:13,fontWeight:t.unread?700:600,color:TXTNAME,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>{t.name}</span>
                      <span style={{fontSize:10.5,color:t.unread?"#5a52e0":TXTSUB,fontWeight:t.unread?700:500,whiteSpace:"nowrap",flexShrink:0}}>{fmtRelative(t.latest.dt||t.latest.d)}</span>
                    </div>
                    <div style={{display:"flex",alignItems:"center",gap:5,fontSize:11.5,color:t.unread?TXTNAME:TXTSUB,fontWeight:t.unread?500:400,lineHeight:1.4,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>
                      {channelIc(t.latest.t)}
                      <span style={{flex:1,minWidth:0,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>
                        {isOutbound(t.latest)?<span style={{color:TXTSUB}}>You: </span>:null}
                        {t.latest.m||"(no content)"}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* ── RIGHT PANE: conversation thread ─────────────────────────── */}
        <div style={cardBody}>
          {active?(
            <>
              <div style={hdrBar}>
                <div style={{display:"flex",alignItems:"center",gap:10,flex:1,minWidth:0}}>
                  <div style={{width:28,height:28,borderRadius:"50%",background:"rgba(255,255,255,.15)",color:"#fff",fontSize:10.5,fontWeight:700,display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0}}>
                    {initialsOf(active.name)}
                  </div>
                  <span style={{whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>{active.name}</span>
                  <span style={{fontSize:10,color:"rgba(255,255,255,.55)",fontWeight:500,letterSpacing:".3px"}}>·</span>
                  <span style={{fontSize:10,color:"rgba(255,255,255,.55)",fontWeight:500,letterSpacing:".3px",textTransform:"none"}}>{visibleMessages.length} {visibleMessages.length===1?"message":"messages"}</span>
                </div>
                <button
                  onClick={()=>onViewContact&&onViewContact(active.contact)}
                  style={{background:"rgba(255,255,255,.1)",border:"1px solid rgba(255,255,255,.2)",color:"#fff",fontSize:10.5,fontWeight:600,letterSpacing:".4px",padding:"5px 12px",borderRadius:5,cursor:"pointer",textTransform:"uppercase",transition:"background .15s"}}
                  onMouseEnter={e=>e.currentTarget.style.background="rgba(255,255,255,.18)"}
                  onMouseLeave={e=>e.currentTarget.style.background="rgba(255,255,255,.1)"}
                >
                  Open Contact
                </button>
              </div>
              {/* Thread switcher — shown whenever the contact has any
                  chat thread. Direct is pinned first; remaining threads
                  follow by most-recent activity. */}
              {chatThreadsForActive.length>0&&(
                <div style={{display:"flex",alignItems:"center",gap:6,padding:"10px 16px",background:"#f5f3ff",borderLeft:"1px solid #d5d9e2",borderRight:"1px solid #d5d9e2",overflowX:"auto",flexWrap:"nowrap"}}>
                  <span style={{fontSize:10.5,fontWeight:700,color:"#5a52e0",letterSpacing:".06em",textTransform:"uppercase",flexShrink:0,marginRight:4}}>Thread</span>
                  {chatThreadsForActive.map(t=>{
                    const on=selectedThreadKey===t.key;
                    const label=resolveListingLabel(t.key);
                    // Show dot only when this thread has unread inbound AND
                    // the agent isn't already viewing it (selecting it
                    // implicitly marks it read, but we hide eagerly so the
                    // dot disappears on the very same click). The chip uses
                    // overflow:hidden for label ellipsis, so the dot has to
                    // live on an outer wrapper to avoid being clipped.
                    const showDot=t.unread&&!on;
                    return (
                      <div key={t.key} style={{position:"relative",flexShrink:0}}>
                        <button
                          onClick={()=>{setSelectedThreadKey(t.key);if(active)markRead(active.cid,t.key);}}
                          title={t.key}
                          style={{padding:"5px 11px",borderRadius:5,border:on?"1px solid #5a52e0":"1px solid #ddd6fe",background:on?"#5a52e0":"#fff",color:on?"#fff":"#5a52e0",fontSize:11,fontWeight:600,letterSpacing:".02em",cursor:"pointer",maxWidth:200,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis",display:"block"}}
                        >
                          {label}
                        </button>
                        {showDot&&<span style={{position:"absolute",top:-3,right:-3,width:9,height:9,borderRadius:"50%",background:"#ef4444",border:"2px solid #f5f3ff",boxSizing:"content-box",pointerEvents:"none"}}/>}
                      </div>
                    );
                  })}
                </div>
              )}
              {/* Conversation body — messages oldest-to-newest so reading
                  feels like a natural scroll. Sent (agent) bubbles on the
                  right in brand purple; received (contact) bubbles on the
                  left in muted gray. Matches every modern messaging UI. */}
              <div ref={msgScrollRef} className="vp-scroll-light" style={{flex:1,minHeight:0,overflowY:"auto",borderLeft:"1px solid #d5d9e2",borderRight:"1px solid #d5d9e2",borderBottom:"1px solid #d5d9e2",borderRadius:"0 0 8px 8px",padding:"20px 24px",display:"flex",flexDirection:"column",gap:14,background:"#fafbfd"}}>
                {[...visibleMessages].reverse().map((m,i)=>{
                  const sent=isOutbound(m);
                  return (
                    <div key={m.id||i} style={{display:"flex",justifyContent:sent?"flex-end":"flex-start",gap:8,maxWidth:"100%"}}>
                      {!sent&&<div style={{width:26,height:26,borderRadius:"50%",background:"#ede9fe",color:"#5a52e0",fontSize:9.5,fontWeight:700,display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0,alignSelf:"flex-end"}}>{initialsOf(active.name)}</div>}
                      <div style={{maxWidth:"70%",display:"flex",flexDirection:"column",alignItems:sent?"flex-end":"flex-start",gap:3}}>
                        <div style={{
                          background:sent?"#5a52e0":"#fff",
                          color:sent?"#fff":TXTNAME,
                          padding:"10px 14px",
                          borderRadius:sent?"14px 14px 4px 14px":"14px 14px 14px 4px",
                          fontSize:12.5,
                          lineHeight:1.5,
                          boxShadow:sent?"0 1px 3px rgba(90,82,224,.25)":"0 1px 2px rgba(15,23,32,.06)",
                          border:sent?"none":"1px solid #e5e7eb",
                          whiteSpace:"pre-wrap",
                          wordBreak:"break-word",
                        }}>
                          {m.m||"(no content)"}
                        </div>
                        <div style={{fontSize:10,color:TXTSUB,display:"flex",alignItems:"center",gap:5,padding:"0 4px"}}>
                          {channelIc(m.t)}
                          <span>{fmtFull(m.dt||m.d)}</span>
                        </div>
                      </div>
                      {sent&&<div style={{width:26,height:26,borderRadius:"50%",background:"#5a52e0",color:"#fff",fontSize:9.5,fontWeight:700,display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0,alignSelf:"flex-end"}}>{initialsOf(m.n||"You")}</div>}
                    </div>
                  );
                })}
              </div>
              {/* Reply composer — sends via vPortfolioApi.sendMessage to
                  the same direct/per-listing thread the visitor last used.
                  Disabled until we resolve the contact's portfolio
                  accountId (or if the active thread isn't a Chat). */}
              <div style={{padding:"14px 20px",borderTop:"1px solid #d5d9e2",background:"#fff",display:"flex",flexDirection:"column",gap:6,flexShrink:0}}>
                {sendError&&<div style={{fontSize:11,color:"#b91c1c"}}>Couldn't send: {sendError}</div>}
                {!activeChatTarget&&active&&<div style={{fontSize:11,color:"#94a3b8"}}>Reply available on chat threads only.</div>}
                <div style={{display:"flex",alignItems:"center",gap:10}}>
                  <input
                    value={replyText}
                    onChange={e=>setReplyText(e.target.value)}
                    onKeyDown={e=>{if(e.key==="Enter"&&!e.shiftKey&&replyText.trim()&&activeAccountId&&activeChatTarget&&!sending){e.preventDefault();sendReply();}}}
                    placeholder={activeAccountId?"Type a reply…":(activeChatTarget?"Loading account…":"Reply composer")}
                    disabled={!activeAccountId||!activeChatTarget||sending}
                    style={{flex:1,padding:"10px 14px",borderRadius:8,border:"1px solid #e5e7eb",background:activeAccountId&&activeChatTarget?"#fff":"#f8f9fc",fontSize:12.5,color:"#1f2937",outline:"none",fontFamily:"inherit"}}
                  />
                  <button
                    onClick={sendReply}
                    disabled={!replyText.trim()||!activeAccountId||!activeChatTarget||sending}
                    style={{padding:"10px 18px",borderRadius:6,border:"none",background:!replyText.trim()||!activeAccountId||!activeChatTarget||sending?"#e5e7eb":"#5a52e0",color:!replyText.trim()||!activeAccountId||!activeChatTarget||sending?"#94a3b8":"#fff",fontSize:11.5,fontWeight:700,letterSpacing:".4px",cursor:!replyText.trim()||!activeAccountId||!activeChatTarget||sending?"not-allowed":"pointer",textTransform:"uppercase"}}
                  >
                    {sending?"Sending…":"Send"}
                  </button>
                </div>
              </div>
            </>
          ):(
            <div style={{flex:1,display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",color:TXTSUB,fontSize:13,gap:8,border:"1px solid #d5d9e2",borderRadius:8}}>
              <Ic name="Mail" size={32} style={{color:"#c4b5fd"}}/>
              <div>Select a conversation to view</div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

Object.assign(window,{InboxPage});
