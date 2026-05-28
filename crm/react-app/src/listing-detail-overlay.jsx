// @ts-nocheck
import React, { useEffect as _ldUseEffect, useState as _ldUseState, useRef as _ldUseRef } from 'react';
import { TXT } from './data.js';
import { Ic } from './icons.jsx';

const LARGE_LISTING_IMGS=["https://images.unsplash.com/photo-1564013799919-ab600027ffc6?w=1200","https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?w=1200","https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?w=1200","https://images.unsplash.com/photo-1600585154340-be6161a56a0c?w=1200","https://images.unsplash.com/photo-1512917774080-9991f1c4c750?w=1200","https://images.unsplash.com/photo-1580587771525-78b9dba3b914?w=1200","https://images.unsplash.com/photo-1570129477492-45c003edd2be?w=1200","https://images.unsplash.com/photo-1560448204-e02f11c3d0e2?w=1200"];

function HActBtn({label,icon,onClick}){const[show,setShow]=_ldUseState(false);const enterT=_ldUseRef(null);const hideT=_ldUseRef(null);const onEnter=e=>{clearTimeout(hideT.current);enterT.current=setTimeout(()=>{setShow(true);hideT.current=setTimeout(()=>setShow(false),2200);},550);e.currentTarget.querySelector('.abtn').style.background="rgba(255,255,255,.22)";e.currentTarget.querySelector('.abtn').style.color="#fff";};const onLeave=e=>{clearTimeout(enterT.current);clearTimeout(hideT.current);setShow(false);e.currentTarget.querySelector('.abtn').style.background="rgba(255,255,255,.10)";e.currentTarget.querySelector('.abtn').style.color="rgba(255,255,255,.6)";};return<div style={{position:"relative"}} onMouseEnter={onEnter} onMouseLeave={onLeave}><span className="abtn-lbl" style={{position:"absolute",bottom:"100%",left:"50%",transform:"translateX(-50%)",fontSize:9,fontWeight:600,color:"rgba(255,255,255,.45)",letterSpacing:".3px",lineHeight:1,marginBottom:6,opacity:show?1:0,transition:"opacity .15s",pointerEvents:"none",whiteSpace:"nowrap"}}>{label}</span><div className="abtn" style={{width:30,height:30,borderRadius:6,background:"rgba(255,255,255,.10)",border:"1px solid rgba(255,255,255,.15)",display:"flex",alignItems:"center",justifyContent:"center",cursor:"pointer",color:"rgba(255,255,255,.6)",transition:"all .15s"}} onClick={onClick}>{icon}</div></div>;}

function TBtn({label,active,onClick}){return<button onClick={onClick} style={{height:26,padding:"0 10px",borderRadius:4,border:"1px solid rgba(255,255,255,"+(active?".35":".12")+")",background:active?"rgba(255,255,255,.15)":"transparent",color:active?"#fff":"rgba(255,255,255,.55)",fontSize:11,fontWeight:active?600:400,cursor:"pointer",letterSpacing:".3px",fontFamily:"'Open Sans',sans-serif",transition:"all .15s"}}>{label}</button>;}

function ABtn({icon,tip,onClick,active}){const[hov,setHov]=_ldUseState(false);return<div title={tip} onClick={onClick} onMouseEnter={()=>setHov(true)} onMouseLeave={()=>setHov(false)} style={{width:28,height:28,borderRadius:5,border:"1px solid rgba(255,255,255,"+(active||hov?".25":".1")+")",background:active?"rgba(255,255,255,.18)":(hov?"rgba(255,255,255,.1)":"transparent"),display:"flex",alignItems:"center",justifyContent:"center",cursor:"pointer",color:active||hov?"#fff":"rgba(255,255,255,.5)",transition:"all .15s"}}>{icon}</div>;}

function StatBox({label,value,sub}){return<div style={{background:"rgba(255,255,255,.07)",border:"1px solid rgba(255,255,255,.1)",borderRadius:8,padding:"10px 14px",minWidth:90}}><div style={{fontSize:10,fontWeight:600,color:"rgba(255,255,255,.45)",letterSpacing:".5px",textTransform:"uppercase",marginBottom:3}}>{label}</div><div style={{fontSize:16,fontWeight:700,color:"#fff",lineHeight:1}}>{value}</div>{sub&&<div style={{fontSize:10,color:"rgba(255,255,255,.45)",marginTop:2}}>{sub}</div>}</div>;}

