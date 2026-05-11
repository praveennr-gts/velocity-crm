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
function InboxPage({contacts,activities,onViewContact}){
  const{useState,useMemo,useEffect}=React;

  // Read state — persisted in localStorage keyed by contact id. The
  // CRM doesn't yet track per-message read state, so we model unread
  // at the THREAD level: a thread is unread if it has any inbound
  // (sub:"Received") message newer than its last-opened timestamp.
  const READ_KEY="velocity:inbox-last-opened";
  const readReducer=()=>{try{return JSON.parse(localStorage.getItem(READ_KEY))||{};}catch{return{};}};
  const[readMap,setReadMap]=useState(readReducer);
  const markRead=(cid)=>{
    setReadMap(prev=>{
      const next={...prev,[cid]:new Date().toISOString()};
      try{localStorage.setItem(READ_KEY,JSON.stringify(next));}catch{}
      return next;
    });
  };

  // Filters + selection state.
  const[search,setSearch]=useState("");
  const[channelFilter,setChannelFilter]=useState("all"); // all | email | text | unread
  const[selectedCid,setSelectedCid]=useState(null);

  // Compute threads — one row per contact who has ≥1 email/text
  // activity, with their most recent message and unread flag.
  const threads=useMemo(()=>{
    const out=[];
    contacts.forEach(c=>{
      const acts=(activities&&activities[c.id])||[];
      const messages=acts.filter(a=>a.t==="Email"||a.t==="Text");
      if(!messages.length)return;
      // Most recent first.
      messages.sort((a,b)=>{
        const ad=a.dt||a.d||"";
        const bd=b.dt||b.d||"";
        return bd.localeCompare(ad);
      });
      const latest=messages[0];
      // Unread = latest inbound message is newer than last-opened.
      const lastInbound=messages.find(m=>m.sub==="Received");
      const lastOpened=readMap[c.id];
      const unread=!!(lastInbound&&(!lastOpened||(lastInbound.dt||lastInbound.d||"")>lastOpened));
      out.push({
        cid:c.id,
        contact:c,
        name:c.displayAs==="company"&&c.company?c.company:c.name,
        latest,
        messages,
        unread,
        unreadCount:unread?messages.filter(m=>m.sub==="Received"&&(!lastOpened||(m.dt||m.d||"")>lastOpened)).length:0,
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

  // Counts for filter chips.
  const counts=useMemo(()=>({
    all:threads.length,
    email:threads.filter(t=>t.latest.t==="Email").length,
    text:threads.filter(t=>t.latest.t==="Text").length,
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
                        {t.latest.sub==="Sent"?<span style={{color:TXTSUB}}>You: </span>:null}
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
                  <span style={{fontSize:10,color:"rgba(255,255,255,.55)",fontWeight:500,letterSpacing:".3px",textTransform:"none"}}>{active.messages.length} {active.messages.length===1?"message":"messages"}</span>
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
              {/* Conversation body — messages oldest-to-newest so reading
                  feels like a natural scroll. Sent (agent) bubbles on the
                  right in brand purple; received (contact) bubbles on the
                  left in muted gray. Matches every modern messaging UI. */}
              <div className="vp-scroll-light" style={{flex:1,minHeight:0,overflowY:"auto",borderLeft:"1px solid #d5d9e2",borderRight:"1px solid #d5d9e2",borderBottom:"1px solid #d5d9e2",borderRadius:"0 0 8px 8px",padding:"20px 24px",display:"flex",flexDirection:"column",gap:14,background:"#fafbfd"}}>
                {[...active.messages].reverse().map((m,i)=>{
                  const sent=m.sub==="Sent";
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
              {/* Reply composer placeholder — Phase 2 ships the actual
                  send. For now we render a disabled-looking input so the
                  surface looks complete and agents see what's coming. */}
              <div style={{padding:"14px 20px",borderTop:"1px solid #d5d9e2",background:"#fff",display:"flex",alignItems:"center",gap:10,flexShrink:0}}>
                <div style={{flex:1,display:"flex",alignItems:"center",gap:8,padding:"10px 14px",borderRadius:8,border:"1px solid #e5e7eb",background:"#f8f9fc",fontSize:12.5,color:"#94a3b8",fontStyle:"italic"}}>
                  Reply composer · coming in Phase 2
                </div>
                <button disabled style={{padding:"10px 18px",borderRadius:6,border:"none",background:"#e5e7eb",color:"#94a3b8",fontSize:11.5,fontWeight:700,letterSpacing:".4px",cursor:"not-allowed",textTransform:"uppercase"}}>
                  Send
                </button>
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
