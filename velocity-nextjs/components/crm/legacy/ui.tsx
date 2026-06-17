"use client";
// @ts-nocheck
/* eslint-disable */
// Verbatim port of crm/js/ui.jsx. React + ReactDOM imported via ES
// modules instead of relying on velocity_crm.html script load order.
import React, { useState, useEffect, useRef, useLayoutEffect } from 'react';
import ReactDOM from 'react-dom';
import { Ic } from '@/components/crm/Ic';
import { TXTSUB } from '@/lib/crm/constants';
import { toTitleCase } from '@/components/crm/Toast';

// ── JSX constants used across cells/filters ────────────────
const PLUSSVG=<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>;
const CHKSVG=<svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="#5a52e0" strokeWidth="3"><polyline points="20 6 9 17 4 12"/></svg>;

// ── Avatar initials ─────────────────────────────────────────
const AV=({name})=>{const i=name?name.split(" ").map(w=>w[0]).join("").slice(0,2):"?";return<div className="nav" style={{width:34,height:34,borderRadius:"50%",display:"flex",alignItems:"center",justifyContent:"center",fontSize:12,fontWeight:600,color:"#c0c8d4",flexShrink:0,border:"1.5px solid #e2e8f0",lineHeight:1,transition:"background .15s,border-color .15s,color .15s"}}>{i}</div>;};

// ── Status dot ──────────────────────────────────────────────
const SDot=({status,size})=>{
  // Empty status = "None" = render nothing. Previously we drew a faint gray
  // dot as a placeholder, but that read as a visible "box" in list / grid
  // views and contradicts the global "None means no visual" rule. Callers
  // that need to reserve layout space for the dot when empty should render
  // their own spacer.
  if(!status)return null;
  const sz=size||12;
  const muted=status==="Inactive";
  const col=muted?"#b0b8c4":(TIERS[status]?.color||"#94a3b8");
  return<div className="stdot" style={{width:sz,height:sz,background:col,opacity:muted?0.5:1}}/>;
};

// ── Phone icon ──────────────────────────────────────────────
const PhI=({type})=>type==="mobile"?<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#b0b8c4" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" style={{flexShrink:0}}><rect x="6" y="2" width="12" height="20" rx="2"/><line x1="10" y1="18" x2="14" y2="18"/></svg>:<svg width="13" height="13" viewBox="0 0 24 24" fill="#b0b8c4" stroke="none" style={{flexShrink:0,transform:"rotate(15deg)"}}><path d="M6.62 10.79c1.44 2.83 3.76 5.15 6.59 6.59l2.2-2.2c.27-.27.67-.36 1.02-.24 1.12.37 2.33.57 3.57.57.55 0 1 .45 1 1V20c0 .55-.45 1-1 1-9.39 0-17-7.61-17-17 0-.55.45-1 1-1h3.5c.55 0 1 .45 1 1 0 1.25.2 2.45.57 3.57.11.35.03.74-.25 1.02l-2.2 2.2z"/></svg>;

// ── Modal ───────────────────────────────────────────────────
function Modal({title,onClose,children,wide}){return<div style={{position:"fixed",inset:0,background:"rgba(0,0,0,.45)",display:"flex",alignItems:"center",justifyContent:"center",zIndex:1000,padding:16}} onClick={onClose}><div style={{background:"#fff",borderRadius:10,width:"100%",maxWidth:wide?700:560,maxHeight:"90vh",overflow:"auto",boxShadow:"0 25px 50px rgba(0,0,0,.25)"}} onClick={e=>e.stopPropagation()}><div style={{padding:"16px 20px",borderBottom:"1px solid #e2e8f0",display:"flex",alignItems:"center",justifyContent:"space-between"}}><span style={{fontWeight:700,fontSize:15}}>{title}</span><button className="btn-icon" onClick={onClose}><Ic name="X" size={16}/></button></div><div style={{padding:20}}>{children}</div></div></div>;}

// ── Click-outside hook ──────────────────────────────────────
function useDrop(r){const[o,setO]=useState(false);useEffect(()=>{const h=e=>{r.current&&!r.current.contains(e.target)&&setO(false)};document.addEventListener("mousedown",h);return()=>document.removeEventListener("mousedown",h);},[]);return[o,setO];}

