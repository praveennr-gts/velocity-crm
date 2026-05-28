// @ts-nocheck
import React, { useState, useMemo } from 'react';
import { TXT, TXTSUB, TXTNAME } from '../data.js';
import { Ic, ActIc } from '../icons.jsx';
import { ConfirmModal } from '../cells.jsx';

function EventsTab({contact,activities,allContacts,gCalOrphans,onDeleteActivity,onDeleteOrphan}){
const MONTHS=["January","February","March","April","May","June","July","August","September","October","November","December"];
const DAYS=["MON","TUE","WED","THU","FRI","SAT","SUN"];
const ACT_TYPES=["Scheduled","Connected","Scheduled","Attended","Tour","Toured"];
const LISTINGS_POOL=["250 Collins Avenue, 25C","100 South Pointe Drive, 30A","1200 Ocean Drive, 10A","45 Island Ave, 4B","320 Crandon Blvd, 12F"];
const TIMES=["07:00 AM - 08:00 AM","09:00 AM - 10:00 AM","10:00 AM - 11:00 AM","12:00 AM - 1:00 PM","1:00 PM - 2:00 PM","2:00 PM - 3:00 PM","3:00 PM - 4:00 PM"];
const today=new Date();const[month,setMonth]=useState(today.getMonth());const[year,setYear]=useState(today.getFullYear());const[selDay,setSelDay]=useState(today.getDate());const[search,setSearch]=useState("");const[delTarget,setDelTarget]=useState(null);

// Build the calendar from THREE sources merged together:
//   1. Activities for THIS contact         (source: "this")
//   2. Activities for OTHER contacts       (source: "other") — agent's full schedule
//   3. Orphan Google events (no contact)   (source: "orphan")
// Visual differentiation in the row render: this-contact = full color,
// other = muted with contact-name subtitle, orphan = muted with G icon.
const events=useMemo(()=>{
  const ev={};
  const TYPE_ICON={Call:"Call",Tour:"Tour",Meeting:"Meeting",Task:"Task"};
  const fmtT=t=>{const[h,m]=t.split(":");const hr=parseInt(h);const ap=hr>=12?"PM":"AM";const h12=hr===0?12:hr>12?hr-12:hr;return String(h12).padStart(2,"0")+":"+m+" "+ap;};
  const buildItem=(a,source,otherContactName)=>{
    if(!a||!a.d)return null;
    if(!TYPE_ICON[a.t])return null;
    const key=a.d;
    let timeStr="";
    if(a.dt&&a.dt.includes("T")){
      const tm=a.dt.split("T")[1].slice(0,5);
      const dur=a.duration||(a.t==="Meeting"?30:a.t==="Tour"?45:a.t==="Call"?15:30);
      const startTm=fmtT(tm);
      const endDate=new Date(a.dt);endDate.setMinutes(endDate.getMinutes()+dur);
      const endTm=fmtT(String(endDate.getHours()).padStart(2,"0")+":"+String(endDate.getMinutes()).padStart(2,"0"));
      timeStr=startTm+" - "+endTm;
    }
    return{
      id:a.id,
      cid:a.cid,
      date:key,
      type:a.t,
      icon:TYPE_ICON[a.t]||"Call",
      time:timeStr,
      subject:a.subject||a.l||"",
      location:a.location||"",
      synced:!!a.googleEventId,
      source,
      otherContactName:otherContactName||null
    };
  };
  const push=(item)=>{if(!item)return;if(!ev[item.date])ev[item.date]=[];ev[item.date].push(item);};
  // 1. This contact's activities
  const thisList=(activities&&activities[contact.id])||[];
  thisList.forEach(a=>push(buildItem(a,"this")));
  // 2. Other contacts' activities — iterate all keys except this contact
  if(activities&&typeof activities==="object"&&!Array.isArray(activities)){
    Object.entries(activities).forEach(([cid,list])=>{
      if(cid===contact.id)return;
      const oc=(allContacts||[]).find(c=>c.id===cid);
      const ocName=oc?oc.name:"Other";
      (list||[]).forEach(a=>push(buildItem(a,"other",ocName)));
    });
  }
  // 3. Orphan Google events
  (gCalOrphans||[]).forEach(a=>push(buildItem(a,"orphan")));
  // Sort each day's events chronologically by start time.
  Object.keys(ev).forEach(k=>{ev[k].sort((x,y)=>(x.time||"").localeCompare(y.time||""));});
  return ev;
},[activities,allContacts,gCalOrphans,contact.id]);

const daysInMonth=new Date(year,month+1,0).getDate();
const firstDow=(new Date(year,month,1).getDay()+6)%7;
const calWeeks=[];let week=Array(firstDow).fill(null);
for(let d=1;d<=daysInMonth;d++){week.push(d);if(week.length===7){calWeeks.push(week);week=[];}}
if(week.length)calWeeks.push([...week,...Array(7-week.length).fill(null)]);
const selKey=year+"-"+String(month+1).padStart(2,"0")+"-"+String(selDay).padStart(2,"0");
const _searchLc=search.trim().toLowerCase();
const dayEvents=_searchLc
  ?Object.values(events).flat().filter(e=>(e.subject||"").toLowerCase().includes(_searchLc)||(e.location||"").toLowerCase().includes(_searchLc)||(e.type||"").toLowerCase().includes(_searchLc)||(e.time||"").toLowerCase().includes(_searchLc)||(e.otherContactName||"").toLowerCase().includes(_searchLc))
  :(events[selKey]||[]);
const isToday=(d)=>d&&today.getFullYear()===year&&today.getMonth()===month&&today.getDate()===d;
const hasEvents=(d)=>{if(!d)return false;const k=year+"-"+String(month+1).padStart(2,"0")+"-"+String(d).padStart(2,"0");return!!events[k];};
const prevMonth=()=>{if(month===0){setMonth(11);setYear(y=>y-1);}else setMonth(m=>m-1);setSelDay(1);};
const nextMonth=()=>{if(month===11){setMonth(0);setYear(y=>y+1);}else setMonth(m=>m+1);setSelDay(1);};
const prevDay=()=>{if(selDay>1)setSelDay(d=>d-1);else prevMonth();};
const nextDay=()=>{if(selDay<daysInMonth)setSelDay(d=>d+1);else nextMonth();};

// Match dashboard module conventions:
//   • Top date-nav strip on each column = dark module header (#283345, white text)
//   • Days-of-week row + table column titles below = light column-title bar (#eef1f6)
const hdrBar={background:"#283345",color:"rgba(255,255,255,.9)",padding:"10px 16px",display:"flex",alignItems:"center",justifyContent:"space-between",fontSize:11.5,fontWeight:600,letterSpacing:".5px",textTransform:"uppercase",minHeight:44,boxSizing:"border-box"};
const colTitleBar={background:"#eef1f6",color:TXTSUB,fontSize:11,fontWeight:600,letterSpacing:".5px",textTransform:"uppercase"};
const navBtn={background:"none",border:"none",color:"rgba(255,255,255,.6)",cursor:"pointer",display:"flex",alignItems:"center",padding:4,transition:"color .15s"};
const selBg="var(--primary)";

return<div style={{display:"flex",flexDirection:"column",margin:"-28px -28px -28px -28px",height:"calc(100% + 56px)"}}>
<div style={{padding:"20px 28px",display:"flex",gap:8,alignItems:"center",flexShrink:0}}>
  <div style={{display:"flex",alignItems:"center",gap:6,padding:"0 10px",borderRadius:6,border:"1px solid #d4d4e8",background:"#fff",height:30,boxSizing:"border-box",width:180}}>
    <Ic name="Search" size={14} style={{color:"#94a3b8",flexShrink:0}}/>
    <input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Activity, listing..." style={{border:"none",outline:"none",background:"transparent",fontSize:12,color:"#1f2937",flex:1,minWidth:0,fontFamily:"inherit"}}/>
    {search&&<div onClick={()=>setSearch("")} style={{cursor:"pointer",color:"#94a3b8",display:"flex",alignItems:"center",padding:2}}><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg></div>}
  </div>
  <div style={{flex:1}}/>
  <select value={month} onChange={e=>{setMonth(+e.target.value);setSelDay(1);}} style={{height:30,padding:"0 10px",borderRadius:6,border:"1px solid #d4d4e8",fontSize:12,color:TXTNAME,background:"#fff",cursor:"pointer",fontFamily:"'Open Sans',sans-serif",boxSizing:"border-box"}}>{MONTHS.map((m,i)=><option key={i} value={i}>{m}</option>)}</select>
  <select value={year} onChange={e=>{setYear(+e.target.value);setSelDay(1);}} style={{height:30,padding:"0 10px",borderRadius:6,border:"1px solid #d4d4e8",fontSize:12,color:TXTNAME,background:"#fff",cursor:"pointer",fontFamily:"'Open Sans',sans-serif",boxSizing:"border-box"}}>{[2023,2024,2025,2026,2027].map(y=><option key={y} value={y}>{y}</option>)}</select>
  <div style={{display:"flex",gap:6}}>{[["Mobile","Call"],["Sync","Link"],["Video","Video"]].map(([ic,tt])=><div key={ic} title={tt==="Link"?"Sync Calendar":tt} style={{width:30,height:30,borderRadius:6,background:"#fff",border:"1px solid #d4d4e8",display:"flex",alignItems:"center",justifyContent:"center",cursor:"pointer",color:"#6b7280",boxSizing:"border-box"}} onClick={()=>{if(tt==="Link"&&typeof window.__velocityPullCalendar==="function"){window.__velocityPullCalendar();}}} onMouseEnter={e=>{e.currentTarget.style.background="#f5f3ff";e.currentTarget.style.color=TXTNAME;}} onMouseLeave={e=>{e.currentTarget.style.background="#fff";e.currentTarget.style.color="#6b7280";}}><Ic name={ic} size={13}/></div>)}</div>
</div>
<div style={{display:"flex",flex:1,minHeight:0,gap:28,padding:"0 28px 28px 28px"}}>
  <div style={{flex:1,display:"flex",flexDirection:"column",background:"#fff",borderRadius:8,boxShadow:"0 1px 2px rgba(15,23,32,.04)",overflow:"hidden"}}>
    <div style={hdrBar}>
      <button onClick={prevMonth} style={navBtn} onMouseEnter={e=>e.currentTarget.style.color="#fff"} onMouseLeave={e=>e.currentTarget.style.color="rgba(255,255,255,.6)"}><Ic name="ChevronLeft" size={16}/></button>
      <span>{MONTHS[month].toUpperCase()+" "+year}</span>
      <button onClick={nextMonth} style={navBtn} onMouseEnter={e=>e.currentTarget.style.color="#fff"} onMouseLeave={e=>e.currentTarget.style.color="rgba(255,255,255,.6)"}><Ic name="ChevronRight" size={16}/></button>
    </div>
    <div style={{flex:1,display:"flex",flexDirection:"column",borderLeft:"1px solid #d5d9e2",borderRight:"1px solid #d5d9e2",borderBottom:"1px solid #d5d9e2",borderRadius:"0 0 8px 8px",overflow:"hidden"}}>
    <div style={{display:"grid",gridTemplateColumns:"repeat(7,1fr)",...colTitleBar,boxShadow:"inset 0 -1px 0 #d5d9e2"}}>
      {DAYS.map(d=><div key={d} style={{padding:"10px 0",textAlign:"center"}}>{d}</div>)}
    </div>
    <div style={{flex:1,display:"flex",flexDirection:"column"}}>
      {calWeeks.map((wk,wi)=><div key={wi} style={{display:"grid",gridTemplateColumns:"repeat(7,1fr)",flex:1,borderBottom:wi<calWeeks.length-1?"1px solid #d5d9e2":"none"}}>
        {wk.map((d,di)=>{
          const sel=d===selDay;const todayD=isToday(d);const has=hasEvents(d);
          // Cell visual priority: Selected > Has Events > Today > Default.
          // Selected fills the entire cell (no inner pill). Has-events uses
          // the lavender hover color (#f5f3ff) + purple date — same color
          // language used in submenu hovers across the app. Today still
          // gets the purple text accent when not selected/no-events.
          const bg=sel?selBg:(has?"#f5f3ff":"transparent");
          const dateColor=sel?"#fff":(todayD?"var(--primary)":TXTNAME);
          const dateWeight=sel||todayD?700:400;
          return<div key={di} onClick={()=>d&&setSelDay(d)} style={{cursor:d?"pointer":"default",display:"flex",padding:0,borderRight:di<6?"1px solid #d5d9e2":"none"}}>
            <div style={{flex:1,display:"flex",alignItems:"center",justifyContent:"center",background:bg,transition:"background .15s"}} onMouseEnter={e=>{if(d&&!sel)e.currentTarget.style.background="#ddd6fe";}} onMouseLeave={e=>{if(d&&!sel&&!has)e.currentTarget.style.background="transparent";else if(d&&!sel&&has)e.currentTarget.style.background="#f5f3ff";}}>
              {d&&<span style={{fontSize:13,fontWeight:dateWeight,color:dateColor}}>{d}</span>}
            </div>
          </div>;
        })}
      </div>)}
    </div>
    </div>
  </div>
  <div style={{flex:1,display:"flex",flexDirection:"column",minWidth:0,background:"#fff",borderRadius:8,boxShadow:"0 1px 2px rgba(15,23,32,.04)",overflow:"hidden"}}>
    <div style={hdrBar}>
      {_searchLc?<><span style={{flex:1,textAlign:"center"}}>{"SEARCH RESULTS · "+dayEvents.length}</span></>:<>
        <button onClick={prevDay} style={navBtn} onMouseEnter={e=>e.currentTarget.style.color="#fff"} onMouseLeave={e=>e.currentTarget.style.color="rgba(255,255,255,.6)"}><Ic name="ChevronLeft" size={16}/></button>
        <span>{MONTHS[month].toUpperCase()+" "+selDay+", "+year}</span>
        <button onClick={nextDay} style={navBtn} onMouseEnter={e=>e.currentTarget.style.color="#fff"} onMouseLeave={e=>e.currentTarget.style.color="rgba(255,255,255,.6)"}><Ic name="ChevronRight" size={16}/></button>
      </>}
    </div>
    <div style={{flex:1,display:"flex",flexDirection:"column",minHeight:0,borderLeft:"1px solid #d5d9e2",borderRight:"1px solid #d5d9e2",borderBottom:"1px solid #d5d9e2",borderRadius:"0 0 8px 8px",overflow:"hidden"}}>
    {(()=>{
      const grid=_searchLc?"100px 230px 130px 180px 1fr 70px":"230px 130px 180px 1fr 70px";
      const headers=_searchLc?["Date","Name","Type","Time","Subject",""]:["Name","Type","Time","Subject",""];
      return<>
      <div style={{display:"grid",gridTemplateColumns:grid,padding:"10px 14px",...colTitleBar,boxShadow:"inset 0 -1px 0 #d5d9e2"}}>
        {headers.map((h,hi)=><span key={hi}>{h}</span>)}
      </div>
      <div style={{flex:1,overflow:"auto"}}>
      {dayEvents.map((ev,i)=>{
        const bg=i%2===0?"#fff":"#f9fafb";
        // Visual differentiation by source: "this" = full color, "other"
        // and "orphan" = muted (lighter text + opacity).
        const isThis=ev.source==="this";
        const isOther=ev.source==="other";
        const isOrphan=ev.source==="orphan";
        const txtMain=isThis?TXTNAME:"#94a3b8";
        const txtSub=isThis?TXT:"#a8b1c0";
        const fw=isThis?500:400;
        const nameLabel=isThis?contact.name:(isOther?ev.otherContactName:"Google Calendar");
        const openEdit=()=>{let activity=null;if(isThis){activity=(activities&&activities[contact.id]||[]).find(x=>x.id===ev.id);}else if(isOther){activity=(activities&&activities[ev.cid]||[]).find(x=>x.id===ev.id);}else if(isOrphan){activity=(gCalOrphans||[]).find(x=>x.id===ev.id);}if(activity&&typeof window.__velocityOpenConflict==="function"){window.__velocityOpenConflict({activity,contactName:isOther?ev.otherContactName:contact.name,orphan:isOrphan});}};
        return<div key={ev.id+"-"+ev.source} style={{display:"grid",gridTemplateColumns:grid,padding:"12px 16px",borderBottom:"1px solid #e5e7eb",background:bg,alignItems:"center",opacity:isThis?1:0.85}}>
          {_searchLc&&<span style={{fontSize:12,color:txtSub}}>{ev.date.slice(5)}</span>}
          <div onClick={openEdit} style={{display:"flex",alignItems:"center",gap:6,minWidth:0,cursor:"pointer"}} onMouseEnter={e=>{const s=e.currentTarget.querySelector("[data-name]");if(s)s.style.color="var(--primary)";}} onMouseLeave={e=>{const s=e.currentTarget.querySelector("[data-name]");if(s)s.style.color=txtMain;}}>
            {(ev.synced||isOrphan)&&<svg width="13" height="13" viewBox="0 0 18 18" style={{flexShrink:0}} aria-label="Google Calendar"><title>Google Calendar</title><path fill="#4285F4" d="M16.51 8H8.98v3h4.3c-.18 1-.74 1.48-1.6 2.04v2.01h2.6a7.8 7.8 0 002.38-5.88c0-.57-.05-.66-.15-1.18z"/><path fill="#34A853" d="M8.98 17c2.16 0 3.97-.72 5.3-1.94l-2.6-2A4.8 4.8 0 018.98 14c-2 0-3.74-1.4-4.34-3.32H1.93v2.07A8 8 0 008.98 17z"/><path fill="#FBBC05" d="M4.64 10.68a4.8 4.8 0 010-3.36V5.25H1.93a8 8 0 000 7.5l2.71-2.07z"/><path fill="#EA4335" d="M8.98 4.72c1.16 0 2.23.4 3.06 1.2l2.3-2.3A8 8 0 008.98 1a8 8 0 00-7.05 4.25l2.71 2.07a4.8 4.8 0 014.34-2.6z"/></svg>}
            <span data-name style={{fontSize:12,fontWeight:fw,color:txtMain,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap",transition:"color .15s"}}>{nameLabel}</span>
          </div>
          <div onClick={openEdit} style={{display:"flex",alignItems:"center",gap:6,minWidth:0,cursor:"pointer"}} onMouseEnter={e=>{const s=e.currentTarget.querySelector("[data-type]");const ic=e.currentTarget.querySelector("[data-typeic]");if(s)s.style.color="var(--primary)";if(ic)ic.style.color="var(--primary)";}} onMouseLeave={e=>{const s=e.currentTarget.querySelector("[data-type]");const ic=e.currentTarget.querySelector("[data-typeic]");if(s)s.style.color=txtSub;if(ic)ic.style.color=isThis?TXTSUB:"#b0b8c4";}}>
            <span data-typeic style={{display:"inline-flex",alignItems:"center",color:isThis?TXTSUB:"#b0b8c4",flexShrink:0,transition:"color .15s"}}><ActIc type={ev.icon} size={13}/></span>
            <span data-type style={{fontSize:12,color:txtSub,transition:"color .15s"}}>{ev.type}</span>
          </div>
          <span style={{fontSize:12,color:txtSub}}>{ev.time}</span>
          <div style={{minWidth:0,overflow:"hidden",fontSize:12,color:txtMain,fontWeight:fw}}><OverflowCell text={ev.subject} color={txtMain}/></div>
          <div style={{display:"flex",gap:4,justifyContent:"flex-end"}}>
            <button className="aicon" title={isOrphan?"View":"Open"} style={{width:26,height:26,cursor:"pointer"}} onClick={openEdit}><ActIc type={ev.icon} size={13}/></button>
            <button className="aicon aicon-danger" title="Delete" style={{width:26,height:26,cursor:"pointer"}} onClick={()=>setDelTarget(ev)}><Ic name="Trash" size={14}/></button>
          </div>
        </div>;
      })}
      {dayEvents.length===0&&<div style={{padding:60,textAlign:"center",color:TXTSUB,fontSize:12}}>{_searchLc?"No matching events":"No events on this day"}</div>}
      </div>
      </>;
    })()}
    </div>
  </div>
</div>
{delTarget&&(()=>{
  const isThis=delTarget.source==="this";
  const isOther=delTarget.source==="other";
  const isOrphan=delTarget.source==="orphan";
  const title=isOrphan?"Delete Calendar Event":"Delete Event";
  const itemName=delTarget.subject||(delTarget.type+(delTarget.time?" · "+delTarget.time:""));
  const message=isOrphan
    ?"Delete this event from Google Calendar?"
    :(isOther?"Delete this event from "+(delTarget.otherContactName||"the other contact")+"?":"Delete this event?");
  return<ConfirmModal open={true} onClose={()=>setDelTarget(null)} onConfirm={()=>{
    if(isThis&&typeof onDeleteActivity==="function"){onDeleteActivity(contact.id,delTarget.id);}
    else if(isOther&&typeof onDeleteActivity==="function"){onDeleteActivity(delTarget.cid,delTarget.id);}
    else if(isOrphan&&typeof onDeleteOrphan==="function"){onDeleteOrphan(delTarget.id);}
    setDelTarget(null);
  }} icon={<Ic name="Trash2" size={16} style={{color:"#fff"}}/>} title={title} itemName={itemName} message={message} destructive>
    {delTarget.synced&&!isOrphan&&<div style={{fontSize:12,color:TXTSUB,lineHeight:1.5}}>This will also remove the event from Google Calendar.</div>}
  </ConfirmModal>;
})()}
</div>;}

Object.assign(window,{EventsTab});
export { EventsTab };
