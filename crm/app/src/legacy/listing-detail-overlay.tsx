// @ts-nocheck
/* eslint-disable */
// Verbatim port of crm/js/listing-detail-overlay.jsx — opened when a listing
// row/card is clicked in ListingsTab. Only this import header + the export at
// the bottom differ from the original.
import React from 'react';
import { Ic } from '../components/Ic';
import EmailComposer from '../components/modals/EmailComposer';
import ActivityModalShared from '../components/modals/ActivityModal';
import { TXT } from '../lib/constants';
import { QUICK_ACTS } from '../lib/listings-constants';
const{useEffect:_ldUseEffect,useState:_ldUseState,useRef:_ldUseRef}=React;
const LARGE_LISTING_IMGS=["https://images.pexels.com/photos/1396122/pexels-photo-1396122.jpeg?auto=compress&cs=tinysrgb&w=400&h=300&fit=crop","https://images.pexels.com/photos/106399/pexels-photo-106399.jpeg?auto=compress&cs=tinysrgb&w=400&h=300&fit=crop","https://images.pexels.com/photos/323780/pexels-photo-323780.jpeg?auto=compress&cs=tinysrgb&w=400&h=300&fit=crop","https://images.pexels.com/photos/259580/pexels-photo-259580.jpeg?auto=compress&cs=tinysrgb&w=400&h=300&fit=crop","https://images.pexels.com/photos/280229/pexels-photo-280229.jpeg?auto=compress&cs=tinysrgb&w=400&h=300&fit=crop","https://images.pexels.com/photos/1029599/pexels-photo-1029599.jpeg?auto=compress&cs=tinysrgb&w=400&h=300&fit=crop","https://images.pexels.com/photos/276724/pexels-photo-276724.jpeg?auto=compress&cs=tinysrgb&w=400&h=300&fit=crop","https://images.pexels.com/photos/186077/pexels-photo-186077.jpeg?auto=compress&cs=tinysrgb&w=400&h=300&fit=crop","https://images.pexels.com/photos/1571460/pexels-photo-1571460.jpeg?auto=compress&cs=tinysrgb&w=400&h=300&fit=crop","https://images.pexels.com/photos/2844556/pexels-photo-2844556.jpeg?auto=compress&cs=tinysrgb&w=400&h=300&fit=crop","https://images.pexels.com/photos/1643383/pexels-photo-1643383.jpeg?auto=compress&cs=tinysrgb&w=400&h=300&fit=crop","https://images.pexels.com/photos/2119713/pexels-photo-2119713.jpeg?auto=compress&cs=tinysrgb&w=400&h=300&fit=crop","https://images.pexels.com/photos/439391/pexels-photo-439391.jpeg?auto=compress&cs=tinysrgb&w=400&h=300&fit=crop","https://images.pexels.com/photos/1029604/pexels-photo-1029604.jpeg?auto=compress&cs=tinysrgb&w=400&h=300&fit=crop","https://images.pexels.com/photos/2506990/pexels-photo-2506990.jpeg?auto=compress&cs=tinysrgb&w=400&h=300&fit=crop"];