// ── Dropdown add-item footer ────────────────────────────────
function DdFooter({a,setA,nv,setNv,onAdd,label,flip}){const bg="#eef1f6";const brd=flip?"borderBottom":"borderTop";const rad=flip?"6px 6px 0 0":"0 0 6px 6px";if(a)return<div style={{background:bg,[brd]:"1px solid #d4d4e8",borderRadius:rad,padding:"6px"}}><div style={{display:"flex",height:30,background:"#fff",borderRadius:4,overflow:"hidden",border:"1px solid #d4d4e8"}}><input value={nv} onChange={e=>setNv(e.target.value)} placeholder="Name" onKeyDown={e=>{if(e.key==="Enter"&&nv.trim()){onAdd(nv.trim());setNv("");setA(false);}if(e.key==="Escape"){setNv("");setA(false);}}} autoFocus style={{flex:1,border:"none",outline:"none",fontSize:12,padding:"0 8px",background:"#fff",color:"#334155",minWidth:0}} className="multicell-input"/>{nv.trim()&&<div style={{padding:"0 6px",display:"flex",alignItems:"center",justifyContent:"center",cursor:"pointer",color:"#94a3b8"}} onClick={()=>{onAdd(nv.trim());setNv("");setA(false);}}>{PLUSSVG}</div>}</div></div>;return<div style={{flexShrink:0,[brd]:"1px solid #d4d4e8",background:bg,borderRadius:rad,overflow:"hidden"}}><div style={{display:"flex",alignItems:"center",justifyContent:"center",gap:4,padding:"0 10px",height:34,cursor:"pointer",fontSize:12,color:TXTSUB,background:bg,borderRadius:rad}} onClick={()=>setA(true)} onMouseEnter={e=>{e.currentTarget.style.color="#5a52e0";e.currentTarget.style.background="#f5f3ff";}} onMouseLeave={e=>{e.currentTarget.style.color=TXTSUB;e.currentTarget.style.background=bg;}}><div style={{width:12,height:12,display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0}}>{PLUSSVG}</div><span>{label}</span></div></div>;}

