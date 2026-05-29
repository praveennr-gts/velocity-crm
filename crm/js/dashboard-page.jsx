const{useState:useStateD,useMemo:useMemoD,useRef:useRefD}=React;

// Shared table style constants — kept local to avoid coupling with contacts-page.
const DB_BC="#d5d9e2";
const DB_TH={textAlign:"left",padding:`10px ${COL_PAD}px`,fontSize:11,fontWeight:600,color:TXTSUB,textTransform:"uppercase",letterSpacing:.5,background:"#eef1f6",position:"sticky",top:0,zIndex:10,boxShadow:`inset 0 1px 0 ${DB_BC}, inset 0 -1px 0 ${DB_BC}`};
// Tighter than list view by design — dashboard density beats contact-detail emphasis.
const DB_TD={padding:`6px ${COL_PAD}px`,fontSize:12,color:TXT,boxShadow:`inset 0 -1px 0 #e5e7eb`};
const DB_ROW_H=46;

// Standalone listing-link span — used in the popup sub-rows where the
// listing has its own column slot. Same hover treatment as the prefix in
// ListingMessageCell so both renderings feel like one component.
function ListingLink({listing,onClick}){
  const[hov,setHov]=useStateD(false);
  return<span
    onClick={e=>{e.stopPropagation();onClick&&onClick(listing);}}
    onMouseEnter={()=>setHov(true)}
    onMouseLeave={()=>setHov(false)}
    style={{color:hov?"#5a52e0":TXT,cursor:"pointer",transition:"color .15s"}}
  >{listing}</span>;
}