function ListingDetailOverlay({listing,onClose,onLogActivity,contact}){
const[imgIdx,setImgIdx]=_ldUseState(0);
const[view,setView]=_ldUseState("photos");
const imgs=LARGE_LISTING_IMGS;
const prev=()=>setImgIdx(i=>(i-1+imgs.length)%imgs.length);
const next=()=>setImgIdx(i=>(i+1)%imgs.length);
_ldUseEffect(()=>{
  const h=e=>{if(e.key==="Escape")onClose&&onClose();if(e.key==="ArrowLeft")prev();if(e.key==="ArrowRight")next();};
  document.addEventListener("keydown",h);return()=>document.removeEventListener("keydown",h);
},[]);
if(!listing)return null;
const price=listing.price?("$"+listing.price.toLocaleString()):"";
const addr=listing.addr||listing.address||"";
const beds=listing.beds||listing.bed||"";
const baths=listing.baths||listing.bath||"";
const sqft=listing.sqft||listing.size||"";
return<div style={{position:"fixed",inset:0,zIndex:500,background:"rgba(15,23,32,.88)",display:"flex",alignItems:"center",justifyContent:"center",padding:24}} onClick={onClose}>
<div style={{position:"relative",width:"100%",maxWidth:960,maxHeight:"90vh",borderRadius:14,overflow:"hidden",background:"#1a2029",boxShadow:"0 24px 80px rgba(0,0,0,.6)",display:"flex",flexDirection:"column"}} onClick={e=>e.stopPropagation()}>
<div style={{position:"relative",flexShrink:0}}>
  <img src={imgs[imgIdx]} alt={addr} style={{width:"100%",height:380,objectFit:"cover",display:"block"}}/>
  <div style={{position:"absolute",inset:0,background:"linear-gradient(to bottom,transparent 40%,rgba(0,0,0,.75))"}}/>
  <div style={{position:"absolute",top:12,right:12,display:"flex",gap:6}}>
    <ABtn icon={<Ic name="X" size={14}/>} tip="Close" onClick={onClose}/>
  </div>
  {imgs.length>1&&<>
    <div onClick={prev} style={{position:"absolute",left:12,top:"50%",transform:"translateY(-50%)",width:32,height:32,borderRadius:6,background:"rgba(0,0,0,.4)",border:"1px solid rgba(255,255,255,.15)",display:"flex",alignItems:"center",justifyContent:"center",cursor:"pointer",color:"#fff"}}><Ic name="ChevronLeft" size={16}/></div>
    <div onClick={next} style={{position:"absolute",right:12,top:"50%",transform:"translateY(-50%)",width:32,height:32,borderRadius:6,background:"rgba(0,0,0,.4)",border:"1px solid rgba(255,255,255,.15)",display:"flex",alignItems:"center",justifyContent:"center",cursor:"pointer",color:"#fff"}}><Ic name="ChevronRight" size={16}/></div>
    <div style={{position:"absolute",bottom:12,left:"50%",transform:"translateX(-50%)",display:"flex",gap:4}}>{imgs.map((_,i)=><div key={i} onClick={()=>setImgIdx(i)} style={{width:i===imgIdx?20:6,height:6,borderRadius:3,background:i===imgIdx?"#fff":"rgba(255,255,255,.4)",transition:"all .2s",cursor:"pointer"}}/>)}</div>
  </>}
  <div style={{position:"absolute",bottom:16,left:20}}>
    <div style={{fontSize:22,fontWeight:700,color:"#fff",lineHeight:1.2}}>{price}</div>
    <div style={{fontSize:13,color:"rgba(255,255,255,.75)",marginTop:2}}>{addr}</div>
  </div>
</div>
<div style={{padding:"16px 20px",display:"flex",gap:8,alignItems:"center",borderBottom:"1px solid rgba(255,255,255,.08)",flexShrink:0}}>
  {[["photos","Photos"],["details","Details"],["map","Map"]].map(([k,l])=><TBtn key={k} label={l} active={view===k} onClick={()=>setView(k)}/>)}
  <div style={{flex:1}}/>
  {[["Call","Call",[14]],["Email","Email",[14]],["Tour","Tour",[14]]].map(([key,lbl])=><HActBtn key={key} label={lbl} onClick={()=>onLogActivity&&onLogActivity({contact,action:key.toLowerCase()})} icon={<Ic name={key==="Call"?"Phone":key==="Email"?"Mail":"Map"} size={14}/>}/>)}
</div>
<div style={{flex:1,overflow:"auto",padding:"20px 20px 24px"}}>
  {view==="photos"&&<div style={{display:"grid",gridTemplateColumns:"repeat(auto-fill,minmax(180px,1fr))",gap:8}}>{imgs.map((src,i)=><img key={i} src={src} alt="" onClick={()=>setImgIdx(i)} style={{width:"100%",height:130,objectFit:"cover",borderRadius:6,cursor:"pointer",border:i===imgIdx?"2px solid #5a52e0":"2px solid transparent",transition:"border-color .15s"}}/> )}</div>}
  {view==="details"&&<div style={{display:"flex",gap:12,flexWrap:"wrap"}}>
    {beds&&<StatBox label="Bedrooms" value={beds}/>}
    {baths&&<StatBox label="Bathrooms" value={baths}/>}
    {sqft&&<StatBox label="Sq Ft" value={sqft?.toLocaleString?.()??sqft}/>}
    {listing.type&&<StatBox label="Type" value={listing.type}/>}
    {listing.status&&<StatBox label="Status" value={listing.status}/>}
  </div>}
  {view==="map"&&<div style={{height:260,background:"rgba(255,255,255,.05)",borderRadius:8,display:"flex",alignItems:"center",justifyContent:"center",color:"rgba(255,255,255,.35)",fontSize:13}}>Map view — Google Maps loads here</div>}
</div>
</div>
</div>;}

Object.assign(window,{ListingDetailOverlay});
export default ListingDetailOverlay;