function DdManageFooter({label,flip,onClick,alignCheck}){const bg="#f9fafb";const brd=flip?"borderBottom":"borderTop";const rad=flip?"6px 6px 0 0":"0 0 6px 6px";const COG=<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 00.33 1.82l.06.06a2 2 0 010 2.83 2 2 0 01-2.83 0l-.06-.06a1.65 1.65 0 00-1.82-.33 1.65 1.65 0 00-1 1.51V21a2 2 0 01-4 0v-.09A1.65 1.65 0 009 19.4a1.65 1.65 0 00-1.82.33l-.06.06a2 2 0 01-2.83-2.83l.06-.06A1.65 1.65 0 004.68 15a1.65 1.65 0 00-1.51-1H3a2 2 0 010-4h.09A1.65 1.65 0 004.6 9a1.65 1.65 0 00-.33-1.82l-.06-.06a2 2 0 012.83-2.83l.06.06A1.65 1.65 0 009 4.68a1.65 1.65 0 001-1.51V3a2 2 0 014 0v.09a1.65 1.65 0 001 1.51 1.65 1.65 0 001.82-.33l.06-.06a2 2 0 012.83 2.83l-.06.06A1.65 1.65 0 0019.4 9a1.65 1.65 0 001.51 1H21a2 2 0 010 4h-.09a1.65 1.65 0 00-1.51 1z"/></svg>;return<div style={{flexShrink:0,[brd]:"1px solid #e8eaef",background:bg,borderRadius:rad,overflow:"hidden"}}><div style={{display:"flex",alignItems:"center",gap:alignCheck?8:6,padding:"0 16px",height:34,cursor:"pointer",fontSize:12,fontWeight:400,color:TXTSUB,background:bg,borderRadius:rad,boxSizing:"border-box"}} onClick={e=>{e.preventDefault();e.stopPropagation();if(onClick)onClick();}} onMouseEnter={e=>{e.currentTarget.style.color="#5a52e0";}} onMouseLeave={e=>{e.currentTarget.style.color=TXTSUB;}}>{alignCheck?<span style={{display:"inline-flex",alignItems:"center",justifyContent:"center",width:14,flexShrink:0}}>{COG}</span>:COG}<span style={{fontSize:12,lineHeight:1}}>{label}</span></div></div>;}

// ── Custom tooltip ──────────────────────────────────────────
function Tip({text,children,pos,disabled,align,delay,persistent,wrapStyle,portal,tipStyle,rightInset,arrowOffset,anchorRef,arrowBg,arrowBorder,gap}){
  const _arrowBg=arrowBg||"#fff";
  const _arrowBorder=arrowBorder||"#d1d5db";
  const _gap=typeof gap==="number"?gap:8;
  const[show,setShow]=useState(false);const enterT=useRef(null);const hideT=useRef(null);const wrapRef=useRef(null);const[portalPos,setPortalPos]=useState(null);
  useEffect(()=>{if(disabled){clearTimeout(enterT.current);clearTimeout(hideT.current);setShow(false);}},[disabled]);
  // anchorRef: use a different element than the wrapper for position calc.
  // Useful when the trigger is small but the tip should center over a wider
  // surrounding region (e.g. center over the full cell, not the visible
  // message text). Falls back to wrapRef when not provided.
  const computePortal=()=>{if(!portal)return;const el=(anchorRef&&anchorRef.current)||wrapRef.current;if(!el)return;const r=el.getBoundingClientRect();setPortalPos({top:r.top,bottom:r.bottom,left:r.left,right:r.right,centerX:r.left+r.width/2});};
  const onEnter=()=>{if(disabled)return;clearTimeout(hideT.current);enterT.current=setTimeout(()=>{computePortal();setShow(true);if(!persistent)hideT.current=setTimeout(()=>setShow(false),2200);},delay||550);};
  const onLeave=()=>{clearTimeout(enterT.current);clearTimeout(hideT.current);setShow(false);};
  const above=pos==="top";
  const hPos=align==="right"?{right:0}:align==="left"?{left:0}:{left:"50%",transform:"translateX(-50%)"};
  const arrowPos=align==="right"?{right:arrowOffset!=null?arrowOffset:6}:align==="left"?{left:arrowOffset!=null?arrowOffset:6}:{left:"50%",transform:"translateX(-50%)"};
  const tip=<div style={{position:"relative",background:"#fff",border:"1px solid #d1d5db",borderRadius:4,padding:"5px 10px",fontSize:11,fontWeight:400,color:"#94a3b8",boxShadow:"0 2px 8px rgba(0,0,0,.08)",lineHeight:1.3,...(tipStyle||{})}}>
    {text}
    <div style={{position:"absolute",...arrowPos,...(above?{bottom:-5,borderLeft:"5px solid transparent",borderRight:"5px solid transparent",borderTop:"5px solid "+_arrowBorder}:{top:-5,borderLeft:"5px solid transparent",borderRight:"5px solid transparent",borderBottom:"5px solid "+_arrowBorder})}}/>
    <div style={{position:"absolute",...arrowPos,...(above?{bottom:-4,borderLeft:"5px solid transparent",borderRight:"5px solid transparent",borderTop:"5px solid "+_arrowBg}:{top:-4,borderLeft:"5px solid transparent",borderRight:"5px solid transparent",borderBottom:"5px solid "+_arrowBg})}}/>
  </div>;
  return<div ref={wrapRef} style={{position:"relative",display:"inline-flex",...(wrapStyle||{})}} onMouseEnter={onEnter} onMouseLeave={onLeave}>
    {children}
    {show&&!portal&&<div style={{position:"absolute",...(above?{bottom:"100%",marginBottom:_gap}:{top:"100%",marginTop:_gap}),...hPos,whiteSpace:"nowrap",pointerEvents:"none",zIndex:9999}}>{tip}</div>}
    {show&&portal&&portalPos&&(()=>{
      // Clamp the centered position so a wide tip near the right/left edge
      // doesn't render off-screen. Assumes tipStyle.maxWidth (or a 240
      // fallback for unstyled tips); 8px viewport padding on each side.
      const tipMaxW=(tipStyle&&tipStyle.maxWidth)||240;
      const halfW=tipMaxW/2+8;
      const clampedX=Math.max(halfW,Math.min(portalPos.centerX,window.innerWidth-halfW));
      const wrapWS=(tipStyle&&tipStyle.whiteSpace)?tipStyle.whiteSpace:"nowrap";
      return ReactDOM.createPortal(<div style={{position:"fixed",...(above?{top:portalPos.top-_gap}:{top:portalPos.bottom+_gap}),...(align==="right"?{right:Math.max(0,window.innerWidth-portalPos.right+(rightInset||0)),transform:above?"translateY(-100%)":"none"}:align==="left"?{left:portalPos.left,transform:above?"translateY(-100%)":"none"}:{left:clampedX,transform:above?"translate(-50%,-100%)":"translateX(-50%)"}),whiteSpace:wrapWS,pointerEvents:"none",zIndex:99999}}>{tip}</div>,document.body);
    })()}
  </div>;
}

// ── Toast notification ──────────────────────────────────────
function Toast({msg,onDone}){useEffect(()=>{const t=setTimeout(onDone,2500);return()=>clearTimeout(t);},[]);return<div className="toast"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#22c55e" strokeWidth="2.5" strokeLinecap="round"><polyline points="20 6 9 17 4 12"/></svg>{toTitleCase(msg)}</div>;}

// ── Navigation triangle arrow ───────────────────────────────
function Tri({dir,disabled,size,opacity,onClick}){const sz=size||22;const baseOp=disabled?.10:(opacity||.25);const[hov,setHov]=useState(false);return<span style={{display:"inline-flex",alignItems:"center",justifyContent:"center",opacity:hov&&!disabled?.55:baseOp,cursor:disabled?"default":"pointer",transition:"opacity .15s"}} onClick={onClick} onMouseEnter={()=>!disabled&&setHov(true)} onMouseLeave={()=>setHov(false)}><svg width={sz} height={sz} viewBox="0 0 24 24" fill="white" stroke="none"><polygon points={dir==="left"?"17,3 7,12 17,21":"7,3 17,12 7,21"}/></svg></span>;}

// ── Multi-value display (comma + overflow count) ───────────
function FmtMulti({items,countColor}){
  const ref=useRef(null);const[vis,setVis]=useState(1);const GAP=4;
  const measure=()=>{
    if(!ref.current||!items||items.length<=1){setVis(items?items.length:0);return;}
    const el=ref.current;const totalW=el.getBoundingClientRect().width;if(!totalW)return;
    const cs=getComputedStyle(el);const cv=document.createElement("canvas").getContext("2d");
    cv.font=cs.fontWeight+" "+cs.fontSize+" "+cs.fontFamily;
    const sepW=cv.measureText(", ").width;
    let used=0;let fit=0;
    for(let i=0;i<items.length;i++){
      const iw=cv.measureText(items[i]).width;
      const rem=items.length-(i+1);
      const cw=rem>0?cv.measureText("+"+rem).width+GAP:0;
      const need=(i>0?sepW:0)+iw+cw;
      if(used+need<=totalW||i===0){used+=(i>0?sepW:0)+iw;fit=i+1;}else break;
    }
    setVis(fit);
  };
  React.useLayoutEffect(measure,[items]);
  React.useEffect(()=>{if(!ref.current)return;const ro=new ResizeObserver(measure);ro.observe(ref.current);return()=>ro.disconnect();},[items]);
  if(!items||!items.length)return null;
  const shown=items.slice(0,vis);const rem=items.length-vis;
  return<span ref={ref} style={{display:"flex",alignItems:"center",minWidth:0,overflow:"hidden",whiteSpace:"nowrap"}}>
    <span style={{overflow:"hidden",textOverflow:"ellipsis",minWidth:0}}>{shown.join(", ")}</span>
    {rem>0&&<span style={{flexShrink:0,fontWeight:600,color:countColor||"#94a3b8",marginLeft:GAP,whiteSpace:"nowrap"}}>+{rem}</span>}
  </span>;
}

// ES module exports — legacy social-marketing.tsx imports these by name.
// Also expose on window so any other legacy code still reaching for
// window.Tip / window.Toast continues to work without modification.
export { PLUSSVG, CHKSVG, AV, SDot, PhI, Modal, useDrop, DdFooter, DdManageFooter, Tip, Toast, Tri, FmtMulti };
Object.assign(window, { PLUSSVG, CHKSVG, AV, SDot, PhI, Modal, useDrop, DdFooter, DdManageFooter, Tip, Toast, Tri, FmtMulti });
