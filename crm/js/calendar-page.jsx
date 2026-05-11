// ─────────────────────────────────────────────────────────────────
// CalendarPage — full-screen month calendar for the Contacts section.
// Renders every activity across every contact as event chips in a
// 6-row 7-column grid. Click a chip to open the existing ActivityModal
// (wired via window.__velocityOpenConflict — same handler the Events
// tab uses, so editing flows are identical across the app).
//
// Phase 1 (this file): month view only — covers the >90% case per
// product input. Week/day views are intentionally out of scope.
// Phase 2 (later): drag-to-create events, recurrence, week/day views,
// Google/Outlook calendar sync.
//
// Styling matches the Contact-Details Events tab so the calendar
// reads as the same product whether the agent is viewing one
// contact's history or the global month roll-up.
// ─────────────────────────────────────────────────────────────────
function CalendarPage({contacts,activities,onViewContact}){
  const{useState,useMemo,useEffect}=React;

  const MONTHS=["January","February","March","April","May","June","July","August","September","October","November","December"];
  const DAYS=["Sun","Mon","Tue","Wed","Thu","Fri","Sat"];

  // Per-type color tokens. Drives event-chip background tint + accent
  // dot. Picked to maximize visual differentiation against a white
  // cell background while staying inside the CRM's brand palette.
  const TYPE_COLORS={
    Email:  {bg:"#dbeafe", dot:"#3b82f6", text:"#1e40af"}, // blue
    Call:   {bg:"#d1fae5", dot:"#10b981", text:"#065f46"}, // green
    Tour:   {bg:"#fef3c7", dot:"#f59e0b", text:"#92400e"}, // amber
    Meeting:{bg:"#ede9fe", dot:"#5a52e0", text:"#4c1d95"}, // brand purple
    Text:   {bg:"#cffafe", dot:"#06b6d4", text:"#155e75"}, // cyan
    Task:   {bg:"#f1f5f9", dot:"#64748b", text:"#334155"}, // slate
  };
  const TYPE_KEYS=["Email","Call","Tour","Meeting","Text","Task"];

  // Build a quick lookup: contact id → display name. Avoids walking
  // the contacts array for every event chip render.
  const contactById=useMemo(()=>{
    const m={};
    (contacts||[]).forEach(c=>{m[c.id]=c.displayAs==="company"&&c.company?c.company:c.name;});
    return m;
  },[contacts]);

  // Calendar position state. Default to today's month.
  const today=new Date();
  const[year,setYear]=useState(today.getFullYear());
  const[month,setMonth]=useState(today.getMonth());
  // Type filter chips — all-on by default. Click a chip to toggle
  // that type off; "All" chip flips between all-on and all-off.
  const[typeOn,setTypeOn]=useState(()=>{
    const init={};TYPE_KEYS.forEach(k=>{init[k]=true;});return init;
  });
  const[search,setSearch]=useState("");

  // Flatten all activities into a single list with date keys. We
  // index by `YYYY-MM-DD` so the grid can look up events per cell in
  // O(1). Activities without a `dt` fall back to their `d` date.
  const eventsByDate=useMemo(()=>{
    const idx={};
    Object.entries(activities||{}).forEach(([cid,arr])=>{
      (arr||[]).forEach(a=>{
        const dateStr=(a.dt||a.d||"").slice(0,10);
        if(!dateStr)return;
        if(!typeOn[a.t])return; // filter chips
        if(search){
          const q=search.toLowerCase();
          const inName=(contactById[cid]||"").toLowerCase().includes(q);
          const inMsg=(a.m||"").toLowerCase().includes(q);
          const inLoc=(a.l||"").toLowerCase().includes(q);
          if(!inName&&!inMsg&&!inLoc)return;
        }
        if(!idx[dateStr])idx[dateStr]=[];
        idx[dateStr].push({...a,contactId:cid,contactName:contactById[cid]||"Unknown"});
      });
    });
    // Sort each day's events by time (ascending — morning first).
    Object.values(idx).forEach(arr=>arr.sort((a,b)=>{
      const at=(a.dt||"").slice(11,16);
      const bt=(b.dt||"").slice(11,16);
      return at.localeCompare(bt);
    }));
    return idx;
  },[activities,contactById,typeOn,search]);

  // Build the 6×7 grid of dates for the current month. Leading + trailing
  // days from adjacent months are included (rendered muted) so the grid
  // is always a clean rectangle — same convention as Outlook/Google.
  const grid=useMemo(()=>{
    const firstOfMonth=new Date(year,month,1);
    const startWeekday=firstOfMonth.getDay(); // 0=Sun
    const gridStart=new Date(year,month,1-startWeekday);
    const cells=[];
    for(let i=0;i<42;i++){
      const d=new Date(gridStart);
      d.setDate(gridStart.getDate()+i);
      cells.push({
        date:d,
        dateStr:d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0"),
        inMonth:d.getMonth()===month,
        isToday:d.toDateString()===today.toDateString(),
      });
    }
    // Group into 6 weeks of 7 cells each.
    const weeks=[];
    for(let w=0;w<6;w++)weeks.push(cells.slice(w*7,w*7+7));
    return weeks;
  },[year,month]);

  // Navigation handlers.
  const prevMonth=()=>{
    if(month===0){setMonth(11);setYear(y=>y-1);}else setMonth(m=>m-1);
  };
  const nextMonth=()=>{
    if(month===11){setMonth(0);setYear(y=>y+1);}else setMonth(m=>m+1);
  };
  const goToday=()=>{
    setYear(today.getFullYear());
    setMonth(today.getMonth());
  };

  // Open the existing activity modal when a chip is clicked. Reuses
  // the same wiring the Events tab uses so editing behavior stays
  // consistent. Falls back to opening the contact detail if the
  // global handler isn't available (e.g. during SSR / first paint).
  const openEvent=(ev)=>{
    if(typeof window.__velocityOpenConflict==="function"){
      window.__velocityOpenConflict({activity:ev,contactName:ev.contactName,orphan:false});
    }else if(onViewContact){
      const c=(contacts||[]).find(x=>x.id===ev.contactId);
      if(c)onViewContact(c);
    }
  };

  // Toggle a single type chip. Click on "All" handles the all-on /
  // all-off toggle separately.
  const toggleType=(k)=>{
    setTypeOn(p=>({...p,[k]:!p[k]}));
  };
  const allOn=TYPE_KEYS.every(k=>typeOn[k]);
  const allOff=TYPE_KEYS.every(k=>!typeOn[k]);
  const toggleAll=()=>{
    const target=allOn?false:true;
    const next={};TYPE_KEYS.forEach(k=>{next[k]=target;});
    setTypeOn(next);
  };

  // Total event count across the current view.
  const totalEvents=useMemo(()=>{
    let n=0;
    grid.forEach(wk=>wk.forEach(c=>{
      if(c.inMonth&&eventsByDate[c.dateStr])n+=eventsByDate[c.dateStr].length;
    }));
    return n;
  },[grid,eventsByDate]);

  // ── Shared style tokens (match Events tab conventions) ──
  const hdrBar={background:"#283345",color:"rgba(255,255,255,.9)",padding:"10px 16px",display:"flex",alignItems:"center",justifyContent:"space-between",fontSize:11.5,fontWeight:600,letterSpacing:".5px",textTransform:"uppercase",minHeight:44,boxSizing:"border-box"};
  const colTitleBar={background:"#eef1f6",color:TXTSUB,fontSize:11,fontWeight:600,letterSpacing:".5px",textTransform:"uppercase"};
  const navBtn={background:"none",border:"none",color:"rgba(255,255,255,.6)",cursor:"pointer",display:"flex",alignItems:"center",padding:4,transition:"color .15s"};

  // Event chip — compact pill rendered inside a calendar cell. Click
  // opens the activity modal. Truncates name with ellipsis if it
  // overflows the cell width; full title shown in the `title` attr.
  const EventChip=({ev})=>{
    const c=TYPE_COLORS[ev.t]||TYPE_COLORS.Task;
    const time=ev.dt?new Date(ev.dt).toLocaleTimeString("en-US",{hour:"numeric",minute:"2-digit"}):"";
    const label=ev.contactName+(ev.l?" · "+ev.l:"");
    return (
      <div
        onClick={(e)=>{e.stopPropagation();openEvent(ev);}}
        title={`${ev.t}${time?" · "+time:""} · ${label}`}
        style={{
          background:c.bg,
          color:c.text,
          fontSize:10.5,
          fontWeight:600,
          padding:"3px 6px 3px 5px",
          borderRadius:4,
          marginBottom:2,
          display:"flex",
          alignItems:"center",
          gap:5,
          cursor:"pointer",
          overflow:"hidden",
          whiteSpace:"nowrap",
          textOverflow:"ellipsis",
          lineHeight:1.3,
          transition:"transform .12s, box-shadow .12s",
        }}
        onMouseEnter={e=>{e.currentTarget.style.transform="translateY(-1px)";e.currentTarget.style.boxShadow="0 2px 6px rgba(15,23,32,.15)";}}
        onMouseLeave={e=>{e.currentTarget.style.transform="";e.currentTarget.style.boxShadow="";}}
      >
        <span style={{width:5,height:5,borderRadius:"50%",background:c.dot,flexShrink:0}}/>
        {time&&<span style={{fontWeight:700,opacity:.85,flexShrink:0}}>{time}</span>}
        <span style={{flex:1,minWidth:0,overflow:"hidden",textOverflow:"ellipsis"}}>{ev.contactName}</span>
      </div>
    );
  };

  // Max chips per cell before we collapse to "+N more". Five rows of
  // ~16px each fits in a ~110px cell with room for the date number.
  const MAX_CHIPS_PER_CELL=3;

  return (
    <div style={{display:"flex",flexDirection:"column",flex:1,minHeight:0,margin:0}}>
      {/* Top toolbar — search left, then [Today] [<] Month Year [>] center,
          then type filter chips, then total event count. */}
      <div style={{padding:"20px 28px",display:"flex",gap:12,alignItems:"center",flexShrink:0,flexWrap:"wrap"}}>
        <div style={{display:"flex",alignItems:"center",gap:6,padding:"0 10px",borderRadius:6,border:"1px solid #d4d4e8",background:"#fff",height:30,boxSizing:"border-box",width:260}}>
          <Ic name="Search" size={14} style={{color:"#94a3b8",flexShrink:0}}/>
          <input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search contact, location..." style={{border:"none",outline:"none",background:"transparent",fontSize:12,color:"#1f2937",flex:1,minWidth:0,fontFamily:"inherit"}}/>
          {search&&<div onClick={()=>setSearch("")} style={{cursor:"pointer",color:"#94a3b8",display:"flex",alignItems:"center",padding:2}}><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg></div>}
        </div>

        {/* Today shortcut — jumps the visible month back to today's. */}
        <button
          onClick={goToday}
          style={{height:30,padding:"0 14px",borderRadius:6,border:"1px solid #d4d4e8",background:"#fff",color:TXTNAME,fontSize:11.5,fontWeight:600,cursor:"pointer",fontFamily:"inherit",letterSpacing:".3px",transition:"all .15s"}}
          onMouseEnter={e=>{e.currentTarget.style.background="#f5f3ff";e.currentTarget.style.borderColor="#c4b5fd";}}
          onMouseLeave={e=>{e.currentTarget.style.background="#fff";e.currentTarget.style.borderColor="#d4d4e8";}}
        >
          Today
        </button>

        <div style={{flex:1}}/>

        {/* Type filter chips. "All" toggles the whole set on/off; the
            per-type chips toggle individually. Active chip shows the
            type's accent color so the legend doubles as a filter. */}
        <div style={{display:"flex",gap:6,flexWrap:"wrap"}}>
          <button
            onClick={toggleAll}
            style={{height:30,padding:"0 12px",borderRadius:6,border:allOn?"1px solid #5a52e0":"1px solid #d4d4e8",background:allOn?"#5a52e0":"#fff",color:allOn?"#fff":TXTNAME,fontSize:11.5,fontWeight:600,cursor:"pointer",fontFamily:"inherit",transition:"all .15s"}}
          >
            {allOn?"All":(allOff?"None":"Mixed")}
          </button>
          {TYPE_KEYS.map(k=>{
            const c=TYPE_COLORS[k];
            const on=typeOn[k];
            return (
              <button
                key={k}
                onClick={()=>toggleType(k)}
                style={{height:30,padding:"0 12px",borderRadius:6,border:on?"1px solid "+c.dot:"1px solid #d4d4e8",background:on?c.bg:"#fff",color:on?c.text:TXTSUB,fontSize:11.5,fontWeight:600,cursor:"pointer",fontFamily:"inherit",display:"inline-flex",alignItems:"center",gap:6,transition:"all .15s",opacity:on?1:.65}}
              >
                <span style={{width:7,height:7,borderRadius:"50%",background:c.dot,opacity:on?1:.5}}/>
                {k}
              </button>
            );
          })}
        </div>
      </div>

      {/* Main calendar card — single card body matching Events tab. */}
      <div style={{display:"flex",flex:1,minHeight:0,padding:"0 28px 28px 28px"}}>
        <div style={{flex:1,display:"flex",flexDirection:"column",background:"#fff",borderRadius:8,boxShadow:"0 1px 2px rgba(15,23,32,.04)",overflow:"hidden"}}>

          {/* Dark month-nav header */}
          <div style={hdrBar}>
            <button onClick={prevMonth} style={navBtn} onMouseEnter={e=>e.currentTarget.style.color="#fff"} onMouseLeave={e=>e.currentTarget.style.color="rgba(255,255,255,.6)"}><Ic name="ChevronLeft" size={16}/></button>
            <span>{MONTHS[month].toUpperCase()+" "+year}{totalEvents>0&&<span style={{marginLeft:10,fontSize:10,color:"rgba(255,255,255,.55)",fontWeight:500,letterSpacing:".3px"}}>· {totalEvents} {totalEvents===1?"event":"events"}</span>}</span>
            <button onClick={nextMonth} style={navBtn} onMouseEnter={e=>e.currentTarget.style.color="#fff"} onMouseLeave={e=>e.currentTarget.style.color="rgba(255,255,255,.6)"}><Ic name="ChevronRight" size={16}/></button>
          </div>

          {/* Light day-of-week strip */}
          <div style={{display:"grid",gridTemplateColumns:"repeat(7,1fr)",...colTitleBar,boxShadow:"inset 0 -1px 0 #d5d9e2",borderLeft:"1px solid #d5d9e2",borderRight:"1px solid #d5d9e2"}}>
            {DAYS.map(d=><div key={d} style={{padding:"8px 0",textAlign:"center"}}>{d}</div>)}
          </div>

          {/* 6×7 grid of date cells */}
          <div style={{flex:1,display:"flex",flexDirection:"column",borderLeft:"1px solid #d5d9e2",borderRight:"1px solid #d5d9e2",borderBottom:"1px solid #d5d9e2",borderRadius:"0 0 8px 8px",overflow:"hidden"}}>
            {grid.map((wk,wi)=>(
              <div key={wi} style={{display:"grid",gridTemplateColumns:"repeat(7,1fr)",flex:1,borderBottom:wi<5?"1px solid #d5d9e2":"none",minHeight:0}}>
                {wk.map((cell,di)=>{
                  const evs=eventsByDate[cell.dateStr]||[];
                  const visible=evs.slice(0,MAX_CHIPS_PER_CELL);
                  const overflow=evs.length-visible.length;
                  return (
                    <div
                      key={di}
                      style={{
                        borderRight:di<6?"1px solid #d5d9e2":"none",
                        background:cell.isToday?"#f5f3ff":(cell.inMonth?"#fff":"#fafbfd"),
                        display:"flex",
                        flexDirection:"column",
                        minHeight:0,
                        overflow:"hidden",
                        position:"relative",
                      }}
                    >
                      {/* Date number — top-left. Today gets bold purple; out-of-
                          month days are muted; otherwise dark default. */}
                      <div style={{padding:"6px 8px 4px",display:"flex",alignItems:"center",justifyContent:"space-between"}}>
                        <span style={{
                          fontSize:12,
                          fontWeight:cell.isToday?700:(cell.inMonth?600:400),
                          color:cell.isToday?"#5a52e0":(cell.inMonth?TXTNAME:"#cbd5e1"),
                          letterSpacing:cell.isToday?".3px":0,
                        }}>{cell.date.getDate()}</span>
                        {cell.isToday&&<span style={{fontSize:8.5,fontWeight:700,color:"#5a52e0",letterSpacing:".5px",textTransform:"uppercase"}}>Today</span>}
                      </div>
                      {/* Event chips — stacked vertically, truncated to N. */}
                      <div style={{padding:"0 4px 4px",display:"flex",flexDirection:"column",flex:1,minHeight:0,overflow:"hidden"}}>
                        {visible.map((ev,i)=><EventChip key={ev.id||i} ev={ev}/>)}
                        {overflow>0&&(
                          <div style={{fontSize:10.5,fontWeight:600,color:TXTSUB,padding:"2px 6px",cursor:"default"}} title={`${overflow} more event${overflow===1?"":"s"} on this day`}>
                            +{overflow} more
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

Object.assign(window,{CalendarPage});
