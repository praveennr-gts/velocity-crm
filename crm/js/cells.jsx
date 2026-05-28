const{useState,useEffect,useRef}=React;

function StatusCell({value,options,onUpdate}){
  const r=useRef(null);const scrollRef=useRef(null);const[o,setO]=useDrop(r);const[flip,setFlip]=useState(false);
  const isEmpty=!value;
  const isInactive=value==="Inactive";
  // "None" is a UI sentinel that represents the empty-status state in the
  // dropdown; it's not a real value. When the user clicks it we write "" to
  // the contact. When the contact's value is already "" we hide the "None"
  // row from the dropdown (you can't pick what's already selected).
  // Otherwise filter out the current value (standard "don't show what's
  // already chosen" pattern).
  const filteredOpts=options.filter(s=>{
    if(s==="None")return !isEmpty; // hide None when already empty
    return s!==value;
  });
  const SW=106;
  const doOpen=e=>{e.stopPropagation();if(!o&&r.current){const rect=r.current.getBoundingClientRect();setFlip(rect.bottom+200>window.innerHeight);}setO(!o);};
  React.useEffect(()=>{if(!o)return;const ROW_H=36;const kh=e=>{if(e.key==="Escape"){setO(false);return;}const ch=e.key.toLowerCase();if(ch.length===1&&ch>="a"&&ch<="z"&&scrollRef.current){const idx=filteredOpts.findIndex(x=>x.toLowerCase().startsWith(ch));if(idx>=0)scrollRef.current.scrollTop=idx*ROW_H;}};document.addEventListener("keydown",kh);return()=>document.removeEventListener("keydown",kh);},[o,filteredOpts]);
  return<div ref={r} style={{position:"relative",width:SW,...(o?DD_WRAP_OPEN:{})}}>
    <div className={"st-cell"+(o?(flip?" st-open-up":" st-open"):"")} onClick={doOpen}>
      {/* Cell render: empty status shows nothing (no dot, no label) — that's
         the "None" presentation in lists. Inactive shows its dot + label but
         in the secondary timestamp-gray (TXTSUB) so it visually recedes when
         scanning a list of contacts. All other statuses use the standard
         text color. */}
      {isEmpty?<span style={{flex:1}}/>:<>
        <SDot status={value} size={12}/>
        <span style={{fontSize:12,color:isInactive?TXTSUB:TXT,flex:1}}>{value}</span>
      </>}
      <span className="arr" style={{color:"#94a3b8"}}><Ic name="ChevronDown" size={12}/></span>
    </div>
    {o&&<div ref={scrollRef} style={{position:"absolute",left:0,right:0,background:"#fff",border:"1px solid #d4d4e8",zIndex:50,maxHeight:288,overflow:"auto",...(flip?{bottom:"100%",borderBottom:"none",borderRadius:"6px 6px 0 0"}:{top:"100%",borderTop:"none",borderRadius:"0 0 6px 6px"})}} onClick={e=>e.stopPropagation()}>
      {filteredOpts.map((s,idx,arr)=>{
        const isNone=s==="None";
        return<React.Fragment key={s}><div style={{display:"flex",alignItems:"center",gap:8,padding:"9px 10px",cursor:"pointer",fontSize:12,color:TXT,transition:"background .15s",whiteSpace:"nowrap"}} onMouseEnter={e=>{e.currentTarget.style.background="#f5f3ff";}} onMouseLeave={e=>{e.currentTarget.style.background="";}} onClick={()=>{onUpdate(isNone?"":s);setO(false);}}>
          {isNone?
            // "None" row: empty 12px dot-sized spacer to keep label aligned
            // with other rows, then a muted "None" label.
            <><span style={{display:"inline-block",width:12,height:12,flexShrink:0}}/><span style={{color:TXTSUB}}>None</span></>
          :
            <><SDot status={s} size={12}/><span style={{color:s==="Inactive"?TXTSUB:TXT}}>{s}</span></>
          }
        </div>{idx<arr.length-1&&<div style={{height:1,background:"#e8eaef"}}/>}</React.Fragment>;
      })}
    </div>}
  </div>;
}

function MultiCell({values,options,onUpdate,manageProps}){const r=useRef(null);const scrollRef=useRef(null);const[o,setO]=useDrop(r);const[flip,setFlip]=useState(false);const[showManage,setShowManage]=useState(false);const[maxH,setMaxH]=useState(256);const doOpen=e=>{e.stopPropagation();if(!o&&r.current){const rect=r.current.getBoundingClientRect();const spaceBelow=window.innerHeight-rect.bottom;const spaceAbove=rect.top;const footH=manageProps?35:0;const doFlip=spaceBelow<200&&spaceAbove>spaceBelow;setFlip(doFlip);setMaxH(Math.min(256,(doFlip?spaceAbove:spaceBelow)-footH-10));}setO(!o);};
React.useEffect(()=>{if(!o)return;const ROW_H=36;const kh=e=>{if(e.key==="Escape"){setO(false);return;}const ch=e.key.toLowerCase();if(ch.length===1&&ch>="a"&&ch<="z"&&scrollRef.current){const idx=options.findIndex(x=>x.toLowerCase().startsWith(ch));if(idx>=0)scrollRef.current.scrollTop=idx*ROW_H;}};document.addEventListener("keydown",kh);return()=>document.removeEventListener("keydown",kh);},[o,options]);
const foot=manageProps&&<DdManageFooter label="Manage" flip={flip} alignCheck onClick={()=>{setO(false);setShowManage(true);}}/>;return<div ref={r} style={{position:"relative",width:130,...(o?DD_WRAP_OPEN:{})}}><div className={"st-cell"+(o?(flip?" st-open-up":" st-open"):"")} onClick={doOpen}>{/* Empty values render as a blank space (no dash placeholder) for visual
   consistency with the Source column and the new "None" status treatment.
   The cell stays clickable via the wrapper, no need for a visible cue. */}
{values.length>0?<span style={{fontSize:12,color:TXT,flex:1,overflow:"hidden",minWidth:0}}><FmtMulti items={values}/></span>:<span style={{flex:1}}/>}<span className="arr" style={{color:"#94a3b8"}}><Ic name="ChevronDown" size={12}/></span></div>{o&&<div style={{position:"absolute",left:0,right:0,background:"#fff",border:"1px solid #d4d4e8",display:"flex",flexDirection:"column",zIndex:50,...(flip?{bottom:"100%",borderBottom:"none",borderRadius:"6px 6px 0 0"}:{top:"100%",borderTop:"none",borderRadius:"0 0 6px 6px"})}} onClick={e=>e.stopPropagation()}>{flip&&foot}<div ref={scrollRef} style={{overflowY:"auto",maxHeight:maxH}}>{options.map((x,idx)=><React.Fragment key={x}><div style={{display:"flex",alignItems:"center",gap:8,padding:"9px 10px",cursor:"pointer",fontSize:12,transition:"background .15s"}} onMouseEnter={e=>{e.currentTarget.style.background="#f5f3ff";}} onMouseLeave={e=>{e.currentTarget.style.background="";}} onClick={()=>onUpdate(values.includes(x)?values.filter(v=>v!==x):[...values,x])}><div style={{width:14,height:14,borderRadius:3,border:values.includes(x)?"1.5px solid #a5b4fc":"1.5px solid #cbd5e1",display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0,background:"#fff"}}>{values.includes(x)&&CHKSVG}</div><span style={{flex:1,color:values.includes(x)?TXTNAME:TXT,fontWeight:values.includes(x)?600:400}}>{x}</span></div>{idx<options.length-1&&<div style={{height:1,background:"#e8eaef"}}/>}</React.Fragment>)}</div>{!flip&&foot}</div>}{showManage&&manageProps&&<ManageListModal open={true} onClose={()=>setShowManage(false)} title={manageProps.title} items={manageProps.items} onAdd={manageProps.onAdd} onRename={manageProps.onRename} onDelete={manageProps.onDelete} contacts={manageProps.contacts} contactKey={manageProps.contactKey} icon={manageProps.icon}/>}</div>;}

