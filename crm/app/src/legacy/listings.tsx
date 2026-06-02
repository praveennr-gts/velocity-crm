// @ts-nocheck
/* eslint-disable */
// Verbatim port of crm/js/listings.jsx (Mike's migration pattern — copy
// the legacy component byte-for-byte rather than rebuild it). The ONLY
// changes vs the original are: this import header (replacing the original
// `const {useState,...} = React;` global-scope destructure) and the
// `export { ... }` line appended at the very bottom. Everything between is
// the original source unchanged.
import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { Ic, ActIc } from '../components/Ic';
import { useDrop, CHKSVG } from './ui';
import QuickActions from '../components/QuickActions';
import EmailComposer from '../components/modals/EmailComposer';
import ActivityModalShared from '../components/modals/ActivityModal';
import ListingDetailOverlay from './listing-detail-overlay';
import { TXT, TXTSUB, TXTNAME, DD_WRAP_OPEN } from '../lib/constants';
import { PFLIO_CFG, QUICK_ACTS } from '../lib/listings-constants';
import { uid, deriveActivityStatus, LST_STAT_CLR, LST_THUMB_BGCLR, mkL, LISTING_DATA, LD_PP, CARD } from '../lib/listings-data';
const LISTING_IMGS=[
  "https://images.pexels.com/photos/1396122/pexels-photo-1396122.jpeg?auto=compress&cs=tinysrgb&w=84&h=60&fit=crop",
  "https://images.pexels.com/photos/106399/pexels-photo-106399.jpeg?auto=compress&cs=tinysrgb&w=84&h=60&fit=crop",
  "https://images.pexels.com/photos/323780/pexels-photo-323780.jpeg?auto=compress&cs=tinysrgb&w=84&h=60&fit=crop",
  "https://images.pexels.com/photos/259580/pexels-photo-259580.jpeg?auto=compress&cs=tinysrgb&w=84&h=60&fit=crop",
  "https://images.pexels.com/photos/280229/pexels-photo-280229.jpeg?auto=compress&cs=tinysrgb&w=84&h=60&fit=crop",
  "https://images.pexels.com/photos/1029599/pexels-photo-1029599.jpeg?auto=compress&cs=tinysrgb&w=84&h=60&fit=crop",
  "https://images.pexels.com/photos/276724/pexels-photo-276724.jpeg?auto=compress&cs=tinysrgb&w=84&h=60&fit=crop",
  "https://images.pexels.com/photos/186077/pexels-photo-186077.jpeg?auto=compress&cs=tinysrgb&w=84&h=60&fit=crop",
  "https://images.pexels.com/photos/1571460/pexels-photo-1571460.jpeg?auto=compress&cs=tinysrgb&w=84&h=60&fit=crop",
  "https://images.pexels.com/photos/2844556/pexels-photo-2844556.jpeg?auto=compress&cs=tinysrgb&w=84&h=60&fit=crop",
  "https://images.pexels.com/photos/1643383/pexels-photo-1643383.jpeg?auto=compress&cs=tinysrgb&w=84&h=60&fit=crop",
  "https://images.pexels.com/photos/2119713/pexels-photo-2119713.jpeg?auto=compress&cs=tinysrgb&w=84&h=60&fit=crop",
  "https://images.pexels.com/photos/439391/pexels-photo-439391.jpeg?auto=compress&cs=tinysrgb&w=84&h=60&fit=crop",
  "https://images.pexels.com/photos/1029604/pexels-photo-1029604.jpeg?auto=compress&cs=tinysrgb&w=84&h=60&fit=crop",
  "https://images.pexels.com/photos/2506990/pexels-photo-2506990.jpeg?auto=compress&cs=tinysrgb&w=84&h=60&fit=crop",
];
const LISTING_IMGS_LG=[
  "https://images.pexels.com/photos/1396122/pexels-photo-1396122.jpeg?auto=compress&cs=tinysrgb&w=480&h=320&fit=crop",
  "https://images.pexels.com/photos/106399/pexels-photo-106399.jpeg?auto=compress&cs=tinysrgb&w=480&h=320&fit=crop",
  "https://images.pexels.com/photos/323780/pexels-photo-323780.jpeg?auto=compress&cs=tinysrgb&w=480&h=320&fit=crop",
  "https://images.pexels.com/photos/259580/pexels-photo-259580.jpeg?auto=compress&cs=tinysrgb&w=480&h=320&fit=crop",
  "https://images.pexels.com/photos/280229/pexels-photo-280229.jpeg?auto=compress&cs=tinysrgb&w=480&h=320&fit=crop",
  "https://images.pexels.com/photos/1029599/pexels-photo-1029599.jpeg?auto=compress&cs=tinysrgb&w=480&h=320&fit=crop",
  "https://images.pexels.com/photos/276724/pexels-photo-276724.jpeg?auto=compress&cs=tinysrgb&w=480&h=320&fit=crop",
  "https://images.pexels.com/photos/186077/pexels-photo-186077.jpeg?auto=compress&cs=tinysrgb&w=480&h=320&fit=crop",
  "https://images.pexels.com/photos/1571460/pexels-photo-1571460.jpeg?auto=compress&cs=tinysrgb&w=480&h=320&fit=crop",
  "https://images.pexels.com/photos/2844556/pexels-photo-2844556.jpeg?auto=compress&cs=tinysrgb&w=480&h=320&fit=crop",
  "https://images.pexels.com/photos/1643383/pexels-photo-1643383.jpeg?auto=compress&cs=tinysrgb&w=480&h=320&fit=crop",
  "https://images.pexels.com/photos/2119713/pexels-photo-2119713.jpeg?auto=compress&cs=tinysrgb&w=480&h=320&fit=crop",
  "https://images.pexels.com/photos/439391/pexels-photo-439391.jpeg?auto=compress&cs=tinysrgb&w=480&h=320&fit=crop",
  "https://images.pexels.com/photos/1029604/pexels-photo-1029604.jpeg?auto=compress&cs=tinysrgb&w=480&h=320&fit=crop",
  "https://images.pexels.com/photos/2506990/pexels-photo-2506990.jpeg?auto=compress&cs=tinysrgb&w=480&h=320&fit=crop",
];
const PRICE_RANGE_MAX=10000000;
const PRICE_RANGE_STEP=50000;
const SQFT_RANGE_MAX=10000;
const SQFT_RANGE_STEP=50;
const ACRES_RANGE_MAX=100;
const ACRES_RANGE_STEP=0.25;
const priceFmtShort=v=>{if(v>=1000000)return"$"+(Math.round(v/100000)/10)+"M";if(v>=1000)return"$"+Math.round(v/1000)+"K";return"$"+v;};
const priceFilterText=v=>{if(!v)return"";if(typeof v==="string")return v;const min=v.min||0;const max=v.max>=PRICE_RANGE_MAX?"":v.max;return`${min?priceFmtShort(min):"Min"} - ${max?priceFmtShort(max):"Max"}`;};
const normPriceValue=v=>typeof v==="object"&&v?{min:Math.max(0,Math.min(v.min??0,PRICE_RANGE_MAX)),max:Math.max(0,Math.min(v.max??PRICE_RANGE_MAX,PRICE_RANGE_MAX))}:{min:0,max:PRICE_RANGE_MAX};
const sqftFilterText=v=>{if(!v)return"";const min=v.min||0;const max=v.max>=SQFT_RANGE_MAX?"":v.max;return`${min?min.toLocaleString():"Min"} - ${max?max.toLocaleString():"Max"} sq ft`;};
const normSqftValue=v=>typeof v==="object"&&v?{min:Math.max(0,Math.min(v.min??0,SQFT_RANGE_MAX)),max:Math.max(0,Math.min(v.max??SQFT_RANGE_MAX,SQFT_RANGE_MAX))}:{min:0,max:SQFT_RANGE_MAX};
const acresFilterText=v=>{if(!v)return"";const min=v.min||0;const max=v.max>=ACRES_RANGE_MAX?"":v.max;return`${min?min.toFixed(min%1?2:0):"Min"} - ${max?max.toFixed(max%1?2:0):"Max"} acres`;};
const normAcresValue=v=>typeof v==="object"&&v?{min:Math.max(0,Math.min(v.min??0,ACRES_RANGE_MAX)),max:Math.max(0,Math.min(v.max??ACRES_RANGE_MAX,ACRES_RANGE_MAX))}:{min:0,max:ACRES_RANGE_MAX};
const multiFilterText=v=>Array.isArray(v)&&v.length?v.join(", "):"";

