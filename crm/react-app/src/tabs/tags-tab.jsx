// @ts-nocheck
// ── Velocity CRM — Contact Detail Tags Tab ────────────────────────
// Replaces the legacy Groups tab (groups were retired in favor of tags).
// Shows the tag catalog on the left and the contact's assigned tags on
// the right. Same two-column pattern as the old Groups tab so the UX
// muscle memory carries over.
import React, { useState } from 'react';
import { TXTSUB, TXTNAME } from '../data.js';
import { Ic } from '../icons.jsx';

function TagsTab({contact,allTags,onUpdate,onAddTag}){
  const safeAll=Array.isArray(allTags)?allTags:[];
  const safeAssigned=Array.isArray(contact.tags)?contact.tags:[];
  const[search,setSearch]=useState("");
  const[modal,setModal]=useState(false);
  const[newName,setNewName]=useState("");
  const assign=t=>{if(!safeAssigned.includes(t))onUpdate([...safeAssigned,t]);};
  const remove=t=>onUpdate(safeAssigned.filter(x=>x!==t));
  const create=()=>{
    const n=newName.trim();
    if(!n)return;
    if(typeof onAddTag==="function")onAddTag(n);
    if(!safeAssigned.includes(n))onUpdate([...safeAssigned,n]);
    setNewName("");setModal(false);
  };
  const filtered=safeAll.filter(t=>t.toLowerCase().includes(search.toLowerCase()));
  const TH={padding:"10px 14px",fontSize:11,fontWeight:700,color:"#64748b",background:"#eef1f6",borderBottom:"1px solid #e2e8f0",textTransform:"uppercase",letterSpacing:".5px"};

  return<div style={{display:"flex",flexDirection:"column"}}>
  <div style={{display:"flex",alignItems:"center",gap:8,marginBottom:12}}>
    <div style={{position:"relative",minWidth:160}}>
      <Ic name="Search" size={13} style={{position:"absolute",left:9,top:"50%",transform:"translateY(-50%)",color:"#94a3b8",pointerEvents:"none"}}/>
      <input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Tag" style={{paddingLeft:28,paddingRight:8,paddingTop:7,paddingBottom:7,borderRadius:5,border:"1px solid #d1d5db",fontSize:12,outline:"none",color:"#334155",fontFamily:"'Open Sans',sans-serif",width:"100%",background:"#fff"}}/>
    </div>
    <div style={{flex:1}}/>
    <div className="aicon" title="New Tag" onClick={()=>setModal(true)} style={{width:30,height:30}}><Ic name="Tag" size={14}/></div>
    <div className="aicon aicon-danger" title="Remove All" onClick={()=>onUpdate([])} style={{width:30,height:30}}><Ic name="Trash" size={14}/></div>
  </div>
  <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",border:"1px solid #e2e8f0",borderRadius:8,overflow:"hidden"}}>
    <div style={{...TH,borderRight:"1px solid #e2e8f0"}}>Available Tags</div>
    <div style={TH}>Assigned Tags</div>
    <div style={{borderRight:"1px solid #e2e8f0",maxHeight:340,overflowY:"auto"}}>
      {filtered.map((t,i)=>{
        const assigned=safeAssigned.includes(t);
        const bg=i%2===0?"#fff":"#f9fafb";
        return<div key={t} style={{display:"flex",alignItems:"center",padding:"10px 14px",borderBottom:"1px solid #f1f5f9",background:bg,minHeight:42}} onMouseEnter={e=>e.currentTarget.style.background="#f8f9ff"} onMouseLeave={e=>e.currentTarget.style.background=bg}>
          <span style={{flex:1,fontSize:13,color:TXTNAME}}>{t}</span>
          {assigned
            ?<div style={{width:24,height:24,display:"flex",alignItems:"center",justifyContent:"center"}}><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#818cf8" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12"/></svg></div>
            :<div className="aicon" title="Assign" onClick={()=>assign(t)} style={{width:24,height:24}}><Ic name="ChevronRight" size={12}/></div>}
        </div>;
      })}
      {filtered.length===0&&<div style={{padding:32,textAlign:"center",fontSize:12,color:TXTSUB}}>No tags found</div>}
    </div>
    <div style={{maxHeight:340,overflowY:"auto"}}>
      {safeAssigned.map((t,i)=>{
        const bg=i%2===0?"#fff":"#f9fafb";
        return<div key={t} style={{display:"flex",alignItems:"center",padding:"10px 14px",borderBottom:"1px solid #f1f5f9",background:bg,minHeight:42}} onMouseEnter={e=>e.currentTarget.style.background="#f8f9ff"} onMouseLeave={e=>e.currentTarget.style.background=bg}>
          <span style={{flex:1,fontSize:13,color:TXTNAME}}>{t}</span>
          <div className="aicon aicon-danger" title="Remove" onClick={()=>remove(t)} style={{width:24,height:24}}><Ic name="X" size={12}/></div>
        </div>;
      })}
      {safeAssigned.length===0&&<div style={{padding:32,textAlign:"center",fontSize:12,color:TXTSUB}}>No tags assigned</div>}
    </div>
  </div>
  {modal&&<div style={{position:"fixed",inset:0,background:"rgba(0,0,0,.4)",zIndex:300,display:"flex",alignItems:"center",justifyContent:"center"}} onClick={()=>setModal(false)}>
    <div style={{background:"#fff",borderRadius:10,padding:24,width:340,boxShadow:"0 16px 48px rgba(0,0,0,.2)"}} onClick={e=>e.stopPropagation()}>
      <div style={{display:"flex",alignItems:"center",gap:8,marginBottom:18}}>
        <Ic name="Tag" size={15} style={{color:"var(--primary)"}}/>
        <span style={{fontSize:12,fontWeight:700,color:TXTNAME,textTransform:"uppercase",letterSpacing:".8px"}}>New Tag</span>
        <div style={{flex:1}}/>
        <button className="btn-icon" onClick={()=>setModal(false)}><Ic name="X" size={14}/></button>
      </div>
      <label style={{fontSize:12,fontWeight:600,color:"#64748b",display:"block",marginBottom:6}}>Name</label>
      <input value={newName} onChange={e=>setNewName(e.target.value)} onKeyDown={e=>e.key==="Enter"&&create()} autoFocus style={{width:"100%",padding:"8px 12px",borderRadius:6,border:"1px solid #d4d4e8",fontSize:13,outline:"none",color:"#334155",fontFamily:"'Open Sans',sans-serif",marginBottom:18,boxSizing:"border-box"}}/>
      <div style={{display:"flex",justifyContent:"center"}}>
        <button className="tbtn on" onClick={create} style={{height:34,padding:"0 36px",fontSize:12,letterSpacing:".5px"}}>SAVE</button>
      </div>
    </div>
  </div>}
  </div>;
}

Object.assign(window,{TagsTab});
export { TagsTab };