function SourceCell({value,options,onUpdate,manageProps}){const r=useRef(null);const scrollRef=useRef(null);const[o,setO]=useDrop(r);const[flip,setFlip]=useState(false);const[showManage,setShowManage]=useState(false);const[maxH,setMaxH]=useState(288);const doOpen=e=>{e.stopPropagation();if(!o&&r.current){const rect=r.current.getBoundingClientRect();const spaceBelow=window.innerHeight-rect.bottom;const spaceAbove=rect.top;const footH=manageProps?35:0;const doFlip=spaceBelow<200&&spaceAbove>spaceBelow;setFlip(doFlip);setMaxH(Math.min(288,(doFlip?spaceAbove:spaceBelow)-footH-10));}setO(!o);};
// Append "None" as the last option so the user can clear a previously-set
// source. Hide it when the value is already empty (you can't pick what's
// already selected). Click handler maps "None" → "" before storing.
const filtered=[...options.filter(s=>s!==value),...(value?["None"]:[])];
const listMaxH=maxH;
React.useEffect(()=>{if(!o)return;const ROW_H=36;const kh=e=>{if(e.key==="Escape"){setO(false);return;}const ch=e.key.toLowerCase();if(ch.length===1&&ch>="a"&&ch<="z"&&scrollRef.current){const idx=filtered.findIndex(x=>x.toLowerCase().startsWith(ch));if(idx>=0)scrollRef.current.scrollTop=idx*ROW_H;}};document.addEventListener("keydown",kh);return()=>document.removeEventListener("keydown",kh);},[o,filtered]);
const foot=manageProps&&<DdManageFooter label="Manage" flip={flip} onClick={()=>{setO(false);setShowManage(true);}}/>;return<div ref={r} style={{position:"relative",width:140,...(o?DD_WRAP_OPEN:{})}}><div className={"st-cell"+(o?(flip?" st-open-up":" st-open"):"")} onClick={doOpen}><span style={{fontSize:12,color:TXT,flex:1,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{value}</span><span className="arr" style={{color:"#94a3b8",flexShrink:0,display:"inline-flex"}}><Ic name="ChevronDown" size={12}/></span></div>{o&&<div style={{position:"absolute",left:0,right:0,background:"#fff",border:"1px solid #d4d4e8",display:"flex",flexDirection:"column",zIndex:50,...(flip?{bottom:"100%",borderBottom:"none",borderRadius:"6px 6px 0 0"}:{top:"100%",borderTop:"none",borderRadius:"0 0 6px 6px"})}} onClick={e=>e.stopPropagation()}>{flip&&foot}<div ref={scrollRef} style={{overflowY:"auto",maxHeight:listMaxH}}>{filtered.map((s,idx)=>{
  const isNone=s==="None";
  return<React.Fragment key={s}>
    <div style={{display:"flex",alignItems:"center",padding:"9px 10px",fontSize:12,cursor:"pointer",transition:"background .15s"}} onMouseEnter={e=>{e.currentTarget.style.background="#f5f3ff";}} onMouseLeave={e=>{e.currentTarget.style.background="";}} onClick={()=>{onUpdate(isNone?"":s);setO(false);}}>
      {/* "None" sentinel renders muted so it visually distinguishes from real
         source options. Click writes "" (empty source) — see Status's "None"
         handling for the matching pattern across the app. */}
      <span style={{color:isNone?TXTSUB:TXT}}>{s}</span>
    </div>
    {idx<filtered.length-1&&<div style={{height:1,background:"#e8eaef"}}/>}
  </React.Fragment>;
})}</div>{!flip&&foot}</div>}{showManage&&manageProps&&<ManageListModal open={true} onClose={()=>setShowManage(false)} title={manageProps.title} items={manageProps.items} onAdd={manageProps.onAdd} onRename={manageProps.onRename} onDelete={manageProps.onDelete} contacts={manageProps.contacts} contactKey={manageProps.contactKey} icon={manageProps.icon}/>}</div>;}

function ConfirmModal({open,onClose,onConfirm,icon,title,itemName,message,destructive,children}){
  React.useEffect(()=>{if(!open)return;const h=e=>{if(e.key==="Escape"){e.stopPropagation();onClose&&onClose();}};document.addEventListener("keydown",h);return()=>document.removeEventListener("keydown",h);},[open,onClose]);
  if(!open)return null;
  const headerBg=destructive?"#ef4444":"#5a52e0";
  const noHover=destructive?"#5a52e0":"#ef4444";const yesHover=destructive?"#ef4444":"#5a52e0";
  return<div style={{position:"fixed",inset:0,zIndex:400,display:"flex",alignItems:"center",justifyContent:"center",background:"rgba(0,0,0,.35)"}} onClick={onClose}>
    <div style={{width:340,background:"#fff",borderRadius:12,boxShadow:"0 20px 60px rgba(0,0,0,.2)"}} onClick={e=>e.stopPropagation()}>
      <div style={{background:headerBg,padding:"12px 16px",display:"flex",alignItems:"center",gap:8,position:"relative",borderRadius:"12px 12px 0 0",WebkitFontSmoothing:"antialiased"}}>
        {icon}
        <span style={{fontSize:13,fontWeight:700,color:"#fff",letterSpacing:".5px",textTransform:"uppercase"}}>{title}</span>
        <div style={{marginLeft:"auto",cursor:"pointer",color:"rgba(255,255,255,.85)",display:"flex",borderRadius:4,padding:2,transition:"all .15s"}} onMouseEnter={e=>{e.currentTarget.style.color="#fff";e.currentTarget.style.background="rgba(255,255,255,.15)";}} onMouseLeave={e=>{e.currentTarget.style.color="rgba(255,255,255,.85)";e.currentTarget.style.background="transparent";}} onClick={onClose}><Ic name="X" size={15}/></div>
      </div>
      <div style={{padding:"28px 20px",textAlign:"center"}}>
        <div style={{fontSize:12,fontWeight:700,color:destructive?"#ef4444":TXTSUB,letterSpacing:".3px",marginBottom:12}}>{itemName}</div>
        {message&&<div style={{fontSize:12,fontWeight:400,color:TXTSUB,lineHeight:1.5}}>{message}</div>}
        {children}
      </div>
      <div style={{borderTop:"1px solid #e2e8f0",background:"#eef1f6",borderRadius:"0 0 12px 12px",padding:"0 20px",height:60,display:"flex",alignItems:"center",justifyContent:"center",gap:10}}>
        <button style={{height:32,width:72,padding:0,borderRadius:6,display:"inline-flex",alignItems:"center",justifyContent:"center",border:"1px solid #d5d9e2",background:"#fff",fontSize:12,fontWeight:600,color:"#a0a8b8",cursor:"pointer",fontFamily:"'Open Sans',sans-serif",transition:"all .15s",textAlign:"center"}} onMouseEnter={e=>{e.currentTarget.style.background=noHover;e.currentTarget.style.color="#fff";e.currentTarget.style.borderColor=noHover;}} onMouseLeave={e=>{e.currentTarget.style.background="#fff";e.currentTarget.style.color=TXT;e.currentTarget.style.borderColor="#d5d9e2";}} onClick={onClose}>No</button>
        <button style={{height:32,width:72,padding:0,borderRadius:6,display:"inline-flex",alignItems:"center",justifyContent:"center",border:"1px solid #d5d9e2",background:"#fff",fontSize:12,fontWeight:600,color:"#a0a8b8",cursor:"pointer",fontFamily:"'Open Sans',sans-serif",transition:"all .15s",textAlign:"center"}} onMouseEnter={e=>{e.currentTarget.style.background=yesHover;e.currentTarget.style.color="#fff";e.currentTarget.style.borderColor=yesHover;}} onMouseLeave={e=>{e.currentTarget.style.background="#fff";e.currentTarget.style.color=TXT;e.currentTarget.style.borderColor="#d5d9e2";}} onClick={onConfirm}>Yes</button>
      </div>
    </div>
  </div>;
}

// ── Delete Contact Modal (individual / secondary / group-primary) ──
function DeleteContactModal({contact,person,onClose,onConfirm}){
  React.useEffect(()=>{const h=e=>{if(e.key==="Escape"){e.stopPropagation();onClose&&onClose();}};document.addEventListener("keydown",h);return()=>document.removeEventListener("keydown",h);},[onClose]);
  const people=(contact&&contact.people)||[];
  const isGroup=people.length>1;
  const mode=!isGroup?"individual":(person&&person.role!=="Primary"?"secondary":"primary");
  const [tab,setTab]=React.useState("delete");
  const initialOthers=(contact&&contact.people||[]).filter(p=>p.role!=="Primary");
  const [newPrimaryId,setNewPrimaryId]=React.useState(initialOthers.length===1?initialOthers[0].id:null);
  const [primaryMenuOpen,setPrimaryMenuOpen]=React.useState(false);
  const primaryMenuRef=React.useRef(null);
  const [alsoDelRemote,setAlsoDelRemote]=React.useState(()=>{try{return localStorage.getItem("alsoDelRemote")==="1";}catch(e){return false;}});
  const toggleAlsoDelRemote=()=>{setAlsoDelRemote(v=>{const n=!v;try{localStorage.setItem("alsoDelRemote",n?"1":"0");}catch(e){}return n;});};
  const providerName=(typeof window!=="undefined"&&window.emailProvider&&window.emailProvider.providerLabel&&window.emailProvider.providerLabel())||"Google";
  const isContactSynced=!!(contact&&(contact.syncId||contact.resourceName));
  const isPersonSynced=!!(person&&person.resourceName);
  const isSynced=mode==="secondary"?isPersonSynced:isContactSynced;
  const showRemoteOpt=isSynced&&(mode==="individual"||mode==="secondary"||(mode==="primary"&&tab==="delete"));
  React.useEffect(()=>{if(!primaryMenuOpen)return;const h=e=>{if(primaryMenuRef.current&&!primaryMenuRef.current.contains(e.target))setPrimaryMenuOpen(false);};document.addEventListener("mousedown",h);return()=>document.removeEventListener("mousedown",h);},[primaryMenuOpen]);
  const primaryName=(people.find(p=>p.role==="Primary")||{}).name||contact?.name||"Contact";
  const itemName=mode==="secondary"?(person?.name||"Contact"):primaryName;
  const others=people.filter(p=>p.role!=="Primary");
  const PERSON_ICON=<svg width="20" height="20" viewBox="0 0 24 24" fill="#fff" stroke="none" style={{flexShrink:0}}><path d="M12 12c2.7 0 4.8-2.1 4.8-4.8S14.7 2.4 12 2.4 7.2 4.5 7.2 7.2 9.3 12 12 12zm0 2.4c-3.2 0-9.6 1.6-9.6 4.8v2.4h19.2v-2.4c0-3.2-6.4-4.8-9.6-4.8z"/></svg>;
  const GRP_ICON=<svg width="20" height="20" viewBox="0 0 24 24" fill="#fff" stroke="none" style={{flexShrink:0}}><path d="M16 11c1.66 0 2.99-1.34 2.99-3S17.66 5 16 5c-1.66 0-3 1.34-3 3s1.34 3 3 3zm-8 0c1.66 0 2.99-1.34 2.99-3S9.66 5 8 5C6.34 5 5 6.34 5 8s1.34 3 3 3zm0 2c-2.33 0-7 1.17-7 3.5V19h14v-2.5c0-2.33-4.67-3.5-7-3.5zm8 0c-.29 0-.62.02-.97.05 1.16.84 1.97 1.97 1.97 3.45V19h6v-2.5c0-2.33-4.67-3.5-7-3.5z"/></svg>;
  const title=mode==="primary"?(tab==="transfer"?"Delete Contact":"Delete Contact Group"):"Delete Contact";
  const icon=mode==="primary"&&tab==="delete"?GRP_ICON:PERSON_ICON;
  const STAR=<svg width="14" height="14" viewBox="0 0 24 24" fill="#F4BD58" stroke="none"><path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"/></svg>;
  const canConfirm=mode!=="primary"||tab==="delete"||(tab==="transfer"&&newPrimaryId);
  const handleConfirm=()=>{
    if(!canConfirm)return;
    const remote=showRemoteOpt&&alsoDelRemote;
    if(mode==="individual")onConfirm({action:"deleteContact",contactId:contact.id,alsoDeleteRemote:remote});
    else if(mode==="secondary")onConfirm({action:"deletePerson",contactId:contact.id,personId:person.id,alsoDeleteRemote:remote,resourceName:person?.resourceName||""});
    else if(tab==="delete")onConfirm({action:"deleteContact",contactId:contact.id,alsoDeleteRemote:remote});
    else onConfirm({action:"transferPrimary",contactId:contact.id,oldPrimaryId:(people.find(p=>p.role==="Primary")||{}).id,newPrimaryId});
  };
  const buttonLabel=mode==="primary"&&tab==="transfer"?"TRANSFER":(mode==="secondary"?"YES":"DELETE");
  return<div style={{position:"fixed",inset:0,zIndex:1200,display:"flex",alignItems:"flex-start",justifyContent:"center",background:"rgba(0,0,0,.35)",paddingTop:"max(16px, calc(50vh - 180px))"}} onClick={onClose}>
    <div style={{width:400,background:"#fff",borderRadius:12,boxShadow:"0 20px 60px rgba(0,0,0,.2)",overflow:"visible"}} onClick={e=>e.stopPropagation()}>
      <div style={{background:"#ef4444",padding:"12px 16px",display:"flex",alignItems:"center",gap:8,borderRadius:"12px 12px 0 0"}}>
        {icon}
        <span style={{fontSize:13,fontWeight:700,color:"#fff",letterSpacing:".5px",textTransform:"uppercase"}}>{title}</span>
        <div style={{marginLeft:"auto",cursor:"pointer",color:"rgba(255,255,255,.85)",display:"flex",borderRadius:4,padding:2}} onMouseEnter={e=>{e.currentTarget.style.color="#fff";e.currentTarget.style.background="rgba(255,255,255,.15)";}} onMouseLeave={e=>{e.currentTarget.style.color="rgba(255,255,255,.85)";e.currentTarget.style.background="transparent";}} onClick={onClose}><Ic name="X" size={15}/></div>
      </div>
      {mode==="primary"&&<div style={{display:"flex",borderBottom:"1px solid #b0b8c4",flexShrink:0}}>{[{key:"delete",label:"Delete Group",icon:<Ic name="Trash" size={13}/>},{key:"transfer",label:"Delete Contact",icon:<Ic name="TabUser" size={13}/>}].map((t,idx,arr)=>{const a=tab===t.key;return<div key={t.key} onClick={()=>setTab(t.key)} style={{flex:1,display:"flex",alignItems:"center",justifyContent:"center",padding:"12px 8px",cursor:"pointer",fontSize:10,fontWeight:a?700:600,color:a?"#ef4444":"#64748b",background:a?"#fef2f2":"#eceef2",letterSpacing:".3px",textTransform:"uppercase",transition:"all .15s",borderRight:idx<arr.length-1?"1px solid #b0b8c4":"none",gap:6,lineHeight:1}} onMouseEnter={e=>{if(!a)e.currentTarget.style.background="#e2e5eb";}} onMouseLeave={e=>{if(!a)e.currentTarget.style.background="#eceef2";}}>{t.icon}{t.label}</div>;})}</div>}
      <div style={{padding:"20px 24px",textAlign:"center"}}>
        <div style={{display:"flex",alignItems:"center",justifyContent:"center",gap:6,marginBottom:12}}>{mode==="primary"&&STAR}<div style={{fontSize:12,fontWeight:700,color:"#ef4444",letterSpacing:".3px"}}>{itemName}</div></div>
        {mode==="individual"&&<><div style={{fontSize:12,color:"#64748b",lineHeight:1.5,marginBottom:10}}>Permanently Delete this Contact?</div><div style={{fontSize:11,color:"#94a3b8",fontStyle:"italic",lineHeight:1.5}}>All Data Related to this Contact will be Removed</div></>}
        {mode==="secondary"&&<div style={{fontSize:12,color:"#64748b",lineHeight:1.5}}>Permanently Delete this Contact from the Group?</div>}
        {mode==="primary"&&tab==="delete"&&<><div style={{fontSize:12,color:"#64748b",lineHeight:1.5,marginBottom:10}}>Permanently Delete this Contact Group?</div><div style={{fontSize:11,color:"#94a3b8",fontStyle:"italic",lineHeight:1.5}}>All Contacts in this Group & Related Data will be Removed</div></>}
        {mode==="primary"&&tab==="transfer"&&(()=>{const sel=others.find(p=>p.id===newPrimaryId);return<><div style={{fontSize:12,color:"#64748b",lineHeight:1.5,marginBottom:16}}>Permanently Delete this Contact from the Group?</div><div style={{textAlign:"left",maxWidth:260,margin:"0 auto"}}>
          <div style={{fontSize:12,color:"#64748b",marginBottom:6,textAlign:"center"}}>Select New Primary Contact for the Group</div>
          <div className="fdd" ref={primaryMenuRef} style={{position:"relative"}}>
            <div className={"ftrig"+(primaryMenuOpen?" open":"")} onClick={()=>setPrimaryMenuOpen(!primaryMenuOpen)} style={{cursor:"pointer"}}>
              <div style={{display:"flex",alignItems:"center",gap:8,overflow:"hidden",flex:1}}>
                {sel?STAR:<Ic name="TabUser" size={13} style={{color:"#94a3b8"}}/>}
                <span style={{fontSize:12,color:sel?TXTNAME:"#94a3b8",whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>{sel?sel.name:"Select"}</span>
              </div>
              <Ic name="ChevronDown" size={13} style={{color:"#94a3b8",flexShrink:0,transform:primaryMenuOpen?"rotate(180deg)":"none",transition:"transform .15s"}}/>
            </div>
            {primaryMenuOpen&&<div className="fmenu">{others.map(p=><div key={p.id} className="fopt" onClick={()=>{setNewPrimaryId(p.id);setPrimaryMenuOpen(false);}} style={{color:newPrimaryId===p.id?"#8b5cf6":TXT,fontWeight:newPrimaryId===p.id?600:400,display:"flex",alignItems:"center",gap:6}}><span style={{display:"inline-flex",alignItems:"center",flexShrink:0,color:"#94a3b8"}}><Ic name="Link" size={12}/></span><span style={{flex:1}}>{p.name||"Unnamed"}</span>{p.role&&p.role!=="Primary"&&<span style={{fontSize:10,fontWeight:600,color:"#94a3b8",flexShrink:0}}>{p.role}</span>}</div>)}</div>}
          </div>
        </div></>;})()}
        {showRemoteOpt&&<div style={{marginTop:18,display:"flex",alignItems:"center",justifyContent:"center",gap:8,cursor:"pointer",userSelect:"none"}} onClick={toggleAlsoDelRemote}>
          <div style={{width:16,height:16,borderRadius:3,border:"1.5px solid #cbd5e1",background:"#fff",display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0}}>
            {alsoDelRemote&&<svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="#ef4444" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12"/></svg>}
          </div>
          <span style={{fontSize:12,color:"#64748b",fontWeight:500}}>Also Delete in {providerName}</span>
        </div>}
      </div>
      <div style={{borderTop:"1px solid #e2e8f0",background:"#eef1f6",borderRadius:"0 0 12px 12px",padding:"0 20px",height:60,display:"flex",alignItems:"center",justifyContent:"center",gap:10}}>
        <button style={{height:32,width:72,padding:0,borderRadius:6,display:"inline-flex",alignItems:"center",justifyContent:"center",border:"1px solid #d5d9e2",background:"#fff",fontSize:12,fontWeight:600,color:"#a0a8b8",cursor:"pointer",fontFamily:"'Open Sans',sans-serif",transition:"all .15s"}} onMouseEnter={e=>{e.currentTarget.style.background="#5a52e0";e.currentTarget.style.color="#fff";e.currentTarget.style.borderColor="#5a52e0";}} onMouseLeave={e=>{e.currentTarget.style.background="#fff";e.currentTarget.style.color=TXT;e.currentTarget.style.borderColor="#d5d9e2";}} onClick={onClose}>No</button>
        <button disabled={!canConfirm} style={{height:32,width:72,padding:0,borderRadius:6,display:"inline-flex",alignItems:"center",justifyContent:"center",border:"1px solid "+(canConfirm?"#d5d9e2":"#eceef3"),background:"#fff",fontSize:12,fontWeight:600,color:canConfirm?TXT:"#cbd5e1",cursor:canConfirm?"pointer":"not-allowed",fontFamily:"'Open Sans',sans-serif",transition:"all .15s"}} onMouseEnter={e=>{if(!canConfirm)return;const danger=tab!=="transfer"||mode!=="primary";e.currentTarget.style.background=danger?"#ef4444":"#5a52e0";e.currentTarget.style.color="#fff";e.currentTarget.style.borderColor=danger?"#ef4444":"#5a52e0";}} onMouseLeave={e=>{e.currentTarget.style.background="#fff";e.currentTarget.style.color=canConfirm?TXT:"#cbd5e1";e.currentTarget.style.borderColor=canConfirm?"#d5d9e2":"#eceef3";}} onClick={handleConfirm}>Yes</button>
      </div>
    </div>
  </div>;
}

Object.assign(window,{DeleteContactModal,ConfirmModal});

function TwoColModal({open,onClose,title,icon,contactName,allItems,assigned,onToggle,onAddNew,onDelete,singularLabel,searchPlaceholder,newPlaceholder,batchMode,onBulkApply,onBulkReplace,zIndex:zIndexProp}){
  const[search,setSearch]=useState("");const[newVal,setNewVal]=useState("");const[sFoc,setSFoc]=useState(false);const[nFoc,setNFoc]=useState(false);
  const[delTarget,setDelTarget]=useState(null);
  const[localAssigned,setLocalAssigned]=useState([]);
  const[confirmAction,setConfirmAction]=useState(null);
  const addRef=useRef(null);
  useEffect(()=>{if(!open){setSearch("");setNewVal("");setSFoc(false);setNFoc(false);setDelTarget(null);setLocalAssigned([]);setConfirmAction(null);}});
  if(!open)return null;
  const curAssigned=batchMode?localAssigned:assigned;
  const handleToggle=batchMode?(g=>setLocalAssigned(p=>p.includes(g)?p.filter(x=>x!==g):[...p,g])):onToggle;
  const available=allItems.filter(g=>!curAssigned.includes(g));
  const filtered=search?available.filter(g=>g.toLowerCase().includes(search.toLowerCase())):available;
  const doAdd=()=>{const v=newVal.trim();if(!v)return;onAddNew(v);if(batchMode&&!localAssigned.includes(v))setLocalAssigned(p=>[...p,v]);setNewVal("");setNFoc(false);if(addRef.current){const inp=addRef.current.querySelector('input');if(inp)inp.blur();}};
  const ROW_H=41;const LIST_H=ROW_H*10;const SBG=5;const LP=14;
  const BC="#d5d9e2";const P=22;
  const CHEAD={fontSize:11,fontWeight:600,color:TXTSUB,textTransform:"uppercase",letterSpacing:".5px"};
  const INPUT_S={width:"100%",padding:"7px 10px",border:`1px solid ${BC}`,borderRadius:5,fontSize:12,fontWeight:400,outline:"none",color:"#334155",fontFamily:"'Open Sans',sans-serif",boxSizing:"border-box"};
  const IC_CLR="#818cf8";
  const SEARCH_IC=sFoc?null:<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke={IC_CLR} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{position:"absolute",left:8,top:"50%",transform:"translateY(-50%)",pointerEvents:"none"}}><circle cx="10.5" cy="10.5" r="7"/><line x1="21" y1="21" x2="15.5" y2="15.5"/></svg>;
  const PLUS_IC=(nFoc||newVal)?null:<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke={IC_CLR} strokeWidth="2" strokeLinecap="round" style={{position:"absolute",left:8,top:"50%",transform:"translateY(-50%)",pointerEvents:"none"}}><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>;
  const SLASHCIRCLE=<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><circle cx="12" cy="12" r="10"/><line x1="4.93" y1="4.93" x2="19.07" y2="19.07"/></svg>;
  const ADDPLUS=<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>;
  const showAddCancel=nFoc||newVal;
  const IW=30;
  const ADD_ICN_S=(active)=>({display:"inline-flex",alignItems:"center",justifyContent:"center",width:IW,cursor:active?"pointer":"default",color:active?"#b0b8c8":"#d4d4e8",transition:"color .12s",flexShrink:0});
  const cancelAdd=()=>{setNewVal("");setNFoc(false);if(addRef.current){const inp=addRef.current.querySelector('input');if(inp)inp.blur();}};
  const TRASH_IC=<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d="M4 7h16M10 11v6M14 11v6M5 7l1 12a2 2 0 002 2h8a2 2 0 002-2l1-12M9 7V4a1 1 0 011-1h4a1 1 0 011 1v3"/></svg>;
  const ARROW=<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/></svg>;
  const XSVG=<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>;
  const itemBase={display:"flex",alignItems:"center",gap:8,padding:`12px ${LP}px`,background:"#fff",cursor:"pointer",transition:"all .15s",fontSize:12,color:"#a0a8b8",boxShadow:`inset 0 -1px 0 ${BC}, inset 1px 0 0 ${BC}, inset -1px 0 0 ${BC}`};
  const itemFirst={boxShadow:`inset 0 -1px 0 ${BC}, inset 1px 0 0 ${BC}, inset -1px 0 0 ${BC}, inset 0 1px 0 ${BC}`,borderRadius:"6px 6px 0 0"};
  const itemLast={borderRadius:"0 0 6px 6px"};
  const itemOnly={boxShadow:`inset 0 -1px 0 ${BC}, inset 1px 0 0 ${BC}, inset -1px 0 0 ${BC}, inset 0 1px 0 ${BC}`,borderRadius:6};
  const itemStyle=(i,len)=>{if(len===1)return itemOnly;if(i===0)return itemFirst;if(i===len-1)return itemLast;return {};};
  return<div style={{position:"fixed",inset:0,zIndex:zIndexProp||300,display:"flex",alignItems:"center",justifyContent:"center",background:"rgba(0,0,0,.35)"}} onClick={onClose}>
    <div style={{width:580,background:"#fff",borderRadius:12,boxShadow:"0 20px 60px rgba(0,0,0,.2)",display:"flex",flexDirection:"column",overflow:"hidden"}} onClick={e=>e.stopPropagation()}>
      <div style={{background:"#5a52e0",padding:"16px 18px",display:"flex",alignItems:"center",flexShrink:0,position:"relative",WebkitFontSmoothing:"antialiased"}}>
        <div style={{display:"flex",alignItems:"center",gap:8}}>
          {icon}
          <span style={{fontSize:12,fontWeight:700,color:"#fff",letterSpacing:".3px",textTransform:"uppercase"}}>{title}</span>
        </div>
        <span style={{position:"absolute",left:0,right:0,textAlign:"center",fontSize:12,fontWeight:600,color:"rgba(255,255,255,.85)",pointerEvents:"none"}}>{contactName}</span>
        <div style={{marginLeft:"auto",cursor:"pointer",color:"rgba(255,255,255,.85)",display:"flex",borderRadius:4,padding:2,transition:"all .15s"}} onMouseEnter={e=>{e.currentTarget.style.color="#fff";e.currentTarget.style.background="rgba(255,255,255,.15)";}} onMouseLeave={e=>{e.currentTarget.style.color="rgba(255,255,255,.85)";e.currentTarget.style.background="transparent";}} onClick={onClose}><Ic name="X" size={15}/></div>
      </div>
      <div style={{display:"flex"}}>
        <div style={{flex:1,background:"#eceef2",padding:12,borderBottom:`1px solid ${BC}`}}>
          <div style={{position:"relative"}}>{SEARCH_IC}<input style={{...INPUT_S,paddingLeft:sFoc?10:26,paddingRight:search?26:8}} placeholder={sFoc?"":"Search"} value={search} onChange={e=>setSearch(e.target.value)} onFocus={()=>setSFoc(true)} onBlur={()=>setSFoc(false)}/>{search&&<span style={{position:"absolute",right:8,top:"50%",transform:"translateY(-50%)",cursor:"pointer",color:"#c0c8d4",display:"inline-flex",transition:"color .15s"}} onMouseEnter={e=>{e.currentTarget.style.color="#ef4444";}} onMouseLeave={e=>{e.currentTarget.style.color="#c0c8d4";}} onMouseDown={e=>{e.preventDefault();setSearch("");setSFoc(false);const inp=e.currentTarget.parentElement.querySelector('input');if(inp)inp.blur();}}><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg></span>}</div>
        </div>
        <div style={{width:1,background:BC,flexShrink:0}}/>
        <div style={{flex:1,background:"#eceef2",padding:12,borderBottom:`1px solid ${BC}`}}>
          <div ref={addRef} style={{position:"relative"}}>{PLUS_IC}
            <div style={{display:"flex",height:32,background:"#fff",borderRadius:5,overflow:"hidden",border:`1px solid ${BC}`,transition:"border-color .3s"}}>
              {showAddCancel&&<span style={{...ADD_ICN_S(true),cursor:"pointer"}} onMouseDown={e=>e.preventDefault()} onMouseEnter={e=>{e.currentTarget.style.color="#5a52e0";}} onMouseLeave={e=>{e.currentTarget.style.color="#b0b8c8";}} onClick={()=>{cancelAdd();}}>{SLASHCIRCLE}</span>}
              <input style={{flex:1,border:"none",outline:"none",fontSize:12,padding:showAddCancel?"0 4px":"0 10px",paddingLeft:(!nFoc&&!newVal)?26:showAddCancel?4:10,background:"#fff",color:"#334155",fontFamily:"'Open Sans',sans-serif",minWidth:0}} value={newVal} onChange={e=>setNewVal(e.target.value)} onKeyDown={e=>{if(e.key==="Enter")doAdd();if(e.key==="Escape"){cancelAdd();}}} onFocus={()=>setNFoc(true)} onBlur={()=>{if(!newVal)setNFoc(false);}} placeholder={nFoc?"":newPlaceholder||"New"}/>
              {newVal.trim()&&<span style={{...ADD_ICN_S(true),cursor:"pointer"}} onMouseDown={e=>e.preventDefault()} onMouseEnter={e=>{e.currentTarget.style.color="#5a52e0";}} onMouseLeave={e=>{e.currentTarget.style.color="#b0b8c8";}} onClick={doAdd}>{ADDPLUS}</span>}
            </div>
          </div>
        </div>
      </div>
      <div style={{display:"flex"}}>
        <div style={{flex:1,display:"flex",flexDirection:"column",minWidth:0}}>
          <div style={{padding:`${P-4}px ${P}px ${P-10}px ${P}px`}}><div style={CHEAD}>Available</div></div>
          <div className="tcm-list" style={{overflowY:"auto",height:LIST_H+P,padding:`0 ${P-SBG}px ${P}px ${P}px`,scrollbarGutter:"stable"}}>
            {filtered.map((g,i)=><div key={g} style={{...itemBase,...itemStyle(i,filtered.length),position:"relative"}} onMouseEnter={e=>{e.currentTarget.style.background="#f5f3ff";e.currentTarget.querySelector('.tcm-arrow').style.color="#5a52e0";if(e.currentTarget.querySelector('.tcm-del'))e.currentTarget.querySelector('.tcm-del').style.opacity=1;}} onMouseLeave={e=>{e.currentTarget.style.background="#fff";e.currentTarget.querySelector('.tcm-arrow').style.color="#cbd5e1";if(e.currentTarget.querySelector('.tcm-del'))e.currentTarget.querySelector('.tcm-del').style.opacity=0;}} onClick={()=>handleToggle(g)}>
              {onDelete&&<span className="tcm-del" style={{position:"absolute",left:-P/2+1,top:"50%",transform:"translate(-50%,-50%)",opacity:0,color:"#c0c8d4",display:"inline-flex",transition:"all .15s",cursor:"pointer",padding:2,borderRadius:3}} onMouseEnter={e=>{e.currentTarget.style.color="#ef4444";}} onMouseLeave={e=>{e.currentTarget.style.color="#c0c8d4";}} onClick={e=>{e.stopPropagation();setDelTarget(g);}}>{TRASH_IC}</span>}
              <span style={{flex:1}}>{g}</span>
              <span className="tcm-arrow" style={{color:"#cbd5e1",display:"inline-flex",transition:"color .15s"}}>{ARROW}</span>
            </div>)}
            {filtered.length===0&&available.length>0&&<div style={{fontSize:12,color:TXTSUB,padding:"12px 0"}}>No Matches</div>}
            {available.length===0&&<div style={{fontSize:12,color:TXTSUB,padding:"12px 0"}}>All Assigned</div>}
          </div>
        </div>
        <div style={{width:1,background:BC,flexShrink:0}}/>
        <div style={{flex:1,display:"flex",flexDirection:"column",minWidth:0}}>
          <div style={{padding:`${P-4}px ${P}px ${P-10}px ${P}px`}}><div style={CHEAD}>Assigned</div></div>
          <div className="tcm-list" style={{overflowY:"auto",height:LIST_H+P,padding:`0 ${P-SBG}px ${P}px ${P}px`,scrollbarGutter:"stable"}}>
            {curAssigned.map((g,i)=><div key={g} style={{...itemBase,background:"#f9f8fd",...itemStyle(i,curAssigned.length)}} onMouseEnter={e=>{e.currentTarget.querySelector('.tcm-x').style.color="#64748b";}} onMouseLeave={e=>{e.currentTarget.querySelector('.tcm-x').style.color="#cbd5e1";}} onClick={()=>handleToggle(g)}>
              <span style={{flex:1}}>{g}</span>
              <span className="tcm-x" style={{color:"#cbd5e1",display:"inline-flex",transition:"color .15s"}}>{XSVG}</span>
            </div>)}
            {curAssigned.length===0&&<div style={{fontSize:12,color:TXTSUB,padding:"12px 0"}}>None Assigned</div>}
          </div>
        </div>
      </div>
      {batchMode&&<div style={{borderTop:"1px solid #d4d4e8",background:"#e6e9f0",borderRadius:"0 0 12px 12px",padding:"0 20px",height:60,display:"flex",alignItems:"center",justifyContent:"center",gap:10}}>
        <Tip text={`Replace Existing ${title}`} pos="top"><button style={{height:34,padding:"0 18px",borderRadius:5,border:"1px solid #b0b8c4",background:"#f8f9fb",fontSize:11,fontWeight:600,letterSpacing:".04em",color:"#a0a8b8",cursor:localAssigned.length?"pointer":"default",transition:"all .15s",opacity:localAssigned.length?1:.45}} onMouseEnter={e=>{if(localAssigned.length){e.currentTarget.style.background="#5a52e0";e.currentTarget.style.color="#fff";e.currentTarget.style.borderColor="#5a52e0";}}} onMouseLeave={e=>{e.currentTarget.style.background="#f8f9fb";e.currentTarget.style.color="#a0a8b8";e.currentTarget.style.borderColor="#b0b8c4";}} onClick={()=>{if(localAssigned.length)setConfirmAction("replace");}}>REPLACE</button></Tip>
        <Tip text={`Add to Existing ${title}`} pos="top"><button style={{height:34,padding:"0 18px",borderRadius:5,border:"1px solid #b0b8c4",background:"#f8f9fb",fontSize:11,fontWeight:600,letterSpacing:".04em",color:"#a0a8b8",cursor:localAssigned.length?"pointer":"default",transition:"all .15s",opacity:localAssigned.length?1:.45}} onMouseEnter={e=>{if(localAssigned.length){e.currentTarget.style.background="#5a52e0";e.currentTarget.style.color="#fff";e.currentTarget.style.borderColor="#5a52e0";}}} onMouseLeave={e=>{e.currentTarget.style.background="#f8f9fb";e.currentTarget.style.color="#a0a8b8";e.currentTarget.style.borderColor="#b0b8c4";}} onClick={()=>{if(localAssigned.length)setConfirmAction("add");}}>APPEND</button></Tip>
      </div>}
    </div>
    {delTarget&&<ConfirmModal open={!!delTarget} onClose={()=>setDelTarget(null)} onConfirm={()=>{onDelete(delTarget);setDelTarget(null);}} icon={icon} title={`Delete ${singularLabel}`} itemName={delTarget} message={`Remove All Assigned Contacts & Delete This ${singularLabel}?`} destructive/>}
    {confirmAction==="replace"&&<ConfirmModal open onClose={()=>setConfirmAction(null)} onConfirm={()=>{if(onBulkReplace){onBulkReplace(localAssigned);onClose();}}} icon={icon} title={`Replace ${title}`} itemName={contactName} message={`Replace Existing ${title} with Selected ${title}?`}/>}
    {confirmAction==="add"&&<ConfirmModal open onClose={()=>setConfirmAction(null)} onConfirm={()=>{if(onBulkApply){onBulkApply(localAssigned);onClose();}}} icon={icon} title={`Add ${title}`} itemName={contactName} message={`Add Selected ${title} to Existing ${title}?`}/>}
  </div>;
}

function GroupIconBtn({contact,allGroups,onUpdate,onAddGroup,onDeleteGroup}){
  const[open,setOpen]=useState(false);const[manageOpen,setManageOpen]=useState(false);const[search,setSearch]=useState("");const ref=useRef(null);const ddRef=useRef(null);const[pos,setPos]=useState({});
  const hasGroups=contact.groups&&contact.groups.length>0;
  useEffect(()=>{if(!open&&!manageOpen){setSearch("");}})
  useEffect(()=>{if(!open)return;const h=e=>{if(ref.current&&ref.current.contains(e.target))return;if(ddRef.current&&ddRef.current.contains(e.target))return;setOpen(false);};document.addEventListener("mousedown",h);return()=>document.removeEventListener("mousedown",h);},[open]);
  const doOpen=e=>{e.stopPropagation();if(manageOpen){setManageOpen(false);return;}if(allGroups.length>10){setManageOpen(o=>!o);return;}if(!open&&ref.current){const r=ref.current.getBoundingClientRect();const flipUp=r.bottom+340>window.innerHeight;if(flipUp){setPos({bottom:window.innerHeight-r.bottom,right:window.innerWidth-r.left+4});}else{setPos({top:r.top,right:window.innerWidth-r.left+4});}}setOpen(o=>!o);};
  const tog=g=>{const ng=contact.groups.includes(g)?contact.groups.filter(x=>x!==g):[...contact.groups,g];onUpdate(contact.id,ng);};
  const addNew=v=>{if(!v)return;if(!allGroups.includes(v))onAddGroup(v);if(!contact.groups.includes(v))onUpdate(contact.id,[...contact.groups,v]);};
  const filtered=search?allGroups.filter(g=>g.toLowerCase().includes(search.toLowerCase())):allGroups;
  const GRP_ICON=<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/></svg>;
  return<div ref={ref} style={{position:"relative",display:"inline-block"}}>
    <Tip text="Groups" pos="top" disabled={open||manageOpen}><button className={"aicon"+((open||manageOpen)?" aicon-grp-open":hasGroups?" has-groups":" aicon-grp")} onClick={doOpen}>
      <GroupRowIcon size={13}/>
    </button></Tip>
    {manageOpen&&<TwoColModal open={manageOpen} onClose={()=>setManageOpen(false)} title="Groups" icon={GRP_ICON} contactName={contact.name} allItems={allGroups} assigned={contact.groups||[]} onToggle={tog} onAddNew={addNew} onDelete={onDeleteGroup} singularLabel="Group" newPlaceholder="Add Group"/>}
    {open&&<div ref={ddRef} style={{position:"fixed",...pos,width:240,background:"#fff",borderRadius:10,boxShadow:"0 12px 32px rgba(0,0,0,.15), 0 0 0 1px rgba(90,82,224,.08)",filter:"drop-shadow(0 6px 10px rgba(0,0,0,.18))",zIndex:200,overflow:"hidden",display:"flex",flexDirection:"column"}} onClick={e=>e.stopPropagation()}>
      <div style={{background:"#5a52e0",padding:"10px 14px",display:"flex",alignItems:"center",gap:8,flexShrink:0}}>
        {GRP_ICON}
        <span style={{fontSize:11,fontWeight:700,color:"#fff",letterSpacing:".3px",textTransform:"uppercase",flex:1}}>Groups</span>
        <div style={{cursor:"pointer",color:"rgba(255,255,255,.85)",display:"flex",borderRadius:4,padding:2,transition:"all .15s"}} onMouseEnter={e=>{e.currentTarget.style.color="#fff";e.currentTarget.style.background="rgba(255,255,255,.15)";}} onMouseLeave={e=>{e.currentTarget.style.color="rgba(255,255,255,.85)";e.currentTarget.style.background="transparent";}} onClick={()=>setOpen(false)}><Ic name="X" size={15}/></div>
      </div>
      <div style={{padding:"10px 10px"}}>
        {filtered.map(g=>{const m=contact.groups.includes(g);return<div key={g} className={"grp-item grp-theme-purple"+(m?" grp-item-purple":"")} onClick={()=>tog(g)}>
          <div className={"grp-check"+(m?" grp-check-purple":"")}>{m&&<svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3"><polyline points="20 6 9 17 4 12"/></svg>}</div>
          <span style={{fontSize:12,fontWeight:m?600:400,color:m?TXTNAME:TXT,flex:1}}>{g}</span>
        </div>;})}
        {allGroups.length===0&&<div style={{fontSize:12,color:TXTSUB,padding:"6px 4px",textAlign:"center"}}>No groups yet</div>}
      </div>
      <div style={{borderTop:"1px solid #d4d4e8",background:"#e6e9f0",flexShrink:0,borderRadius:"0 0 10px 10px"}}>
        <div style={{display:"flex",alignItems:"center",justifyContent:"center",gap:4,padding:"10px 14px",cursor:"pointer",color:TXTSUB,fontSize:11,fontWeight:600,lineHeight:1,transition:"color .15s"}} onMouseEnter={e=>{e.currentTarget.style.color="#5a52e0";}} onMouseLeave={e=>{e.currentTarget.style.color=TXTSUB;}} onClick={()=>{setOpen(false);setManageOpen(true);}}>
          <Ic name="Settings" size={13}/>
          <span>Manage Groups</span>
        </div>
      </div>
    </div>}
  </div>;
}

function TagIconBtn({contact,allTags,onUpdate,onAddTag,onDeleteTag}){
  const[open,setOpen]=useState(false);const[manageOpen,setManageOpen]=useState(false);const[search,setSearch]=useState("");const ref=useRef(null);const ddRef=useRef(null);const[pos,setPos]=useState({});
  const hasTags=contact.tags&&contact.tags.length>0;
  useEffect(()=>{if(!open&&!manageOpen){setSearch("");}})
  useEffect(()=>{if(!open)return;const h=e=>{if(ref.current&&ref.current.contains(e.target))return;if(ddRef.current&&ddRef.current.contains(e.target))return;setOpen(false);};document.addEventListener("mousedown",h);return()=>document.removeEventListener("mousedown",h);},[open]);
  const doOpen=e=>{e.stopPropagation();if(manageOpen){setManageOpen(false);return;}if(allTags.length>10){setManageOpen(o=>!o);return;}if(!open&&ref.current){const r=ref.current.getBoundingClientRect();const flipUp=r.bottom+340>window.innerHeight;if(flipUp){setPos({bottom:window.innerHeight-r.bottom,right:window.innerWidth-r.left+4});}else{setPos({top:r.top,right:window.innerWidth-r.left+4});}}setOpen(o=>!o);};
  const tog=t=>{const nt=contact.tags.includes(t)?contact.tags.filter(x=>x!==t):[...contact.tags,t];onUpdate(contact.id,nt);};
  const addNew=v=>{if(!v)return;if(!allTags.includes(v))onAddTag(v);if(!contact.tags.includes(v))onUpdate(contact.id,[...contact.tags,v]);};
  const filtered=search?allTags.filter(t=>t.toLowerCase().includes(search.toLowerCase())):allTags;
  const TAG_ICON=<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M20.59 13.41l-7.17 7.17a2 2 0 01-2.83 0L2 12V2h10l8.59 8.59a2 2 0 010 2.82z"/><line x1="7" y1="7" x2="7.01" y2="7"/></svg>;
  return<div ref={ref} style={{position:"relative",display:"inline-block"}}>
    <Tip text="Tags" pos="top" disabled={open||manageOpen}><button className={"aicon"+((open||manageOpen)?" aicon-tag-open":hasTags?" has-tags":" aicon-tag")} onClick={doOpen}>
      <TagRowIcon size={13}/>
    </button></Tip>
    {manageOpen&&<TwoColModal open={manageOpen} onClose={()=>setManageOpen(false)} title="Tags" icon={TAG_ICON} contactName={contact.name} allItems={allTags} assigned={contact.tags||[]} onToggle={tog} onAddNew={addNew} onDelete={onDeleteTag} singularLabel="Tag" newPlaceholder="Add Tag"/>}
    {open&&<div ref={ddRef} style={{position:"fixed",...pos,width:230,background:"#fff",borderRadius:10,boxShadow:"0 12px 32px rgba(0,0,0,.15), 0 0 0 1px rgba(90,82,224,.08)",filter:"drop-shadow(0 6px 10px rgba(0,0,0,.18))",zIndex:200,overflow:"hidden",display:"flex",flexDirection:"column"}} onClick={e=>e.stopPropagation()}>
      <div style={{background:"#5a52e0",padding:"10px 14px",display:"flex",alignItems:"center",gap:8,flexShrink:0}}>
        {TAG_ICON}
        <span style={{fontSize:11,fontWeight:700,color:"#fff",letterSpacing:".3px",textTransform:"uppercase",flex:1}}>Tags</span>
        <div style={{cursor:"pointer",color:"rgba(255,255,255,.85)",display:"flex",borderRadius:4,padding:2,transition:"all .15s"}} onMouseEnter={e=>{e.currentTarget.style.color="#fff";e.currentTarget.style.background="rgba(255,255,255,.15)";}} onMouseLeave={e=>{e.currentTarget.style.color="rgba(255,255,255,.85)";e.currentTarget.style.background="transparent";}} onClick={()=>setOpen(false)}><Ic name="X" size={15}/></div>
      </div>
      <div style={{padding:"10px 10px"}}>
        {filtered.map(t=>{const m=contact.tags.includes(t);return<div key={t} className={"grp-item grp-theme-purple"+(m?" grp-item-purple":"")} onClick={()=>tog(t)}>
          <div className={"grp-check"+(m?" grp-check-purple":"")}>{m&&<svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3"><polyline points="20 6 9 17 4 12"/></svg>}</div>
          <span style={{fontSize:12,fontWeight:m?600:400,color:m?TXTNAME:TXT,flex:1}}>{t}</span>
        </div>;})}
        {allTags.length===0&&<div style={{fontSize:12,color:TXTSUB,padding:"6px 4px",textAlign:"center"}}>No tags yet</div>}
      </div>
      <div style={{borderTop:"1px solid #d4d4e8",background:"#e6e9f0",flexShrink:0,borderRadius:"0 0 10px 10px"}}>
        <div style={{display:"flex",alignItems:"center",justifyContent:"center",gap:4,padding:"10px 14px",cursor:"pointer",color:TXTSUB,fontSize:11,fontWeight:600,lineHeight:1,transition:"color .15s"}} onMouseEnter={e=>{e.currentTarget.style.color="#5a52e0";}} onMouseLeave={e=>{e.currentTarget.style.color=TXTSUB;}} onClick={()=>{setOpen(false);setManageOpen(true);}}>
          <Ic name="Settings" size={13}/>
          <span>Manage Tags</span>
        </div>
      </div>
    </div>}
  </div>;
}

function ReassignDropdown({value,onChange,options,singLabel}){
  const r=useRef(null);const[o,setO]=useDrop(r);
  const display=value||("No "+singLabel);
  const LP=10;const RH=34;
  const allItems=[{v:"",label:"No "+singLabel},...options.map(x=>({v:x,label:x}))];
  const filtered=allItems.filter(item=>item.v!==value);
  return<div ref={r} style={{position:"relative",width:"100%",maxWidth:220,margin:"0 auto"}}>
    <div style={{display:"flex",alignItems:"center",height:RH,border:"1px solid #d4d4e8",borderRadius:o?"5px 5px 0 0":5,background:"#fff",cursor:"pointer",fontSize:12,color:"#a0a8b8",fontFamily:"'Open Sans',sans-serif",transition:"border-radius .15s",textAlign:"left"}} onClick={()=>setO(!o)}>
      <span style={{flex:1,padding:"0 "+LP+"px",overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{display}</span>
      <span style={{display:"flex",alignItems:"center",justifyContent:"center",width:30,flexShrink:0,color:"#94a3b8",transition:"transform .2s",transform:o?"rotate(180deg)":""}}><Ic name="ChevronDown" size={13}/></span>
    </div>
    {o&&<div style={{position:"absolute",left:0,right:0,top:"100%",background:"#fff",border:"1px solid #d4d4e8",borderTop:"none",borderRadius:"0 0 5px 5px",zIndex:10,maxHeight:209,overflowY:"auto",boxShadow:"0 4px 12px rgba(0,0,0,.08)"}}>
      {filtered.map((item,idx,arr)=><React.Fragment key={item.v}>
        <div style={{display:"flex",alignItems:"center",height:RH,padding:"0 "+LP+"px",fontSize:12,color:"#a0a8b8",cursor:"pointer",transition:"background .15s"}} onMouseEnter={e=>{e.currentTarget.style.background="#f5f3ff";}} onMouseLeave={e=>{e.currentTarget.style.background="";}} onClick={()=>{onChange(item.v);setO(false);}}>{item.label}</div>
        {idx<arr.length-1&&<div style={{height:1,background:"#e8eaef"}}/>}
      </React.Fragment>)}
    </div>}
  </div>;
}

function ManageListModal({open,onClose,title,items,onAdd,onRename,onDelete,contacts,contactKey,icon,zIndex:zIndexProp}){
  const[nv,setNv]=useState("");const[editing,setEditing]=useState(null);const[editVal,setEditVal]=useState("");
  const[confirm,setConfirm]=useState(null);const[reassignTo,setReassignTo]=useState("");const[addFoc,setAddFoc]=useState(false);const[dupMsg,setDupMsg]=useState(null);
  const addRef=useRef(null);const editRef=useRef(null);const dupTimer=useRef(null);const cardRef=useRef(null);
  const mounted=useRef(false);useEffect(()=>{if(open){mounted.current=false;requestAnimationFrame(()=>{mounted.current=true;});}return()=>{mounted.current=false;};},[open]);
  if(!open)return null;
  const guardClose=()=>{if(mounted.current)onClose();};
  const PENCIL=<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>;
  const TRASH=<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 7h16M10 11v6M14 11v6M5 7l1 12a2 2 0 002 2h8a2 2 0 002-2l1-12M9 7V4a1 1 0 011-1h4a1 1 0 011 1v3"/></svg>;
  const CHKICON=<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12"/></svg>;
  const SLASHCIRCLE=<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><circle cx="12" cy="12" r="10"/><line x1="4.93" y1="4.93" x2="19.07" y2="19.07"/></svg>;
  const ADDPLUS=<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>;
  const isDup=(val,exclude)=>items.some(x=>x!==exclude&&x.toLowerCase()===val.trim().toLowerCase());
  const showDup=(loc)=>{clearTimeout(dupTimer.current);setDupMsg(loc);dupTimer.current=setTimeout(()=>setDupMsg(null),2500);};
  const commitEdit=(old,nw)=>{const t=nw.trim();if(!t||t===old){setEditing(null);return;}if(isDup(t,old)){showDup("edit");return;}if(onRename)onRename(old,t);setEditing(null);};
  const doAdd=()=>{const t=nv.trim();if(!t)return;if(isDup(t)){showDup("add");return;}onAdd(t);setNv("");setAddFoc(false);if(addRef.current){const inp=addRef.current.querySelector('input');if(inp)inp.blur();}};
  const cancelEdit=()=>setEditing(null);
  const cancelAdd=()=>{setNv("");setAddFoc(false);setDupMsg(null);};
  const countAffected=item=>{if(!contacts||!contactKey)return 0;return contacts.filter(c=>contactKey==="source"?c.source===item:contactKey==="groups"?(c.groups||[]).includes(item):contactKey==="tags"?(c.tags||[]).includes(item):(c.types||[]).includes(item)).length;};
  const doDelete=item=>{if(onDelete){onDelete(item,reassignTo);}setConfirm(null);setReassignTo("");};
  const changed=editing&&editVal.trim()&&editVal.trim()!==editing;
  const singLabel=title.replace("Manage ","").replace(/s$/,"");
  const placeholderText="Add New "+singLabel;
  const LP=10;const IG=12;const MAX_VIS=8;const ROW_H=38;const IW=30;
  const HEADER_H=49;const FOOTER_H=52;const FULL_LIST_H=MAX_VIS*ROW_H;
  const FULL_H=HEADER_H+FULL_LIST_H+FOOTER_H;
  const showAddCancel=addFoc||nv;
  const FIELD_S={display:"flex",height:32,background:"#fff",borderRadius:5,overflow:"hidden",border:"1px solid #d4d4e8",transition:"border-color .3s"};
  const ICN_S=(active)=>({display:"inline-flex",alignItems:"center",justifyContent:"center",width:IW,cursor:active?"pointer":"default",color:active?"#b0b8c8":"#d4d4e8",transition:"color .12s",flexShrink:0});
  const DUP_STYLE={position:"relative",background:"#ef4444",borderRadius:4,padding:"4px 10px",fontSize:10,fontWeight:600,color:"#fff",boxShadow:"0 2px 8px rgba(0,0,0,.15)",lineHeight:1.3};
  const DUP_ARR_DN={position:"absolute",left:"50%",transform:"translateX(-50%)",bottom:-5,borderLeft:"5px solid transparent",borderRight:"5px solid transparent",borderTop:"5px solid #ef4444"};
  return<div style={{position:"fixed",inset:0,background:"rgba(0,0,0,.35)",display:"flex",justifyContent:"center",zIndex:zIndexProp||1000,padding:24}} onClick={guardClose}>
    <div ref={cardRef} style={{borderRadius:12,width:"100%",maxWidth:274,boxShadow:"0 20px 60px rgba(0,0,0,.2)",display:"flex",flexDirection:"column",background:"#fff",alignSelf:"flex-start",marginTop:`calc(50vh - ${FULL_H/2}px)`}} onClick={e=>e.stopPropagation()}>
      <div style={{background:"#5a52e0",padding:`16px 18px`,display:"flex",alignItems:"center",flexShrink:0,position:"relative",borderRadius:"12px 12px 0 0",WebkitFontSmoothing:"antialiased"}}>
        <div style={{display:"flex",alignItems:"center",gap:8}}><Ic name={icon||"Settings"} size={16} style={{color:"#fff"}}/><span style={{fontSize:12,fontWeight:700,color:"#fff",letterSpacing:".3px",textTransform:"uppercase"}}>{title}</span></div>
        <div style={{marginLeft:"auto",cursor:"pointer",color:"rgba(255,255,255,.85)",display:"flex",borderRadius:4,padding:2,transition:"all .15s"}} onMouseEnter={e=>{e.currentTarget.style.color="#fff";e.currentTarget.style.background="rgba(255,255,255,.15)";}} onMouseLeave={e=>{e.currentTarget.style.color="rgba(255,255,255,.85)";e.currentTarget.style.background="transparent";}} onClick={onClose}><Ic name="X" size={15}/></div>
      </div>
      <div style={{flex:"1 1 auto",overflowY:"auto",maxHeight:FULL_LIST_H,background:"#fafbfc"}}>
        {items.map((item,idx)=><React.Fragment key={item}>
          {editing===item?<div style={{padding:LP,background:"#f5f3ff",position:"relative"}}>
            <div ref={editRef} style={FIELD_S}>
              <span style={{...ICN_S(true),cursor:"pointer"}} onMouseDown={e=>e.preventDefault()} onMouseEnter={e=>{e.currentTarget.style.color="#5a52e0";}} onMouseLeave={e=>{e.currentTarget.style.color="#b0b8c8";}} onClick={cancelEdit}>{SLASHCIRCLE}</span>
              <input value={editVal} onChange={e=>{setEditVal(e.target.value);setDupMsg(null);}} onKeyDown={e=>{if(e.key==="Enter")commitEdit(item,editVal);if(e.key==="Escape")cancelEdit();}} onBlur={()=>{setTimeout(cancelEdit,150);}} autoFocus style={{flex:1,border:"none",outline:"none",fontSize:12,padding:"0 4px",background:"transparent",color:"#334155",fontFamily:"'Open Sans',sans-serif",minWidth:0}}/>
              {changed&&<span style={ICN_S(true)} onMouseDown={e=>e.preventDefault()} onMouseEnter={e=>{e.currentTarget.style.color="#5a52e0";}} onMouseLeave={e=>{e.currentTarget.style.color="#b0b8c8";}} onClick={()=>commitEdit(item,editVal)}>{CHKICON}</span>}
            </div>
          </div>:<div style={{display:"flex",alignItems:"center",padding:`10px 18px`,fontSize:12,color:"#a0a8b8",gap:IG,transition:"background .15s, opacity .15s",...(editing?{opacity:.45,pointerEvents:"none"}:{})}} onMouseDown={()=>{if(addFoc||nv)cancelAdd();}} onMouseEnter={e=>{if(!editing){e.currentTarget.style.background="#f5f3ff";const icons=e.currentTarget.querySelectorAll('.ml-ic');icons.forEach(i=>i.style.opacity=1);}}} onMouseLeave={e=>{e.currentTarget.style.background="";const icons=e.currentTarget.querySelectorAll('.ml-ic');icons.forEach(i=>{i.style.opacity=0;i.style.color="#b0b8c8";});}}><span style={{flex:1}}>{item}</span>
            <span className="ml-ic" style={{opacity:0,cursor:"pointer",display:"inline-flex",alignItems:"center",justifyContent:"center",color:"#b0b8c8",transition:"color .12s"}} onMouseEnter={e=>{e.currentTarget.style.color="#5a52e0";}} onMouseLeave={e=>{e.currentTarget.style.color="#b0b8c8";}} onClick={()=>{setEditing(item);setEditVal(item);setDupMsg(null);cancelAdd();}}>{PENCIL}</span>
            <span className="ml-ic" style={{opacity:0,cursor:"pointer",display:"inline-flex",alignItems:"center",justifyContent:"center",color:"#b0b8c8",transition:"color .12s"}} onMouseEnter={e=>{e.currentTarget.style.color="#ef4444";}} onMouseLeave={e=>{e.currentTarget.style.color="#b0b8c8";}} onClick={()=>{setConfirm(item);setReassignTo("");}}>{TRASH}</span>
          </div>}
          {idx<items.length-1&&<div style={{height:1,background:"#e8eaef"}}/>}
        </React.Fragment>)}
      </div>
      <div style={{borderTop:"1px solid #d4d4e8",padding:LP,background:"#e6e9f0",borderRadius:"0 0 12px 12px",position:"relative",overflow:"visible",transition:"opacity .15s",...(editing?{opacity:.45,pointerEvents:"none"}:{})}}>
        <div ref={addRef} style={FIELD_S}>
          {showAddCancel&&!editing&&<span style={{...ICN_S(true),cursor:"pointer"}} onMouseEnter={e=>{e.currentTarget.style.color="#5a52e0";}} onMouseLeave={e=>{e.currentTarget.style.color="#b0b8c8";}} onClick={()=>{cancelAdd();if(addRef.current){const inp=addRef.current.querySelector('input');if(inp)inp.blur();}}}>{SLASHCIRCLE}</span>}
          <input value={nv} onChange={e=>{setNv(e.target.value);setDupMsg(null);}} placeholder={addFoc?"":placeholderText} onFocus={()=>{if(!editing)setAddFoc(true);}} onBlur={()=>{if(!nv)setAddFoc(false);}} onKeyDown={e=>{if(e.key==="Enter")doAdd();if(e.key==="Escape"){cancelAdd();e.target.blur();}}} disabled={!!editing} style={{flex:1,border:"none",outline:"none",fontSize:12,padding:showAddCancel&&!editing?"0 4px":"0 10px",background:"#fff",color:"#334155",fontFamily:"'Open Sans',sans-serif",minWidth:0}}/>
          {nv.trim()&&<span style={{...ICN_S(true),cursor:"pointer"}} onMouseEnter={e=>{e.currentTarget.style.color="#5a52e0";}} onMouseLeave={e=>{e.currentTarget.style.color="#b0b8c8";}} onClick={doAdd}>{ADDPLUS}</span>}
        </div>
      </div>
    </div>
    {dupMsg&&cardRef.current&&ReactDOM.createPortal((()=>{const cr=cardRef.current.getBoundingClientRect();return<div style={{position:"fixed",left:cr.left+cr.width/2,top:cr.bottom-FOOTER_H+LP-6,transform:"translate(-50%,-100%)",whiteSpace:"nowrap",pointerEvents:"none",zIndex:99999}}>
      <div style={DUP_STYLE}>Duplicate {singLabel}<div style={DUP_ARR_DN}/></div>
    </div>;})(),document.body)}
    {confirm&&(()=>{const cnt=countAffected(confirm);const others=items.filter(x=>x!==confirm);const isMulti=contactKey==="groups"||contactKey==="tags";return<ConfirmModal open={true} onClose={()=>{setConfirm(null);setReassignTo("");}} onConfirm={()=>doDelete(confirm)} icon={<Ic name={icon||"Trash2"} size={16} style={{color:"#fff"}}/>} title={"Delete "+singLabel} itemName={confirm} message={cnt===0?("Delete this "+singLabel+"?"):isMulti?("Remove from "+cnt+" Contact"+(cnt!==1?"s":"")+" & Delete this "+singLabel+"?"):null} destructive>
      {cnt>0&&!isMulti&&<div style={{textAlign:"center"}}>
        <div style={{fontSize:12,color:TXTSUB,lineHeight:1.5,marginBottom:6}}>Delete this {singLabel}?</div>
        <div style={{fontSize:12,color:TXTSUB,lineHeight:1.5,marginBottom:8}}>Update {cnt} {cnt===1?"Contact":"Contacts"} Assigned this {singLabel}</div>
        <ReassignDropdown value={reassignTo} onChange={setReassignTo} options={others} singLabel={singLabel}/>
      </div>}
    </ConfirmModal>;})()}
  </div>;
}

Object.assign(window,{StatusCell,MultiCell,SourceCell,GroupIconBtn,TagIconBtn,TwoColModal,ConfirmModal,ManageListModal});
