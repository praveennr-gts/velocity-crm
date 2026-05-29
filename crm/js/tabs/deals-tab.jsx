const{useState,useEffect,useCallback}=React;

function dealToApi(form,contactId){
  const parsePrice=s=>parseFloat((s||"").replace(/[^0-9.]/g,""))||null;
  const stageMap={"Active":"Active","Pending":"Under Contract","Sold":"Closed Won","Cancelled":"Closed Lost","Withdrawn":"Closed Lost"};
  const title=[form.buildingName,form.address,form.unit].filter(Boolean).join(", ")||"New Deal";
  let closeDate=null;
  if(form.soldDate){const m=form.soldDate.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{2,4})$/);if(m){const yr=m[3].length===2?"20"+m[3]:m[3];closeDate=yr+"-"+m[1].padStart(2,"0")+"-"+m[2].padStart(2,"0");}}
  const notesData={...form};delete notesData.photo;
  return{contactId:contactId||null,title,value:parsePrice(form.soldPrice),stage:stageMap[form.status]||"Prospect",closeDate,notes:JSON.stringify(notesData)};
}

function dealFromApi(d){
  let extra={};try{extra=JSON.parse(d.notes||"{}");}catch{}
  return{
    id:d.id,title:d.title,value:d.value,stage:d.stage,closeDate:d.closeDate,
    address:extra.address||"",img:0,docs:[],
    listing:[
      ["Sold Price",d.value?"$"+Number(d.value).toLocaleString():"—"],
      ["Listed Price",extra.listedPrice||"—"],
      ["Property Type",extra.propertyType||"—"],
      ["Bedrooms",extra.beds||"—"],
      ["Bathrooms",extra.baths||"—"],
      ["Square Feet",extra.sqft||"—"],
    ],
    transaction:[
      ["Sold Date",extra.soldDate||"—"],
      ["Listed Date",extra.listedDate||"—"],
      ["Type",extra.type||"—"],
      ["Status",d.stage],
      ["Total Commission",extra.totalCommission||"—"],
      ["My Commission",extra.myCommission||"—"],
    ],
    representation:[
      ["Buyer",extra.buyer||"—"],
      ["Buyer Broker",extra.buyerBroker||"—"],
      ["Buyer Agent",extra.buyerAgent||"—"],
      ["Seller",extra.seller||"—"],
      ["Seller Broker",extra.sellerBroker||"—"],
      ["Seller Agent",extra.sellerAgent||"—"],
    ],
  };
}