// Listing row thumbnail with a hover-triggered image carousel.
// On hover the thumb shows a floating preview (positioned via fixed coords so
// it can break out of the table's overflow) with the property's BD/BR · SF ·
// price stat bar, the address, and prev/next chevrons cycling through
// LISTING_IMGS_LG. A short close delay + onMouseEnter on the preview itself
// lets the user move from thumb → preview without losing the hover state.
function ListingThumbHover({listing,imgIndex,thumbStyle}){
  const[open,setOpen]=useState(false);
  const[ci,setCi]=useState(0);
  const[pos,setPos]=useState(null);
  const closeTimer=useRef(null);
  const thumbRef=useRef(null);
  const N=LISTING_IMGS_LG.length;
  const W=300,H=223;
  const cancelClose=()=>{if(closeTimer.current){clearTimeout(closeTimer.current);closeTimer.current=null;}};
  const scheduleClose=()=>{cancelClose();closeTimer.current=setTimeout(()=>{setOpen(false);setCi(0);},120);};
  const openNow=()=>{
    cancelClose();
    const r=thumbRef.current&&thumbRef.current.getBoundingClientRect();
    if(!r)return;
    let left=r.right+10,top=r.top+r.height/2-H/2;
    if(left+W>window.innerWidth-12)left=r.left-W-10;
    if(top<12)top=12;
    if(top+H>window.innerHeight-12)top=window.innerHeight-H-12;
    setPos({left,top});setOpen(true);
  };
  useEffect(()=>()=>cancelClose(),[]);
  const baseThumb=thumbStyle||{width:48,height:34,borderRadius:4};
  return<div ref={thumbRef} onMouseEnter={openNow} onMouseLeave={scheduleClose} style={{...baseThumb,overflow:"hidden",background:"#e2e8f0",flexShrink:0,position:"relative",cursor:"pointer"}}>
    <img src={LISTING_IMGS[imgIndex%LISTING_IMGS.length]} alt="" style={{width:"100%",height:"100%",objectFit:"cover",display:"block"}}/>
    {open&&pos&&<div onMouseEnter={cancelClose} onMouseLeave={scheduleClose} style={{position:"fixed",left:pos.left,top:pos.top,width:W,height:H,background:"#0d1628",borderRadius:6,overflow:"hidden",boxShadow:"0 18px 40px rgba(0,0,0,.4)",zIndex:1000}}>
      <img src={LISTING_IMGS_LG[(imgIndex+ci)%N]} alt="" style={{width:"100%",height:"100%",objectFit:"cover",display:"block"}}/>
      <div style={{position:"absolute",left:0,right:0,top:0,height:22,background:"rgba(0,0,0,0.55)",display:"flex",alignItems:"center",justifyContent:"space-between",padding:"0 10px",color:"#fff",fontSize:9,fontWeight:700,letterSpacing:".03em",fontFamily:"'Montserrat',sans-serif"}}>
        <span>{listing.beds}BD/{listing.baths}BR</span>
        <span>{listing.sqft.toLocaleString()} SF</span>
        <span>{"$"+listing.price.toLocaleString()}</span>
      </div>
      <div style={{position:"absolute",left:0,right:0,bottom:0,height:30,background:"rgba(0,0,0,0.55)",color:"#fff",display:"flex",alignItems:"center",justifyContent:"center",padding:"0 10px"}}>
        <span style={{fontSize:11,fontWeight:600,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>{listing.addr}</span>
      </div>
      <button type="button" onClick={e=>{e.stopPropagation();setCi(c=>(c-1+N)%N);}} aria-label="Previous" style={{position:"absolute",left:6,top:"50%",transform:"translateY(-50%)",width:26,height:26,borderRadius:"50%",background:"rgba(0,0,0,.45)",border:"none",cursor:"pointer",display:"flex",alignItems:"center",justifyContent:"center",color:"#fff",boxShadow:"0 2px 6px rgba(0,0,0,.18)"}}>
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="15 18 9 12 15 6"/></svg>
      </button>
      <button type="button" onClick={e=>{e.stopPropagation();setCi(c=>(c+1)%N);}} aria-label="Next" style={{position:"absolute",right:6,top:"50%",transform:"translateY(-50%)",width:26,height:26,borderRadius:"50%",background:"rgba(0,0,0,.45)",border:"none",cursor:"pointer",display:"flex",alignItems:"center",justifyContent:"center",color:"#fff",boxShadow:"0 2px 6px rgba(0,0,0,.18)"}}>
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="9 18 15 12 9 6"/></svg>
      </button>
    </div>}
  </div>;
}

function PflioBadge({val}){if(!val)return<div style={{width:13,height:13,border:"1.5px solid #d1d5db",borderRadius:3,background:"#fff"}}/>;const c=PFLIO_CFG[val]||{c:"#94a3b8"};return<div style={{display:"flex",alignItems:"center",gap:6}}><div style={{width:12,height:12,borderRadius:3,background:c.c,flexShrink:0}}/><span style={{fontSize:12,color:TXT}}>{val}</span></div>;}

function ListingRowActions({onAction}){
  const r=useRef(null);const[o,setO]=useDrop(r);const[pos,setPos]=useState({});
  const doOpen=e=>{e.stopPropagation();if(!o&&r.current){const rect=r.current.getBoundingClientRect();const flipUp=rect.bottom+260>window.innerHeight;if(flipUp){setPos({bottom:window.innerHeight-rect.top+4,right:window.innerWidth-rect.right});}else{setPos({top:rect.bottom+4,right:window.innerWidth-rect.right});}}setO(!o);};
  return<div ref={r} style={{display:"inline-block"}}><div className="aicon" title="Actions" onClick={doOpen} style={o?{background:"var(--primary)",borderColor:"var(--primary)",color:"#fff"}:{}}><Ic name="List" size={11}/></div>{o&&<div style={{position:"fixed",...pos,background:"#fff",border:"1px solid #d4d4e8",borderRadius:8,boxShadow:"0 8px 24px rgba(0,0,0,.12)",zIndex:200,width:120,overflow:"hidden"}} onClick={e=>e.stopPropagation()}>{QUICK_ACTS.map((a,idx)=><React.Fragment key={a.key}><div style={{display:"flex",alignItems:"center",gap:8,padding:"7px 10px",cursor:"pointer",fontSize:12,fontWeight:500,color:"#94a3b8",transition:"all .15s"}} onMouseEnter={e=>{e.currentTarget.style.background="#f4f3fb";e.currentTarget.style.color="#5e6a9a";}} onMouseLeave={e=>{e.currentTarget.style.background="";e.currentTarget.style.color="#94a3b8";}} onClick={()=>{setO(false);onAction(a.key);}}>{a.icon()}{a.label}</div>{idx<QUICK_ACTS.length-1&&<div style={{height:1,background:"#e8eaef"}}/>}</React.Fragment>)}</div>}</div>;
}

const PFLIO_OPTIONS=["Suggested","Interested","Go Tour","Toured","Uninterested"];
const LAIC_TO_ACT={Mail:"email",Send:"email",Globe:"email",Mobile:"call",Video:"meeting",Home:"tour",CheckSquare:"task"};
const LAIC_TO_TYPE={Mail:"Email",Send:"Email",Globe:"Email",Mobile:"Call",Video:"Meeting",Home:"Tour",CheckSquare:"Task"};
function PflioCell({value,onUpdate}){
  const r=useRef(null);const[o,setO]=useDrop(r);const[flip,setFlip]=useState(false);
  const isEmpty=!value;const allOpts=[...PFLIO_OPTIONS,"None"];const SW=130;
  const doOpen=e=>{e.stopPropagation();if(!o&&r.current){const rect=r.current.getBoundingClientRect();setFlip(rect.bottom+220>window.innerHeight);}setO(!o);};
  return<div ref={r} style={{position:"relative",width:SW,...(o?DD_WRAP_OPEN:{})}}>
    <div className={"st-cell"+(o?(flip?" st-open-up":" st-open"):"")} onClick={doOpen}>
      {isEmpty?<div style={{width:12,height:12,border:"1.5px solid #d1d5db",borderRadius:3,background:"#fff",flexShrink:0}}/>:<div style={{width:12,height:12,borderRadius:3,background:(PFLIO_CFG[value]||{c:"#94a3b8"}).c,flexShrink:0}}/>}
      {!isEmpty&&<span style={{fontSize:12,color:TXT,flex:1,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>{value}</span>}
      {isEmpty&&<span style={{flex:1}}/>}
      <span className="arr" style={{color:"#94a3b8"}}><Ic name="ChevronDown" size={12}/></span>
    </div>
    {o&&<div style={{position:"absolute",left:0,right:0,background:"#fff",border:"1px solid #d4d4e8",zIndex:50,...(flip?{bottom:"100%",borderBottom:"none",borderRadius:"6px 6px 0 0"}:{top:"100%",borderTop:"none",borderRadius:"0 0 6px 6px"})}} onClick={e=>e.stopPropagation()}>
      {allOpts.filter(s=>{const isNone=s==="None";return!(isNone?isEmpty:value===s);}).map((s,idx,arr)=>{const isNone=s==="None";const c=isNone?null:(PFLIO_CFG[s]||{c:"#94a3b8"}).c;return<React.Fragment key={s}><div style={{display:"flex",alignItems:"center",gap:8,padding:"9px 10px",cursor:"pointer",fontSize:12,color:TXT,transition:"background .15s",whiteSpace:"nowrap"}} onMouseEnter={e=>{e.currentTarget.style.background="#f5f3ff";}} onMouseLeave={e=>{e.currentTarget.style.background="";}} onClick={()=>{onUpdate(isNone?"":s);setO(false);}}>
        {isNone?<div style={{width:12,height:12,border:"1.5px solid #d1d5db",borderRadius:3,background:"#fff",flexShrink:0}}/>:<div style={{width:12,height:12,borderRadius:3,background:c,flexShrink:0}}/>}
        <span>{s}</span>
      </div>{idx<arr.length-1&&<div style={{height:1,background:"#e8eaef"}}/>}</React.Fragment>;})}
    </div>}
  </div>;
}

const SUGGEST_EMAIL_THEMES={
  Navy:{shell:"#1e3a5f",accent:"#0d315d",button:"#172a72",footer:"#05080f"},
  Slate:{shell:"#32415e",accent:"#32415e",button:"#44537d",footer:"#111827"},
  Emerald:{shell:"#114b43",accent:"#114b43",button:"#0f766e",footer:"#0b1210"},
};
const SUGGEST_EMAIL_COPY={
  Professional:{
    intro:"I searched properties for sale in {location} based on your search criteria and selected these listings for you to review.",
    followup:"Let me know which homes stand out and I can schedule a private tour or send additional comparables.",
  },
  Warm:{
    intro:"I pulled together a fresh set of homes in {location} that I think align well with what you're looking for.",
    followup:"Tell me which ones you like most and I will line up next steps, from extra details to in-person tours.",
  },
  Concise:{
    intro:"Here are the listings in {location} that best match your current search.",
    followup:"Reply with your favorites and I will take it from there.",
  },
};

function PreviewDropdown({value,options,onChange,minWidth=120,maxFlex=180,label}){
  const r=useRef(null);const[o,setO]=useState(false);
  useEffect(()=>{const h=e=>{r.current&&!r.current.contains(e.target)&&setO(false);};document.addEventListener("mousedown",h);return()=>document.removeEventListener("mousedown",h);},[]);
  return <div ref={r} style={{position:"relative",flex:"0 1 "+maxFlex+"px",minWidth}}>
    <button type="button" onClick={()=>setO(!o)} style={{width:"100%",height:36,border:"1px solid #e2e8f0",borderRadius:6,padding:"0 12px",fontSize:13,color:"#334155",background:"#fff",outline:"none",cursor:"pointer",fontFamily:"'Open Sans',sans-serif",display:"flex",alignItems:"center",justifyContent:"space-between",gap:8}}>
      <span style={{whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis",color:label?"#94a3b8":"#334155"}}>{label||value}</span>
      <span style={{color:"#94a3b8",transition:"transform .2s",transform:o?"rotate(180deg)":"",display:"flex",flexShrink:0}}><Ic name="ChevronDown" size={15}/></span>
    </button>
    {o&&<div style={{position:"absolute",top:"calc(100% + 4px)",left:0,right:0,background:"#fff",border:"1px solid #e2e8f0",borderRadius:6,boxShadow:"0 8px 20px rgba(15,23,32,.12)",zIndex:20,overflow:"hidden"}}>
      {options.map(opt=><div key={opt} onClick={()=>{onChange(opt);setO(false);}} style={{padding:"9px 12px",fontSize:13,color:value===opt?"#0f1f75":"#334155",fontWeight:value===opt?600:400,cursor:"pointer",background:value===opt?"#f4f6fb":"#fff"}} onMouseEnter={e=>{if(value!==opt)e.currentTarget.style.background="#f8faff";}} onMouseLeave={e=>{if(value!==opt)e.currentTarget.style.background="#fff";}}>{opt}</div>)}
    </div>}
  </div>;
}

// ── Marketing modal shared style tokens (matches Contact Form) ──
const MK_HC="#94a3b8";
const MK_CARD={background:"#fff",borderRadius:10,border:"1px solid #d5d9e2",overflow:"hidden",boxShadow:"0 1px 3px rgba(0,0,0,.04)",marginBottom:18};
const MK_CARD_OPEN={background:"#fff",borderRadius:10,border:"1px solid #d5d9e2",boxShadow:"0 1px 3px rgba(0,0,0,.04)",marginBottom:18};
const MK_HDR={display:"flex",alignItems:"center",padding:"0 16px",background:"#eef1f6",height:42,boxSizing:"border-box",borderBottom:"1px solid #d5d9e2",gap:8};
const MK_HDR_LBL={fontSize:12,fontWeight:700,color:MK_HC,textTransform:"uppercase",letterSpacing:".3px"};
const MK_INPUT_ROW={display:"flex",alignItems:"center",gap:8,minHeight:42,padding:"0 16px",borderBottom:"1px solid #e5e7eb",background:"#fff"};
const MK_LISTING_ROW=(alt)=>({display:"flex",alignItems:"center",gap:12,padding:"10px 14px",borderBottom:"1px solid #e5e7eb",background:alt?"#f9fafb":"#fff"});
const MK_REMOVE_BTN={width:24,height:24,border:"1px solid #d5d9e2",borderRadius:6,background:"#fff",color:"#94a3b8",display:"flex",alignItems:"center",justifyContent:"center",cursor:"pointer",flexShrink:0,transition:"all .15s"};
const mkRemoveBtnHover=e=>{e.currentTarget.style.borderColor="#5a52e0";e.currentTarget.style.color="#5a52e0";e.currentTarget.style.background="#f5f3ff";};
const mkRemoveBtnLeave=e=>{e.currentTarget.style.borderColor="#d5d9e2";e.currentTarget.style.color="#94a3b8";e.currentTarget.style.background="#fff";};
const MK_SEND_BTN={height:32,padding:"0 14px",fontSize:11,fontWeight:600,letterSpacing:".04em",border:"1px solid #b0b8c4",borderRadius:5,background:"#f8f9fb",color:"#a0a8b8",cursor:"pointer",display:"inline-flex",alignItems:"center",justifyContent:"center",gap:8,transition:"all .15s",textTransform:"uppercase"};
const mkSendBtnHover=e=>{e.currentTarget.style.background="#5a52e0";e.currentTarget.style.color="#fff";e.currentTarget.style.borderColor="#5a52e0";const svg=e.currentTarget.querySelector("svg");if(svg)svg.style.color="#fff";};
const mkSendBtnLeave=e=>{e.currentTarget.style.background="#f8f9fb";e.currentTarget.style.color="#a0a8b8";e.currentTarget.style.borderColor="#b0b8c4";const svg=e.currentTarget.querySelector("svg");if(svg)svg.style.color="#a0a8b8";};

function MkHeader({icon,title,onClose}){
return<div style={{background:"#5a52e0",padding:"16px 18px",display:"flex",alignItems:"center",gap:8,flexShrink:0,WebkitFontSmoothing:"antialiased"}}>
  <span style={{color:"#fff",display:"flex"}}><Ic name={icon} size={15} style={{color:"#fff"}}/></span>
  <span style={{fontSize:12,fontWeight:700,color:"#fff",letterSpacing:".3px",textTransform:"uppercase",flex:1}}>{title}</span>
  <div style={{cursor:"pointer",color:"rgba(255,255,255,.85)",display:"flex",borderRadius:4,padding:2,transition:"all .15s"}} onMouseEnter={e=>{e.currentTarget.style.color="#fff";e.currentTarget.style.background="rgba(255,255,255,.15)";}} onMouseLeave={e=>{e.currentTarget.style.color="rgba(255,255,255,.85)";e.currentTarget.style.background="transparent";}} onClick={onClose}><Ic name="X" size={15}/></div>
</div>;}

// Drag-to-reorder hook shared by the three marketing panes (Suggest, Email,
// Print). The parent owns selection via a Set (unordered); this hook keeps
// a local ordering on top, reconciling as listings are added/removed.
function useListingOrder(selectedListings){
  const[orderIds,setOrderIds]=useState(()=>selectedListings.map(l=>l.id));
  useEffect(()=>{
    setOrderIds(prev=>{
      const incoming=selectedListings.map(l=>l.id);
      const incomingSet=new Set(incoming);
      const kept=prev.filter(id=>incomingSet.has(id));
      const keptSet=new Set(kept);
      const appended=incoming.filter(id=>!keptSet.has(id));
      return[...kept,...appended];
    });
  },[selectedListings]);
  const orderedListings=useMemo(()=>{
    const byId=new Map(selectedListings.map(l=>[l.id,l]));
    return orderIds.map(id=>byId.get(id)).filter(Boolean);
  },[orderIds,selectedListings]);
  const[dragId,setDragId]=useState(null);
  const[dragOverId,setDragOverId]=useState(null);
  const rowProps=(id)=>({
    draggable:true,
    onDragStart:e=>{setDragId(id);try{e.dataTransfer.effectAllowed="move";e.dataTransfer.setData("text/plain",id);}catch(_){}},
    onDragOver:e=>{e.preventDefault();if(dragOverId!==id)setDragOverId(id);try{e.dataTransfer.dropEffect="move";}catch(_){}},
    onDrop:e=>{
      e.preventDefault();const from=dragId;setDragId(null);setDragOverId(null);
      if(!from||from===id)return;
      setOrderIds(prev=>{const next=prev.filter(x=>x!==from);const idx=next.indexOf(id);if(idx<0)return prev;next.splice(idx,0,from);return next;});
    },
    onDragLeave:()=>{if(dragOverId===id)setDragOverId(null);},
    onDragEnd:()=>{setDragId(null);setDragOverId(null);},
  });
  const classFor=(id)=>"pm-list-row"+(dragId===id?" pm-dragging":"")+(dragOverId===id&&dragId&&dragId!==id?" pm-drag-over":"");
  return{orderedListings,rowProps,classFor};
}
const LISTING_DRAG_STYLE=<style>{`
  .pm-list-row{position:relative;transition:opacity .15s,box-shadow .15s}
  .pm-list-row .pm-grip{opacity:0;transition:opacity .15s;cursor:grab;display:inline-flex;align-items:center;color:#94a3b8;position:absolute;left:-2px;top:50%;transform:translateY(-50%);pointer-events:none}
  .pm-list-row:hover .pm-grip{opacity:1;pointer-events:auto}
  .pm-list-row.pm-dragging{opacity:.4}
  .pm-list-row.pm-drag-over{box-shadow:inset 0 2px 0 #5a52e0}
  .pm-list-row .pm-grip:active{cursor:grabbing}
`}</style>;

function SuggestListingsPane({contact,selectedListings,onRemove,onAdd,onClose}){
const[q,setQ]=useState("");
const[messageMode,setMessageMode]=useState("Professional");
const[colorMode,setColorMode]=useState("Navy");
const[messageOpen,setMessageOpen]=useState(false);
const[customMessage,setCustomMessage]=useState("");
const lastAutoMsgRef=useRef("");
const[colorOpen,setColorOpen]=useState(false);
const[accentColor,setAccentColor]=useState("#0d2845");
const colorBtnRef=useRef(null);
useEffect(()=>{if(!colorOpen)return;const h=e=>{if(colorBtnRef.current&&!colorBtnRef.current.contains(e.target))setColorOpen(false);};document.addEventListener("mousedown",h);return()=>document.removeEventListener("mousedown",h);},[colorOpen]);
const[viewportW,setViewportW]=useState(typeof window!=="undefined"?window.innerWidth:1440);
useEffect(()=>{
  const onResize=()=>setViewportW(window.innerWidth);
  window.addEventListener("resize",onResize);
  return()=>window.removeEventListener("resize",onResize);
},[]);
const filteredSuggestions=useMemo(()=>{
  const nq=q.trim().toLowerCase();
  if(!nq)return [];
  return LISTING_DATA.filter(l=>!selectedListings.some(sel=>sel.id===l.id)&&(`${l.addr} ${l.city}`).toLowerCase().includes(nq)).slice(0,6);
},[q,selectedListings]);
const{orderedListings,rowProps:dragRowProps,classFor:dragClassFor}=useListingOrder(selectedListings);
const stacked=viewportW<1280;
const narrow=viewportW<768;
const theme=SUGGEST_EMAIL_THEMES[colorMode]||SUGGEST_EMAIL_THEMES.Navy;
const firstName=(contact.name||"Client").trim().split(/\s+/)[0]||"Client";
const listingCount=orderedListings.length;
const listingLabel=listingCount===1?"listing":"listings";
const locationLabel=orderedListings[0]?.city||contact.city||"your preferred area";
const copy=SUGGEST_EMAIL_COPY[messageMode]||SUGGEST_EMAIL_COPY.Professional;
const autoIntro=copy.intro.replace("{location}",locationLabel);
useEffect(()=>{if(customMessage===""||customMessage===lastAutoMsgRef.current){setCustomMessage(autoIntro);lastAutoMsgRef.current=autoIntro;}},[autoIntro]);
const introText=(customMessage.trim()||autoIntro);
const previewListings=orderedListings.slice(0,3);
const moreCount=Math.max(0,listingCount-previewListings.length);
const getListingImg=l=>{
  const idx=Math.max(0,LISTING_DATA.findIndex(x=>x.id===l.id));
  return LISTING_IMGS[idx%LISTING_IMGS.length];
};
const paneRowStyle={display:"flex",alignItems:"center",gap:12,padding:"10px 12px",borderTop:"1px solid #eceff5",background:"#fff"};
return<div style={{position:"fixed",left:0,right:0,top:0,bottom:74,zIndex:2000,display:"flex",alignItems:"stretch",justifyContent:"flex-start",pointerEvents:"none"}}>
  <div style={{width:stacked?"100%":"min(1120px,100vw)",height:"100%",background:"#f4f6fb",boxShadow:"18px 0 48px rgba(15,23,32,.2)",display:"flex",flexDirection:stacked?"column":"row",pointerEvents:"auto",overflow:stacked?"auto":"hidden"}}>
    <div style={{width:stacked?"100%":440,maxWidth:stacked?"none":500,minWidth:stacked?0:380,display:"flex",flexDirection:"column",borderRight:stacked?"none":"1px solid #d5d9e2",background:"#fff"}}>
      <MkHeader icon="ThumbsUp" title="Suggest Listings" onClose={onClose}/>
      <div style={{padding:"20px 24px 24px",overflow:stacked?"visible":"auto",flex:stacked?"0 0 auto":1,background:"#fff"}}>
        <div style={MK_CARD}>
          <div style={MK_HDR}><Ic name="TabUser" size={14} style={{color:MK_HC}}/><span style={MK_HDR_LBL}>Buyer</span></div>
          <div style={{...MK_INPUT_ROW,borderBottom:"none",fontSize:12,color:"#64748b"}}>{contact.name}</div>
        </div>
        <div style={MK_CARD_OPEN}>
          <div style={{...MK_HDR,borderRadius:"10px 10px 0 0"}}><Ic name="TabHome" size={14} style={{color:MK_HC}}/><span style={MK_HDR_LBL}>Listings</span></div>
          <div style={{position:"relative"}}>
            <div style={{...MK_INPUT_ROW,background:"#f9fafb"}}>
              <Ic name="Search" size={14} style={{color:MK_HC,flexShrink:0}}/>
              <input value={q} onChange={e=>setQ(e.target.value)} placeholder="Add Listing By Address" style={{border:"none",outline:"none",background:"transparent",flex:1,fontSize:12,color:"#64748b",fontFamily:"'Open Sans',sans-serif"}}/>
            </div>
            {!!filteredSuggestions.length&&<div style={{position:"absolute",left:0,right:0,top:42,background:"#fff",border:"1px solid #d5d9e2",borderRadius:8,boxShadow:"0 12px 28px rgba(15,23,32,.12)",zIndex:2,overflow:"hidden"}}>
              {filteredSuggestions.map((l,idx)=><div key={l.id} onClick={()=>{onAdd(l.id);setQ("");}} style={{padding:"10px 14px",fontSize:12,color:"#475569",cursor:"pointer",borderTop:idx?"1px solid #eef2f7":"none"}} onMouseEnter={e=>e.currentTarget.style.background="#f5f3ff"} onMouseLeave={e=>e.currentTarget.style.background="#fff"}>
                <div style={{fontWeight:600,color:"#334155"}}>{l.addr}</div>
                <div style={{fontSize:11,color:"#94a3b8"}}>{l.city}</div>
              </div>)}
            </div>}
          </div>
          <div>
            {LISTING_DRAG_STYLE}
            {orderedListings.map((l,i)=>{const isLast=i===orderedListings.length-1;return<div key={l.id} className={dragClassFor(l.id)} {...dragRowProps(l.id)} style={{...MK_LISTING_ROW(i%2),...(isLast?{borderBottom:"none",borderRadius:"0 0 10px 10px"}:{})}}>
              <span className="pm-grip" title="Drag to reorder" aria-label="Drag to reorder"><Ic name="MoreVertical" size={14}/></span>
              <div style={{width:64,height:46,borderRadius:4,overflow:"hidden",background:"#e2e8f0",flexShrink:0}}><img src={getListingImg(l)} alt="" style={{width:"100%",height:"100%",objectFit:"cover",display:"block"}}/></div>
              <div style={{flex:1,minWidth:0}}>
                <div style={{fontSize:12,color:"#334155",fontWeight:600,lineHeight:1.3}}>{l.addr}</div>
                <div style={{fontSize:11,color:"#94a3b8",lineHeight:1.3}}>{l.city}</div>
              </div>
              <div style={{fontSize:12,color:"#64748b",fontWeight:600,whiteSpace:"nowrap"}}>{"$"+l.price.toLocaleString()}</div>
              <button type="button" onClick={()=>onRemove(l.id)} style={MK_REMOVE_BTN} onMouseEnter={mkRemoveBtnHover} onMouseLeave={mkRemoveBtnLeave}><Ic name="X" size={11}/></button>
            </div>;})}
            {!orderedListings.length&&<div style={{padding:"18px 16px",fontSize:12,color:"#94a3b8",textAlign:"center",borderRadius:"0 0 10px 10px"}}>Select listings to suggest.</div>}
          </div>
        </div>
      </div>
    </div>
    <div style={{flex:1,minWidth:stacked?0:520,display:"flex",flexDirection:"column",background:"#f7f8fb"}}>
      <div style={{height:51,background:"#eef1f6",display:"flex",alignItems:"center",gap:10,padding:"0 16px",borderBottom:"1px solid #d5d9e2",flexShrink:0}}>
        <div style={{display:"flex",alignItems:"center",gap:8,flex:1,minWidth:0}}>
          <Ic name="Mail" size={14} style={{color:MK_HC}}/>
          <span style={MK_HDR_LBL}>Preview</span>
        </div>
        <button type="button" onClick={()=>setMessageOpen(o=>!o)} style={{height:36,border:"1px solid "+(messageOpen?"#5a52e0":"#e2e8f0"),borderRadius:6,padding:"0 12px",fontSize:13,color:"#94a3b8",background:"#fff",cursor:"pointer",fontFamily:"'Open Sans',sans-serif",display:"inline-flex",alignItems:"center",gap:8,minWidth:120,justifyContent:"space-between"}}>
          <span>Message</span>
          <span style={{color:"#94a3b8",transform:messageOpen?"rotate(180deg)":"",display:"flex",transition:"transform .2s"}}><Ic name="ChevronDown" size={15}/></span>
        </button>
        <div ref={colorBtnRef} style={{position:"relative"}}>
          <button type="button" onClick={()=>setColorOpen(o=>!o)} style={{height:36,border:"1px solid "+(colorOpen?"#5a52e0":"#e2e8f0"),borderRadius:6,padding:"0 12px",fontSize:13,color:"#94a3b8",background:"#fff",cursor:"pointer",fontFamily:"'Open Sans',sans-serif",display:"inline-flex",alignItems:"center",gap:8,minWidth:120,justifyContent:"space-between"}}>
            <span style={{display:"inline-flex",alignItems:"center",gap:8}}>
              <span style={{width:16,height:16,borderRadius:3,background:accentColor,border:"1px solid #d5d9e2",flexShrink:0}}/>
              <span>Color</span>
            </span>
            <span style={{color:"#94a3b8",transform:colorOpen?"rotate(180deg)":"",display:"flex",transition:"transform .2s"}}><Ic name="ChevronDown" size={15}/></span>
          </button>
          {colorOpen&&<div style={{position:"absolute",top:"calc(100% + 4px)",right:0,background:"#fff",border:"1px solid #e2e8f0",borderRadius:8,boxShadow:"0 8px 20px rgba(15,23,32,.12)",zIndex:30,padding:12,width:220}}>
            <div style={{display:"grid",gridTemplateColumns:"repeat(6,1fr)",gap:6,marginBottom:10}}>
              {["#0d2845","#1e3a5f","#5a52e0","#0f766e","#b45309","#9f1239","#1f2937","#7c3aed","#0369a1","#15803d","#c2410c","#be123c"].map(c=><button type="button" key={c} onClick={()=>setAccentColor(c)} style={{width:24,height:24,borderRadius:4,background:c,border:accentColor===c?"2px solid #5a52e0":"1px solid #d5d9e2",cursor:"pointer",padding:0}}/>)}
            </div>
            <label style={{display:"flex",alignItems:"center",gap:8,fontSize:12,color:"#475569"}}>
              <span>Custom</span>
              <input type="color" value={accentColor} onChange={e=>setAccentColor(e.target.value)} style={{width:36,height:28,border:"1px solid #d5d9e2",borderRadius:4,padding:0,background:"#fff",cursor:"pointer"}}/>
              <input type="text" value={accentColor} onChange={e=>setAccentColor(e.target.value)} style={{flex:1,minWidth:0,height:28,border:"1px solid #d5d9e2",borderRadius:4,padding:"0 8px",fontSize:12,fontFamily:"'Open Sans',sans-serif",color:"#334155",outline:"none"}}/>
            </label>
          </div>}
        </div>
        <div style={{flex:1,minWidth:0,display:"flex",justifyContent:"flex-end"}}>
          <button type="button" style={MK_SEND_BTN} onMouseEnter={mkSendBtnHover} onMouseLeave={mkSendBtnLeave}>
            <span>Send</span>
            <Ic name="Mail" size={13} style={{color:"#a0a8b8",transition:"color .15s"}}/>
          </button>
        </div>
      </div>
      <div style={{flex:stacked?"0 0 auto":1,overflow:stacked?"visible":"auto",padding:0,background:"#fff",position:"relative"}}>
        {messageOpen&&<div style={{padding:"14px 16px",background:"#eef1f6",borderBottom:"1px solid #d5d9e2",position:"relative"}}>
          <textarea value={customMessage} onChange={e=>setCustomMessage(e.target.value)} placeholder="Enter Message" style={{width:"100%",minHeight:120,padding:"12px 36px 12px 14px",border:"1px solid #d5d9e2",borderRadius:6,background:"#fff",fontFamily:"'Open Sans',sans-serif",fontSize:13,color:"#334155",resize:"vertical",outline:"none",boxSizing:"border-box"}}/>
          <button type="button" onClick={()=>setMessageOpen(false)} aria-label="Close" style={{position:"absolute",top:18,right:24,width:24,height:24,border:"none",background:"transparent",cursor:"pointer",display:"flex",alignItems:"center",justifyContent:"center",color:"#64748b"}}>
            <Ic name="Close" size={16}/>
          </button>
        </div>}
        <div style={{width:680,maxWidth:"100%",margin:0,border:"none",background:"#fff",boxShadow:"none"}}>
          {/* Agent header */}
          <div style={{display:"flex",alignItems:"stretch",borderBottom:"1px solid #e5e7eb",flexWrap:narrow?"wrap":"nowrap",background:"#fff"}}>
            <div style={{display:"flex",alignItems:"stretch",flexShrink:0}}>
              <div style={{width:narrow?96:100,height:narrow?120:125,overflow:"hidden",background:"#e2e8f0",flexShrink:0}}><img src="https://images.pexels.com/photos/3760263/pexels-photo-3760263.jpeg?auto=compress&cs=tinysrgb&w=240&h=300&fit=crop" alt="Mary Anderson" style={{width:"100%",height:"100%",objectFit:"cover",display:"block"}}/></div>
            </div>
            <div style={{flex:1,minWidth:0,padding:narrow?"14px 14px":"18px 22px 18px 28px",display:"flex",alignItems:"center",justifyContent:"space-between",gap:narrow?10:18,flexWrap:"wrap"}}>
              <div style={{minWidth:0}}>
                <div style={{fontSize:narrow?17:20,fontWeight:700,color:"#1f2937",lineHeight:1.15,marginBottom:3}}>Mary Anderson</div>
                <div style={{fontSize:12,color:"#6b7280",marginBottom:8}}>Goldcoast Sotheby's International Realty</div>
                <div style={{display:"flex",alignItems:"center",gap:8,fontSize:12,color:"#475569",marginBottom:3}}><Ic name="Phone" size={11} style={{color:"#6b7280"}}/><span>917-957-7554</span></div>
                <div style={{display:"flex",alignItems:"center",gap:8,fontSize:12,color:"#475569"}}><Ic name="Mobile" size={11} style={{color:"#6b7280"}}/><span>917-957-7556</span></div>
              </div>
              <div style={{textAlign:"right",flexShrink:0,display:"flex",flexDirection:"column",alignItems:"flex-end"}}>
                <div style={{fontSize:26,fontWeight:400,color:"#1f3a5f",letterSpacing:".01em",fontFamily:"'Times New Roman',serif",fontStyle:"italic",lineHeight:1}}>Sotheby's</div>
                <div style={{fontSize:9,fontWeight:700,color:"#1f3a5f",letterSpacing:".24em",marginTop:4}}>INTERNATIONAL REALTY</div>
              </div>
            </div>
          </div>
          {/* Navy banner */}
          <div style={{background:accentColor,color:"#fff",padding:narrow?"22px 16px":"30px 24px",textAlign:"center",fontSize:narrow?22:28,fontWeight:700,letterSpacing:".12em"}}>SUGGESTED LISTINGS</div>
          {/* Intro */}
          <div style={{background:"#eff1f4",padding:narrow?"22px 22px":"28px 56px"}}>
            <div style={{fontSize:13,color:"#374151",lineHeight:1.6,maxWidth:560,margin:"0 auto"}}>{introText}</div>
          </div>
          {/* CTA */}
          <div style={{padding:narrow?"30px 22px 18px":"40px 56px 22px",textAlign:"center",background:"#fff"}}>
            <div style={{fontSize:13,color:"#374151",marginBottom:18}}>Click the following button to view Suggested Listings</div>
            <button type="button" style={{height:48,padding:"0 26px",border:"none",borderRadius:4,background:accentColor,color:"#fff",display:"inline-flex",alignItems:"center",gap:14,fontSize:13,fontWeight:700,letterSpacing:".04em",textTransform:"uppercase",cursor:"pointer"}}>
              <Ic name="Search" size={14} style={{color:"#fff"}}/>
              <span>View {listingCount||0} Suggested Listings</span>
            </button>
          </div>
          {/* Status instructions */}
          <div style={{padding:narrow?"22px 22px 8px":"26px 56px 10px",textAlign:"center",fontSize:13,color:"#374151",lineHeight:1.55,maxWidth:600,margin:"0 auto"}}>Let me know your interest by changing the status of these listings from Suggested to: Interested, Go Tour, or Uninterested</div>
          {/* Status legend (vertical) */}
          <div style={{padding:narrow?"16px 22px 6px":"20px 56px 10px",display:"flex",justifyContent:"center"}}>
            <div style={{width:240,maxWidth:"100%",display:"flex",flexDirection:"column"}}>
              {[["Suggested","#f97316",false],["Interested","#f59e0b",true],["Go Tour","#22c55e",false],["Uninterested","#ef4444",false]].map(([label,color,active],si)=><div key={label} style={{position:"relative",display:"flex",alignItems:"center",gap:10,padding:"10px 14px",border:active?"1px solid #93b6da":"1px solid #e5e7eb",background:active?"#eaf2fb":"#fff",marginTop:si?-1:0,zIndex:active?1:0}}>
                <span style={{width:12,height:12,borderRadius:3,background:color,flexShrink:0}}/>
                <span style={{fontSize:12,color:"#374151"}}>{label}</span>
                {active&&<svg width="14" height="18" viewBox="0 0 14 18" style={{position:"absolute",right:-6,bottom:-2,fill:"#374151"}} xmlns="http://www.w3.org/2000/svg"><path d="M2 0v14l3.5-3.5L8 16l2-1-2.5-5.5H12L2 0z"/></svg>}
              </div>)}
            </div>
          </div>
          {/* Info rows */}
          <div style={{padding:narrow?"24px 22px 30px":"28px 56px 40px",display:"flex",flexDirection:"column",gap:14}}>
            <div style={{display:"flex",alignItems:"flex-start",gap:14,fontSize:13,color:"#374151"}}><Ic name="MessageBubble" size={15} style={{color:"#6b7280",flexShrink:0,marginTop:1}}/><span>Click the Chat to ask questions or add comments on listings.</span></div>
            <div style={{display:"flex",alignItems:"flex-start",gap:14,fontSize:13,color:"#374151"}}><Ic name="Heart" size={15} style={{color:"#6b7280",flexShrink:0,marginTop:1}}/><span>When searching other listings click the Heart to save and inform me of interested properties.</span></div>
          </div>
          {/* Footer */}
          <div style={{background:accentColor,color:"#fff",padding:narrow?"14px 18px":"16px 24px",display:"grid",gridTemplateColumns:narrow?"1fr":"1fr 1.4fr 1fr",alignItems:"center",gap:12,fontSize:11,lineHeight:1.5}}>
            <span style={{opacity:.85}}>Sent By GabrielsTechnology.com</span>
            <div style={{textAlign:"center"}}>
              <div style={{fontWeight:700,marginBottom:2}}>Golden Gate Sotheby's International Realty</div>
              <div style={{opacity:.85}}>405 Pacific Heights Drive</div>
              <div style={{opacity:.85}}>San Francisco, CA 94120</div>
            </div>
            <span style={{opacity:.85,textAlign:narrow?"left":"right"}}>Click Here to Unsubscribe</span>
          </div>
        </div>
      </div>
    </div>
  </div>
</div>;}

const EMAIL_TEMPLATES=[
  {key:"detail",label:"Property Detail",desc:"One Column Detail & Description"},
  {key:"single",label:"Property Gallery",desc:"Large Photo with Description"},
  {key:"showcase",label:"Listing Cards",desc:"Detailed Double Column"},
  {key:"gallery",label:"Gallery Showcase",desc:"Photo Centric Double Column"},
];
const EMAIL_TITLE_OPTIONS=["Property Showcase","New Listings","Featured Properties","Exclusive Listings","Market Update"];
const EMAIL_MSG_OPTIONS=["Professional","Warm","Concise"];
const EMAIL_COLOR_THEMES={
  Navy:{shell:"#1e3a5f",accent:"#0d315d",banner:"#1a2e4a",footer:"#05080f"},
  Slate:{shell:"#32415e",accent:"#3d4f6e",banner:"#2e3b52",footer:"#111827"},
  Emerald:{shell:"#114b43",accent:"#0f766e",banner:"#0e3f39",footer:"#0b1210"},
};
const EMAIL_DESCRIPTIONS=[
  "Your home in the sky. Construction is well underway. Aston Martin's first exclusively branded residential high rise with an estimated delivery in 2023. In this first exclusive development partnership with Aston Martin, the interiors are inspired by the brand's 105 year history, the interiors are inspired by the brand's 105 year history. DNA and esthetic through subtle details and craftsmanshi",
];

function EmailMarketingPane({contact,selectedListings,onRemove,onAdd,onClose}){
const[q,setQ]=useState("");
const[template,setTemplate]=useState("showcase");
const[titleMode,setTitleMode]=useState("Property Showcase");
const[titleOpen,setTitleOpen]=useState(false);
const[messageMode,setMessageMode]=useState("Professional");
const[messageOpen,setMessageOpen]=useState(false);
const[customMessage,setCustomMessage]=useState("");
const emLastAutoMsgRef=useRef("");
const[colorMode,setColorMode]=useState("Navy");
const[colorOpen,setColorOpen]=useState(false);
const[accentColor,setAccentColor]=useState("#0d315d");
const colorBtnRef=useRef(null);
useEffect(()=>{if(!colorOpen)return;const h=e=>{if(colorBtnRef.current&&!colorBtnRef.current.contains(e.target))setColorOpen(false);};document.addEventListener("mousedown",h);return()=>document.removeEventListener("mousedown",h);},[colorOpen]);
const[viewportW,setViewportW]=useState(typeof window!=="undefined"?window.innerWidth:1440);
useEffect(()=>{
  const onResize=()=>setViewportW(window.innerWidth);
  window.addEventListener("resize",onResize);
  return()=>window.removeEventListener("resize",onResize);
},[]);
const filteredSuggestions=useMemo(()=>{
  const nq=q.trim().toLowerCase();
  if(!nq)return [];
  return LISTING_DATA.filter(l=>!selectedListings.some(sel=>sel.id===l.id)&&(`${l.addr} ${l.city}`).toLowerCase().includes(nq)).slice(0,6);
},[q,selectedListings]);
const{orderedListings,rowProps:dragRowProps,classFor:dragClassFor}=useListingOrder(selectedListings);
const stacked=viewportW<1280;
const narrow=viewportW<768;
const theme=EMAIL_COLOR_THEMES[colorMode]||EMAIL_COLOR_THEMES.Navy;
const emLocationLabel=orderedListings[0]?.city||contact.city||"your preferred area";
const emAutoIntro="I'd like to share these properties in "+emLocationLabel+" — selected based on your preferences and ready for you to review.";
useEffect(()=>{if(customMessage===""||customMessage===emLastAutoMsgRef.current){setCustomMessage(emAutoIntro);emLastAutoMsgRef.current=emAutoIntro;}},[emAutoIntro]);
const emIntroText=(customMessage.trim()||emAutoIntro);
const getListingImg=l=>{
  const idx=Math.max(0,LISTING_DATA.findIndex(x=>x.id===l.id));
  return LISTING_IMGS[idx%LISTING_IMGS.length];
};
const getListingImgLg=l=>{
  const idx=Math.max(0,LISTING_DATA.findIndex(x=>x.id===l.id));
  return LISTING_IMGS_LG[idx%LISTING_IMGS_LG.length];
};
const paneRowStyle={display:"flex",alignItems:"center",gap:12,padding:"10px 12px",borderTop:"1px solid #eceff5",background:"#fff"};
const descText=EMAIL_DESCRIPTIONS[0];
const EMAIL_BADGES=["","","REDUCED","","OPEN HOUSE","","","NEW LISTING","","","","",""];
const getEmailBadge=l=>{const idx=Math.max(0,LISTING_DATA.findIndex(x=>x.id===l.id));return EMAIL_BADGES[idx%EMAIL_BADGES.length];};
const psf=l=>"$"+Math.round(l.price/Math.max(1,l.sqft)).toLocaleString();
const neighborhoodOf=l=>(l.city||"").split(",")[0].trim().toUpperCase();
const renderListingCard=(l,i)=>{
  const badge=getEmailBadge(l);
  // SHOWCASE — Property Showcase (image 1): 2-col, image top, white card body
  if(template==="showcase")return<div key={l.id} style={{background:"#fff",overflow:"hidden",breakInside:"avoid",marginBottom:15,boxShadow:"0 1px 0 rgba(0,0,0,.04)"}}>
    <div style={{height:240,background:"#dbe3f2",position:"relative"}}>
      <img src={getListingImgLg(l)} alt="" style={{width:"100%",height:"100%",objectFit:"cover",display:"block"}}/>
      {badge&&<div style={{position:"absolute",bottom:0,left:0,background:badge==="REDUCED"?"#c0392b":"#1e3a5f",color:"#fff",fontSize:10,fontWeight:700,letterSpacing:".08em",padding:"7px 14px"}}>{badge}</div>}
    </div>
    <div style={{border:"1px solid #ccc",borderTop:"none",overflow:"hidden"}}>
      <div style={{background:"#fff",padding:"14px 18px"}}>
        <div style={{fontSize:11,fontWeight:700,color:"#9aa6c0",letterSpacing:".12em",marginBottom:8}}>{neighborhoodOf(l)}</div>
        <div style={{fontSize:16,fontWeight:600,color:"#1f2937",marginBottom:1,letterSpacing:".005em",lineHeight:1.25,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>{l.addr}</div>
        <div style={{fontSize:12,color:"#4b5563",lineHeight:1.25}}>{l.city} 10021</div>
      </div>
      <div style={{background:"#f0f2f5",padding:"12px 18px",display:"flex",justifyContent:"space-between",alignItems:"flex-end",gap:14}}>
        <div style={{minWidth:0}}>
          <div style={{fontSize:11,color:"#4b5563",marginBottom:4}}>{l.beds} BD | {l.baths} BA | {l.sqft.toLocaleString()} SF</div>
          <div style={{fontSize:16,fontWeight:600,color:"#0d2b5c"}}>{"$"+l.price.toLocaleString()}</div>
        </div>
        <div style={{textAlign:"right",flexShrink:0}}>
          <div style={{fontSize:11,color:"#4b5563",marginBottom:4}}>{l.type}</div>
          <div style={{fontSize:16,fontWeight:600,color:"#1f2937"}}>{psf(l)}<span style={{fontSize:11,fontWeight:400,color:"#6b7280"}}>/SF</span></div>
        </div>
      </div>
    </div>
  </div>;
  // DETAIL — Listing Cards single column (image 2): horizontal, image left, content right
  if(template==="detail")return<div key={l.id} style={{display:narrow?"block":"flex",background:"#fff",marginBottom:0,borderBottom:"1px solid #eef1f6"}}>
    <div style={{width:narrow?"100%":"34%",height:narrow?180:undefined,minHeight:narrow?undefined:180,background:"#dbe3f2",flexShrink:0}}>
      <img src={getListingImgLg(l)} alt="" style={{width:"100%",height:"100%",objectFit:"cover",display:"block"}}/>
    </div>
    <div style={{flex:1,padding:"16px 22px",minWidth:0}}>
      <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start",marginBottom:10,gap:14}}>
        <div style={{minWidth:0}}><div style={{fontSize:14,fontWeight:700,color:"#334155",lineHeight:1.3}}>{l.addr}</div><div style={{fontSize:12,color:"#6b7280",marginTop:2}}>{l.city}</div></div>
        <div style={{textAlign:"right",flexShrink:0}}><div style={{fontSize:15,fontWeight:800,color:accentColor}}>{"$"+l.price.toLocaleString()}</div><div style={{fontSize:11,color:"#6b7280",marginTop:2}}>{l.type}</div></div>
      </div>
      <div style={{display:"flex",gap:6,flexWrap:"wrap",marginBottom:10}}>
        {[l.beds+" Bedrooms",l.baths+" Full Baths","2 Partial Baths",l.sqft.toLocaleString()+" SF"].map((pill,pi)=><div key={pi} style={{padding:"5px 12px",border:"1px solid #d1d5db",fontSize:11,color:"#475569",whiteSpace:"nowrap"}}>{pill}</div>)}
      </div>
      <div style={{fontSize:11.5,color:"#6b7280",lineHeight:1.55,overflow:"hidden",display:"-webkit-box",WebkitLineClamp:4,WebkitBoxOrient:"vertical"}}>{descText}<span style={{color:accentColor,fontWeight:600,cursor:"pointer"}}> More...</span></div>
    </div>
  </div>;
  // GALLERY — Photo Centric Double Column (image 3): photo fills card, top + bottom overlay strips
  if(template==="gallery")return<div key={l.id} style={{position:"relative",height:230,background:"#222",overflow:"hidden",breakInside:"avoid",marginBottom:15,borderRadius:8}}>
    <img src={getListingImgLg(l)} alt="" style={{width:"100%",height:"100%",objectFit:"cover",display:"block"}}/>
    {badge&&<div style={{position:"absolute",bottom:55,left:0,background:badge==="REDUCED"?"#c0392b":"#1e3a5f",color:"#fff",fontSize:10,fontWeight:700,letterSpacing:".08em",padding:"6px 14px"}}>{badge}</div>}
    <div style={{position:"absolute",top:0,left:0,right:0,background:"rgba(20,28,40,.55)",color:"#fff",display:"flex",justifyContent:"space-between",alignItems:"center",padding:"8px 14px",fontSize:11,fontWeight:600}}>
      <span>{l.beds}BD/{l.baths}BR</span>
      <span style={{opacity:.92}}>{l.sqft.toLocaleString()} SF</span>
      <span style={{fontWeight:700}}>{"$"+l.price.toLocaleString()}</span>
    </div>
    <div style={{position:"absolute",bottom:0,left:0,right:0,background:"rgba(20,28,40,.55)",color:"#fff",padding:"10px 14px",textAlign:"center"}}>
      <div style={{fontSize:13,fontWeight:700,letterSpacing:".01em"}}>{l.addr}</div>
      <div style={{fontSize:11,color:"#dbe3f2",marginTop:1}}>{l.city}</div>
    </div>
  </div>;
  // SINGLE — Property Gallery (image 4): full hero with bottom info band + description below
  return<div key={l.id} style={{background:"#fff",marginBottom:18}}>
    <div style={{position:"relative",height:425,background:"#222",overflow:"hidden"}}>
      <img src={getListingImgLg(l)} alt="" style={{width:"100%",height:"100%",objectFit:"cover",display:"block"}}/>
      {badge&&<div style={{position:"absolute",bottom:96,left:0,background:badge==="REDUCED"?"#c0392b":"#1e3a5f",color:"#fff",fontSize:12,fontWeight:700,letterSpacing:".12em",padding:"9px 18px"}}>{badge}</div>}
      <div style={{position:"absolute",left:0,right:0,bottom:0,background:"rgba(0,0,0,.55)",padding:"18px 24px",color:"#fff",display:"flex",alignItems:"center",justifyContent:"space-between",gap:18,flexWrap:"wrap"}}>
        <div style={{minWidth:0}}>
          <div style={{fontSize:26,fontWeight:600,letterSpacing:".005em",lineHeight:1.1}}>{l.addr}</div>
          <div style={{fontSize:13,color:"#dbe3f2",marginTop:6}}>{l.city}</div>
        </div>
        <div style={{textAlign:"right",flexShrink:0}}>
          <div style={{fontSize:26,fontWeight:600}}>{"$"+l.price.toLocaleString()}</div>
          <div style={{display:"flex",gap:18,fontSize:14,color:"#fff",marginTop:6,justifyContent:"flex-end",alignItems:"center"}}>
            <span style={{display:"inline-flex",alignItems:"center",gap:6}}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M2 4v16"/><path d="M2 8h18a2 2 0 0 1 2 2v10"/><path d="M2 17h20"/><path d="M6 8v9"/></svg>
              <span style={{fontWeight:600}}>{l.beds} BD</span>
            </span>
            <span style={{display:"inline-flex",alignItems:"center",gap:6}}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M9 6 6.5 3.5a1.5 1.5 0 0 0-1-.5C4.683 3 4 3.683 4 4.5V17a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-5"/><path d="M2 12h20"/><path d="m4 21 1-1.5"/><path d="m20 21-1-1.5"/></svg>
              <span style={{fontWeight:600}}>{l.baths} BA</span>
            </span>
          </div>
        </div>
      </div>
    </div>
    <div style={{padding:"18px 22px",background:"#f8f8f8",border:"1px solid #ccc"}}>
      <div style={{fontSize:13,color:"#6b7280",lineHeight:1.6,overflow:"hidden",display:"-webkit-box",WebkitLineClamp:4,WebkitBoxOrient:"vertical"}}>{descText}<span style={{color:"#64748b",cursor:"pointer"}}> ... <span style={{color:"#64748b",textDecoration:"underline"}}>Read more</span></span></div>
    </div>
  </div>;
};
const isDouble=template==="showcase"||template==="gallery";
const isSingle=template==="single";
const visibleListings=isSingle?orderedListings.slice(0,1):orderedListings;
return<div style={{position:"fixed",left:0,right:0,top:0,bottom:74,zIndex:2000,display:"flex",alignItems:"stretch",justifyContent:"flex-start",pointerEvents:"none"}}>
  <div style={{width:stacked?"100%":"min(1120px,100vw)",height:"100%",background:"#f4f6fb",boxShadow:"18px 0 48px rgba(15,23,32,.2)",display:"flex",flexDirection:stacked?"column":"row",pointerEvents:"auto",overflow:stacked?"auto":"hidden"}}>
    <div style={{width:stacked?"100%":440,maxWidth:stacked?"none":500,minWidth:stacked?0:380,display:"flex",flexDirection:"column",borderRight:stacked?"none":"1px solid #d5d9e2",background:"#fff"}}>
      <MkHeader icon="Mail" title="Email Marketing" onClose={onClose}/>
      <div style={{padding:"20px 24px 24px",overflow:stacked?"visible":"auto",flex:stacked?"0 0 auto":1,background:"#fff"}}>
        <div style={MK_CARD}>
          <div style={MK_HDR}><Ic name="TabUser" size={14} style={{color:MK_HC}}/><span style={MK_HDR_LBL}>Buyer</span></div>
          <div style={{...MK_INPUT_ROW,borderBottom:"none",fontSize:12,color:"#64748b"}}>{contact.name}</div>
        </div>
        <div style={MK_CARD}>
          <div style={MK_HDR}><Ic name="FileText" size={14} style={{color:MK_HC}}/><span style={MK_HDR_LBL}>Template</span></div>
          <div style={{padding:"10px 12px",display:"flex",flexDirection:"column",background:"#f9fafb"}}>
            {EMAIL_TEMPLATES.map((t,ti)=>{const sel=template===t.key;const isFirst=ti===0;const isLast=ti===EMAIL_TEMPLATES.length-1;const br=isFirst&&isLast?6:isFirst?"6px 6px 0 0":isLast?"0 0 6px 6px":0;return<div key={t.key} onClick={()=>setTemplate(t.key)} style={{display:"flex",alignItems:"center",gap:12,padding:"10px 14px",cursor:"pointer",border:sel?"1px solid #5a52e0":"1px solid #e5e7eb",borderRadius:br,background:sel?"#f5f3ff":"#fff",transition:"all .12s",boxShadow:sel?"0 0 0 1px #5a52e0":"none",position:"relative",marginTop:ti?-1:0,zIndex:sel?1:0}} onMouseEnter={e=>{if(!sel){e.currentTarget.style.borderColor="#c7c2f5";e.currentTarget.style.background="#fafaff";e.currentTarget.style.zIndex=1;}}} onMouseLeave={e=>{if(!sel){e.currentTarget.style.borderColor="#e5e7eb";e.currentTarget.style.background="#fff";e.currentTarget.style.zIndex=0;}}}>
              <div style={{width:16,height:16,borderRadius:"50%",border:sel?"2px solid #5a52e0":"2px solid #d1d5db",display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0,background:"#fff"}}>
                {sel&&<div style={{width:8,height:8,borderRadius:"50%",background:"#5a52e0"}}/>}
              </div>
              <div style={{flex:1,minWidth:0}}>
                <div style={{fontSize:12,fontWeight:600,color:"#334155"}}>{t.label}</div>
                <div style={{fontSize:11,color:"#94a3b8",marginTop:1}}>{t.desc}</div>
              </div>
            </div>;})}
          </div>
        </div>
        <div style={MK_CARD_OPEN}>
          <div style={{...MK_HDR,borderRadius:"10px 10px 0 0"}}><Ic name="TabHome" size={14} style={{color:MK_HC}}/><span style={MK_HDR_LBL}>Listings</span></div>
          <div style={{position:"relative"}}>
            <div style={{...MK_INPUT_ROW,background:"#f9fafb"}}>
              <Ic name="Search" size={14} style={{color:MK_HC,flexShrink:0}}/>
              <input value={q} onChange={e=>setQ(e.target.value)} placeholder="Add Listing By Address" style={{border:"none",outline:"none",background:"transparent",flex:1,fontSize:12,color:"#64748b",fontFamily:"'Open Sans',sans-serif"}}/>
            </div>
            {!!filteredSuggestions.length&&<div style={{position:"absolute",left:0,right:0,top:42,background:"#fff",border:"1px solid #d5d9e2",borderRadius:8,boxShadow:"0 12px 28px rgba(15,23,32,.12)",zIndex:2,overflow:"hidden"}}>
              {filteredSuggestions.map((l,idx)=><div key={l.id} onClick={()=>{onAdd(l.id);setQ("");}} style={{padding:"10px 14px",fontSize:12,color:"#475569",cursor:"pointer",borderTop:idx?"1px solid #eef2f7":"none"}} onMouseEnter={e=>e.currentTarget.style.background="#f5f3ff"} onMouseLeave={e=>e.currentTarget.style.background="#fff"}>
                <div style={{fontWeight:600,color:"#334155"}}>{l.addr}</div>
                <div style={{fontSize:11,color:"#94a3b8"}}>{l.city}</div>
              </div>)}
            </div>}
          </div>
          <div>
            {LISTING_DRAG_STYLE}
            {orderedListings.map((l,i)=>{const isLast=i===orderedListings.length-1;return<div key={l.id} className={dragClassFor(l.id)} {...dragRowProps(l.id)} style={{...MK_LISTING_ROW(i%2),...(isLast?{borderBottom:"none",borderRadius:"0 0 10px 10px"}:{})}}>
              <span className="pm-grip" title="Drag to reorder" aria-label="Drag to reorder"><Ic name="MoreVertical" size={14}/></span>
              <div style={{width:64,height:46,borderRadius:4,overflow:"hidden",background:"#e2e8f0",flexShrink:0}}><img src={getListingImg(l)} alt="" style={{width:"100%",height:"100%",objectFit:"cover",display:"block"}}/></div>
              <div style={{flex:1,minWidth:0}}>
                <div style={{fontSize:12,color:"#334155",fontWeight:600,lineHeight:1.3}}>{l.addr}</div>
                <div style={{fontSize:11,color:"#94a3b8",lineHeight:1.3}}>{l.city}</div>
              </div>
              <div style={{fontSize:12,color:"#64748b",fontWeight:600,whiteSpace:"nowrap"}}>{"$"+l.price.toLocaleString()}</div>
              <button type="button" onClick={()=>onRemove(l.id)} style={MK_REMOVE_BTN} onMouseEnter={mkRemoveBtnHover} onMouseLeave={mkRemoveBtnLeave}><Ic name="X" size={11}/></button>
            </div>;})}
            {!orderedListings.length&&<div style={{padding:"18px 16px",fontSize:12,color:"#94a3b8",textAlign:"center"}}>Select listings to include in the email.</div>}
          </div>
        </div>
      </div>
    </div>
    <div style={{flex:1,minWidth:stacked?0:520,display:"flex",flexDirection:"column",background:"#f7f8fb"}}>
      <div style={{height:51,background:"#eef1f6",display:"flex",alignItems:"center",gap:10,padding:"0 16px",borderBottom:"1px solid #d5d9e2",flexShrink:0}}>
        <div style={{display:"flex",alignItems:"center",gap:8,flex:1,minWidth:0}}>
          <Ic name="Mail" size={14} style={{color:MK_HC}}/>
          <span style={MK_HDR_LBL}>Preview</span>
        </div>
        <button type="button" onClick={()=>{setTitleOpen(o=>!o);setMessageOpen(false);setColorOpen(false);}} style={{height:36,border:"1px solid "+(titleOpen?"#5a52e0":"#e2e8f0"),borderRadius:6,padding:"0 12px",fontSize:13,color:"#94a3b8",background:"#fff",cursor:"pointer",fontFamily:"'Open Sans',sans-serif",display:"inline-flex",alignItems:"center",gap:8,minWidth:120,justifyContent:"space-between"}}>
          <span>Title</span>
          <span style={{color:"#94a3b8",transform:titleOpen?"rotate(180deg)":"",display:"flex",transition:"transform .2s"}}><Ic name="ChevronDown" size={15}/></span>
        </button>
        <button type="button" onClick={()=>{setMessageOpen(o=>!o);setTitleOpen(false);setColorOpen(false);}} style={{height:36,border:"1px solid "+(messageOpen?"#5a52e0":"#e2e8f0"),borderRadius:6,padding:"0 12px",fontSize:13,color:"#94a3b8",background:"#fff",cursor:"pointer",fontFamily:"'Open Sans',sans-serif",display:"inline-flex",alignItems:"center",gap:8,minWidth:120,justifyContent:"space-between"}}>
          <span>Message</span>
          <span style={{color:"#94a3b8",transform:messageOpen?"rotate(180deg)":"",display:"flex",transition:"transform .2s"}}><Ic name="ChevronDown" size={15}/></span>
        </button>
        <div ref={colorBtnRef} style={{position:"relative"}}>
          <button type="button" onClick={()=>{setColorOpen(o=>!o);setTitleOpen(false);setMessageOpen(false);}} style={{height:36,border:"1px solid "+(colorOpen?"#5a52e0":"#e2e8f0"),borderRadius:6,padding:"0 12px",fontSize:13,color:"#94a3b8",background:"#fff",cursor:"pointer",fontFamily:"'Open Sans',sans-serif",display:"inline-flex",alignItems:"center",gap:8,minWidth:120,justifyContent:"space-between"}}>
            <span style={{display:"inline-flex",alignItems:"center",gap:8}}>
              <span style={{width:16,height:16,borderRadius:3,background:accentColor,border:"1px solid #d5d9e2",flexShrink:0}}/>
              <span>Color</span>
            </span>
            <span style={{color:"#94a3b8",transform:colorOpen?"rotate(180deg)":"",display:"flex",transition:"transform .2s"}}><Ic name="ChevronDown" size={15}/></span>
          </button>
          {colorOpen&&<div style={{position:"absolute",top:"calc(100% + 4px)",right:0,background:"#fff",border:"1px solid #e2e8f0",borderRadius:8,boxShadow:"0 8px 20px rgba(15,23,32,.12)",zIndex:30,padding:12,width:220}}>
            <div style={{display:"grid",gridTemplateColumns:"repeat(6,1fr)",gap:6,marginBottom:10}}>
              {["#0d2845","#1e3a5f","#5a52e0","#0f766e","#b45309","#9f1239","#1f2937","#7c3aed","#0369a1","#15803d","#c2410c","#be123c"].map(c=><button type="button" key={c} onClick={()=>setAccentColor(c)} style={{width:24,height:24,borderRadius:4,background:c,border:accentColor===c?"2px solid #5a52e0":"1px solid #d5d9e2",cursor:"pointer",padding:0}}/>)}
            </div>
            <label style={{display:"flex",alignItems:"center",gap:8,fontSize:12,color:"#475569"}}>
              <span>Custom</span>
              <input type="color" value={accentColor} onChange={e=>setAccentColor(e.target.value)} style={{width:36,height:28,border:"1px solid #d5d9e2",borderRadius:4,padding:0,background:"#fff",cursor:"pointer"}}/>
              <input type="text" value={accentColor} onChange={e=>setAccentColor(e.target.value)} style={{flex:1,minWidth:0,height:28,border:"1px solid #d5d9e2",borderRadius:4,padding:"0 8px",fontSize:12,fontFamily:"'Open Sans',sans-serif",color:"#334155",outline:"none"}}/>
            </label>
          </div>}
        </div>
        <div style={{flex:1,minWidth:0,display:"flex",justifyContent:"flex-end"}}>
          <button type="button" style={MK_SEND_BTN} onMouseEnter={mkSendBtnHover} onMouseLeave={mkSendBtnLeave}>
            <span>Send</span>
            <Ic name="Mail" size={13} style={{color:"#a0a8b8",transition:"color .15s"}}/>
          </button>
        </div>
      </div>
      <div style={{flex:stacked?"0 0 auto":1,overflow:stacked?"visible":"auto",padding:0,background:"#fff",position:"relative"}}>
        {titleOpen&&<div style={{padding:"14px 16px",background:"#eef1f6",borderBottom:"1px solid #d5d9e2",position:"relative"}}>
          <input value={titleMode} onChange={e=>setTitleMode(e.target.value)} placeholder="Email Title" style={{width:"100%",padding:"12px 36px 12px 14px",border:"1px solid #d4d4e8",borderRadius:6,background:"#fff",fontSize:13,fontFamily:"'Open Sans',sans-serif",color:"#334155",outline:"none",boxSizing:"border-box"}}/>
          <button type="button" onClick={()=>setTitleOpen(false)} aria-label="Close" style={{position:"absolute",top:22,right:24,width:24,height:24,border:"none",background:"transparent",cursor:"pointer",display:"flex",alignItems:"center",justifyContent:"center",color:"#94a3b8"}}>
            <Ic name="Close" size={16}/>
          </button>
        </div>}
        {messageOpen&&<div style={{padding:"14px 16px",background:"#eef1f6",borderBottom:"1px solid #d5d9e2",position:"relative"}}>
          <textarea value={customMessage} onChange={e=>setCustomMessage(e.target.value)} placeholder="Enter Message" style={{width:"100%",minHeight:120,padding:"12px 36px 12px 14px",border:"1px solid #d4d4e8",borderRadius:6,background:"#fff",fontSize:13,fontFamily:"'Open Sans',sans-serif",color:"#334155",outline:"none",resize:"vertical",boxSizing:"border-box"}}/>
          <button type="button" onClick={()=>setMessageOpen(false)} aria-label="Close" style={{position:"absolute",top:18,right:24,width:24,height:24,border:"none",background:"transparent",cursor:"pointer",display:"flex",alignItems:"center",justifyContent:"center",color:"#94a3b8"}}>
            <Ic name="Close" size={16}/>
          </button>
        </div>}
        <div style={{width:680,maxWidth:"100%",margin:0,border:"none",background:"#fff",boxShadow:"none"}}>
          <div style={{display:"flex",alignItems:"stretch",borderBottom:"1px solid #e5e7eb",flexWrap:narrow?"wrap":"nowrap",background:"#fff"}}>
            <div style={{display:"flex",alignItems:"stretch",flexShrink:0}}>
              <div style={{width:narrow?96:100,height:narrow?120:125,overflow:"hidden",background:"#e2e8f0",flexShrink:0}}><img src="https://images.pexels.com/photos/3760263/pexels-photo-3760263.jpeg?auto=compress&cs=tinysrgb&w=240&h=300&fit=crop" alt="Mary Anderson" style={{width:"100%",height:"100%",objectFit:"cover",display:"block"}}/></div>
            </div>
            <div style={{flex:1,minWidth:0,padding:narrow?"14px 14px":"18px 22px 18px 28px",display:"flex",alignItems:"center",justifyContent:"space-between",gap:narrow?10:18,flexWrap:"wrap"}}>
              <div style={{minWidth:0}}>
                <div style={{fontSize:narrow?17:20,fontWeight:700,color:"#1f2937",lineHeight:1.15,marginBottom:3}}>Mary Anderson</div>
                <div style={{fontSize:12,color:"#6b7280",marginBottom:8}}>Goldcoast Sotheby's International Realty</div>
                <div style={{display:"flex",alignItems:"center",gap:8,fontSize:12,color:"#475569",marginBottom:3}}><Ic name="Phone" size={11} style={{color:"#6b7280"}}/><span>917-957-7554</span></div>
                <div style={{display:"flex",alignItems:"center",gap:8,fontSize:12,color:"#475569"}}><Ic name="Mobile" size={11} style={{color:"#6b7280"}}/><span>917-957-7556</span></div>
              </div>
              <div style={{textAlign:"right",flexShrink:0,display:"flex",flexDirection:"column",alignItems:"flex-end"}}>
                <div style={{fontSize:26,fontWeight:400,color:"#1f3a5f",letterSpacing:".01em",fontFamily:"'Times New Roman',serif",fontStyle:"italic",lineHeight:1}}>Sotheby's</div>
                <div style={{fontSize:9,fontWeight:700,color:"#1f3a5f",letterSpacing:".24em",marginTop:4}}>INTERNATIONAL REALTY</div>
              </div>
            </div>
          </div>
          <div style={{background:accentColor,color:"#fff",padding:narrow?"18px 16px":"26px 24px",textAlign:"center",fontSize:narrow?18:24,fontWeight:800,letterSpacing:".08em",textTransform:"uppercase"}}>{(titleMode||"Property Showcase").toUpperCase()}</div>
          <div style={{background:"#eff1f4",padding:narrow?"22px 22px":"28px 56px"}}>
            <div style={{fontSize:13,color:"#374151",lineHeight:1.6,maxWidth:560,margin:"0 auto"}}>{emIntroText}</div>
          </div>
          {visibleListings.length?<div style={isDouble?{padding:15,columnCount:narrow?1:2,columnGap:15}:{padding:15,display:"flex",flexDirection:"column",gap:15}}>
            {visibleListings.map((l,i)=>renderListingCard(l,i))}
          </div>:<div style={{padding:"48px 24px",textAlign:"center",fontSize:13,color:"#94a3b8"}}>Add listings on the left to populate the email preview.</div>}
          <div style={{background:theme.footer,color:"#fff",padding:"16px 24px",display:"flex",alignItems:"center",justifyContent:"space-between",gap:12,flexWrap:"wrap",fontSize:11}}>
            <span style={{opacity:.8}}>Sent from Real Estate CRM</span>
            <span style={{opacity:.92}}>Goldcoast Sotheby's International Realty · New York, NY</span>
            <span style={{opacity:.8}}>Unsubscribe</span>
          </div>
        </div>
      </div>
    </div>
  </div>
</div>;}

const PRINT_TEMPLATES=[
  {key:"detail",label:"Property Detail",desc:"One Column Detail & Description"},
  {key:"cards",label:"Listing Cards",desc:"Detailed Double Column"},
  {key:"showcase",label:"Gallery Showcase",desc:"Photo Centric Double Column"},
  {key:"complete",label:"Complete Listing",desc:"Single Listing All Details"},
];
// PDF export caps. "complete" emits one multi-page PDF per listing (3 letter
// pages each) so we hold the hard ceiling low; the other templates batch
// multiple listings per PDF page, so 20 listings is at most ~7 PDF pages —
// comfortably within reliable html2canvas+jsPDF memory headroom.
const PDF_MAX_COMPLETE=10;
const PDF_MAX_OTHER=30;
const pdfSlug=(s)=>String(s||"listing").toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-+|-+$/g,"")||"listing";
const pdfDateStamp=()=>{const d=new Date();const p=n=>String(n).padStart(2,"0");return`${d.getFullYear()}${p(d.getMonth()+1)}${p(d.getDate())}`;};
const pdfRenderPagesToDoc=async(pages)=>{
  const {jsPDF}=window.jspdf;
  const doc=new jsPDF({unit:"pt",format:"letter",orientation:"portrait"});
  const W=doc.internal.pageSize.getWidth();
  const H=doc.internal.pageSize.getHeight();
  for(let i=0;i<pages.length;i++){
    const canvas=await window.html2canvas(pages[i],{scale:2,useCORS:true,backgroundColor:"#ffffff",logging:false});
    const img=canvas.toDataURL("image/jpeg",0.92);
    if(i>0)doc.addPage();
    doc.addImage(img,"JPEG",0,0,W,H,undefined,"FAST");
  }
  return doc;
};
const PRINT_BADGES=["","","REDUCED","","OPEN HOUSE","PRICE DROP","","NEW LISTING","","JUST SOLD","","COMING SOON","","PENDING","",""];

function PrintMarketingPane({contact,selectedListings,onRemove,onAdd,onClose}){
const[q,setQ]=useState("");
const[template,setTemplate]=useState("detail");
const[titleMode,setTitleMode]=useState("Property Showcase");
const[titleOpen,setTitleOpen]=useState(false);
const[messageMode,setMessageMode]=useState("Professional");
const[messageOpen,setMessageOpen]=useState(false);
const[customMessage,setCustomMessage]=useState("");
const prLastAutoMsgRef=useRef("");
const[colorMode,setColorMode]=useState("Navy");
const[colorOpen,setColorOpen]=useState(false);
const[accentColor,setAccentColor]=useState("#0d2845");
const colorBtnRef=useRef(null);
useEffect(()=>{if(!colorOpen)return;const h=e=>{if(colorBtnRef.current&&!colorBtnRef.current.contains(e.target))setColorOpen(false);};document.addEventListener("mousedown",h);return()=>document.removeEventListener("mousedown",h);},[colorOpen]);
const[viewportW,setViewportW]=useState(typeof window!=="undefined"?window.innerWidth:1440);
useEffect(()=>{
  const onResize=()=>setViewportW(window.innerWidth);
  window.addEventListener("resize",onResize);
  return()=>window.removeEventListener("resize",onResize);
},[]);
const filteredSuggestions=useMemo(()=>{
  const nq=q.trim().toLowerCase();
  if(!nq)return [];
  return LISTING_DATA.filter(l=>!selectedListings.some(sel=>sel.id===l.id)&&(`${l.addr} ${l.city}`).toLowerCase().includes(nq)).slice(0,6);
},[q,selectedListings]);
const{orderedListings,rowProps:dragRowProps,classFor:dragClassFor}=useListingOrder(selectedListings);
const stacked=viewportW<1280;
const narrow=viewportW<768;
const theme=EMAIL_COLOR_THEMES[colorMode]||EMAIL_COLOR_THEMES.Navy;
const[pdfBusy,setPdfBusy]=useState(false);
const printAreaRef=useRef(null);
const handleDownloadPdf=async()=>{
  if(pdfBusy)return;
  const n=selectedListings.length;
  if(!n){window.alert("Select at least one listing before downloading.");return;}
  const cap=template==="complete"?PDF_MAX_COMPLETE:PDF_MAX_OTHER;
  if(n>cap){window.alert(`This template allows up to ${cap} listings per export.`);return;}
  if(!window.jspdf||!window.html2canvas){window.alert("PDF library failed to load. Check your network and reload.");return;}
  setPdfBusy(true);
  try{
    const root=printAreaRef.current||document.querySelector(".pm-print-area");
    if(!root)throw new Error("Preview area not ready");
    if(template==="complete"){
      const wrappers=Array.from(root.querySelectorAll(".pm-listing-pages[data-listing-id]"));
      for(let i=0;i<wrappers.length;i++){
        const w=wrappers[i];
        const id=w.getAttribute("data-listing-id");
        const listing=selectedListings.find(l=>String(l.id)===String(id))||{addr:"listing-"+(i+1)};
        const pages=Array.from(w.querySelectorAll(".pm-print-page"));
        if(!pages.length)continue;
        const doc=await pdfRenderPagesToDoc(pages);
        doc.save(`${pdfSlug(listing.addr)}-complete.pdf`);
        if(i<wrappers.length-1)await new Promise(r=>setTimeout(r,250));
      }
    }else{
      const pages=Array.from(root.querySelectorAll(".pm-print-page"));
      if(!pages.length)throw new Error("Nothing to export");
      const doc=await pdfRenderPagesToDoc(pages);
      doc.save(`listings-${template}-${pdfDateStamp()}.pdf`);
    }
  }catch(e){
    console.error("[pdf] export failed:",e);
    window.alert("PDF export failed: "+(e&&e.message?e.message:e));
  }finally{
    setPdfBusy(false);
  }
};
const pdfCap=template==="complete"?PDF_MAX_COMPLETE:PDF_MAX_OTHER;
const pdfOverCap=selectedListings.length>pdfCap;
const pdfDisabled=pdfBusy||!selectedListings.length||pdfOverCap;
const pdfTitle=pdfBusy?"Generating PDF…":!selectedListings.length?"Select at least one listing":pdfOverCap?`Max ${pdfCap} listings for ${template==="complete"?"Complete Listing":"this template"}`:"Download PDF";
const prLocationLabel=selectedListings[0]?.city||contact.city||"your preferred area";
const prAutoIntro="Take a look at these properties in "+prLocationLabel+" — curated for your review.";
useEffect(()=>{if(customMessage===""||customMessage===prLastAutoMsgRef.current){setCustomMessage(prAutoIntro);prLastAutoMsgRef.current=prAutoIntro;}},[prAutoIntro]);
const prIntroText=(customMessage.trim()||prAutoIntro);
const getListingImg=l=>{
  const idx=Math.max(0,LISTING_DATA.findIndex(x=>x.id===l.id));
  return LISTING_IMGS[idx%LISTING_IMGS.length];
};
const getListingImgLg=l=>{
  const idx=Math.max(0,LISTING_DATA.findIndex(x=>x.id===l.id));
  return LISTING_IMGS_LG[idx%LISTING_IMGS_LG.length];
};
const getBadge=l=>{
  const idx=Math.max(0,LISTING_DATA.findIndex(x=>x.id===l.id));
  return PRINT_BADGES[idx%PRINT_BADGES.length];
};
const paneRowStyle={display:"flex",alignItems:"center",gap:12,padding:"10px 12px",borderTop:"1px solid #eceff5",background:"#fff"};
const descText=EMAIL_DESCRIPTIONS[0];
const agentFooter=()=><div style={{height:80,background:accentColor,display:"flex",alignItems:"center",paddingRight:16,color:"#fff",position:"relative"}}>
  <img crossOrigin="anonymous" src="https://images.pexels.com/photos/3760263/pexels-photo-3760263.jpeg?auto=compress&cs=tinysrgb&w=200&h=240&fit=crop" alt="" style={{width:65,height:80,objectFit:"cover",flexShrink:0,background:"#2b3f6a",display:"block"}}/>
  <div style={{padding:"14px 0 14px 14px",display:"flex",flexDirection:"column",justifyContent:"center",gap:6,flex:1}}>
    <div style={{fontFamily:"'Open Sans',sans-serif",fontWeight:700,fontSize:13,color:"#fff",lineHeight:1.1}}>Stephan Huggins</div>
    <div style={{display:"flex",alignItems:"center",gap:5,fontSize:12,color:"#fff",fontWeight:400}}><Ic name="Phone" size={11} style={{color:"#fff"}}/><span>917-957-7554</span></div>
    <div style={{display:"flex",alignItems:"center",gap:5,fontSize:12,color:"#fff",fontWeight:400}}><Ic name="Mobile" size={11} style={{color:"#fff"}}/><span>917-957-7556</span></div>
  </div>
  <div style={{position:"absolute",right:16,top:"50%",transform:"translateY(-50%)",textAlign:"right",color:"#fff",lineHeight:1.05}}>
    <div style={{fontFamily:"'Times New Roman',serif",fontStyle:"italic",fontSize:18,fontWeight:700,letterSpacing:".02em"}}>Sotheby's</div>
    <div style={{fontSize:8,fontWeight:700,letterSpacing:".32em",marginTop:3,textTransform:"uppercase"}}>International Realty</div>
  </div>
</div>;
const sectionHdr=(label)=><div style={{height:28,background:"#f0f0f4",borderBottom:"1px solid #e0e0e8",display:"flex",alignItems:"center",padding:"0 12px",fontSize:9,fontWeight:600,color:"#666",letterSpacing:".08em",textTransform:"uppercase",fontFamily:"'Open Sans',sans-serif"}}>{label}</div>;
const darkPageHeader=()=><div style={{height:81,background:accentColor,display:"flex",alignItems:"center",paddingRight:16,color:"#fff",position:"relative",flexShrink:0}}>
  <img crossOrigin="anonymous" src="https://images.pexels.com/photos/3760263/pexels-photo-3760263.jpeg?auto=compress&cs=tinysrgb&w=200&h=240&fit=crop" alt="" style={{width:65,height:81,objectFit:"cover",flexShrink:0,background:"#2b3f6a",display:"block"}}/>
  <div style={{padding:"14px 0 14px 14px",display:"flex",flexDirection:"column",justifyContent:"center",gap:6,flex:1}}>
    <div style={{fontFamily:"'Open Sans',sans-serif",fontWeight:700,fontSize:13,color:"#fff",lineHeight:1.1}}>Stephan Huggins</div>
    <div style={{display:"flex",alignItems:"center",gap:5,fontSize:12,color:"#fff",fontWeight:400}}><Ic name="Phone" size={11} style={{color:"#fff"}}/><span>917-957-7554</span></div>
    <div style={{display:"flex",alignItems:"center",gap:5,fontSize:12,color:"#fff",fontWeight:400}}><Ic name="Mobile" size={11} style={{color:"#fff"}}/><span>917-957-7556</span></div>
  </div>
  <div style={{position:"absolute",right:16,top:"50%",transform:"translateY(-50%)",textAlign:"right",color:"#fff",lineHeight:1.05}}>
    <div style={{fontFamily:"'Times New Roman',serif",fontStyle:"italic",fontSize:18,fontWeight:700,letterSpacing:".02em"}}>Sotheby's</div>
    <div style={{fontSize:8,fontWeight:700,letterSpacing:".32em",marginTop:3,textTransform:"uppercase"}}>International Realty</div>
  </div>
</div>;
const chunkArr=(arr,size)=>{const out=[];for(let i=0;i<arr.length;i+=size)out.push(arr.slice(i,i+size));return out;};
const CARDS_PER_PAGE={detail:3,cards:4,showcase:6};
const thumbRow=(l)=>{
  const idx=Math.max(0,LISTING_DATA.findIndex(x=>x.id===l.id));
  return<div style={{display:"flex",gap:4,marginTop:8}}>
    {[0,1,2,3,4].map(n=><div key={n} style={{width:0,flex:1,height:48,background:"#dbe3f2",overflow:"hidden"}}><img src={LISTING_IMGS_LG[(idx+n)%LISTING_IMGS_LG.length]} alt="" style={{width:"100%",height:"100%",objectFit:"cover",display:"block"}}/></div>)}
  </div>;
};
const pillRow1=(l)=><div style={{display:"flex",gap:8,flexWrap:"wrap"}}>
  {[l.beds+" Bedrooms",l.baths+" Full Baths",(l.baths>1?"2 Partial Baths":""),l.sqft.toLocaleString()+" SF"].filter(Boolean).map((p,i)=><div key={i} style={{padding:"6px 14px",border:"1px solid #d1d5db",fontSize:11,color:"#475569",whiteSpace:"nowrap"}}>{p}</div>)}
</div>;
const pillRow2=(l)=><div style={{display:"flex",gap:8,flexWrap:"wrap",marginTop:6}}>
  {["$2,500/SF","$10,000 Fees","$30,000 Taxes","5 Acres"].map((p,i)=><div key={i} style={{padding:"6px 14px",border:"1px solid #d1d5db",fontSize:11,color:"#475569",whiteSpace:"nowrap"}}>{p}</div>)}
</div>;
const renderPrintCard=(l,i)=>{
  const badge=getBadge(l);
  // PROPERTY DETAIL — print_listing.html layout: 216×150 hero left, 4×2 detail tiles + 4 thumbs right, desc strip below
  if(template==="detail"){
    const idx=Math.max(0,LISTING_DATA.findIndex(x=>x.id===l.id));
    let bannerKind=null;
    if(badge==="REDUCED"||badge==="PRICE DROP")bannerKind="reduced";
    else if(badge==="OPEN HOUSE"||badge==="COMING SOON")bannerKind="openhouse";
    else if(badge)bannerKind="plain";
    const stripeBg=bannerKind==="reduced"?"#b14232":bannerKind==="openhouse"?"#002349":"transparent";
    const labelBg=bannerKind==="openhouse"?"rgba(0,0,0,0.5)":"rgba(0,0,0,0.6)";
    const labelFont=bannerKind==="openhouse"?"'Montserrat',sans-serif":"'Open Sans',sans-serif";
    const labelSize=bannerKind==="openhouse"?10:9;
    const labelTransform=bannerKind==="openhouse"?"none":"uppercase";
    const labelLetter=bannerKind==="openhouse"?"0":".04em";
    const ppsf=Math.round(l.price/Math.max(1,l.sqft));
    const tiles=[l.beds+" Bedrooms",l.baths+" Full Baths","2 Partial Baths",l.sqft.toLocaleString()+" SF","$"+ppsf.toLocaleString()+"/SF","$10,000 Fees","$30,000 Taxes","5 Acres"];
    const heroW=narrow?160:216;
    return<div key={l.id} style={{position:"relative",width:narrow?"100%":582,background:"#fff",display:"flex",flexDirection:"column",breakInside:"avoid"}}>
      <div style={{display:"grid",gridTemplateColumns:heroW+"px 1fr",gap:0,height:150,position:"relative"}}>
        <div style={{width:heroW,height:150,background:"#cccccc",overflow:"hidden",position:"relative"}}>
          <img src={getListingImgLg(l)} alt="" style={{width:"100%",height:"100%",objectFit:"cover",display:"block"}}/>
          {bannerKind&&<div style={{position:"absolute",bottom:0,left:0,height:21,display:"flex",zIndex:2,color:"#fff"}}>
            {bannerKind!=="plain"&&<div style={{width:16,height:21,background:stripeBg}}/>}
            <div style={{padding:"0 8px",display:"flex",alignItems:"center",background:labelBg,fontFamily:labelFont,fontSize:labelSize,fontWeight:700,textTransform:labelTransform,letterSpacing:labelLetter}}>{badge}</div>
          </div>}
        </div>
        <div style={{display:"flex",flexDirection:"column",paddingLeft:8,height:150,justifyContent:"space-between"}}>
          <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start",gap:8}}>
            <div style={{display:"flex",flexDirection:"column",gap:2,minWidth:0}}>
              <div style={{fontFamily:"'Open Sans',sans-serif",fontWeight:600,fontSize:12,color:"#58585a",lineHeight:1.2}}>{l.addr}</div>
              <div style={{fontFamily:"'Open Sans',sans-serif",fontWeight:400,fontSize:10,color:"#666",lineHeight:1.3}}>{l.city}</div>
            </div>
            <div style={{display:"flex",flexDirection:"column",gap:2,textAlign:"right",flexShrink:0}}>
              <div style={{fontFamily:"'Open Sans',sans-serif",fontWeight:600,fontSize:12,color:"#000c5b",lineHeight:1.2}}>{"$"+l.price.toLocaleString()}</div>
              <div style={{fontFamily:"'Open Sans',sans-serif",fontWeight:400,fontSize:10,color:"#666",lineHeight:1.3}}>{l.type||"Condominium"}</div>
            </div>
          </div>
          <div style={{display:"grid",gridTemplateColumns:"repeat(4,1fr)",gridTemplateRows:"repeat(2,18px)",gap:1,marginTop:6}}>
            {tiles.map((t,ti)=><div key={ti} style={{background:"#eef2f8",display:"flex",alignItems:"center",justifyContent:"center",fontFamily:"'Open Sans',sans-serif",fontWeight:400,fontSize:9,color:"#666",textAlign:"center"}}>{t}</div>)}
          </div>
          <div style={{display:"grid",gridTemplateColumns:"repeat(4,1fr)",gap:1,marginTop:6,height:57}}>
            {[1,2,3,4].map(n=><div key={n} style={{overflow:"hidden",background:"#bbb"}}><img src={LISTING_IMGS_LG[(idx+n)%LISTING_IMGS_LG.length]} alt="" style={{width:"100%",height:"100%",objectFit:"cover",display:"block"}}/></div>)}
          </div>
        </div>
      </div>
      <div style={{height:58,background:"#f7f7f7",padding:"6px 9px",fontFamily:"'Open Sans',sans-serif",fontWeight:400,fontSize:8,lineHeight:"11px",color:"#666",textAlign:"justify",overflow:"hidden",marginTop:8}}>
        {descText} <span style={{color:"#000c5b",fontWeight:400,cursor:"pointer"}}>More…</span>
      </div>
    </div>;
  }
  // LISTING CARDS — affinity_listings.html card design: photo with status pill + date overlay, eyebrow/addr/city, meta split, broker line
  if(template==="cards"){
    const idx=Math.max(0,LISTING_DATA.findIndex(x=>x.id===l.id));
    const cityShort=((l.city||"").split(",")[0]||"").toUpperCase();
    const pflio=l.pflio||"Interested";
    const pflioColor=(typeof PFLIO_CFG!=="undefined"&&PFLIO_CFG[pflio])?PFLIO_CFG[pflio].c:"#f6c765";
    const seed=(String(l.id).charCodeAt(0)||80)+idx;
    const m=(seed%12)+1,dd=(seed*3%28)+1,yy=23+(seed%3);
    const dateLbl=m+"-"+dd+"-"+yy;
    const showNew=badge==="NEW LISTING"||idx%3===1;
    const newDays=(idx*2+3)%9+2;
    return<div key={l.id} style={{background:"#fff",border:"1px solid #e8e8e8",overflow:"hidden",breakInside:"avoid",marginBottom:15,display:"inline-block",width:"100%",fontFamily:"'Montserrat',sans-serif",color:"#58585a"}}>
      <div style={{position:"relative",aspectRatio:"340/220",background:"#0d1628",overflow:"hidden"}}>
        <img src={getListingImgLg(l)} alt="" style={{width:"100%",height:"100%",objectFit:"cover",display:"block"}}/>
        {showNew&&<div style={{position:"absolute",left:0,bottom:0,display:"flex",height:24,zIndex:2,color:"#fff",fontSize:9,fontWeight:600,letterSpacing:".06em",textTransform:"uppercase"}}>
          <span style={{background:"#7ab560",width:24,height:"100%"}}/>
          <span style={{background:"rgba(0,0,0,.7)",padding:"0 10px",display:"flex",alignItems:"center",height:"100%"}}>{badge==="NEW LISTING"?"NEW LISTING "+newDays+" DAYS AGO":badge||"NEW LISTING "+newDays+" DAYS AGO"}</span>
        </div>}
      </div>
      <div style={{padding:"12px 16px",display:"flex",flexDirection:"column",gap:6,position:"relative",background:"#fff"}}>
        <div style={{fontSize:11,fontWeight:600,color:"#8080a5",textTransform:"uppercase",letterSpacing:".02em",lineHeight:1.2}}>{cityShort}</div>
        <div style={{fontSize:13,fontWeight:600,color:"#54565a",lineHeight:1.3}}>{l.addr}</div>
        <div style={{fontSize:11,color:"#666",fontWeight:400,lineHeight:1.3}}>{l.city}</div>
      </div>
      <div style={{background:"#f8f8f8",display:"flex",justifyContent:"space-between",alignItems:"flex-start",padding:"12px 16px",gap:10}}>
        <div style={{display:"flex",flexDirection:"column",gap:6}}>
          <span style={{fontSize:11,color:"#666",fontWeight:400,lineHeight:1}}>{l.beds} BD | {l.baths} BA</span>
          <span style={{fontSize:13,fontWeight:600,lineHeight:1.3,color:"#00004b"}}>{"$"+l.price.toLocaleString()}</span>
        </div>
        <div style={{display:"flex",flexDirection:"column",gap:6,alignItems:"flex-end",textAlign:"right"}}>
          <span style={{fontSize:11,color:"#666",fontWeight:400,lineHeight:1}}>{l.type||""}</span>
          <span style={{fontSize:13,fontWeight:600,lineHeight:1.3,color:"#58585a"}}>{l.sqft.toLocaleString()} SF</span>
        </div>
      </div>
    </div>;
  }
  // GALLERY SHOWCASE — Figma design: full image card with translucent top stat bar (BD/BR · SF · Price) and bottom address/city overlay
  if(template==="showcase")return<div key={l.id} style={{position:"relative",borderRadius:6,overflow:"hidden",breakInside:"avoid",aspectRatio:"233/173",background:"#0d1628"}}>
    <img src={getListingImgLg(l)} alt="" style={{position:"absolute",inset:0,width:"100%",height:"100%",objectFit:"cover",display:"block"}}/>
    <div style={{position:"absolute",left:0,right:0,top:0,height:27,background:"rgba(0,0,0,0.5)",display:"flex",alignItems:"center",justifyContent:"space-between",padding:"0 9.5px",fontFamily:"'Montserrat',sans-serif",fontWeight:700,fontSize:10,color:"#fff",letterSpacing:".01em"}}>
      <span>{l.beds}BD/{l.baths}BR</span>
      <span style={{textAlign:"center"}}>{l.sqft.toLocaleString()} SF</span>
      <span style={{textAlign:"right"}}>{"$"+l.price.toLocaleString()}</span>
    </div>
    <div style={{position:"absolute",left:0,right:0,bottom:0,height:39,background:"rgba(0,0,0,0.5)",display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",padding:"6px 8px",color:"#fff",textAlign:"center"}}>
      <div style={{fontFamily:"'Montserrat',sans-serif",fontWeight:700,fontSize:10,lineHeight:1.2}}>{l.addr}</div>
      <div style={{fontFamily:"'Open Sans',sans-serif",fontWeight:400,fontSize:10,lineHeight:1.2,marginTop:2}}>{l.city}</div>
    </div>
  </div>;
  /* complete — 3-page PDF design */
  {
    const idx=Math.max(0,LISTING_DATA.findIndex(x=>x.id===l.id));
    const n=LISTING_IMGS_LG.length;
    const ppsf=Math.round(l.price/Math.max(1,l.sqft));
    const cityShort=(l.city||"").split(",")[0]||"";
    const stateZip=((l.city||"").split(",").slice(1).join(",").trim()||"NY")+" 10022";
    const listingId="AHC"+String(l.id||"").replace(/[^A-Z0-9]/gi,"").slice(0,5).toUpperCase().padEnd(5,"X");
    const amenities=["Doorman","Tennis Court","Fireplace","Central A/C","Elevator","Gated Entry","Tennis Court","Ocean View","Terrace","Garage"];
    const sizeRows=[["Bedrooms",l.beds],["Full Baths",l.baths],["Partial Baths",2],["Square Feet",l.sqft.toLocaleString()],["Acres",3]];
    const finRows=[["Price","$"+l.price.toLocaleString()],["Price / Sq Ft","$"+ppsf.toLocaleString()],["Monthly Fees","$3,500"],["Monthly Taxes","$2,250"],["Annual Taxes","$22,500"]];
    const detRows=[["Type",l.type||"Single Family"],["Schools","School District 5"],["Year Built",2018],["Listing ID",listingId],["Days Posted",67]];
    const openHouse=[["8-10-22","1:30PM-3:00PM"],["8-11-22","1:30PM-3:00PM"],["8-12-22","1:30PM-3:00PM"]];
    const renderTable=(rows)=><div>{rows.map(([k,v],ri)=><div key={ri} style={{display:"flex",justifyContent:"space-between",padding:"6px 12px",fontSize:9,color:"#58585a",background:ri%2===0?"#fff":"#f5f5fa",fontFamily:"'Open Sans',sans-serif"}}><span>{k}</span><span style={{fontWeight:400}}>{v}</span></div>)}</div>;
    const pageStyle={width:narrow?"100%":612,height:narrow?"auto":792,maxWidth:"100%",background:"#fff",breakInside:"avoid",pageBreakAfter:"always",display:"flex",flexDirection:"column",overflow:"hidden",border:"1px solid #c8c8c8",boxShadow:"0 1px 3px rgba(0,0,0,.08)"};
    const pageClass="pm-print-page";
    const lastPageStyle={...pageStyle,pageBreakAfter:"auto",marginBottom:0};
    return<div key={l.id} className="pm-listing-pages" data-listing-id={l.id} style={{display:"flex",flexDirection:"column",gap:24,width:"100%",alignItems:"center"}}>
      {/* PAGE 1 — HERO */}
      <div className={pageClass} style={pageStyle}>
        <div style={{height:80,background:accentColor,display:"flex",alignItems:"center",justifyContent:"space-between",padding:"0 20px",color:"#fff"}}>
          <div style={{minWidth:0,flex:1}}>
            <div style={{fontFamily:"'Open Sans',sans-serif",fontWeight:700,fontSize:16,letterSpacing:".04em",textTransform:"uppercase",lineHeight:1.2}}>{l.addr}</div>
            <div style={{fontFamily:"'Open Sans',sans-serif",fontWeight:400,fontSize:12,color:"rgba(255,255,255,.85)",marginTop:6,display:"flex",alignItems:"center",gap:6}}><Ic name="MapPin" size={11} style={{color:"#fff"}}/>{l.city} {stateZip.replace(/^.*,\s*/,"")}</div>
          </div>
          <div style={{textAlign:"right",flexShrink:0}}>
            <div style={{fontFamily:"'Open Sans',sans-serif",fontWeight:700,fontSize:16,lineHeight:1.2}}>{"$"+l.price.toLocaleString()}</div>
            <div style={{display:"flex",gap:14,marginTop:6,justifyContent:"flex-end",fontSize:12,color:"rgba(255,255,255,.9)"}}>
              <span style={{display:"flex",alignItems:"center",gap:5}}><Ic name="Bed" size={12} style={{color:"#fff"}}/>{l.beds} BD</span>
              <span style={{display:"flex",alignItems:"center",gap:5}}><Ic name="Bath" size={12} style={{color:"#fff"}}/>{l.baths} BA</span>
            </div>
          </div>
        </div>
        <div style={{flex:"1 1 0",background:"#cccccc",overflow:"hidden",minHeight:0,borderBottom:"1px solid #fff"}}>
          <img src={getListingImgLg(l)} alt="" style={{width:"100%",height:"100%",objectFit:"cover",display:"block"}}/>
        </div>
        <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:1,height:240,flexShrink:0,background:"#fff"}}>
          <div style={{background:"#cccccc",overflow:"hidden"}}><img src={LISTING_IMGS_LG[(idx+1)%n]} alt="" style={{width:"100%",height:"100%",objectFit:"cover",display:"block"}}/></div>
          <div style={{background:"#cccccc",overflow:"hidden"}}><img src={LISTING_IMGS_LG[(idx+2)%n]} alt="" style={{width:"100%",height:"100%",objectFit:"cover",display:"block"}}/></div>
        </div>
        {agentFooter()}
      </div>
      {/* PAGE 2 — DETAILS */}
      <div className={pageClass} style={pageStyle}>
        <div style={{padding:"10px 12px 0"}}>
          <div style={{border:"1px solid #e8e8ec"}}>
            {sectionHdr("Open House")}
            <div style={{display:"grid",gridTemplateColumns:"repeat(3,1fr)",padding:"8px 12px",fontSize:9,color:"#58585a",fontFamily:"'Open Sans',sans-serif",columnGap:8}}>
              {openHouse.map(([d,t],oi)=><div key={oi} style={{display:"flex",justifyContent:"space-between",padding:"0 6px"}}><span>{d}</span><span>{t}</span></div>)}
            </div>
          </div>
        </div>
        <div style={{display:"grid",gridTemplateColumns:"repeat(3,1fr)",columnGap:10,padding:"10px 12px"}}>
          <div style={{border:"1px solid #e8e8ec"}}>{sectionHdr("Size")}{renderTable(sizeRows)}</div>
          <div style={{border:"1px solid #e8e8ec"}}>{sectionHdr("Financial")}{renderTable(finRows)}</div>
          <div style={{border:"1px solid #e8e8ec"}}>{sectionHdr("Details")}{renderTable(detRows)}</div>
        </div>
        <div style={{padding:"0 12px 10px"}}>
          <div style={{border:"1px solid #e8e8ec"}}>
            {sectionHdr("Description")}
            <div style={{padding:"8px 12px",fontSize:9,color:"#58585a",fontFamily:"'Open Sans',sans-serif",lineHeight:1.5,textAlign:"justify"}}>
              <div style={{marginBottom:6,fontWeight:600}}>{l.addr}, {l.city}</div>
              <div>{descText}</div>
            </div>
          </div>
        </div>
        <div style={{padding:"0 12px 10px"}}>
          <div style={{border:"1px solid #e8e8ec"}}>
            {sectionHdr("Amenities")}
            <div style={{display:"grid",gridTemplateColumns:"repeat(4,1fr)",rowGap:6,columnGap:8,padding:"8px 12px",fontSize:9,color:"#58585a",fontFamily:"'Open Sans',sans-serif"}}>
              {amenities.map((a,ai)=><div key={ai} style={{display:"flex",alignItems:"center",gap:5}}><span style={{width:4,height:4,borderRadius:"50%",background:"#8ca3c7",flexShrink:0}}/><span>{a}</span></div>)}
            </div>
          </div>
        </div>
        <div style={{padding:"0 12px 10px",flex:1,minHeight:0,display:"flex",flexDirection:"column"}}>
          <div style={{border:"1px solid #e8e8ec",flex:1,display:"flex",flexDirection:"column",minHeight:0}}>
            {sectionHdr("Location")}
            <div style={{flex:1,minHeight:0,background:"#e8eced",position:"relative",backgroundImage:"linear-gradient(45deg,#dde6e8 25%,transparent 25%),linear-gradient(-45deg,#dde6e8 25%,transparent 25%)",backgroundSize:"40px 40px",display:"flex",alignItems:"center",justifyContent:"center",flexDirection:"column",gap:8,color:"#666"}}>
              <Ic name="MapPin" size={36} style={{color:"#b04444"}}/>
              <div style={{fontSize:11,fontFamily:"'Open Sans',sans-serif"}}>{l.addr}, {l.city}</div>
            </div>
          </div>
        </div>
        {agentFooter()}
      </div>
      {/* PAGE 3 — PHOTO GALLERY */}
      <div className={pageClass} style={lastPageStyle}>
        <div style={{padding:"10px 12px",flex:1,minHeight:0,display:"flex",flexDirection:"column"}}>
          <div style={{border:"1px solid #e8e8ec",flex:1,display:"flex",flexDirection:"column",minHeight:0}}>
            {sectionHdr("Photo Gallery")}
            <div style={{flex:1,minHeight:0,display:"grid",gridTemplateColumns:"repeat(3,1fr)",gridAutoRows:"1fr",gap:6,padding:8}}>
              {Array.from({length:15}).map((_,gi)=><div key={gi} style={{overflow:"hidden",background:"#cccccc",minHeight:0}}><img src={LISTING_IMGS_LG[(idx+gi)%n]} alt="" style={{width:"100%",height:"100%",objectFit:"cover",display:"block"}}/></div>)}
            </div>
          </div>
        </div>
        {agentFooter()}
      </div>
    </div>;
  }
};
const isDouble=template==="cards"||template==="showcase";
return<div style={{position:"fixed",left:0,right:0,top:0,bottom:74,zIndex:2000,display:"flex",alignItems:"stretch",justifyContent:"flex-start",pointerEvents:"none"}}>
  <div style={{width:stacked?"100%":"min(1120px,100vw)",height:"100%",background:"#f4f6fb",boxShadow:"18px 0 48px rgba(15,23,32,.2)",display:"flex",flexDirection:stacked?"column":"row",pointerEvents:"auto",overflow:stacked?"auto":"hidden"}}>
    <div style={{width:stacked?"100%":440,maxWidth:stacked?"none":500,minWidth:stacked?0:380,display:"flex",flexDirection:"column",borderRight:stacked?"none":"1px solid #d5d9e2",background:"#fff"}}>
      <MkHeader icon="Print" title="Print Marketing" onClose={onClose}/>
      <div style={{padding:"20px 24px 24px",overflow:stacked?"visible":"auto",flex:stacked?"0 0 auto":1,background:"#fff"}}>
        <div style={MK_CARD}>
          <div style={MK_HDR}><Ic name="TabUser" size={14} style={{color:MK_HC}}/><span style={MK_HDR_LBL}>Buyer</span></div>
          <div style={{...MK_INPUT_ROW,borderBottom:"none",fontSize:12,color:"#64748b"}}>{contact.name}</div>
        </div>
        <div style={MK_CARD}>
          <div style={MK_HDR}><Ic name="FileText" size={14} style={{color:MK_HC}}/><span style={MK_HDR_LBL}>Template</span></div>
          <div style={{padding:"10px 12px",display:"flex",flexDirection:"column",background:"#f9fafb"}}>
            {PRINT_TEMPLATES.map((t,ti)=>{const sel=template===t.key;const isFirst=ti===0;const isLast=ti===PRINT_TEMPLATES.length-1;const br=isFirst&&isLast?6:isFirst?"6px 6px 0 0":isLast?"0 0 6px 6px":0;return<div key={t.key} onClick={()=>setTemplate(t.key)} style={{display:"flex",alignItems:"center",gap:12,padding:"10px 14px",cursor:"pointer",border:sel?"1px solid #5a52e0":"1px solid #e5e7eb",borderRadius:br,background:sel?"#f5f3ff":"#fff",transition:"all .12s",boxShadow:sel?"0 0 0 1px #5a52e0":"none",position:"relative",marginTop:ti?-1:0,zIndex:sel?1:0}} onMouseEnter={e=>{if(!sel){e.currentTarget.style.borderColor="#c7c2f5";e.currentTarget.style.background="#fafaff";e.currentTarget.style.zIndex=1;}}} onMouseLeave={e=>{if(!sel){e.currentTarget.style.borderColor="#e5e7eb";e.currentTarget.style.background="#fff";e.currentTarget.style.zIndex=0;}}}>
              <div style={{width:16,height:16,borderRadius:"50%",border:sel?"2px solid #5a52e0":"2px solid #d1d5db",display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0,background:"#fff"}}>
                {sel&&<div style={{width:8,height:8,borderRadius:"50%",background:"#5a52e0"}}/>}
              </div>
              <div style={{flex:1,minWidth:0}}>
                <div style={{fontSize:12,fontWeight:600,color:"#334155"}}>{t.label}</div>
                <div style={{fontSize:11,color:"#94a3b8",marginTop:1}}>{t.desc}</div>
              </div>
            </div>;})}
          </div>
        </div>
        <div style={MK_CARD_OPEN}>
          <div style={{...MK_HDR,borderRadius:"10px 10px 0 0"}}><Ic name="TabHome" size={14} style={{color:MK_HC}}/><span style={MK_HDR_LBL}>Listings</span></div>
          <div style={{position:"relative"}}>
            <div style={{...MK_INPUT_ROW,background:"#f9fafb"}}>
              <Ic name="Search" size={14} style={{color:MK_HC,flexShrink:0}}/>
              <input value={q} onChange={e=>setQ(e.target.value)} placeholder="Add Listing By Address" style={{border:"none",outline:"none",background:"transparent",flex:1,fontSize:12,color:"#64748b",fontFamily:"'Open Sans',sans-serif"}}/>
            </div>
            {!!filteredSuggestions.length&&<div style={{position:"absolute",left:0,right:0,top:42,background:"#fff",border:"1px solid #d5d9e2",borderRadius:8,boxShadow:"0 12px 28px rgba(15,23,32,.12)",zIndex:2,overflow:"hidden"}}>
              {filteredSuggestions.map((l,idx)=><div key={l.id} onClick={()=>{onAdd(l.id);setQ("");}} style={{padding:"10px 14px",fontSize:12,color:"#475569",cursor:"pointer",borderTop:idx?"1px solid #eef2f7":"none"}} onMouseEnter={e=>e.currentTarget.style.background="#f5f3ff"} onMouseLeave={e=>e.currentTarget.style.background="#fff"}>
                <div style={{fontWeight:600,color:"#334155"}}>{l.addr}</div>
                <div style={{fontSize:11,color:"#94a3b8"}}>{l.city}</div>
              </div>)}
            </div>}
          </div>
          <div>
            {LISTING_DRAG_STYLE}
            {orderedListings.map((l,i)=>{const isLast=i===orderedListings.length-1;return<div key={l.id} className={dragClassFor(l.id)} {...dragRowProps(l.id)} style={{...MK_LISTING_ROW(i%2),...(isLast?{borderBottom:"none",borderRadius:"0 0 10px 10px"}:{})}}>
              <span className="pm-grip" title="Drag to reorder" aria-label="Drag to reorder"><Ic name="MoreVertical" size={14}/></span>
              <div style={{width:64,height:46,borderRadius:4,overflow:"hidden",background:"#e2e8f0",flexShrink:0}}><img src={getListingImg(l)} alt="" style={{width:"100%",height:"100%",objectFit:"cover",display:"block"}}/></div>
              <div style={{flex:1,minWidth:0}}>
                <div style={{fontSize:12,color:"#334155",fontWeight:600,lineHeight:1.3}}>{l.addr}</div>
                <div style={{fontSize:11,color:"#94a3b8",lineHeight:1.3}}>{l.city}</div>
              </div>
              <div style={{fontSize:12,color:"#64748b",fontWeight:600,whiteSpace:"nowrap"}}>{"$"+l.price.toLocaleString()}</div>
              <button type="button" onClick={()=>onRemove(l.id)} style={MK_REMOVE_BTN} onMouseEnter={mkRemoveBtnHover} onMouseLeave={mkRemoveBtnLeave}><Ic name="X" size={11}/></button>
            </div>;})}
            {!orderedListings.length&&<div style={{padding:"18px 16px",fontSize:12,color:"#94a3b8",textAlign:"center"}}>Select listings to include in the print.</div>}
          </div>
        </div>
      </div>
    </div>
    <div style={{flex:1,minWidth:stacked?0:520,display:"flex",flexDirection:"column",background:"#f7f8fb"}}>
      <div style={{height:51,background:"#eef1f6",display:"flex",alignItems:"center",gap:10,padding:"0 16px",borderBottom:"1px solid #d5d9e2",flexShrink:0}}>
        <div style={{display:"flex",alignItems:"center",gap:8,flex:1,minWidth:0}}>
          <Ic name="Print" size={14} style={{color:MK_HC}}/>
          <span style={MK_HDR_LBL}>Preview</span>
        </div>
        <div ref={colorBtnRef} style={{position:"relative"}}>
          <button type="button" onClick={()=>setColorOpen(o=>!o)} style={{height:36,border:"1px solid "+(colorOpen?"#5a52e0":"#e2e8f0"),borderRadius:6,padding:"0 12px",fontSize:13,color:"#94a3b8",background:"#fff",cursor:"pointer",fontFamily:"'Open Sans',sans-serif",display:"inline-flex",alignItems:"center",gap:8,minWidth:120,justifyContent:"space-between"}}>
            <span style={{display:"inline-flex",alignItems:"center",gap:8}}>
              <span style={{width:16,height:16,borderRadius:3,background:accentColor,border:"1px solid #d5d9e2",flexShrink:0}}/>
              <span>Color</span>
            </span>
            <span style={{color:"#94a3b8",transform:colorOpen?"rotate(180deg)":"",display:"flex",transition:"transform .2s"}}><Ic name="ChevronDown" size={15}/></span>
          </button>
          {colorOpen&&<div style={{position:"absolute",top:"calc(100% + 4px)",right:0,background:"#fff",border:"1px solid #e2e8f0",borderRadius:8,boxShadow:"0 8px 20px rgba(15,23,32,.12)",zIndex:30,padding:12,width:220}}>
            <div style={{display:"grid",gridTemplateColumns:"repeat(6,1fr)",gap:6,marginBottom:10}}>
              {["#0d2845","#1e3a5f","#5a52e0","#0f766e","#b45309","#9f1239","#1f2937","#7c3aed","#0369a1","#15803d","#c2410c","#be123c"].map(c=><button type="button" key={c} onClick={()=>setAccentColor(c)} style={{width:24,height:24,borderRadius:4,background:c,border:accentColor===c?"2px solid #5a52e0":"1px solid #d5d9e2",cursor:"pointer",padding:0}}/>)}
            </div>
            <label style={{display:"flex",alignItems:"center",gap:8,fontSize:12,color:"#475569"}}>
              <span>Custom</span>
              <input type="color" value={accentColor} onChange={e=>setAccentColor(e.target.value)} style={{width:36,height:28,border:"1px solid #d5d9e2",borderRadius:4,padding:0,background:"#fff",cursor:"pointer"}}/>
              <input type="text" value={accentColor} onChange={e=>setAccentColor(e.target.value)} style={{flex:1,minWidth:0,height:28,border:"1px solid #d5d9e2",borderRadius:4,padding:"0 8px",fontSize:12,fontFamily:"'Open Sans',sans-serif",color:"#334155",outline:"none"}}/>
            </label>
          </div>}
        </div>
        <div style={{flex:1,minWidth:0,display:"flex",justifyContent:"flex-end",alignItems:"center",position:"relative"}}>
          {pdfOverCap&&<div style={{position:"absolute",top:"calc(100% + 8px)",right:0,background:"#1f2937",color:"#fff",padding:"7px 10px",borderRadius:6,fontSize:12,fontWeight:500,whiteSpace:"nowrap",fontFamily:"'Open Sans',sans-serif",boxShadow:"0 6px 16px rgba(15,23,32,.25)",pointerEvents:"none",zIndex:5}}>
            <span style={{position:"absolute",top:-4,right:24,width:8,height:8,background:"#1f2937",transform:"rotate(45deg)"}}/>
            Remove {selectedListings.length-pdfCap} listing{selectedListings.length-pdfCap===1?"":"s"} to download (max {pdfCap})
          </div>}
          <button type="button" onClick={handleDownloadPdf} disabled={pdfDisabled} title={pdfOverCap?"":pdfTitle} style={{...MK_SEND_BTN,...(pdfDisabled?{opacity:.5,cursor:"not-allowed"}:{})}} onMouseEnter={e=>{if(!pdfDisabled)mkSendBtnHover(e);}} onMouseLeave={e=>{if(!pdfDisabled)mkSendBtnLeave(e);}}>
            <span>{pdfBusy?"Generating…":"Download PDF"}</span>
            <Ic name={pdfBusy?"Sync":"Import"} size={13} style={{color:"#a0a8b8",transition:"color .15s"}}/>
          </button>
        </div>
      </div>
      <style>{`@media print{
        @page{size:letter;margin:0}
        html,body{margin:0!important;padding:0!important;background:#fff!important;height:auto!important;overflow:visible!important}
        *{-webkit-print-color-adjust:exact!important;print-color-adjust:exact!important;color-adjust:exact!important}
        body *:not(:has(.pm-print-area)):not(.pm-print-area):not(.pm-print-area *){display:none!important}
        body *:has(.pm-print-area){display:contents!important}
        .pm-print-area{display:block!important;position:static!important;overflow:visible!important;padding:0!important;background:#fff!important;width:auto!important;height:auto!important;margin:0!important}
        .pm-print-area>div{padding:0!important;gap:0!important;align-items:flex-start!important;margin:0!important;background:transparent!important}
        .pm-listing-pages{display:block!important;gap:0!important}
        .pm-print-page{transform:scale(1.33333)!important;transform-origin:top left!important;page-break-after:always;break-after:page;margin:0 0 264px 0!important;flex-shrink:0!important}
        .pm-print-page:last-child{page-break-after:auto;break-after:auto;margin-bottom:0!important}
      }`}</style>
      <div ref={printAreaRef} className="pm-print-area" style={{flex:stacked?"0 0 auto":1,overflow:stacked?"visible":"auto",padding:0,background:"#ededed",position:"relative"}}>
        <div style={{padding:"24px 0",display:"flex",flexDirection:"column",gap:24,alignItems:"center",fontFamily:"'Open Sans',sans-serif",color:"#58585a",fontSize:12,lineHeight:1.4}}>
          {orderedListings.length?(template==="complete"
            ?orderedListings.map((l,i)=>renderPrintCard(l,i))
            :chunkArr(orderedListings,CARDS_PER_PAGE[template]||2).map((pg,pi)=>{
              const cardsStyle=template==="detail"?{padding:15,display:"flex",flexDirection:"column",gap:18,flex:1,overflow:"hidden"}:isDouble?{padding:15,display:"grid",gridTemplateColumns:narrow?"1fr":"1fr 1fr",gap:15,flex:1,overflow:"hidden",alignContent:"start"}:{padding:15,display:"flex",flexDirection:"column",gap:15,flex:1,overflow:"hidden"};
              return<div key={pi} className="pm-print-page" style={{width:narrow?"100%":612,height:narrow?"auto":792,maxWidth:"100%",background:"#fff",border:"1px solid #c8c8c8",boxShadow:"0 1px 3px rgba(0,0,0,.08)",overflow:"hidden",display:"flex",flexDirection:"column",breakInside:"avoid",pageBreakAfter:"always"}}>
                {darkPageHeader()}
                <div style={cardsStyle}>{pg.map((l,li)=>renderPrintCard(l,pi*(CARDS_PER_PAGE[template]||2)+li))}</div>
              </div>;
            })
          ):<div style={{padding:"48px 24px",textAlign:"center",fontSize:13,color:"#94a3b8"}}>Add listings on the left to populate the print preview.</div>}
        </div>
      </div>
    </div>
  </div>
</div>;}

const SAVED_SEARCH_GROUPS=[
  {key:"saved",label:"Saved Searches",icon:<svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" strokeWidth="2" strokeLinejoin="round"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>,items:[]},
  {key:"buyer",label:"Buyer Searches",icon:<svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" stroke="none"><path d="M12 12a5 5 0 100-10 5 5 0 000 10zm0 2c-4.42 0-8 2.69-8 6v2h16v-2c0-3.31-3.58-6-8-6z"/></svg>,items:[]},
];
function SavedSearchSelect({value,onChange,realSearches,onApply,onDelete}){
  const r=useRef(null);const[o,setO]=useDrop(r);const[hoverKey,setHoverKey]=useState(null);
  const starIc=<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>;
  // Split real saved searches by source: agent_suggestion → "Saved
  // Searches", visitor (via affinity website) → "Buyer Searches".
  // Hide a group entirely when it has no items.
  const list=Array.isArray(realSearches)?realSearches:[];
  const agentItems=list.filter(s=>s.source!=="visitor");
  const visitorItems=list.filter(s=>s.source==="visitor");
  const groups=SAVED_SEARCH_GROUPS.map((g,i)=>{
    if(i===0)return{...g,items:agentItems};
    if(i===1)return{...g,items:visitorItems};
    return g;
  }).filter(g=>g.items.length>0);
  return<div ref={r} style={{position:"relative",flexShrink:0}}>
    <div onClick={()=>setO(!o)} style={{display:"flex",alignItems:"center",gap:8,height:32,padding:"0 10px",border:"1px solid "+(o?"#a5b4fc":"#d5d9e2"),borderRadius:6,background:"#fff",cursor:"pointer",width:180,fontSize:12,color:"#334155",transition:"border-color .15s, box-shadow .15s",boxShadow:o?"0 0 0 3px rgba(165,180,252,.18)":"none"}}>
      <span style={{color:value?"#818cf8":"#a5b4fc",display:"flex"}}>{starIc}</span>
      <span style={{flex:1,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis",color:value?"#334155":"#94a3b8"}}>{value||"Saved Search"}</span>
      {value&&<span className="fclear" onClick={e=>{e.stopPropagation();onChange&&onChange("");}} style={{display:"flex",alignItems:"center",color:"#94a3b8",cursor:"pointer"}}><Ic name="X" size={14}/></span>}
      <span style={{color:"#94a3b8",display:"flex",transform:o?"rotate(180deg)":"",transition:"transform .15s"}}><Ic name="ChevronDown" size={14}/></span>
    </div>
    {o&&<div style={{position:"absolute",top:"calc(100% + 4px)",right:0,minWidth:260,background:"#fff",border:"1px solid #e2e6ee",borderRadius:8,boxShadow:"0 12px 32px rgba(15,23,32,.10), 0 2px 6px rgba(15,23,32,.04)",zIndex:200,overflow:"hidden"}}>
      {groups.map((g,gi)=><div key={g.key}>
        <div style={{display:"flex",alignItems:"center",gap:8,padding:"9px 14px",fontSize:10,fontWeight:600,color:"#94a3b8",letterSpacing:".08em",textTransform:"uppercase",background:"#f4f6ff",borderBottom:"1px solid #e8eaef",borderTop:gi>0?"1px solid #e8eaef":"none"}}>
          <span style={{color:"#a5b4fc",display:"flex"}}>{g.icon}</span>
          <span>{g.label}</span>
        </div>
        {g.items.length===0&&g.placeholder?<div style={{padding:"7px 14px 7px 30px",fontSize:12,color:"#94a3b8",fontStyle:"italic"}}>{g.placeholder}</div>:null}
        {g.items.map((item,ii)=>{
          const isReal=item&&typeof item==="object";
          const name=isReal?item.name:item;
          const key=isReal?item.id:item;
          const sel=value===name;
          const hovered=hoverKey===key;
          const isLast=ii===g.items.length-1;
          return<div key={key} onClick={()=>{if(isReal&&onApply)onApply(item);onChange&&onChange(name);setO(false);}} style={{display:"flex",alignItems:"center",gap:8,padding:"7px 14px 7px 30px",fontSize:13,color:sel?"#5a52e0":"#475569",fontWeight:sel?600:400,cursor:"pointer",background:sel?"#f5f3ff":"#fff",borderBottom:isLast?"none":"1px solid #e8eaef",transition:"background .12s, color .12s"}} onMouseEnter={e=>{setHoverKey(key);if(!sel)e.currentTarget.style.background="#f8f9fb";}} onMouseLeave={e=>{setHoverKey(k=>k===key?null:k);if(!sel)e.currentTarget.style.background="#fff";}}>
            <span style={{flex:1,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>{name}</span>
            {sel&&<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#5a52e0" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12"/></svg>}
            {isReal&&onDelete&&<span title="Delete saved search" onClick={e=>{e.stopPropagation();onDelete(item);}} style={{display:"flex",alignItems:"center",justifyContent:"center",width:18,height:18,borderRadius:4,color:"#94a3b8",cursor:"pointer",opacity:hovered?1:0,transition:"opacity .12s, background .12s"}} onMouseEnter={e=>{e.currentTarget.style.background="#f1f5f9";e.currentTarget.style.color="#475569";}} onMouseLeave={e=>{e.currentTarget.style.background="transparent";e.currentTarget.style.color="#94a3b8";}}><Ic name="X" size={13}/></span>}
          </div>;
        })}
      </div>)}
    </div>}
  </div>;
}
function PortfolioFilter({value,counts,onChange}){
  const r=useRef(null);const[o,setO]=useDrop(r);
  const total=PFLIO_OPTIONS.reduce((s,k)=>s+(counts[k]||0),0);
  const label=value||"All Listings";
  return<div ref={r} style={{position:"relative",flexShrink:0}}>
    <div onClick={()=>setO(!o)} style={{display:"flex",alignItems:"center",gap:8,height:32,padding:"0 10px",border:"1px solid #d5d9e2",borderRadius:6,background:"#fff",cursor:"pointer",width:180,fontSize:12,color:"#334155"}}>
      {value?<div style={{width:12,height:12,borderRadius:3,background:(PFLIO_CFG[value]||{c:"#94a3b8"}).c,flexShrink:0}}/>:null}
      <span style={{flex:1,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis",color:value?"#334155":"#94a3b8"}}>{label} ({value?(counts[value]||0):total})</span>
      {value&&<span className="fclear" onClick={e=>{e.stopPropagation();onChange&&onChange("");}} style={{display:"flex",alignItems:"center",color:"#94a3b8",cursor:"pointer"}}><Ic name="X" size={14}/></span>}
      <span style={{color:"#94a3b8",display:"flex",transform:o?"rotate(180deg)":"",transition:"transform .15s"}}><Ic name="ChevronDown" size={14}/></span>
    </div>
    {o&&<div style={{position:"absolute",top:"calc(100% + 4px)",right:0,minWidth:220,background:"#fff",border:"1px solid #d5d9e2",borderRadius:6,boxShadow:"0 8px 24px rgba(15,23,32,.14)",zIndex:200,overflow:"hidden"}}>
      <div onClick={()=>{onChange&&onChange("");setO(false);}} style={{padding:"11px 14px",fontSize:13,color:"#334155",cursor:"pointer",borderBottom:"1px solid #e8eaef",background:!value?"#f4f6ff":"#fff",display:"flex",alignItems:"center",gap:10}} onMouseEnter={e=>{if(value)e.currentTarget.style.background="#f9fafb";}} onMouseLeave={e=>{if(value)e.currentTarget.style.background="#fff";}}>
        <span style={{flex:1}}>All Listings</span>
        <span style={{color:"#94a3b8",fontSize:12}}>({total})</span>
      </div>
      {PFLIO_OPTIONS.map((k,i)=><div key={k} onClick={()=>{onChange&&onChange(k);setO(false);}} style={{padding:"11px 14px",fontSize:13,color:"#334155",cursor:"pointer",borderBottom:i<PFLIO_OPTIONS.length-1?"1px solid #e8eaef":"none",background:value===k?"#f4f6ff":"#fff",display:"flex",alignItems:"center",gap:10}} onMouseEnter={e=>{if(value!==k)e.currentTarget.style.background="#f9fafb";}} onMouseLeave={e=>{if(value!==k)e.currentTarget.style.background="#fff";}}>
        <div style={{width:12,height:12,borderRadius:3,background:(PFLIO_CFG[k]||{c:"#94a3b8"}).c,flexShrink:0}}/>
        <span style={{flex:1}}>{k}</span>
        <span style={{color:"#94a3b8",fontSize:12}}>({counts[k]||0})</span>
      </div>)}
    </div>}
  </div>;
}
function ListingsBulkBar({count,onClear,onAction}){
const BB="#1A1A1A",BBD="#000",BBB="#414141",BAC="#F4BD58",BIC="#818cf8";
const actions=[
  {key:"suggest",label:"Suggest",icon:"ThumbsUp",sz:15},
  {key:"email",label:"Email",icon:"Mail",sz:15},
  {key:"tour",label:"Tour",icon:"Compass",sz:15},
  {key:"print",label:"Print",icon:"Print",sz:15},
];
const btnBase={height:36,minWidth:132,padding:"0 14px",borderRadius:5,border:"1px solid "+BBB,background:BB,color:"#fff",display:"inline-flex",alignItems:"center",justifyContent:"center",gap:8,fontSize:11,fontWeight:700,letterSpacing:".04em",textTransform:"uppercase",cursor:"pointer",transition:"all .15s"};
const sqBase={width:36,height:36,borderRadius:5,border:"1px solid "+BBB,background:BB,color:"#fff",display:"inline-flex",alignItems:"center",justifyContent:"center",cursor:"pointer",flexShrink:0,transition:"all .15s"};
const hoverOn=e=>{e.currentTarget.style.background=BBD;e.currentTarget.style.color=BAC;const ic=e.currentTarget.querySelector(".lb-ic");if(ic)ic.style.color=BAC;};
const hoverOff=e=>{e.currentTarget.style.background=BB;e.currentTarget.style.color="#fff";const ic=e.currentTarget.querySelector(".lb-ic");if(ic)ic.style.color=BIC;};
const sqHoverOn=e=>{e.currentTarget.style.background=BBD;e.currentTarget.style.color=BAC;};
const sqHoverOff=e=>{e.currentTarget.style.background=BB;e.currentTarget.style.color="#fff";};
return<div style={{position:"fixed",left:0,right:0,bottom:0,zIndex:1100,padding:"18px 34px",background:BB,borderTop:"2px solid var(--primary)",display:"flex",alignItems:"center",gap:16}}>
  <div style={{display:"flex",alignItems:"center",gap:8,minWidth:0}}>
    <div style={{minWidth:24,height:24,borderRadius:999,background:BAC,display:"flex",alignItems:"center",justifyContent:"center",padding:"0 7px",fontSize:11,fontWeight:700,color:BB,lineHeight:1}}>{count}</div>
    <span style={{fontSize:11,fontWeight:700,color:"#fff",letterSpacing:".04em",textTransform:"uppercase"}}>Listings</span>
  </div>
  <div style={{flex:1,display:"flex",justifyContent:"center",gap:16,flexWrap:"wrap"}}>
    {actions.map(a=><button key={a.key} type="button" onClick={()=>onAction&&onAction(a.key)} style={btnBase} onMouseEnter={hoverOn} onMouseLeave={hoverOff}>
      <span className="lb-ic" style={{display:"flex",alignItems:"center",color:BIC,transition:"color .15s"}}><Ic name={a.icon} size={a.sz}/></span>
      <span>{a.label}</span>
    </button>)}
  </div>
  <button type="button" onClick={onClear} style={sqBase} onMouseEnter={sqHoverOn} onMouseLeave={sqHoverOff}>
    <Ic name="X" size={16}/>
  </button>
</div>;}

function ChatBubble({contact, listing, onExpand, onClose}){
  const initials=(contact?.name||"").split(" ").map(s=>s[0]||"").join("").slice(0,2).toUpperCase()||"?";
  return<div style={{position:"fixed",right:24,bottom:24,zIndex:1199,display:"flex",alignItems:"center",gap:10,fontFamily:"'Open Sans',sans-serif"}}>
    <div title={(contact?.name||"Contact")+(listing?.addr?" · "+listing.addr:"")}
         onClick={onExpand}
         style={{display:"flex",alignItems:"center",gap:10,padding:"8px 14px 8px 8px",background:"#0f1720",color:"#fff",borderRadius:30,boxShadow:"0 8px 24px rgba(15,23,32,.35)",cursor:"pointer",border:"1px solid #2a3444"}}>
      <div style={{width:32,height:32,borderRadius:"50%",background:"#5a52e0",display:"flex",alignItems:"center",justifyContent:"center",fontSize:11,fontWeight:700,flexShrink:0}}>{initials}</div>
      <div style={{display:"flex",flexDirection:"column",lineHeight:1.2}}>
        <span style={{fontSize:12,fontWeight:700}}>{contact?.name||"Chat"}</span>
        <span style={{fontSize:10,color:"#94a3b8",maxWidth:160,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{listing?.addr||""}</span>
      </div>
      <span onClick={e=>{e.stopPropagation();onClose();}} style={{color:"#94a3b8",fontSize:14,padding:"0 4px",cursor:"pointer"}}>×</span>
    </div>
  </div>;
}

function ListingChatPanel({listing,contact,account,onClose,onMinimize}){
  // Active thread state. The panel shows ONE conversation at a time
  // but a dropdown at the top lets the agent flip between every
  // conversation they have with this contact (per-listing threads
  // + direct thread). Initial selection comes from the listing prop
  // (null = direct).
  //
  // The dropdown is the user's preferred UX while the broader chat
  // surface design is settled — see thread-switcher commit notes.
  const[activeListing,setActiveListing]=useState(listing||null);
  // Direct-thread mode: no listing context. Direct mode hides the
  // listing strip in the header and uses listingId=null on send /
  // 'direct' on read.
  const isDirect = !activeListing;
  // Re-sync if the parent re-mounts with a new listing prop
  // (clicking message icon on a different listing while the panel
  // is already open).
  useEffect(()=>{ setActiveListing(listing||null); },[listing?.id]);

  // ── Thread switcher options ─────────────────────────────────────
  // Fetch every message for the contact's account once and group by
  // listing_id (NULL → 'direct'). Each group becomes a dropdown
  // option. We also include a synthetic option for the listing the
  // panel was opened with (so the agent can start a brand-new thread
  // by sending the first message — without it the dropdown would be
  // empty for fresh contacts).
  //
  // `threadsRefresh` is a counter we bump after a successful send so
  // the threads list re-fetches and a brand-new thread shows up in
  // the dropdown without remounting the panel. We can't use
  // messages.length here because messages is declared further down
  // (TDZ).
  const[threads,setThreads]=useState([]);
  const[threadsRefresh,setThreadsRefresh]=useState(0);
  useEffect(()=>{
    let cancelled=false;
    if(!account?.id || !window.vPortfolioApi) return;
    (async()=>{
      try{
        const r=await window.vPortfolioApi.listMessages(account.id, undefined);
        if(cancelled)return;
        const groups=new Map();
        for(const m of (r.data||[])){
          const k=m.listingId||'__direct__';
          if(!groups.has(k))groups.set(k,{listingId:m.listingId,messages:[]});
          groups.get(k).messages.push(m);
        }
        const ts=[];
        // Always include a 'Direct message' option.
        const directGroup=groups.get('__direct__');
        ts.push({
          id:'__direct__',
          listing:null,
          label:'💬 Direct message',
          lastAt:directGroup?directGroup.messages[directGroup.messages.length-1].createdAt:null,
        });
        // One option per listing the contact has messages on.
        for(const[k,g] of groups){
          if(k==='__direct__')continue;
          const detail=(typeof LISTING_DATA!=='undefined' && Array.isArray(LISTING_DATA))
            ? LISTING_DATA.find(l=>l.id===g.listingId)
            : null;
          ts.push({
            id:g.listingId,
            listing:detail,
            label:detail?detail.addr:('Listing '+String(g.listingId).slice(0,8)),
            lastAt:g.messages[g.messages.length-1].createdAt,
          });
        }
        // If the panel was opened on a listing that has NO existing
        // thread, surface it in the dropdown anyway so the agent can
        // start one by sending the first message.
        if(listing && listing.id && !ts.find(t=>t.id===listing.id)){
          ts.push({id:listing.id, listing:listing, label:listing.addr+' (new)', lastAt:null});
        }
        // Sort: most recent activity first; direct sits with the rest
        // by recency. Ties stay in insertion order.
        ts.sort((a,b)=>(b.lastAt||'').localeCompare(a.lastAt||''));
        setThreads(ts);
      }catch(e){
        if(!cancelled)console.warn('[ListingChatPanel] threads fetch failed:',e?.message||e);
      }
    })();
    return()=>{cancelled=true;};
  },[account?.id, listing?.id, threadsRefresh]);
  const fmtDate=d=>{const m=String(d.getMonth()+1).padStart(2,"0"),dd=String(d.getDate()).padStart(2,"0"),y=String(d.getFullYear()).slice(-2);return`${m}-${dd}-${y}`;};
  const fmtTime=d=>{let h=d.getHours();const m=String(d.getMinutes()).padStart(2,"0");const ap=h>=12?"PM":"AM";h=h%12||12;return`${h}:${m} ${ap}`;};
  const today=new Date();
  const seedDate=new Date(today.getTime()-2*24*60*60*1000);
  // Normalize an API row into the {from,text,date,time,ts} shape the
  // existing render code already understands. authorAgentId set ⇒ "agent",
  // authorUserId set ⇒ "contact".
  const fromApi=row=>{
    const d=new Date(row.createdAt);
    return{
      id:row.id,
      from:row.authorAgentId?"agent":"contact",
      text:row.body,
      date:fmtDate(d),
      time:fmtTime(d),
      ts:d.getTime(),
    };
  };
  const[messages,setMessages]=useState([]);
  const[loading,setLoading]=useState(true);
  const[loadError,setLoadError]=useState(null);
  const[draft,setDraft]=useState("");
  const[sending,setSending]=useState(false);
  const scrollRef=useRef(null);
  // Load the thread whenever the listing or account changes. We don't
  // poll — agent will reopen if they want fresh state. (Push-style
  // updates are a future Phase 6 concern.)
  useEffect(()=>{
    let cancelled=false;
    if(!account||(!isDirect && !activeListing?.id)){setMessages([]);setLoading(false);return;}
    setLoading(true);setLoadError(null);
    (async()=>{
      try{
        // 'direct' is the API sentinel for "rows with NULL listing_id".
        const r=await window.vPortfolioApi.listMessages(account.id, isDirect ? "direct" : activeListing.id);
        if(cancelled)return;
        setMessages((r.data||[]).map(fromApi));
      }catch(e){
        if(!cancelled)setLoadError(e?.message||String(e));
      }finally{
        if(!cancelled)setLoading(false);
      }
    })();
    return()=>{cancelled=true;};
  },[account?.id,activeListing?.id,isDirect]);
  // Scroll the conversation to the bottom on:
  //   - first paint after messages load
  //   - new message appended (incoming SSE or sent)
  //   - the panel being reused for a different conversation (account/
  //     listing/direct change), even if the new thread happens to have
  //     the same message count as the old one
  // Done via requestAnimationFrame so the DOM has laid out the new rows
  // before we measure scrollHeight (the old synchronous version measured
  // a stale height and landed mid-thread on long conversations).
  useEffect(()=>{
    const el=scrollRef.current;
    if(!el)return;
    const id=requestAnimationFrame(()=>{
      // Double-rAF: first frame the messages mount, second frame they're
      // measured. Important for HTML message bodies (images/iframes).
      requestAnimationFrame(()=>{
        if(scrollRef.current)scrollRef.current.scrollTop=scrollRef.current.scrollHeight;
      });
    });
    return()=>cancelAnimationFrame(id);
  },[messages.length,account?.id,activeListing?.id,isDirect]);
  // NOTE: We intentionally do NOT clear the unread badge on panel
  // open. The Inbox row should persist until the agent actually
  // replies — opening the panel and walking away shouldn't make the
  // ticket disappear. markRead is fired below in send() after a
  // successful POST instead.
  // Register the active chat scope so realtime-toast.js can suppress
  // toasts for the thread the agent is currently viewing. Cleared on
  // unmount (panel closes OR is minimized).
  useEffect(()=>{
    if(!account?.id) return;
    // listingId === null in scope means "direct thread" — the
    // toast-suppression check matches null === null for direct
    // messages while the agent has the direct panel open.
    window.__velocityActiveChatScope = {
      accountId: account.id,
      listingId: isDirect ? null : (activeListing?.id || null),
    };
    return () => { window.__velocityActiveChatScope = null; };
  },[account?.id, activeListing?.id, isDirect]);
  // Live-append: subscribe to the CRM's SSE stream and add incoming
  // visitor messages to the open thread without a refresh. The server
  // suppresses echo of the agent's own messages, so we only see visitor
  // posts here.
  useEffect(()=>{
    if(!account || !window.vPortfolioApi || !window.vPortfolioApi.onEvent) return;
    const off = window.vPortfolioApi.onEvent(({type, data}) => {
      if(type !== "listing_message_created") return;
      if(data.accountId !== account.id) return;
      // Match per-listing OR direct-thread messages depending on mode.
      const wantId = isDirect ? null : activeListing?.id || null;
      if((data.listingId || null) !== wantId) return;
      setMessages(prev => prev.some(m => m.id === data.id) ? prev : [...prev, fromApi({
        id: data.id, body: data.body, createdAt: data.createdAt,
        authorUserId: data.authorUserId, authorAgentId: data.authorAgentId,
      })]);
    });
    return () => off();
  },[account?.id, activeListing?.id, isDirect]);
  const canSend=!!account && !!draft.trim() && !sending;
  const send=async()=>{
    const t=draft.trim();
    if(!t||!account||sending)return;
    setSending(true);
    try{
      // listingId=null on the wire signals a direct-thread message.
      const created=await window.vPortfolioApi.sendMessage(account.id, isDirect ? null : activeListing.id, t);
      setMessages(m=>[...m,fromApi(created)]);
      setDraft("");
      // Re-fetch threads so a freshly-started thread (first message
      // on a listing) joins the dropdown without remounting.
      setThreadsRefresh(n=>n+1);
      // Now that the agent has actually replied, clear the unread
      // badge / Inbox row for this thread. Pass null for direct so
      // markRead removes the right key in vRealtime.
      if(contact?.email && window.vRealtime){
        window.vRealtime.markRead(contact.email, isDirect ? null : activeListing.id);
      }
    }catch(e){
      console.warn("[ListingChatPanel] sendMessage failed:",e?.message||e);
      alert("Couldn't send message: "+(e?.message||e));
    }finally{
      setSending(false);
    }
  };
  // Entry animation — start off-screen right, then transition in on
  // mount so opening the panel feels like a slide-in instead of a hard
  // pop. Mirrors the website-side chat panel behavior for visual
  // consistency.
  const[panelOpen,setPanelOpen]=useState(false);
  useEffect(()=>{
    const r=requestAnimationFrame(()=>setPanelOpen(true));
    return()=>cancelAnimationFrame(r);
  },[]);

  const initials=(contact?.name||"").split(" ").map(s=>s[0]||"").join("").slice(0,2).toUpperCase()||"??";
  // Per-listing chrome — guarded so direct-mode (no listing) doesn't crash.
  const pflio=isDirect?null:(activeListing?.pflio||"Suggested");
  const pflioColor=isDirect?null:(PFLIO_CFG[pflio]||{c:"#94a3b8",bg:"#f1f5f9"});
  const fmtP=v=>"$"+v.toLocaleString();
  const headerDate=fmtDate(messages[messages.length-1]?new Date(messages[messages.length-1].ts):today);
  const suggestedDate=fmtDate(new Date(seedDate.getTime()-80*24*60*60*1000));
  const imgIdx=isDirect?0:(Math.abs((activeListing?.id||"").split("").reduce((a,c)=>a+c.charCodeAt(0),0))%LISTING_IMGS_LG.length);
  // Thread switcher value — match the active selection.
  const switcherValue = isDirect ? '__direct__' : (activeListing?.id || '');
  const onSwitchThread = (e) => {
    const id = e.target.value;
    if(id === '__direct__'){ setActiveListing(null); return; }
    const t = threads.find(x => x.id === id);
    if(t && t.listing){ setActiveListing(t.listing); }
    else if(typeof LISTING_DATA !== 'undefined' && Array.isArray(LISTING_DATA)){
      const detail = LISTING_DATA.find(l => l.id === id);
      if(detail) setActiveListing(detail);
    }
  };
  // Fallback option list — render even before the threads fetch
  // resolves so the dropdown bar isn't blank on first paint.
  const fallbackOption = isDirect
    ? { id:'__direct__', label:'💬 Direct message' }
    : { id: activeListing?.id || '__direct__', label: activeListing?.addr || '💬 Direct message' };
  const dropdownOptions = threads.length > 0 ? threads : [fallbackOption];
  return<div style={{position:"fixed",top:0,right:0,bottom:0,width:400,background:"#fff",borderLeft:"1px solid #e2e8f0",boxShadow:"-12px 0 32px rgba(15,23,32,.10)",zIndex:1200,display:"flex",flexDirection:"column",fontFamily:"'Open Sans',sans-serif",transform:panelOpen?"translateX(0)":"translateX(100%)",transition:"transform .35s cubic-bezier(.2,.85,.3,1.05)"}}>
    {/* Thread switcher — at the very top, ABOVE the black header,
        so the agent can flip between conversations with this contact
        without leaving the panel. The earlier "Thread" label + dropdown
        bar was redundant: the listing strip below already tells the agent
        which conversation they're in, and direct/listing threads are
        switched by clicking inbox rows rather than by changing this
        dropdown. Removed for clarity. */}
    <div style={{background:"#000",color:"#fff",padding:"12px 16px",display:"flex",alignItems:"center",gap:10,flexShrink:0}}>
      {isDirect
        ? <div style={{display:"inline-flex",alignItems:"center",gap:6,fontSize:11,fontWeight:600,color:"#a5a0ff"}}><span>💬 Direct</span></div>
        : <div style={{display:"inline-flex",alignItems:"center",gap:6,fontSize:11,fontWeight:600}}>
            <div style={{width:10,height:10,borderRadius:2,background:pflioColor.c}}/>
            <span>{pflio}</span>
          </div>}
      <div style={{flex:1,textAlign:"center",fontSize:13,fontWeight:600,letterSpacing:".2px"}}>{contact?.name||"Contact"}</div>
      {/* Date label removed — per-message timestamps below already convey
          when each message was sent; the header date was a static
          "today" string that didn't carry useful context. */}
      {onMinimize&&<button onClick={onMinimize} title="Minimize" style={{marginLeft:6,background:"transparent",border:"none",color:"rgba(255,255,255,.7)",cursor:"pointer",padding:4,display:"flex",alignItems:"center",justifyContent:"center",borderRadius:4}} onMouseEnter={e=>{e.currentTarget.style.color="#fff";e.currentTarget.style.background="rgba(255,255,255,.12)";}} onMouseLeave={e=>{e.currentTarget.style.color="rgba(255,255,255,.7)";e.currentTarget.style.background="transparent";}}>
        {/* Downward chevron — "collapse this panel down to the dock
            bubble." More directional than a bare line at this contrast,
            while staying bare-bones (matches the X next to it). */}
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="6 9 12 15 18 9"/></svg>
      </button>}
      <button onClick={onClose} style={{marginLeft:6,background:"transparent",border:"none",color:"rgba(255,255,255,.7)",cursor:"pointer",padding:2,display:"flex",alignItems:"center"}} onMouseEnter={e=>e.currentTarget.style.color="#fff"} onMouseLeave={e=>e.currentTarget.style.color="rgba(255,255,255,.7)"}><Ic name="X" size={16}/></button>
    </div>
    {/* Listing tile — clickable when a listing is in scope. Click takes
        the agent to this contact's detail page → Listings tab with the
        listing's detail overlay auto-opened (see velocity:navigate-to-
        listing handler in app.jsx). The hover affordance (subtle bg +
        right-chevron fade) tells the agent it's interactive without
        being noisy. Direct threads have no listing context, so this
        whole strip is replaced by the muted "Direct message" label. */}
    <div onClick={isDirect ? undefined : (()=>{
      try{
        window.dispatchEvent(new CustomEvent("velocity:navigate-to-listing", {
          detail: {visitorEmail: contact?.email, listingId: activeListing?.id},
        }));
      }catch{}
    })}
    onMouseEnter={isDirect ? undefined : (e=>{
      e.currentTarget.style.background="#f8fafc";
      const ch=e.currentTarget.querySelector(".chat-hdr-chev");
      if(ch) ch.style.opacity="1";
    })}
    onMouseLeave={isDirect ? undefined : (e=>{
      e.currentTarget.style.background="#fff";
      const ch=e.currentTarget.querySelector(".chat-hdr-chev");
      if(ch) ch.style.opacity="0";
    })}
    style={{padding:"14px 16px",display:"flex",gap:12,alignItems:"center",borderBottom:"1px solid #eef1f6",flexShrink:0,cursor:isDirect?"default":"pointer",background:"#fff",transition:"background .15s"}}>
      {isDirect ? null : <>
        <div style={{width:74,height:58,borderRadius:6,overflow:"hidden",background:"#e2e8f0",flexShrink:0}}><img src={LISTING_IMGS_LG[imgIdx]} alt="" style={{width:"100%",height:"100%",objectFit:"cover",display:"block"}}/></div>
        <div style={{flex:1,minWidth:0}}>
          <div style={{fontSize:14,fontWeight:700,color:"#0f1f75",whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>{activeListing.addr}</div>
          <div style={{fontSize:12,color:"#64748b",marginTop:2}}>{activeListing.city}</div>
          <div style={{fontSize:12,color:"#0f1f75",marginTop:4,fontWeight:600}}>{fmtP(activeListing.price)} | {activeListing.beds} BD | {activeListing.baths} BA</div>
        </div>
        <span className="chat-hdr-chev" title="Open listing details" style={{display:"inline-flex",alignItems:"center",color:"#94a3b8",opacity:0,transition:"opacity .15s",flexShrink:0}}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="9 18 15 12 9 6"/></svg>
        </span>
      </>}
      {isDirect && <div style={{flex:1,minWidth:0}}>
        <div style={{fontSize:13,fontWeight:600,color:"#0f1f75"}}>Direct message</div>
        <div style={{fontSize:11.5,color:"#64748b",marginTop:2}}>Not tied to a specific listing.</div>
      </div>}
    </div>
    {!isDirect && <div style={{background:"#e8eaf6",padding:"8px 16px",display:"flex",alignItems:"center",gap:8,flexShrink:0,borderBottom:"1px solid #d8dbe8"}}>
      <span style={{display:"inline-flex",color:"#64748b"}}><Ic name="ThumbsUp" size={13}/></span>
      <span style={{fontSize:11,fontWeight:600,color:"#475569",flex:1}}>Suggested</span>
      <span style={{fontSize:11,color:"#94a3b8"}}>{suggestedDate}</span>
    </div>}
    <div ref={scrollRef} style={{flex:1,overflowY:"auto",padding:"16px 16px 8px",background:"#fff",display:"flex",flexDirection:"column",gap:14}}>
      {!account?<div style={{margin:"auto 0",textAlign:"center",fontSize:12,color:"#94a3b8",padding:"0 24px"}}>This contact doesn't have a Portfolio account yet — there's no thread to load. Once they register on a Portfolio website, messages will appear here.</div>:null}
      {account&&loading?<div style={{margin:"auto",fontSize:12,color:"#94a3b8"}}>Loading messages…</div>:null}
      {account&&loadError?<div style={{margin:"auto",fontSize:12,color:"#b91c1c"}}>Couldn't load: {loadError}</div>:null}
      {account&&!loading&&!loadError&&messages.length===0?<div style={{margin:"auto",fontSize:12,color:"#94a3b8",textAlign:"center",padding:"0 24px"}}>No messages yet. Send the first one below.</div>:null}
      {account&&!loading&&!loadError&&messages.map((m,i)=>m.from==="contact"?
        <div key={i} style={{display:"flex",gap:10,alignItems:"flex-start"}}>
          <div style={{width:32,height:32,borderRadius:"50%",background:"#94a3b8",color:"#fff",display:"flex",alignItems:"center",justifyContent:"center",fontSize:11,fontWeight:700,flexShrink:0}}>{initials}</div>
          <div style={{flex:1,minWidth:0}}>
            <div style={{fontSize:10,color:"#94a3b8",marginBottom:4}}>{m.date} {m.time}</div>
            <div style={{background:"#f1f5f9",color:"#334155",padding:"10px 12px",borderRadius:"4px 12px 12px 12px",fontSize:12.5,lineHeight:1.5,wordBreak:"break-word"}}>{m.text}</div>
          </div>
        </div>
      :
        <div key={i} style={{display:"flex",flexDirection:"column",alignItems:"flex-end"}}>
          <div style={{fontSize:10,color:"#94a3b8",marginBottom:4}}>{m.date} {m.time}</div>
          <div style={{background:"#dde2f5",color:"#1e293b",padding:"10px 12px",borderRadius:"12px 4px 12px 12px",fontSize:12.5,lineHeight:1.5,maxWidth:"82%",wordBreak:"break-word"}}>{m.text}</div>
        </div>
      )}
    </div>
    <div style={{padding:"12px 14px",borderTop:"1px solid #eef1f6",background:"#f8fafc",flexShrink:0}}>
      <div style={{display:"flex",alignItems:"center",gap:8,background:"#fff",border:"1px solid #d4d4e8",borderRadius:8,padding:"8px 10px"}}>
        <input value={draft} onChange={e=>setDraft(e.target.value)} onKeyDown={e=>{if(e.key==="Enter"&&!e.shiftKey){e.preventDefault();send();}}} placeholder={account?(sending?"Sending…":"Enter Message"):"Contact has no Portfolio account"} disabled={!account||sending} style={{flex:1,border:"none",outline:"none",background:"transparent",fontSize:13,color:"#334155",fontFamily:"'Open Sans',sans-serif"}}/>
        <button onClick={send} disabled={!canSend} style={{width:28,height:28,borderRadius:6,border:"none",background:canSend?"var(--primary)":"#cbd5e1",color:"#fff",cursor:canSend?"pointer":"default",display:"inline-flex",alignItems:"center",justifyContent:"center",flexShrink:0,transition:"background .15s"}}><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><line x1="5" y1="12" x2="19" y2="12"/><polyline points="13 6 19 12 13 18"/></svg></button>
      </div>
    </div>
  </div>;
}

function LstFilter({icon,label,value,options,onChange,variant}){const r=React.useRef(null);const[o,setO]=useDrop(r);const isPriceRange=variant==="priceRange";const isSqftRange=variant==="sqftRange";const isAcresRange=variant==="acresRange";const isRange=isPriceRange||isSqftRange||isAcresRange;const rangeMax=isPriceRange?PRICE_RANGE_MAX:isSqftRange?SQFT_RANGE_MAX:ACRES_RANGE_MAX;const rangeStep=isPriceRange?PRICE_RANGE_STEP:isSqftRange?SQFT_RANGE_STEP:ACRES_RANGE_STEP;const[draft,setDraft]=useState(isSqftRange?normSqftValue(value):isAcresRange?normAcresValue(value):normPriceValue(value));useEffect(()=>{if(o&&isRange)setDraft(isPriceRange?normPriceValue(value):isSqftRange?normSqftValue(value):normAcresValue(value));},[o,value,variant]);const triggerText=isPriceRange?priceFilterText(value):isSqftRange?sqftFilterText(value):isAcresRange?acresFilterText(value):variant==="multiSelect"?multiFilterText(value):value;const hasValue=variant==="multiSelect"?Array.isArray(value)&&value.length:!!value;const applyDraft=n=>{const next={min:Math.min(n.min,n.max),max:Math.max(n.min,n.max)};setDraft(next);onChange(next.min<=0&&next.max>=rangeMax?"":next);};const toggleMulti=x=>onChange(Array.isArray(value)&&value.includes(x)?value.filter(v=>v!==x):[...(Array.isArray(value)?value:[]),x]);return<div className="fdd" ref={r}><div className={"ftrig"+(o?" open":"")} onClick={()=>setO(!o)} style={o&&isRange?{borderRadius:6,borderBottomColor:"#d4d4e8"}:null}><div style={{display:"flex",alignItems:"center",gap:8,overflow:"hidden",flex:1}}>{triggerText?<span style={{fontSize:12,color:TXTNAME,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>{triggerText}</span>:<span style={{color:"#94a3b8",fontSize:13}}>{label}</span>}</div><div style={{display:"flex",alignItems:"center",gap:2}}>{hasValue&&<span className="fclear" onClick={e=>{e.stopPropagation();onChange(variant==="multiSelect"?[]:"");}}><Ic name="X" size={14}/></span>}<span style={{color:"#94a3b8",transition:"transform .2s",transform:o?"rotate(180deg)":"",display:"flex"}}><Ic name="ChevronDown" size={15}/></span></div></div>{o&&isRange?<div className="fmenu" style={{padding:0,overflow:"hidden",width:420,maxWidth:"min(420px,calc(100vw - 48px))",left:isAcresRange?"auto":0,right:isAcresRange?0:"auto",top:"calc(100% + 6px)",borderTop:"1px solid #d4d4e8",borderRadius:10,boxShadow:"0 12px 28px rgba(15,23,32,.14)"}}><div style={{padding:"14px 16px 16px",display:"flex",flexDirection:"column",gap:16}}><div style={{display:"flex",alignItems:"center",justifyContent:isPriceRange?"space-between":"flex-end"}}>{isPriceRange&&<div style={{fontSize:12,color:"#64748b"}}>Currency: <span style={{color:"#0f1f75",fontWeight:600}}>USD</span></div>}<button type="button" onClick={()=>setO(false)} style={{border:"none",background:"transparent",color:"#64748b",cursor:"pointer",padding:0,display:"flex"}}><Ic name="X" size={16}/></button></div><div style={{position:"relative",height:24,display:"flex",alignItems:"center"}}><div style={{position:"absolute",left:9,right:9,top:0,bottom:0,display:"flex",alignItems:"center"}}><div style={{position:"absolute",left:0,right:0,height:8,borderRadius:999,background:"#dbe2f1"}}/><div style={{position:"absolute",left:(draft.min/rangeMax*100)+"%",right:(100-draft.max/rangeMax*100)+"%",height:8,borderRadius:999,background:"#11135d"}}/><div style={{position:"absolute",left:`calc(${draft.min/rangeMax*100}% - 7px)`,width:14,height:14,borderRadius:"50%",background:"#fff",border:"1px solid #cbd5e1",boxShadow:"0 1px 3px rgba(0,0,0,.12)"}}/><div style={{position:"absolute",left:`calc(${draft.max/rangeMax*100}% - 7px)`,width:14,height:14,borderRadius:"50%",background:"#fff",border:"1px solid #cbd5e1",boxShadow:"0 1px 3px rgba(0,0,0,.12)"}}/></div><input className="range-dual" type="range" min="0" max={rangeMax} step={rangeStep} value={draft.min} onChange={e=>applyDraft({min:Math.min(+e.target.value,draft.max),max:draft.max})} style={{position:"absolute",inset:0,opacity:0,cursor:"pointer"}}/><input className="range-dual" type="range" min="0" max={rangeMax} step={rangeStep} value={draft.max} onChange={e=>applyDraft({min:draft.min,max:Math.max(+e.target.value,draft.min)})} style={{position:"absolute",inset:0,opacity:0,cursor:"pointer"}}/></div><div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:14}}><input value={draft.min?draft.min.toLocaleString():""} placeholder={isAcresRange?"Minimum":"Min"} onChange={e=>{const cleaned=(e.target.value||"").replace(/[^0-9.]/g,"");const n=isAcresRange?parseFloat(cleaned):parseInt(cleaned,10);applyDraft({min:Number.isFinite(n)?Math.min(n,draft.max):0,max:draft.max});}} style={{height:42,border:"1px solid #d5d9e2",borderRadius:6,padding:"0 14px",fontSize:13,color:"#334155",outline:"none",minWidth:0}}/><input value={draft.max<rangeMax?draft.max.toLocaleString():""} placeholder={isAcresRange?"Maximum":"Max"} onChange={e=>{const cleaned=(e.target.value||"").replace(/[^0-9.]/g,"");const n=isAcresRange?parseFloat(cleaned):parseInt(cleaned,10);applyDraft({min:draft.min,max:Number.isFinite(n)?Math.max(n,draft.min):rangeMax});}} style={{height:42,border:"1px solid #d5d9e2",borderRadius:6,padding:"0 14px",fontSize:13,color:"#334155",outline:"none",minWidth:0}}/></div></div></div>:o&&variant==="multiSelect"?<div className="fmenu"><div className="fmenu-scroll">{options.map(x=>{const active=Array.isArray(value)&&value.includes(x);return<div key={x} className="fopt" onClick={()=>toggleMulti(x)} style={{display:"flex",alignItems:"center",gap:10}}><div className="fchk" style={{flexShrink:0}}>{active&&CHKSVG}</div><span style={{color:active?TXTNAME:TXT,fontWeight:active?600:400}}>{x}</span></div>;})}</div></div>:o&&<div className="fmenu"><div className="fmenu-scroll">{options.map(x=><div key={x} className="fopt" onClick={()=>{onChange(x);setO(false);}}><span style={{color:value===x?TXTNAME:TXT,fontWeight:value===x?600:400}}>{x}</span></div>)}</div></div>}</div>;}

function ListingsTab({contact,sType,setSType,priceF,setPriceF,bedsF,setBedsF,bathsF,setBathsF,sqftF,setSqftF,typeF,setTypeF,onLogActivity}){
const[page,setPage]=useState(1);const[sk,setSk]=useState("addr");const[sd,setSd]=useState("asc");const[sel,setSel]=useState(new Set());const[vm,setVm]=useState("list");const[mapTab,setMapTab]=useState("location");const[selListing,setSelListing]=useState(null);const[selListingIdx,setSelListingIdx]=useState(0);const[suggestOpen,setSuggestOpen]=useState(false);const[emailOpen,setEmailOpen]=useState(false);const[printOpen,setPrintOpen]=useState(false);const[tourOpen,setTourOpen]=useState(false);const[extraListings,setExtraListings]=useState([]);const[saveOpen,setSaveOpen]=useState(false);const[saveTitle,setSaveTitle]=useState("");const[saveShare,setSaveShare]=useState(false);const[saveAlert,setSaveAlert]=useState(false);const[saveBusy,setSaveBusy]=useState(false);const[savedSearchesVersion,setSavedSearchesVersion]=useState(0);const[pflioMap,setPflioMap]=useState({});const[actModal,setActModal]=useState(null);const[savedSearch,setSavedSearch]=useState("");const[chatListing,setChatListing]=useState(null);
// Per-contact unread listing set, drives the red dot on the message
// icon. Cleared when the agent opens the chat panel for that listing.
const unreadListingSet=useListingUnreadSet(contact?.email||"");

// ── Live data: Portfolio API saved-listing rows for this contact ────────
// Same source of truth as PortfolioTab uses, so any status change made
// here is reflected when the user switches to the Portfolio tab and vice
// versa. See useContactSavedListings near the top of this file.
const portfolioData=useContactSavedListings(contact);
const{byListingId:apiByListingId,reloadListings,account:portfolioAccount}=portfolioData;
const[realSavedSearches,setRealSavedSearches]=useState([]);
useEffect(()=>{
  if(!portfolioAccount){setRealSavedSearches([]);return;}
  let cancelled=false;
  (async()=>{
    try{
      const r=await window.vPortfolioApi.listSavedSearches(portfolioAccount.id);
      if(!cancelled)setRealSavedSearches(r.data||[]);
    }catch(e){
      console.warn("[ListingsTab] listSavedSearches failed:",e?.message||e);
    }
  })();
  return()=>{cancelled=true;};
},[portfolioAccount?.id,savedSearchesVersion]);
const applySavedSearch=(s)=>{
  const c=s.criteria||{};
  setPriceF(c.price||"");
  setBedsF(c.beds||"");
  setBathsF(c.baths||"");
  setSqftF(c.sqft||"");
  setTypeF(Array.isArray(c.types)?c.types:[]);
};
const effPflio=l=>{
  const apiRow=apiByListingId[l.id];
  if(apiRow)return fromApiStatus(apiRow.status);
  if(pflioMap[l.id]!==undefined)return pflioMap[l.id];
  return l.pflio;
};
const handlePflioChange=(listing,uiStatus)=>persistPflioChange({
  listing,uiStatus,apiByListingId,portfolioAccount,setPflioMap,reloadListings,where:"ListingsTab"
});
const hasSwitchedRef=useRef(false);const[exitingMap,setExitingMap]=useState(false);const fromMapExitRef=useRef(false);
// ── Listing-tile-click handoff from ListingChatPanel ──────────────────
// When the agent clicks the listing tile inside the chat panel, app.jsx
// stashes window.__pendingListingOpen={listingId} and routes us here.
// On mount we consume the slot and auto-open the listing detail overlay
// for that listing, then clear the slot so a later remount doesn't
// re-trigger. Mirrors __pendingChatRequest's pattern.
useEffect(()=>{
  const req=window.__pendingListingOpen;
  if(!req||!req.listingId)return;
  const target=LISTING_DATA.find(l=>l.id===req.listingId);
  if(target){
    setSelListing(target);
    // selListingIdx is used by the overlay's prev/next; pick the index
    // within LISTING_DATA so navigation stays consistent.
    setSelListingIdx(LISTING_DATA.indexOf(target));
  }
  window.__pendingListingOpen=null;
},[]);
const setVmAnim=(v)=>{hasSwitchedRef.current=true;if(vm==="map"&&v!=="map"&&!exitingMap){setExitingMap(true);fromMapExitRef.current=true;setTimeout(()=>{setExitingMap(false);setVm(v);},380);}else{fromMapExitRef.current=false;setVm(v);}};
const mapDivRef=useRef(null);const mapRef=useRef(null);const boundaryLayerRef=useRef(null);
const radiusLayerRef=useRef(null);const radiusHandleRef=useRef(null);const radiusStateRef=useRef({km:15,center:[40.7128,-73.9352]});
useEffect(()=>setPage(1),[priceF,bedsF,bathsF,sqftF,typeF,sType]);
const filtered=useMemo(()=>{let r=[...LISTING_DATA,...extraListings];if(priceF){if(typeof priceF==="string"){const rngs={"Under $500K":[0,500000],"$500K–$1M":[500000,1000000],"$1M–$3M":[1000000,3000000],"$3M–$5M":[3000000,5000000],"$5M+":[5000000,Infinity]};const rng=rngs[priceF];if(rng)r=r.filter(l=>l.price>=rng[0]&&l.price<rng[1]);}else{const min=priceF.min||0;const max=priceF.max>=PRICE_RANGE_MAX?Infinity:priceF.max;r=r.filter(l=>l.price>=min&&l.price<=max);}}if(bedsF)r=r.filter(l=>bedsF==="4+"?l.beds>=4:l.beds===parseInt(bedsF));if(bathsF)r=r.filter(l=>bathsF==="3+"?l.baths>=3:l.baths===parseInt(bathsF));if(sqftF){const min=sqftF.min||0;const max=sqftF.max>=SQFT_RANGE_MAX?Infinity:sqftF.max;r=r.filter(l=>l.sqft>=min&&l.sqft<=max);}if(Array.isArray(typeF)&&typeF.length)r=r.filter(l=>typeF.includes(l.type));r.sort((a,b)=>{const d=sd==="asc"?1:-1;if(sk==="price")return d*(a.price-b.price);if(sk==="beds")return d*(a.beds-b.beds);if(sk==="sqft")return d*(a.sqft-b.sqft);if(sk==="type")return d*a.type.localeCompare(b.type);if(sk==="laAct")return d*a.laAct.localeCompare(b.laAct);return d*a.addr.localeCompare(b.addr);});return r;},[priceF,bedsF,bathsF,sqftF,typeF,sk,sd]);

useEffect(()=>{
  if(vm!=="map"){if(mapRef.current){mapRef.current.remove();mapRef.current=null;}return;}
  const t=setTimeout(()=>{
    if(!mapDivRef.current)return;
    if(mapRef.current){mapRef.current.remove();mapRef.current=null;}
    const map=L.map(mapDivRef.current,{zoomControl:false}).setView([40.7128,-73.9352],11);
    L.control.zoom({position:"bottomleft"}).addTo(map);
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",{attribution:'© <a href="https://openstreetmap.org">OpenStreetMap</a>'}).addTo(map);
    filtered.forEach((l,i)=>{
      const lat=40.7128+Math.sin(i*2.37+0.5)*0.11;
      const lng=-73.9352+Math.cos(i*1.89+1.2)*0.16;
      const price=l.price>=1000000?(Math.round(l.price/100000)/10)+"M":Math.round(l.price/1000)+"K";
      const icon=L.divIcon({className:"",html:'<div style="background:var(--primary);color:#fff;border-radius:50%;width:36px;height:36px;display:flex;align-items:center;justify-content:center;font-size:9px;font-weight:700;border:2px solid rgba(255,255,255,.85);box-shadow:0 2px 10px rgba(0,0,0,.28);cursor:pointer">'+price+"</div>",iconSize:[36,36],iconAnchor:[18,18]});
      L.marker([lat,lng],{icon}).bindPopup("<b style='font-size:12px'>"+l.addr+"</b><br/><span style='color:var(--primary);font-weight:600'>"+("$"+l.price.toLocaleString())+"</span><br/><small>"+l.beds+"bd · "+l.baths+"ba · "+l.sqft.toLocaleString()+" sqft</small>").addTo(map);
    });
    mapRef.current=map;
    window._crmMap=map;
    setTimeout(()=>{if(mapRef.current)mapRef.current.invalidateSize();},420);
    setTimeout(()=>{if(mapRef.current)mapRef.current.invalidateSize();},700);
  },80);
  let ro=null;
  if(mapDivRef.current&&typeof ResizeObserver!=="undefined"){
    ro=new ResizeObserver(()=>{if(mapRef.current)mapRef.current.invalidateSize();});
    ro.observe(mapDivRef.current);
  }
  return()=>{clearTimeout(t);if(ro)ro.disconnect();if(mapRef.current){mapRef.current.remove();mapRef.current=null;}};
},[vm,filtered]);

useEffect(()=>{
  if(vm!=="map")return;
  if(radiusLayerRef.current){radiusLayerRef.current.remove();radiusLayerRef.current=null;}
  if(radiusHandleRef.current){radiusHandleRef.current.remove();radiusHandleRef.current=null;}
  if(mapTab!=="radius")return;
  let cancelledR=false;
  function tryRadius(){
    if(cancelledR)return;
    if(!mapRef.current){setTimeout(tryRadius,100);return;}
    const map=mapRef.current;
    const{km,center}=radiusStateRef.current;
    const[clat,clng]=center;
    const radiusM=km*1000;
    const circle=L.circle([clat,clng],{radius:radiusM,color:"var(--primary)",weight:2.5,fillColor:"var(--primary)",fillOpacity:0.12}).addTo(map);
    radiusLayerRef.current=circle;
    const mPerDegLng=111320*Math.cos(clat*Math.PI/180);
    const handleLng=clng+(radiusM/mPerDegLng);
    const handleIcon=L.divIcon({className:"",html:'<div style="width:14px;height:14px;background:#fff;border:2.5px solid var(--primary);border-radius:50%;cursor:ew-resize;box-shadow:0 1px 6px rgba(0,0,0,.4)"></div>',iconSize:[14,14],iconAnchor:[7,7]});
    const handle=L.marker([clat,handleLng],{icon:handleIcon,draggable:true}).addTo(map);
    radiusHandleRef.current=handle;
    handle.on('drag',function(e){
      const pos=e.target.getLatLng();
      const dlng=pos.lng-clng;const dlat=pos.lat-clat;
      const m111=111320;const mPerLng=m111*Math.cos(clat*Math.PI/180);
      const dist=Math.sqrt(dlat*dlat*m111*m111+dlng*dlng*mPerLng*mPerLng);
      circle.setRadius(Math.max(500,dist));
    });
    handle.on('dragend',function(e){
      const pos=e.target.getLatLng();
      const dlng=pos.lng-clng;const dlat=pos.lat-clat;
      const m111=111320;const mPerLng=m111*Math.cos(clat*Math.PI/180);
      const dist=Math.max(500,Math.sqrt(dlat*dlat*m111*m111+dlng*dlng*mPerLng*mPerLng));
      circle.setRadius(dist);
      const snapLng=clng+(dist/mPerLng);
      handle.setLatLng([clat,snapLng]);
      radiusStateRef.current={km:dist/1000,center};
    });
  }
  tryRadius();
  return()=>{cancelledR=true;if(radiusLayerRef.current){radiusLayerRef.current.remove();radiusLayerRef.current=null;}if(radiusHandleRef.current){radiusHandleRef.current.remove();radiusHandleRef.current=null;}};
},[mapTab,vm]);

useEffect(()=>{
  if(vm!=="map")return;
  if(boundaryLayerRef.current){boundaryLayerRef.current.remove();boundaryLayerRef.current=null;}
  if(mapTab!=="location")return;
  // Poll until map is ready, then load boundary
  let cancelled=false;
  function tryLoad(){
    if(cancelled)return;
    if(!mapRef.current){setTimeout(tryLoad,100);return;}
    fetch("https://raw.githubusercontent.com/dwillis/nyc-maps/master/boroughs.geojson")
      .then(r=>r.json())
      .then(data=>{
        if(cancelled||!mapRef.current)return;
        boundaryLayerRef.current=L.geoJSON(data,{style:{color:"#3b5bdb",weight:2.5,fillColor:"#6685e0",fillOpacity:0.25}}).addTo(mapRef.current);
      }).catch(()=>{});
  }
  tryLoad();
  return()=>{cancelled=true;if(boundaryLayerRef.current){boundaryLayerRef.current.remove();boundaryLayerRef.current=null;}};
},[mapTab,vm]);

const totalPgs=Math.max(1,Math.ceil(filtered.length/LD_PP));const pgItems=filtered.slice((page-1)*LD_PP,page*LD_PP);
const togSort=k=>{if(sk===k)setSd(d=>d==="asc"?"desc":"asc");else{setSk(k);setSd(k==="addr"?"asc":"desc");}};
const togSel=id=>setSel(p=>{const n=new Set(p);n.has(id)?n.delete(id):n.add(id);return n;});
const clearSel=()=>setSel(new Set());
const addSel=id=>setSel(p=>new Set([...p,id]));
const selectedCount=sel.size;
const selectedListings=useMemo(()=>LISTING_DATA.filter(l=>sel.has(l.id)),[sel]);
const fmtP=p=>"$"+p.toLocaleString();
const LBC="#d5d9e2";
const thBase={padding:"12px 16px",fontSize:11,fontWeight:600,color:TXTSUB,background:"#eef1f6",textAlign:"left",whiteSpace:"nowrap",letterSpacing:".5px",textTransform:"uppercase",position:"sticky",top:0,zIndex:10,boxShadow:`inset 0 1px 0 ${LBC}, inset 0 -1px 0 ${LBC}`};
const thStyle=(col)=>({...thBase,cursor:"pointer",userSelect:"none"});
const thArr=(col)=>{const a=sk===col;return<span className="th-arrow" style={{display:"inline-flex",color:a?"var(--primary)":"#cbd5e1",transform:a&&sd==="desc"?"rotate(180deg)":"",opacity:a?1:0,transition:"opacity .12s"}}><Ic name="ChevronDown" size={11}/></span>;};
const thPlain={...thBase};
const ltdBase={fontSize:13,color:TXT,boxShadow:"inset 0 -1px 0 #e5e7eb"};
const ltdFirst={boxShadow:`inset 1px 0 0 ${LBC}, inset 0 -1px 0 #e5e7eb`};
const ltdLast={boxShadow:`inset -1px 0 0 ${LBC}, inset 0 -1px 0 #e5e7eb`};
const ltdFirstL={boxShadow:`inset 1px 0 0 ${LBC}, inset 0 -1px 0 ${LBC}`,borderRadius:"0 0 0 8px"};
const ltdLastL={boxShadow:`inset -1px 0 0 ${LBC}, inset 0 -1px 0 ${LBC}`,borderRadius:"0 0 8px 0"};
const ltdMidL={boxShadow:`inset 0 -1px 0 ${LBC}`};

const mapIcon=<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><polygon points="1 6 1 22 8 18 16 22 23 18 23 2 16 6 8 2 1 6"/><line x1="8" y1="2" x2="8" y2="18"/><line x1="16" y1="6" x2="16" y2="22"/></svg>;
const starIcon=<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>;
const plusSvg=<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round"><line x1="12" y1="4" x2="12" y2="20"/><line x1="4" y1="12" x2="20" y2="12"/></svg>;

return<div style={{display:"flex",flexDirection:"column",flex:1,minHeight:0,padding:"20px 0 0 24px",paddingBottom:selectedCount?74:0}}>
<div style={{display:"flex",alignItems:"center",marginBottom:20,flexShrink:0,paddingRight:24}}>
  <div style={{flex:1,display:"flex",gap:6,justifyContent:"flex-start"}}>
    <div className={"vbtn"+(vm==="list"?" on":"")} title="List" onClick={()=>setVmAnim("list")}><Ic name="List" size={13}/></div>
    <div className={"vbtn"+(vm==="map"?" on":"")} title="Map" onClick={()=>setVmAnim("map")}>{mapIcon}</div>
    <div className="vbtn" title="Save Search" onClick={()=>setSaveOpen(true)}>{starIcon}</div>
  </div>
  <div style={{textAlign:"center"}}><span style={{fontSize:13,fontWeight:600,color:"#94a3b8"}}>{filtered.length} {sType} Listings in New York City</span></div>
  <div style={{flex:1,display:"flex",justifyContent:"flex-end"}}><SavedSearchSelect value={savedSearch} onChange={setSavedSearch} realSearches={realSavedSearches} onApply={applySavedSearch} onDelete={async s=>{if(!window.confirm(`Delete saved search "${s.name}"?`))return;try{await window.vPortfolioApi.deleteSavedSearch(s.id);if(savedSearch===s.name)setSavedSearch("");setSavedSearchesVersion(v=>v+1);}catch(e){window.alert("Delete failed: "+(e?.message||e));}}}/></div>
</div>

{(vm==="map"||exitingMap)?(
<div key="lst-map" style={{display:"flex",gap:16,height:580,paddingRight:24,overflow:"hidden"}}>
  <div className={exitingMap?"lst-table-expand":hasSwitchedRef.current?"lst-table-anim":""} style={{flex:"0 0 50%",overflow:"hidden",display:"flex",flexDirection:"column",...CARD,border:"none"}}>
    <div style={{overflowY:"auto",flex:1}}>
      <table style={{width:"100%",borderCollapse:"separate",borderSpacing:0,tableLayout:"fixed",minWidth:0}}>
        <colgroup><col style={{width:36}}/><col style={{width:56}}/><col/><col style={{width:110}}/><col style={{width:44}}/><col style={{width:44}}/></colgroup>
        <thead><tr>
          {(()=>{const all=filtered.length>0&&filtered.every(c=>sel.has(c.id));return<th className="th-first" style={{...thPlain,padding:"12px 0",textAlign:"center",cursor:"pointer",borderRadius:"8px 0 0 0",boxShadow:`inset 0 1px 0 ${LBC}, inset 0 -1px 0 ${LBC}, inset 1px 0 0 ${LBC}`}} onClick={()=>{if(all){clearSel();}else{setSel(new Set([...sel,...filtered.map(c=>c.id)]));}}}><div className={"tbl-chk"+(all?" checked":"")}>{all?<svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3"><polyline points="20 6 9 17 4 12"/></svg>:<svg className="chk-ghost" width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="#94a3b8" strokeWidth="3"><polyline points="20 6 9 17 4 12"/></svg>}</div></th>;})()}
          <th style={{...thPlain,padding:"12px 8px",width:64,minWidth:64,maxWidth:64}}/>
          <th onClick={()=>togSort("addr")} style={thStyle("addr")}><div style={{display:"flex",alignItems:"center",gap:3}}>Address {thArr("addr")}</div></th>
          <th onClick={()=>togSort("price")} style={thStyle("price")}><div style={{display:"flex",alignItems:"center",gap:3,justifyContent:"flex-end"}}>Price {thArr("price")}</div></th>
          <th onClick={()=>togSort("beds")} style={thStyle("beds")}><div style={{display:"flex",alignItems:"center",gap:3}}>Bd {thArr("beds")}</div></th>
          <th className="th-last" style={{...thPlain,borderRadius:"0 8px 0 0",boxShadow:`inset 0 1px 0 ${LBC}, inset 0 -1px 0 ${LBC}, inset -1px 0 0 ${LBC}`}}>Ba</th>
        </tr></thead>
        <tbody>
          {filtered.map((l,i)=>{
            const isSel=sel.has(l.id);const isLast=i===filtered.length-1;
            return<tr key={l.id} className={"trow"+(i%2?" trow-even":"")}>
              <td style={{...ltdBase,padding:"12.5px 0",textAlign:"center",...(isLast?ltdFirstL:ltdFirst)}}><div className={"tbl-chk"+(isSel?" checked":"")} onClick={()=>togSel(l.id)}>{isSel?<svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3"><polyline points="20 6 9 17 4 12"/></svg>:<svg className="chk-ghost" width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="#94a3b8" strokeWidth="3"><polyline points="20 6 9 17 4 12"/></svg>}</div></td>
              <td style={{...ltdBase,padding:"12.5px 8px",...(isLast?ltdMidL:{})}}><ListingThumbHover listing={l} imgIndex={i}/></td>
              <td style={{...ltdBase,overflow:"hidden",...(isLast?ltdMidL:{})}}><div style={{fontWeight:600,color:TXTNAME,fontSize:13,cursor:"pointer",whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>{l.addr}</div><div style={{fontSize:11,color:TXTSUB}}>{l.city}</div></td>
              <td style={{...ltdBase,...(isLast?ltdMidL:{}),fontWeight:600,color:TXT,fontSize:12,whiteSpace:"nowrap",textAlign:"right"}}>{fmtP(l.price)}</td>
              <td style={{...ltdBase,...(isLast?ltdMidL:{}),fontSize:12,textAlign:"center"}}>{l.beds}</td>
              <td style={{...ltdBase,...(isLast?ltdLastL:ltdLast),fontSize:12,textAlign:"center"}}>{l.baths}</td>
            </tr>;
          })}
        </tbody>
      </table>
    </div>
  </div>
  <div className={exitingMap?"lst-map-exit":hasSwitchedRef.current?"lst-map-anim":""} style={{flex:1,borderRadius:8,overflow:"hidden",border:"1px solid #e2e8f0",position:"relative"}}>
    {(()=>{
      const MAP_TABS=[
        {key:"location",label:"Location",icon:<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M12 22s-8-4.5-8-11.8A8 8 0 0112 2a8 8 0 018 8.2c0 7.3-8 11.8-8 11.8z"/><circle cx="12" cy="10" r="3"/></svg>},
        {key:"map",label:"Map",icon:<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><polygon points="1 6 1 22 8 18 16 22 23 18 23 2 16 6 8 2 1 6"/><line x1="8" y1="2" x2="8" y2="18"/><line x1="16" y1="6" x2="16" y2="22"/></svg>},
        {key:"draw",label:"Draw",icon:<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M12 19l7-7 3 3-7 7-3-3z"/><path d="M18 13l-1.5-7.5L2 2l3.5 14.5L13 18l5-5z"/><path d="M2 2l7.586 7.586"/><circle cx="11" cy="11" r="2"/></svg>},
        {key:"radius",label:"Radius",icon:<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="4"/><line x1="12" y1="2" x2="12" y2="8"/></svg>},
      ];
      return<div style={{position:"absolute",top:0,left:0,right:0,zIndex:1000}}>
        <div style={{display:"flex"}}>
          {MAP_TABS.map((t,i)=>{
            const active=mapTab===t.key;
            return<div key={t.key} onClick={()=>setMapTab(t.key)} style={{flex:1,display:"flex",alignItems:"center",justifyContent:"center",gap:6,padding:"10px 0",cursor:"pointer",fontSize:11,fontWeight:600,letterSpacing:".4px",textTransform:"uppercase",color:"#fff",background:active?"rgba(0,0,0,1)":"rgba(0,0,0,0.7)",borderBottom:"2px solid transparent",borderRight:i<3?"1px solid rgba(255,255,255,.08)":"none",transition:"all .15s",userSelect:"none"}} onMouseEnter={e=>{if(!active)e.currentTarget.style.background="rgba(0,0,0,0.5)";}} onMouseLeave={e=>{if(!active)e.currentTarget.style.background="rgba(0,0,0,0.7)";}}>
              {t.icon}{t.label}
            </div>;
          })}
        </div>
        {mapTab==="draw"&&<div style={{background:"rgba(145,161,193,0.75)",padding:"9px 16px",textAlign:"center",fontSize:11.5,fontWeight:500,color:"#e2e8f0",letterSpacing:".1px"}}>Click Map To Add Polygon Points To Create One Or More Custom Search Areas</div>}
        {mapTab==="radius"&&<div style={{background:"rgba(145,161,193,0.75)",padding:"9px 16px",textAlign:"center",fontSize:11.5,fontWeight:500,color:"#e2e8f0",letterSpacing:".1px"}}>Change Center Point And Distance By Dragging Radius Handles Or Searching A New Location</div>}
      </div>;
    })()}
    <div ref={mapDivRef} style={{position:"absolute",inset:0}}/>
    {mapTab==="draw"&&<div style={{position:"absolute",top:90,right:12,zIndex:1001,display:"flex",flexDirection:"column",gap:6}}>
      <button style={{display:"flex",flexDirection:"column",alignItems:"center",gap:4,padding:"10px 16px",background:"rgba(22,26,36,0.92)",border:"1px solid rgba(255,255,255,.15)",borderRadius:6,color:"#e2e8f0",cursor:"pointer",fontSize:11,fontWeight:600,minWidth:68,boxShadow:"0 2px 8px rgba(0,0,0,.35)"}} onMouseEnter={e=>e.currentTarget.style.background="rgba(90,82,224,0.8)"} onMouseLeave={e=>e.currentTarget.style.background="rgba(22,26,36,0.92)"}>
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><rect x="3" y="3" width="18" height="18" rx="2"/><line x1="12" y1="8" x2="12" y2="16"/><line x1="8" y1="12" x2="16" y2="12"/></svg>
        +Area
      </button>
      <button style={{display:"flex",flexDirection:"column",alignItems:"center",gap:4,padding:"10px 16px",background:"rgba(22,26,36,0.92)",border:"1px solid rgba(255,255,255,.15)",borderRadius:6,color:"#e2e8f0",cursor:"pointer",fontSize:11,fontWeight:600,minWidth:68,boxShadow:"0 2px 8px rgba(0,0,0,.35)"}} onMouseEnter={e=>e.currentTarget.style.background="rgba(185,28,28,0.8)"} onMouseLeave={e=>e.currentTarget.style.background="rgba(22,26,36,0.92)"}>
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 01-2 2H8a2 2 0 01-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4h6v2"/></svg>
        Delete
      </button>
    </div>}
  </div>
</div>
):(
<div key="lst-list" className={"tbl-scroll"+(hasSwitchedRef.current&&!fromMapExitRef.current?" lst-view-anim":"")} style={{flex:1,minHeight:0}}>
    <div style={{paddingRight:18}}>
    <table style={{width:"100%",borderCollapse:"separate",borderSpacing:0,tableLayout:"fixed",minWidth:940}}>
      <colgroup><col style={{width:40}}/><col style={{width:64}}/><col style={{width:240}}/><col style={{width:120}}/><col/><col/><col/><col/><col/><col/><col/><col style={{width:120}}/></colgroup>
      <thead><tr>
        {(()=>{const all=pgItems.length>0&&pgItems.every(c=>sel.has(c.id));return<th className="th-first" style={{...thPlain,padding:"12px 0",textAlign:"center",cursor:"pointer",borderRadius:"8px 0 0 0",boxShadow:`inset 0 1px 0 ${LBC}, inset 0 -1px 0 ${LBC}, inset 1px 0 0 ${LBC}`}} onClick={()=>{if(all){clearSel();}else{setSel(new Set([...sel,...pgItems.map(c=>c.id)]));}}}><div className={"tbl-chk"+(all?" checked":"")}>{all?<svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3"><polyline points="20 6 9 17 4 12"/></svg>:<svg className="chk-ghost" width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="#94a3b8" strokeWidth="3"><polyline points="20 6 9 17 4 12"/></svg>}</div></th>;})()}
        <th style={{...thPlain,padding:"12px 8px",width:64,minWidth:64,maxWidth:64}}/>
        <th onClick={()=>togSort("addr")} style={thStyle("addr")}><div style={{display:"flex",alignItems:"center",gap:3}}>Address {thArr("addr")}</div></th>
        <th onClick={()=>togSort("price")} style={thStyle("price")}><div style={{display:"flex",alignItems:"center",gap:3,justifyContent:"flex-end"}}>Price {thArr("price")}</div></th>
        <th onClick={()=>togSort("beds")} style={thStyle("beds")}><div style={{display:"flex",alignItems:"center",gap:3,justifyContent:"center"}}>Beds {thArr("beds")}</div></th>
        <th style={{...thPlain,textAlign:"center"}}>Baths</th>
        <th onClick={()=>togSort("sqft")} style={thStyle("sqft")}><div style={{display:"flex",alignItems:"center",gap:3,justifyContent:"center"}}>Sq Ft {thArr("sqft")}</div></th>
        <th onClick={()=>togSort("type")} style={thStyle("type")}><div style={{display:"flex",alignItems:"center",gap:3,justifyContent:"center"}}>Type {thArr("type")}</div></th>
        <th style={{...thPlain,textAlign:"center"}}>Status</th>
        <th onClick={()=>togSort("pflio")} style={thStyle("pflio")}><div style={{display:"flex",alignItems:"center",gap:3}}>Portfolio {thArr("pflio")}</div></th>
        <th onClick={()=>togSort("laAct")} style={thStyle("laAct")}><div style={{display:"flex",alignItems:"center",gap:3}}>Last Action {thArr("laAct")}</div></th>
        <th className="th-last" style={{...thPlain,padding:"12px 14px 12px 6px",borderRadius:"0 8px 0 0",boxShadow:`inset 0 1px 0 ${LBC}, inset 0 -1px 0 ${LBC}, inset -1px 0 0 ${LBC}`}}/>
      </tr></thead>
      <tbody>
        {pgItems.map((l,i)=>{
          const isSel=sel.has(l.id);
          const isLast=i===pgItems.length-1;
          return<tr key={l.id} className={"trow"+(i%2?" trow-even":"")}>
            <td style={{...ltdBase,padding:"12.5px 0",textAlign:"center",...(isLast?ltdFirstL:ltdFirst)}}><div className={"tbl-chk"+(isSel?" checked":"")} onClick={()=>togSel(l.id)}>{isSel?<svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3"><polyline points="20 6 9 17 4 12"/></svg>:<svg className="chk-ghost" width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="#94a3b8" strokeWidth="3"><polyline points="20 6 9 17 4 12"/></svg>}</div></td>
            <td style={{...ltdBase,padding:"12.5px 8px",...(isLast?ltdMidL:{})}}><ListingThumbHover listing={l} imgIndex={filtered.indexOf(l)}/></td>
            <td style={{...ltdBase,overflow:"hidden",padding:"12.5px 8px 12.5px 8px",...(isLast?ltdMidL:{})}}><div onClick={()=>{setSelListing(l);setSelListingIdx(filtered.indexOf(l));}} style={{fontWeight:600,color:TXTNAME,fontSize:13,cursor:"pointer",whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>{l.addr}</div><div style={{fontSize:11,color:TXTSUB}}>{l.city}</div></td>
            <td style={{...ltdBase,...(isLast?ltdMidL:{}),fontWeight:600,color:TXT,fontSize:12,whiteSpace:"nowrap",textAlign:"right"}}>{fmtP(l.price)}</td>
            <td style={{...ltdBase,...(isLast?ltdMidL:{}),fontSize:12,textAlign:"center"}}>{l.beds}</td>
            <td style={{...ltdBase,...(isLast?ltdMidL:{}),fontSize:12,textAlign:"center"}}>{l.baths}</td>
            <td style={{...ltdBase,...(isLast?ltdMidL:{}),fontSize:12,textAlign:"center"}}>{l.sqft.toLocaleString()}</td>
            <td style={{...ltdBase,...(isLast?ltdMidL:{}),fontSize:12,textAlign:"center",overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{l.type}</td>
            <td style={{...ltdBase,...(isLast?ltdMidL:{}),textAlign:"center",fontSize:12}}>{l.status}</td>
            <td style={{...ltdBase,...(isLast?ltdMidL:{}),overflow:"visible"}}><PflioCell value={effPflio(l)} onUpdate={v=>handlePflioChange(l,v)}/></td>
            <td style={{...ltdBase,...(isLast?ltdMidL:{}),cursor:l.laIc&&l.laDt?"pointer":"default"}} onClick={e=>{if(!l.laIc||!l.laDt)return;e.stopPropagation();const act=LAIC_TO_ACT[l.laIc]||"email";setActModal({contact,action:act});}} onMouseEnter={e=>{if(!l.laIc)return;const el=e.currentTarget.querySelector('.la-inner');if(el){el.style.color="var(--primary)";el.style.fontWeight="600";}const ic=e.currentTarget.querySelector('.la-ic');if(ic)ic.style.color="var(--primary)";}} onMouseLeave={e=>{const el=e.currentTarget.querySelector('.la-inner');if(el){el.style.color=TXT;el.style.fontWeight="";}const ic=e.currentTarget.querySelector('.la-ic');if(ic)ic.style.color=TXTSUB;}}>{l.laIc&&l.laDt?<div className="la-inner" style={{display:"flex",alignItems:"center",gap:4,fontSize:11,color:TXT,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis",transition:"color .15s"}}><span className="la-ic" style={{display:"inline-flex",color:TXTSUB,flexShrink:0,transition:"color .15s"}}><ActIc type={LAIC_TO_TYPE[l.laIc]||"Email"} size={12}/></span>{l.laDt} {l.laAct}</div>:null}</td>
            <td style={{...ltdBase,padding:"10px 14px 10px 36px",...(isLast?ltdLastL:ltdLast)}}><div style={{display:"flex",gap:4,justifyContent:"flex-end"}}>
              <QuickActions contact={contact} onAction={(c,key)=>setActModal({contact:c,action:key})}/>
              <div className="aicon" title="Message" onClick={e=>{e.stopPropagation();(window.__velocityChat&&window.__velocityChat.open)?window.__velocityChat.open({contact, listing: l, account: portfolioAccount}):setChatListing(l);}} style={{position:"relative"}}><svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h14a2 2 0 012 2z"/></svg>{unreadListingSet.has(l.id)?<span style={{position:"absolute",top:-3,right:-3,width:9,height:9,borderRadius:"50%",background:"#ef4444",border:"1.5px solid #fff"}}/>:null}</div>
              <div className="aicon" title="View on public site" onClick={e=>{e.stopPropagation();const u="../website/affinity_listing.html?id="+encodeURIComponent(l.id);try{const w=(window.parent&&window.parent!==window)?window.parent:window;const a=w.document.createElement("a");a.href=u;a.target="_blank";a.rel="noopener";w.document.body.appendChild(a);a.click();a.remove();}catch(err){window.open(u,"_blank");}}}><svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg></div>
            </div></td>
          </tr>;
        })}
      </tbody>
    </table>
  {totalPgs>1&&<div style={{display:"flex",alignItems:"center",justifyContent:"center",gap:6,padding:"12px 16px"}}>
    <button className="pbtn" disabled={page===1} onClick={()=>setPage(p=>p-1)}><Ic name="ChevronLeft" size={12}/></button>
    {Array.from({length:totalPgs},(_,i)=>i+1).map(p=><button key={p} className={"pbtn"+(p===page?" on":"")} onClick={()=>setPage(p)}>{p}</button>)}
    <button className="pbtn" disabled={page===totalPgs} onClick={()=>setPage(p=>p+1)}><Ic name="ChevronRight" size={12}/></button>
  </div>}
  </div>
</div>
)}
{selListing&&<ListingDetailOverlay listing={selListing} imgIdx={selListingIdx} onClose={()=>setSelListing(null)} contact={contact} onLogActivity={onLogActivity} selected={sel.has(selListing.id)} onToggleSelect={()=>setSel(p=>{const n=new Set(p);if(n.has(selListing.id))n.delete(selListing.id);else n.add(selListing.id);return n;})}/>}
{/* Chat panel rendering moved to App level (see app.jsx). The message
    icons in this tab call window.__velocityChat.open() which sets the
    panel's app-level state. The panel survives navigation now. */}
{suggestOpen&&<SuggestListingsPane contact={contact} selectedListings={selectedListings} onRemove={id=>setSel(p=>{const n=new Set(p);n.delete(id);return n;})} onAdd={addSel} onClose={()=>setSuggestOpen(false)}/>}
{emailOpen&&<EmailMarketingPane contact={contact} selectedListings={selectedListings} onRemove={id=>setSel(p=>{const n=new Set(p);n.delete(id);return n;})} onAdd={addSel} onClose={()=>setEmailOpen(false)}/>}
{printOpen&&<PrintMarketingPane contact={contact} selectedListings={selectedListings} onRemove={id=>setSel(p=>{const n=new Set(p);n.delete(id);return n;})} onAdd={addSel} onClose={()=>setPrintOpen(false)}/>}
{saveOpen&&<div style={{position:"fixed",inset:0,background:"rgba(0,0,0,.4)",display:"flex",alignItems:"center",justifyContent:"center",zIndex:1000,padding:16}} onClick={()=>setSaveOpen(false)}><div style={{background:"#fff",borderRadius:12,width:"100%",maxWidth:400,boxShadow:"0 20px 60px rgba(0,0,0,.2)",overflow:"hidden",display:"flex",flexDirection:"column"}} onClick={e=>e.stopPropagation()}>
  <div style={{background:"#5a52e0",padding:"16px 18px",display:"flex",alignItems:"center",flexShrink:0,position:"relative",WebkitFontSmoothing:"antialiased",borderRadius:"12px 12px 0 0"}}>
    <div style={{display:"flex",alignItems:"center",gap:8}}>
      <span style={{color:"#fff",display:"flex"}}><svg width="14" height="14" viewBox="0 0 24 24" fill="#fff" stroke="#fff" strokeWidth="2" strokeLinejoin="round" style={{flexShrink:0}}><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg></span>
      <span style={{fontSize:12,fontWeight:700,color:"#fff",letterSpacing:".3px",textTransform:"uppercase"}}>Save Search</span>
    </div>
    <div style={{marginLeft:"auto",cursor:"pointer",color:"rgba(255,255,255,.85)",display:"flex",borderRadius:4,padding:2,transition:"all .15s"}} onMouseEnter={e=>{e.currentTarget.style.color="#fff";e.currentTarget.style.background="rgba(255,255,255,.15)";}} onMouseLeave={e=>{e.currentTarget.style.color="rgba(255,255,255,.85)";e.currentTarget.style.background="transparent";}} onClick={()=>setSaveOpen(false)}><Ic name="X" size={15}/></div>
  </div>
  <div style={{padding:"20px 24px"}}>
    <label style={{display:"block",fontSize:10,fontWeight:600,color:"#94a3b8",textTransform:"uppercase",letterSpacing:".4px",marginBottom:8}}>Title</label>
    <input value={saveTitle} onChange={e=>setSaveTitle(e.target.value)} autoFocus placeholder="Untitled Search" style={{width:"100%",height:36,border:"1px solid #d4d4e8",borderRadius:6,padding:"0 12px",fontSize:13,color:"#334155",outline:"none",fontFamily:"'Open Sans',sans-serif",boxSizing:"border-box",marginBottom:16,transition:"border-color .15s, box-shadow .15s"}} onFocus={e=>{e.currentTarget.style.borderColor="#a5b4fc";e.currentTarget.style.boxShadow="0 0 0 3px rgba(99,102,241,.15)";}} onBlur={e=>{e.currentTarget.style.borderColor="#d4d4e8";e.currentTarget.style.boxShadow="none";}}/>
    <div onClick={()=>setSaveShare(!saveShare)} style={{display:"flex",alignItems:"center",gap:10,cursor:"pointer",padding:"6px 0",fontSize:13,color:"#334155"}}>
      <div className={"fchk"+(saveShare?" checked":"")}>{saveShare&&<svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3"><polyline points="20 6 9 17 4 12"/></svg>}</div>
      <span>Share with Buyer</span>
    </div>
    <div onClick={()=>setSaveAlert(!saveAlert)} style={{display:"flex",alignItems:"center",gap:10,cursor:"pointer",padding:"6px 0",fontSize:13,color:"#334155"}}>
      <div className={"fchk"+(saveAlert?" checked":"")}>{saveAlert&&<svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3"><polyline points="20 6 9 17 4 12"/></svg>}</div>
      <span>Activate Email Alert</span>
    </div>
  </div>
  <div style={{borderTop:"1px solid #e2e8f0",background:"#eef1f6",borderRadius:"0 0 12px 12px",padding:"0 20px",height:60,display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0}}>
    {(()=>{const dis=!saveTitle.trim()||saveBusy||!portfolioAccount;const onSave=async()=>{if(dis)return;setSaveBusy(true);try{const criteria={price:priceF||"",beds:bedsF||"",baths:bathsF||"",sqft:sqftF||"",types:Array.isArray(typeF)?typeF:[]};await window.vPortfolioApi.createSavedSearch(portfolioAccount.id,saveTitle.trim(),criteria,saveAlert?"daily":"off");setSaveOpen(false);setSaveTitle("");setSaveShare(false);setSaveAlert(false);setSavedSearchesVersion(v=>v+1);}catch(e){window.alert("Save failed: "+(e?.message||e));}finally{setSaveBusy(false);}};return<button disabled={dis} onClick={onSave} style={{height:32,width:96,padding:0,borderRadius:6,border:"1px solid "+(dis?"#eceef3":"#d5d9e2"),background:"#fff",fontSize:11,fontWeight:600,color:dis?"#cbd5e1":"#a0a8b8",cursor:dis?"not-allowed":"pointer",fontFamily:"'Open Sans',sans-serif",transition:"all .15s",letterSpacing:".04em",textTransform:"uppercase",display:"inline-flex",alignItems:"center",justifyContent:"center"}} onMouseEnter={e=>{if(dis)return;e.currentTarget.style.background="#5a52e0";e.currentTarget.style.color="#fff";e.currentTarget.style.borderColor="#5a52e0";}} onMouseLeave={e=>{e.currentTarget.style.background="#fff";e.currentTarget.style.color=dis?"#cbd5e1":"#a0a8b8";e.currentTarget.style.borderColor=dis?"#eceef3":"#d5d9e2";}}>{saveBusy?"Saving…":"Save"}</button>;})()}
  </div>
</div></div>}
{tourOpen&&<TourPane contact={contact} selectedListings={selectedListings} onRemove={id=>setSel(p=>{const n=new Set(p);n.delete(id);return n;})} onAdd={addSel} onClose={()=>setTourOpen(false)} onLogActivity={onLogActivity} apiByListingId={apiByListingId} portfolioAccount={portfolioAccount} setPflioMap={setPflioMap} reloadListings={reloadListings} where="ListingsTab" onSaved={()=>{clearSel();}}/>}
{selectedCount>0&&<ListingsBulkBar count={selectedCount} onClear={()=>{clearSel();setSuggestOpen(false);setEmailOpen(false);setPrintOpen(false);setTourOpen(false);}} onAction={key=>{setSuggestOpen(key==="suggest");setEmailOpen(key==="email");setPrintOpen(key==="print");setTourOpen(key==="tour");}}/>}
{actModal&&actModal.action==="email"&&<EmailComposer contact={actModal.contact} onClose={()=>setActModal(null)} onLog={act=>{if(onLogActivity)onLogActivity(act);setActModal(null);}}/>}
{actModal&&actModal.action!=="email"&&<ActivityModalShared contact={actModal.contact} action={actModal.action} onClose={()=>setActModal(null)} onLog={act=>{if(onLogActivity)onLogActivity(act);setActModal(null);}}/>}
</div>;}

// ════════════════════════════════════════════════════════════════════════════
// PHASE 4 — Live Portfolio integration in CRM
// ════════════════════════════════════════════════════════════════════════════
// These components bridge the CRM's contact detail page to the Portfolio API
// service (port 3001). They surface real saved searches / saved listings /
// status / messages for THIS contact.
//
// How a CRM contact maps to a Portfolio account:
//   The Portfolio service knows users by email (one row per email per site).
//   When an agent opens a CRM contact, we look up the contact's email in the
//   Portfolio API. If a matching Portfolio user exists on a site this agent
//   owns, that user's account is "the Portfolio account for this contact."
//   No match → contact hasn't registered for Portfolio yet (friendly state).
//
//   Lookup is currently client-side N+1 (one /accounts/:id/members call per
//   the agent's accounts). Acceptable for an agent with up to ~100 accounts.
//   When this becomes a hot path we'll add a server-side
//   GET /users/by-email endpoint.
//
// Architectural note for the dev team:
//   • LISTING_DATA (mock) is still the source of truth for listing DETAILS
//     (price, beds, baths, photos, etc.) — that data ultimately comes from
//     ElasticSearch/MLS, not Portfolio.
//   • Portfolio stores listing IDs + status + notes — the contact-specific
//     bits. To render a saved listing's row we JOIN: Portfolio's listing_id
//     against the listings data source.
// ════════════════════════════════════════════════════════════════════════════

// ── useContactPortfolioAccount ────────────────────────────────────────────
// Shared hook used by every "live data" panel below. Resolves the Portfolio
// account that maps to this CRM contact (by email match), and exposes:
//   { loading, error, account, refresh }
// `account` is null while loading and stays null if no match is found
// (caller renders a "hasn't registered" message in that case).
function useContactPortfolioAccount(contact){
  const[loading,setLoading]=useState(true);
  const[error,setError]=useState(null);
  const[account,setAccount]=useState(null);
  const[refreshN,setRefreshN]=useState(0);
  const refresh=()=>setRefreshN(n=>n+1);
  useEffect(()=>{
    let cancelled=false;
    (async()=>{
      setLoading(true);setError(null);setAccount(null);
      try{
        if(!window.vPortfolioApi)throw new Error("Portfolio API client not loaded");
        const targetEmail=(contact?.email||"").trim().toLowerCase();
        if(!targetEmail){setLoading(false);return;}
        const acctRes=await window.vPortfolioApi.listAccountsForAgent();
        if(cancelled)return;
        for(const acct of (acctRes.data||[])){
          const members=await window.vPortfolioApi.getAccountMembers(acct.id);
          if(cancelled)return;
          if((members.data||[]).some(m=>(m.email||"").trim().toLowerCase()===targetEmail)){
            setAccount(acct);
            break;
          }
        }
      }catch(e){
        if(!cancelled)setError(e?.message||String(e));
      }finally{
        if(!cancelled)setLoading(false);
      }
    })();
    return()=>{cancelled=true;};
  },[contact?.email,refreshN]);
  return{loading,error,account,refresh};
}

// ── useListingUnreadSet(email) ───────────────────────────────────────────
// Subscribes to vRealtime (in-memory unread tracker). Returns a Set of
// listing ids that have unread visitor messages for this contact's email.
// Powers the small red dot we render on the listing row's message icon
// in the Portfolio tab.
function useListingUnreadSet(email){
  const get=()=> new Set((window.vRealtime && window.vRealtime.getUnreadListings(email))||[]);
  const[s,setS]=useState(get);
  useEffect(()=>{
    if(!window.vRealtime) return;
    const update=()=>setS(get());
    update();
    return window.vRealtime.subscribe(update);
  },[email]);
  return s;
}

// ── Status mapping (frontend ↔ Portfolio API) ──────────────────────────────
// The frontend's PFLIO_OPTIONS uses "Uninterested" while the API uses the
// more explicit "Not Interested". These two helpers translate between them
// so the rest of the UI can keep using the existing label set unchanged.
// "Contracted" is API-only for now (not in the dropdown yet) — surfaced as
// a read-only badge if the API returns it.
function toApiStatus(uiStatus){
  if(uiStatus==="Uninterested")return"Not Interested";
  return uiStatus;
}
function fromApiStatus(apiStatus){
  if(apiStatus==="Not Interested")return"Uninterested";
  return apiStatus;
}

// ── useContactSavedListings ───────────────────────────────────────────────
// Wraps useContactPortfolioAccount and additionally fetches that account's
// saved-listing rows. Exposed so the Portfolio tab dropdown + LivePortfolioPanel
// share one source of truth (one fetch per contact).
//
// Returns:
//   { loading, error, account, savedListings, byListingId, refresh }
//   • savedListings — array of API rows (raw, API-side status strings)
//   • byListingId   — { [listing_id]: savedListingRow }, for O(1) lookup
//   • refresh       — re-runs both account match + saved-listings fetch
function useContactSavedListings(contact){
  const acct=useContactPortfolioAccount(contact);
  const[savedListings,setSavedListings]=useState([]);
  const[bumpN,setBumpN]=useState(0);
  const reloadListings=()=>setBumpN(n=>n+1);
  useEffect(()=>{
    let cancelled=false;
    if(!acct.account){setSavedListings([]);return;}
    (async()=>{
      try{
        const r=await window.vPortfolioApi.listSavedListings(acct.account.id);
        if(!cancelled)setSavedListings(r.data||[]);
      }catch(e){
        if(!cancelled)console.warn("[useContactSavedListings] failed:",e?.message||e);
      }
    })();
    return()=>{cancelled=true;};
  },[acct.account?.id,bumpN]);
  const byListingId=useMemo(()=>{
    const m={};
    for(const r of savedListings)m[r.listingId]=r;
    return m;
  },[savedListings]);
  const refresh=()=>{acct.refresh();reloadListings();};
  return{loading:acct.loading,error:acct.error,account:acct.account,savedListings,byListingId,refresh,reloadListings};
}

// ── persistPflioChange ────────────────────────────────────────────────────
// Shared write path for the Portfolio status dropdown (PflioCell).
//   • Listing already saved on server → PATCH the new status.
//   • Listing not yet saved + we have a Portfolio account → POST a new
//     saved_listing row (this is the "agent marks interest for visitor"
//     gesture; source defaults to 'agent_suggestion' server-side).
//   • No Portfolio account at all (contact hasn't registered) → fall back
//     to a local-only override so the UI still feels responsive, but we
//     surface a quiet warning so the agent knows it isn't persisted.
//
// Both tabs (Listings + Portfolio) call this through their own
// `handlePflioChange` thin wrapper, which closes over per-tab state. We
// route `setPflioMap` and `reloadListings` in as args rather than reading
// them from a context so the data flow stays explicit + reviewable.
async function persistPflioChange({listing,uiStatus,apiByListingId,portfolioAccount,setPflioMap,reloadListings,where}){
  const apiRow=apiByListingId[listing.id];
  // Optimistic paint first — keep the UI snappy regardless of branch.
  setPflioMap(p=>({...p,[listing.id]:uiStatus}));
  try{
    if(apiRow&&uiStatus){
      // Existing row → status transition.
      await window.vPortfolioApi.setListingStatus(apiRow.id,toApiStatus(uiStatus));
    }else if(!apiRow&&uiStatus&&portfolioAccount){
      // No row yet → create one. Server defaults source='agent_suggestion'
      // because we're authenticated as an agent.
      await window.vPortfolioApi.post("/saved-listings",{
        accountId: portfolioAccount.id,
        listingId: listing.id,
        status:    toApiStatus(uiStatus),
      });
    }else if(!portfolioAccount){
      console.warn("["+where+"] no Portfolio account for this contact — change is local-only");
      return;
    }
    // Clear our local override + pull fresh server state so
    // statusChangedAt / author attribution / new id reflect reality.
    setPflioMap(p=>{const n={...p};delete n[listing.id];return n;});
    reloadListings();
  }catch(e){
    console.warn("["+where+"] persistPflioChange failed:",e?.message||e);
    alert("Couldn't save status: "+(e?.message||e));
    reloadListings();
  }
}

// ── LivePortfolioPanel ────────────────────────────────────────────────────
// Banner at the top of the contact's Portfolio tab. Shows count of saved
// listings + breakdown by status (Suggested / Interested / Go Tour / etc.).
// Saved searches do NOT appear here — they live on the Listings tab via
// LiveSavedSearchesPanel.
function LivePortfolioPanel({contact, hookOverride}){
  // PortfolioTab passes its own hook instance via hookOverride so we don't
  // double-fetch. Standalone callers (none today) fall back to a fresh hook.
  const ownHook=useContactSavedListings(hookOverride?null:contact);
  const{loading,error,account,savedListings,refresh}=hookOverride||ownHook;
  // Status counts (matches PFLIO_CFG plus 'Not Interested').
  const statusCounts=savedListings.reduce((m,l)=>{m[l.status]=(m[l.status]||0)+1;return m;},{});
  const containerS={background:"#fef9e7",border:"1px solid #F4BD58",borderRadius:8,padding:"10px 14px",margin:"0 0 16px 0",fontSize:12,color:"#475569"};
  const titleS={fontSize:11,fontWeight:700,color:"#5a52e0",letterSpacing:.5,textTransform:"uppercase",marginRight:8};
  const pillS={display:"inline-flex",alignItems:"center",gap:4,padding:"2px 8px",background:"#fff",border:"1px solid #d5d9e2",borderRadius:10,fontSize:11,fontWeight:600,color:"#475569",margin:"0 4px 4px 0"};
  if(loading)return<div style={containerS}><span style={titleS}>Live Portfolio</span><span style={{color:"#94a3b8"}}>Loading…</span></div>;
  if(error)return<div style={{...containerS,background:"#fef2f2",borderColor:"#fca5a5"}}><span style={titleS}>Live Portfolio</span><span style={{color:"#b91c1c"}}>{error}</span> <span style={{cursor:"pointer",textDecoration:"underline",marginLeft:8}} onClick={refresh}>retry</span></div>;
  if(!account){
    return<div style={containerS}>
      <span style={titleS}>Live Portfolio</span>
      <span>{contact?.email?<>No Portfolio account found for <b>{contact.email}</b>. {contact.name||"This contact"} hasn't registered on a Portfolio website yet.</>:<>This contact has no email — Portfolio accounts are matched by email.</>}</span>
      <span style={{cursor:"pointer",textDecoration:"underline",marginLeft:8,color:"#5a52e0"}} onClick={refresh}>refresh</span>
    </div>;
  }
  return<div style={containerS}>
    <div style={{display:"flex",alignItems:"center",flexWrap:"wrap",gap:6}}>
      <span style={titleS}>Live Portfolio</span>
      <span style={pillS}>🏠 {savedListings.length} saved listing{savedListings.length===1?"":"s"}</span>
      {Object.entries(statusCounts).map(([s,c])=><span key={s} style={{...pillS,background:"#f5f3ff"}}>{s}: {c}</span>)}
      <span style={{flex:1}}/>
      <span style={{fontSize:10,color:"#94a3b8"}}>account {account.id.slice(0,8)}…</span>
      <span style={{cursor:"pointer",textDecoration:"underline",marginLeft:8,color:"#5a52e0",fontSize:11}} onClick={refresh}>refresh</span>
    </div>
  </div>;
}

// ── LiveSavedSearchesPanel ────────────────────────────────────────────────
// Banner at the top of the contact's Listings tab. Shows this contact's
// saved searches with action buttons:
//   • Apply  → loads the search criteria into the Listings filter state so
//              the MLS results below filter accordingly
//   • Delete → soft-deletes the saved search via the Portfolio API
// Plus a "+ Save Current" button that snapshots the current Listings filter
// state and creates a new saved_search row tied to this contact's account.
//
// Filter state lives in the parent ListingsTab. We receive it + setters as
// props so the panel can read/write without owning the state.
function LiveSavedSearchesPanel({contact, filters, setFilters, onSaveCurrent, refreshKey}){
  const{loading,error,account,refresh}=useContactPortfolioAccount(contact);
  const[searches,setSearches]=useState([]);
  const[searchesLoading,setSearchesLoading]=useState(false);
  const[busy,setBusy]=useState(false);
  // Refresh saved searches whenever the matched account changes.
  const reload=React.useCallback(async()=>{
    if(!account)return;
    setSearchesLoading(true);
    try{
      const r=await window.vPortfolioApi.listSavedSearches(account.id);
      setSearches(r.data||[]);
    }catch(e){
      console.warn("[LiveSavedSearchesPanel] listSavedSearches failed:",e?.message||e);
    }finally{
      setSearchesLoading(false);
    }
  },[account?.id]);
  useEffect(()=>{
    if(!account){setSearches([]);return;}
    void reload();
  },[account?.id,reload,refreshKey]);

  // Apply a saved search: walk its criteria object and fan out to the
  // appropriate filter setters in the parent. Criteria shape mirrors what
  // saveCurrent() writes — see below for the canonical fields.
  const applySearch=(s)=>{
    const c=s.criteria||{};
    if(setFilters?.setPriceF) setFilters.setPriceF(c.price||"");
    if(setFilters?.setBedsF)  setFilters.setBedsF(c.beds||"");
    if(setFilters?.setBathsF) setFilters.setBathsF(c.baths||"");
    if(setFilters?.setSqftF)  setFilters.setSqftF(c.sqft||"");
    if(setFilters?.setTypeF)  setFilters.setTypeF(Array.isArray(c.types)?c.types:[]);
  };

  // Snapshot current Listings filter state into a saved_search.
  const saveCurrent=async()=>{
    if(!account)return;
    const name=window.prompt("Name this saved search:","Untitled search");
    if(!name||!name.trim())return;
    setBusy(true);
    try{
      const criteria={
        price: filters?.priceF || "",
        beds:  filters?.bedsF  || "",
        baths: filters?.bathsF || "",
        sqft:  filters?.sqftF  || "",
        types: Array.isArray(filters?.typeF) ? filters.typeF : [],
      };
      await window.vPortfolioApi.createSavedSearch(account.id, name.trim(), criteria, "off");
      await reload();
    }catch(e){
      window.alert("Save failed: "+(e?.message||e));
    }finally{
      setBusy(false);
    }
  };

  const deleteSearch=async(s)=>{
    if(!window.confirm(`Delete saved search "${s.name}"?`))return;
    setBusy(true);
    try{
      await window.vPortfolioApi.deleteSavedSearch(s.id);
      await reload();
    }catch(e){
      window.alert("Delete failed: "+(e?.message||e));
    }finally{
      setBusy(false);
    }
  };

  // Styling — matches LivePortfolioPanel for visual coherence.
  const containerS={background:"#fef9e7",border:"1px solid #F4BD58",borderRadius:8,padding:"10px 14px",margin:"0 0 16px 0",fontSize:12,color:"#475569"};
  const titleS={fontSize:11,fontWeight:700,color:"#5a52e0",letterSpacing:.5,textTransform:"uppercase",marginRight:8};
  const chipS={display:"inline-flex",alignItems:"center",gap:6,padding:"4px 10px",background:"#fff",border:"1px solid #d5d9e2",borderRadius:14,fontSize:11,fontWeight:600,color:"#475569",margin:"0 6px 4px 0"};
  const btnS={fontSize:10,fontWeight:600,color:"#5a52e0",cursor:"pointer",padding:"2px 4px"};
  const xS={fontSize:11,color:"#94a3b8",cursor:"pointer",padding:"0 4px"};

  if(loading)return<div style={containerS}><span style={titleS}>Saved Searches</span><span style={{color:"#94a3b8"}}>Loading…</span></div>;
  if(error)return<div style={{...containerS,background:"#fef2f2",borderColor:"#fca5a5"}}><span style={titleS}>Saved Searches</span><span style={{color:"#b91c1c"}}>{error}</span> <span style={{cursor:"pointer",textDecoration:"underline",marginLeft:8}} onClick={refresh}>retry</span></div>;
  if(!account){
    return<div style={containerS}>
      <span style={titleS}>Saved Searches</span>
      <span>{contact?.email?<>No Portfolio account found for <b>{contact.email}</b>. {contact.name||"This contact"} hasn't registered for Portfolio.</>:<>This contact has no email — saved searches need a Portfolio account.</>}</span>
    </div>;
  }
  return<div style={containerS}>
    <div style={{display:"flex",alignItems:"center",flexWrap:"wrap",gap:4}}>
      <span style={titleS}>Saved Searches</span>
      {searchesLoading?<span style={{color:"#94a3b8"}}>Loading…</span>:null}
      {!searchesLoading && searches.length===0 ? <span style={{color:"#94a3b8"}}>None yet — apply some filters and click "+ Save Current" to create one.</span> : null}
      {searches.map(s=><span key={s.id} style={chipS}>
        <span style={{maxWidth:180,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{s.name}</span>
        <span style={btnS} title="Apply this search's criteria as filters" onClick={()=>!busy&&applySearch(s)}>Apply</span>
        <span style={xS} title="Delete saved search" onClick={()=>!busy&&deleteSearch(s)}>×</span>
      </span>)}
      <span style={{flex:1}}/>
      <span style={{...btnS,padding:"4px 10px",background:"#5a52e0",color:"#fff",borderRadius:14,fontSize:11,opacity:busy?.6:1}} title="Save the current filter state as a new saved search" onClick={()=>{if(busy)return;if(onSaveCurrent){onSaveCurrent();return;}saveCurrent();}}>+ Save Current</span>
    </div>
  </div>;
}

// ── Google Maps loader ────────────────────────────────────────────────────
// Lazy-injects the Maps JS API the first time it's needed. Mirrors the
// pattern used by website/affinity_listings.html. Key is the same public
// browser key already shipped on the public listings site — fine to reuse
// in the CRM since both run on localhost in dev and the API key is
// referrer-restricted in prod.
function ensureGmaps(){
  if(typeof window==="undefined")return Promise.reject(new Error("no window"));
  if(window.google&&window.google.maps)return Promise.resolve(window.google);
  if(window.__gmapsLoading)return window.__gmapsLoading;
  if(!window.GMAPS_KEY)window.GMAPS_KEY="AIzaSyBoxvpVypGZ7NKEPF8EXv-TAw3q0VJUyzE";
  window.__gmapsLoading=new Promise((resolve,reject)=>{
    window.__gmapsReady=()=>resolve(window.google);
    const s=document.createElement("script");
    s.src="https://maps.googleapis.com/maps/api/js?key="+encodeURIComponent(window.GMAPS_KEY)+"&libraries=marker&v=weekly&loading=async&callback=__gmapsReady";
    s.async=true;s.defer=true;s.onerror=()=>reject(new Error("gmaps load failed"));
    document.head.appendChild(s);
  });
  return window.__gmapsLoading;
}

// ── TourPane ───────────────────────────────────────────────────────────────
// Overlay for planning a multi-stop showing tour. Sibling of
// SuggestListingsPane / EmailMarketingPane / PrintMarketingPane: same
// {contact, selectedListings, onRemove, onAdd, onClose} prop shape, plus
// hooks for activity + portfolio-status persistence (passed from the parent
// tab so both ListingsTab and PortfolioTab can render it without
// reimplementing the save).
//
//   • Left rail — date + start-time pickers, drag-reorder itinerary list,
//                 add-listing typeahead, optional notes.
//   • Right pane — live Leaflet map with A/B/C letter markers in tour order
//                  (markers re-letter on reorder), agent's compact booklet
//                  preview (the same DOM nodes feed the PDF export).
//   • Footer — Cancel · Download PDF · Save Tour. Save creates ONE Tour
//              activity for the contact and bumps each listing's pflio
//              status to "Go Tour" via the shared persistPflioChange.
function TourPane({contact,selectedListings,onRemove,onAdd,onClose,onLogActivity,apiByListingId,portfolioAccount,setPflioMap,reloadListings,where,onSaved}){
const LETTERS_TP="ABCDEFGHIJKLMNOPQRSTUVWXYZ";
const todayStr=(()=>{const d=new Date();const p=n=>String(n).padStart(2,"0");return d.getFullYear()+"-"+p(d.getMonth()+1)+"-"+p(d.getDate());})();
const[tourDate,setTourDate]=useState(todayStr);
const[tourTime,setTourTime]=useState("10:00");
const[notes,setNotes]=useState("");
const[stopNotes,setStopNotes]=useState({});
const[expandedStopId,setExpandedStopId]=useState(null);
const[q,setQ]=useState("");
const[saving,setSaving]=useState(false);
const[pdfBusy,setPdfBusy]=useState(false);
const[viewportW,setViewportW]=useState(typeof window!=="undefined"?window.innerWidth:1440);
useEffect(()=>{const r=()=>setViewportW(window.innerWidth);window.addEventListener("resize",r);return()=>window.removeEventListener("resize",r);},[]);
const stacked=viewportW<1280;
const{orderedListings,rowProps:dragRowProps,classFor:dragClassFor}=useListingOrder(selectedListings);
const filteredSuggestions=useMemo(()=>{
  const nq=q.trim().toLowerCase();if(!nq)return[];
  return LISTING_DATA.filter(l=>!selectedListings.some(sel=>sel.id===l.id)&&(`${l.addr} ${l.city}`).toLowerCase().includes(nq)).slice(0,6);
},[q,selectedListings]);
const getListingImg=l=>{const idx=Math.max(0,LISTING_DATA.findIndex(x=>x.id===l.id));return LISTING_IMGS[idx%LISTING_IMGS.length];};
const getListingImgLg=l=>{const idx=Math.max(0,LISTING_DATA.findIndex(x=>x.id===l.id));return LISTING_IMGS_LG[idx%LISTING_IMGS_LG.length];};
// Stable pseudo-coords for letter markers (mirrors the placement the
// previous vm="tour" view used, so positions don't shuffle mid-flight).
const coordFor=(l)=>{const idx=Math.max(0,LISTING_DATA.findIndex(x=>x.id===l.id));const lat=40.7128+Math.sin(idx*2.37+0.5)*0.11;const lng=-73.9352+Math.cos(idx*1.89+1.2)*0.16;return[lat,lng];};
const mapDivRef=useRef(null);const mapRef=useRef(null);const markersRef=useRef([]);
const[mapReady,setMapReady]=useState(false);
useEffect(()=>{
  let cancelled=false;
  ensureGmaps().then(()=>{
    if(cancelled||!mapDivRef.current)return;
    const map=new google.maps.Map(mapDivRef.current,{
      center:{lat:40.7128,lng:-73.9352},zoom:11,
      mapId:"VELOCITY_TOUR",
      disableDefaultUI:true,zoomControl:true,gestureHandling:"greedy",clickableIcons:false,
    });
    mapRef.current=map;
    setMapReady(true);
  }).catch(e=>{console.warn("[TourPane] gmaps load failed",e&&e.message||e);});
  return()=>{cancelled=true;markersRef.current.forEach(m=>{try{m.map=null;}catch(_){}});markersRef.current=[];mapRef.current=null;};
},[]);
// Re-paint letter markers whenever the itinerary order changes.
useEffect(()=>{
  if(!mapRef.current||!window.google||!window.google.maps)return;
  markersRef.current.forEach(m=>{try{m.map=null;}catch(_){}});markersRef.current=[];
  const Adv=google.maps.marker&&google.maps.marker.AdvancedMarkerElement;
  const bounds=new google.maps.LatLngBounds();
  orderedListings.forEach((l,i)=>{
    const[lat,lng]=coordFor(l);const pos={lat,lng};
    const letter=i<26?LETTERS_TP[i]:String(i+1);
    let marker;
    if(Adv){
      const pin=document.createElement("div");
      pin.style.cssText="background:#5a52e0;color:#fff;border-radius:4px 4px 4px 0;width:30px;height:30px;display:flex;align-items:center;justify-content:center;font-size:12px;font-weight:700;box-shadow:0 2px 8px rgba(0,0,0,.35);transform:translateY(-6px)";
      pin.textContent=letter;
      marker=new Adv({position:pos,map:mapRef.current,content:pin,title:letter+" · "+(l.addr||"")});
    }else{
      marker=new google.maps.Marker({position:pos,map:mapRef.current,label:{text:letter,color:"#fff",fontWeight:"700"},title:l.addr||""});
    }
    markersRef.current.push(marker);
    bounds.extend(pos);
  });
  if(orderedListings.length>=2){mapRef.current.fitBounds(bounds,48);}
  else if(orderedListings.length===1){const[lat,lng]=coordFor(orderedListings[0]);mapRef.current.setCenter({lat,lng});mapRef.current.setZoom(13);}
},[orderedListings,mapReady]);
const fmtDateLong=(s)=>{try{const[Y,M,D]=s.split("-");const d=new Date(+Y,+M-1,+D);return d.toLocaleDateString(undefined,{weekday:"long",month:"long",day:"numeric",year:"numeric"});}catch(_){return s;}};
const fmtTime12=(s)=>{try{const[H,M]=s.split(":");let h=+H,ap=h>=12?"PM":"AM";h=h%12;if(!h)h=12;return h+":"+M+" "+ap;}catch(_){return s;}};
const subjectLine=()=>{const n=orderedListings.length;return"Tour — "+n+" "+(n===1?"property":"properties")+" · "+tourDate;};

const handleSave=async()=>{
  if(saving)return;
  if(!orderedListings.length){window.alert("Add at least one listing to save the tour.");return;}
  setSaving(true);
  try{
    // 1) Write a single Tour activity for the contact.
    const sec=String(new Date().getSeconds()).padStart(2,"0");
    const dt=tourDate+"T"+tourTime+":"+sec;
    const listingStr=orderedListings.map((l,i)=>(i<26?LETTERS_TP[i]:String(i+1))+". "+l.addr).join("; ");
    // Roll per-stop notes into the activity message so the Activity tab
    // preserves them: blank line between the general note and each stop's note.
    const perStopBlock=orderedListings.map((l,i)=>{const txt=(stopNotes[l.id]||"").trim();if(!txt)return null;const letter=i<26?LETTERS_TP[i]:String(i+1);return letter+". "+l.addr+":\n"+txt;}).filter(Boolean).join("\n\n");
    const messageText=[notes.trim(),perStopBlock].filter(Boolean).join("\n\n");
    const rec={
      id:(typeof uid==="function"?uid():String(Date.now())+Math.random().toString(36).slice(2,7)),
      cid:contact.id,personId:null,
      n:(typeof AGENT_SIG!=="undefined"&&AGENT_SIG&&AGENT_SIG.name)?AGENT_SIG.name:"",
      d:tourDate,dt,t:"Tour",sub:"Scheduled",
      status:(typeof deriveActivityStatus==="function")?deriveActivityStatus("Scheduled"):"planned",
      l:listingStr,subject:subjectLine(),m:messageText,
    };
    if(typeof onLogActivity==="function")onLogActivity(rec);
    // 2) Bump portfolio status to "Go Tour" for each stop (skip Toured /
    //    Contracted; persistPflioChange handles missing portfolio account).
    if(typeof persistPflioChange==="function"){
      for(const l of orderedListings){
        const apiRow=apiByListingId?apiByListingId[l.id]:null;
        const cur=apiRow&&apiRow.status?String(apiRow.status):"";
        if(/toured|contracted/i.test(cur))continue;
        await persistPflioChange({listing:l,uiStatus:"Go Tour",apiByListingId:apiByListingId||{},portfolioAccount,setPflioMap:setPflioMap||(()=>{}),reloadListings:reloadListings||(()=>{}),where:where||"TourPane"});
      }
    }
    if(typeof onSaved==="function")onSaved({count:orderedListings.length,date:tourDate});
    onClose();
  }catch(e){
    console.warn("[TourPane] save failed:",e?.message||e);
    window.alert("Couldn't save tour: "+(e?.message||e));
  }finally{
    setSaving(false);
  }
};

const printAreaRef=useRef(null);
const handleDownloadPdf=async()=>{
  if(pdfBusy)return;
  if(!orderedListings.length){window.alert("Add at least one listing before downloading.");return;}
  if(!window.jspdf||!window.html2canvas){window.alert("PDF library failed to load. Check your network and reload.");return;}
  setPdfBusy(true);
  try{
    const root=printAreaRef.current;
    if(!root)throw new Error("Preview area not ready");
    const pages=Array.from(root.querySelectorAll(".pm-print-page"));
    if(!pages.length)throw new Error("Nothing to export");
    const doc=await pdfRenderPagesToDoc(pages);
    doc.save("tour-itinerary-"+tourDate+".pdf");
  }catch(e){
    console.error("[TourPane] pdf failed:",e);
    window.alert("PDF export failed: "+(e&&e.message?e.message:e));
  }finally{
    setPdfBusy(false);
  }
};

const FOOTER_H=64;
return<div style={{position:"fixed",left:0,right:0,top:0,bottom:74,zIndex:2000,display:"flex",pointerEvents:"none"}}>
  <div style={{width:stacked?"100%":"min(1280px,100vw)",height:"100%",background:"#f4f6fb",boxShadow:"18px 0 48px rgba(15,23,32,.2)",display:"flex",flexDirection:stacked?"column":"row",pointerEvents:"auto",overflow:stacked?"auto":"hidden"}}>
    {/* ── Left rail ── */}
    <div style={{width:stacked?"100%":440,maxWidth:stacked?"none":500,minWidth:stacked?0:380,display:"flex",flexDirection:"column",borderRight:stacked?"none":"1px solid #d5d9e2",background:"#fff"}}>
      <MkHeader icon="Compass" title="Plan Tour" onClose={onClose}/>
      <div style={{padding:"20px 24px",overflow:stacked?"visible":"auto",flex:stacked?"0 0 auto":1,background:"#fff",paddingBottom:FOOTER_H+24}}>
        <div style={MK_CARD}>
          <div style={MK_HDR}><Ic name="TabUser" size={14} style={{color:MK_HC}}/><span style={MK_HDR_LBL}>Buyer</span></div>
          <div style={{...MK_INPUT_ROW,borderBottom:"none",fontSize:12,color:"#64748b"}}>{contact.name}</div>
        </div>
        <div style={MK_CARD}>
          <div style={MK_HDR}><Ic name="Calendar" size={14} style={{color:MK_HC}}/><span style={MK_HDR_LBL}>When</span></div>
          <div style={{display:"flex",gap:8,padding:"12px 16px",alignItems:"center"}}>
            <input type="date" value={tourDate} onChange={e=>setTourDate(e.target.value)} style={{flex:1,height:34,padding:"0 10px",border:"1px solid #d5d9e2",borderRadius:6,fontSize:13,color:"#334155",fontFamily:"'Open Sans',sans-serif",outline:"none",background:"#fff"}}/>
            <input type="time" value={tourTime} onChange={e=>setTourTime(e.target.value)} style={{width:120,height:34,padding:"0 10px",border:"1px solid #d5d9e2",borderRadius:6,fontSize:13,color:"#334155",fontFamily:"'Open Sans',sans-serif",outline:"none",background:"#fff"}}/>
          </div>
        </div>
        <div style={MK_CARD_OPEN}>
          <div style={{...MK_HDR,borderRadius:"10px 10px 0 0"}}><Ic name="TabHome" size={14} style={{color:MK_HC}}/><span style={MK_HDR_LBL}>Stops ({orderedListings.length})</span></div>
          <div style={{position:"relative"}}>
            <div style={{...MK_INPUT_ROW,background:"#f9fafb"}}>
              <Ic name="Search" size={14} style={{color:MK_HC,flexShrink:0}}/>
              <input value={q} onChange={e=>setQ(e.target.value)} placeholder="Add listing by address" style={{border:"none",outline:"none",background:"transparent",flex:1,fontSize:12,color:"#64748b",fontFamily:"'Open Sans',sans-serif"}}/>
            </div>
            {!!filteredSuggestions.length&&<div style={{position:"absolute",left:0,right:0,top:42,background:"#fff",border:"1px solid #d5d9e2",borderRadius:8,boxShadow:"0 12px 28px rgba(15,23,32,.12)",zIndex:2,overflow:"hidden"}}>
              {filteredSuggestions.map((l,idx)=><div key={l.id} onClick={()=>{onAdd(l.id);setQ("");}} style={{padding:"10px 14px",fontSize:12,color:"#475569",cursor:"pointer",borderTop:idx?"1px solid #eef2f7":"none"}} onMouseEnter={e=>e.currentTarget.style.background="#f5f3ff"} onMouseLeave={e=>e.currentTarget.style.background="#fff"}>
                <div style={{fontWeight:600,color:"#334155"}}>{l.addr}</div>
                <div style={{fontSize:11,color:"#94a3b8"}}>{l.city}</div>
              </div>)}
            </div>}
          </div>
          <div>
            {LISTING_DRAG_STYLE}
            {orderedListings.map((l,i)=>{const isLast=i===orderedListings.length-1;const letter=i<26?LETTERS_TP[i]:String(i+1);const expanded=expandedStopId===l.id;const hasNote=!!(stopNotes[l.id]&&stopNotes[l.id].trim());return<React.Fragment key={l.id}>
              <div className={dragClassFor(l.id)} {...dragRowProps(l.id)} style={{...MK_LISTING_ROW(i%2),...(isLast&&!expanded?{borderBottom:"none",borderRadius:"0 0 10px 10px"}:{})}}>
                <span className="pm-grip" title="Drag to reorder" aria-label="Drag to reorder"><Ic name="MoreVertical" size={14}/></span>
                <div style={{width:26,height:26,borderRadius:"4px 4px 4px 0",background:"#5a52e0",color:"#fff",display:"flex",alignItems:"center",justifyContent:"center",fontSize:11,fontWeight:700,flexShrink:0}}>{letter}</div>
                <div style={{width:54,height:42,borderRadius:4,overflow:"hidden",background:"#e2e8f0",flexShrink:0}}><img src={getListingImg(l)} alt="" style={{width:"100%",height:"100%",objectFit:"cover",display:"block"}}/></div>
                <div style={{flex:1,minWidth:0}}>
                  <div style={{fontSize:12,color:"#334155",fontWeight:600,lineHeight:1.3,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>{l.addr}</div>
                  <div style={{fontSize:11,color:"#94a3b8",lineHeight:1.3}}>{l.city}</div>
                </div>
                <div style={{fontSize:12,color:"#64748b",fontWeight:600,whiteSpace:"nowrap"}}>{"$"+l.price.toLocaleString()}</div>
                <button type="button" title={expanded?"Hide note":(hasNote?"Edit note":"Add note")} onClick={()=>setExpandedStopId(expanded?null:l.id)} style={{...MK_REMOVE_BTN,...(expanded||hasNote?{borderColor:"#5a52e0",color:"#5a52e0",background:"#f5f3ff"}:{})}} onMouseEnter={mkRemoveBtnHover} onMouseLeave={e=>{if(expanded||hasNote){e.currentTarget.style.borderColor="#5a52e0";e.currentTarget.style.color="#5a52e0";e.currentTarget.style.background="#f5f3ff";}else mkRemoveBtnLeave(e);}}><Ic name="Edit" size={11}/></button>
                <button type="button" onClick={()=>onRemove(l.id)} style={MK_REMOVE_BTN} onMouseEnter={mkRemoveBtnHover} onMouseLeave={mkRemoveBtnLeave}><Ic name="X" size={11}/></button>
              </div>
              {expanded&&<div style={{padding:"10px 14px 12px 56px",background:i%2?"#f9fafb":"#fff",borderBottom:isLast?"none":"1px solid #e5e7eb",...(isLast?{borderRadius:"0 0 10px 10px"}:{})}}>
                <textarea value={stopNotes[l.id]||""} onChange={e=>setStopNotes(p=>({...p,[l.id]:e.target.value}))} placeholder={"Notes for "+letter+" · "+l.addr} style={{width:"100%",minHeight:60,padding:"8px 10px",border:"1px solid #d5d9e2",borderRadius:6,fontFamily:"'Open Sans',sans-serif",fontSize:12,color:"#334155",resize:"vertical",outline:"none",boxSizing:"border-box"}}/>
              </div>}
            </React.Fragment>;})}
            {!orderedListings.length&&<div style={{padding:"18px 16px",fontSize:12,color:"#94a3b8",textAlign:"center",borderRadius:"0 0 10px 10px"}}>Select listings to add stops.</div>}
          </div>
        </div>
        <div style={MK_CARD}>
          <div style={MK_HDR}><Ic name="Edit" size={14} style={{color:MK_HC}}/><span style={MK_HDR_LBL}>Notes</span></div>
          <div style={{padding:"10px 14px"}}>
            <textarea value={notes} onChange={e=>setNotes(e.target.value)} placeholder="Optional notes for this tour (parking, meeting point, etc.)" style={{width:"100%",minHeight:64,padding:"8px 10px",border:"1px solid #d5d9e2",borderRadius:6,fontFamily:"'Open Sans',sans-serif",fontSize:12,color:"#334155",resize:"vertical",outline:"none",boxSizing:"border-box"}}/>
          </div>
        </div>
      </div>
    </div>
    {/* ── Right pane ── */}
    <div style={{flex:1,minWidth:stacked?0:520,display:"flex",flexDirection:"column",background:"#f7f8fb"}}>
      <div style={{height:51,background:"#eef1f6",display:"flex",alignItems:"center",gap:10,padding:"0 16px",borderBottom:"1px solid #d5d9e2",flexShrink:0}}>
        <Ic name="Compass" size={14} style={{color:MK_HC}}/>
        <span style={MK_HDR_LBL}>Route Preview</span>
        <span style={{flex:1}}/>
        <span style={{fontSize:11,color:"#94a3b8"}}>{orderedListings.length?fmtDateLong(tourDate)+" · "+fmtTime12(tourTime):"No stops"}</span>
      </div>
      <div style={{flex:1,minHeight:0,display:"flex",flexDirection:"column",paddingBottom:FOOTER_H}}>
        <div style={{height:280,position:"relative",borderBottom:"1px solid #e5e7eb",background:"#e2e8f0",flexShrink:0}}>
          <div ref={mapDivRef} style={{position:"absolute",inset:0}}/>
        </div>
        <div style={{flex:1,minHeight:0,overflow:"auto",background:"#f7f8fb",padding:"18px 18px 24px"}}>
          <div ref={printAreaRef} className="pm-print-area" style={{display:"flex",flexDirection:"column",gap:16,alignItems:"center"}}>
            {/* Cover page */}
            <div className="pm-print-page" style={{width:612,minHeight:792,background:"#fff",border:"1px solid #d5d9e2",boxShadow:"0 1px 3px rgba(15,23,32,.08)",padding:"42px 44px",boxSizing:"border-box",fontFamily:"'Open Sans',sans-serif",display:"flex",flexDirection:"column"}}>
              <div style={{fontSize:11,fontWeight:700,letterSpacing:".18em",color:"#5a52e0",textTransform:"uppercase",marginBottom:8}}>Property Tour</div>
              <div style={{fontSize:28,fontWeight:700,color:"#1f2937",lineHeight:1.2,marginBottom:8}}>{contact.name||"Client"}</div>
              <div style={{fontSize:14,color:"#475569",marginBottom:24}}>{fmtDateLong(tourDate)} · {fmtTime12(tourTime)}</div>
              <div style={{height:1,background:"#e5e7eb",marginBottom:18}}/>
              <div style={{fontSize:11,fontWeight:700,letterSpacing:".12em",color:"#94a3b8",textTransform:"uppercase",marginBottom:10}}>Itinerary · {orderedListings.length} {orderedListings.length===1?"stop":"stops"}</div>
              <div style={{display:"flex",flexDirection:"column",gap:10}}>
                {orderedListings.map((l,i)=>{const letter=i<26?LETTERS_TP[i]:String(i+1);return<div key={l.id} style={{display:"flex",alignItems:"center",gap:12,padding:"8px 0",borderBottom:i<orderedListings.length-1?"1px solid #f1f5f9":"none"}}>
                  <div style={{width:30,height:30,borderRadius:"4px 4px 4px 0",background:"#5a52e0",color:"#fff",display:"flex",alignItems:"center",justifyContent:"center",fontSize:13,fontWeight:700,flexShrink:0}}>{letter}</div>
                  <div style={{width:64,height:48,borderRadius:4,overflow:"hidden",background:"#e2e8f0",flexShrink:0}}><img crossOrigin="anonymous" src={getListingImg(l)} alt="" style={{width:"100%",height:"100%",objectFit:"cover",display:"block"}}/></div>
                  <div style={{flex:1,minWidth:0}}>
                    <div style={{fontSize:13,fontWeight:600,color:"#1f2937",lineHeight:1.25}}>{l.addr}</div>
                    <div style={{fontSize:11,color:"#94a3b8"}}>{l.city}</div>
                  </div>
                  <div style={{fontSize:13,fontWeight:600,color:"#0f1f75",whiteSpace:"nowrap"}}>{"$"+l.price.toLocaleString()}</div>
                </div>;})}
                {!orderedListings.length&&<div style={{padding:"18px 0",fontSize:12,color:"#94a3b8",textAlign:"center"}}>No stops yet.</div>}
              </div>
              {notes.trim()&&<>
                <div style={{height:1,background:"#e5e7eb",margin:"22px 0 14px"}}/>
                <div style={{fontSize:11,fontWeight:700,letterSpacing:".12em",color:"#94a3b8",textTransform:"uppercase",marginBottom:8}}>Notes</div>
                <div style={{fontSize:12,color:"#475569",lineHeight:1.5,whiteSpace:"pre-wrap"}}>{notes}</div>
              </>}
              <div style={{flex:1}}/>
              <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",fontSize:10,color:"#94a3b8",marginTop:24}}>
                <span>Velocity CRM · Tour Itinerary</span>
                <span>Page 1</span>
              </div>
            </div>
            {/* Per-listing pages */}
            {orderedListings.map((l,i)=>{const letter=i<26?LETTERS_TP[i]:String(i+1);const ppsf=Math.round(l.price/Math.max(1,l.sqft));return<div key={l.id} className="pm-print-page" style={{width:612,minHeight:792,background:"#fff",border:"1px solid #d5d9e2",boxShadow:"0 1px 3px rgba(15,23,32,.08)",padding:"38px 40px",boxSizing:"border-box",fontFamily:"'Open Sans',sans-serif",display:"flex",flexDirection:"column"}}>
              <div style={{display:"flex",alignItems:"center",gap:12,marginBottom:18}}>
                <div style={{width:34,height:34,borderRadius:"4px 4px 4px 0",background:"#5a52e0",color:"#fff",display:"flex",alignItems:"center",justifyContent:"center",fontSize:14,fontWeight:700}}>{letter}</div>
                <div style={{flex:1,minWidth:0}}>
                  <div style={{fontSize:18,fontWeight:700,color:"#1f2937",lineHeight:1.15}}>{l.addr}</div>
                  <div style={{fontSize:12,color:"#94a3b8"}}>{l.city}</div>
                </div>
                <div style={{textAlign:"right"}}>
                  <div style={{fontSize:18,fontWeight:700,color:"#0f1f75"}}>{"$"+l.price.toLocaleString()}</div>
                  <div style={{fontSize:11,color:"#94a3b8"}}>{l.type||"—"}</div>
                </div>
              </div>
              <div style={{width:"100%",height:280,borderRadius:4,overflow:"hidden",background:"#cbd5e1",marginBottom:18}}>
                <img crossOrigin="anonymous" src={getListingImgLg(l)} alt="" style={{width:"100%",height:"100%",objectFit:"cover",display:"block"}}/>
              </div>
              <div style={{display:"grid",gridTemplateColumns:"repeat(4,1fr)",gap:8,marginBottom:18}}>
                {[[l.beds,"Bedrooms"],[l.baths,"Bathrooms"],[l.sqft.toLocaleString(),"Sq Ft"],["$"+ppsf.toLocaleString(),"$/Sq Ft"]].map(([v,lbl])=><div key={lbl} style={{padding:"10px 12px",background:"#f1f5f9",borderRadius:4,textAlign:"center"}}>
                  <div style={{fontSize:14,fontWeight:700,color:"#1f2937"}}>{v}</div>
                  <div style={{fontSize:10,color:"#94a3b8",letterSpacing:".06em",textTransform:"uppercase",marginTop:2}}>{lbl}</div>
                </div>)}
              </div>
              <div style={{fontSize:11,fontWeight:700,letterSpacing:".12em",color:"#94a3b8",textTransform:"uppercase",marginBottom:8}}>Notes for this stop</div>
              {stopNotes[l.id]&&stopNotes[l.id].trim()
                ?<div style={{flex:1,border:"1px solid #e5e7eb",borderRadius:4,minHeight:90,padding:"10px 12px",fontSize:12,color:"#334155",lineHeight:1.5,whiteSpace:"pre-wrap"}}>{stopNotes[l.id]}</div>
                :<div style={{flex:1,border:"1px dashed #e5e7eb",borderRadius:4,minHeight:90}}/>}
              <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",fontSize:10,color:"#94a3b8",marginTop:18}}>
                <span>{contact.name||"Client"} · {fmtDateLong(tourDate)}</span>
                <span>Page {i+2}</span>
              </div>
            </div>;})}
          </div>
        </div>
      </div>
    </div>
    {/* ── Footer ── */}
    <div style={{position:"absolute",left:0,right:0,bottom:0,height:FOOTER_H,background:"#fff",borderTop:"1px solid #d5d9e2",display:"flex",alignItems:"center",justifyContent:"flex-end",gap:10,padding:"0 22px",zIndex:3}}>
      <span style={{flex:1,fontSize:11,color:"#94a3b8",fontFamily:"'Open Sans',sans-serif"}}>{orderedListings.length?subjectLine():"Add at least one stop"}</span>
      <button type="button" onClick={onClose} style={{height:36,padding:"0 16px",border:"1px solid #d5d9e2",borderRadius:6,background:"#fff",color:"#475569",fontSize:12,fontWeight:600,cursor:"pointer",fontFamily:"'Open Sans',sans-serif",textTransform:"uppercase",letterSpacing:".04em"}}>Cancel</button>
      <button type="button" onClick={handleDownloadPdf} disabled={pdfBusy||!orderedListings.length} title={pdfBusy?"Generating PDF…":(!orderedListings.length?"Add at least one listing":"Download PDF")} style={{height:36,padding:"0 16px",border:"1px solid "+(pdfBusy||!orderedListings.length?"#e5e7eb":"#5a52e0"),borderRadius:6,background:"#fff",color:pdfBusy||!orderedListings.length?"#cbd5e1":"#5a52e0",fontSize:12,fontWeight:600,cursor:pdfBusy||!orderedListings.length?"not-allowed":"pointer",fontFamily:"'Open Sans',sans-serif",textTransform:"uppercase",letterSpacing:".04em",display:"inline-flex",alignItems:"center",gap:6}}>
        <Ic name="Print" size={13}/>
        <span>{pdfBusy?"Generating…":"Download PDF"}</span>
      </button>
      <button type="button" onClick={handleSave} disabled={saving||!orderedListings.length} style={{height:36,padding:"0 18px",border:"1px solid "+(saving||!orderedListings.length?"#cbd5e1":"#5a52e0"),borderRadius:6,background:saving||!orderedListings.length?"#cbd5e1":"#5a52e0",color:"#fff",fontSize:12,fontWeight:700,cursor:saving||!orderedListings.length?"not-allowed":"pointer",fontFamily:"'Open Sans',sans-serif",textTransform:"uppercase",letterSpacing:".04em",display:"inline-flex",alignItems:"center",gap:6}}>
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{color:"#fff"}}><polyline points="20 6 9 17 4 12"/></svg>
        <span>{saving?"Saving…":"Save Tour"}</span>
      </button>
    </div>
  </div>
</div>;
}

function PortfolioTab({contact,onLogActivity}){
const LETTERS="ABCDEFGHIJKLMNOPQRSTUVWXYZ";
// Per-contact unread listing set; powers the red dot on the message
// icon for each row. See useListingUnreadSet near the top of this file.
const unreadListingSet=useListingUnreadSet(contact?.email||"");

// Toast click-through handoff: app.jsx stashes
// window.__pendingChatRequest={visitorEmail, listingId} after navigating
// the user to this contact's detail page. We pick that up on mount, find
// the listing, and open the chat panel for it. Once consumed we clear
// the slot so a later mount of the same component doesn't re-open it.
useEffect(()=>{
  const req=window.__pendingChatRequest;
  if(!req)return;
  const myEmail=String(contact?.email||"").toLowerCase().trim();
  const wantEmail=String(req.visitorEmail||"").toLowerCase().trim();
  if(myEmail!==wantEmail)return;
  if(req.listingId){
    const target=LISTING_DATA.find(l=>l.id===req.listingId);
    if(target){
      if(window.__velocityChat && window.__velocityChat.open){
        window.__velocityChat.open({contact, listing: target, account: portfolioAccount});
      }else{
        setChatListing(target);
      }
    }
  }
  window.__pendingChatRequest=null;
},[contact?.email]);
const[page,setPage]=useState(1);const[sk,setSk]=useState("addr");const[sd,setSd]=useState("asc");const[sel,setSel]=useState(new Set());const[vm,setVm]=useState("list");const[mapTab,setMapTab]=useState("location");const[selListing,setSelListing]=useState(null);const[selListingIdx,setSelListingIdx]=useState(0);const[suggestOpen,setSuggestOpen]=useState(false);const[emailOpen,setEmailOpen]=useState(false);const[printOpen,setPrintOpen]=useState(false);const[tourOpen,setTourOpen]=useState(false);const[extraListings,setExtraListings]=useState([]);const[pflioMap,setPflioMap]=useState({});const[actModal,setActModal]=useState(null);const[pflioFilter,setPflioFilter]=useState("");const[chatListing,setChatListing]=useState(null);
const mapDivRef=useRef(null);const mapRef=useRef(null);const boundaryLayerRef2=useRef(null);
const radiusLayerRef2=useRef(null);const radiusHandleRef2=useRef(null);const radiusStateRef2=useRef({km:15,center:[40.7128,-73.9352]});

// ── Live data: this contact's Portfolio account + saved-listing rows ────
// The hook resolves once per contact and feeds both the LivePortfolioPanel
// banner (read-only summary) and the in-row PflioCell dropdowns (read+write).
const portfolioData=useContactSavedListings(contact);
const{byListingId:apiByListingId,account:portfolioAccount,reloadListings,savedListings}=portfolioData;

// Effective status precedence: API row → local optimistic override → mock
// data. This means the API is the source of truth wherever a saved-listing
// row exists, and the legacy `l.pflio` from LISTING_DATA only shows up for
// listings that haven't been saved at all yet.
const effPflio=l=>{
  const apiRow=apiByListingId[l.id];
  if(apiRow)return fromApiStatus(apiRow.status);
  if(pflioMap[l.id]!==undefined)return pflioMap[l.id];
  return l.pflio;
};

const handlePflioChange=(listing,uiStatus)=>persistPflioChange({
  listing,uiStatus,apiByListingId,portfolioAccount,setPflioMap,reloadListings,where:"PortfolioTab"
});
// ── Filter + sort: drives the Portfolio table, the map markers, and the
// pagination count. The Portfolio tab is now API-driven: we iterate the
// saved-listing rows the API returned for this contact's account, then
// JOIN against LISTING_DATA (mock listing details) for address/price/etc.
//
// When the real listings backend ships, swap the LISTING_DATA lookup for
// an ElasticSearch-keyed fetch — nothing else here changes.
const pflioCounts=useMemo(()=>{
  const c={};
  for(const r of savedListings){
    const ui=fromApiStatus(r.status);
    if(ui)c[ui]=(c[ui]||0)+1;
  }
  return c;
},[savedListings]);
const filtered=useMemo(()=>{
  const detailsById={};
  for(const l of LISTING_DATA)detailsById[l.id]=l;
  const rows=[];
  for(const r of savedListings){
    const detail=detailsById[r.listingId];
    // Orphan: API row references a listing that isn't in the current
    // (mock) catalog. Common in dev because LISTING_DATA ids regenerate
    // per page load. Skipping is correct; the row will show up again
    // whenever the matching listing reappears.
    if(!detail)continue;
    const ui=fromApiStatus(r.status);
    if(pflioFilter && ui!==pflioFilter)continue;
    rows.push(detail);
  }
  rows.sort((a,b)=>{const d=sd==="asc"?1:-1;if(sk==="price")return d*(a.price-b.price);if(sk==="beds")return d*(a.beds-b.beds);if(sk==="sqft")return d*(a.sqft-b.sqft);if(sk==="type")return d*a.type.localeCompare(b.type);if(sk==="laAct")return d*a.laAct.localeCompare(b.laAct);return d*a.addr.localeCompare(b.addr);});
  return rows;
},[savedListings,sk,sd,pflioFilter]);
useEffect(()=>setPage(1),[sk,sd,pflioFilter]);

/* ── Map init (shared by "map" and "tour" views) ── */
useEffect(()=>{
  if(vm!=="map"){if(mapRef.current){mapRef.current.remove();mapRef.current=null;}return;}
  const t=setTimeout(()=>{
    if(!mapDivRef.current)return;
    if(mapRef.current){mapRef.current.remove();mapRef.current=null;}
    const map=L.map(mapDivRef.current,{zoomControl:false}).setView([40.7128,-73.9352],11);
    L.control.zoom({position:"bottomleft"}).addTo(map);
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",{attribution:'© <a href="https://openstreetmap.org">OpenStreetMap</a>'}).addTo(map);
    filtered.forEach((l,i)=>{
      const lat=40.7128+Math.sin(i*2.37+0.5)*0.11;const lng=-73.9352+Math.cos(i*1.89+1.2)*0.16;
      const price=l.price>=1000000?(Math.round(l.price/100000)/10)+"M":Math.round(l.price/1000)+"K";
      const icon=L.divIcon({className:"",html:'<div style="background:var(--primary);color:#fff;border-radius:50%;width:36px;height:36px;display:flex;align-items:center;justify-content:center;font-size:9px;font-weight:700;border:2px solid rgba(255,255,255,.85);box-shadow:0 2px 10px rgba(0,0,0,.28);cursor:pointer">'+price+"</div>",iconSize:[36,36],iconAnchor:[18,18]});
      L.marker([lat,lng],{icon}).bindPopup("<b style='font-size:12px'>"+l.addr+"</b><br/><span style='color:var(--primary);font-weight:600'>$"+l.price.toLocaleString()+"</span><br/><small>"+l.beds+"bd · "+l.baths+"ba · "+l.sqft.toLocaleString()+" sqft</small>").addTo(map);
    });
    mapRef.current=map;window._crmPortMap=map;
  },80);
  return()=>{clearTimeout(t);if(mapRef.current){mapRef.current.remove();mapRef.current=null;}};
},[vm,filtered]);

/* ── Radius effect (map view only) ── */
useEffect(()=>{
  if(vm!=="map")return;
  if(radiusLayerRef2.current){radiusLayerRef2.current.remove();radiusLayerRef2.current=null;}
  if(radiusHandleRef2.current){radiusHandleRef2.current.remove();radiusHandleRef2.current=null;}
  if(mapTab!=="radius")return;
  let cancelledR=false;
  function tryRadius(){
    if(cancelledR)return;
    if(!mapRef.current){setTimeout(tryRadius,100);return;}
    const map=mapRef.current;const{km,center}=radiusStateRef2.current;const[clat,clng]=center;const radiusM=km*1000;
    const circle=L.circle([clat,clng],{radius:radiusM,color:"var(--primary)",weight:2.5,fillColor:"var(--primary)",fillOpacity:0.12}).addTo(map);
    radiusLayerRef2.current=circle;
    const mPerDegLng=111320*Math.cos(clat*Math.PI/180);const handleLng=clng+(radiusM/mPerDegLng);
    const handleIcon=L.divIcon({className:"",html:'<div style="width:14px;height:14px;background:#fff;border:2.5px solid var(--primary);border-radius:50%;cursor:ew-resize;box-shadow:0 1px 6px rgba(0,0,0,.4)"></div>',iconSize:[14,14],iconAnchor:[7,7]});
    const handle=L.marker([clat,handleLng],{icon:handleIcon,draggable:true}).addTo(map);
    radiusHandleRef2.current=handle;
    handle.on('drag',function(e){const pos=e.target.getLatLng();const dlng=pos.lng-clng;const dlat=pos.lat-clat;const m111=111320;const mPerLng=m111*Math.cos(clat*Math.PI/180);circle.setRadius(Math.max(500,Math.sqrt(dlat*dlat*m111*m111+dlng*dlng*mPerLng*mPerLng)));});
    handle.on('dragend',function(e){const pos=e.target.getLatLng();const dlng=pos.lng-clng;const dlat=pos.lat-clat;const m111=111320;const mPerLng=m111*Math.cos(clat*Math.PI/180);const dist=Math.max(500,Math.sqrt(dlat*dlat*m111*m111+dlng*dlng*mPerLng*mPerLng));circle.setRadius(dist);handle.setLatLng([clat,clng+(dist/mPerLng)]);radiusStateRef2.current={km:dist/1000,center};});
  }
  tryRadius();
  return()=>{cancelledR=true;if(radiusLayerRef2.current){radiusLayerRef2.current.remove();radiusLayerRef2.current=null;}if(radiusHandleRef2.current){radiusHandleRef2.current.remove();radiusHandleRef2.current=null;}};
},[mapTab,vm]);

/* ── Boundary effect (map view / location tab) ── */
useEffect(()=>{
  if(vm!=="map")return;
  if(boundaryLayerRef2.current){boundaryLayerRef2.current.remove();boundaryLayerRef2.current=null;}
  if(mapTab!=="location")return;
  let cancelled=false;
  function tryLoad(){
    if(cancelled)return;
    if(!mapRef.current){setTimeout(tryLoad,100);return;}
    fetch("https://raw.githubusercontent.com/dwillis/nyc-maps/master/boroughs.geojson").then(r=>r.json()).then(data=>{if(cancelled||!mapRef.current)return;boundaryLayerRef2.current=L.geoJSON(data,{style:{color:"#3b5bdb",weight:2.5,fillColor:"#6685e0",fillOpacity:0.25}}).addTo(mapRef.current);}).catch(()=>{});
  }
  tryLoad();
  return()=>{cancelled=true;if(boundaryLayerRef2.current){boundaryLayerRef2.current.remove();boundaryLayerRef2.current=null;}};
},[mapTab,vm]);

const totalPgs=Math.max(1,Math.ceil(filtered.length/LD_PP));const pgItems=filtered.slice((page-1)*LD_PP,page*LD_PP);
const togSort=k=>{if(sk===k)setSd(d=>d==="asc"?"desc":"asc");else{setSk(k);setSd(k==="addr"?"asc":"desc");}};
const togSel=id=>setSel(p=>{const n=new Set(p);n.has(id)?n.delete(id):n.add(id);return n;});
const clearSel=()=>setSel(new Set());
const addSel=id=>setSel(p=>new Set([...p,id]));
const selectedCount=sel.size;
const selectedListings=useMemo(()=>LISTING_DATA.filter(l=>sel.has(l.id)),[sel]);
const fmtP=p=>"$"+p.toLocaleString();
const LBC="#d5d9e2";
const thBase={padding:"12px 16px",fontSize:11,fontWeight:600,color:TXTSUB,background:"#eef1f6",textAlign:"left",whiteSpace:"nowrap",letterSpacing:".5px",textTransform:"uppercase",position:"sticky",top:0,zIndex:10,boxShadow:`inset 0 1px 0 ${LBC}, inset 0 -1px 0 ${LBC}`};
const thStyle=(col)=>({...thBase,cursor:"pointer",userSelect:"none"});
const thArr=(col)=>{const a=sk===col;return<span className="th-arrow" style={{display:"inline-flex",color:a?"var(--primary)":"#cbd5e1",transform:a&&sd==="desc"?"rotate(180deg)":"",opacity:a?1:0,transition:"opacity .12s"}}><Ic name="ChevronDown" size={11}/></span>;};
const thPlain={...thBase};
const ltdBase={fontSize:13,color:TXT,boxShadow:"inset 0 -1px 0 #e5e7eb"};
const ltdFirst={boxShadow:`inset 1px 0 0 ${LBC}, inset 0 -1px 0 #e5e7eb`};
const ltdLast={boxShadow:`inset -1px 0 0 ${LBC}, inset 0 -1px 0 #e5e7eb`};
const ltdFirstL={boxShadow:`inset 1px 0 0 ${LBC}, inset 0 -1px 0 ${LBC}`,borderRadius:"0 0 0 8px"};
const ltdLastL={boxShadow:`inset -1px 0 0 ${LBC}, inset 0 -1px 0 ${LBC}`,borderRadius:"0 0 8px 0"};
const ltdMidL={boxShadow:`inset 0 -1px 0 ${LBC}`};
const mapIcon=<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><polygon points="1 6 1 22 8 18 16 22 23 18 23 2 16 6 8 2 1 6"/><line x1="8" y1="2" x2="8" y2="18"/><line x1="16" y1="6" x2="16" y2="22"/></svg>;
const gearIcon=<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 00.33 1.82l.06.06a2 2 0 010 2.83 2 2 0 01-2.83 0l-.06-.06a1.65 1.65 0 00-1.82-.33 1.65 1.65 0 00-1 1.51V21a2 2 0 01-4 0v-.09A1.65 1.65 0 009 19.4a1.65 1.65 0 00-1.82.33l-.06.06a2 2 0 01-2.83-2.83l.06-.06A1.65 1.65 0 004.68 15a1.65 1.65 0 00-1.51-1H3a2 2 0 010-4h.09A1.65 1.65 0 004.6 9a1.65 1.65 0 00-.33-1.82l-.06-.06a2 2 0 012.83-2.83l.06.06A1.65 1.65 0 009 4.68a1.65 1.65 0 001-1.51V3a2 2 0 014 0v.09a1.65 1.65 0 001 1.51 1.65 1.65 0 001.82-.33l.06-.06a2 2 0 012.83 2.83l-.06.06A1.65 1.65 0 0019.4 9a1.65 1.65 0 001.51 1H21a2 2 0 010 4h-.09a1.65 1.65 0 00-1.51 1z"/></svg>;
const gridIcon=<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/></svg>;
const plusSvg=<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round"><line x1="12" y1="4" x2="12" y2="20"/><line x1="4" y1="12" x2="20" y2="12"/></svg>;

const MAP_TABS=[
  {key:"location",label:"Location",icon:<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M12 22s-8-4.5-8-11.8A8 8 0 0112 2a8 8 0 018 8.2c0 7.3-8 11.8-8 11.8z"/><circle cx="12" cy="10" r="3"/></svg>},
  {key:"map",label:"Map",icon:<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><polygon points="1 6 1 22 8 18 16 22 23 18 23 2 16 6 8 2 1 6"/><line x1="8" y1="2" x2="8" y2="18"/><line x1="16" y1="6" x2="16" y2="22"/></svg>},
  {key:"draw",label:"Draw",icon:<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M12 19l7-7 3 3-7 7-3-3z"/><path d="M18 13l-1.5-7.5L2 2l3.5 14.5L13 18l5-5z"/><path d="M2 2l7.586 7.586"/><circle cx="11" cy="11" r="2"/></svg>},
  {key:"radius",label:"Radius",icon:<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="4"/><line x1="12" y1="2" x2="12" y2="8"/></svg>},
];

/* ── Shared split-table for map & tour (left panel) ── */
const splitTable=(useLetter)=><div style={{flex:"0 0 50%",overflow:"hidden",display:"flex",flexDirection:"column",...CARD,border:"none"}}>
  <div style={{overflowY:"auto",flex:1}}>
    <table style={{width:"100%",borderCollapse:"separate",borderSpacing:0,tableLayout:"fixed",minWidth:0}}>
      <colgroup><col style={{width:useLetter?42:36}}/><col style={{width:useLetter?52:56}}/><col/><col style={{width:110}}/><col style={{width:44}}/><col style={{width:44}}/>{useLetter&&<col style={{width:60}}/>}</colgroup>
      <thead><tr>
        {(()=>{const all=filtered.length>0&&filtered.every(c=>sel.has(c.id));return<th className="th-first" style={{...thPlain,padding:"12px 0",textAlign:"center",cursor:"pointer",borderRadius:"8px 0 0 0",boxShadow:`inset 0 1px 0 ${LBC}, inset 0 -1px 0 ${LBC}, inset 1px 0 0 ${LBC}`}} onClick={()=>{if(all){clearSel();}else{setSel(new Set([...sel,...filtered.map(c=>c.id)]));}}}><div className={"tbl-chk"+(all?" checked":"")}>{all?<svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3"><polyline points="20 6 9 17 4 12"/></svg>:<svg className="chk-ghost" width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="#94a3b8" strokeWidth="3"><polyline points="20 6 9 17 4 12"/></svg>}</div></th>;})()}
        <th style={{...thPlain,padding:"12px 8px"}}/>
        <th onClick={()=>togSort("addr")} style={thStyle("addr")}><div style={{display:"flex",alignItems:"center",gap:3}}>Address {thArr("addr")}</div></th>
        <th onClick={()=>togSort("price")} style={thStyle("price")}><div style={{display:"flex",alignItems:"center",gap:3,justifyContent:"flex-end"}}>Price {thArr("price")}</div></th>
        <th onClick={()=>togSort("beds")} style={thStyle("beds")}><div style={{display:"flex",alignItems:"center",gap:3}}>Bd {thArr("beds")}</div></th>
        {useLetter?<th style={thPlain}>Ba</th>:<th className="th-last" style={{...thPlain,borderRadius:"0 8px 0 0",boxShadow:`inset 0 1px 0 ${LBC}, inset 0 -1px 0 ${LBC}, inset -1px 0 0 ${LBC}`}}>Ba</th>}
        {useLetter&&<th className="th-last" onClick={()=>togSort("sqft")} style={{...thStyle("sqft"),borderRadius:"0 8px 0 0",boxShadow:`inset 0 1px 0 ${LBC}, inset 0 -1px 0 ${LBC}, inset -1px 0 0 ${LBC}`}}><div style={{display:"flex",alignItems:"center",gap:3}}>Sqft {thArr("sqft")}</div></th>}
      </tr></thead>
      <tbody>
        {filtered.map((l,i)=>{
          const isLast=i===filtered.length-1;
          if(useLetter){
            const letter=i<26?LETTERS[i]:(LETTERS[Math.floor(i/26)-1]+LETTERS[i%26]);
            return<tr key={l.id} className={"trow"+(i%2?" trow-even":"")}>
              <td style={{...ltdBase,padding:"12.5px 8px 12.5px 12px",...(isLast?ltdFirstL:ltdFirst)}}><div style={{width:22,height:22,background:"#3d4f6e",borderRadius:3,display:"flex",alignItems:"center",justifyContent:"center",fontSize:10,fontWeight:700,color:"#fff",flexShrink:0}}>{letter}</div></td>
              <td style={{...ltdBase,padding:"12.5px 8px",...(isLast?ltdMidL:{})}}><ListingThumbHover listing={l} imgIndex={i} thumbStyle={{width:48,height:34,borderRadius:3}}/></td>
              <td style={{...ltdBase,overflow:"hidden",...(isLast?ltdMidL:{})}}><div style={{fontWeight:600,color:TXTNAME,fontSize:13,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>{l.addr}</div><div style={{fontSize:11,color:TXTSUB}}>{l.city}</div></td>
              <td style={{...ltdBase,...(isLast?ltdMidL:{}),fontWeight:600,color:TXT,fontSize:12,whiteSpace:"nowrap",textAlign:"right"}}>{fmtP(l.price)}</td>
              <td style={{...ltdBase,...(isLast?ltdMidL:{}),fontSize:12,textAlign:"center"}}>{l.beds}</td>
              <td style={{...ltdBase,...(isLast?ltdMidL:{}),fontSize:12,textAlign:"center"}}>{l.baths}</td>
              <td style={{...ltdBase,...(isLast?ltdLastL:ltdLast),fontSize:12}}>{l.sqft.toLocaleString()}</td>
            </tr>;
          }else{
            const isSel=sel.has(l.id);
            return<tr key={l.id} className={"trow"+(i%2?" trow-even":"")}>
              <td style={{...ltdBase,padding:"12.5px 0",textAlign:"center",...(isLast?ltdFirstL:ltdFirst)}}><div className={"tbl-chk"+(isSel?" checked":"")} onClick={()=>togSel(l.id)}>{isSel?<svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3"><polyline points="20 6 9 17 4 12"/></svg>:<svg className="chk-ghost" width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="#94a3b8" strokeWidth="3"><polyline points="20 6 9 17 4 12"/></svg>}</div></td>
              <td style={{...ltdBase,padding:"12.5px 8px",...(isLast?ltdMidL:{})}}><ListingThumbHover listing={l} imgIndex={i}/></td>
              <td style={{...ltdBase,overflow:"hidden",...(isLast?ltdMidL:{})}}><div style={{fontWeight:600,color:TXTNAME,fontSize:13,cursor:"pointer",whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>{l.addr}</div><div style={{fontSize:11,color:TXTSUB}}>{l.city}</div></td>
              <td style={{...ltdBase,...(isLast?ltdMidL:{}),fontWeight:600,color:TXT,fontSize:12,whiteSpace:"nowrap",textAlign:"right"}}>{fmtP(l.price)}</td>
              <td style={{...ltdBase,...(isLast?ltdMidL:{}),fontSize:12,textAlign:"center"}}>{l.beds}</td>
              <td style={{...ltdBase,...(isLast?ltdLastL:ltdLast),fontSize:12,textAlign:"center"}}>{l.baths}</td>
            </tr>;
          }
        })}
      </tbody>
    </table>
  </div>
</div>;

return<div style={{display:"flex",flexDirection:"column",flex:1,minHeight:0,padding:"20px 0 0 24px",paddingBottom:selectedCount?74:0}}>
<div style={{display:"flex",alignItems:"center",marginBottom:20,paddingRight:24}}>
  <div style={{flex:1,display:"flex",gap:6,justifyContent:"flex-start"}}>
    <div className={"vbtn"+(vm==="list"?" on":"")} title="List" onClick={()=>setVm("list")}><Ic name="List" size={13}/></div>
    <div className={"vbtn"+(vm==="map"?" on":"")} title="Map" onClick={()=>setVm("map")}>{mapIcon}</div>
  </div>
  <div style={{textAlign:"center"}}><span style={{fontSize:13,fontWeight:600,color:"#94a3b8"}}>{filtered.length} Listings</span></div>
  <div style={{flex:1,display:"flex",gap:6,alignItems:"center",justifyContent:"flex-end"}}>
    <PortfolioFilter value={pflioFilter} counts={pflioCounts} onChange={setPflioFilter}/>
  </div>
</div>

{/* ── Map view: same as Listings tab (tabs, price markers) ── */}
{vm==="map"&&(
<div style={{display:"flex",gap:16,height:580,paddingRight:24}}>
  {splitTable(false)}
  <div style={{flex:1,borderRadius:8,overflow:"hidden",border:"1px solid #e2e8f0",position:"relative"}}>
    {(()=>{
      return<div style={{position:"absolute",top:0,left:0,right:0,zIndex:1000}}>
        <div style={{display:"flex"}}>
          {MAP_TABS.map((t,i)=>{
            const active=mapTab===t.key;
            return<div key={t.key} onClick={()=>setMapTab(t.key)} style={{flex:1,display:"flex",alignItems:"center",justifyContent:"center",gap:6,padding:"10px 0",cursor:"pointer",fontSize:11,fontWeight:600,letterSpacing:".4px",textTransform:"uppercase",color:"#fff",background:active?"rgba(0,0,0,1)":"rgba(0,0,0,0.7)",borderBottom:"2px solid transparent",borderRight:i<3?"1px solid rgba(255,255,255,.08)":"none",transition:"all .15s",userSelect:"none"}} onMouseEnter={e=>{if(!active)e.currentTarget.style.background="rgba(0,0,0,0.5)";}} onMouseLeave={e=>{if(!active)e.currentTarget.style.background="rgba(0,0,0,0.7)";}}>
              {t.icon}{t.label}
            </div>;
          })}
        </div>
        {mapTab==="draw"&&<div style={{background:"rgba(145,161,193,0.75)",padding:"9px 16px",textAlign:"center",fontSize:11.5,fontWeight:500,color:"#e2e8f0",letterSpacing:".1px"}}>Click Map To Add Polygon Points To Create One Or More Custom Search Areas</div>}
        {mapTab==="radius"&&<div style={{background:"rgba(145,161,193,0.75)",padding:"9px 16px",textAlign:"center",fontSize:11.5,fontWeight:500,color:"#e2e8f0",letterSpacing:".1px"}}>Change Center Point And Distance By Dragging Radius Handles Or Searching A New Location</div>}
      </div>;
    })()}
    <div ref={mapDivRef} style={{position:"absolute",inset:0}}/>
    {mapTab==="draw"&&<div style={{position:"absolute",top:90,right:12,zIndex:1001,display:"flex",flexDirection:"column",gap:6}}>
      <button style={{display:"flex",flexDirection:"column",alignItems:"center",gap:4,padding:"10px 16px",background:"rgba(22,26,36,0.92)",border:"1px solid rgba(255,255,255,.15)",borderRadius:6,color:"#e2e8f0",cursor:"pointer",fontSize:11,fontWeight:600,minWidth:68,boxShadow:"0 2px 8px rgba(0,0,0,.35)"}} onMouseEnter={e=>e.currentTarget.style.background="rgba(90,82,224,0.8)"} onMouseLeave={e=>e.currentTarget.style.background="rgba(22,26,36,0.92)"}>
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><rect x="3" y="3" width="18" height="18" rx="2"/><line x1="12" y1="8" x2="12" y2="16"/><line x1="8" y1="12" x2="16" y2="12"/></svg>+Area
      </button>
      <button style={{display:"flex",flexDirection:"column",alignItems:"center",gap:4,padding:"10px 16px",background:"rgba(22,26,36,0.92)",border:"1px solid rgba(255,255,255,.15)",borderRadius:6,color:"#e2e8f0",cursor:"pointer",fontSize:11,fontWeight:600,minWidth:68,boxShadow:"0 2px 8px rgba(0,0,0,.35)"}} onMouseEnter={e=>e.currentTarget.style.background="rgba(185,28,28,0.8)"} onMouseLeave={e=>e.currentTarget.style.background="rgba(22,26,36,0.92)"}>
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 01-2 2H8a2 2 0 01-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4h6v2"/></svg>Delete
      </button>
    </div>}
  </div>
</div>
)}

{/* ── List view: full table same as Listings tab ── */}
{vm==="list"&&(
<div className="tbl-scroll" style={{flex:1,minHeight:0}}>
    <div style={{paddingRight:24}}>
    <table style={{width:"100%",borderCollapse:"separate",borderSpacing:0,tableLayout:"fixed",minWidth:940}}>
      <colgroup><col style={{width:40}}/><col style={{width:64}}/><col style={{width:240}}/><col style={{width:120}}/><col/><col/><col/><col/><col/><col/><col/><col style={{width:120}}/></colgroup>
      <thead><tr>
        {(()=>{const all=pgItems.length>0&&pgItems.every(c=>sel.has(c.id));return<th className="th-first" style={{...thPlain,padding:"12px 0",textAlign:"center",cursor:"pointer",borderRadius:"8px 0 0 0",boxShadow:`inset 0 1px 0 ${LBC}, inset 0 -1px 0 ${LBC}, inset 1px 0 0 ${LBC}`}} onClick={()=>{if(all){clearSel();}else{setSel(new Set([...sel,...pgItems.map(c=>c.id)]));}}}><div className={"tbl-chk"+(all?" checked":"")}>{all?<svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3"><polyline points="20 6 9 17 4 12"/></svg>:<svg className="chk-ghost" width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="#94a3b8" strokeWidth="3"><polyline points="20 6 9 17 4 12"/></svg>}</div></th>;})()}
        <th style={{...thPlain,padding:"12px 8px",width:64,minWidth:64,maxWidth:64}}/>
        <th onClick={()=>togSort("addr")} style={thStyle("addr")}><div style={{display:"flex",alignItems:"center",gap:3}}>Address {thArr("addr")}</div></th>
        <th onClick={()=>togSort("price")} style={thStyle("price")}><div style={{display:"flex",alignItems:"center",gap:3,justifyContent:"flex-end"}}>Price {thArr("price")}</div></th>
        <th onClick={()=>togSort("beds")} style={thStyle("beds")}><div style={{display:"flex",alignItems:"center",gap:3,justifyContent:"center"}}>Beds {thArr("beds")}</div></th>
        <th style={{...thPlain,textAlign:"center"}}>Baths</th>
        <th onClick={()=>togSort("sqft")} style={thStyle("sqft")}><div style={{display:"flex",alignItems:"center",gap:3,justifyContent:"center"}}>Sq Ft {thArr("sqft")}</div></th>
        <th onClick={()=>togSort("type")} style={thStyle("type")}><div style={{display:"flex",alignItems:"center",gap:3,justifyContent:"center"}}>Type {thArr("type")}</div></th>
        <th style={{...thPlain,textAlign:"center"}}>Status</th>
        <th onClick={()=>togSort("pflio")} style={thStyle("pflio")}><div style={{display:"flex",alignItems:"center",gap:3}}>Portfolio {thArr("pflio")}</div></th>
        <th onClick={()=>togSort("laAct")} style={thStyle("laAct")}><div style={{display:"flex",alignItems:"center",gap:3}}>Last Action {thArr("laAct")}</div></th>
        <th className="th-last" style={{...thPlain,padding:"12px 14px 12px 6px",borderRadius:"0 8px 0 0",boxShadow:`inset 0 1px 0 ${LBC}, inset 0 -1px 0 ${LBC}, inset -1px 0 0 ${LBC}`}}/>
      </tr></thead>
      <tbody>
        {pgItems.map((l,i)=>{
          const isSel=sel.has(l.id);const isLast=i===pgItems.length-1;
          return<tr key={l.id} className={"trow"+(i%2?" trow-even":"")}>
            <td style={{...ltdBase,padding:"12.5px 0",textAlign:"center",...(isLast?ltdFirstL:ltdFirst)}}><div className={"tbl-chk"+(isSel?" checked":"")} onClick={()=>togSel(l.id)}>{isSel?<svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3"><polyline points="20 6 9 17 4 12"/></svg>:<svg className="chk-ghost" width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="#94a3b8" strokeWidth="3"><polyline points="20 6 9 17 4 12"/></svg>}</div></td>
            <td style={{...ltdBase,padding:"12.5px 8px",...(isLast?ltdMidL:{})}}><ListingThumbHover listing={l} imgIndex={filtered.indexOf(l)}/></td>
            <td style={{...ltdBase,overflow:"hidden",...(isLast?ltdMidL:{})}}><div onClick={()=>{setSelListing(l);setSelListingIdx(filtered.indexOf(l));}} style={{fontWeight:600,color:"#334155",fontSize:13,cursor:"pointer",whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>{l.addr}</div><div style={{fontSize:11,color:TXTSUB}}>{l.city}</div></td>
            <td style={{...ltdBase,...(isLast?ltdMidL:{}),fontWeight:600,color:TXT,fontSize:12,whiteSpace:"nowrap",textAlign:"right"}}>{fmtP(l.price)}</td>
            <td style={{...ltdBase,...(isLast?ltdMidL:{}),fontSize:12,textAlign:"center"}}>{l.beds}</td>
            <td style={{...ltdBase,...(isLast?ltdMidL:{}),fontSize:12,textAlign:"center"}}>{l.baths}</td>
            <td style={{...ltdBase,...(isLast?ltdMidL:{}),fontSize:12,textAlign:"center"}}>{l.sqft.toLocaleString()}</td>
            <td style={{...ltdBase,...(isLast?ltdMidL:{}),fontSize:12,textAlign:"center",overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{l.type}</td>
            <td style={{...ltdBase,...(isLast?ltdMidL:{}),textAlign:"center",fontSize:12}}>{l.status}</td>
            <td style={{...ltdBase,...(isLast?ltdMidL:{}),overflow:"visible"}}><PflioCell value={effPflio(l)} onUpdate={v=>handlePflioChange(l,v)}/></td>
            <td style={{...ltdBase,...(isLast?ltdMidL:{}),cursor:l.laIc&&l.laDt?"pointer":"default"}} onClick={e=>{if(!l.laIc||!l.laDt)return;e.stopPropagation();const act=LAIC_TO_ACT[l.laIc]||"email";setActModal({contact,action:act});}} onMouseEnter={e=>{if(!l.laIc)return;const el=e.currentTarget.querySelector('.la-inner');if(el){el.style.color="var(--primary)";el.style.fontWeight="600";}const ic=e.currentTarget.querySelector('.la-ic');if(ic)ic.style.color="var(--primary)";}} onMouseLeave={e=>{const el=e.currentTarget.querySelector('.la-inner');if(el){el.style.color=TXT;el.style.fontWeight="";}const ic=e.currentTarget.querySelector('.la-ic');if(ic)ic.style.color=TXTSUB;}}>{l.laIc&&l.laDt?<div className="la-inner" style={{display:"flex",alignItems:"center",gap:4,fontSize:11,color:TXT,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis",transition:"color .15s"}}><span className="la-ic" style={{display:"inline-flex",color:TXTSUB,flexShrink:0,transition:"color .15s"}}><ActIc type={LAIC_TO_TYPE[l.laIc]||"Email"} size={12}/></span>{l.laDt} {l.laAct}</div>:null}</td>
            <td style={{...ltdBase,padding:"10px 14px 10px 36px",...(isLast?ltdLastL:ltdLast)}}><div style={{display:"flex",gap:4,justifyContent:"flex-end"}}>
              <QuickActions contact={contact} onAction={(c,key)=>setActModal({contact:c,action:key})}/>
              <div className="aicon" title="Message" onClick={e=>{e.stopPropagation();(window.__velocityChat&&window.__velocityChat.open)?window.__velocityChat.open({contact, listing: l, account: portfolioAccount}):setChatListing(l);}} style={{position:"relative"}}><svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h14a2 2 0 012 2z"/></svg>{unreadListingSet.has(l.id)?<span style={{position:"absolute",top:-3,right:-3,width:9,height:9,borderRadius:"50%",background:"#ef4444",border:"1.5px solid #fff"}}/>:null}</div>
              <div className="aicon" title="View on public site" onClick={e=>{e.stopPropagation();const u="../website/affinity_listing.html?id="+encodeURIComponent(l.id);try{const w=(window.parent&&window.parent!==window)?window.parent:window;const a=w.document.createElement("a");a.href=u;a.target="_blank";a.rel="noopener";w.document.body.appendChild(a);a.click();a.remove();}catch(err){window.open(u,"_blank");}}}><svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg></div>
            </div></td>
          </tr>;
        })}
      </tbody>
    </table>
  {totalPgs>1&&<div style={{display:"flex",alignItems:"center",justifyContent:"center",gap:6,padding:"12px 16px"}}>
    <button className="pbtn" disabled={page===1} onClick={()=>setPage(p=>p-1)}><Ic name="ChevronLeft" size={12}/></button>
    {Array.from({length:totalPgs},(_,i)=>i+1).map(p=><button key={p} className={"pbtn"+(p===page?" on":"")} onClick={()=>setPage(p)}>{p}</button>)}
    <button className="pbtn" disabled={page===totalPgs} onClick={()=>setPage(p=>p+1)}><Ic name="ChevronRight" size={12}/></button>
  </div>}
  </div>
</div>
)}
{selListing&&<ListingDetailOverlay listing={selListing} imgIdx={selListingIdx} onClose={()=>setSelListing(null)} contact={contact} onLogActivity={onLogActivity} selected={sel.has(selListing.id)} onToggleSelect={()=>setSel(p=>{const n=new Set(p);if(n.has(selListing.id))n.delete(selListing.id);else n.add(selListing.id);return n;})}/>}
{/* Chat panel rendering moved to App level (see app.jsx). The message
    icons in this tab call window.__velocityChat.open() which sets the
    panel's app-level state. The panel survives navigation now. */}
{suggestOpen&&<SuggestListingsPane contact={contact} selectedListings={selectedListings} onRemove={id=>setSel(p=>{const n=new Set(p);n.delete(id);return n;})} onAdd={addSel} onClose={()=>setSuggestOpen(false)}/>}
{emailOpen&&<EmailMarketingPane contact={contact} selectedListings={selectedListings} onRemove={id=>setSel(p=>{const n=new Set(p);n.delete(id);return n;})} onAdd={addSel} onClose={()=>setEmailOpen(false)}/>}
{printOpen&&<PrintMarketingPane contact={contact} selectedListings={selectedListings} onRemove={id=>setSel(p=>{const n=new Set(p);n.delete(id);return n;})} onAdd={addSel} onClose={()=>setPrintOpen(false)}/>}
{tourOpen&&<TourPane contact={contact} selectedListings={selectedListings} onRemove={id=>setSel(p=>{const n=new Set(p);n.delete(id);return n;})} onAdd={addSel} onClose={()=>setTourOpen(false)} onLogActivity={onLogActivity} apiByListingId={apiByListingId} portfolioAccount={portfolioAccount} setPflioMap={setPflioMap} reloadListings={reloadListings} where="PortfolioTab" onSaved={()=>{clearSel();}}/>}
{selectedCount>0&&<ListingsBulkBar count={selectedCount} onClear={()=>{clearSel();setSuggestOpen(false);setEmailOpen(false);setPrintOpen(false);setTourOpen(false);}} onAction={key=>{setSuggestOpen(key==="suggest");setEmailOpen(key==="email");setPrintOpen(key==="print");setTourOpen(key==="tour");}}/>}
{actModal&&actModal.action==="email"&&<EmailComposer contact={actModal.contact} onClose={()=>setActModal(null)} onLog={()=>setActModal(null)}/>}
{actModal&&actModal.action!=="email"&&<ActivityModalShared contact={actModal.contact} action={actModal.action} onClose={()=>setActModal(null)} onLog={()=>setActModal(null)}/>}
</div>;}

Object.assign(window,{PflioBadge,LstFilter,ListingsTab,PortfolioTab,ListingChatPanel,ChatBubble});

// ── Module exports (appended for the Vite port; see header) ──────────────
export { ListingsTab, PortfolioTab, PflioBadge, LstFilter, ListingChatPanel, ChatBubble };
