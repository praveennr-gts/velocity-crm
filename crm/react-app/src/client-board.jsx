// @ts-nocheck
import React, { useState, useMemo } from 'react';
function ClientBoard({contacts,onChangeStatus,onClickContact}){
const[did,setDid]=useState(null);const[oc,setOc]=useState(null);const[jd,setJd]=useState(null);
const[exp,setExp]=useState({});const[cs,setCs]=useState({None:{key:"newest",dir:"desc"},...KB_DEF});
const cyc=col=>{const k=KB_SORTS.map(s=>s.key);const n=(k.indexOf(cs[col].key)+1)%k.length;setCs(p=>({...p,[col]:{key:k[n],dir:k[n]==="name"?"asc":"desc"}}));};
const allCols=["None",...KB_COLS];
const gr=useMemo(()=>{const g={};allCols.forEach(s=>g[s]=[]);contacts.forEach(c=>{const st=c.status||"None";if(g[st])g[st].push(c);else if(g["None"])g["None"].push(c);});allCols.forEach(s=>{const x=cs[s];if(x)g[s]=sortC(g[s],x.key,x.dir);});return g;},[contacts,cs]);
const gc=col=>{const c=gr[col]||[];if(!jd||!c.find(x=>x.id===jd))return c;const d=c.find(x=>x.id===jd);return[d,...c.filter(x=>x.id!==jd)];};
const handleDrop=(col,e)=>{e.preventDefault();setOc(null);if(did){const newStatus=col==="None"?"None":col;onChangeStatus(did,newStatus);setJd(did);setDid(null);setTimeout(()=>setJd(null),1200);}};
return<div className="kb-wrap">
{allCols.map(col=>{const ac=gc(col);const tot=ac.length;const ie=exp[col];const vis=ie?ac:ac.slice(0,15);const hm=tot>15&&!ie;const isNone=col==="None";const cc=isNone?"#94a3b8":sColor(col);const cx=cs[col];const cl=KB_SORTS.find(s=>s.key===cx.key)?.label||"Name";
return<div key={col} className={"kb-col "+(isNone?"kb-col-nostatus":"kb-col-status")}>
<div className="kb-hdr">
{isNone?<span style={{color:"#94a3b8",display:"flex"}}><Ic name="MinusCircle" size={13}/></span>:<div className="kb-hdr-dot" style={{background:cc}}/>}
<span className="kb-hdr-label" style={isNone?{color:"#94a3b8"}:{}}>{isNone?"No Status":col}</span>
<span className="kb-hdr-count">{tot}</span>
<div style={{display:"flex",alignItems:"center",gap:3,marginLeft:"auto",cursor:"pointer",padding:"2px 4px",borderRadius:4}} onClick={()=>cyc(col)} onMouseEnter={e=>{e.currentTarget.querySelector('.ksl').style.color="#7c3aed";e.currentTarget.querySelector('.ksi').style.color="#7c3aed";}} onMouseLeave={e=>{e.currentTarget.querySelector('.ksl').style.color="#c0c8d4";e.currentTarget.querySelector('.ksi').style.color="#94a3b8";}}>
<span className="ksl" style={{fontSize:9,color:"#c0c8d4",fontWeight:600,letterSpacing:".3px",transition:"color .15s"}}>{cl}</span>
<span className="ksi" style={{display:"inline-flex",color:"#94a3b8",transition:"color .15s"}}><Ic name="Sort" size={11}/></span>
</div></div>
<div className="kb-cards" onDragOver={e=>{e.preventDefault();setOc(col);}} onDragLeave={e=>{if(!e.currentTarget.contains(e.relatedTarget))setOc(null);}} onDrop={e=>handleDrop(col,e)}>
<div className={"kb-drop-line"+(oc===col?" visible":"")} style={{background:cc}}/>
{vis.length===0&&!did?<div style={{padding:20,textAlign:"center",fontSize:11,color:"#c0c8d0"}}>{isNone?"No unassigned contacts":"No contacts"}</div>
:vis.map(c=><div key={c.id} className={"kb-card"+(did===c.id?" dragging":"")+(jd===c.id?" just-dropped":"")} draggable onDragStart={e=>{setDid(c.id);e.dataTransfer.setData("text/plain",c.id);}} onClick={()=>onClickContact(c)}>
<div className="kb-card-name">{c.displayAs==="company"&&c.company?c.company:c.name}</div>
<div className="kb-card-sub"><PhI type={c.phone1Type}/>{c.phone1}</div>
{(c.types.length>0||c.source)&&<div className="kb-card-tags">{c.types.map(t=><span key={t} className="kb-card-tag">{t}</span>)}{c.source&&<span className="kb-card-tag" style={{background:cc+"14",color:cc}}>{c.source}</span>}</div>}
</div>)}
{hm&&<button onClick={()=>setExp(p=>({...p,[col]:true}))} style={{background:"none",border:"none",color:"#5a52e0",fontSize:11,fontWeight:600,cursor:"pointer",padding:8,width:"100%"}}>Show {tot-15} more</button>}
</div></div>;})}
</div>;}

Object.assign(window,{ClientBoard});