function ListingDetailOverlay({listing,imgIdx,onClose,contact,onLogActivity,selected,onToggleSelect}){
const[actMenu,setActMenu]=_ldUseState(false);
const[localChecked,setLocalChecked]=_ldUseState(false);
const checked=onToggleSelect?!!selected:localChecked;
const toggleChecked=()=>{if(onToggleSelect)onToggleSelect();else setLocalChecked(v=>!v);};
const[actModal,setActModal]=_ldUseState(null);
_ldUseEffect(()=>{const fn=e=>{if(e.key==="Escape"){if(actModal)return;if(actMenu)setActMenu(false);else onClose();}};document.addEventListener("keydown",fn);return()=>document.removeEventListener("keydown",fn);},[actMenu,actModal]);

const price=listing.price;const sqft=listing.sqft;
const pricePerSqft=Math.round(price/sqft);
const monthlyFees=Math.round(price*0.0007);
const monthlyTaxes=Math.round(price*0.0004);
const annualTaxes=monthlyTaxes*12;
const acres=Math.max(1,Math.floor(sqft/4000));
const fullBaths=listing.baths;
const partialBaths=Math.max(0,Math.floor(listing.baths/2)-1);
const seed=(listing.id||"xx").charCodeAt(0);
const yearBuilt=2004+(seed%16);
const daysPosted=20+(seed%55);
const listingId="AHC"+(listing.id||"xxxxx").slice(0,5).toUpperCase();
const schoolDist="School District "+(1+(seed%9));
const imgUrl=LARGE_LISTING_IMGS[(imgIdx||0)%LARGE_LISTING_IMGS.length];
const fmtP=p=>"$"+p.toLocaleString();
const seed2=((listing.id||"yy").charCodeAt(1)||50);
const dt2=String(1+(seed2%12)).padStart(2,"0")+"-"+String(1+(seed2%28)).padStart(2,"0")+"-24";
const desc="A Home by the Sea. Experience the magic of Mediterranean Revival architecture in one of Coconut Grove\u2019s most exclusive enclaves. Timeless elegance & unparalleled craftsmanship, \u201CVilla Serenita\u201D delivers an unrivaled South Florida lifestyle. Designed by DeGarmo in 1929, restored by Portuondo-Perotti & re-envisioned by AD100 Bunny Williams in 2023, this Grand Dame of the Golden Age stands unrivaled as a testament to Miami\u2019s rich architectural heritage. Highlighted by films & national publications in which it has been featured over the years. The lush grounds overlooking the sparkling waters of Biscayne Bay were completed by award-winning SMI Landscape Architects\u2014perfect for hosting lavish gatherings & unforgettable soir\u00E9es, this A Home by the Sea. Experience the magic of";
const amenities=["Terrace","Doorman","Elevator","Terrace","Fireplace","Tennis Court","Tennis Court","Gated Entry","Garage","Central A/C","Ocean View","Doorman"];

const CARD={background:"#fff",borderRadius:10,border:"1px solid #d5d9e2",overflow:"hidden",boxShadow:"0 1px 3px rgba(0,0,0,.04)"};
const HDR_BAR={display:"flex",alignItems:"center",padding:"6px 16px",background:"#eef1f6",minHeight:42,boxSizing:"border-box",borderBottom:"1px solid #d5d9e2",borderRadius:"9px 9px 0 0"};
const HDR_LBL={fontSize:11,fontWeight:600,color:"#94a3b8",textTransform:"uppercase",letterSpacing:".5px"};
const SHdr=({t,ic})=><div style={{...HDR_BAR,gap:6}}>{ic&&<Ic name={ic} size={14} style={{color:"#94a3b8"}}/>}<span style={HDR_LBL}>{t}</span></div>;
const Row=({label,value,idx,last})=><div style={{display:"flex",alignItems:"center",padding:"0 16px",minHeight:42,background:idx%2?"#f9fafb":"#fff",borderBottom:last?"none":"1px solid #e5e7eb"}}><span style={{fontSize:10,fontWeight:600,color:"#94a3b8",textTransform:"uppercase",letterSpacing:".4px",width:110,flexShrink:0}}>{label}</span><span style={{fontSize:13,color:"#64748b",flex:1,minWidth:0,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{value}</span></div>;
const HActBtn=({label,ic,active,onClick})=>{const[show,setShow]=_ldUseState(false);const eT=_ldUseRef(null);const hT=_ldUseRef(null);const onE=e=>{clearTimeout(hT.current);eT.current=setTimeout(()=>{setShow(true);hT.current=setTimeout(()=>setShow(false),2200);},250);const b=e.currentTarget.querySelector('.l-abtn');if(b&&!active){b.style.background="rgba(255,255,255,.22)";b.style.color="#fff";}};const onL=e=>{clearTimeout(eT.current);clearTimeout(hT.current);setShow(false);const b=e.currentTarget.querySelector('.l-abtn');if(b&&!active){b.style.background="rgba(255,255,255,.10)";b.style.color="rgba(255,255,255,.6)";}};return<div style={{position:"relative"}} onMouseEnter={onE} onMouseLeave={onL}><span style={{position:"absolute",bottom:"100%",left:"50%",transform:"translateX(-50%)",fontSize:9,fontWeight:600,color:"rgba(255,255,255,.45)",letterSpacing:".3px",lineHeight:1,marginBottom:6,opacity:show?1:0,transition:"opacity .15s",pointerEvents:"none",whiteSpace:"nowrap",textTransform:"uppercase"}}>{label}</span><div className="l-abtn" onClick={onClick} style={{width:30,height:30,borderRadius:6,background:active?"#fff":"rgba(255,255,255,.10)",border:"1px solid rgba(255,255,255,.15)",display:"flex",alignItems:"center",justifyContent:"center",cursor:"pointer",color:active?"#374766":"rgba(255,255,255,.6)",transition:"all .15s"}}><Ic name={ic} size={14}/></div></div>;};
const TBtn=({ic,tt})=><HActBtn label={tt} ic={ic}/>;
const ABtn=({ic,label})=><button style={{display:"inline-flex",alignItems:"center",gap:7,padding:"7px 16px",background:"rgba(255,255,255,.14)",border:"1px solid rgba(255,255,255,.2)",borderRadius:4,color:"#fff",fontSize:11.5,fontWeight:600,cursor:"pointer",letterSpacing:".2px",whiteSpace:"nowrap"}} onMouseEnter={e=>e.currentTarget.style.background="rgba(255,255,255,.24)"} onMouseLeave={e=>e.currentTarget.style.background="rgba(255,255,255,.14)"}><Ic name={ic} size={12}/>{label}</button>;
const StatBox=({label,value,color,icon,centered,tooltip})=>{const[hov,setHov]=_ldUseState(false);return<div style={{position:"relative",flexShrink:0,width:120}}><span style={{position:"absolute",bottom:"100%",left:0,right:0,textAlign:centered?"center":"left",fontSize:9,fontWeight:600,color:"rgba(255,255,255,.45)",textTransform:"uppercase",letterSpacing:".4px",lineHeight:1,marginBottom:8,opacity:hov?1:0,transition:"opacity .15s",pointerEvents:"none",paddingLeft:centered?0:10}}>{label}</span><div title={tooltip||label} onMouseEnter={()=>setHov(true)} onMouseLeave={()=>setHov(false)} style={{display:"flex",alignItems:"center",gap:6,height:34,boxSizing:"border-box",padding:"0 10px",background:"#1a2029",border:"1px solid #354560",borderRadius:6,justifyContent:centered?"center":"flex-start",cursor:"pointer"}}>{color&&<span style={{width:9,height:9,borderRadius:1,background:color,flexShrink:0,marginTop:-1}}/>}{icon&&<span style={{display:"inline-flex",alignItems:"center",color:"rgba(255,255,255,.7)",fontSize:0}}>{icon}</span>}<span style={{fontSize:11,fontWeight:600,color:"#fff",whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis",flex:centered?undefined:1,marginTop:-1}}>{value}</span></div></div>;};

return<div style={{position:"fixed",inset:0,background:"#fff",zIndex:400,display:"flex",flexDirection:"column"}} onClick={()=>{if(actMenu)setActMenu(false);}}>
<div style={{flex:1,display:"flex",flexDirection:"column",minHeight:0}} onClick={e=>e.stopPropagation()}>

  {/* ── Hero (gradient + stat boxes, matches contact detail) ── */}
  <div style={{background:"#354560",flexShrink:0}}><div style={{background:"linear-gradient(to bottom, #1a2029, #354560)",padding:"25px 22px",boxShadow:"inset 0 1px 0 rgba(255,255,255,.08)"}}>
    <div style={{display:"flex",alignItems:"center",width:"100%",gap:16}}>
      <div style={{display:"flex",alignItems:"center",gap:12,flex:1,minWidth:0}}>
        <div style={{minWidth:0}}>
          <div style={{fontSize:18,fontWeight:700,color:"#fff",lineHeight:1.2,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>{listing.addr}</div>
          <div style={{fontSize:12,fontWeight:500,color:"rgba(255,255,255,.55)",marginTop:1}}>{listing.city}</div>
        </div>
      </div>
      <div style={{display:"flex",alignItems:"flex-end",gap:8,flexShrink:0}}>
        <StatBox label="Status" value="New Listing" icon={<Ic name="Home" size={12}/>} tooltip="Listing status"/>
        {listing.laDt&&<StatBox label="Last Active" value={listing.laDt} icon={<Ic name="Calendar" size={12}/>} centered tooltip="Last active date"/>}
        <StatBox label="Call" value={dt2} icon={<Ic name="Phone" size={12}/>} centered tooltip="Call listing agent"/>
        <StatBox label="Website" value="Website" icon={<Ic name="Plus" size={12}/>} centered tooltip="Open listing website"/>
      </div>
      <div style={{display:"flex",alignItems:"center",gap:6,flex:1,justifyContent:"flex-end"}}>
        <TBtn ic="ThumbsUp" tt="Like"/>
        <HActBtn label="Select" ic={checked?"CheckSquare":"Square"} active={checked} onClick={toggleChecked}/>
        <div style={{position:"relative"}}>
          <HActBtn label="Actions" ic={actMenu?"X":"Activity"} active={actMenu} onClick={()=>setActMenu(v=>!v)}/>
          {actMenu&&<div style={{position:"absolute",top:"calc(100% + 4px)",right:0,background:"#fff",borderRadius:10,boxShadow:"0 12px 32px rgba(0,0,0,.15), 0 0 0 1px rgba(90,82,224,.08)",filter:"drop-shadow(0 6px 10px rgba(0,0,0,.18))",zIndex:200,width:130,overflow:"hidden"}} onClick={e=>e.stopPropagation()}>
            <div style={{background:"#5a52e0",padding:"10px 14px",display:"flex",alignItems:"center",gap:8,flexShrink:0}}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>
              <span style={{fontSize:11,fontWeight:700,color:"#fff",letterSpacing:".3px",textTransform:"uppercase"}}>Actions</span>
            </div>
            <div style={{padding:0}}>
              {QUICK_ACTS.map((a,idx)=><React.Fragment key={a.key}><div style={{display:"flex",alignItems:"center",gap:8,padding:"10px 14px",cursor:"pointer",fontSize:12,fontWeight:400,color:"#1e293b",transition:"all .15s"}} onMouseEnter={e=>{e.currentTarget.style.background="#f5f3ff";e.currentTarget.style.fontWeight="600";}} onMouseLeave={e=>{e.currentTarget.style.background="";e.currentTarget.style.fontWeight="400";}} onClick={()=>{setActMenu(false);if(contact)setActModal({contact,action:a.key});}}>{a.icon()}{a.label}</div>{idx<QUICK_ACTS.length-1&&<div style={{height:1,background:"#e8eaef"}}/>}</React.Fragment>)}
            </div>
          </div>}
        </div>
        <TBtn ic="Eye" tt="Preview"/>
        <div onClick={onClose} style={{width:30,height:30,borderRadius:5,display:"flex",alignItems:"center",justifyContent:"center",cursor:"pointer",color:"rgba(255,255,255,.7)",marginLeft:4}} onMouseEnter={e=>e.currentTarget.style.color="#fff"} onMouseLeave={e=>e.currentTarget.style.color="rgba(255,255,255,.7)"}><Ic name="X" size={18}/></div>
      </div>
    </div>
  </div></div>

  {/* ── Content: 3-col cards with spacing ── */}
  <div style={{flex:1,overflow:"auto",minHeight:0,padding:24}}>
    <div style={{display:"grid",gridTemplateColumns:"repeat(4,minmax(0,1fr))",gap:24}}>

      <div style={{...CARD,overflow:"hidden",background:"#e2e8f0",position:"relative",minHeight:280}}>
        <img src={imgUrl} alt="" style={{position:"absolute",inset:0,width:"100%",height:"100%",objectFit:"cover",display:"block"}}/>
      </div>

      <div style={CARD}>
        <SHdr t="Size" ic="Home"/>
        <Row idx={0} label="Bedrooms" value={listing.beds}/>
        <Row idx={1} label="Bathrooms" value={fullBaths}/>
        <Row idx={2} label="Full Baths" value={fullBaths}/>
        <Row idx={3} label="Partial Baths" value={partialBaths}/>
        <Row idx={4} label="Square Feet" value={sqft.toLocaleString()}/>
        <Row idx={5} label="Acres" value={acres} last/>
      </div>

      <div style={CARD}>
        <SHdr t="Financial" ic="DollarSign"/>
        <Row idx={0} label="Price" value={fmtP(price)}/>
        <Row idx={1} label="Price / Sq Ft" value={fmtP(pricePerSqft)}/>
        <Row idx={2} label="Monthly Fees" value={fmtP(monthlyFees)}/>
        <Row idx={3} label="Monthly Taxes" value={fmtP(monthlyTaxes)}/>
        <Row idx={4} label="Annual Taxes" value={fmtP(annualTaxes)}/>
        <Row idx={5} label="Acres" value={acres} last/>
      </div>

      <div style={CARD}>
        <SHdr t="Details" ic="Tag"/>
        <Row idx={0} label="Type" value={listing.type}/>
        <Row idx={1} label="Schools" value={schoolDist}/>
        <Row idx={2} label="Year Built" value={yearBuilt}/>
        <Row idx={3} label="Listing ID" value={listingId}/>
        <Row idx={4} label="Days Posted" value={daysPosted}/>
        <Row idx={5} label="Acres" value={acres} last/>
      </div>

      <div style={CARD}>
        <SHdr t="Douglas Elliman" ic="Users"/>
        {["Nick Antonio","Mary Anderson","Joe Robertson","Sophie Nichols","David Chen"].map((a,i,arr)=><div key={i} style={{padding:"0 16px",minHeight:42,display:"flex",alignItems:"center",background:i%2?"#f9fafb":"#fff",borderBottom:i<arr.length-1?"1px solid #e5e7eb":"none",fontSize:13,color:"#64748b"}}>{a}</div>)}
      </div>

      <div style={{gridColumn:"span 2",...CARD}}>
        <SHdr t="Description" ic="List"/>
        <div style={{padding:"14px 16px",fontSize:12.5,color:TXT,lineHeight:1.7}}>{desc}</div>
      </div>

      <div style={CARD}>
        <SHdr t="Amenities" ic="Sparkles"/>
        <div style={{padding:"14px 16px",display:"grid",gridTemplateColumns:"1fr 1fr",gap:"10px 12px"}}>
          {amenities.map((a,i)=><div key={i} style={{display:"flex",alignItems:"center",gap:7,fontSize:12.5,color:TXT}}>
            <div style={{width:7,height:7,borderRadius:"50%",background:"var(--primary)",flexShrink:0}}/>{a}
          </div>)}
        </div>
      </div>

    </div>
  </div>

</div>
{actModal&&actModal.action==="email"&&<EmailComposer contact={actModal.contact} onClose={()=>setActModal(null)} onLog={act=>{if(onLogActivity)onLogActivity(act);setActModal(null);}}/>}
{actModal&&actModal.action!=="email"&&<ActivityModalShared contact={actModal.contact} action={actModal.action} onClose={()=>setActModal(null)} onLog={act=>{if(onLogActivity)onLogActivity(act);setActModal(null);}}/>}
</div>;}

Object.assign(window,{ListingDetailOverlay});

// ── Module export (appended for the Vite port) ───────────────────────────
export default ListingDetailOverlay;
export { ListingDetailOverlay };