// Message cell variant that prepends a clickable listing address. Used when
// a lead arrives from a listing-detail page on a website — the listing comes
// in alongside the message, and the agent benefits from a one-click jump to
// that listing's page. Listing renders in TXTNAME (matches the activity-tab
// subject treatment) and turns brand purple on hover.
function ListingMessageCell({listing,message,onClick}){
  const ref=useRefD(null);
  const[over,setOver]=useStateD(false);
  const[hovListing,setHovListing]=useStateD(false);
  // Anchor the tooltip's centering on the FULL cell (the outer ellipsis
  // span), not the visible message span — otherwise on rows with a listing
  // prefix the tip drifts to the right. Same ref doubles as the overflow
  // measurement element.
  const anchorRef=ref;
  const measure=()=>{const el=ref.current;if(!el)return;setOver(el.scrollWidth>el.clientWidth+1);};
  React.useLayoutEffect(()=>{measure();},[listing,message]);
  if(!listing&&!message)return null;
  // Listing has no tooltip — clicking it opens the listing detail in a new
  // tab, so a hover preview adds nothing. Tooltip only fires on the message
  // portion when it's truncated, mirroring the activity-tab subject hover.
  const messageSpan=message&&<span style={{color:TXTSUB,cursor:"pointer"}}>{message}</span>;
  return<span ref={ref} onMouseEnter={measure} style={{display:"block",overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap",color:TXTSUB}}>
    {listing&&<span
      onClick={e=>{e.stopPropagation();onClick&&onClick(listing);}}
      onMouseEnter={()=>setHovListing(true)}
      onMouseLeave={()=>setHovListing(false)}
      style={{color:hovListing?"#5a52e0":TXT,cursor:"pointer",transition:"color .15s"}}
    >{listing}</span>}
    {listing&&message&&<span>{" - "}</span>}
    {message&&<Tip text={message} pos="top" delay={500} portal persistent disabled={!over} wrapStyle={{display:"inline"}} tipStyle={MSG_TIP_STYLE} anchorRef={anchorRef}>{messageSpan}</Tip>}
  </span>;
}

// Cell that renders text in a single-line ellipsis container and shows the
// full text in a tooltip only when it actually overflows. Mirrors SubjectCell
// from detail-page so dashboard message columns get the same hover-to-read
// affordance the activity tab uses.
// Shared tipStyle for message-overflow tooltips so longer messages wrap
// to multiple lines instead of running off the screen edge.
const MSG_TIP_STYLE={maxWidth:480,whiteSpace:"normal",lineHeight:1.5,padding:"10px 14px",fontSize:12};
function OverflowCell({text,color}){
  const ref=useRefD(null);
  const[over,setOver]=useStateD(false);
  const measure=()=>{const el=ref.current;if(!el)return;setOver(el.scrollWidth>el.clientWidth+1);};
  React.useLayoutEffect(()=>{measure();},[text]);
  if(!text)return null;
  return<Tip text={text} pos="top" delay={500} portal persistent disabled={!over} wrapStyle={{display:"block",width:"100%",minWidth:0,overflow:"hidden"}} tipStyle={MSG_TIP_STYLE}>
    <span ref={ref} onMouseEnter={measure} style={{display:"block",overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap",color:color||TXTSUB,cursor:over?"pointer":"default"}}>{text}</span>
  </Tip>;
}

// Days-since-last-action: prefer real activity date, fall back to contact's lastContact.
// Returns null if no date available so callers can render a placeholder.
function daysSinceAction(c,activities){
  const la=getLastAction(c.id,activities);
  const dateStr=la?la.d:c.lastContact;
  if(!dateStr)return null;
  // Parse "YYYY-MM-DD" component-wise so it stays in local timezone — using
  // new Date(dateStr) treats it as UTC midnight, which can shift a day in
  // negative-offset zones and report "1" for activities logged today.
  const parts=dateStr.split("-");
  if(parts.length<3)return null;
  const sd=new Date(parseInt(parts[0],10),parseInt(parts[1],10)-1,parseInt(parts[2],10));
  if(isNaN(sd.getTime()))return null;
  const now=new Date();
  const sn=new Date(now.getFullYear(),now.getMonth(),now.getDate());
  return Math.max(0,Math.round((sn-sd)/86400000));
}

// Single-select status dropdown styled to blend with the module's dark header
// bar — mirrors the detail-page hero field (dark bg, subtle border, white text)
// so it reads as part of the header rather than a separate floating control.
// "All" is the sentinel that means "any non-blank status" — used as the default
// for Active Clients so newly imported leads are visible without a filter switch.
function StatusPick({value,onChange}){
  const r=useRefD(null);const[o,setO]=useDrop(r);
  const bg=o?"#1a2029":"#1f2935";
  const bdr="#3a4a63";
  // Active Clients filter only — Closed and Inactive aren't active follow-up
  // targets, so they're hidden from this dropdown. Users can still filter for
  // them on the List View where the full status set applies.
  const opts=["All",...ACTIVE_STATUSES];
  return<div ref={r} style={{position:"relative",width:130,flexShrink:0}}>
    <div onClick={()=>setO(!o)} style={{display:"flex",alignItems:"center",gap:6,height:28,boxSizing:"border-box",padding:"0 8px 0 10px",background:bg,border:"1px solid "+bdr,borderRadius:o?"5px 5px 0 0":5,cursor:"pointer",transition:"background .15s"}}>
      {value!=="All"&&<SDot status={value} size={9}/>}
      <span style={{fontSize:11,fontWeight:600,color:"#fff",whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis",flex:1}}>{value==="All"?"All Status":value}</span>
      <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,.55)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{flexShrink:0,transform:o?"rotate(180deg)":"none",transition:"transform .15s"}}><polyline points="6 9 12 15 18 9"/></svg>
    </div>
    {o&&<div style={{position:"absolute",top:"100%",left:0,right:0,background:"#1a2029",border:"1px solid "+bdr,borderTop:"none",borderRadius:"0 0 6px 6px",boxShadow:"0 8px 24px rgba(0,0,0,.35)",zIndex:100,overflow:"hidden"}}>
      {opts.filter(s=>s!==value).map((s,i,arr)=>(
        <div key={s} onClick={()=>{onChange(s);setO(false);}} style={{display:"flex",alignItems:"center",gap:8,padding:"8px 10px",cursor:"pointer",borderBottom:i<arr.length-1?"1px solid rgba(255,255,255,.12)":"none",transition:"background .12s"}} onMouseEnter={e=>{e.currentTarget.style.background="rgba(255,255,255,.08)";}} onMouseLeave={e=>{e.currentTarget.style.background="transparent";}}>
          {s!=="All"&&<SDot status={s} size={9}/>}
          {s==="All"&&<span style={{width:9,height:9,flexShrink:0}}/>}
          <span style={{fontSize:11,color:"rgba(255,255,255,.8)"}}>{s==="All"?"All Status":s}</span>
        </div>
      ))}
    </div>}
  </div>;
}

// Module shell: dark header bar (rounded top) + body. Body has no top radius so
// the table's first th row visually butts up against the header.
function ModuleCard({title,icon,headerRight,children,accent,accentLabel,titleColor,titleTip,helpSection}){
  // No outer border — the table's first/last th + first/last td cells already
  // paint side borders via inset box-shadow (matching list view). Outer border
  // would double-up visually on the sides.
  // accent: optional color for a thin left strip + small badge in the header,
  // signals "this module is here because it needs attention" (e.g. New Leads
  // pinned to the top of the dashboard while non-empty).
  // helpSection: when provided, the icon+title becomes a clickable help
  // entry-point. Hovering reveals a gold "?" pill; clicking opens the
  // help tour starting at that section. Self-discovery affordance —
  // agents who get stuck on a specific widget can jump straight into
  // tour content for it instead of starting from the top.
  const iconEl = icon&&<span style={{display:"inline-flex",alignItems:"center",color:titleColor||"rgba(255,255,255,.85)",flexShrink:0}}><Ic name={icon} size={17}/></span>;
  const titleEl = <h2 style={{fontSize:11.5,fontWeight:600,color:titleColor||"rgba(255,255,255,.85)",letterSpacing:".5px",textTransform:"uppercase",margin:0,flex:"0 0 auto",minWidth:0}}>{title}</h2>;
  const helpPill = helpSection
    ? <span className="vh-help-pill" aria-hidden="true">?</span>
    : null;
  const onHelpClick = helpSection
    ? () => { try{ window.VelocityHelp && window.VelocityHelp.runDashboardTour && window.VelocityHelp.runDashboardTour({source:"title-click",startSection:helpSection}); }catch{} }
    : null;
  // Pointer cursor (hand), not "help" — the gold "?" pill is the
  // affordance, so the cursor doesn't need to repeat the same hint.
  // No hover background tint either; the pill alone signals interactivity.
  // Click is gated by the .vh-help-trigger CSS rule on the body class so
  // the title becomes inert during an active tour (the user is already
  // in help, no need to re-trigger).
  const titleGroup = helpSection
    ? <span className="vh-help-trigger"
        onClick={onHelpClick}
        style={{display:"inline-flex",alignItems:"center",gap:10,cursor:"pointer"}}>
        {iconEl}{titleEl}{helpPill}
      </span>
    : <>{iconEl}{titleEl}</>;
  return<div style={{background:"#fff",borderRadius:8,boxShadow:"0 1px 2px rgba(15,23,32,.04)",borderLeft:accent?`3px solid ${accent}`:"none"}}>
    <div style={{background:"#283345",borderRadius:accent?"5px 8px 0 0":"8px 8px 0 0",padding:"8px 14px",display:"flex",alignItems:"center",gap:10,minHeight:44,boxSizing:"border-box"}}>
      {titleGroup}
      {titleTip&&<Tip text={titleTip} pos="top" portal persistent={true}><span style={{display:"inline-flex",alignItems:"center",color:titleColor||"rgba(255,255,255,.55)",cursor:"pointer",transition:"color .15s"}} onMouseEnter={e=>{e.currentTarget.style.color="#a78bfa";}} onMouseLeave={e=>{e.currentTarget.style.color=titleColor||"rgba(255,255,255,.55)";}}><Ic name="Info" size={13}/></span></Tip>}
      {accent&&accentLabel&&<span style={{fontSize:10,fontWeight:600,letterSpacing:".5px",textTransform:"uppercase",color:accent,background:`${accent}1f`,border:`1px solid ${accent}55`,borderRadius:4,padding:"2px 7px",lineHeight:1.2}}>{accentLabel}</span>}
      <div style={{flex:1}}/>
      {headerRight}
    </div>
    <div style={{padding:0,borderRadius:"0 0 8px 8px",overflow:"visible"}}>{children}</div>
  </div>;
}

// Walk up from a starting element to find the nearest scrollable ancestor.
// Falls back to document.scrollingElement so the helper degrades gracefully.
function findScrollableAncestor(start){
  let el=start&&start.parentElement;
  while(el&&el!==document.body){
    const cs=getComputedStyle(el);
    if(cs.overflowY==="auto"||cs.overflowY==="scroll")return el;
    el=el.parentElement;
  }
  return document.scrollingElement||document.documentElement;
}

function ActiveClientsSection(props){
  const{contacts,activities,tags,sources,types,onViewContact,onLogActivity,onUpdateContactTags,onUpdateContactTypes,onAddTag,onDeleteTag,onEditContact,onDeleteContact,onContactAction,onChangeStatus,onManageTypes,onManageSources,pinToggle,forceFilter,glowIds,viewReset}=props;
  // Default to "All" so newly created contacts (e.g. fresh leads) are visible
  // without the user needing to switch filter.
  const[status,setStatus]=useStateD("All");
  const[expanded,setExpanded]=useStateD(false);
  React.useEffect(()=>{
    if(!forceFilter)return;
    setStatus(forceFilter.status);
  },[forceFilter]);
  // viewReset: snap to All Status + Days asc so a newly-imported contact is
  // visible regardless of what filter/sort the user previously had set.
  React.useEffect(()=>{
    if(!viewReset)return;
    setStatus("All");
    setSortKey("days");
    setSortDir("asc");
  },[viewReset]);
  const chevronRef=useRefD(null);
  // Sort: only Name and Days are user-sortable. Default by Days asc — smallest
  // day-count first = most recently engaged client at the top.
  const[sortKey,setSortKey]=useStateD("days");
  const[sortDir,setSortDir]=useStateD("asc");
  const[hoverSortKey,setHoverSortKey]=useStateD(null);
  // skipFlipRef: set when the user initiates a bulk reorder (sort/filter/
  // expand) so dozens of rows don't slide at once.
  // mountedRef: false until ~400ms after mount; gates FLIP entirely so the
  // initial page-load layout settle doesn't trigger a slide.
  const skipFlipRef=useRefD(false);
  const mountedRef=useRefD(false);
  React.useEffect(()=>{const t=setTimeout(()=>{mountedRef.current=true;},400);return()=>clearTimeout(t);},[]);
  const togSort=k=>{
    skipFlipRef.current=true;
    if(sortKey===k){setSortDir(d=>d==="asc"?"desc":"asc");}
    else{setSortKey(k);setSortDir("asc");}
  };
  // Edit / delete / activity modals are owned by this section so the dashboard
  // doesn't depend on ContactsPage for action wiring.
  const[editModal,setEditModal]=useStateD(null);
  const[deleteTarget,setDeleteTarget]=useStateD(null);
  const[actModal,setActModal]=useStateD(null);
  const COLLAPSED_LIMIT=6;
  // Compute filtered + sorted + top-10 set in one memo so the table re-renders
  // only when the inputs (status, contacts, activities) actually change.
  const rows=useMemoD(()=>{
    // "All" = the 4 active follow-up statuses (excludes Closed and Inactive).
    // Specific status filter narrows to one of those four.
    const filtered=status==="All"
      ?contacts.filter(c=>ACTIVE_STATUSES.includes(c.status))
      :contacts.filter(c=>c.status===status);
    const decorated=filtered.map(c=>{
      const la=getLastAction(c.id,activities);
      const days=daysSinceAction(c,activities);
      return{c,la,days};
    });
    decorated.sort((a,b)=>{
      let cmp=0;
      if(sortKey==="name"){
        const an=(a.c.displayAs==="company"&&a.c.company?a.c.company:a.c.name||"").toLowerCase();
        const bn=(b.c.displayAs==="company"&&b.c.company?b.c.company:b.c.name||"").toLowerCase();
        cmp=an.localeCompare(bn);
      }else{
        // Sort by full timestamp (date + time) so two contacts last touched
        // on the same day are ordered by *when* during the day. "Days asc"
        // means most-recent first, which corresponds to descending timestamps.
        const aTs=a.la?(a.la.dt||a.la.d||""):(a.c.lastContact||"");
        const bTs=b.la?(b.la.dt||b.la.d||""):(b.c.lastContact||"");
        cmp=aTs.localeCompare(bTs);
        return sortDir==="asc"?-cmp:cmp;
      }
      return sortDir==="asc"?cmp:-cmp;
    });
    return decorated;
  },[contacts,activities,status,sortKey,sortDir]);
  // Collapsed: 6 rows, no scroll. Expanded: all rows, but bounded by an internal
  // scroll so other dashboard modules below stay accessible (a 100-Hot-client
  // user shouldn't have to scroll past everything to reach the next module).
  const visibleRows=expanded?rows:rows.slice(0,COLLAPSED_LIMIT);
  const hasFooter=rows.length>COLLAPSED_LIMIT;
  // Active Clients rows include the nav avatar circle (30px) which makes
  // them slightly taller (45px) than the other modules' rows (42px). Header
  // is 35px in all dashboard modules.
  const HDR_H=35;const SCROLL_ROWS=10;const ROW_PX=45;
  const SCROLL_MAX=HDR_H+ROW_PX*SCROLL_ROWS;
  // FLIP reorder animation — when a row's sort position changes (e.g. logging
  // a new action moves the contact to the top), play a smooth slide instead
  // of a hard jump. Mirrors the pattern used by sync-board.jsx kanban columns.
  // Gated by an order-change check: if the row id sequence is unchanged, this
  // render didn't actually reorder anything (e.g. a parent re-render fired
  // while a dropdown was open), so we skip animation and just refresh rects.
  const prevRectsRef=useRefD({});
  const prevOrderRef=useRefD([]);
  React.useLayoutEffect(()=>{
    const prev=prevRectsRef.current;
    const trs=document.querySelectorAll('[data-active-row]');
    const next={};
    const order=[];
    trs.forEach(el=>{const id=el.getAttribute('data-active-row');next[id]={top:el.offsetTop};order.push(id);});
    const orderChanged=order.length!==prevOrderRef.current.length||order.some((id,i)=>prevOrderRef.current[i]!==id);
    if(Object.keys(prev).length&&!skipFlipRef.current&&mountedRef.current&&orderChanged){
      const rowH=DB_ROW_H;
      trs.forEach(el=>{
        const id=el.getAttribute('data-active-row');
        const oldR=prev[id];const newR=next[id];
        if(!newR)return;
        // New row (wasn't present last render): slide in from above so the
        // existing rows visibly slide down to make room.
        if(!oldR){
          el.style.transform='translateY('+(-rowH)+'px)';
          el.style.opacity='0';
          el.style.transition='none';
          requestAnimationFrame(()=>requestAnimationFrame(()=>{
            el.style.transition='transform .35s cubic-bezier(.4,0,.2,1), opacity .35s ease';
            el.style.transform='';
            el.style.opacity='';
          }));
          return;
        }
        const dy=oldR.top-newR.top;
        if(Math.abs(dy)<2)return;
        el.style.transform='translateY('+dy+'px)';
        el.style.transition='none';
        requestAnimationFrame(()=>requestAnimationFrame(()=>{
          el.style.transition='transform .35s cubic-bezier(.4,0,.2,1)';
          el.style.transform='';
        }));
      });
    }
    skipFlipRef.current=false;
    prevRectsRef.current=next;
    prevOrderRef.current=order;
  });
  const totalForStatus=useMemoD(()=>(status==="All"?contacts.filter(c=>ACTIVE_STATUSES.includes(c.status)).length:contacts.filter(c=>c.status===status).length),[contacts,status]);
  // Edit-modal save handler — covers the action types reachable from a single-row
  // edit. Person-mutation actions (transferPrimary / deletePerson / makeStandalone
  // / moveToContact) bubble up to App via onContactAction.
  const handleEditSave=r=>{
    if(!r||!r.action){setEditModal(null);return;}
    if(r.action==="deleteContact"){if(onDeleteContact)onDeleteContact(r.contactId);setEditModal(null);return;}
    if(r.action==="update"&&r.contactId&&onEditContact){onEditContact(r);setEditModal(null);return;}
    if(onContactAction)onContactAction(r);
    setEditModal(null);
  };
  return<>
    <ModuleCard title="Active Clients" icon="TabUser" helpSection="active" headerRight={<StatusPick value={status} onChange={(s)=>{skipFlipRef.current=true;setStatus(s);}}/>}>
      <div style={expanded?{maxHeight:SCROLL_MAX,overflowY:"auto"}:undefined}>
      <table style={{width:"100%",borderCollapse:"separate",borderSpacing:0,tableLayout:"fixed"}}>
        <colgroup>
          <col style={{width:"18%"}}/>
          <col style={{width:"16%"}}/>
          <col style={{width:"13%"}}/>
          <col style={{width:"14%"}}/>
          <col style={{width:"12%"}}/>
          <col style={{width:"13%"}}/>
          <col style={{width:"14%"}}/>
        </colgroup>
        {(()=>{
          // Sortable header. Active column shows the current direction. When the
          // user hovers an active column, the arrow flips to preview the *next*
          // direction a click would apply — clearer affordance than just a
          // hover color change.
          const SH=({l,k,extra,align,tip,dataTour})=>{
            const a=sortKey===k;
            const hovActive=a&&hoverSortKey===k;
            const dir=hovActive?(sortDir==="asc"?"desc":"asc"):sortDir;
            const arrow=<span className="th-arrow" style={{display:"inline-flex",color:a?"#5a52e0":"#cbd5e1",transform:dir==="desc"?"rotate(180deg)":"",opacity:a?1:0,transition:"transform .15s"}}><Ic name="ChevronDown" size={11}/></span>;
            const labelEl=tip?<Tip text={tip} pos="top" portal>{l}</Tip>:l;
            return<th
              data-tour={dataTour}
              style={{...DB_TH,cursor:"pointer",userSelect:"none",textAlign:align||"left",...(extra||{})}}
              onClick={()=>togSort(k)}
              onMouseEnter={()=>setHoverSortKey(k)}
              onMouseLeave={()=>setHoverSortKey(null)}>
              <div style={{display:"flex",alignItems:"center",gap:4,justifyContent:align==="center"?"center":(align==="right"?"flex-end":"flex-start")}}>
                {align==="center"&&<span aria-hidden="true" style={{visibility:"hidden",display:"inline-flex"}}><Ic name="ChevronDown" size={11}/></span>}
                {labelEl}
                {arrow}
              </div>
            </th>;
          };
          return<thead><tr>
            <SH l="Name" k="name" extra={{boxShadow:`inset 0 -1px 0 ${DB_BC}, inset 1px 0 0 ${DB_BC}`}} dataTour="ac-col-name"/>
            <th style={DB_TH} data-tour="ac-col-phone">Phone</th>
            <th style={DB_TH} data-tour="ac-col-status">Status</th>
            <th style={DB_TH} data-tour="ac-col-type">Type</th>
            <th style={DB_TH} data-tour="ac-col-lastaction">Last Action</th>
            <SH l="Days" k="days" align="center" tip="Days Since Last Action" dataTour="ac-col-days"/>
            <th style={{...DB_TH,boxShadow:`inset 0 -1px 0 ${DB_BC}, inset -1px 0 0 ${DB_BC}`}} data-tour="ac-col-actions"></th>
          </tr></thead>;
        })()}
        <tbody>
          {visibleRows.length===0?
            <tr><td colSpan={7} style={{...DB_TD,padding:32,textAlign:"center",color:TXTSUB,boxShadow:`inset 1px 0 0 ${DB_BC}, inset -1px 0 0 ${DB_BC}, inset 0 -1px 0 ${DB_BC}`,borderRadius:"0 0 8px 8px"}}>No {status==="All"?"":status+" "}Clients</td></tr>
          :visibleRows.map(({c,la,days},i)=>{
            // Last data row only gets rounded bottom corners when no footer follows it.
            const isLast=i===visibleRows.length-1&&!hasFooter;
            const tdFirst={boxShadow:`inset 1px 0 0 ${DB_BC}, inset 0 -1px 0 #e5e7eb`};
            const tdLast={boxShadow:`inset -1px 0 0 ${DB_BC}, inset 0 -1px 0 #e5e7eb`};
            const tdFirstL={boxShadow:`inset 1px 0 0 ${DB_BC}, inset 0 -1px 0 ${DB_BC}`,borderRadius:"0 0 0 8px"};
            const tdLastL={boxShadow:`inset -1px 0 0 ${DB_BC}, inset 0 -1px 0 ${DB_BC}`,borderRadius:"0 0 8px 0"};
            const tdMidL={boxShadow:`inset 0 -1px 0 ${DB_BC}`};
            const dispName=c.displayAs==="company"&&c.company?c.company:c.name;
            const sc=sColor(c.status);
            // Days color: TXTSUB by default; flips to red when overdue per
            // the contact's status threshold (New 1, Hot 7, Warm 15, Cold 30).
            // Closed/Inactive don't have thresholds so they always read TXTSUB.
            const threshold=ACTIVE_THRESHOLDS[c.status];
            const isOverdue=threshold!=null&&days!=null&&days>=threshold;
            const daysColor=isOverdue?"#dc2626":TXTSUB;
            const isGlowing=glowIds&&glowIds.has(c.id);
            return<tr key={c.id} data-active-row={c.id} className={"db-trow"+(isGlowing?" row-glow":"")} style={{background:i%2?"#f9fafb":"#fff"}}>
              <td style={{...DB_TD,...(isLast?tdFirstL:tdFirst)}} className="name-cell">
                <div style={{display:"flex",alignItems:"center",gap:10,minWidth:0,cursor:"pointer"}} onClick={()=>onViewContact&&onViewContact(c)}>
                  <div style={{position:"relative",flexShrink:0}}>
                    <div className="nav" style={{width:30,height:30,borderRadius:"50%",display:"flex",alignItems:"center",justifyContent:"center",fontSize:11,fontWeight:600,color:"#c0c8d4",border:"1.5px solid #e2e8f0",lineHeight:1,transition:"background .15s,border-color .15s,color .15s"}}>{dispName?dispName.split(" ").map(w=>w[0]).join("").slice(0,2):"?"}</div>
                    {window.PresenceDot&&<window.PresenceDot email={c.email} size={8}/>}
                  </div>
                  <div className="cname" style={{fontSize:12,fontWeight:500,color:TXTNAME,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis",minWidth:0,flex:1}}>{dispName}</div>
                  {window.UnreadDot&&<window.UnreadDot email={c.email}/>}
                </div>
              </td>
              <td style={{...DB_TD,...(isLast?tdMidL:{})}}>
                <span style={{display:"flex",alignItems:"center",gap:5,fontSize:12,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>{c.phone1&&<PhI type={c.phone1Type}/>}{c.phone1}</span>
              </td>
              <td style={{...DB_TD,...(isLast?tdMidL:{}),paddingTop:4,paddingBottom:4}}>
                <StatusCell value={c.status} options={STATUSES} onUpdate={v=>onChangeStatus&&onChangeStatus(c.id,v)}/>
              </td>
              <td style={{...DB_TD,...(isLast?tdMidL:{}),paddingTop:4,paddingBottom:4}}>
                <MultiCell values={c.types||[]} options={types} onUpdate={v=>onUpdateContactTypes&&onUpdateContactTypes(c.id,v)} manageProps={onManageTypes?{title:"Manage Types",items:types,onAdd:onManageTypes.onAdd,onRename:onManageTypes.onRename,onDelete:onManageTypes.onDelete,contacts:contacts,contactKey:"types",icon:"UserType"}:undefined}/>
              </td>
              <td style={{...DB_TD,...(isLast?tdMidL:{}),whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis",cursor:la?"pointer":"default"}}
                onClick={e=>{e.stopPropagation();if(la&&ACT_TYPE_TO_KEY[la.t])setActModal({contact:c,action:ACT_TYPE_TO_KEY[la.t]});}}
                onMouseEnter={e=>{if(la){const inner=e.currentTarget.querySelector('.la-inner');if(inner)inner.style.color="#5a52e0";const sub=e.currentTarget.querySelector('.la-sub');if(sub)sub.style.color="rgba(90,82,224,0.55)";const ic=e.currentTarget.querySelector('.la-ic');if(ic)ic.style.opacity="1";}}}
                onMouseLeave={e=>{const inner=e.currentTarget.querySelector('.la-inner');if(inner)inner.style.color=TXT;const sub=e.currentTarget.querySelector('.la-sub');if(sub)sub.style.color=TXTSUB;const ic=e.currentTarget.querySelector('.la-ic');if(ic)ic.style.opacity=".5";}}>
                {la?<div className="la-inner" style={{display:"inline-flex",alignItems:"center",gap:5,color:TXT,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis",transition:"color .15s"}}>
                  <span className="la-ic" style={{opacity:.5,display:"inline-flex",alignItems:"center",flexShrink:0,width:14,height:14,transition:"opacity .15s"}}><ActIc type={la.t} size={14} style={{color:"currentColor"}}/></span>
                  <span style={{fontSize:12}}>{fmtD(la.d)}</span>
                  <span className="la-sub" style={{fontSize:12,color:TXTSUB,transition:"color .15s"}}>{la.sub||la.t}</span>
                </div>:<span style={{fontSize:12,color:TXTSUB}}>{c.lastContact?fmtD(c.lastContact):"—"}</span>}
              </td>
              <td
                style={{...DB_TD,...(isLast?tdMidL:{}),textAlign:"center",fontVariantNumeric:"tabular-nums",fontWeight:600,color:daysColor,cursor:isOverdue?"pointer":"default",transition:"color .15s"}}
                onMouseEnter={e=>{if(isOverdue)e.currentTarget.style.color="#5a52e0";}}
                onMouseLeave={e=>{if(isOverdue)e.currentTarget.style.color=daysColor;}}>
                {(()=>{
                  const txt=days==null?"—":days;
                  if(!isOverdue)return txt;
                  // Tooltip: two-line layout. Line 1 has a small status dot
                  // followed by the urgency rule. Line 2 is the call-to-action.
                  const unit=threshold===1?"Day":"Days";
                  const tipBody=<div style={{textAlign:"center"}}>
                    <div style={{color:sColor(c.status),fontWeight:500}}>{`${c.status} Clients Require Action Within ${threshold} ${unit}`}</div>
                    <div style={{marginTop:6}}>Update Status Accordingly</div>
                  </div>;
                  return<Tip text={tipBody} pos="top" persistent portal tipStyle={{padding:"9px 12px",fontSize:12}}>{txt}</Tip>;
                })()}
              </td>
              <td style={{...DB_TD,...(isLast?tdLastL:tdLast)}}>
                <div data-tour="ac-actions" style={{display:"flex",gap:6,alignItems:"center",justifyContent:"flex-end"}}>
                  <QuickActions contact={c} onAction={(c2,act)=>setActModal({contact:c2,action:act})}/>
                  <TagIconBtn contact={c} allTags={tags} onUpdate={onUpdateContactTags} onAddTag={onAddTag} onDeleteTag={onDeleteTag}/>
                  <Tip text="Edit" pos="top"><button className="aicon" onClick={()=>setEditModal(c)}><Ic name="Edit" size={13}/></button></Tip>
                  <Tip text="Delete" pos="top"><button className="aicon aicon-danger" onClick={()=>setDeleteTarget(c)}><Ic name="Trash" size={13}/></button></Tip>
                </div>
              </td>
            </tr>;
          })}
        </tbody>
      </table>
      </div>
      {hasFooter&&<button ref={chevronRef} onClick={()=>{skipFlipRef.current=true;pinToggle(setExpanded);}} aria-label={expanded?"Show less":"Show more"} style={{width:"100%",background:"#eef1f6",border:"none",borderTop:"1px solid #e5e7eb",borderBottom:`1px solid ${DB_BC}`,boxShadow:`inset 1px 0 0 ${DB_BC}, inset -1px 0 0 ${DB_BC}`,padding:"7px 0",cursor:"pointer",display:"flex",alignItems:"center",justifyContent:"center",color:TXTSUB,borderRadius:"0 0 8px 8px",transition:"color .15s, background .15s"}} onMouseEnter={e=>{e.currentTarget.style.color="#5a52e0";e.currentTarget.style.background="#e6eaf2";}} onMouseLeave={e=>{e.currentTarget.style.color=TXTSUB;e.currentTarget.style.background="#eef1f6";}}>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round"><polyline points={expanded?"6 15 12 9 18 15":"6 9 12 15 18 9"}/></svg>
      </button>}
    </ModuleCard>
    {editModal&&<ContactForm contact={editModal} personId={editModal.personId||null} onSave={handleEditSave} onClose={()=>setEditModal(null)} sources={sources} types={types} tags={tags} contacts={contacts} onManageTypes={onManageTypes} onManageSources={onManageSources}/>}
    {deleteTarget&&<DeleteContactModal contact={deleteTarget} person={null} onClose={()=>setDeleteTarget(null)} onConfirm={r=>{setDeleteTarget(null);if(r.action==="deleteContact"&&onDeleteContact)onDeleteContact(r.contactId);else if(onContactAction)onContactAction(r);}}/>}
    {actModal&&actModal.action==="email"&&<EmailComposer contact={actModal.contact} onClose={()=>setActModal(null)} onLog={onLogActivity}/>}
    {actModal&&actModal.action!=="email"&&<ActivityModalShared contact={actModal.contact} action={actModal.action} onClose={()=>setActModal(null)} onLog={onLogActivity}/>}
  </>;
}

// Source dropdown for the leads filter — single-select with an "All" sentinel.
// Styled to match StatusPick (dark navy blend with the module header).
function SourcePick({value,onChange,options}){
  const r=useRefD(null);const[o,setO]=useDrop(r);
  const bg=o?"#1a2029":"#1f2935";const bdr="#3a4a63";
  const opts=["All",...options];
  return<div ref={r} style={{position:"relative",width:130,flexShrink:0}}>
    <div onClick={()=>setO(!o)} style={{display:"flex",alignItems:"center",gap:6,height:28,boxSizing:"border-box",padding:"0 8px 0 10px",background:bg,border:"1px solid "+bdr,borderRadius:o?"5px 5px 0 0":5,cursor:"pointer",transition:"background .15s"}}>
      <span style={{fontSize:11,fontWeight:600,color:"#fff",whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis",flex:1}}>{value==="All"?"Source":value}</span>
      <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,.55)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{flexShrink:0,transform:o?"rotate(180deg)":"none",transition:"transform .15s"}}><polyline points="6 9 12 15 18 9"/></svg>
    </div>
    {o&&<div style={{position:"absolute",top:"100%",left:0,right:0,background:"#1a2029",border:"1px solid "+bdr,borderTop:"none",borderRadius:"0 0 6px 6px",boxShadow:"0 8px 24px rgba(0,0,0,.35)",zIndex:100,overflow:"hidden"}}>
      {opts.filter(s=>s!==value).map((s,i,arr)=>(
        <div key={s} onClick={()=>{onChange(s);setO(false);}} style={{display:"flex",alignItems:"center",padding:"8px 10px",cursor:"pointer",borderBottom:i<arr.length-1?"1px solid rgba(255,255,255,.12)":"none",transition:"background .12s"}} onMouseEnter={e=>{e.currentTarget.style.background="rgba(255,255,255,.08)";}} onMouseLeave={e=>{e.currentTarget.style.background="transparent";}}>
          <span style={{fontSize:11,color:"rgba(255,255,255,.8)"}}>{s==="All"?"Source":s}</span>
        </div>
      ))}
    </div>}
  </div>;
}

// Lead delete confirmation modal — styled to mirror DeleteContactModal so the
// destructive flow feels consistent across the app. Includes an optional
// "Block Spam Emails from this Sender" checkbox; the email is shown above
// it so the agent can verify whose address would be blocked.
function DeleteLeadModal({lead,onClose,onConfirm}){
  // Persist the user's last block-spam choice — agents who delete a lead are
  // usually deleting because it's spam, so remembering the previous state
  // saves an extra click. Defaults to false on first ever use.
  const[blockSpam,setBlockSpam]=React.useState(()=>{try{return localStorage.getItem("blockLeadSpam")==="1";}catch(e){return false;}});
  const toggleBlockSpam=()=>setBlockSpam(v=>{const n=!v;try{localStorage.setItem("blockLeadSpam",n?"1":"0");}catch(e){}return n;});
  React.useEffect(()=>{const h=e=>{if(e.key==="Escape"){e.stopPropagation();onClose&&onClose();}};document.addEventListener("keydown",h);return()=>document.removeEventListener("keydown",h);},[onClose]);
  if(!lead)return null;
  const handleYes=()=>onConfirm&&onConfirm({blockSpam,email:lead.email||""});
  return<div style={{position:"fixed",inset:0,zIndex:1200,display:"flex",alignItems:"flex-start",justifyContent:"center",background:"rgba(0,0,0,.35)",paddingTop:"max(16px, calc(50vh - 180px))"}} onClick={onClose}>
    <div style={{width:400,background:"#fff",borderRadius:12,boxShadow:"0 20px 60px rgba(0,0,0,.2)",overflow:"visible"}} onClick={e=>e.stopPropagation()}>
      <div style={{background:"#ef4444",padding:"12px 16px",display:"flex",alignItems:"center",gap:8,borderRadius:"12px 12px 0 0"}}>
        <Ic name="Funnel" size={20} style={{color:"#fff"}}/>
        <span style={{fontSize:13,fontWeight:700,color:"#fff",letterSpacing:".5px",textTransform:"uppercase"}}>Delete Lead</span>
        <div style={{marginLeft:"auto",cursor:"pointer",color:"rgba(255,255,255,.85)",display:"flex",borderRadius:4,padding:2}} onMouseEnter={e=>{e.currentTarget.style.color="#fff";e.currentTarget.style.background="rgba(255,255,255,.15)";}} onMouseLeave={e=>{e.currentTarget.style.color="rgba(255,255,255,.85)";e.currentTarget.style.background="transparent";}} onClick={onClose}><Ic name="X" size={15}/></div>
      </div>
      <div style={{padding:"20px 24px",textAlign:"center"}}>
        <div style={{fontSize:12,fontWeight:700,color:"#ef4444",letterSpacing:".3px",marginBottom:4}}>{lead.name}</div>
        {lead.email&&<div style={{fontSize:11,color:TXTSUB,lineHeight:1.5,marginBottom:14}}>{lead.email}</div>}
        <div style={{fontSize:12,color:"#64748b",lineHeight:1.5}}>Permanently Delete this Lead?</div>
        {lead.email&&<div style={{marginTop:18,display:"flex",alignItems:"center",justifyContent:"center",gap:6,cursor:"pointer",userSelect:"none"}} onClick={toggleBlockSpam}>
          <div style={{width:16,height:16,borderRadius:3,border:"1.5px solid #cbd5e1",background:"#fff",display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0}}>
            {blockSpam&&<svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="#ef4444" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12"/></svg>}
          </div>
          <span style={{fontSize:12,color:TXTSUB,fontWeight:400}}>Block Spam</span>
        </div>}
      </div>
      <div style={{borderTop:"1px solid #e2e8f0",background:"#eef1f6",borderRadius:"0 0 12px 12px",padding:"0 20px",height:60,display:"flex",alignItems:"center",justifyContent:"center",gap:10}}>
        <button style={{height:32,width:72,padding:0,borderRadius:6,display:"inline-flex",alignItems:"center",justifyContent:"center",border:"1px solid #d5d9e2",background:"#fff",fontSize:12,fontWeight:600,color:TXT,cursor:"pointer",fontFamily:"'Open Sans',sans-serif",transition:"all .15s"}} onMouseEnter={e=>{e.currentTarget.style.background="#5a52e0";e.currentTarget.style.color="#fff";e.currentTarget.style.borderColor="#5a52e0";}} onMouseLeave={e=>{e.currentTarget.style.background="#fff";e.currentTarget.style.color=TXT;e.currentTarget.style.borderColor="#d5d9e2";}} onClick={onClose}>No</button>
        <button style={{height:32,width:72,padding:0,borderRadius:6,display:"inline-flex",alignItems:"center",justifyContent:"center",border:"1px solid #d5d9e2",background:"#fff",fontSize:12,fontWeight:600,color:TXT,cursor:"pointer",fontFamily:"'Open Sans',sans-serif",transition:"all .15s"}} onMouseEnter={e=>{e.currentTarget.style.background="#ef4444";e.currentTarget.style.color="#fff";e.currentTarget.style.borderColor="#ef4444";}} onMouseLeave={e=>{e.currentTarget.style.background="#fff";e.currentTarget.style.color=TXT;e.currentTarget.style.borderColor="#d5d9e2";}} onClick={handleYes}>Yes</button>
      </div>
    </div>
  </div>;
}

function WebsiteLeadsSection({leads,setLeads,contacts,setContacts,sources,types,tags,onLogActivity,onContactCreated,onToast,pinToggle}){
  const[expanded,setExpanded]=useStateD(false);
  const[sortKey,setSortKey]=useStateD("date");
  const[sortDir,setSortDir]=useStateD("desc");
  const[hoverSortKey,setHoverSortKey]=useStateD(null);
  const[delConfirm,setDelConfirm]=useStateD(null);
  const[actModal,setActModal]=useStateD(null);
  const[addModalLead,setAddModalLead]=useStateD(null);
  const chevronRef=useRefD(null);
  const COLLAPSED_LIMIT=6;
  // Last selected type — mirrors the sync-board's quick-mode lastTypeRef.
  // Future: lift this to App-level so the two flows share one source of truth.
  const lastTypeRef=useRefD("Buyer");
  const HDR_H=35;const SCROLL_ROWS=10;const ROW_PX=42;const SCROLL_MAX=HDR_H+ROW_PX*SCROLL_ROWS;
  const togSort=k=>{
    skipFlipRef.current=true;
    if(sortKey===k){setSortDir(d=>d==="asc"?"desc":"asc");}
    else{setSortKey(k);setSortDir(k==="date"?"desc":"asc");}
  };
  // Group leads by email so multiple inquiries from the same person collapse
  // into one queue row. Leads without email are their own one-member group.
  // Sorting: each group's primary lead (latest by date) drives the sort, so
  // a group with a recent inquiry rises to the top regardless of older
  // members. Inside a group, leads are kept sorted desc-by-date.
  const rows=useMemoD(()=>{
    const groups=new Map();
    leads.forEach(lead=>{
      const key=(lead.email||"").trim().toLowerCase()||"__no-email__"+lead.id;
      const g=groups.get(key)||{key,email:lead.email||"",members:[]};
      g.members.push(lead);
      groups.set(key,g);
    });
    // Sort key is the full receivedAt timestamp (ISO with time) when
    // available, falling back to the date-only string for legacy seed
    // rows. Without the timestamp, multiple leads on the same calendar
    // day collapse to identical sort keys and the agent can't tell
    // which arrived more recently.
    const sortKeyFor = lead => lead.receivedAt || lead.date || "";
    const arr=Array.from(groups.values()).map(g=>{
      const members=[...g.members].sort((a,b)=>sortKeyFor(b).localeCompare(sortKeyFor(a)));
      return{...g,members,primary:members[0],older:members.slice(1)};
    });
    arr.sort((a,b)=>{
      let cmp=0;
      if(sortKey==="name")cmp=(a.primary.name||"").localeCompare(b.primary.name||"");
      else cmp=sortKeyFor(a.primary).localeCompare(sortKeyFor(b.primary));
      return sortDir==="asc"?cmp:-cmp;
    });
    return arr;
  },[leads,sortKey,sortDir]);
  // Tracks which groups (by key) are expanded inline. Reset to empty whenever
  // leads change so a removed group doesn't leave a stale entry.
  const[expandedGroups,setExpandedGroups]=useStateD(()=>new Set());
  const[hoverGroup,setHoverGroup]=useStateD(null);
  const leadsBodyRef=useRefD(null);
  const toggleGroup=key=>{
    setExpandedGroups(p=>{const n=new Set(p);if(n.has(key))n.delete(key);else n.add(key);return n;});
  };
  // Close any open lead-group popup when the agent clicks elsewhere on the
  // page — same affordance any dropdown should have. Clicks inside the leads
  // tbody are handled by toggleGroup; this listener only fires for outside.
  React.useEffect(()=>{
    if(expandedGroups.size===0)return;
    const handler=(e)=>{
      if(leadsBodyRef.current&&!leadsBodyRef.current.contains(e.target)){
        setExpandedGroups(new Set());
      }
    };
    document.addEventListener("mousedown",handler);
    return ()=>document.removeEventListener("mousedown",handler);
  },[expandedGroups]);
  const visibleRows=expanded?rows:rows.slice(0,COLLAPSED_LIMIT);
  const hasFooter=rows.length>COLLAPSED_LIMIT;
  // FLIP reorder animation — same pattern as ActiveClientsSection. When a
  // lead is removed (imported, deleted, dismissed) the surviving rows slide
  // up smoothly instead of jumping. Gated by order-change check + mount
  // delay so unrelated re-renders and initial layout don't trigger slides.
  const prevRectsRef=useRefD({});
  const prevOrderRef=useRefD([]);
  const skipFlipRef=useRefD(false);
  const mountedRef=useRefD(false);
  React.useEffect(()=>{const t=setTimeout(()=>{mountedRef.current=true;},400);return()=>clearTimeout(t);},[]);
  React.useLayoutEffect(()=>{
    const prev=prevRectsRef.current;
    const trs=document.querySelectorAll('[data-lead-row]');
    const next={};const order=[];
    trs.forEach(el=>{const id=el.getAttribute('data-lead-row');next[id]={top:el.offsetTop};order.push(id);});
    const orderChanged=order.length!==prevOrderRef.current.length||order.some((id,i)=>prevOrderRef.current[i]!==id);
    if(Object.keys(prev).length&&!skipFlipRef.current&&mountedRef.current&&orderChanged){
      trs.forEach(el=>{
        const id=el.getAttribute('data-lead-row');
        const oldR=prev[id];const newR=next[id];
        if(!oldR||!newR)return;
        const dy=oldR.top-newR.top;
        if(Math.abs(dy)<2)return;
        el.style.transform='translateY('+dy+'px)';
        el.style.transition='none';
        requestAnimationFrame(()=>requestAnimationFrame(()=>{
          el.style.transition='transform .35s cubic-bezier(.4,0,.2,1)';
          el.style.transform='';
        }));
      });
    }
    skipFlipRef.current=false;
    prevRectsRef.current=next;
    prevOrderRef.current=order;
  });
  // Build a contact from a lead. Status defaults to "New" — the user reviews
  // the contact at the top of Active Clients and bumps to Warm/Hot manually.
  // Type defaults to the last-used Type so multi-lead workflows are fast.
  const buildContactFromLead=(lead)=>{
    const td=new Date().toISOString().slice(0,10);
    const lastType=lastTypeRef.current||"Buyer";
    return mkC(lead.name||"",lead.email||"",lead.phone||"","mobile","","mobile",[lastType],"New",lead.source||"",[],snapScore("New",50),"",td,td,"","","","","","");
  };
  // Plus button: open the New Contact modal prefilled with the lead's info.
  // User can review/edit before saving — supports the "convert without
  // responding yet" workflow.
  // Build an "Email Lead" activity record from a lead inquiry — used when a
  // grouped lead becomes a contact, so each inquiry survives in the contact's
  // activity history rather than being silently discarded.
  const buildLeadActivity=(lead,cid)=>({
    id:uid(),cid,personId:null,n:"Michael Gabriel",
    d:lead.date||new Date().toISOString().slice(0,10),
    dt:(lead.date||new Date().toISOString().slice(0,10))+"T09:00:00",
    t:"Email",sub:"Lead",status:"completed",l:lead.listing||"",
    subject:"Lead from "+(lead.source||"website"),
    m:lead.message||""
  });
  const handleAddSave=(r)=>{
    if(!addModalLead){setAddModalLead(null);return;}
    if(r&&r.action==="create"){
      const p=r.person||{};
      const td=new Date().toISOString().slice(0,10);
      const nc=mkC(p.name||"",p.email||"",p.phone1||"","mobile",p.phone2||"","mobile",r.types||[],r.status||"New",r.source||"",[],snapScore(r.status||"New",50),"",td,td,p.birthday||"",p.address||"",p.city||"",p.state||"",p.company||"",p.title||"");
      nc.zip=p.zip||"";nc.country=p.country||"";
      setContacts(prev=>[...prev,nc]);
      if(onContactCreated)onContactCreated(nc.id);
      // Migrate every lead in the group as an "Email Lead" activity, then
      // remove the entire group from the queue.
      const groupIds=addModalLead._groupIds||[addModalLead.id];
      const groupLeads=leads.filter(l=>groupIds.includes(l.id));
      groupLeads.forEach(gl=>{if(onLogActivity)onLogActivity(buildLeadActivity(gl,nc.id));});
      setLeads(prev=>prev.filter(l=>!groupIds.includes(l.id)));
      const n=groupIds.length;
      if(onToast)onToast(n>1?`Contact created · ${n} inquiries logged`:"Contact created from lead");
    }
    setAddModalLead(null);
  };
  // Activity flow: any activity (Email/Call/Tour/Meeting/Text/Task) saved
  // against a lead auto-creates the contact AND logs the activity. Cancel/
  // Discard leaves the lead intact — no orphaned contacts.
  const handleActivityLog=(activity)=>{
    if(!actModal)return;
    const lead=actModal.lead;
    const nc=buildContactFromLead(lead);
    setContacts(p=>[...p,nc]);
    // Pass the user's activity dt so Created can be backdated 1 minute before,
    // ensuring the user's actual activity (Call/Email/etc) shows as Last Action.
    if(onContactCreated)onContactCreated(nc.id,activity.dt);
    // Migrate every inquiry in the group as an "Email Lead" activity before
    // logging the user's chosen action on top.
    const groupIds=lead._groupIds||[lead.id];
    const groupLeads=leads.filter(l=>groupIds.includes(l.id));
    groupLeads.forEach(gl=>{if(onLogActivity)onLogActivity(buildLeadActivity(gl,nc.id));});
    if(onLogActivity)onLogActivity({...activity,cid:nc.id});
    setLeads(p=>p.filter(l=>!groupIds.includes(l.id)));
    setActModal(null);
    const n=groupIds.length;
    if(onToast)onToast(n>1?`Contact created · ${n} inquiries logged`:"Contact created from lead");
  };
  // Listing click — opens the listing's detail page in a new tab. Uses Google
  // Maps as a stand-in until the listings module ships its own detail route.
  const handleListingClick=(listing)=>{
    if(!listing)return;
    const url="https://www.google.com/maps/search/?api=1&query="+encodeURIComponent(listing);
    window.open(url,"_blank","noopener,noreferrer");
  };
  const deleteLead=(lead,result)=>{
    // Delete every inquiry in the lead's group, not just the row clicked.
    const groupIds=lead._groupIds||[lead.id];
    setLeads(p=>p.filter(l=>!groupIds.includes(l.id)));
    setDelConfirm(null);
    const n=groupIds.length;
    const base=n>1?`${n} inquiries deleted`:"Lead deleted";
    const msg=result&&result.blockSpam?base+" · sender blocked":base;
    if(onToast)onToast(msg);
  };
  // Temp contact for the activity modal — id matches lead so composer state
  // stays coherent; cid is overwritten on save inside handleActivityLog.
  const actContact=actModal?{id:actModal.lead.id,name:actModal.lead.name,email:actModal.lead.email,phone1:actModal.lead.phone||"",phone1Type:"mobile",source:actModal.lead.source||"",company:""}:null;
  return<>
    <ModuleCard title="New Leads" icon="Funnel" helpSection="leads" headerRight={
      <Tip pos="bottom" portal persistent align="right" rightInset={-14} arrowOffset={19} tipStyle={{padding:"10px 14px",fontSize:12,maxWidth:340,whiteSpace:"normal",lineHeight:1.5}} text={
        <div style={{textAlign:"center"}}>
          <div style={{display:"inline-flex",alignItems:"center",gap:6,flexWrap:"wrap",justifyContent:"center"}}>
            <span>Creating an Action</span>
            <span style={{display:"inline-flex",alignItems:"center"}}><Ic name="Activity" size={13}/></span>
            <span>or Contact</span>
            <span style={{display:"inline-flex",alignItems:"center"}}><Ic name="Plus" size={13}/></span>
          </div>
          <div style={{marginTop:4}}>Automatically Imports the Lead with a Status of "New"</div>
        </div>
      }>
        <span style={{display:"inline-flex",alignItems:"center",justifyContent:"center",width:21,height:21,borderRadius:"50%",background:"#94a3b8",color:"#fff",cursor:"pointer",fontSize:14,fontWeight:700,fontFamily:"'Times New Roman', Georgia, serif",lineHeight:1,fontStyle:"italic",userSelect:"none",paddingTop:2,boxSizing:"border-box",transition:"background .15s"}} onMouseEnter={e=>{e.currentTarget.style.background="#5a52e0";}} onMouseLeave={e=>{e.currentTarget.style.background="#94a3b8";}}>i</span>
      </Tip>
    }>
      <div style={expanded?{maxHeight:SCROLL_MAX,overflowY:"auto"}:undefined}>
      <table style={{width:"100%",borderCollapse:"separate",borderSpacing:0,tableLayout:"fixed"}}>
        <colgroup>
          <col style={{width:"18%"}}/>
          <col style={{width:"13%"}}/>
          <col style={{width:"11%"}}/>
          <col style={{width:"14%"}}/>
          <col style={{width:"34%"}}/>
          <col style={{width:"10%"}}/>
        </colgroup>
        {(()=>{
          const SH=({l,k,extra,align})=>{
            const a=sortKey===k;
            const hovActive=a&&hoverSortKey===k;
            const dir=hovActive?(sortDir==="asc"?"desc":"asc"):sortDir;
            const arrow=<span className="th-arrow" style={{display:"inline-flex",color:a?"#5a52e0":"#cbd5e1",transform:dir==="desc"?"rotate(180deg)":"",opacity:a?1:0,transition:"transform .15s"}}><Ic name="ChevronDown" size={11}/></span>;
            return<th
              style={{...DB_TH,cursor:"pointer",userSelect:"none",textAlign:align||"left",...(extra||{})}}
              onClick={()=>togSort(k)}
              onMouseEnter={()=>setHoverSortKey(k)}
              onMouseLeave={()=>setHoverSortKey(null)}>
              <div style={{display:"flex",alignItems:"center",gap:4}}>{l}{arrow}</div>
            </th>;
          };
          return<thead><tr>
            <SH l="Name" k="name" extra={{boxShadow:`inset 0 -1px 0 ${DB_BC}, inset 1px 0 0 ${DB_BC}`}}/>
            <th style={DB_TH}>Phone</th>
            <SH l="Date" k="date"/>
            <th style={DB_TH}>Source</th>
            <th style={DB_TH}>Message</th>
            <th style={{...DB_TH,boxShadow:`inset 0 -1px 0 ${DB_BC}, inset -1px 0 0 ${DB_BC}`}}></th>
          </tr></thead>;
        })()}
        <tbody ref={leadsBodyRef}>
          {visibleRows.length===0?
            <tr><td colSpan={6} style={{...DB_TD,padding:32,textAlign:"center",color:TXTSUB,boxShadow:`inset 1px 0 0 ${DB_BC}, inset -1px 0 0 ${DB_BC}, inset 0 -1px 0 ${DB_BC}`,borderRadius:"0 0 8px 8px"}}>No Leads</td></tr>
          :visibleRows.map((group,i)=>{
            const isLast=i===visibleRows.length-1&&!hasFooter;
            const tdFirst={boxShadow:`inset 1px 0 0 ${DB_BC}, inset 0 -1px 0 #e5e7eb`};
            const tdLast={boxShadow:`inset -1px 0 0 ${DB_BC}, inset 0 -1px 0 #e5e7eb`};
            const tdFirstL={boxShadow:`inset 1px 0 0 ${DB_BC}, inset 0 -1px 0 ${DB_BC}`,borderRadius:"0 0 0 8px"};
            const tdLastL={boxShadow:`inset -1px 0 0 ${DB_BC}, inset 0 -1px 0 ${DB_BC}`,borderRadius:"0 0 8px 0"};
            const tdMidL={boxShadow:`inset 0 -1px 0 ${DB_BC}`};
            const tdMid={boxShadow:`inset 0 -1px 0 #e5e7eb`};
            const lead=group.primary;
            const groupIds=group.members.map(m=>m.id);
            const leadWithGroup={...lead,_groupIds:groupIds};
            const isMulti=group.members.length>1;
            const isOpen=expandedGroups.has(group.key);
            const rowBg=i%2?"#f9fafb":"#fff";
            // Primary row (latest inquiry). For multi-inquiry groups, name
            // shows a count badge and the row is clickable to expand.
            const primaryTr=<tr key={group.key} data-lead-row={group.key} className="db-trow" style={{background:rowBg}}>
              <td style={{...DB_TD,...(isLast?tdFirstL:tdFirst)}}>
                <div style={{display:"flex",alignItems:"center",gap:10,minWidth:0,cursor:isMulti?"pointer":"default"}} onClick={()=>{if(isMulti)toggleGroup(group.key);}} onMouseEnter={()=>{if(isMulti)setHoverGroup(group.key);}} onMouseLeave={()=>setHoverGroup(null)}>
                  {(()=>{const active=isMulti&&(hoverGroup===group.key||isOpen);
                    if(isMulti){
                      return<div style={{width:30,height:30,borderRadius:"50%",display:"flex",alignItems:"center",justifyContent:"center",fontSize:13,fontWeight:700,color:active?"#5a52e0":TXTSUB,flexShrink:0,border:active?"1.5px solid #c7d2fe":"1.5px solid #e2e8f0",background:active?"#eef0ff":"#fff",lineHeight:1,transition:"background .15s, color .15s, border-color .15s"}}>{group.members.length}</div>;
                    }
                    return<div className="nav" style={{width:30,height:30,borderRadius:"50%",display:"flex",alignItems:"center",justifyContent:"center",fontSize:11,fontWeight:600,color:"#c0c8d4",flexShrink:0,border:"1.5px solid #e2e8f0",lineHeight:1}}>{lead.name?lead.name.split(" ").map(w=>w[0]).join("").slice(0,2):"?"}</div>;
                  })()}
                  <div style={{display:"flex",alignItems:"center",gap:6,minWidth:0,flex:1}}>
                    <span style={{fontSize:12,fontWeight:500,color:isMulti&&(hoverGroup===group.key||isOpen)?"#5a52e0":TXTNAME,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis",minWidth:0,transition:"color .15s"}}>{lead.name}</span>
                    {isMulti&&(hoverGroup===group.key||isOpen)&&<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="#5a52e0" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{flexShrink:0,transform:isOpen?"rotate(180deg)":"none",transition:"transform .15s"}}><polyline points="6 9 12 15 18 9"/></svg>}
                  </div>
                </div>
              </td>
              <td style={{...DB_TD,...(isLast&&!isOpen?tdMidL:tdMid),whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>{lead.phone||""}</td>
              <td style={{...DB_TD,...(isLast&&!isOpen?tdMidL:tdMid),whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>{fmtD(lead.date)}</td>
              <td style={{...DB_TD,...(isLast&&!isOpen?tdMidL:tdMid),whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>{lead.source}</td>
              <td style={{...DB_TD,...(isLast&&!isOpen?tdMidL:tdMid)}}>{lead.listing?<ListingMessageCell listing={lead.listing} message={lead.message} onClick={handleListingClick}/>:<OverflowCell text={lead.message}/>}</td>
              <td style={{...DB_TD,...(isLast&&!isOpen?tdLastL:tdLast),padding:"6px 14px 6px 0"}}>
                <div style={{display:"flex",gap:6,alignItems:"center",justifyContent:"flex-end"}}>
                  <QuickActions contact={leadWithGroup} onAction={(c,act)=>setActModal({lead:c,action:act})}/>
                  <Tip text="Create Contact" pos="top"><button className="aicon" onClick={()=>setAddModalLead(leadWithGroup)}><Ic name="Plus" size={13}/></button></Tip>
                  <Tip text={isMulti?"Delete All":"Delete"} pos="top"><button className="aicon aicon-danger" onClick={()=>setDelConfirm(leadWithGroup)}><Ic name="Trash" size={13}/></button></Tip>
                </div>
              </td>
            </tr>;
            // Older inquiries — only rendered when the group is expanded.
            // Slightly indented; no avatar; no actions (group-level only).
            // Older inquiries render in an absolute-positioned overlay that
            // floats over the rows below — does NOT push them down. The
            // overlay container spans cols 1-5 only (Name through Message),
            // leaving the 6th action column uncovered. Column widths inside
            // the popup are scaled so they align with the parent table:
            // parent cols 1-5 sum to 90%, so each col here is (parent% / 90).
            const subPad="6px "+COL_PAD+"px";
            const subTrs=isOpen?<tr key={group.key+"-popup"} style={{height:0}}>
              <td colSpan={5} style={{padding:0,height:0,position:"relative",border:"none",background:"transparent"}}>
                <div style={{position:"absolute",top:0,left:0,right:0,zIndex:5,borderRadius:"0 0 8px 8px",overflow:"hidden",boxShadow:"0 14px 10px -8px rgba(0,0,0,.22)"}}>
                  <table style={{width:"100%",borderCollapse:"separate",borderSpacing:0,tableLayout:"fixed",background:"#fff"}}>
                    <colgroup>
                      <col style={{width:"20%"}}/>
                      <col style={{width:"14.44%"}}/>
                      <col style={{width:"12.22%"}}/>
                      <col style={{width:"15.56%"}}/>
                      <col style={{width:"37.78%"}}/>
                    </colgroup>
                    <tbody>
                      {group.older.map((m,j)=>{
                        const subIsLastInGroup=j===group.older.length-1;
                        // Every cell carries a bottom inset border so the
                        // separator runs continuously across the popup width.
                        const bottomLine=`inset 0 -1px 0 ${subIsLastInGroup?DB_BC:"#e8eaef"}`;
                        const subTdFirst={boxShadow:`inset 1px 0 0 ${DB_BC}, ${bottomLine}`};
                        const subTdMid={boxShadow:bottomLine};
                        const subTdLast={boxShadow:`inset -1px 0 0 ${DB_BC}, ${bottomLine}`};
                        const radF=subIsLastInGroup?{borderRadius:"0 0 0 8px"}:{};
                        const radL=subIsLastInGroup?{borderRadius:"0 0 8px 0"}:{};
                        return<tr key={m.id} style={{height:45}}>
                          {/* Name column repeats the lead's name (in the same
                              muted color as Phone/Date/Source columns) so it
                              reads as supplementary info rather than a new lead. */}
                          <td style={{...DB_TD,padding:subPad,...subTdFirst,...radF,paddingLeft:54,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>{m.name||lead.name||""}</td>
                          <td style={{...DB_TD,padding:subPad,...subTdMid,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>{m.phone||""}</td>
                          <td style={{...DB_TD,padding:subPad,...subTdMid,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>{fmtD(m.date)}</td>
                          <td style={{...DB_TD,padding:subPad,...subTdMid,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>{m.source}</td>
                          {/* Message cell uses the same ListingMessageCell as the
                              primary row so listing+message styling stays consistent. */}
                          <td style={{...DB_TD,padding:subPad,...subTdLast,...radL}}>{m.listing?<ListingMessageCell listing={m.listing} message={m.message} onClick={handleListingClick}/>:<OverflowCell text={m.message}/>}</td>
                        </tr>;
                      })}
                    </tbody>
                  </table>
                </div>
              </td>
              <td style={{padding:0,border:"none",background:"transparent"}}></td>
            </tr>:null;
            return<React.Fragment key={group.key}>{primaryTr}{subTrs}</React.Fragment>;
          })}
        </tbody>
      </table>
      </div>
      {hasFooter&&<button ref={chevronRef} onClick={()=>{skipFlipRef.current=true;pinToggle(setExpanded);}} aria-label={expanded?"Show less":"Show more"} style={{width:"100%",background:"#eef1f6",border:"none",borderTop:"1px solid #e5e7eb",borderBottom:`1px solid ${DB_BC}`,boxShadow:`inset 1px 0 0 ${DB_BC}, inset -1px 0 0 ${DB_BC}`,padding:"7px 0",cursor:"pointer",display:"flex",alignItems:"center",justifyContent:"center",color:TXTSUB,borderRadius:"0 0 8px 8px",transition:"color .15s, background .15s"}} onMouseEnter={e=>{e.currentTarget.style.color="#5a52e0";e.currentTarget.style.background="#e6eaf2";}} onMouseLeave={e=>{e.currentTarget.style.color=TXTSUB;e.currentTarget.style.background="#eef1f6";}}>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round"><polyline points={expanded?"6 15 12 9 18 15":"6 9 12 15 18 9"}/></svg>
      </button>}
    </ModuleCard>
    {/* Lead delete — visual matches the standard DeleteContactModal red banner.
        Adds an optional "Block Spam Emails from this Sender" checkbox so the
        agent can flag obvious spam at delete time. Email address shown above
        the checkbox for confirmation. */}
    {delConfirm&&<DeleteLeadModal lead={delConfirm} onClose={()=>setDelConfirm(null)} onConfirm={r=>deleteLead(delConfirm,r)}/>}
    {actModal&&actModal.action==="email"&&<EmailComposer contact={actContact} replyTo={actModal.lead.email} replySubject={"Re: Inquiry from "+actModal.lead.source} onClose={()=>setActModal(null)} onLog={handleActivityLog}/>}
    {actModal&&actModal.action!=="email"&&<ActivityModalShared contact={actContact} action={actModal.action} onClose={()=>setActModal(null)} onLog={handleActivityLog}/>}
    {addModalLead&&<ContactForm contact={null} prefill={{name:addModalLead.name,email:addModalLead.email,phone:addModalLead.phone||"",source:addModalLead.source,status:"New",types:[lastTypeRef.current||"Buyer"]}} sources={sources} types={types} tags={tags} contacts={contacts} onSave={handleAddSave} onClose={()=>setAddModalLead(null)}/>}
  </>;
}

// Format activity date as "Today" / "Tomorrow" / "Wed 4/30" — relative for
// near dates, abbreviated weekday + numeric for further out.
function fmtSchedDate(dStr){
  if(!dStr)return"";
  const parts=dStr.split("-");
  if(parts.length<3)return dStr;
  const d=new Date(parseInt(parts[0],10),parseInt(parts[1],10)-1,parseInt(parts[2],10));
  const now=new Date();
  const today=new Date(now.getFullYear(),now.getMonth(),now.getDate());
  const diff=Math.round((d-today)/86400000);
  if(diff===0)return"Today";
  if(diff===1)return"Tomorrow";
  const DN=["Sun","Mon","Tue","Wed","Thu","Fri","Sat"];
  return DN[d.getDay()]+" "+(d.getMonth()+1)+"/"+d.getDate();
}
function fmtSchedTime(dt){
  if(!dt||!dt.includes("T"))return"";
  const t=dt.split("T")[1];if(!t)return"";
  const[h,m]=t.split(":");const hr=parseInt(h,10);
  const ap=hr>=12?"PM":"AM";const h12=hr===0?12:hr>12?hr-12:hr;
  return h12+":"+m+" "+ap;
}

// Inbox: incoming email/text from existing contacts that the agent hasn't
// responded to yet. Industry pattern (Follow Up Boss / KvCORE / Sierra) — keep
// inbound triage separate from scheduled outbound actions. Items drop off when
// the thread gets a reply (logic to be wired once email/text sync is live).
function fmtInboxTime(dt){
  if(!dt||!dt.includes("T"))return"";
  const[d,t]=dt.split("T");
  const parts=d.split("-");
  const dObj=new Date(parseInt(parts[0],10),parseInt(parts[1],10)-1,parseInt(parts[2],10));
  const now=new Date();
  const today=new Date(now.getFullYear(),now.getMonth(),now.getDate());
  const diff=Math.round((today-dObj)/86400000);
  const[h,m]=t.split(":");const hr=parseInt(h,10);
  const ap=hr>=12?"PM":"AM";const h12=hr===0?12:hr>12?hr-12:hr;
  const time=h12+":"+m+" "+ap;
  if(diff===0)return"Today "+time;
  if(diff===1)return"Yesterday "+time;
  const DN=["Sun","Mon","Tue","Wed","Thu","Fri","Sat"];
  return DN[dObj.getDay()]+" "+(dObj.getMonth()+1)+"/"+dObj.getDate()+" "+time;
}

// Email reply button — flap-color swaps on hover so the envelope reads
// crisply both at rest (gray rect, white flap) and over the purple aicon
// hover state (white rect, dark flap). Same trick the rest of the app uses
// via ActIc's `dark` prop, just toggled by hover here.
function EmailReplyBtn({label,onClick}){
  const[h,setH]=useStateD(false);
  return<Tip text={label} pos="top">
    <button className="aicon" onClick={onClick} onMouseEnter={()=>setH(true)} onMouseLeave={()=>setH(false)}>
      <ActIc type="Email" size={13} dark={h}/>
    </button>
  </Tip>;
}

function InboxSection({inbox,setInbox,contacts,onViewContact,onLogActivity,pinToggle,pinAction}){
  const[expanded,setExpanded]=useStateD(false);
  const[actModal,setActModal]=useStateD(null);
  // Open-email state — populated when the user clicks the Message preview
  // cell of an inbox row. EmailReader (window.EmailReader from activity.jsx)
  // fetches the full body via emailProvider.readEmail(msgId). For items
  // without a msgId (seed data, leads, chats), EmailReader falls back to
  // rendering the snippet/subject we already have on hand.
  const[readEmail,setReadEmail]=useStateD(null);
  // Per-row dismissal of the mismatched-phone display. When the agent
  // clicks the RotateCcw "Use Existing Number" icon, we add the inbox
  // item id to this set and the cell renders the contact's phone1 from
  // there on (still in the current session). No backend persistence yet —
  // a reload restores the mismatch display. Once the agent actually adds
  // the new phone to the contact, the mismatch resolves naturally because
  // phone1/phone2 will now match item.phone.
  const[dismissedMismatchIds,setDismissedMismatchIds]=useStateD(()=>new Set());
  // Pixel-exact column widths measured from the parent table's <thead>.
  // The popup-overlay's inner colgroup uses these so older-row cells land
  // PIXEL-PERFECT under their parent-row counterparts. Percentage colgroups
  // were drifting 1-6px on cols 3-7 due to browser sub-pixel rounding on
  // odd percentages (11/12/14 don't divide evenly into typical widths).
  // Falls back to percentages until the first measurement lands.
  const inboxTableRef=useRefD(null);
  const[inboxColPx,setInboxColPx]=useStateD(null);
  React.useEffect(()=>{
    const tbl=inboxTableRef.current;
    if(!tbl||typeof ResizeObserver==="undefined")return;
    const update=()=>{
      const ths=tbl.querySelectorAll("thead th");
      if(!ths.length)return;
      const ws=Array.from(ths).map(th=>th.offsetWidth);
      // Only setState when the array actually changes — avoids re-render
      // churn on every ResizeObserver tick during stable layouts (which
      // would also fight the FLIP animations on inbox row reorder).
      setInboxColPx(prev=>{
        if(!prev||prev.length!==ws.length)return ws;
        for(let i=0;i<ws.length;i++)if(Math.abs(prev[i]-ws[i])>0.5)return ws;
        return prev;
      });
    };
    update();
    const ro=new ResizeObserver(update);
    ro.observe(tbl);
    return ()=>ro.disconnect();
  },[]);
  const chevronRef=useRefD(null);
  const COLLAPSED_LIMIT=6;
  const HDR_H=35;const SCROLL_ROWS=10;const ROW_PX=42;const SCROLL_MAX=HDR_H+ROW_PX*SCROLL_ROWS;
  // FLIP refs declared up here (instead of below the row builder) so dismiss
  // can refresh the captured positions immediately before mutating state.
  // Otherwise prevRectsRef would still hold the rects from the LAST render —
  // which on the very first dismiss is the initial render at the top of the
  // page, before the user scrolled to the inbox. Stale rects produce huge
  // dy values and a jarring slide on the first click only.
  const prevRectsRef=useRefD({});
  const prevOrderRef=useRefD([]);
  const skipFlipRef=useRefD(false);
  const mountedRef=useRefD(false);
  // Re-measure positions of every inbox row right now and seed prevRectsRef
  // with them, so the next layoutEffect compares against an accurate baseline.
  const refreshFlipBaseline=()=>{
    const trs=document.querySelectorAll('[data-inbox-row]');
    const next={};const order=[];
    trs.forEach(el=>{const id=el.getAttribute('data-inbox-row');next[id]={top:el.offsetTop};order.push(id);});
    prevRectsRef.current=next;
    prevOrderRef.current=order;
  };
  // Mark an inbox item as handled — drops it off the queue. The underlying
  // activity stays in the contact's history (we only remove the queue row).
  // For Gmail-sourced items, also persist the msgId to a dismissed-set in
  // localStorage so the bridge in app.jsx doesn't re-add them on next pull.
  // (Without this, dismissing a Gmail row would reappear on every refresh
  // until the user marks it read in Gmail itself.) Also clears the matching
  // unread entry in vRealtime so the per-contact UnreadDot stays in sync.
  const dismiss=itemId=>{
    if(!setInbox)return;
    refreshFlipBaseline();
    const victim=(inbox||[]).find(i=>i.id===itemId);
    if(victim&&victim.source==="gmail"&&victim.msgId){
      try{
        const arr=JSON.parse(localStorage.getItem("velocity:gmail-inbox-dismissed")||"[]");
        if(!arr.includes(victim.msgId)){arr.push(victim.msgId);localStorage.setItem("velocity:gmail-inbox-dismissed",JSON.stringify(arr));}
      }catch(e){}
      if(window.vRealtime&&window.vRealtime.markRead&&victim.contactEmail){
        window.vRealtime.markRead(victim.contactEmail,victim.msgId);
      }
      // Mark as read on the Gmail server side so the next poll doesn't
      // re-fetch this same "unread" message. Fire-and-forget.
      if(window.gmailMarkRead) window.gmailMarkRead(victim.msgId);
    }
    setInbox(p=>(p||[]).filter(i=>i.id!==itemId));
  };
  // Listing click — opens the listing's detail page in a new tab. Mirrors
  // the leads-section handler so an "Email Lead" row in the inbox jumps to
  // the same place its origin lead row would have.
  const handleListingClick=(listing)=>{
    if(!listing)return;
    const url="https://www.google.com/maps/search/?api=1&query="+encodeURIComponent(listing);
    window.open(url,"_blank","noopener,noreferrer");
  };
  // When the agent logs a response (reply/call), log the activity AND dismiss
  // the inbox item — the message has been answered.
  const handleActivityLog=activity=>{
    if(!actModal)return;
    if(onLogActivity)onLogActivity({...activity,cid:actModal.contact.id});
    dismiss(actModal.itemId);
    setActModal(null);
  };
  // Split fmtInboxTime output into date+time so the time can render in
  // TXTSUB (matching how the activity tab styles its date column).
  const splitInboxDateTime=(dt)=>{
    const full=fmtInboxTime(dt);if(!full)return{date:"",time:""};
    const m=full.match(/^(.+?)\s+(\d{1,2}:\d{2}\s*[AP]M)$/);
    return m?{date:m[1],time:m[2]}:{date:full,time:""};
  };
  // Strip a phone string down to digits so submitted lead phones compare
  // cleanly against contact phone1/phone2 regardless of formatting differences
  // ("(555) 123-4567" vs "5551234567" vs "+1 555 123 4567" all collapse to
  // "5551234567"). Returns "" for empty/null input.
  const phoneDigits=(s)=>String(s||"").replace(/\D/g,"");
  // True when the lead submitted a phone on the website form that doesn't
  // match either of the matched contact's stored phone numbers. The inbox
  // phone cell renders the mismatched number in amber and opens the contact
  // edit modal on click so the agent can choose to add it.
  const leadPhoneMismatch=(item,contact)=>{
    if(!item||item.subtype!=="Lead")return null;
    const lp=phoneDigits(item.phone);
    if(!lp)return null;
    if(lp===phoneDigits(contact?.phone1))return null;
    if(lp===phoneDigits(contact?.phone2))return null;
    return item.phone||"";
  };
  // Track vRealtime so chat-message Inbox items refresh live as visitors
  // post messages and as the agent reads them. Counter-based subscribe so
  // useMemo recomputes on every change.
  const[chatRev,setChatRev]=useStateD(0);
  React.useEffect(()=>{
    if(!window.vRealtime)return;
    return window.vRealtime.subscribe(()=>setChatRev(r=>r+1));
  },[]);
  // Lead rows roll up by contact email so multiple inquiries from the
  // same person (matched to the same CRM contact) collapse into one
  // queue row. Click the row's count badge to reveal the older inquiries
  // inline. Mirrors WebsiteLeadsSection's pattern for consistency. The
  // rollup is intentionally Lead-only — Email/Text/Chat rows have
  // distinct content per row and shouldn't coalesce.
  const[expandedInboxLeadGroups,setExpandedInboxLeadGroups]=useStateD(()=>new Set());
  const[hoverInboxLeadGroup,setHoverInboxLeadGroup]=useStateD(null);
  const toggleInboxLeadGroup=key=>{
    setExpandedInboxLeadGroups(p=>{const n=new Set(p);if(n.has(key))n.delete(key);else n.add(key);return n;});
  };

  const rows=useMemoD(()=>{
    // Regular inbox items (emails + texts).
    const out=(inbox||[]).map(item=>{
      const c=contacts.find(x=>x.name===item.contactName||(x.people||[]).some(p=>p.name===item.contactName));
      return c?{item,c}:null;
    }).filter(Boolean);
    // Synthetic Chat items pulled from vRealtime — visitors who have
    // unread messages on per-listing OR direct threads. Each becomes
    // an Inbox row of channel='chat'. Looked up by email so the row
    // shows the proper contact name + avatar.
    const chatItems=(window.vRealtime && window.vRealtime.getUnreadInboxItems
      ? window.vRealtime.getUnreadInboxItems() : []);
    for(const ci of chatItems){
      const target=String(ci.visitorEmail||"").toLowerCase().trim();
      const c=contacts.find(x=>String(x.email||"").toLowerCase().trim()===target);
      if(!c) continue;
      // Resolve listing detail (address) for the Subject column.
      let listingAddr="Direct Message";
      if(!ci.isDirect && window.LISTING_DATA && Array.isArray(window.LISTING_DATA)){
        const m=window.LISTING_DATA.find(l=>l.id===ci.listingId);
        if(m) listingAddr=m.addr;
      }
      out.push({
        item:{
          id:           ci.id,
          dt:           ci.createdAt,
          channel:      "chat",
          subtype:      ci.isDirect ? "Chat (Direct)" : "Chat",
          subject:      listingAddr,
          snippet:      ci.body,
          listingId:    ci.listingId,
          isDirect:     ci.isDirect,
          visitorEmail: ci.visitorEmail,
        },
        c,
      });
    }
    // Roll up Lead-type rows by email. We split the list into Lead vs
    // non-Lead, group Leads by lower-case email (or contact id as
    // fallback), keep newest as primary with the rest stashed as
    // `older`, then rejoin with non-Lead rows and sort the whole
    // thing by dt desc. Non-Lead rows pass through untouched.
    const leadRows = out.filter(r => r.item.subtype === "Lead");
    const otherRows = out.filter(r => r.item.subtype !== "Lead");
    const groups = new Map();
    for(const row of leadRows){
      const key = (row.item.email || "").trim().toLowerCase()
        || ("__cid__" + (row.c?.id || row.item.contactId || row.item.id));
      const g = groups.get(key) || {key, members:[]};
      g.members.push(row);
      groups.set(key, g);
    }
    const collapsed = [];
    for(const g of groups.values()){
      const sorted = [...g.members].sort((a,b) =>
        (b.item.dt||"").localeCompare(a.item.dt||""));
      const primary = sorted[0];
      const older   = sorted.slice(1);
      // Attach group metadata to the primary row's item so the renderer
      // can show the count badge + expand without changing its props.
      primary.item._leadGroupKey = g.key;
      primary.item._leadGroupOlder = older;
      collapsed.push(primary);
    }
    const merged = [...otherRows, ...collapsed];
    return merged.sort((a,b)=>(b.item.dt||"").localeCompare(a.item.dt||""));
  },[inbox,contacts,chatRev]);
  const visibleRows=expanded?rows:rows.slice(0,COLLAPSED_LIMIT);
  const hasFooter=rows.length>COLLAPSED_LIMIT;
  // FLIP reorder animation — same pattern as the leads section. Refs are
  // declared near the top of this component so dismiss() can refresh them
  // before each mutation; the layout effect below applies the actual FLIP.
  React.useEffect(()=>{const t=setTimeout(()=>{mountedRef.current=true;},400);return()=>clearTimeout(t);},[]);
  React.useLayoutEffect(()=>{
    const prev=prevRectsRef.current;
    const trs=document.querySelectorAll('[data-inbox-row]');
    // offsetTop instead of getBoundingClientRect — viewport-relative positions
    // go stale on scroll (React doesn't re-render on scroll), so the very
    // first FLIP after a scroll would compare against pre-scroll rects and
    // apply huge transforms. offsetTop is layout-position, scroll-independent.
    const next={};const order=[];
    trs.forEach(el=>{const id=el.getAttribute('data-inbox-row');next[id]={top:el.offsetTop};order.push(id);});
    const orderChanged=order.length!==prevOrderRef.current.length||order.some((id,i)=>prevOrderRef.current[i]!==id);
    if(Object.keys(prev).length&&!skipFlipRef.current&&mountedRef.current&&orderChanged){
      trs.forEach(el=>{
        const id=el.getAttribute('data-inbox-row');
        const oldR=prev[id];const newR=next[id];
        if(!oldR||!newR)return;
        const dy=oldR.top-newR.top;
        if(Math.abs(dy)<2)return;
        el.style.transform='translateY('+dy+'px)';
        el.style.transition='none';
        requestAnimationFrame(()=>requestAnimationFrame(()=>{
          el.style.transition='transform .35s cubic-bezier(.4,0,.2,1)';
          el.style.transform='';
        }));
      });
    }
    skipFlipRef.current=false;
    prevRectsRef.current=next;
    prevOrderRef.current=order;
  });
  return<>
    <ModuleCard title="Unread Inbox" icon="Mail" helpSection="inbox">
      <div style={expanded?{maxHeight:SCROLL_MAX,overflowY:"auto"}:undefined}>
      <table ref={inboxTableRef} style={{width:"100%",borderCollapse:"separate",borderSpacing:0,tableLayout:"fixed"}}>
        <colgroup>
          <col style={{width:"15%"}}/>
          <col style={{width:"13%"}}/>
          <col style={{width:"11%"}}/>
          <col style={{width:"12%"}}/>
          <col style={{width:"14%"}}/>
          <col style={{width:"25%"}}/>
          <col style={{width:"10%"}}/>
        </colgroup>
        <thead><tr>
          <th style={{...DB_TH,boxShadow:`inset 0 -1px 0 ${DB_BC}, inset 1px 0 0 ${DB_BC}`}}>Name</th>
          <th style={DB_TH}>Phone</th>
          <th style={DB_TH}>Type</th>
          <th style={DB_TH}>Date</th>
          <th style={DB_TH}>Subject</th>
          <th style={DB_TH}>Message</th>
          <th style={{...DB_TH,boxShadow:`inset 0 -1px 0 ${DB_BC}, inset -1px 0 0 ${DB_BC}`}}></th>
        </tr></thead>
        <tbody>
          {visibleRows.length===0?
            <tr><td colSpan={7} style={{...DB_TD,padding:32,textAlign:"center",color:TXTSUB,boxShadow:`inset 1px 0 0 ${DB_BC}, inset -1px 0 0 ${DB_BC}, inset 0 -1px 0 ${DB_BC}`,borderRadius:"0 0 8px 8px"}}>Inbox Empty</td></tr>
          :visibleRows.map(({item,c},i)=>{
            const isLast=i===visibleRows.length-1&&!hasFooter;
            const tdFirst={boxShadow:`inset 1px 0 0 ${DB_BC}, inset 0 -1px 0 #e5e7eb`};
            const tdLast={boxShadow:`inset -1px 0 0 ${DB_BC}, inset 0 -1px 0 #e5e7eb`};
            const tdFirstL={boxShadow:`inset 1px 0 0 ${DB_BC}, inset 0 -1px 0 ${DB_BC}`,borderRadius:"0 0 0 8px"};
            const tdLastL={boxShadow:`inset -1px 0 0 ${DB_BC}, inset 0 -1px 0 ${DB_BC}`,borderRadius:"0 0 8px 0"};
            const tdMidL={boxShadow:`inset 0 -1px 0 ${DB_BC}`};
            const isChat=item.channel==="chat";
            const dispName=c.displayAs==="company"&&c.company?c.company:c.name;
            const isEmail=item.channel==="email";
            // Subtype: "Lead" if this incoming email came in as a lead form
            // submission and got auto-attached; otherwise "Received".
            const subtype=item.subtype||"Received";
            // Lead-rollup state: when this row is a primary that has older
            // inquiries collapsed under it, render a count badge and make
            // the row clickable to expand. Non-Lead rows or single-member
            // Lead groups behave normally.
            const isLeadGroup = item.subtype==="Lead" && Array.isArray(item._leadGroupOlder) && item._leadGroupOlder.length>0;
            const groupKey   = item._leadGroupKey;
            const groupOlder = item._leadGroupOlder || [];
            const groupCount = groupOlder.length + 1;
            const isGroupOpen = isLeadGroup && expandedInboxLeadGroups.has(groupKey);
            const isGroupHover = isLeadGroup && hoverInboxLeadGroup===groupKey;
            return<React.Fragment key={item.id}>
            <tr data-inbox-row={item.id} className="db-trow" style={{background:i%2?"#f9fafb":"#fff"}}>
              <td style={{...DB_TD,...(isLast&&!isGroupOpen?tdFirstL:tdFirst)}} className="name-cell">
                <div style={{display:"flex",alignItems:"center",gap:10,minWidth:0,cursor:isLeadGroup?"pointer":"pointer"}}
                     onClick={()=>{if(isLeadGroup){toggleInboxLeadGroup(groupKey);}else{onViewContact&&onViewContact(c,null,"activity");}}}
                     onMouseEnter={()=>{if(isLeadGroup)setHoverInboxLeadGroup(groupKey);}}
                     onMouseLeave={()=>{if(isLeadGroup)setHoverInboxLeadGroup(null);}}>
                  {isLeadGroup
                    ? <div style={{width:30,height:30,borderRadius:"50%",display:"flex",alignItems:"center",justifyContent:"center",fontSize:13,fontWeight:700,color:(isGroupHover||isGroupOpen)?"#5a52e0":TXTSUB,flexShrink:0,border:(isGroupHover||isGroupOpen)?"1.5px solid #c7d2fe":"1.5px solid #e2e8f0",background:(isGroupHover||isGroupOpen)?"#eef0ff":"#fff",lineHeight:1,transition:"background .15s,color .15s,border-color .15s"}}>{groupCount}</div>
                    : <div className="nav" style={{width:30,height:30,borderRadius:"50%",display:"flex",alignItems:"center",justifyContent:"center",fontSize:11,fontWeight:600,color:"#c0c8d4",flexShrink:0,border:"1.5px solid #e2e8f0",lineHeight:1,transition:"background .15s,border-color .15s,color .15s"}}>{dispName?dispName.split(" ").map(w=>w[0]).join("").slice(0,2):"?"}</div>}
                  <div style={{display:"flex",alignItems:"center",gap:6,minWidth:0,flex:1}}>
                    <span className="cname" style={{fontSize:12,fontWeight:500,color:isLeadGroup&&(isGroupHover||isGroupOpen)?"#5a52e0":TXTNAME,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis",minWidth:0,transition:"color .15s"}}>{dispName}</span>
                    {isLeadGroup&&(isGroupHover||isGroupOpen)&&<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="#5a52e0" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{flexShrink:0,transform:isGroupOpen?"rotate(180deg)":"none",transition:"transform .15s"}}><polyline points="6 9 12 15 18 9"/></svg>}
                  </div>
                </div>
              </td>
              <td style={{...DB_TD,...(isLast&&!isGroupOpen?tdMidL:{}),whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>
                {(()=>{
                  // Lead row with submitted phone that doesn't match contact's
                  // phone1/phone2 → render in amber, reserve the icon slot for
                  // a "+" that appears on hover. Click anywhere on the amber
                  // cell dispatches a custom event the App listens for to
                  // open the contact edit modal with the pending phone queued.
                  const leadAmberPhone=leadPhoneMismatch(item,c);
                  const isDismissed=dismissedMismatchIds.has(item.id);
                  if(leadAmberPhone&&!isDismissed){
                    // Mismatch render: "+" on the left (where PhI would
                    // normally sit) + the lead's submitted number + a
                    // RotateCcw "Use Existing" icon on the right (only when
                    // the contact has a phone1 to fall back to). Icons are
                    // TXTSUB by default, brand purple on hover. The phone
                    // digits themselves stay in the default text color so
                    // the row reads as "normal row with two side affordances"
                    // rather than "loud warning row" — the icons carry the
                    // mismatch signal without needing color noise.
                    return (
                      <span className="db-amber-phone-cell" style={{display:"flex",alignItems:"center",gap:5,fontSize:12}}>
                        <Tip text="Add New Number" pos="top" portal>
                          <span className="db-phone-act-icon" onClick={e=>{e.stopPropagation();window.dispatchEvent(new CustomEvent("velocity:open-contact-edit",{detail:{contactId:c.id,pendingPhone:leadAmberPhone}}));}} style={{width:13,height:13}}>
                            {/* Plus rendered at 15px (overflows the 13px wrapper
                                slightly — wrapper is inline-flex centered so the
                                extra pixels project equally on each side) so its
                                visual mass matches the denser RotateCcw glyph
                                rendered at 11px. */}
                            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
                          </span>
                        </Tip>
                        <Tip text="New Number · Add or Dismiss" pos="top" portal>
                          <span>{leadAmberPhone}</span>
                        </Tip>
                        {c.phone1&&(
                          <Tip text="Use Existing Number" pos="top" portal>
                            <span className="db-phone-act-icon" onClick={e=>{e.stopPropagation();setDismissedMismatchIds(p=>{const n=new Set(p);n.add(item.id);return n;});}} style={{width:13,height:13,marginLeft:3}}>
                              <Ic name="RotateCcw" size={11}/>
                            </span>
                          </Tip>
                        )}
                      </span>
                    );
                  }
                  return c.phone1?<span style={{display:"flex",alignItems:"center",gap:5,fontSize:12}}><PhI type={c.phone1Type}/>{c.phone1}</span>:"";
                })()}
              </td>
              <td style={{...DB_TD,...(isLast&&!isGroupOpen?tdMidL:{}),whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>
                {/* display:flex (not inline-flex) so the wrapper anchors to
                    the cell's left padding edge — same behavior as the Phone
                    column above. inline-flex was leaving a small empty inline
                    box at the start that nudged content rightward. */}
                <span style={{display:"flex",alignItems:"center",gap:6,color:TXT}}>
                  <span style={{opacity:.5,display:"inline-flex",alignItems:"center",flexShrink:0,width:14,height:14}}>
                    {isChat
                      ? <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>
                      : subtype==="Lead"
                          ? <ActIc type="Web" size={14} style={{color:"currentColor"}}/>
                          : <ActIc type={isEmail?"Email":"Text"} size={14} style={{color:"currentColor"}}/>}
                  </span>
                  <span style={{fontSize:12}}>{isChat?"Chat":(subtype==="Lead"?"Lead":(isEmail?"Email":"Text"))}</span>
                </span>
              </td>
              <td style={{...DB_TD,...(isLast&&!isGroupOpen?tdMidL:{}),whiteSpace:"nowrap",fontSize:12}}>{(()=>{const{date,time}=splitInboxDateTime(item.dt);return<>{date}{time&&<span style={{color:TXTSUB,marginLeft:6}}>{time}</span>}</>;})()}</td>
              <td style={{...DB_TD,...(isLast&&!isGroupOpen?tdMidL:{}),whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>
                {isChat
                  ? <span style={{fontSize:12,color:item.isDirect?"#94a3b8":TXT}}>{item.subject}</span>
                  : (item.subtype==="Lead"&&item.listing
                      ?<ListingLink listing={item.listing} onClick={handleListingClick}/>
                      :(isEmail?item.subject:""))}
              </td>
              <td style={{...DB_TD,...(isLast&&!isGroupOpen?tdMidL:{}),cursor:item.snippet?"pointer":"default"}}
                  onClick={async e=>{
                    // Route the Message-preview click to the surface that
                    // matches the row's channel:
                    //   chat  → open the chat panel (same as the Open Chat
                    //           icon button — resolve account, then call
                    //           window.__velocityChat.open).
                    //   text  → open the activity log on the Received tab
                    //           so the agent can see/save the received SMS.
                    //   email → open EmailReader (Gmail/seed mail body).
                    //   lead  → fall through to EmailReader; lead rows
                    //           expose their inquiry text the same way.
                    if(!item.snippet)return;
                    if(e.target.closest('a, button, [data-row-action]'))return;
                    if(isChat){
                      if(!window.__velocityChat||!window.vPortfolioApi)return;
                      try{
                        const acctRes=await window.vPortfolioApi.listAccountsForAgent();
                        const target=(c.email||"").trim().toLowerCase();
                        let matchedAccount=null;
                        for(const acct of (acctRes.data||[])){
                          const m=await window.vPortfolioApi.getAccountMembers(acct.id);
                          if((m.data||[]).some(x=>(x.email||"").trim().toLowerCase()===target)){matchedAccount=acct;break;}
                        }
                        if(!matchedAccount)return;
                        let listing=null;
                        if(!item.isDirect&&item.listingId&&window.LISTING_DATA){
                          listing=window.LISTING_DATA.find(l=>l.id===item.listingId)||null;
                        }
                        window.__velocityChat.open({contact:c,listing,account:matchedAccount});
                      }catch(err){console.warn("[inbox message chat] failed:",err?.message||err);}
                      return;
                    }
                    if(item.channel==="text"){
                      setActModal({contact:c,itemId:item.id,action:"sms",origItem:item,defaultTab:"Received"});
                      return;
                    }
                    setReadEmail(item);
                  }}>
                <OverflowCell text={item.snippet}/>
              </td>
              <td style={{...DB_TD,...(isLast&&!isGroupOpen?tdLastL:tdLast),padding:"6px 14px 6px 0"}}>
                <div style={{display:"flex",gap:6,alignItems:"center",justifyContent:"flex-end"}}>
                  {isChat
                    ? <Tip text="Open Chat" pos="top"><button className="aicon" onClick={async ()=>{
                        // Resolve account for this contact, then open
                        // the chat panel via the lifted app-level state.
                        if(!window.__velocityChat || !window.vPortfolioApi) return;
                        try{
                          const acctRes = await window.vPortfolioApi.listAccountsForAgent();
                          const target = (c.email||"").trim().toLowerCase();
                          let matchedAccount = null;
                          for(const acct of (acctRes.data||[])){
                            const m = await window.vPortfolioApi.getAccountMembers(acct.id);
                            if((m.data||[]).some(x => (x.email||"").trim().toLowerCase() === target)){ matchedAccount = acct; break; }
                          }
                          if(!matchedAccount) return;
                          let listing = null;
                          if(!item.isDirect && item.listingId && window.LISTING_DATA){
                            listing = window.LISTING_DATA.find(l => l.id === item.listingId) || null;
                          }
                          window.__velocityChat.open({contact:c, listing, account:matchedAccount});
                        }catch(e){ console.warn("[inbox open chat] failed:", e?.message||e); }
                      }}>
                        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>
                      </button></Tip>
                    : isEmail
                      ?<EmailReplyBtn label="Reply" onClick={()=>setActModal({contact:c,itemId:item.id,action:"email",origItem:item})}/>
                      :<Tip text="Reply Text" pos="top"><button className="aicon" onClick={()=>setActModal({contact:c,itemId:item.id,action:"sms",origItem:item})}><ActIc type="Text" size={13}/></button></Tip>
                  }
                  {/* Call button shown for ALL types (Email/Text/Chat) so the
                      agent can pick up the phone instead of replying via the
                      same channel — common preference for hot leads. */}
                  <Tip text="Call" pos="top"><button className="aicon" onClick={()=>setActModal({contact:c,itemId:item.id,action:"call",origItem:item})}><ActIc type="Call" size={13}/></button></Tip>
                  <Tip text="Mark Read" pos="top"><button className="aicon" onClick={()=>{
                    if(isChat){
                      // Chat unread state lives in vRealtime, not the
                      // inbox prop. Mark read there so the synthetic
                      // row drops out on next render.
                      if(window.vRealtime) window.vRealtime.markRead(item.visitorEmail, item.isDirect ? null : item.listingId);
                    } else if(isLeadGroup){
                      // Mark Read on a rolled-up Lead group dismisses
                      // every member of the group at once (the agent
                      // is acknowledging they've handled the whole
                      // burst). Without this, dismissing the primary
                      // would leave the older inquiries orphaned in
                      // the underlying inbox state and they'd re-form
                      // a group on next render.
                      const ids = [item.id, ...groupOlder.map(o=>o.item.id)];
                      refreshFlipBaseline();
                      setInbox(p=>(p||[]).filter(i=>!ids.includes(i.id)));
                    } else {
                      dismiss(item.id);
                    }
                  }}>
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="3" width="18" height="18" rx="2"/><polyline points="8 12 11 15 16 9"/></svg>
                  </button></Tip>
                </div>
              </td>
            </tr>
            {/* Older rolled-up inquiries — only rendered when the agent
                clicked the primary row's count badge. Mirrors the
                New Leads popup-overlay pattern (lines ~815-856): an
                absolute-positioned div floats over the rows below
                with a dropdown shadow, instead of pushing the rest
                of the dashboard down.
                ────────────────────────────────────────────────────
                Spans all 7 cols (full width) so the popup also covers
                the Action column — prevents misclicks where the agent
                aims for an older-row affordance and lands on the next
                visible row's action button beneath the popup. Inner
                colgroup mirrors the parent's exact percentages
                (15/13/11/12/14/25/10) so columns align 1:1 with the
                rows behind — no rescaling, no rounding drift. */}
            {isGroupOpen && (
              <tr key={item.id+"-popup"} style={{height:0}}>
                <td colSpan={7} style={{padding:0,height:0,position:"relative",border:"none",background:"transparent"}}>
                  <div style={{position:"absolute",top:0,left:0,right:0,zIndex:5,borderRadius:"0 0 8px 8px",overflow:"hidden",boxShadow:"0 14px 10px -8px rgba(0,0,0,.22)"}}>
                    <table style={{width:"100%",borderCollapse:"separate",borderSpacing:0,tableLayout:"fixed",background:"#fff"}}>
                      <colgroup>
                        {/* Pixel widths measured from the parent table's
                            thead (inboxColPx). Percentage colgroups were
                            drifting on cols 3-7 because 11/12/14 percent
                            of the available width don't divide evenly —
                            browser sub-pixel rounding pushed the popup's
                            cells 1-6px right of where they should be.
                            Pixels sidestep that. Falls back to percentages
                            until the first measurement lands. The .map()
                            shape avoids JSX-fragment-inside-colgroup which
                            tripped a parse path in an earlier attempt. */}
                        {(inboxColPx&&inboxColPx.length===7
                          ? inboxColPx.map(w=>({width:w+"px"}))
                          : [{width:"15%"},{width:"13%"},{width:"11%"},{width:"12%"},{width:"14%"},{width:"25%"},{width:"10%"}]
                        ).map((s,i)=><col key={i} style={s}/>)}
                      </colgroup>
                      <tbody>
                        {groupOlder.map((og,j)=>{
                          const subIsLastInGroup=j===groupOlder.length-1;
                          // Every cell carries a bottom inset border so the
                          // separator runs continuously across the popup width.
                          const bottomLine=`inset 0 -1px 0 ${subIsLastInGroup?DB_BC:"#e8eaef"}`;
                          const subTdFirst={boxShadow:`inset 1px 0 0 ${DB_BC}, ${bottomLine}`};
                          const subTdMid={boxShadow:bottomLine};
                          const subTdLast={boxShadow:`inset -1px 0 0 ${DB_BC}, ${bottomLine}`};
                          const radF=subIsLastInGroup?{borderRadius:"0 0 0 8px"}:{};
                          const radL=subIsLastInGroup?{borderRadius:"0 0 8px 0"}:{};
                          // Must match the parent table's cell padding
                          // (DB_TD uses COL_PAD=14) so popup-row content lines
                          // up horizontally with the rows behind it. Was
                          // hardcoded to 16px, which pushed every popup cell's
                          // content 2px right of its parent-row counterpart.
                          const subPad="6px "+COL_PAD+"px";
                          return <tr key={og.item.id} style={{height:42}}>
                            {/* Sub-row styling mirrors WebsiteLeadsSection's popup
                                (~line 838): keep DB_TD's default color/size so the
                                name reads at full strength; only the Name column
                                gets the indent (no avatar) which already signals
                                "supplementary row" visually. */}
                            <td style={{...DB_TD,padding:subPad,...subTdFirst,...radF,paddingLeft:54,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>{og.c.displayAs==="company"&&og.c.company?og.c.company:og.c.name}</td>
                            <td style={{...DB_TD,padding:subPad,...subTdMid,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>
                              {(()=>{
                                // Same amber-mismatch logic as the primary row
                                // (see ~line 1175). Each older lead may have
                                // submitted a different phone than what's on
                                // file; show those in amber too so the agent
                                // can scan and act on any of them.
                                const olderAmber=leadPhoneMismatch(og.item,og.c);
                                const olderDismissed=dismissedMismatchIds.has(og.item.id);
                                if(olderAmber&&!olderDismissed){
                                  // Same +/refresh treatment as the primary
                                  // row — see ~line 1175. portal=true on the
                                  // Tip is essential here because the popup
                                  // wrapper has overflow:hidden, which would
                                  // clip a top-positioned tooltip under the
                                  // primary row above.
                                  return (
                                    <span className="db-amber-phone-cell" style={{display:"flex",alignItems:"center",gap:5,fontSize:12}}>
                                      <Tip text="Add New Number" pos="top" portal>
                                        <span className="db-phone-act-icon" onClick={e=>{e.stopPropagation();window.dispatchEvent(new CustomEvent("velocity:open-contact-edit",{detail:{contactId:og.c.id,pendingPhone:olderAmber}}));}} style={{width:13,height:13}}>
                                          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
                                        </span>
                                      </Tip>
                                      <Tip text="New Number · Add or Dismiss" pos="top" portal>
                                        <span>{olderAmber}</span>
                                      </Tip>
                                      {og.c.phone1&&(
                                        <Tip text="Use Existing Number" pos="top" portal>
                                          <span className="db-phone-act-icon" onClick={e=>{e.stopPropagation();setDismissedMismatchIds(p=>{const n=new Set(p);n.add(og.item.id);return n;});}} style={{width:13,height:13,marginLeft:3}}>
                                            <Ic name="RotateCcw" size={11}/>
                                          </span>
                                        </Tip>
                                      )}
                                    </span>
                                  );
                                }
                                // Dismissed (or no mismatch) → render the contact's
                                // phone1 with its phone-type icon so the popup row
                                // visually matches the primary row's normal state.
                                return og.c.phone1?<span style={{display:"flex",alignItems:"center",gap:5,fontSize:12}}><PhI type={og.c.phone1Type}/>{og.c.phone1}</span>:"";
                              })()}
                            </td>
                            <td style={{...DB_TD,padding:subPad,...subTdMid,whiteSpace:"nowrap",overflow:"hidden"}}>
                              <span style={{display:"flex",alignItems:"center",gap:6,color:TXT}}>
                                <span style={{opacity:.5,display:"inline-flex",alignItems:"center",flexShrink:0,width:14,height:14}}>
                                  <ActIc type="Web" size={14} style={{color:"currentColor"}}/>
                                </span>
                                <span style={{fontSize:12}}>Lead</span>
                              </span>
                            </td>
                            <td style={{...DB_TD,padding:subPad,...subTdMid,whiteSpace:"nowrap"}}>{(()=>{const{date,time}=splitInboxDateTime(og.item.dt);return<>{date}{time&&<span style={{color:TXTSUB,marginLeft:6}}>{time}</span>}</>;})()}</td>
                            <td style={{...DB_TD,padding:subPad,...subTdMid,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>{og.item.listing
                              ?<ListingLink listing={og.item.listing} onClick={handleListingClick}/>
                              :(og.item.subject||"")}</td>
                            <td style={{...DB_TD,padding:subPad,...subTdMid}}><OverflowCell text={og.item.snippet}/></td>
                            {/* Empty Actions cell — popup covers col 7 too so
                                the agent can't misclick an action button
                                belonging to the row visually behind the popup. */}
                            <td style={{...DB_TD,padding:subPad,...subTdLast,...radL}}></td>
                          </tr>;
                        })}
                      </tbody>
                    </table>
                  </div>
                </td>
              </tr>
            )}
            </React.Fragment>;
          })}
        </tbody>
      </table>
      </div>
      {hasFooter&&<button ref={chevronRef} onClick={()=>{skipFlipRef.current=true;pinToggle(setExpanded);}} aria-label={expanded?"Show less":"Show more"} style={{width:"100%",background:"#eef1f6",border:"none",borderTop:"1px solid #e5e7eb",borderBottom:`1px solid ${DB_BC}`,boxShadow:`inset 1px 0 0 ${DB_BC}, inset -1px 0 0 ${DB_BC}`,padding:"7px 0",cursor:"pointer",display:"flex",alignItems:"center",justifyContent:"center",color:TXTSUB,borderRadius:"0 0 8px 8px",transition:"color .15s, background .15s"}} onMouseEnter={e=>{e.currentTarget.style.color="#5a52e0";e.currentTarget.style.background="#e6eaf2";}} onMouseLeave={e=>{e.currentTarget.style.color=TXTSUB;e.currentTarget.style.background="#eef1f6";}}>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round"><polyline points={expanded?"6 15 12 9 18 15":"6 9 12 15 18 9"}/></svg>
      </button>}
    </ModuleCard>
    {actModal&&actModal.action==="email"&&<EmailComposer contact={actModal.contact} replyTo={actModal.contact.email||""} replySubject={actModal.origItem.subject?(actModal.origItem.subject.startsWith("Re:")?actModal.origItem.subject:"Re: "+actModal.origItem.subject):""} origBody={actModal.origItem.origBody||actModal.origItem.snippet||actModal.origItem.preview||actModal.origItem.m||""} origIsHtml={actModal.origItem.origIsHtml||false} origFrom={actModal.origItem.origFrom||actModal.origItem.contactName||actModal.origItem.fromName||actModal.origItem.from||""} origDate={actModal.origItem.origDate||actModal.origItem.dt||actModal.origItem.d||""} onClose={()=>setActModal(null)} onLog={handleActivityLog}/>}
    {actModal&&actModal.action!=="email"&&<ActivityModalShared contact={actModal.contact} action={actModal.action} defaultTab={actModal.defaultTab} prefillSubject={actModal.origItem?.subject} prefillMessage={actModal.origItem?.snippet||actModal.origItem?.preview||actModal.origItem?.m||""} onClose={()=>setActModal(null)} onLog={handleActivityLog}/>}
    {readEmail&&window.EmailReader&&<window.EmailReader email={readEmail} contact={contacts.find(c=>c.name===readEmail.contactName||(c.email&&c.email.toLowerCase()===(readEmail.contactEmail||"").toLowerCase()))||{name:readEmail.contactName,email:readEmail.contactEmail}} onClose={()=>setReadEmail(null)} emailUser={window.emailProvider&&window.emailProvider.providerLabel()} onReply={({to,subject,origBody,origIsHtml,origFrom,origDate})=>{const c=contacts.find(c=>c.email&&c.email.toLowerCase()===(readEmail.contactEmail||"").toLowerCase())||{name:readEmail.contactName,email:readEmail.contactEmail};setReadEmail(null);setActModal({contact:c,itemId:readEmail.id,action:"email",origItem:{...readEmail,subject,origBody,origIsHtml,origFrom,origDate}});}}/>}
  </>;
}

function ScheduleSection({contacts,activities,onViewContact,onLogActivity,onChangeStatus,onUpdateContactTags,onAddTag,onDeleteTag,sources,types,tags,onEditContact,onDeleteContact,onContactAction,pinToggle,setActivities}){
  const[expanded,setExpanded]=useStateD(false);
  const[editAct,setEditAct]=useStateD(null);
  // followUpReq: holds {contact, actionKey, prevSubject} when the user clicks
  // a follow-up action button in the activity modal. Triggers a fresh
  // ActivityModalShared (no `existing`, defaultTab=Scheduled) so the agent
  // can fully customize the follow-up's date/time/notes.
  const[followUpReq,setFollowUpReq]=useStateD(null);
  const chevronRef=useRefD(null);
  const COLLAPSED_LIMIT=6;
  // Map activity.t (e.g. "Call") to ActivityModalShared's action key (e.g. "call").
  const actionKey={Call:"call",Tour:"tour",Meeting:"meeting",Text:"sms",Task:"task"};
  // FLIP refs for reorder animation when an activity is marked complete
  // and falls off the schedule. Same pattern as Inbox/Active Clients.
  const prevRectsRef=useRefD({});
  const prevOrderRef=useRefD([]);
  const skipFlipRef=useRefD(false);
  const mountedRef=useRefD(false);
  const refreshFlipBaseline=()=>{
    const trs=document.querySelectorAll('[data-schedule-row]');
    const next={};const order=[];
    trs.forEach(el=>{const id=el.getAttribute('data-schedule-row');next[id]={top:el.offsetTop};order.push(id);});
    prevRectsRef.current=next;
    prevOrderRef.current=order;
  };
  // Build the upcoming list: any activity dated today or later, sorted
  // chronologically. Today's earliest items first. Email is intentionally
  // excluded — drip emails belong in the Campaigns module and listing-alert
  // emails belong in the Listings module. Schedule represents the agent's
  // personal 1-on-1 actions (calls, meetings, tours, texts, tasks) only.
  const rows=useMemoD(()=>{
    const now=new Date();
    const today=new Date(now.getFullYear(),now.getMonth(),now.getDate());
    const list=[];
    Object.entries(activities||{}).forEach(([cid,acts])=>{
      const c=contacts.find(x=>x.id===cid);
      if(!c||!acts)return;
      acts.forEach(a=>{
        if(!a.d||a.status==="completed"||a.status==="cancelled")return;
        if(a.t==="Email")return;
        const parts=a.d.split("-");
        if(parts.length<3)return;
        const ad=new Date(parseInt(parts[0],10),parseInt(parts[1],10)-1,parseInt(parts[2],10));
        if(ad>=today)list.push({a,c});
      });
    });
    list.sort((x,y)=>(x.a.dt||x.a.d||"").localeCompare(y.a.dt||y.a.d||""));
    return list;
  },[contacts,activities]);
  const visibleRows=expanded?rows:rows.slice(0,COLLAPSED_LIMIT);
  const hasFooter=rows.length>COLLAPSED_LIMIT;
  // Mark complete: stamp the activity's status to "completed" so it falls
  // off the schedule. The contact's history still reflects it via the
  // Activity tab on the detail page.
  // Open the activity modal pre-filled with the scheduled activity. The agent
  // can either reschedule (edit on Scheduled tab) or complete (switch to
  // Connected/Voicemail/Toured/etc, which logs the outcome with notes).
  const openComplete=(a,c)=>{
    if(!actionKey[a.t])return;
    refreshFlipBaseline();
    setEditAct({contact:c,activity:a});
  };
  const handleEditLog=(activityRecord)=>{
    if(onLogActivity)onLogActivity(activityRecord);
    setEditAct(null);
  };
  // Triggered when the agent clicks a follow-up chip in the editAct modal.
  // Opens a fresh modal stacked above the original — the original modal
  // stays open underneath so the agent can finish notes/outcome and Save
  // after scheduling the follow-up.
  const requestFollowUp=(actionK,prevSubj)=>{
    if(!editAct)return;
    setFollowUpReq({contact:editAct.contact,actionKey:actionK,prevSubject:prevSubj||""});
  };
  const handleFollowUpLog=(activityRecord)=>{
    if(onLogActivity)onLogActivity(activityRecord);
    setFollowUpReq(null);
  };
  React.useEffect(()=>{const t=setTimeout(()=>{mountedRef.current=true;},400);return()=>clearTimeout(t);},[]);
  React.useLayoutEffect(()=>{
    const prev=prevRectsRef.current;
    const trs=document.querySelectorAll('[data-schedule-row]');
    const next={};const order=[];
    trs.forEach(el=>{const id=el.getAttribute('data-schedule-row');next[id]={top:el.offsetTop};order.push(id);});
    const orderChanged=order.length!==prevOrderRef.current.length||order.some((id,i)=>prevOrderRef.current[i]!==id);
    if(Object.keys(prev).length&&!skipFlipRef.current&&mountedRef.current&&orderChanged){
      trs.forEach(el=>{
        const id=el.getAttribute('data-schedule-row');
        const oldR=prev[id];const newR=next[id];
        if(!oldR||!newR)return;
        const dy=oldR.top-newR.top;
        if(Math.abs(dy)<2)return;
        el.style.transform='translateY('+dy+'px)';
        el.style.transition='none';
        requestAnimationFrame(()=>requestAnimationFrame(()=>{
          el.style.transition='transform .35s cubic-bezier(.4,0,.2,1)';
          el.style.transform='';
        }));
      });
    }
    skipFlipRef.current=false;
    prevRectsRef.current=next;
    prevOrderRef.current=order;
  });
  return<>
    <ModuleCard title="Schedule" icon="Calendar" helpSection="schedule">
      <table style={{width:"100%",borderCollapse:"separate",borderSpacing:0,tableLayout:"fixed"}}>
        <colgroup>
          <col style={{width:"18%"}}/>
          <col style={{width:"15%"}}/>
          <col style={{width:"14%"}}/>
          <col style={{width:"18%"}}/>
          <col style={{width:"24%"}}/>
          <col style={{width:"11%"}}/>
        </colgroup>
        <thead><tr>
          <th style={{...DB_TH,boxShadow:`inset 0 -1px 0 ${DB_BC}, inset 1px 0 0 ${DB_BC}`}}>Name</th>
          <th style={DB_TH}>Action</th>
          <th style={DB_TH}>Date</th>
          <th style={DB_TH}>Subject</th>
          <th style={DB_TH}>Message</th>
          <th style={{...DB_TH,boxShadow:`inset 0 -1px 0 ${DB_BC}, inset -1px 0 0 ${DB_BC}`}}></th>
        </tr></thead>
        <tbody>
          {visibleRows.length===0?
            <tr><td colSpan={6} style={{...DB_TD,padding:32,textAlign:"center",color:TXTSUB,boxShadow:`inset 1px 0 0 ${DB_BC}, inset -1px 0 0 ${DB_BC}, inset 0 -1px 0 ${DB_BC}`,borderRadius:"0 0 8px 8px"}}>Nothing Upcoming</td></tr>
          :visibleRows.map(({a,c},i)=>{
            const isLast=i===visibleRows.length-1&&!hasFooter;
            const tdFirst={boxShadow:`inset 1px 0 0 ${DB_BC}, inset 0 -1px 0 #e5e7eb`};
            const tdLast={boxShadow:`inset -1px 0 0 ${DB_BC}, inset 0 -1px 0 #e5e7eb`};
            const tdFirstL={boxShadow:`inset 1px 0 0 ${DB_BC}, inset 0 -1px 0 ${DB_BC}`,borderRadius:"0 0 0 8px"};
            const tdLastL={boxShadow:`inset -1px 0 0 ${DB_BC}, inset 0 -1px 0 ${DB_BC}`,borderRadius:"0 0 8px 0"};
            const tdMidL={boxShadow:`inset 0 -1px 0 ${DB_BC}`};
            // The activity's `n` field records who this touchpoint is with —
            // set when the agent picked people during scheduling. Use it
            // (not the contact's people array) so a call with two secondary
            // people shows "Marco Rivera +1", not the contact's primary.
            const names=(a.n||"").split(",").map(s=>s.trim()).filter(Boolean);
            const isMultiPerson=names.length>1;
            const fallback=c.displayAs==="company"&&c.company?c.company:c.name;
            const firstName=names[0]||fallback;
            const extra=isMultiPerson?names.length-1:0;
            const dateLabel=fmtSchedDate(a.d);
            const isToday=dateLabel==="Today";
            return<tr key={a.id} data-schedule-row={a.id} className="db-trow" style={{background:i%2?"#f9fafb":"#fff"}}>
              <td style={{...DB_TD,...(isLast?tdFirstL:tdFirst)}} className="name-cell">
                <div style={{display:"flex",alignItems:"center",gap:10,minWidth:0,cursor:"pointer"}} onClick={()=>onViewContact&&onViewContact(c,null,"activity")}>
                  <div className="nav" style={{width:30,height:30,borderRadius:"50%",display:"flex",alignItems:"center",justifyContent:"center",fontSize:11,fontWeight:600,color:"#c0c8d4",flexShrink:0,border:"1.5px solid #e2e8f0",lineHeight:1}}>
                    {isMultiPerson?<Ic name="UsersFilled" size={16} style={{color:"#c0c8d4"}}/>:(firstName?firstName.split(" ").map(w=>w[0]).join("").slice(0,2):"?")}
                  </div>
                  <div className="cname" style={{display:"flex",alignItems:"baseline",gap:5,fontSize:12,fontWeight:500,color:TXTNAME,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis",minWidth:0,flex:1}}>
                    <span style={{whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis",minWidth:0}}>{firstName}</span>
                    {extra>0&&<span style={{color:TXTSUB,fontWeight:400,fontSize:11,flexShrink:0}}>+{extra}</span>}
                  </div>
                </div>
              </td>
              <td style={{...DB_TD,...(isLast?tdMidL:{}),whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>
                <span style={{display:"inline-flex",alignItems:"center",gap:5}}>
                  <span style={{opacity:.5,display:"inline-flex",alignItems:"center",flexShrink:0,width:14,height:14}}><ActIc type={a.t} size={14} style={{color:"currentColor"}}/></span>
                  <span style={{fontSize:12}}>{a.t}{a.sub&&<span style={{color:TXTSUB}}>{" · "+a.sub}</span>}</span>
                </span>
              </td>
              <td style={{...DB_TD,...(isLast?tdMidL:{}),whiteSpace:"nowrap",fontSize:12}}>
                <span style={{fontWeight:isToday?600:400,color:isToday?"#f59e0b":TXT}}>{dateLabel}</span>
                {fmtSchedTime(a.dt)&&<span style={{color:TXTSUB,marginLeft:6}}>{fmtSchedTime(a.dt)}</span>}
              </td>
              <td style={{...DB_TD,...(isLast?tdMidL:{})}}><OverflowCell text={a.subject||""}/></td>
              <td style={{...DB_TD,...(isLast?tdMidL:{})}}><OverflowCell text={a.m||""}/></td>
              <td style={{...DB_TD,...(isLast?tdLastL:tdLast),padding:"6px 14px 6px 0"}}>
                <div style={{display:"flex",gap:6,alignItems:"center",justifyContent:"flex-end"}}>
                  <Tip text={"Log "+a.t} pos="top"><button className="aicon" onClick={()=>openComplete(a,c)}>
                    {a.t==="Task"?<Ic name="CheckSquare" size={13}/>:<ActIc type={a.t} size={13}/>}
                  </button></Tip>
                </div>
              </td>
            </tr>;
          })}
        </tbody>
      </table>
      {hasFooter&&<button ref={chevronRef} onClick={()=>{skipFlipRef.current=true;pinToggle(setExpanded);}} aria-label={expanded?"Show less":"Show more"} style={{width:"100%",background:"#eef1f6",border:"none",borderTop:"1px solid #e5e7eb",borderBottom:`1px solid ${DB_BC}`,boxShadow:`inset 1px 0 0 ${DB_BC}, inset -1px 0 0 ${DB_BC}`,padding:"7px 0",cursor:"pointer",display:"flex",alignItems:"center",justifyContent:"center",color:TXTSUB,borderRadius:"0 0 8px 8px",transition:"color .15s, background .15s"}} onMouseEnter={e=>{e.currentTarget.style.color="#5a52e0";e.currentTarget.style.background="#e6eaf2";}} onMouseLeave={e=>{e.currentTarget.style.color=TXTSUB;e.currentTarget.style.background="#eef1f6";}}>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round"><polyline points={expanded?"6 15 12 9 18 15":"6 9 12 15 18 9"}/></svg>
      </button>}
    </ModuleCard>
    {editAct&&<ActivityModalShared contact={editAct.contact} action={actionKey[editAct.activity.t]} existing={editAct.activity} onClose={()=>setEditAct(null)} onLog={handleEditLog} onRequestFollowUp={requestFollowUp} behindOverlay={!!followUpReq}/>}
    {followUpReq&&followUpReq.actionKey==="email"&&<EmailComposer contact={followUpReq.contact} replyTo={followUpReq.contact.email||""} replySubject={followUpReq.prevSubject?(followUpReq.prevSubject.startsWith("Re:")?followUpReq.prevSubject:"Re: "+followUpReq.prevSubject):""} onClose={()=>setFollowUpReq(null)} onLog={handleFollowUpLog} emailUser={null}/>}
    {followUpReq&&followUpReq.actionKey!=="email"&&<ActivityModalShared contact={followUpReq.contact} action={followUpReq.actionKey} defaultTab={followUpReq.actionKey==="task"?"New":"Scheduled"} prefillSubject={followUpReq.prevSubject?"Follow-up: "+followUpReq.prevSubject:"Follow-up"} zIndex={1100} onClose={()=>setFollowUpReq(null)} onLog={handleFollowUpLog}/>}
  </>;
}

// Stat card: neutral 1px border around the entire pill; colored sidebar
// holds the icon. Keeps the strip visually unified across statuses.
function StatCard({icon,iconSize,color,value,label,onClick}){
  const grad=`linear-gradient(90deg, ${color}28 0%, ${color}0c 45%, #fff 100%)`;
  const[hover,setHover]=React.useState(false);
  const clickable=!!onClick;
  const lift=clickable&&hover;
  return<div onClick={onClick} onMouseEnter={()=>setHover(true)} onMouseLeave={()=>setHover(false)} style={{flex:1,minWidth:0,background:hover?grad:"#fff",borderRadius:7,overflow:"hidden",display:"flex",height:44,cursor:clickable?"pointer":"default",transform:lift?"translateY(-2px)":"none",transition:"transform .12s ease, box-shadow .12s ease, background .15s ease",boxShadow:lift?"0 -1px 2px rgba(15,23,32,.06), 1px 4px 12px rgba(15,23,32,.18), 1px 2px 3px rgba(15,23,32,.10)":"inset 0 0 0 1px #cbd5e1"}}>
    <div style={{width:32,background:color,display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0,boxShadow:"inset -1px 0 0 rgba(0,0,0,.06)"}}>
      <Ic name={icon} size={iconSize||14} style={{color:"#fff"}}/>
    </div>
    <div style={{flex:1,padding:"0 12px",display:"flex",flexDirection:"row",alignItems:"center",justifyContent:"space-between",gap:8,minWidth:0}}>
      <div style={{fontSize:11,fontWeight:500,color:hover?color:TXTSUB,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis",minWidth:0,transition:"color .15s"}}>{label}</div>
      <div style={{fontSize:16,fontWeight:600,color:color,lineHeight:1,fontVariantNumeric:"tabular-nums",flexShrink:0}}>{value}</div>
    </div>
  </div>;
}

function DashboardPage(props){
  // Spacer height is React state — survives parent re-renders, can be
  // observed by effects, and stays inside React's reconciliation model.
  const[spacerHeight,setSpacerHeight]=React.useState(0);
  // Edit-contact modal triggered by the Unread Inbox's "Add New Number"
  // icon. InboxSection dispatches a `velocity:open-contact-edit` custom
  // event with {contactId, pendingPhone}; DashboardPage listens here
  // because it already has the props (sources/types/tags/onEditContact)
  // ContactForm needs. The pendingPhone is forwarded to ContactForm where
  // it will (in a follow-up iteration) surface as an amber tooltip on the
  // appropriate phone field.
  const[editPhoneContact,setEditPhoneContact]=React.useState(null);
  const[editPhonePending,setEditPhonePending]=React.useState(null);
  React.useEffect(()=>{
    const handler=ev=>{
      const{contactId,pendingPhone}=ev.detail||{};
      if(!contactId)return;
      const c=(props.contacts||[]).find(x=>x.id===contactId);
      if(!c)return;
      setEditPhoneContact(c);
      setEditPhonePending(pendingPhone||null);
    };
    window.addEventListener("velocity:open-contact-edit",handler);
    return()=>window.removeEventListener("velocity:open-contact-edit",handler);
  },[props.contacts]);
  const dashRef=React.useRef(null);
  // Resolve and cache the page-level scroll container once mounted.
  const scrollerRef=React.useRef(null);
  React.useEffect(()=>{scrollerRef.current=findScrollableAncestor(dashRef.current);},[]);
  // pinToggle: expand/collapse a section while preserving the user's scroll
  // position. flushSync commits each state change synchronously so the
  // browser never paints an intermediate frame — no flicker. If collapse
  // would shrink scrollHeight below scrollTop+clientHeight (browser would
  // clamp scrollTop), grow the spacer to keep scrollHeight stable, then
  // restore scrollTop. Expand shrinks the spacer back.
  const pinToggle=React.useCallback((setExpanded)=>{
    const sc=scrollerRef.current;
    if(!sc){setExpanded(e=>!e);return;}
    const beforeSH=sc.scrollHeight;
    const beforeTop=sc.scrollTop;
    ReactDOM.flushSync(()=>setExpanded(e=>!e));
    const newSH=sc.scrollHeight;
    const delta=beforeSH-newSH;
    if(delta>0){
      ReactDOM.flushSync(()=>setSpacerHeight(p=>p+delta));
      sc.scrollTop=beforeTop;
    }else if(delta<0){
      setSpacerHeight(p=>Math.max(0,p+delta));
    }
  },[]);
  // Generic version of pinToggle — runs an arbitrary state mutation while
  // preserving scroll position. Combines the spacer growth and the caller's
  // mutation into a SINGLE flushSync so the browser never paints an
  // intermediate frame with shrunken layout (which would look like a brief
  // page-shift flash). Caller passes an estimated delta in pixels for the
  // shrink so the spacer can grow pre-emptively; any estimation error is
  // corrected after the commit.
  const pinAction=React.useCallback((mutator,estimateDelta)=>{
    const sc=scrollerRef.current;
    if(!sc){mutator();return;}
    const beforeSH=sc.scrollHeight;
    const beforeTop=sc.scrollTop;
    const est=estimateDelta||0;
    ReactDOM.flushSync(()=>{
      if(est>0)setSpacerHeight(p=>p+est);
      mutator();
    });
    const afterSH=sc.scrollHeight;
    const actual=beforeSH-afterSH;
    // After commit, fine-tune the spacer so total scrollHeight is unchanged.
    if(actual!==0){
      setSpacerHeight(p=>Math.max(0,p+actual));
    }
    sc.scrollTop=beforeTop;
  },[]);
  // Spacer adjustments are owned by pinToggle (grow on collapse, shrink on
  // expand). We deliberately don't auto-trim from a ResizeObserver because
  // there's no signal that distinguishes "spacer no longer needed" from
  // "spacer is doing its job preserving scroll position" — both states
  // have natural content >= viewport. The spacer self-balances across a
  // session of toggles and resets on reload.
  // Stats: 6 metrics — leads, status counts, today's events, website status.
  // Website Active/count are mocked for now until those modules are wired.
  const stats=React.useMemo(()=>{
    const acts=props.activities||{};
    const cs=props.contacts||[];
    const now=new Date();
    const todayStr=now.getFullYear()+"-"+String(now.getMonth()+1).padStart(2,"0")+"-"+String(now.getDate()).padStart(2,"0");
    let scheduledToday=0;
    Object.values(acts).forEach(arr=>{(arr||[]).forEach(a=>{if(a.d===todayStr&&a.status!=="completed")scheduledToday++;});});
    return{
      leads:(props.leads||[]).length,
      newClients:cs.filter(c=>c.status==="New").length,
      hot:cs.filter(c=>c.status==="Hot").length,
      warm:cs.filter(c=>c.status==="Warm").length,
      inbox:(props.inbox||[]).length,
      scheduledToday,
      // Mocks — replace with real values once Websites module is wired.
      agentWebsite:0,
      propertyWebsites:3
    };
  },[props.contacts,props.activities,props.leads,props.inbox]);
  const isAgentActive=!!stats.agentWebsite;
  const[activeFilter,setActiveFilter]=React.useState(null);
  const activeRef=React.useRef(null);
  const leadsRef=React.useRef(null);
  const inboxRef=React.useRef(null);
  const scheduleRef=React.useRef(null);
  // Module-level FLIP — when the leads section shrinks because a lead was
  // imported, the modules below it would otherwise jump up. We capture each
  // module's top before the leads-length change, then on the next commit
  // translate any moved module back to its old top and ease to 0. Same
  // 350ms timing as the row-level FLIP so every animation plays in tandem.
  // Gated to only re-measure when leads count changes — avoids triggering
  // on unrelated re-renders (e.g. typing a contact's status, opening a
  // dropdown) that could cause subpixel shifts.
  const moduleRefs=React.useMemo(()=>[leadsRef,activeRef,inboxRef,scheduleRef],[]);
  const prevModuleTopsRef=React.useRef({});
  const moduleMountedRef=React.useRef(false);
  const lastLeadsLenRef=React.useRef((props.leads||[]).length);
  const lastInboxLenRef=React.useRef((props.inbox||[]).length);
  React.useEffect(()=>{const t=setTimeout(()=>{moduleMountedRef.current=true;},400);return()=>clearTimeout(t);},[]);
  React.useLayoutEffect(()=>{
    const curLeadsLen=(props.leads||[]).length;
    const curInboxLen=(props.inbox||[]).length;
    const next={};
    // offsetTop (scroll-independent) instead of bounding-rect top so prev
    // positions stay valid across user scrolls — otherwise the first time
    // a module shrinks after a scroll, the FLIP applies a huge translate
    // equal to the scroll distance.
    moduleRefs.forEach((ref,i)=>{if(ref.current)next[i]=ref.current.offsetTop;});
    const prev=prevModuleTopsRef.current;
    const leadsChanged=curLeadsLen!==lastLeadsLenRef.current;
    const inboxChanged=curInboxLen!==lastInboxLenRef.current;
    if(Object.keys(prev).length&&moduleMountedRef.current&&(leadsChanged||inboxChanged)){
      Object.keys(next).forEach(i=>{
        const oldTop=prev[i];const newTop=next[i];
        if(oldTop==null||newTop==null)return;
        const dy=oldTop-newTop;
        if(Math.abs(dy)<2)return;
        const el=moduleRefs[i].current;
        if(!el)return;
        el.style.transform='translateY('+dy+'px)';
        el.style.transition='none';
        requestAnimationFrame(()=>requestAnimationFrame(()=>{
          el.style.transition='transform .35s cubic-bezier(.4,0,.2,1)';
          el.style.transform='';
        }));
      });
    }
    prevModuleTopsRef.current=next;
    lastLeadsLenRef.current=curLeadsLen;
    lastInboxLenRef.current=curInboxLen;
  });
  const scrollTo=ref=>{if(ref.current)ref.current.scrollIntoView({behavior:"smooth",block:"start"});};
  const filterActive=s=>{setActiveFilter({status:s,t:Date.now()});setTimeout(()=>scrollTo(activeRef),50);};
  return<div ref={dashRef} data-tour="dashboard-root" style={{padding:"24px",display:"flex",flexDirection:"column",gap:24}}>
    <div data-tour="dashboard-stats" style={{display:"flex",gap:32}}>
      <StatCard icon="TabUser" color="#22c55e" value={stats.newClients} label="New Clients" onClick={()=>filterActive("New")}/>
      <StatCard icon="TabUser" color="#f59e0b" value={stats.warm} label="Warm Clients" onClick={()=>filterActive("Warm")}/>
      <StatCard icon="TabUser" color="#ef4444" value={stats.hot} label="Hot Clients" onClick={()=>filterActive("Hot")}/>
      <StatCard icon="Mail" color="#06b6d4" value={stats.inbox} label="Unread Inbox" onClick={()=>scrollTo(inboxRef)}/>
      <StatCard icon="Calendar" color="#3b82f6" value={stats.scheduledToday} label="Schedule" onClick={()=>scrollTo(scheduleRef)}/>
      <StatCard icon="Globe" color="#5a52e0" value={stats.agentWebsite} label="Agent Website" onClick={()=>{}}/>
      <StatCard icon="TabHome" iconSize={17} color="#14b8a6" value={stats.propertyWebsites} label="Property Website" onClick={()=>{}}/>
    </div>
    {stats.leads>0&&<div ref={leadsRef} data-tour="dashboard-leads" style={{scrollMarginTop:24}}><WebsiteLeadsSection leads={props.leads} setLeads={props.setLeads} contacts={props.contacts} setContacts={props.setContacts} sources={props.sources} types={props.types} tags={props.tags} onLogActivity={props.onLogActivity} onContactCreated={props.onContactCreated} onToast={props.onToast} pinToggle={pinToggle}/></div>}
    <div ref={activeRef} data-tour="dashboard-active" style={{scrollMarginTop:24}}><ActiveClientsSection {...props} pinToggle={pinToggle} forceFilter={activeFilter}/></div>
    <div ref={inboxRef} data-tour="dashboard-inbox" style={{scrollMarginTop:24}}><InboxSection inbox={props.inbox} setInbox={props.setInbox} contacts={props.contacts} onViewContact={props.onViewContact} onLogActivity={props.onLogActivity} pinToggle={pinToggle} pinAction={pinAction}/></div>
    <div ref={scheduleRef} data-tour="dashboard-schedule" style={{scrollMarginTop:24}}><ScheduleSection contacts={props.contacts} activities={props.activities} setActivities={props.setActivities} onViewContact={props.onViewContact} pinToggle={pinToggle}/></div>
    <div style={{height:spacerHeight,flexShrink:0}} aria-hidden="true"/>
    {/* Edit-contact modal triggered by Unread Inbox "Add New Number" clicks.
        Mounted here (not in InboxSection) because DashboardPage already
        has sources/types/tags/onEditContact in props. onSave forwards
        the update to the App-level handler that owns contact state.
        pendingPhone is passed through; ContactForm will render the amber
        +/× tooltip on the appropriate phone field in a follow-up step. */}
    {editPhoneContact&&typeof ContactForm==="function"&&<ContactForm
      contact={editPhoneContact}
      pendingPhone={editPhonePending}
      sources={props.sources}
      types={props.types}
      tags={props.tags}
      contacts={props.contacts}
      onSave={r=>{
        if(r&&r.action==="update"&&r.contactId&&props.onEditContact)props.onEditContact(r);
        else if(r&&r.action==="deleteContact"&&r.contactId&&props.onDeleteContact)props.onDeleteContact(r.contactId);
        else if(r&&r.action&&props.onContactAction)props.onContactAction(r);
        setEditPhoneContact(null);
        setEditPhonePending(null);
      }}
      onClose={()=>{setEditPhoneContact(null);setEditPhonePending(null);}}
    />}
  </div>;
}

Object.assign(window,{DashboardPage,OverflowCell});
