const{useState,useEffect,useRef}=React;

// ── Quick action menu ───────────────────────────────────────
const QUICK_ACTS=[{key:"email",label:"Email",icon:()=><ActIc type="Email" size={13} style={{color:"#94a3b8"}}/>},{key:"call",label:"Call",icon:()=><ActIc type="Call" size={13} style={{color:"#94a3b8"}}/>},{key:"tour",label:"Tour",icon:()=><ActIc type="Tour" size={13} style={{color:"#94a3b8"}}/>},{key:"meeting",label:"Meeting",icon:()=><ActIc type="Meeting" size={13} style={{color:"#94a3b8"}}/>},{key:"sms",label:"Text",icon:()=><ActIc type="Text" size={13} style={{color:"#94a3b8"}}/>},{key:"task",label:"Task",icon:()=><Ic name="CheckSquare" size={13} style={{color:"#94a3b8"}}/>}];

function QuickActions({contact,onAction}){const r=useRef(null);const[o,setO]=useDrop(r);const[pos,setPos]=useState({});const doOpen=e=>{e.stopPropagation();if(!o&&r.current){const rect=r.current.getBoundingClientRect();const flipUp=rect.bottom+300>window.innerHeight;if(flipUp){setPos({bottom:window.innerHeight-rect.bottom,right:window.innerWidth-rect.left+4});}else{setPos({top:rect.top,right:window.innerWidth-rect.left+4});}}setO(!o);};const ACT_IC=<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>;return<div ref={r} style={{position:"relative",display:"inline-block"}}><Tip text="Actions" pos="top" disabled={o}><button className={"aicon"+(o?" aicon-x-open":"")} onClick={doOpen}>{o?<Ic name="X" size={13}/>:<Ic name="Activity" size={13}/>}</button></Tip>{o&&<div style={{position:"fixed",...pos,background:"#fff",borderRadius:10,boxShadow:"0 12px 32px rgba(0,0,0,.15), 0 0 0 1px rgba(90,82,224,.08)",filter:"drop-shadow(0 6px 10px rgba(0,0,0,.18))",zIndex:200,width:130,overflow:"hidden"}} onClick={e=>e.stopPropagation()}><div style={{background:"#5a52e0",padding:"10px 14px",display:"flex",alignItems:"center",gap:8,flexShrink:0}}>{ACT_IC}<span style={{fontSize:11,fontWeight:700,color:"#fff",letterSpacing:".3px",textTransform:"uppercase"}}>Actions</span></div><div style={{padding:"0"}}>{QUICK_ACTS.map((a,idx)=><React.Fragment key={a.key}><div style={{display:"flex",alignItems:"center",gap:8,padding:"10px 14px",cursor:"pointer",fontSize:12,fontWeight:400,color:TXT,transition:"all .15s"}} onMouseEnter={e=>{e.currentTarget.style.background="#f5f3ff";e.currentTarget.style.fontWeight="600";}} onMouseLeave={e=>{e.currentTarget.style.background="";e.currentTarget.style.fontWeight="400";}} onClick={()=>{onAction(contact,a.key);setO(false);}}>{a.icon()}{a.label}</div>{idx<QUICK_ACTS.length-1&&<div style={{height:1,background:"#e8eaef"}}/>}</React.Fragment>)}</div></div>}</div>;}

function PplSubmenu({pplRef,peopleMenuRef,sortedPeople,selPeople,togglePerson,onSelectAll,STAR_IC,CHKSVG2}){
const wrapRef=useRef(null);const allSel=selPeople.length===sortedPeople.length;const GRP_IC=<svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" style={{display:"block"}}><path d="M16 11c1.66 0 2.99-1.34 2.99-3S17.66 5 16 5c-1.66 0-3 1.34-3 3s1.34 3 3 3zm-8 0c1.66 0 2.99-1.34 2.99-3S9.66 5 8 5C6.34 5 5 6.34 5 8s1.34 3 3 3zm0 2c-2.33 0-7 1.17-7 3.5V19h14v-2.5c0-2.33-4.67-3.5-7-3.5zm8 0c-.29 0-.62.02-.97.05 1.16.84 1.97 1.97 1.97 3.45V19h6v-2.5c0-2.33-4.67-3.5-7-3.5z"/></svg>;
return<div ref={wrapRef} style={{position:"absolute",top:"100%",left:0,right:0,marginTop:0,overflow:"hidden",padding:"0 20px 24px 20px",zIndex:1001,display:"flex",justifyContent:"center"}}><div ref={peopleMenuRef} style={{background:"#fff",border:"1px solid #d4d4e8",borderRadius:"0 0 6px 6px",boxShadow:"0 10px 24px rgba(0,0,0,.18), -3px 4px 12px rgba(0,0,0,.07), 3px 4px 12px rgba(0,0,0,.07)",minWidth:220,overflow:"hidden",display:"flex",flexDirection:"column"}}><div style={{maxHeight:216,overflowY:"auto"}}>{sortedPeople.map((p,pi,arr)=>{const checked=selPeople.includes(p.id);const isPri=p.role==="Primary";return<div key={p.id} style={{display:"flex",alignItems:"center",gap:8,padding:"0 12px",height:36,cursor:"pointer",fontSize:12,transition:"background .1s",borderBottom:pi<arr.length-1?"1px solid #e8eaef":"none"}} onClick={()=>togglePerson(p.id)} onMouseEnter={e=>{e.currentTarget.style.background="#f5f3ff";}} onMouseLeave={e=>{e.currentTarget.style.background="";}}><div style={{width:15,height:15,borderRadius:3,border:"1.5px solid #cbd5e1",display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0,background:"#fff"}}>{checked&&CHKSVG2}</div>{isPri?STAR_IC:<Ic name="Link" size={12} style={{color:"#b0b8c4"}}/>}<span style={{color:checked?TXTNAME:TXT,fontWeight:checked?600:400}}>{p.name||"Unnamed"}</span></div>;})}</div><div style={{borderTop:"1px solid #e2e8f0",background:"#eef1f6",borderRadius:"0 0 6px 6px",display:"flex",alignItems:"center",padding:"0 12px",height:36,cursor:"pointer",fontSize:11,fontWeight:600,color:"#94a3b8",transition:"color .15s",flexShrink:0}} onClick={onSelectAll} onMouseEnter={e=>{e.currentTarget.style.color="#5a52e0";}} onMouseLeave={e=>{e.currentTarget.style.color="#94a3b8";}}><div style={{width:15,flexShrink:0,marginRight:8}}/>{GRP_IC}<span style={{marginLeft:8}}>{allSel?"Remove All":"Select All"}</span></div></div></div>;}