// ── Add Deal modal ──────────────────────────────────────────
// Mirrors the New Contact modal: indigo header, light classification bar, body
// of bordered cards with uppercase grey card headers, alternating-row inputs
// (label-on-left, value-on-right, ~42px row height), centered Save in footer.
function DealModal({onClose,onSave}){
  const BC="#5a52e0";
  const HC="#94a3b8";
  const W="#fff", A="#f9fafb";
  const CARD_WRAP_M={background:"#fff",borderRadius:10,border:"1px solid #d5d9e2",overflow:"visible",boxShadow:"0 1px 3px rgba(0,0,0,.04)"};
  const HDR_BAR_M={display:"flex",alignItems:"center",padding:"6px 16px",background:"#eef1f6",minHeight:42,boxSizing:"border-box",borderBottom:"1px solid #d5d9e2",borderRadius:"9px 9px 0 0",gap:6};
  const HDR_LBL_M={fontSize:11,fontWeight:600,color:HC,textTransform:"uppercase",letterSpacing:".5px"};
  const RW_M=(bg,last)=>({background:bg,padding:"0 16px",display:"flex",alignItems:"center",minHeight:42,borderBottom:last?"none":"1px solid #e5e7eb",borderRadius:last?"0 0 9px 9px":"0",position:"relative"});
  const LBL_M={fontSize:10,fontWeight:600,color:HC,textTransform:"uppercase",letterSpacing:".4px",width:110,flexShrink:0};
  const fieldInput={flex:1,minWidth:0,border:"none",outline:"none",background:"transparent",fontSize:13,color:"#64748b",fontFamily:"'Open Sans',sans-serif",padding:0};
  const Row=({label,value,onChange,placeholder,bg,last,children})=><div style={RW_M(bg,last)}>
    <span style={LBL_M}>{label}</span>
    {children?children:<input value={value} onChange={e=>onChange(e.target.value)} placeholder={placeholder||""} style={fieldInput}/>}
  </div>;
  // Inline row-style select — matches the look of an input row but reveals a dropdown on click.
  const RowSelect=({value,onPick,opts,placeholder})=>{
    const[open,setOpen]=useState(false);
    const ref=React.useRef(null);
    React.useEffect(()=>{const h=e=>{if(ref.current&&!ref.current.contains(e.target))setOpen(false);};document.addEventListener("mousedown",h);return()=>document.removeEventListener("mousedown",h);},[]);
    return<div ref={ref} style={{flex:1,minWidth:0,position:"relative"}}>
      <div onClick={()=>setOpen(v=>!v)} style={{display:"flex",alignItems:"center",cursor:"pointer",fontSize:13,color:value?"#64748b":"#b0b8c4"}}>
        <span style={{flex:1,minWidth:0,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{value||placeholder||"Select"}</span>
        <Ic name="ChevronDown" size={11} style={{color:"#94a3b8",flexShrink:0,marginLeft:4,transform:open?"rotate(180deg)":"none",transition:"transform .15s"}}/>
      </div>
      {open&&<div style={{position:"absolute",top:"calc(100% + 6px)",left:-12,right:-12,background:"#fff",border:"1px solid #d4d4e8",borderRadius:6,boxShadow:"0 8px 24px rgba(0,0,0,.12)",zIndex:15,overflow:"hidden"}}>
        {opts.map(o=><div key={o} onClick={()=>{onPick(o);setOpen(false);}} style={{padding:"9px 12px",fontSize:12.5,color:"#64748b",cursor:"pointer",borderBottom:"1px solid #f1f5f9"}} onMouseEnter={e=>e.currentTarget.style.background="#f5f3ff"} onMouseLeave={e=>e.currentTarget.style.background="#fff"}>{o}</div>)}
      </div>}
    </div>;
  };

  const[form,setForm]=useState({buildingName:"",address:"",unit:"",city:"",state:"",zip:"",country:"",
    soldPrice:"",listedPrice:"",propertyType:"",beds:"",baths:"",sqft:"",
    soldDate:"",listedDate:"",type:"",status:"",totalCommission:"",myCommission:"",
    buyer:"",buyerBroker:"",buyerAgent:"",seller:"",sellerBroker:"",sellerAgent:"",
    photo:null});
  const onF=(k)=>(v)=>setForm(p=>({...p,[k]:v}));
  const fileRef=React.useRef(null);
  const onFile=(e)=>{const f=e.target.files&&e.target.files[0];if(!f)return;const r=new FileReader();r.onload=()=>setForm(p=>({...p,photo:r.result}));r.readAsDataURL(f);e.target.value="";};

  // ── Listing search (acts like the contact-form classification "Add to Contact" search) ──
  const[lq,setLq]=useState("");
  const[lqFoc,setLqFoc]=useState(false);
  const lqRef=React.useRef(null);
  React.useEffect(()=>{const h=e=>{if(lqRef.current&&!lqRef.current.contains(e.target))setLqFoc(false);};document.addEventListener("mousedown",h);return()=>document.removeEventListener("mousedown",h);},[]);
  const suggestions=React.useMemo(()=>{
    const q=lq.trim().toLowerCase();
    if(!q)return[];
    return(typeof LISTING_DATA!=="undefined"?LISTING_DATA:[]).filter(l=>(`${l.addr} ${l.city}`).toLowerCase().includes(q)).slice(0,6);
  },[lq]);
  const pickListing=(l)=>{
    const cityParts=(l.city||"").split(",").map(s=>s.trim());
    const stateZip=(cityParts[1]||"").split(" ").filter(Boolean);
    setForm(p=>({...p,
      address:l.addr||p.address,
      city:cityParts[0]||p.city,
      state:stateZip[0]||p.state,
      zip:stateZip[1]||p.zip,
      listedPrice:l.price?("$"+l.price.toLocaleString()):p.listedPrice,
      propertyType:l.type||p.propertyType,
      beds:l.beds!=null?String(l.beds):p.beds,
      baths:l.baths!=null?String(l.baths):p.baths,
      sqft:l.sqft!=null?l.sqft.toLocaleString():p.sqft,
    }));
    setLq(""); setLqFoc(false);
  };

  // ── Classification chip — mirrors CfFilter ──
  const Chip=({label,icon,value,opts,onPick})=>{
    const[open,setOpen]=useState(false);
    const ref=React.useRef(null);
    React.useEffect(()=>{const h=e=>{if(ref.current&&!ref.current.contains(e.target))setOpen(false);};document.addEventListener("mousedown",h);return()=>document.removeEventListener("mousedown",h);},[]);
    return<div ref={ref} style={{position:"relative",flex:1,minWidth:0}}>
      <div onClick={()=>setOpen(v=>!v)} style={{display:"flex",alignItems:"center",gap:8,padding:"7px 11px",background:"#fff",border:"1px solid #d5d9e2",borderRadius:6,cursor:"pointer",height:34,boxSizing:"border-box",transition:"border-color .12s"}} onMouseEnter={e=>e.currentTarget.style.borderColor="#b0b8c4"} onMouseLeave={e=>e.currentTarget.style.borderColor="#d5d9e2"}>
        <Ic name={icon} size={13} style={{color:"#94a3b8",flexShrink:0}}/>
        <span style={{fontSize:12,fontWeight:500,color:value?"#475569":"#94a3b8",flex:1,minWidth:0,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{value||label}</span>
        <Ic name="ChevronDown" size={11} style={{color:"#94a3b8",flexShrink:0,transform:open?"rotate(180deg)":"none",transition:"transform .15s"}}/>
      </div>
      {open&&<div style={{position:"absolute",top:"calc(100% + 4px)",left:0,right:0,background:"#fff",border:"1px solid #d4d4e8",borderRadius:6,boxShadow:"0 8px 24px rgba(0,0,0,.12)",zIndex:10,overflow:"hidden"}}>
        {opts.map(o=><div key={o} onClick={()=>{onPick(o);setOpen(false);}} style={{padding:"9px 12px",fontSize:12.5,color:"#64748b",cursor:"pointer",borderBottom:"1px solid #f1f5f9"}} onMouseEnter={e=>e.currentTarget.style.background="#f5f3ff"} onMouseLeave={e=>e.currentTarget.style.background="#fff"}>{o}</div>)}
      </div>}
    </div>;
  };

  return<div style={{position:"fixed",inset:0,background:"rgba(0,0,0,.4)",display:"flex",alignItems:"flex-start",justifyContent:"center",zIndex:1000,padding:24,paddingTop:"max(24px, calc(50vh - 360px))"}} onClick={onClose}>
    <div style={{background:"#fff",borderRadius:12,width:"100%",maxWidth:1120,boxShadow:"0 20px 60px rgba(0,0,0,.2)",overflow:"hidden",display:"flex",flexDirection:"column",maxHeight:"calc(100vh - 32px)"}} onClick={e=>e.stopPropagation()}>

      {/* Header */}
      <div style={{background:BC,padding:"16px 18px",display:"flex",alignItems:"center",flexShrink:0}}>
        <div style={{display:"flex",alignItems:"center",gap:8}}>
          <Ic name="Handshake" size={16} style={{color:"#fff"}}/>
          <span style={{fontSize:12,fontWeight:700,color:"#fff",letterSpacing:".3px",textTransform:"uppercase"}}>New Deal</span>
        </div>
        <div style={{marginLeft:"auto",cursor:"pointer",color:"rgba(255,255,255,.85)",display:"flex",borderRadius:4,padding:2,transition:"all .15s"}} onClick={onClose} onMouseEnter={e=>{e.currentTarget.style.color="#fff";e.currentTarget.style.background="rgba(255,255,255,.15)";}} onMouseLeave={e=>{e.currentTarget.style.color="rgba(255,255,255,.85)";e.currentTarget.style.background="";}}>
          <Ic name="X" size={15}/>
        </div>
      </div>

      {/* Classification Bar — listing search only */}
      <div style={{background:"#eef1f6",borderBottom:"1px solid #dde1e8",padding:"12px 24px",flexShrink:0}}>
        <div style={{display:"flex",gap:8,alignItems:"center"}}>
          {/* Listing search — full-width search field */}
          <div ref={lqRef} style={{position:"relative",flex:1,minWidth:0}}>
            <Ic name="Search" size={13} style={{position:"absolute",left:11,top:"50%",transform:"translateY(-50%)",color:"#94a3b8",pointerEvents:"none"}}/>
            <input value={lq} onChange={e=>setLq(e.target.value)} onFocus={()=>setLqFoc(true)} placeholder="Add Listing to Deal" style={{width:"100%",height:34,boxSizing:"border-box",padding:"0 12px 0 32px",borderRadius:6,border:"1px solid #d5d9e2",fontSize:12,fontWeight:500,outline:"none",color:"#475569",background:"#fff",fontFamily:"'Open Sans',sans-serif"}}/>
            {lqFoc&&suggestions.length>0&&<div style={{position:"absolute",top:"calc(100% + 4px)",left:0,right:0,background:"#fff",border:"1px solid #d4d4e8",borderRadius:6,boxShadow:"0 8px 24px rgba(0,0,0,.12)",zIndex:20,maxHeight:280,overflow:"auto"}}>
              {suggestions.map((l,idx)=><div key={l.id} onClick={()=>pickListing(l)} style={{padding:"10px 14px",cursor:"pointer",borderTop:idx?"1px solid #f1f5f9":"none"}} onMouseEnter={e=>e.currentTarget.style.background="#f5f3ff"} onMouseLeave={e=>e.currentTarget.style.background="#fff"}>
                <div style={{fontSize:13,fontWeight:600,color:"#334155"}}>{l.addr}</div>
                <div style={{fontSize:11,color:"#94a3b8",marginTop:2}}>{l.city} · {"$"+l.price.toLocaleString()} · {l.beds} bd · {l.baths} ba</div>
              </div>)}
            </div>}
          </div>
        </div>
      </div>

      {/* Body — 3-column card grid */}
      <div style={{padding:"24px 24px 0",overflowY:"auto",flex:1,minHeight:0,background:"#fff"}}>
        <div style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:24,paddingBottom:24}}>

          {/* Address */}
          <div style={CARD_WRAP_M}>
            <div style={HDR_BAR_M}><Ic name="MapPin" size={13} style={{color:HC}}/><span style={HDR_LBL_M}>Address</span></div>
            <Row label="Building Name" value={form.buildingName} onChange={onF("buildingName")} placeholder="Building Name" bg={W}/>
            <Row label="* Address" value={form.address} onChange={onF("address")} placeholder="Street" bg={A}/>
            <Row label="Unit" value={form.unit} onChange={onF("unit")} placeholder="Unit" bg={W}/>
            <Row label="* City" value={form.city} onChange={onF("city")} placeholder="City" bg={A}/>
            <Row label="* State" value={form.state} onChange={onF("state")} placeholder="State" bg={W}/>
            <Row label="* Zip Code" value={form.zip} onChange={onF("zip")} placeholder="Zip Code" bg={A} last/>
          </div>

          {/* Listing Details */}
          <div style={CARD_WRAP_M}>
            <div style={HDR_BAR_M}><Ic name="Home" size={13} style={{color:HC}}/><span style={HDR_LBL_M}>Listing Details</span></div>
            <Row label="Sold Price" value={form.soldPrice} onChange={onF("soldPrice")} placeholder="$0" bg={W}/>
            <Row label="Listed Price" value={form.listedPrice} onChange={onF("listedPrice")} placeholder="$0" bg={A}/>
            <Row label="Property" bg={W}>
              <RowSelect value={form.propertyType} onPick={onF("propertyType")} opts={["Single Family","Condominium","Townhouse","Multi-Family","Land","Commercial"]} placeholder="Select"/>
            </Row>
            <Row label="Bedrooms" value={form.beds} onChange={onF("beds")} placeholder="0" bg={A}/>
            <Row label="Bathrooms" value={form.baths} onChange={onF("baths")} placeholder="0" bg={W}/>
            <Row label="Square Feet" value={form.sqft} onChange={onF("sqft")} placeholder="0" bg={A} last/>
          </div>

          {/* Property Photo */}
          <div style={{...CARD_WRAP_M,display:"flex",flexDirection:"column"}}>
            <div style={HDR_BAR_M}><Ic name="Image" size={13} style={{color:HC}}/><span style={HDR_LBL_M}>Property Photo</span></div>
            <input ref={fileRef} type="file" accept="image/*" style={{display:"none"}} onChange={onFile}/>
            <div onClick={()=>fileRef.current&&fileRef.current.click()} style={{borderRadius:"0 0 9px 9px",flex:1,display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",cursor:"pointer",background:form.photo?"transparent":"#f9fafb",overflow:"hidden",position:"relative"}}>
              {form.photo
                ?<img src={form.photo} alt="" style={{width:"100%",height:"100%",objectFit:"cover",position:"absolute",inset:0}}/>
                :<>
                  <span style={{fontSize:11.5,color:"#94a3b8",marginBottom:14,textAlign:"center",padding:"0 16px"}}>Drag &amp; Drop or Click + to Load Image</span>
                  <div style={{width:36,height:36,borderRadius:"50%",background:"#cbd5e1",display:"flex",alignItems:"center",justifyContent:"center",color:"#fff"}}>
                    <Ic name="Plus" size={20}/>
                  </div>
                </>
              }
            </div>
          </div>

          {/* Transaction */}
          <div style={CARD_WRAP_M}>
            <div style={HDR_BAR_M}><Ic name="DollarSign" size={13} style={{color:HC}}/><span style={HDR_LBL_M}>Transaction</span></div>
            <Row label="Sold Date" value={form.soldDate} onChange={onF("soldDate")} placeholder="MM/DD/YY" bg={W}/>
            <Row label="Listed Date" value={form.listedDate} onChange={onF("listedDate")} placeholder="MM/DD/YY" bg={A}/>
            <Row label="Type" bg={W}>
              <RowSelect value={form.type} onPick={onF("type")} opts={["Sale","Rental","Lease"]} placeholder="Select"/>
            </Row>
            <Row label="Status" bg={A}>
              <RowSelect value={form.status} onPick={onF("status")} opts={["Active","Pending","Sold","Cancelled","Withdrawn"]} placeholder="Select"/>
            </Row>
            <Row label="Total Comm." value={form.totalCommission} onChange={onF("totalCommission")} placeholder="$0" bg={W}/>
            <Row label="My Comm." value={form.myCommission} onChange={onF("myCommission")} placeholder="$0" bg={A} last/>
          </div>

          {/* Buyer */}
          <div style={CARD_WRAP_M}>
            <div style={HDR_BAR_M}><Ic name="User" size={13} style={{color:HC}}/><span style={HDR_LBL_M}>Buyer</span></div>
            <Row label="Buyer" value={form.buyer} onChange={onF("buyer")} placeholder="Name" bg={W}/>
            <Row label="Broker" value={form.buyerBroker} onChange={onF("buyerBroker")} placeholder="Brokerage" bg={A}/>
            <Row label="Agent" value={form.buyerAgent} onChange={onF("buyerAgent")} placeholder="Agent" bg={W}/>
          </div>

          {/* Seller */}
          <div style={CARD_WRAP_M}>
            <div style={HDR_BAR_M}><Ic name="Users" size={13} style={{color:HC}}/><span style={HDR_LBL_M}>Seller</span></div>
            <Row label="Seller" value={form.seller} onChange={onF("seller")} placeholder="Name" bg={W}/>
            <Row label="Broker" value={form.sellerBroker} onChange={onF("sellerBroker")} placeholder="Brokerage" bg={A}/>
            <Row label="Agent" value={form.sellerAgent} onChange={onF("sellerAgent")} placeholder="Agent" bg={W}/>
          </div>

        </div>
      </div>

      {/* Footer */}
      <div style={{borderTop:"1px solid #d4d4e8",padding:"14px 24px",display:"flex",justifyContent:"center",background:"#e6e9f0",flexShrink:0,borderRadius:"0 0 12px 12px"}}>
        <button onClick={()=>{onSave&&onSave(form);onClose();}} style={{height:34,padding:"0 28px",fontSize:11,fontWeight:600,letterSpacing:".04em",border:"1px solid #b0b8c4",borderRadius:5,background:"#f8f9fb",color:"#a0a8b8",cursor:"pointer",display:"inline-flex",alignItems:"center",justifyContent:"center",transition:"all .15s",textTransform:"uppercase"}} onMouseEnter={e=>{e.currentTarget.style.background=BC;e.currentTarget.style.color="#fff";e.currentTarget.style.borderColor=BC;}} onMouseLeave={e=>{e.currentTarget.style.background="#f8f9fb";e.currentTarget.style.color="#a0a8b8";e.currentTarget.style.borderColor="#b0b8c4";}}>Save</button>
      </div>
    </div>
  </div>;
}

function DealsTab({contact}){
const contactId=contact&&contact.id;
const DEAL_IMGS=[
  "https://images.pexels.com/photos/1396122/pexels-photo-1396122.jpeg?auto=compress&cs=tinysrgb&w=480&h=360&fit=crop",
  "https://images.pexels.com/photos/323780/pexels-photo-323780.jpeg?auto=compress&cs=tinysrgb&w=480&h=360&fit=crop",
  "https://images.pexels.com/photos/1571460/pexels-photo-1571460.jpeg?auto=compress&cs=tinysrgb&w=480&h=360&fit=crop",
];

const[deals,setDeals]=useState([]);
const[loading,setLoading]=useState(false);
const[search,setSearch]=useState("");
const[showAdd,setShowAdd]=useState(false);
const[editDeal,setEditDeal]=useState(null);

const load=useCallback(async()=>{
  if(!contactId||!window.vDotnetApi)return;
  setLoading(true);
  try{
    const rows=await window.vDotnetApi.get("/api/deals",{contactId,limit:200});
    setDeals((Array.isArray(rows)?rows:[]).map((d,i)=>({...dealFromApi(d),img:i%DEAL_IMGS.length})));
  }catch(e){console.warn("[velocity] deals load failed",e.message||e);}
  finally{setLoading(false);}
},[contactId]);

useEffect(()=>{load();},[load]);

const saveDeal=async(form)=>{
  if(!window.vDotnetApi)return;
  try{
    if(editDeal){
      const updated=await window.vDotnetApi.patch("/api/deals/"+editDeal.id,dealToApi(form,contactId));
      setDeals(p=>p.map((d,i)=>d.id===editDeal.id?{...dealFromApi(updated),img:i%DEAL_IMGS.length}:d));
    }else{
      const created=await window.vDotnetApi.post("/api/deals",dealToApi(form,contactId));
      setDeals(p=>[...p,{...dealFromApi(created),img:p.length%DEAL_IMGS.length}]);
    }
    setEditDeal(null);
  }catch(e){console.warn("[velocity] deal save failed",e.message||e);}
};

const delDeal=async(id)=>{
  setDeals(p=>p.filter(d=>d.id!==id));
  try{await window.vDotnetApi.delete("/api/deals/"+id);}
  catch(e){console.warn("[velocity] deal delete failed",e.message||e);load();}
};

const filtered=deals.filter(d=>!search||d.title.toLowerCase().includes(search.toLowerCase())||(d.address||"").toLowerCase().includes(search.toLowerCase()));

// Map a doc-strip color back to a representative file extension so the shared
// AttachmentChip (which derives its icon color from filename extension via
// fileTypeColor) renders the same accent we used in the legacy strip.
const colorToExt=(c)=>{
  if(c==="#ef4444")return"pdf";
  if(c==="#3b82f6")return"docx";
  if(c==="#16a34a")return"xlsx";
  if(c==="#8b5cf6")return"jpg";
  if(c==="#f97316")return"pptx";
  return"pdf";
};
const docToAtt=(d)=>{
  const ext=colorToExt(d.color);
  const safe=(d.name||"file").replace(/\.[^.]+$/,"");
  // Synthesize a plausible size so the tooltip from AttachmentChip reads naturally.
  const seed=(d.name||"x").split("").reduce((a,ch)=>a+ch.charCodeAt(0),0);
  const size=120000+(seed%900)*1024;
  return{name:safe+"."+ext,size,type:ext};
};
const fmtBytes=(n)=>{if(n<1024)return n+" B";if(n<1024*1024)return Math.round(n/1024)+" KB";return(n/(1024*1024)).toFixed(1)+" MB";};
const Attachments=({docs=[]})=>{
  const atts=docs.map(docToAtt);
  const N=atts.length;
  const lastRow=Math.floor(Math.max(0,N-1)/5);
  const L={fontSize:10,fontWeight:700,color:"#94a3b8",textTransform:"uppercase",letterSpacing:".5px"};
  return<div style={{padding:"14px 16px"}}>
    <div style={{display:"flex",alignItems:"baseline",justifyContent:"space-between",marginBottom:atts.length?8:0}}>
      <label style={L}>Attachments</label>
      <span style={{fontSize:11,fontWeight:500,color:"#94a3b8",cursor:"pointer",display:"inline-flex",alignItems:"center",gap:4}} onMouseEnter={e=>{e.currentTarget.style.color="#5a52e0";}} onMouseLeave={e=>{e.currentTarget.style.color="#94a3b8";}}>
        <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>
        Upload
      </span>
    </div>
    {atts.length>0&&<div style={{border:"1px solid #d4d4e8",borderRadius:6,background:"#fff",padding:0,display:"grid",gridTemplateColumns:"repeat(5,1fr)",gridAutoRows:"36px",overflow:"hidden"}}>
      {atts.map((a,i)=><AttachmentChip key={i} att={a} idx={i} lastRow={lastRow} fmtBytes={fmtBytes} onRemove={()=>{}} cols={5}/>)}
    </div>}
  </div>;
};

const ROW={display:"flex",alignItems:"center",justifyContent:"space-between",height:44,padding:"0 16px 0 20px",borderBottom:"1px solid #f1f5f9"};
const LBL={fontSize:10,fontWeight:600,color:"#94a3b8",textTransform:"uppercase",letterSpacing:".4px",whiteSpace:"nowrap",flexShrink:0,marginRight:12};
const VAL={fontSize:12.5,color:"#64748b",fontWeight:600,textAlign:"right"};
const Section=({title,icon,rows})=><div style={{...CARD,display:"flex",flexDirection:"column"}}>
  <div style={CARD_HDR}>
    <div style={IBOX}><Ic name={icon} size={14} style={{color:"#818cf8"}}/></div>
    <span style={CARD_TITLE}>{title}</span>
  </div>
  <div style={{flex:1,background:"#fff"}}>
    {rows.map(([label,value],i)=><div key={i} style={{...ROW,borderBottom:i<rows.length-1?ROW.borderBottom:"none"}}>
      <span style={LBL}>{label}</span>
      <span style={VAL}>{value}</span>
    </div>)}
  </div>
</div>;

return<div style={{display:"flex",flexDirection:"column"}}>
  <div style={{display:"flex",alignItems:"center",gap:8,marginBottom:12}}>
    <div style={{position:"relative",minWidth:160}}>
      <Ic name="Search" size={13} style={{position:"absolute",left:9,top:"50%",transform:"translateY(-50%)",color:"#94a3b8",pointerEvents:"none"}}/>
      <input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Deal Address" style={{paddingLeft:28,paddingRight:8,paddingTop:7,paddingBottom:7,borderRadius:5,border:"1px solid #d1d5db",fontSize:12,outline:"none",color:"#334155",fontFamily:"'Open Sans',sans-serif",width:"100%",background:"#fff"}}/>
    </div>
    <div style={{flex:1}}/>
    <div className="vbtn on" title="New Deal" style={{width:30,height:30,cursor:"pointer"}} onClick={()=>{setEditDeal(null);setShowAdd(true);}}><Ic name="Handshake" size={14}/></div>
  </div>
  {(showAdd||editDeal)&&<DealModal onClose={()=>{setShowAdd(false);setEditDeal(null);}} onSave={form=>{saveDeal(form);setShowAdd(false);}}/>}

  {loading&&<div style={{textAlign:"center",padding:60,color:TXTSUB,fontSize:12}}>Loading…</div>}

  {!loading&&filtered.map((deal,di)=><div key={deal.id} style={{marginTop:16}}>
    <div style={{display:"grid",gridTemplateColumns:"repeat(4,minmax(0,1fr))",gap:16,alignItems:"stretch"}}>
      <div style={{...CARD,position:"relative",background:"#1e293b",minHeight:200,overflow:"hidden",cursor:"pointer"}} onMouseEnter={e=>{const o=e.currentTarget.querySelector('.deal-edit-overlay');if(o)o.style.opacity=1;}} onMouseLeave={e=>{const o=e.currentTarget.querySelector('.deal-edit-overlay');if(o)o.style.opacity=0;}}>
        <img src={DEAL_IMGS[deal.img%DEAL_IMGS.length]} alt="" style={{width:"100%",height:"100%",objectFit:"cover",position:"absolute",inset:0,display:"block"}}/>
        <div style={{position:"absolute",inset:0,background:"linear-gradient(180deg,rgba(0,0,0,.55) 0%,rgba(0,0,0,.08) 40%,rgba(0,0,0,.08) 60%,rgba(0,0,0,.55) 100%)"}}/>
        <div style={{position:"absolute",top:14,left:14,right:60}}><span style={{fontSize:12,fontWeight:700,color:"#fff",letterSpacing:".5px",textTransform:"uppercase"}}>{deal.title}</span></div>
        <div style={{position:"absolute",bottom:14,left:14,right:14}}><span style={{fontSize:11,color:"rgba(255,255,255,.85)"}}>{deal.address}</span></div>
        <div style={{position:"absolute",top:10,right:10,display:"flex",gap:4}}>
          <div onClick={e=>{e.stopPropagation();delDeal(deal.id);}} style={{width:28,height:28,borderRadius:4,background:"rgba(0,0,0,.4)",display:"flex",alignItems:"center",justifyContent:"center",cursor:"pointer",color:"rgba(255,255,255,.7)",transition:"all .15s"}} onMouseEnter={e=>e.currentTarget.style.background="rgba(239,68,68,.8)"} onMouseLeave={e=>e.currentTarget.style.background="rgba(0,0,0,.4)"}><Ic name="Trash" size={12}/></div>
        </div>
        <div className="deal-edit-overlay" style={{position:"absolute",inset:0,display:"flex",alignItems:"center",justifyContent:"center",background:"rgba(0,0,0,.0)",opacity:0,transition:"opacity .15s",pointerEvents:"none"}}>
        </div>
      </div>
      <Section title="Listing Details" icon="Home" rows={deal.listing}/>
      <Section title="Transaction" icon="DollarSign" rows={deal.transaction}/>
      <Section title="Representation" icon="Users" rows={deal.representation}/>
    </div>
    <div style={{...CARD,marginTop:16}}>
      <Attachments docs={deal.docs}/>
    </div>
  </div>)}

  {!loading&&filtered.length===0&&<div style={{textAlign:"center",padding:60,color:TXTSUB}}>No deals found</div>}
</div>;}

Object.assign(window,{DealsTab});