// Per-chip overflow detector. Measures whether the name/email span actually
// overflows its 1/3-column cell, and disables the Tip when text fits cleanly.
// For CRM contact chips the tooltip always shows the email (since the name is
// the visible label); for guest-email chips the tooltip is shown only when
// the email is truncated (otherwise the visible text duplicates it).
function InviteeChip({inv,idx,onRemove,lastRow,BC}){
  const nameRef=React.useRef(null);
  const[over,setOver]=React.useState(false);
  React.useLayoutEffect(()=>{const el=nameRef.current;if(el)setOver(el.scrollWidth>el.clientWidth+1);},[inv.name,inv.email]);
  const row=Math.floor(idx/3);
  const showRight=(idx+1)%3!==0;
  const showBottom=row<lastRow;
  const isContact=inv.source==="contact";
  const tipText=inv.email||inv.name||"";
  const tipDisabled=(!isContact)&&(!over)||(!tipText);
  return<div style={{display:"flex",alignItems:"center",gap:4,padding:"6px 10px",borderRight:showRight?"1px solid #d4d4e8":"none",borderBottom:showBottom?"1px solid #d4d4e8":"none",minWidth:0,cursor:"pointer"}} onClick={onRemove} onMouseEnter={e=>{const x=e.currentTarget.querySelector('.inv-x');if(x){x.style.color="#ef4444";x.style.opacity=1;}}} onMouseLeave={e=>{const x=e.currentTarget.querySelector('.inv-x');if(x){x.style.color="#b0b8c4";x.style.opacity=0;}}}>
    <Tip text={tipText} pos="top" delay={500} portal disabled={tipDisabled} wrapStyle={{flex:1,minWidth:0,overflow:"hidden"}}>
      <span ref={nameRef} style={{display:"block",overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap",fontSize:11,fontWeight:600,color:"#a0a8b8"}}>{inv.name||inv.email}</span>
    </Tip>
    <span className="inv-x" style={{display:"inline-flex",color:"#b0b8c4",transition:"color .15s, opacity .15s",flexShrink:0,opacity:0}}>
      <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
    </span>
  </div>;
}

const fileTypeColor=(name)=>{const ext=(name||"").split(".").pop().toLowerCase();if(ext==="pdf")return"#ef4444";if(["doc","docx","rtf"].includes(ext))return"#3b82f6";if(["xls","xlsx","csv"].includes(ext))return"#10b981";if(["ppt","pptx"].includes(ext))return"#f97316";if(["jpg","jpeg","png","gif","webp","svg","bmp","heic"].includes(ext))return"#8b5cf6";return"#b0b8c4";};
function AttachmentChip({att,idx,onRemove,lastRow,fmtBytes}){
  const nameRef=React.useRef(null);
  const[over,setOver]=React.useState(false);
  React.useLayoutEffect(()=>{const el=nameRef.current;if(el)setOver(el.scrollWidth>el.clientWidth+1);},[att.name]);
  const row=Math.floor(idx/3);
  const showRight=(idx+1)%3!==0;
  const showBottom=row<lastRow;
  const tipText=att.name+" — "+fmtBytes(att.size);
  const iconColor=fileTypeColor(att.name);
  return<div style={{display:"flex",alignItems:"center",gap:4,padding:"6px 10px",borderRight:showRight?"1px solid #d4d4e8":"none",borderBottom:showBottom?"1px solid #d4d4e8":"none",minWidth:0,cursor:"pointer"}} onClick={onRemove} onMouseEnter={e=>{const x=e.currentTarget.querySelector('.att-x');if(x){x.style.color="#ef4444";x.style.opacity=1;}}} onMouseLeave={e=>{const x=e.currentTarget.querySelector('.att-x');if(x){x.style.color="#b0b8c4";x.style.opacity=0;}}}>
    <svg width="14" height="16" viewBox="0 0 28 32" style={{flexShrink:0,display:"block"}}><path d="M4 1 L18 1 L24 7 L24 31 L4 31 Z" fill="#fff" stroke="#94a3b8" strokeWidth="1.5" strokeLinejoin="round"/><path d="M18 1 L18 7 L24 7" fill="#e8eaef" stroke="#94a3b8" strokeWidth="1.5" strokeLinejoin="round"/><rect x="4" y="19" width="20" height="9" fill={iconColor}/></svg>
    <Tip text={tipText} pos="top" delay={500} portal disabled={!over} wrapStyle={{flex:1,minWidth:0,overflow:"hidden"}}>
      <span ref={nameRef} style={{display:"block",overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap",fontSize:11,fontWeight:600,color:"#94a3b8"}}>{att.name}</span>
    </Tip>
    <span className="att-x" style={{display:"inline-flex",color:"#b0b8c4",transition:"color .15s, opacity .15s",flexShrink:0,opacity:0}}>
      <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
    </span>
  </div>;
}

// ── Activity Modal (Call / Tour / Meeting / Text / Task) ────
function ActivityModalShared({contact,action,onClose,onLog,existing,defaultTab,prefillSubject,prefillMessage,zIndex,onRequestFollowUp,behindOverlay}){const C=AM_C;const SP=AM_SP;const Z=zIndex||1000;const mkIc=name=><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">{name==="check"&&<polyline points="20 6 9 17 4 12" strokeWidth="2.2"/>}{name==="cal"&&<><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></>}{name==="nope"&&<><circle cx="12" cy="12" r="10"/><line x1="4.93" y1="4.93" x2="19.07" y2="19.07"/></>}{name==="send"&&<><line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/></>}{name==="msg"&&<path d="M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h14a2 2 0 012 2z"/>}{name==="plus"&&<><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></>}</svg>;
const CFGS={call:{label:"Call",headerIc:<ActIc type="Call" size={22} style={{color:AM_IC_CLR}}/>,tabs:[["Connected","Connected","check"],["Voicemail","Voicemail","msg"],["Scheduled","Scheduled","cal"]],fields:["date","time","subject","message"],save:"SAVE"},tour:{label:"Tour",headerIc:<ActIc type="Tour" size={22} style={{color:AM_IC_CLR}}/>,tabs:[["Scheduled","Schedule","cal"],["Toured","Toured","check"]],fields:["date","time","message","listings"],save:"SAVE"},meeting:{label:"Meeting",headerIc:<ActIc type="Meeting" size={26} style={{color:AM_IC_CLR}}/>,tabs:[["Scheduled","Scheduled","cal"],["Attended","Attended","check"],["Cancelled","Cancelled","nope"]],fields:["date","time","location","duration","invitees","subject","message","attachments"],save:"SAVE"},sms:{label:"Text",headerIc:<ActIc type="Text" size={22} style={{color:AM_IC_CLR}}/>,tabs:[["Sent","Sent","send"],["Received","Received","msg"],["Scheduled","Scheduled","cal"]],fields:["date","time","subject","message"],save:"SEND"},task:{label:"Task",headerIc:<Ic name="CheckSquare" size={22} style={{color:AM_IC_CLR}}/>,tabs:[["New","New Task","plus"],["Completed","Completed","check"]],fields:["taskname","date","time","subject","message"],save:"SAVE"}};
const cfg=CFGS[action];if(!cfg)return null;
const hasMulti=contact.people&&contact.people.length>1;
const sortedPeople=React.useMemo(()=>{if(!hasMulti)return[];const pri=contact.people.filter(p=>p.role==="Primary");const rest=contact.people.filter(p=>p.role!=="Primary").sort((a,b)=>(a.name||"").localeCompare(b.name||""));return[...pri,...rest];},[contact]);
const[selPeople,setSelPeople]=useState(()=>{if(!hasMulti)return[];const pri=contact.people.find(p=>p.role==="Primary");return pri?[pri.id]:contact.people.length?[contact.people[0].id]:[];});
const[pplOpen,setPplOpen]=useState(false);const pplRef=useRef(null);const peopleMenuRef=useRef(null);const subLeftRef=useRef(18);
useEffect(()=>{const h=e=>{if(pplRef.current&&!pplRef.current.contains(e.target)&&peopleMenuRef.current&&!peopleMenuRef.current.contains(e.target))setPplOpen(false);};document.addEventListener("mousedown",h);return()=>document.removeEventListener("mousedown",h);},[]);
const togglePerson=(pid)=>{setSelPeople(prev=>{if(prev.includes(pid)){if(prev.length<=1)return prev;return prev.filter(id=>id!==pid);}return[...prev,pid];});};
const displayName=(()=>{if(!hasMulti)return contact.name;const first=sortedPeople.find(p=>selPeople.includes(p.id));if(!first)return contact.name;const extra=selPeople.length-1;return extra>0?first.name+" +"+extra:first.name;})();
const logNames=(()=>{if(!hasMulti)return contact.name;return sortedPeople.filter(p=>selPeople.includes(p.id)).map(p=>p.name).join(", ")||contact.name;})();
const STAR_IC=<svg width="12" height="12" viewBox="0 0 24 24" fill="#F4BD58" stroke="none" style={{flexShrink:0}}><path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"/></svg>;
const CHKSVG2=<svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="#5a52e0" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12"/></svg>;
// Extract HH:MM from an existing activity's dt timestamp (e.g. "2026-05-01T14:30:00").
const exTm=(existing&&existing.dt&&existing.dt.includes("T"))?existing.dt.split("T")[1].slice(0,5):"";
const nw0=new Date();const nowT=String(nw0.getHours()).padStart(2,"0")+":"+String(nw0.getMinutes()).padStart(2,"0");
const nowD=new Date().toISOString().slice(0,10);
// Tab defaults to existing.sub when editing, otherwise defaultTab if
// provided (e.g. "Scheduled" when opened as a follow-up scheduling), else
// the config's first tab.
const[tab,setTab]=useState(existing?existing.sub:(defaultTab||cfg.tabs[0][0]));
// Visible date/time. When editing with the dual-dt pattern below, these get
// swapped between the scheduled and actual sets as the user changes tabs.
// For a fresh scheduled-follow-up modal (defaultTab="Scheduled" w/ no
// existing record), default date to today (most scheduled events are for
// today or the near future) but leave TIME blank so the user explicitly
// picks. The time picker auto-scrolls to "now" when opened so the user
// has a reference point without committing to a default they didn't choose.
const isSchedNew=!existing&&defaultTab==="Scheduled";
const[dt,setDt]=useState(existing?(existing.d||nowD):nowD);
const[tm,setTm]=useState(existing?(exTm||nowT):(isSchedNew?"":nowT));
const[ms,setMs]=useState(existing?(existing.m||""):(prefillMessage||""));
const[ls,setLs]=useState(existing?(existing.l||""):"");
const[subj,setSubj]=useState(existing?(existing.subject||""):(prefillSubject||""));
const[taskName,setTaskName]=useState("");
const[loc,setLoc]=useState(existing?(existing.location||""):"");
const[dur,setDur]=useState(existing?(existing.duration||30):30);
const[durOpen,setDurOpen]=useState(false);
const[durHover,setDurHover]=useState(false);
const durRef=useRef(null);
useEffect(()=>{const h=e=>{if(durRef.current&&!durRef.current.contains(e.target))setDurOpen(false);};document.addEventListener("mousedown",h);return()=>document.removeEventListener("mousedown",h);},[]);
const DUR_OPTS=[15,30,45,60,90,120,150,180];
const fmtDur=(m)=>m<60?m+" min":(m%60===0?(m/60)+" hr":Math.floor(m/60)+" hr "+(m%60)+" min");
const[invitees,setInvitees]=useState(existing&&existing.invitees?existing.invitees:[]);
const[inviteeInput,setInviteeInput]=useState("");
const[inviteeFoc,setInviteeFoc]=useState(false);
const inviteeInputRef=useRef(null);
const[attachments,setAttachments]=useState(existing&&existing.attachments?existing.attachments:[]);
const fileInputRef=useRef(null);
const fmtBytes=(n)=>{if(n<1024)return n+" B";if(n<1024*1024)return Math.round(n/1024)+" KB";return(n/(1024*1024)).toFixed(1)+" MB";};
const isValidEmail=(s)=>/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s.trim());
// Dual date/time mode — when editing an activity that has a "Scheduled" tab,
// keep TWO date/time pairs: the original scheduled time (preserved on the
// Scheduled tab) and the actual completion time (used on outcome tabs like
// Connected/Voicemail/Toured/Sent). Switching tabs ferries the visible
// fields between these refs so each tab keeps its own date/time, while
// notes and subject stay shared across tabs (single running journal).
// Previously the modal kept two separate date/time pairs (scheduled vs.
// actual) and swapped them when toggling tabs. That surprised users — they
// expected the date/time to represent the record itself, not change as a
// side-effect of selecting an outcome tab. Now one record = one date/time;
// the user edits it directly if the actual time differs from scheduled.
const dualDt=false;
// Follow-up row — visible only when logging an outcome (not Scheduled / New
// / Cancelled). Each button saves the current outcome AND signals the parent
// to open a fresh modal of that action type for full follow-up scheduling
// (date/time/notes/etc) — no preset chips, full control.
const showFu=tab!=="Scheduled"&&tab!=="New"&&tab!=="Cancelled";
const FU_TYPES=[["email","Email"],["call","Call"],["tour","Tour"],["meeting","Meeting"],["sms","Text"],["task","Task"]];
const fuTypeIcon=(k)=>{
  if(k==="tour")return<ActIc type="Tour" size={16}/>;
  if(k==="email")return<ActIc type="Email" size={14}/>;
  const t=k==="call"?"Call":k==="sms"?"Text":k==="task"?"Task":"Meeting";
  return<ActIc type={t} size={14} strokeWidth={2.9}/>;
};
const schedRef=useRef(existing?{d:existing.d||nowD,t:exTm||nowT}:(isSchedNew?{d:"",t:""}:{d:nowD,t:nowT}));
const actualRef=useRef({d:nowD,t:nowT});
// Per-tab caches for subject/message. Prefill (e.g. an incoming SMS body
// from the Dashboard Inbox) belongs to the tab it was opened on; other
// tabs start empty. Switching back restores whatever the agent had
// typed there. Initialised below from the initial tab's prefill.
const subjPerTabRef=useRef({});
const msPerTabRef=useRef({});
if(prefillSubject&&!subjPerTabRef.current.__seeded){subjPerTabRef.current[defaultTab||cfg.tabs[0][0]]=prefillSubject;subjPerTabRef.current.__seeded=true;}
if(prefillMessage&&!msPerTabRef.current.__seeded){msPerTabRef.current[defaultTab||cfg.tabs[0][0]]=prefillMessage;msPerTabRef.current.__seeded=true;}
const setTabSwap=(newTab)=>{
  if(newTab===tab)return setTab(newTab);
  // Save the agent's current subject/message into the OUTGOING tab so
  // they survive a round-trip back to it. Then load the INCOMING tab's
  // cached value (which is the prefill on the first visit to the
  // prefilled tab, "" everywhere else).
  if(!existing){
    subjPerTabRef.current[tab]=subj;
    msPerTabRef.current[tab]=ms;
    setSubj(subjPerTabRef.current[newTab]||"");
    setMs(msPerTabRef.current[newTab]||"");
  }
  if(!dualDt){setTab(newTab);return;}
  // Save current visible dt/tm into the ref for the OUTGOING tab.
  if(tab==="Scheduled")schedRef.current={d:dt,t:tm};
  else actualRef.current={d:dt,t:tm};
  // Load dt/tm from the ref for the INCOMING tab.
  const next=newTab==="Scheduled"?schedRef.current:actualRef.current;
  setDt(next.d);setTm(next.t);
  setTab(newTab);
};
const[calOpen,setCalOpen]=useState(false);const[timeOpen,setTimeOpen]=useState(false);const[lsFoc,setLsFoc]=useState(false);const calRef=useRef(null);const timeRef=useRef(null);
useEffect(()=>{const h=e=>{if(calRef.current&&!calRef.current.contains(e.target))setCalOpen(false);if(timeRef.current&&!timeRef.current.contains(e.target))setTimeOpen(false);};document.addEventListener("mousedown",h);return()=>document.removeEventListener("mousedown",h);},[]);
const parsedDate=dt?new Date(dt+"T00:00:00"):new Date();const[calMonth,setCalMonth]=useState(parsedDate.getMonth());const[calYear,setCalYear]=useState(parsedDate.getFullYear());const dim=new Date(calYear,calMonth+1,0).getDate();const fd=new Date(calYear,calMonth,1).getDay();
const fmtDCal=d=>{if(!d)return"";const p=d.split("-");return p[1]+"/"+p[2]+"/"+p[0].slice(-2);};const fmtT=t=>{if(!t)return"";const[h,m]=t.split(":");const hr=parseInt(h);const ap=hr>=12?"PM":"AM";const h12=hr===0?12:hr>12?hr-12:hr;return String(h12).padStart(2,"0")+":"+m+" "+ap;};
const calDays=[];for(let i=0;i<fd;i++)calDays.push(null);for(let i=1;i<=dim;i++)calDays.push(i);
const prevM=()=>{if(calMonth===0){setCalMonth(11);setCalYear(calYear-1);}else setCalMonth(calMonth-1);};const nextM=()=>{if(calMonth===11){setCalMonth(0);setCalYear(calYear+1);}else setCalMonth(calMonth+1);};const selD=d=>{const v=calYear+"-"+String(calMonth+1).padStart(2,"0")+"-"+String(d).padStart(2,"0");setDt(v);setDtText(fmtDCal(v));setCalOpen(false);};
const sd=dt?parseInt(dt.split("-")[2]):null;const sm=dt?parseInt(dt.split("-")[1])-1:null;const sy=dt?parseInt(dt.split("-")[0]):null;
const MN=["January","February","March","April","May","June","July","August","September","October","November","December"];const DN=["Su","Mo","Tu","We","Th","Fr","Sa"];
const hrs=[];for(let h=0;h<24;h++)for(let m=0;m<60;m+=15)hrs.push(String(h).padStart(2,"0")+":"+String(m).padStart(2,"0"));
// Typed text mirrors of dt/tm. Lets the user type "5/2/26" or "2:30pm" instead
// of being forced into the picker. The picker still opens on focus so users
// who don't realize the field is typeable get the same UX as before.
const[dtText,setDtText]=useState(dt?fmtDCal(dt):"");
const[tmText,setTmText]=useState(tm?fmtT(tm):"");
const dtFocRef=useRef(false);const tmFocRef=useRef(false);
const[tmHover,setTmHover]=useState(false);
useEffect(()=>{if(!dtFocRef.current)setDtText(dt?fmtDCal(dt):"");},[dt]);
useEffect(()=>{if(!tmFocRef.current)setTmText(tm?fmtT(tm):"");},[tm]);
const parseDateText=(s)=>{if(!s)return null;s=s.trim();const mt=s.match(/^(\d{1,2})[\/\-\.](\d{1,2})(?:[\/\-\.](\d{2,4}))?$/);if(!mt)return null;const mo=parseInt(mt[1]);const da=parseInt(mt[2]);let yr=mt[3]?parseInt(mt[3]):new Date().getFullYear();if(yr<100)yr+=2000;if(mo<1||mo>12||da<1||da>31)return null;const dimC=new Date(yr,mo,0).getDate();if(da>dimC)return null;return yr+"-"+String(mo).padStart(2,"0")+"-"+String(da).padStart(2,"0");};
const parseTimeText=(s)=>{if(!s)return null;s=s.trim().toLowerCase().replace(/\s+/g,"");let ap=null;if(s.endsWith("am")){ap="am";s=s.slice(0,-2);}else if(s.endsWith("pm")){ap="pm";s=s.slice(0,-2);}else if(s.endsWith("a")){ap="am";s=s.slice(0,-1);}else if(s.endsWith("p")){ap="pm";s=s.slice(0,-1);}let h,m;if(s.includes(":")){const parts=s.split(":");h=parseInt(parts[0]);m=parseInt(parts[1]||"0");}else if(s.length<=2){h=parseInt(s);m=0;}else if(s.length===3){h=parseInt(s.slice(0,1));m=parseInt(s.slice(1));}else if(s.length===4){h=parseInt(s.slice(0,2));m=parseInt(s.slice(2));}else return null;if(isNaN(h)||isNaN(m))return null;if(ap==="pm"&&h<12)h+=12;if(ap==="am"&&h===12)h=0;if(ap==null&&h<8)h+=12;/* bare "2" → 2pm in business context */if(h<0||h>23||m<0||m>59)return null;return String(h).padStart(2,"0")+":"+String(m).padStart(2,"0");};
const commitDtText=()=>{dtFocRef.current=false;const p=parseDateText(dtText);if(p){setDt(p);const pp=p.split("-");setCalMonth(parseInt(pp[1])-1);setCalYear(parseInt(pp[0]));setDtText(fmtDCal(p));}else if(dt){setDtText(fmtDCal(dt));}else{setDtText("");}};
const commitTmText=()=>{tmFocRef.current=false;const p=parseTimeText(tmText);if(p){setTm(p);setTmText(fmtT(p));}else if(tm){setTmText(fmtT(tm));}else{setTmText("");}};
const I2={width:"100%",padding:"9px 12px",borderRadius:6,border:"1px solid #d4d4e8",fontSize:13,outline:"none",color:"#555",background:"#fff",fontFamily:"'Open Sans',sans-serif"};const L={fontSize:11,fontWeight:600,color:"#94a3b8",marginBottom:8,display:"block",letterSpacing:".5px",textTransform:"uppercase"};const hasF=f2=>cfg.fields.includes(f2);
const doSave=()=>{const actType=cfg.label;const msgText=ms.trim()||(taskName.trim()?taskName.trim():"Activity logged");const pid=hasMulti&&selPeople.length===1?selPeople[0]:null;/* Parse the visible typed text one final time before saving — onBlur->setDt is async, so reading dt here would be stale if the user clicked Save without first blurring the input. */const parsedD=parseDateText(dtText);const parsedT=parseTimeText(tmText);const dStr=parsedD||dt||new Date().toISOString().slice(0,10);const tStr=(hasF("time")&&(parsedT||tm))?(parsedT||tm):(()=>{const n=new Date();return String(n.getHours()).padStart(2,"0")+":"+String(n.getMinutes()).padStart(2,"0");})();/* Append save-time seconds so two activities logged in the same minute have distinct dt for sort tie-breaking. */const sec=String(new Date().getSeconds()).padStart(2,"0");const dtStr=dStr+"T"+tStr+":"+sec;
// Reuse existing.id when editing so the parent's logActivity replaces in
// place; otherwise mint a new uid for a brand-new activity record.
const recId=existing?existing.id:uid();
const rec={id:recId,cid:contact.id,personId:pid,n:logNames,d:dStr,dt:dtStr,t:actType,sub:tab,status:deriveActivityStatus(tab),l:ls.trim(),subject:subj.trim(),m:msgText};if(hasF("location"))rec.location=loc.trim();if(hasF("duration"))rec.duration=dur;if(hasF("invitees"))rec.invitees=invitees;if(hasF("attachments"))rec.attachments=attachments;onLog(rec);onClose();};
// Open a follow-up modal stacked above the current one — does NOT save the
// current outcome. The agent finishes the follow-up first, then returns to
// this modal to add notes / outcome / etc and clicks Save when ready.
const requestFollowUp=(followUpKey)=>{if(onRequestFollowUp)onRequestFollowUp(followUpKey,subj.trim());};
const BC="#5a52e0";
return<div style={{position:"fixed",inset:0,background:"rgba(0,0,0,.35)",display:"flex",alignItems:"flex-start",justifyContent:"center",zIndex:Z,padding:24,paddingTop:"max(16px, calc(50vh - 320px))"}} onClick={onClose}><div style={{position:"relative",borderRadius:12,width:"100%",maxWidth:480,boxShadow:"0 20px 60px rgba(0,0,0,.2)",border:"1px solid #d4d4e8",display:"flex",flexDirection:"column",maxHeight:"90vh",overflow:"hidden"}} onClick={e=>e.stopPropagation()}>{behindOverlay&&<div style={{position:"absolute",inset:0,background:"rgba(0,0,0,.55)",zIndex:50,pointerEvents:"none",borderRadius:12}}/>}
<div style={{background:BC,padding:"16px 18px",display:"flex",alignItems:"center",flexShrink:0,position:"relative",WebkitFontSmoothing:"antialiased"}}><div style={{display:"flex",alignItems:"center",gap:8}}><ActIc type={cfg.label} size={16} style={{color:"#fff"}}/><span style={{fontSize:12,fontWeight:700,color:"#fff",letterSpacing:".3px",textTransform:"uppercase"}}>{cfg.label}</span></div>{hasMulti?<><div style={{position:"absolute",left:0,right:0,display:"flex",justifyContent:"center",pointerEvents:"none"}}><div ref={pplRef} style={{pointerEvents:"auto"}}><div onClick={()=>setPplOpen(!pplOpen)} style={{display:"flex",alignItems:"center",gap:4,cursor:"pointer",padding:"2px 8px",borderRadius:4,transition:"all .15s"}}><span style={{fontSize:12,fontWeight:600,color:pplOpen?"#fff":"rgba(255,255,255,.7)",transition:"color .15s"}}>{displayName}</span><Ic name="ChevronDown" size={11} style={{color:pplOpen?"rgba(255,255,255,.9)":"rgba(255,255,255,.5)",transform:pplOpen?"rotate(180deg)":"",transition:"all .15s"}}/></div></div></div>{pplOpen&&<PplSubmenu pplRef={pplRef} peopleMenuRef={peopleMenuRef} sortedPeople={sortedPeople} selPeople={selPeople} togglePerson={togglePerson} onSelectAll={()=>{const allSel=selPeople.length===sortedPeople.length;if(allSel){const pri=sortedPeople.find(p=>p.role==="Primary");setSelPeople(pri?[pri.id]:[sortedPeople[0].id]);}else{setSelPeople(sortedPeople.map(p=>p.id));}setPplOpen(false);}} STAR_IC={STAR_IC} CHKSVG2={CHKSVG2}/>}</>:<span style={{position:"absolute",left:0,right:0,textAlign:"center",fontSize:12,fontWeight:600,color:"rgba(255,255,255,.85)",pointerEvents:"none"}}>{contact.name}</span>}<div style={{marginLeft:"auto",cursor:"pointer",color:"rgba(255,255,255,.85)",display:"flex",borderRadius:4,padding:2,transition:"all .15s"}} onMouseEnter={e=>{e.currentTarget.style.color="#fff";e.currentTarget.style.background="rgba(255,255,255,.15)";}} onMouseLeave={e=>{e.currentTarget.style.color="rgba(255,255,255,.85)";e.currentTarget.style.background="transparent";}} onClick={onClose}><Ic name="X" size={15}/></div></div>
<div style={{display:"flex",flexShrink:0,borderBottom:"1px solid #b0b8c4"}}>{cfg.tabs.map((t,idx)=>{const a=tab===t[0];return<div key={t[0]} onClick={()=>setTabSwap(t[0])} style={{flex:1,display:"flex",alignItems:"center",justifyContent:"center",padding:"13px 8px",cursor:"pointer",fontSize:9.5,fontWeight:a?700:600,color:a?BC:TXTSUB,background:a?"#ede9fe":"#eceef2",letterSpacing:".3px",textTransform:"uppercase",transition:"all .15s",borderRight:idx<cfg.tabs.length-1?"1px solid #b0b8c4":"none",gap:6}} onMouseEnter={e=>{if(!a)e.currentTarget.style.background="#e2e5eb";}} onMouseLeave={e=>{if(!a)e.currentTarget.style.background="#eceef2";}}>{mkIc(t[2])}<span>{t[1]}</span></div>;})}</div>
<div style={{flex:"1 1 auto",overflow:"auto",padding:SP,background:"#fafbfc"}}>
{hasF("taskname")&&<div style={{marginBottom:SP}}><label style={L}>Task Name</label><input style={I2} value={taskName} onChange={e=>setTaskName(e.target.value)} placeholder="Enter task name..."/></div>}
{(hasF("date")||hasF("time"))&&<div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:14,marginBottom:SP,position:"relative"}}>
{hasF("date")&&<div ref={calRef} style={{position:"relative"}}><label style={L}>Date</label><div style={{position:"relative"}} onMouseEnter={e=>{const ic=e.currentTarget.querySelector('.am-ci');if(ic)ic.style.color=BC;}} onMouseLeave={e=>{const ic=e.currentTarget.querySelector('.am-ci');if(ic)ic.style.color="#94a3b8";}}><div className="am-ci" onClick={e=>{const inp=e.currentTarget.parentElement.querySelector('input');if(inp)inp.focus();}} style={{position:"absolute",left:10,top:0,bottom:0,display:"flex",alignItems:"center",cursor:"pointer",color:"#94a3b8",transition:"color .15s",zIndex:1}}><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg></div><input style={{...I2,paddingLeft:34,cursor:"text"}} value={dtText} placeholder="MM/DD/YY" onChange={e=>setDtText(e.target.value)} onFocus={e=>{dtFocRef.current=true;setCalOpen(true);setTimeOpen(false);e.target.select();}} onBlur={commitDtText} onKeyDown={e=>{if(e.key==="Enter"){commitDtText();setCalOpen(false);e.target.blur();}else if(e.key==="Escape"){setCalOpen(false);e.target.blur();}}}/></div>
{calOpen&&<div style={{position:"absolute",top:"100%",left:0,right:0,marginTop:4,background:"#fff",border:"1px solid #ccc",borderRadius:8,boxShadow:"0 8px 24px rgba(0,0,0,.15)",zIndex:1000,overflow:"hidden"}}><div style={{background:BC,padding:"8px 10px",display:"flex",alignItems:"center",justifyContent:"space-between"}}><div onClick={prevM} style={{cursor:"pointer",color:"#fff",display:"flex",padding:2}}><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><polyline points="15 18 9 12 15 6"/></svg></div><span style={{fontSize:12,fontWeight:700,color:"#fff"}}>{MN[calMonth]} {calYear}</span><div onClick={nextM} style={{cursor:"pointer",color:"#fff",display:"flex",padding:2}}><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><polyline points="9 18 15 12 9 6"/></svg></div></div><div style={{display:"grid",gridTemplateColumns:"repeat(7,1fr)",background:"#f0f0f0",borderBottom:"1px solid #e5e5e5"}}>{DN.map(d=><div key={d} style={{padding:"6px 0",textAlign:"center",fontSize:9.5,fontWeight:700,color:"#888",textTransform:"uppercase"}}>{d}</div>)}</div><div style={{display:"grid",gridTemplateColumns:"repeat(7,1fr)",gridAutoRows:"28px",padding:"4px"}}>{calDays.map((d,i)=>{if(!d)return<div key={"e"+i} style={{width:28,height:28,margin:"0 auto"}}/>;const isT=d===new Date().getDate()&&calMonth===new Date().getMonth()&&calYear===new Date().getFullYear();const isS=d===sd&&calMonth===sm&&calYear===sy;return<div key={i} onClick={()=>selD(d)} style={{width:28,height:28,margin:"0 auto",display:"flex",alignItems:"center",justifyContent:"center",fontSize:12,fontWeight:isS?700:isT?600:400,color:isS?"#fff":isT?BC:"#555",background:isS?BC:"transparent",borderRadius:4,cursor:"pointer",transition:"all .1s"}} onMouseEnter={e=>{if(!isS)e.currentTarget.style.background="#eee";}} onMouseLeave={e=>{if(!isS)e.currentTarget.style.background="transparent";}}>{d}</div>;})}</div></div>}</div>}
{hasF("time")&&<div ref={timeRef} style={{position:"relative"}}><label style={L}>Time</label><div style={{position:"relative"}} onMouseEnter={e=>{setTmHover(true);const ic=e.currentTarget.querySelector('.am-ti');if(ic)ic.style.color=BC;}} onMouseLeave={e=>{setTmHover(false);const ic=e.currentTarget.querySelector('.am-ti');if(ic)ic.style.color="#94a3b8";}}><div className="am-ti" onClick={e=>{const inp=e.currentTarget.parentElement.querySelector('input');if(inp)inp.focus();}} style={{position:"absolute",left:10,top:0,bottom:0,display:"flex",alignItems:"center",cursor:"pointer",color:"#94a3b8",transition:"color .15s",zIndex:1}}><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg></div><input style={{...I2,paddingLeft:34,paddingRight:30,cursor:"text",borderRadius:timeOpen?"6px 6px 0 0":6}} value={tmText} placeholder="HH:MM AM/PM" onChange={e=>setTmText(e.target.value)} onFocus={e=>{tmFocRef.current=true;setTimeOpen(true);setCalOpen(false);e.target.select();}} onBlur={commitTmText} onKeyDown={e=>{if(e.key==="Enter"){commitTmText();setTimeOpen(false);e.target.blur();}else if(e.key==="Escape"){setTimeOpen(false);e.target.blur();}}}/><svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="#94a3b8" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{position:"absolute",right:10,top:"50%",marginTop:-5,opacity:(tmHover||timeOpen)?1:0,transform:timeOpen?"rotate(180deg)":"none",transformOrigin:"center",transition:"opacity .15s, transform .15s",pointerEvents:"none"}}><polyline points="6 9 12 15 18 9"/></svg></div>
{timeOpen&&(()=>{const filtered=hrs.filter(h=>h!==tm);
  // Auto-scroll target: when date is today, scroll to NEXT 15-min interval
  // (round up — saves the user scrolling past times that already passed).
  // For future dates, scroll to 9:00 AM as a sensible business default.
  const isToday=(()=>{const t=new Date();const todayStr=t.getFullYear()+"-"+String(t.getMonth()+1).padStart(2,"0")+"-"+String(t.getDate()).padStart(2,"0");return dt===todayStr;})();
  const targetTime=(()=>{
    if(tm){
      // Round tm DOWN to the nearest 15-min slot — tm may be a non-15-min
      // time (e.g., "13:49" when default-initialized to "now") and the
      // picker only contains 15-min intervals.
      const[h,m]=tm.split(":");
      const m15=Math.floor(parseInt(m||"0")/15)*15;
      return h+":"+String(m15).padStart(2,"0");
    }
    if(isToday){
      const now=new Date();
      const next=Math.ceil((now.getMinutes()+1)/15)*15;
      let h=now.getHours(),m=next;
      if(m>=60){m=0;h=(h+1)%24;}
      return String(h).padStart(2,"0")+":"+String(m).padStart(2,"0");
    }
    return "08:00";
  })();
  const targetIdx=(()=>{const idx=filtered.indexOf(targetTime);return idx>=0?idx:0;})();
  // Scroll to the target row using its actual measured offsetTop (avoids
  // brittle row-height math). RAF + setTimeout both fire after paint so
  // the children are laid out by the time we scroll.
  const scrollerRef=(el)=>{if(!el)return;setTimeout(()=>{const target=el.children&&el.children[targetIdx];if(target){el.scrollTop=target.offsetTop;}},0);};
  // Build a busy-slot set for the chosen date so the picker can render
  // conflicting times in a muted style with an indicator.
  const busySlots=(()=>{
    const set=new Set();
    if(!dt||typeof window.__velocityGetConflicts!=="function")return set;
    const exId=existing?existing.id:null;
    filtered.forEach(slot=>{
      const cs=window.__velocityGetConflicts(dt,slot,15,exId);
      if(cs.length)set.add(slot);
    });
    return set;
  })();
  return<div style={{position:"absolute",top:"100%",left:0,right:0,background:"#fff",border:"1px solid #d4d4e8",borderTop:"none",borderRadius:"0 0 6px 6px",boxShadow:"0 8px 16px rgba(0,0,0,.08)",zIndex:1000,overflow:"hidden",display:"flex",flexDirection:"column"}}><div ref={scrollerRef} className="tp-scroll" style={{maxHeight:224,overflowY:"auto"}}>{filtered.map(h=>{const hr=parseInt(h.split(":")[0]);const mn=h.split(":")[1];const ap=hr>=12?"PM":"AM";const h12=hr===0?12:hr>12?hr-12:hr;const lb=String(h12).padStart(2,"0")+":"+mn+" "+ap;const busy=busySlots.has(h);return<div key={h} onClick={()=>{setTm(h);setTmText(fmtT(h));setTimeOpen(false);}} style={{padding:"7px 14px 7px 34px",fontSize:12,color:busy?"#b0b8c4":"#555",cursor:"pointer",transition:"background .15s",display:"flex",alignItems:"center",position:"relative"}} onMouseEnter={e=>{e.currentTarget.style.background="#f5f3ff";}} onMouseLeave={e=>{e.currentTarget.style.background="transparent";}}>{busy&&<span style={{position:"absolute",left:14,top:"50%",marginTop:-3,width:6,height:6,marginRight:8,borderRadius:"50%",background:"#f59e0b",display:"inline-block"}}/>}<span>{lb}</span></div>;})}</div></div>;})()}</div>}
{(()=>{
  // Inline conflict indicator: when both date + time are set, look up
  // any planned activities (across all contacts) that overlap this slot.
  // Surfaces only when conflicts exist — silent when slot is free.
  if(!dt||!tm)return null;
  if(typeof window.__velocityGetConflicts!=="function")return null;
  const defaultDur=cfg.label==="Meeting"?30:cfg.label==="Tour"?45:cfg.label==="Call"?15:30;
  const effDur=hasF("duration")?dur:defaultDur;
  const cs=window.__velocityGetConflicts(dt,tm,effDur,existing?existing.id:null);
  if(!cs.length)return null;
  // Float the conflict alert OVER the fields below (Subject / Message)
  // instead of pushing them down. Anchored under the Date/Time grid via
  // the parent's position:relative; uses elevated zIndex + shadow to
  // signal it's overlay content.
  return<div style={{position:"absolute",top:"calc(100% - 16px)",left:0,right:0,zIndex:20,padding:"8px 10px",background:"#fef3c7",border:"1px solid #fcd34d",borderRadius:5,fontSize:11,color:"#78350f",lineHeight:1.4,boxShadow:"0 6px 16px rgba(120,53,15,.15)"}}>
    <div style={{display:"flex",alignItems:"center",gap:6,fontWeight:600,marginBottom:2}}>
      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>
      <span>{cs.length===1?"Time conflict":cs.length+" time conflicts"}</span>
    </div>
    {cs.slice(0,3).map((c,i)=>{const a=c.activity;const isOrphan=!a.cid||a.cid==="__orphan__";const t=a.t||"Event";const subj=a.subject?" — "+a.subject:"";const owner=isOrphan?"Google Calendar":(c.contactName||"Unknown");const open=()=>{if(typeof window.__velocityOpenConflict==="function")window.__velocityOpenConflict(c);};return<div key={i} onClick={open} style={{paddingLeft:18,paddingRight:6,fontSize:10.5,color:"#92400e",cursor:"pointer",display:"flex",alignItems:"center",gap:6,borderRadius:3,padding:"2px 6px 2px 18px"}} onMouseEnter={e=>{e.currentTarget.style.background="rgba(146,64,14,.08)";}} onMouseLeave={e=>{e.currentTarget.style.background="transparent";}}><span style={{flex:1,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>• {t}{subj} with {owner}</span><svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" style={{flexShrink:0,opacity:.7}}><path d="M18 13v6a2 2 0 01-2 2H5a2 2 0 01-2-2V8a2 2 0 012-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg></div>;})}
    {cs.length>3&&<div style={{paddingLeft:18,fontSize:10.5,color:"#92400e",fontStyle:"italic"}}>+ {cs.length-3} more</div>}
  </div>;
})()}
</div>}
{(hasF("location")||hasF("duration"))&&<div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:14,marginBottom:SP}}>
{hasF("location")&&(()=>{const isUrl=/^https?:\/\//i.test(loc.trim())||/(zoom\.us|meet\.google\.com|teams\.microsoft\.com|webex\.com|gotomeeting\.com)/i.test(loc.trim());const handleIconClick=()=>{const v=loc.trim();if(!v)return;if(isUrl){const url=v.startsWith("http")?v:"https://"+v;window.open(url,"_blank","noopener");}else{window.open("https://www.google.com/maps/search/?api=1&query="+encodeURIComponent(v),"_blank","noopener");}};return<div style={{position:"relative"}}><label style={L}>Location</label><div style={{position:"relative"}} onMouseEnter={e=>{const ic=e.currentTarget.querySelector('.am-li');if(ic)ic.style.color=BC;}} onMouseLeave={e=>{const ic=e.currentTarget.querySelector('.am-li');if(ic)ic.style.color="#94a3b8";}}><div className="am-li" style={{position:"absolute",left:10,top:0,bottom:0,display:"flex",alignItems:"center",color:"#94a3b8",transition:"color .15s",cursor:loc.trim()?"pointer":"default",zIndex:1}} onClick={handleIconClick}>{isUrl?<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polygon points="23 7 16 12 23 17 23 7"/><rect x="1" y="5" width="15" height="14" rx="2" ry="2"/></svg>:<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0118 0z"/><circle cx="12" cy="10" r="3"/></svg>}</div><input style={{...I2,paddingLeft:34}} value={loc} onChange={e=>setLoc(e.target.value)} placeholder="Address or Video Link"/></div></div>;})()}
{hasF("duration")&&<div ref={durRef} style={{position:"relative"}}><label style={L}>Duration</label><div style={{...I2,paddingLeft:34,paddingRight:30,cursor:"pointer",display:"flex",alignItems:"center",position:"relative",borderRadius:durOpen?"6px 6px 0 0":6}} onClick={()=>setDurOpen(!durOpen)} onMouseEnter={e=>{setDurHover(true);const ic=e.currentTarget.querySelector('.am-di');if(ic)ic.style.color=BC;}} onMouseLeave={e=>{setDurHover(false);const ic=e.currentTarget.querySelector('.am-di');if(ic)ic.style.color="#94a3b8";}}><div className="am-di" style={{position:"absolute",left:10,top:0,bottom:0,display:"flex",alignItems:"center",pointerEvents:"none",color:"#94a3b8",transition:"color .15s"}}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="10" y1="2" x2="14" y2="2"/><line x1="12" y1="14" x2="15.5" y2="10.5"/><circle cx="12" cy="14" r="8"/></svg></div><span style={{color:"#555",flex:1}}>{fmtDur(dur)}</span><svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="#94a3b8" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{position:"absolute",right:10,opacity:(durHover||durOpen)?1:0,transform:durOpen?"rotate(180deg)":"none",transition:"opacity .15s, transform .15s",pointerEvents:"none"}}><polyline points="6 9 12 15 18 9"/></svg></div>
{durOpen&&(()=>{const filtered=DUR_OPTS.filter(m=>m!==dur);return<div style={{position:"absolute",top:"100%",left:0,right:0,background:"#fff",border:"1px solid #d4d4e8",borderTop:"none",borderRadius:"0 0 6px 6px",boxShadow:"0 8px 16px rgba(0,0,0,.08)",zIndex:1000,overflow:"hidden"}}>{filtered.map((m,idx)=><React.Fragment key={m}><div onClick={()=>{setDur(m);setDurOpen(false);}} style={{padding:"9px 14px 9px 34px",fontSize:12,color:"#555",cursor:"pointer",transition:"background .15s",display:"flex",alignItems:"center"}} onMouseEnter={e=>{e.currentTarget.style.background="#f5f3ff";}} onMouseLeave={e=>{e.currentTarget.style.background="transparent";}}>{fmtDur(m)}</div>{idx<filtered.length-1&&<div style={{height:1,background:"#e8eaef"}}/>}</React.Fragment>)}</div>;})()}</div>}
</div>}
{hasF("subject")&&<div style={{marginBottom:SP}}><label style={L}>Subject</label><input style={I2} value={subj} onChange={e=>setSubj(e.target.value)}/></div>}
{hasF("message")&&<div style={{marginBottom:(hasF("listings")||showFu||hasF("attachments"))?SP:0}}><label style={L}>Message</label><textarea style={{...I2,resize:"none",minHeight:90}} value={ms} onChange={e=>setMs(e.target.value)}/></div>}
{hasF("invitees")&&(()=>{const meetingContacts=hasMulti?sortedPeople.filter(p=>selPeople.includes(p.id)).map(p=>({id:p.id,name:p.name||"Unnamed",email:p.email||"",source:"contact"})):[{id:contact.id,name:contact.name||"Contact",email:contact.email||"",source:"contact"}];const addMeetingContacts=()=>{setInvitees(prev=>{const next=[...prev];meetingContacts.forEach(mc=>{if(mc.email&&!next.some(x=>(x.email||"").toLowerCase()===mc.email.toLowerCase())){next.push(mc);}else if(!mc.email&&!next.some(x=>x.id===mc.id)){next.push(mc);}});return next;});};return<div style={{marginBottom:invitees.length?SP:0}}><div style={{display:"flex",alignItems:"baseline",justifyContent:"space-between",marginBottom:invitees.length?8:0}}><label style={{...L,marginBottom:0}}>Invitees</label><span onClick={addMeetingContacts} style={{fontSize:11,fontWeight:500,color:"#94a3b8",cursor:"pointer",transition:"color .15s",display:"inline-flex",alignItems:"center",gap:4}} onMouseEnter={e=>{e.currentTarget.style.color=BC;}} onMouseLeave={e=>{e.currentTarget.style.color="#94a3b8";}}><span style={{fontSize:17,fontWeight:500,lineHeight:1,display:"inline-flex",alignItems:"center",height:11}}>+</span>Contact</span></div>{invitees.length>0&&(()=>{const N=invitees.length;const totalCells=N+1;const lastRow=Math.floor((totalCells-1)/3);const inputSpan=N===0?3:1;return<div style={{...I2,padding:0,display:"grid",gridTemplateColumns:"repeat(3,1fr)",gridAutoRows:"36px",overflow:"hidden"}}>{invitees.map((inv,i)=><InviteeChip key={i} inv={inv} idx={i} lastRow={lastRow} BC={BC} onRemove={()=>setInvitees(prev=>prev.filter((_,j)=>j!==i))}/>)}{(()=>{const inputIdx=N;const inputCol=inputIdx%3;const valid=isValidEmail(inviteeInput.trim());const inputShowRight=valid&&inputSpan===1&&inputCol!==2;const commit=()=>{const v=inviteeInput.trim();if(!invitees.some(x=>(x.email||"").toLowerCase()===v.toLowerCase())){setInvitees(prev=>[...prev,{name:v,email:v,source:"guest"}]);}setInviteeInput("");if(inviteeInputRef.current)inviteeInputRef.current.blur();};return<div style={{gridColumn:"span "+inputSpan,display:"flex",alignItems:"center",gap:4,padding:"6px 10px",borderRight:inputShowRight?"1px solid #d4d4e8":"none",minWidth:0,position:"relative"}}><input ref={inviteeInputRef} style={{flex:1,minWidth:0,border:"none",outline:"none",fontSize:11,color:"#555",background:"transparent",padding:0,fontFamily:"'Open Sans',sans-serif"}} value={inviteeInput} placeholder={inviteeFoc?"":"Enter Email"} onFocus={()=>setInviteeFoc(true)} onBlur={()=>setInviteeFoc(false)} onChange={e=>setInviteeInput(e.target.value)} onKeyDown={e=>{if(e.key==="Enter"){e.preventDefault();if(valid)commit();}}}/>{valid?<span onClick={commit} style={{cursor:"pointer",display:"inline-flex",color:"#b0b8c4",flexShrink:0,transition:"color .15s"}} onMouseEnter={e=>{e.currentTarget.style.color=BC;}} onMouseLeave={e=>{e.currentTarget.style.color="#b0b8c4";}}><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12"/></svg></span>:null}</div>;})()}</div>;})()}</div>;})()}
{hasF("invitees")&&hasF("attachments")&&invitees.length===0&&<div style={{height:1,background:"#e8eaef",marginTop:12,marginBottom:12}}/>}
{hasF("attachments")&&(()=>{const N=attachments.length;const lastRow=Math.floor(Math.max(0,N-1)/3);return<div style={{marginBottom:(hasF("listings")||showFu)?SP:0}}><div style={{display:"flex",alignItems:"baseline",justifyContent:"space-between",marginBottom:attachments.length?8:0}}><label style={{...L,marginBottom:0}}>Attachments</label><span onClick={()=>fileInputRef.current&&fileInputRef.current.click()} style={{fontSize:11,fontWeight:500,color:"#94a3b8",cursor:"pointer",transition:"color .15s",display:"inline-flex",alignItems:"center",gap:4}} onMouseEnter={e=>{e.currentTarget.style.color=BC;}} onMouseLeave={e=>{e.currentTarget.style.color="#94a3b8";}}><svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>Upload</span></div>{attachments.length>0&&<div style={{...I2,padding:0,display:"grid",gridTemplateColumns:"repeat(3,1fr)",gridAutoRows:"36px",overflow:"hidden"}}>{attachments.map((a,i)=><AttachmentChip key={i} att={a} idx={i} lastRow={lastRow} fmtBytes={fmtBytes} onRemove={()=>setAttachments(prev=>prev.filter((_,j)=>j!==i))}/>)}</div>}<input ref={fileInputRef} type="file" multiple style={{display:"none"}} onChange={e=>{const files=Array.from(e.target.files||[]);if(files.length){setAttachments(prev=>[...prev,...files.map(f=>({name:f.name,size:f.size,type:f.type}))]);}e.target.value="";}}/></div>;})()}
{showFu&&<div style={{marginTop:hasF("message")?0:SP}}>
  <div style={{display:"flex",gap:6}}>
    {FU_TYPES.map(([k,lab])=>{const tipText=k==="email"?"Follow-up Email":k==="call"?"Schedule Call":k==="tour"?"Schedule Tour":k==="meeting"?"Schedule Meeting":k==="sms"?"Follow-up Text":"Follow-up Task";return<Tip key={k} text={tipText} pos="top" portal wrapStyle={{flex:1}}><button onClick={()=>requestFollowUp(k)} style={{padding:"8px 4px",fontSize:11,fontWeight:600,color:"#b0b8c4",background:"#fff",border:"1px solid #d4d4e8",borderRadius:5,cursor:"pointer",display:"inline-flex",alignItems:"center",justifyContent:"center",transition:"all .15s",fontFamily:"'Open Sans',sans-serif",width:"100%"}} onMouseEnter={e=>{e.currentTarget.style.background="#ede9fe";e.currentTarget.style.borderColor="#b0b8c4";e.currentTarget.style.color=BC;}} onMouseLeave={e=>{e.currentTarget.style.background="#fff";e.currentTarget.style.borderColor="#d4d4e8";e.currentTarget.style.color="#b0b8c4";}}>{fuTypeIcon(k)}</button></Tip>;})}
  </div>
</div>}
{hasF("listings")&&<div style={{marginBottom:8}}><label style={L}>Related Listings</label><div style={{display:"flex",alignItems:"center",gap:8,background:"#fff",border:"1px solid #d4d4e8",borderRadius:6,padding:"0 12px"}}><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#94a3b8" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><circle cx="10.5" cy="10.5" r="7"/><line x1="21" y1="21" x2="15.5" y2="15.5"/></svg><input style={{flex:1,border:"none",outline:"none",fontSize:13,padding:"9px 0",color:"#555",background:"transparent"}} placeholder={lsFoc?"":"Address or ID"} value={ls} onChange={e=>setLs(e.target.value)} onFocus={()=>setLsFoc(true)} onBlur={()=>setLsFoc(false)}/></div></div>}
</div>
<div style={{borderTop:"1px solid #d4d4e8",padding:"14px 24px",display:"flex",justifyContent:"center",background:"#e6e9f0",flexShrink:0,borderRadius:"0 0 12px 12px",isolation:"isolate"}}><button onClick={doSave} style={{height:34,padding:"0 28px",fontSize:11,fontWeight:600,letterSpacing:".04em",border:"1px solid #b0b8c4",borderRadius:5,background:"#f8f9fb",color:"#a0a8b8",cursor:"pointer",display:"inline-flex",alignItems:"center",justifyContent:"center",transition:"all .15s",textTransform:"uppercase"}} onMouseEnter={e=>{e.currentTarget.style.background=BC;e.currentTarget.style.color="#fff";e.currentTarget.style.borderColor=BC;}} onMouseLeave={e=>{e.currentTarget.style.background="#f8f9fb";e.currentTarget.style.color="#a0a8b8";e.currentTarget.style.borderColor="#b0b8c4";}}>{cfg.save}</button></div>
</div></div>;}

// ── Email Composer ──────────────────────────────────────────
const ET=[{cmd:"bold",icon:<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M15.6 10.79c.97-.67 1.65-1.77 1.65-2.79 0-2.26-1.75-4-4-4H7v14h7.04c2.09 0 3.71-1.7 3.71-3.79 0-1.47-.84-2.71-2.15-3.42zM10 6.5h3c.83 0 1.5.67 1.5 1.5s-.67 1.5-1.5 1.5h-3v-3zm3.5 9H10v-3h3.5c.83 0 1.5.67 1.5 1.5s-.67 1.5-1.5 1.5z"/></svg>,t:"Bold"},{cmd:"italic",icon:<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M10 4v3h2.21l-3.42 8H6v3h8v-3h-2.21l3.42-8H18V4z"/></svg>,t:"Italic"},{cmd:"underline",icon:<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M12 17c3.31 0 6-2.69 6-6V3h-2.5v8c0 1.93-1.57 3.5-3.5 3.5S8.5 12.93 8.5 11V3H6v8c0 3.31 2.69 6 6 6zm-7 2v2h14v-2H5z"/></svg>,t:"Underline"},{sep:1},{cmd:"justifyLeft",icon:<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M15 15H3v2h12v-2zm0-8H3v2h12V7zM3 13h18v-2H3v2zm0 8h18v-2H3v2zM3 3v2h18V3H3z"/></svg>,t:"Left"},{cmd:"justifyCenter",icon:<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M7 15v2h10v-2H7zm-4 6h18v-2H3v2zm0-8h18v-2H3v2zm4-6v2h10V7H7zM3 3v2h18V3H3z"/></svg>,t:"Center"},{sep:1},{cmd:"insertUnorderedList",icon:<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M4 10.5c-.83 0-1.5.67-1.5 1.5s.67 1.5 1.5 1.5 1.5-.67 1.5-1.5-.67-1.5-1.5-1.5zm0-6c-.83 0-1.5.67-1.5 1.5S3.17 7.5 4 7.5 5.5 6.83 5.5 6 4.83 4.5 4 4.5zm0 12c-.83 0-1.5.68-1.5 1.5s.68 1.5 1.5 1.5 1.5-.68 1.5-1.5-.67-1.5-1.5-1.5zM7 19h14v-2H7v2zm0-6h14v-2H7v2zm0-8v2h14V5H7z"/></svg>,t:"List"},{sep:1},{cmd:"undo",icon:<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M12.5 8c-2.65 0-5.05 1-6.9 2.6L2 7v9h9l-3.62-3.62c1.39-1.16 3.16-1.88 5.12-1.88 3.54 0 6.55 2.31 7.6 5.5l2.37-.78C21.08 11.03 17.15 8 12.5 8z"/></svg>,t:"Undo"},{cmd:"redo",icon:<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M18.4 10.6C16.55 9 14.15 8 11.5 8c-4.65 0-8.58 3.03-9.96 7.22L3.9 16c1.05-3.19 4.05-5.5 7.6-5.5 1.95 0 3.73.72 5.12 1.88L13 16h9V7l-3.6 3.6z"/></svg>,t:"Redo"}];

// Default agent signature — in production this would come from agent profile settings
const AGENT_SIG={name:"Michael Gabriel",title:"Real Estate Salesperson",phone:"917-747-7735",company:"Affinity Real Estate",address:"44 East 74th Street",cityStateZip:"New York, NY 10021"};
function buildSigHtml(sig){if(!sig)return"";return'<br><br><div style="border-top:1px solid #e2e8f0;padding-top:12px;margin-top:8px;font-family:\'Open Sans\',Arial,sans-serif">'+'<div style="font-size:13px;font-weight:700;color:#1e293b">'+sig.name+'</div>'+'<div style="font-size:12px;color:#64748b;margin-top:2px">'+sig.title+'</div>'+'<div style="font-size:12px;color:#5a52e0;margin-top:4px">'+sig.phone+'</div>'+'<div style="font-size:12px;font-weight:600;color:#374151;margin-top:6px">'+sig.company+'</div>'+'<div style="font-size:11px;color:#94a3b8;margin-top:1px">'+sig.address+'</div>'+'<div style="font-size:11px;color:#94a3b8">'+sig.cityStateZip+'</div>'+'</div>';}

function EmailComposer({contact,onClose,onLog,emailUser,replyTo,replySubject,origBody,origIsHtml,origFrom,origDate}){const edRef=useRef(null);const[showCc,setShowCc]=useState(false);const[cc,setCc]=useState("");const[subject,setSubject]=useState(replySubject||"");const[sending,setSending]=useState(false);const[sendErr,setSendErr]=useState(null);const[sigEnabled,setSigEnabled]=useState(true);
// Collapsible "original message" section — visible only when the composer
// was opened as a reply from EmailReader and we have the upstream body.
// Default to expanded so the agent sees context immediately; click chevron
// to fold away when they want a clean canvas.
const[origExpanded,setOrigExpanded]=useState(true);
const hasMulti=contact.people&&contact.people.length>1;
const sortedPeople=React.useMemo(()=>{if(!hasMulti)return[];const pri=contact.people.filter(p=>p.role==="Primary");const rest=contact.people.filter(p=>p.role!=="Primary").sort((a,b)=>(a.name||"").localeCompare(b.name||""));return[...pri,...rest];},[contact]);
const[selPeople,setSelPeople]=useState(()=>{if(!hasMulti)return[];const pri=contact.people.find(p=>p.role==="Primary");return pri?[pri.id]:contact.people.length?[contact.people[0].id]:[];});
const[pplOpen,setPplOpen]=useState(false);const pplRef=useRef(null);const peopleMenuRef=useRef(null);
useEffect(()=>{const h=e=>{if(pplRef.current&&!pplRef.current.contains(e.target)&&peopleMenuRef.current&&!peopleMenuRef.current.contains(e.target))setPplOpen(false);};document.addEventListener("mousedown",h);return()=>document.removeEventListener("mousedown",h);},[]);
const togglePerson=(pid)=>{setSelPeople(prev=>{if(prev.includes(pid)){if(prev.length<=1)return prev;return prev.filter(id=>id!==pid);}return[...prev,pid];});};
const displayName=(()=>{if(!hasMulti)return contact.name;const first=sortedPeople.find(p=>selPeople.includes(p.id));if(!first)return contact.name;const extra=selPeople.length-1;return extra>0?first.name+" +"+extra:first.name;})();
const emailLogNames=(()=>{if(!hasMulti)return contact.name;return sortedPeople.filter(p=>selPeople.includes(p.id)).map(p=>p.name).join(", ")||contact.name;})();
const STAR_IC=<svg width="12" height="12" viewBox="0 0 24 24" fill="#F4BD58" stroke="none" style={{flexShrink:0}}><path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"/></svg>;
const CHKSVG2=<svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="#5a52e0" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12"/></svg>;
const deriveTo=()=>{if(!hasMulti)return contact.email||"";return sortedPeople.filter(p=>selPeople.includes(p.id)).map(p=>p.email).filter(Boolean).join(", ");};
const extractEmails=(raw)=>{if(!raw)return"";const matches=raw.match(/[\w.-]+@[\w.-]+\.\w+/g);return matches?matches.join(", "):raw;};
const[to,setTo]=useState(()=>replyTo?extractEmails(replyTo):(hasMulti?sortedPeople.filter(p=>selPeople.includes(p.id)).map(p=>p.email).filter(Boolean).join(", "):(contact.email||"")));
useEffect(()=>{if(!replyTo)setTo(deriveTo());},[selPeople]);
useEffect(()=>{if(edRef.current&&sigEnabled){edRef.current.innerHTML=buildSigHtml(AGENT_SIG);}},[]);
const exec=cmd=>{document.execCommand(cmd,false,null);edRef.current?.focus();};const fr={display:"flex",alignItems:"center",padding:"0 24px",minHeight:42,borderBottom:"1px solid #eef0f4"};const fl={fontSize:11,fontWeight:600,color:"#94a3b8",width:52,flexShrink:0};const fi={flex:1,border:"none",outline:"none",fontSize:13,color:"#334155",background:"transparent",padding:"8px 0",fontFamily:"'Open Sans',sans-serif"};
const agentDisplayName=AGENT_SIG.name||emailLogNames;
const doSend=async()=>{const bodyHtml=edRef.current?.innerHTML||"";const bodyText=edRef.current?.innerText||"";const msgPreview=subject?(subject+(bodyText?" — "+bodyText.slice(0,80):"")):(bodyText.slice(0,100)||"Email sent");
if(emailUser&&to){setSending(true);setSendErr(null);try{await emailProvider.sendEmail({to,cc,subject,body:bodyHtml,isHtml:true});onClose();}catch(e){console.error("Send failed:",e);setSendErr("Failed to send: "+e.message);setSending(false);}}else{const _now=new Date();const _d=`${_now.getFullYear()}-${String(_now.getMonth()+1).padStart(2,"0")}-${String(_now.getDate()).padStart(2,"0")}`;const _dt=`${_d}T${String(_now.getHours()).padStart(2,"0")}:${String(_now.getMinutes()).padStart(2,"0")}:${String(_now.getSeconds()).padStart(2,"0")}`;onLog({id:uid(),cid:contact.id,personId:null,n:agentDisplayName,d:_d,dt:_dt,t:"Email",sub:"Sent",status:"completed",l:"",subject:subject||"",m:(edRef.current?.innerText||"").slice(0,200)});onClose();}};
return<div style={{position:"fixed",inset:0,background:"rgba(0,0,0,.4)",display:"flex",alignItems:"center",justifyContent:"center",zIndex:1000,padding:24}} onClick={onClose}><div style={{background:"#fff",borderRadius:12,width:"100%",maxWidth:700,height:"min(85vh,680px)",display:"flex",flexDirection:"column",boxShadow:"0 20px 60px rgba(0,0,0,.2)",overflow:"hidden"}} onClick={e=>e.stopPropagation()}>
{/* Brand-purple header — same shape as the EmailReader + contact-form
    modals so all three feel like one family. Title on the left, contact
    name centered, X close on the right. SEND lives in the footer now
    (matches the SAVE button position on NEW CONTACT). */}
<div style={{background:"#5a52e0",padding:"16px 18px",display:"flex",alignItems:"center",flexShrink:0,position:"relative",WebkitFontSmoothing:"antialiased"}}>
<div style={{display:"flex",alignItems:"center",gap:8}}>
<Ic name="Mail" size={16} style={{color:"#fff"}}/>
<span style={{fontSize:12,fontWeight:700,color:"#fff",letterSpacing:".3px",textTransform:"uppercase"}}>{replySubject?"Reply":"New Email"}</span>
</div>
<div style={{position:"absolute",left:0,right:0,display:"flex",alignItems:"center",justifyContent:"center",pointerEvents:"none"}}>
{hasMulti?<div ref={pplRef} style={{display:"inline-flex",position:"relative",pointerEvents:"auto"}}><div onClick={()=>setPplOpen(!pplOpen)} style={{display:"flex",alignItems:"center",gap:6,cursor:"pointer",padding:"4px 10px",borderRadius:6,transition:"all .15s"}}><span style={{fontSize:12,fontWeight:600,color:pplOpen?"#fff":"rgba(255,255,255,.85)",transition:"color .15s"}}>{displayName}</span><Ic name="ChevronDown" size={11} style={{color:pplOpen?"#fff":"rgba(255,255,255,.85)",transform:pplOpen?"rotate(180deg)":"",transition:"all .15s"}}/></div>{pplOpen&&<PplSubmenu pplRef={pplRef} peopleMenuRef={peopleMenuRef} sortedPeople={sortedPeople} selPeople={selPeople} togglePerson={togglePerson} onSelectAll={()=>{const allSel=selPeople.length===sortedPeople.length;if(allSel){const pri=sortedPeople.find(p=>p.role==="Primary");setSelPeople(pri?[pri.id]:[sortedPeople[0].id]);}else{setSelPeople(sortedPeople.map(p=>p.id));}setPplOpen(false);}} STAR_IC={STAR_IC} CHKSVG2={CHKSVG2}/>}</div>:<span style={{fontSize:12,fontWeight:600,color:"rgba(255,255,255,.85)"}}>{contact.name}</span>}
</div>
<div style={{marginLeft:"auto",display:"flex",alignItems:"center",gap:10,position:"relative",zIndex:2}}>
{emailUser&&<span style={{fontSize:10,fontWeight:500,color:"rgba(255,255,255,.75)",display:"flex",alignItems:"center",gap:4,letterSpacing:".04em"}}><span style={{width:6,height:6,borderRadius:"50%",background:"#22c55e",display:"inline-block"}}/>{emailProvider.providerLabel()}</span>}
<div style={{cursor:"pointer",color:"rgba(255,255,255,.85)",display:"flex",borderRadius:4,padding:2,transition:"all .15s"}} onMouseEnter={e=>{e.currentTarget.style.color="#fff";e.currentTarget.style.background="rgba(255,255,255,.15)";}} onMouseLeave={e=>{e.currentTarget.style.color="rgba(255,255,255,.85)";e.currentTarget.style.background="transparent";}} onClick={onClose}><Ic name="X" size={15}/></div>
</div>
</div>
<div style={fr}><span style={fl}>To</span><input style={fi} value={to} onChange={e=>setTo(e.target.value)} placeholder="recipient@email.com"/>{!showCc&&<span style={{fontSize:11,fontWeight:600,color:"#94a3b8",cursor:"pointer",padding:"2px 6px",borderRadius:3}} onClick={()=>setShowCc(true)}>Cc</span>}</div>
{showCc&&<div style={fr}><span style={fl}>Cc</span><input style={fi} value={cc} onChange={e=>setCc(e.target.value)} autoFocus/><span style={{cursor:"pointer",color:"#cbd5e1",display:"flex"}} onClick={()=>{setShowCc(false);setCc("");}}><Ic name="X" size={14}/></span></div>}
<div style={{...fr,borderBottom:"1px solid #e2e8f0"}}><span style={fl}>Subject</span><input style={{...fi,fontWeight:500}} value={subject} onChange={e=>setSubject(e.target.value)}/></div>
<div style={{display:"flex",alignItems:"center",padding:"0 14px",minHeight:44,borderBottom:"1px solid #e8eaef",background:"#f8f9fb",gap:2,flexShrink:0}}>{ET.map((t,i)=>t.sep?<div key={"s"+i} style={{width:1,height:20,background:"#e2e8f0",margin:"0 4px",flexShrink:0}}/>:<button key={t.cmd} title={t.t} onMouseDown={e=>e.preventDefault()} onClick={()=>exec(t.cmd)} style={{width:30,height:30,display:"inline-flex",alignItems:"center",justifyContent:"center",border:"none",background:"transparent",borderRadius:4,cursor:"pointer",color:"#64748b",flexShrink:0}} onMouseEnter={e=>{e.currentTarget.style.background="#eee8ff";e.currentTarget.style.color="#5a52e0";}} onMouseLeave={e=>{e.currentTarget.style.background="transparent";e.currentTarget.style.color="#64748b";}}>{t.icon}</button>)}</div>
<div ref={edRef} contentEditable suppressContentEditableWarning style={{flex:1,padding:"18px 24px",fontSize:13.5,lineHeight:1.7,color:"#334155",outline:"none",overflow:"auto",fontFamily:"'Open Sans',sans-serif",cursor:"text",minHeight:120}}/>
{origBody&&<div style={{borderTop:"1px solid #e2e8f0",flexShrink:0,maxHeight:origExpanded?260:36,transition:"max-height .2s ease",overflow:"hidden",background:"#fafbfd"}}>
<div onClick={()=>setOrigExpanded(p=>!p)} style={{height:36,padding:"0 20px",display:"flex",alignItems:"center",gap:8,cursor:"pointer",userSelect:"none",borderBottom:origExpanded?"1px solid #eef0f4":"none",background:"#fafbfd"}} onMouseEnter={e=>e.currentTarget.style.background="#f1f3f8"} onMouseLeave={e=>e.currentTarget.style.background="#fafbfd"}>
<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="#64748b" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{transform:origExpanded?"none":"rotate(180deg)",transition:"transform .15s",flexShrink:0}}><polyline points="6 9 12 15 18 9"/></svg>
<span style={{fontSize:11,fontWeight:600,color:"#64748b",letterSpacing:".04em",textTransform:"uppercase"}}>Original message</span>
{origFrom&&<span style={{fontSize:11,color:"#94a3b8",marginLeft:6,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>— {origFrom}</span>}
{origDate&&<span style={{fontSize:10,color:"#cbd5e1",marginLeft:"auto",flexShrink:0}}>{(()=>{try{return new Date(origDate).toLocaleString("en-US",{month:"short",day:"numeric",hour:"2-digit",minute:"2-digit"});}catch(e){return origDate;}})()}</span>}
</div>
{origExpanded&&(origIsHtml?<div style={{padding:"12px 24px",fontSize:12.5,lineHeight:1.6,color:"#64748b",overflow:"auto",maxHeight:220,fontFamily:"'Open Sans',sans-serif"}} dangerouslySetInnerHTML={{__html:origBody}}/>:<div style={{padding:"12px 24px",fontSize:12.5,lineHeight:1.6,color:"#64748b",overflow:"auto",maxHeight:220,fontFamily:"'Open Sans',sans-serif",whiteSpace:"pre-wrap"}}>{origBody}</div>)}
</div>}
<div style={{borderTop:"1px solid #e2e8f0",background:"#eef1f6",borderRadius:"0 0 12px 12px",padding:"0 20px",height:60,display:"flex",alignItems:"center",justifyContent:"space-between",flexShrink:0}}>
<div style={{display:"flex",alignItems:"center",gap:10}}>
<span style={{fontSize:11,color:TXTSUB,display:"flex",alignItems:"center",gap:5,cursor:"pointer",padding:"4px 8px",borderRadius:4}} onMouseEnter={e=>{e.currentTarget.style.color="#5a52e0";e.currentTarget.style.background="#eee8ff";}} onMouseLeave={e=>{e.currentTarget.style.color=TXTSUB;e.currentTarget.style.background="";}}><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21.44 11.05l-9.19 9.19a6 6 0 01-8.49-8.49l9.19-9.19a4 4 0 015.66 5.66l-9.2 9.19a2 2 0 01-2.83-2.83l8.49-8.48"/></svg>Attach</span>
<span style={{fontSize:11,color:sigEnabled?"#5a52e0":TXTSUB,display:"flex",alignItems:"center",gap:5,cursor:"pointer",padding:"4px 8px",borderRadius:4,fontWeight:sigEnabled?600:400}} onClick={()=>{setSigEnabled(p=>{const next=!p;if(edRef.current){if(next){if(!edRef.current.innerHTML.includes("border-top:1px solid"))edRef.current.innerHTML=edRef.current.innerHTML+buildSigHtml(AGENT_SIG);}else{const sigDiv=edRef.current.querySelector('div[style*="border-top"]');if(sigDiv){const prevBrs=[];let el=sigDiv.previousSibling;while(el&&el.nodeName==="BR"){prevBrs.push(el);el=el.previousSibling;}prevBrs.forEach(b=>b.remove());sigDiv.remove();}}}return next;});}} onMouseEnter={e=>{if(!sigEnabled){e.currentTarget.style.color="#5a52e0";e.currentTarget.style.background="#eee8ff";}}} onMouseLeave={e=>{if(!sigEnabled){e.currentTarget.style.color=TXTSUB;e.currentTarget.style.background="";}}}><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 20h4L18.5 9.5a2.121 2.121 0 00-3-3L5 17v3"/><path d="M13.5 6.5l3 3"/></svg>Signature</span>
{sendErr&&<span style={{fontSize:11,color:"#ef4444",fontWeight:500}}>{sendErr}</span>}
</div>
<div style={{display:"flex",alignItems:"center",gap:8}}>
<button className="btn-ghost" onClick={onClose} style={{height:32,padding:"0 14px",fontSize:11,letterSpacing:".04em",textTransform:"uppercase",fontWeight:600}}>Discard</button>
<button onClick={doSend} disabled={sending} style={{height:32,padding:"0 22px",borderRadius:6,border:"1px solid "+(sending?"#8b85e8":"#5a52e0"),background:sending?"#8b85e8":"#5a52e0",color:"#fff",fontSize:11,fontWeight:700,cursor:sending?"default":"pointer",fontFamily:"'Open Sans',sans-serif",letterSpacing:".04em",textTransform:"uppercase",display:"inline-flex",alignItems:"center",gap:6,opacity:sending?.7:1,transition:"all .15s"}}><Ic name="Send" size={11} style={{color:"#fff"}}/>{sending?"Sending...":"Send"}</button>
</div>
</div>
</div></div>;}

function EmailReader({email,contact,onClose,onReply,emailUser}){
const[loading,setLoading]=useState(()=>!!email?.msgId);const[fullMsg,setFullMsg]=useState(null);const[error,setError]=useState(null);
useEffect(()=>{
// No msgId → can't fetch a body from the provider (seed items, leads,
// chat). Skip the fetch and let the renderer fall back to email.snippet
// further down. Without this guard we'd sit on a permanent "Loading..."
// state for non-Gmail rows.
if(!email?.msgId){setLoading(false);return;}
let cancelled=false;
(async()=>{try{const data=await emailProvider.readEmail(email.msgId);if(!cancelled)setFullMsg(data);}catch(e){if(!cancelled)setError(e.message);}finally{if(!cancelled)setLoading(false);}})();
return()=>{cancelled=true;};},[email?.msgId]);
// Decode base64url used by Gmail
const b64decode=(data)=>{try{return decodeURIComponent(escape(atob(data.replace(/-/g,"+").replace(/_/g,"/"))));}catch(e){try{return atob(data.replace(/-/g,"+").replace(/_/g,"/"));}catch(e2){return"";}}};
// Parse Gmail vs Graph format
const parsed=React.useMemo(()=>{if(!fullMsg)return null;
// Gmail format
if(fullMsg.payload){const hdrs=fullMsg.payload.headers||[];const get=n=>(hdrs.find(h=>h.name.toLowerCase()===n.toLowerCase())||{}).value||"";
let bodyHtml="",bodyText="";
const extractBody=(part)=>{if(!part)return;
if(part.mimeType==="text/html"&&part.body?.data){bodyHtml=b64decode(part.body.data);}
if(part.mimeType==="text/plain"&&part.body?.data&&!bodyText){bodyText=b64decode(part.body.data);}
if(part.parts)part.parts.forEach(extractBody);};
// Top-level body (simple messages)
if(fullMsg.payload.body?.data&&fullMsg.payload.body.size>0){
const mime=fullMsg.payload.mimeType||"";
if(mime.includes("html"))bodyHtml=b64decode(fullMsg.payload.body.data);
else bodyText=b64decode(fullMsg.payload.body.data);}
// Multipart
if(fullMsg.payload.parts)fullMsg.payload.parts.forEach(extractBody);
return{from:get("From"),to:get("To"),cc:get("Cc"),date:get("Date"),subject:get("Subject"),bodyHtml,bodyText};}
// Graph format
if(fullMsg.body){return{from:fullMsg.from?.emailAddress?((fullMsg.from.emailAddress.name||"")+" <"+fullMsg.from.emailAddress.address+">"):"",
to:(fullMsg.toRecipients||[]).map(r=>(r.emailAddress?.name||"")+" <"+(r.emailAddress?.address||"")+">").join(", "),
cc:(fullMsg.ccRecipients||[]).map(r=>(r.emailAddress?.name||"")+" <"+(r.emailAddress?.address||"")+">").join(", "),
date:fullMsg.receivedDateTime||"",subject:fullMsg.subject||"",
bodyHtml:fullMsg.body.contentType==="html"?fullMsg.body.content:"",
bodyText:fullMsg.body.contentType==="text"?fullMsg.body.content:""};}
return null;},[fullMsg]);
const isSent=email?.sub==="Sent";
const fl={fontSize:11,fontWeight:600,color:"#94a3b8",width:52,flexShrink:0};
const fr={display:"flex",alignItems:"center",padding:"0 24px",minHeight:36,borderBottom:"1px solid #eef0f4"};
// Stub view for items with no msgId (seed/lead/chat): render whatever we
// have on the item itself — sender name as From, snippet as the body —
// so the modal isn't blank when the agent clicks a non-Gmail row.
const stub=!email?.msgId?{
  from:email?.contactName||email?.fromName||email?.from||"",
  to:contact?.email||"",
  cc:"",
  date:email?.dt||email?.d||"",
  subject:email?.subject||"",
  bodyHtml:"",
  bodyText:email?.snippet||email?.preview||email?.m||""
}:null;
const view=parsed||stub;
const bodyContent=view?(view.bodyHtml||view.bodyText||""):"";
const isHtml=view&&!!view.bodyHtml;
// Match contact-form.jsx aesthetic — brand-purple header, uppercase title
// + spaced letters, X close on the right; light card sections in the body
// with #94a3b8 mini-labels; centered REPLY pill on a gray footer bar
// (mirrors the SAVE button position in NEW CONTACT).
return<div style={{position:"fixed",inset:0,background:"rgba(0,0,0,.4)",display:"flex",alignItems:"center",justifyContent:"center",zIndex:1000,padding:24}} onClick={onClose}>
<div style={{background:"#fff",borderRadius:12,width:"100%",maxWidth:700,height:"min(85vh,680px)",display:"flex",flexDirection:"column",boxShadow:"0 20px 60px rgba(0,0,0,.2)",overflow:"hidden"}} onClick={e=>e.stopPropagation()}>
<div style={{background:"#5a52e0",padding:"16px 18px",display:"flex",alignItems:"center",flexShrink:0,position:"relative",WebkitFontSmoothing:"antialiased"}}>
<div style={{display:"flex",alignItems:"center",gap:8}}>
<Ic name="Mail" size={16} style={{color:"#fff"}}/>
<span style={{fontSize:12,fontWeight:700,color:"#fff",letterSpacing:".3px",textTransform:"uppercase"}}>{isSent?"Sent Email":"Email"}</span>
</div>
<div style={{position:"absolute",left:0,right:0,display:"flex",alignItems:"center",justifyContent:"center",pointerEvents:"none"}}><span style={{fontSize:12,fontWeight:600,color:"rgba(255,255,255,.85)",maxWidth:380,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{email?.subject||"(No subject)"}</span></div>
<div style={{marginLeft:"auto",cursor:"pointer",color:"rgba(255,255,255,.85)",display:"flex",borderRadius:4,padding:2,transition:"all .15s",position:"relative",zIndex:2}} onMouseEnter={e=>{e.currentTarget.style.color="#fff";e.currentTarget.style.background="rgba(255,255,255,.15)";}} onMouseLeave={e=>{e.currentTarget.style.color="rgba(255,255,255,.85)";e.currentTarget.style.background="transparent";}} onClick={onClose}><Ic name="X" size={15}/></div>
</div>
{loading?<div style={{flex:1,display:"flex",alignItems:"center",justifyContent:"center",color:"#94a3b8",fontSize:13}}>Loading email...</div>
:error?<div style={{flex:1,display:"flex",alignItems:"center",justifyContent:"center",color:"#ef4444",fontSize:13}}>Error loading email: {error}</div>
:view?<>
<div style={{flexShrink:0,borderBottom:"1px solid #e2e8f0"}}>
<div style={fr}><span style={fl}>From</span><span style={{flex:1,fontSize:12,color:TXT,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{view.from}</span></div>
{view.to&&<div style={fr}><span style={fl}>To</span><span style={{flex:1,fontSize:12,color:TXT,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}} title={view.to}>{view.to}</span></div>}
{view.cc&&<div style={fr}><span style={fl}>Cc</span><span style={{flex:1,fontSize:12,color:TXT,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}} title={view.cc}>{view.cc}</span></div>}
<div style={{...fr,borderBottom:"none"}}><span style={fl}>Date</span><span style={{flex:1,fontSize:12,color:TXTSUB}}>{view.date?new Date(view.date).toLocaleString("en-US",{weekday:"short",year:"numeric",month:"short",day:"numeric",hour:"2-digit",minute:"2-digit"}):""}</span></div>
</div>
{isHtml?<div style={{flex:1,overflow:"auto",padding:"18px 24px",fontSize:13.5,lineHeight:1.7,color:"#334155",fontFamily:"'Open Sans',sans-serif"}} dangerouslySetInnerHTML={{__html:bodyContent}}/>
:<div style={{flex:1,overflow:"auto",padding:"18px 24px",fontSize:13.5,lineHeight:1.7,color:"#334155",fontFamily:"'Open Sans',sans-serif",whiteSpace:"pre-wrap"}}>{bodyContent}</div>}
{emailUser&&onReply&&<div style={{borderTop:"1px solid #e2e8f0",background:"#eef1f6",borderRadius:"0 0 12px 12px",padding:"0 20px",height:60,display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0}}>
<button style={{height:32,padding:"0 22px",borderRadius:6,border:"1px solid #d5d9e2",background:"#fff",fontSize:11,fontWeight:600,color:"#a0a8b8",cursor:"pointer",fontFamily:"'Open Sans',sans-serif",transition:"all .15s",letterSpacing:".04em",textTransform:"uppercase",display:"inline-flex",alignItems:"center",gap:6}} onMouseEnter={e=>{e.currentTarget.style.background="#5a52e0";e.currentTarget.style.color="#fff";e.currentTarget.style.borderColor="#5a52e0";}} onMouseLeave={e=>{e.currentTarget.style.background="#fff";e.currentTarget.style.color="#a0a8b8";e.currentTarget.style.borderColor="#d5d9e2";}} onClick={()=>{const replyTo=isSent?(view?.to||""):(view?.from||email?.from||"");const replySubj=(view?.subject||email?.subject||"");
// Include the original message so EmailComposer can render the
// collapsible "Original message" section. We pass HTML when we
// have it (Gmail/Graph multipart), else the snippet/text body so
// the agent still sees what they're replying to.
const origBody=view?.bodyHtml||view?.bodyText||email?.snippet||email?.preview||"";
const origIsHtml=!!view?.bodyHtml;
const origFrom=view?.from||email?.from||email?.contactName||"";
const origDate=view?.date||email?.dt||email?.d||"";
onReply({to:replyTo,subject:replySubj.startsWith("Re:")?replySubj:"Re: "+replySubj,origBody,origIsHtml,origFrom,origDate});}}><Ic name="CornerUpLeft" size={11}/>REPLY</button>
</div>}
</>
:<div style={{flex:1,display:"flex",alignItems:"center",justifyContent:"center",color:"#94a3b8",fontSize:13}}>No content available</div>}
</div></div>;}

Object.assign(window,{QUICK_ACTS,QuickActions,ActivityModalShared,EmailComposer,EmailReader});
