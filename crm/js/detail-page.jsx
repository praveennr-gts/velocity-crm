const{useState,useEffect,useLayoutEffect,useRef,useMemo,useCallback}=React;

// ── SubjectCell: tooltip only when text is truncated ──
function SubjectCell({subj,clickable,onOpen}){const ref=useRef(null);const[over,setOver]=useState(false);const measure=()=>{const el=ref.current;if(!el)return;const o=el.scrollWidth>el.clientWidth+1;setOver(o);};useLayoutEffect(()=>{measure();},[subj]);if(!subj)return null;const inner=clickable?<div ref={ref} className="act-msg-zone" style={{cursor:"pointer",transition:"color .15s",display:"block",overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap",lineHeight:"24px",margin:"-10px -14px",padding:"10px 14px"}} onMouseEnter={measure} onClick={e=>{e.stopPropagation();onOpen&&onOpen();}}>{subj}</div>:<span ref={ref} onMouseEnter={measure} style={{display:"block",overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{subj}</span>;return<Tip text={subj} pos="top" delay={500} portal={true} persistent={true} disabled={!over} wrapStyle={{display:"block",width:"100%",minWidth:0,overflow:"hidden"}} tipStyle={{maxWidth:360,whiteSpace:"normal",lineHeight:1.5,padding:"8px 12px",fontSize:12}}>{inner}</Tip>;}

let _lastMD=null;document.addEventListener("mousedown",e=>{_lastMD=e.target;},true);

// ── Phone formatting ───────────────────────────────────────
function fmtPhone(v){if(!v)return v;const d=v.replace(/\D/g,"");if(d.length===10)return"("+d.slice(0,3)+") "+d.slice(3,6)+"-"+d.slice(6);if(d.length===11&&d[0]==="1")return"+1 ("+d.slice(1,4)+") "+d.slice(4,7)+"-"+d.slice(7);return v;}
function parsePhone(v){return v;}
function cfValidPhone(v){if(!v||!v.trim())return true;return!/[a-zA-Z]/.test(v);}

function FRow({lbl,children,onActive}){const[active,setActive]=useState(false);const blurT=useRef(null);const setA=v=>{setActive(v);if(onActive)onActive(v);};const onF=()=>{clearTimeout(blurT.current);setA(true);};const onB=e=>{clearTimeout(blurT.current);blurT.current=setTimeout(()=>setA(false),150);};return<div className={"dp-frow"+(active?" row-active":"")} onFocus={onF} onBlur={onB}><div className="dp-flbl">{lbl}</div>{children}</div>;}

function DpTextField({value,onChange,displayFmt,editFmt,parseFmt,hideCheck,autoWidth,commitRef,validate,onInvalid,placeholder}){const[ed,setEd]=useState(false);const[v,setV]=useState(editFmt&&value?editFmt(value):(value??""));const iRef=useRef(null);const[pending,setPending]=useState(null);const skipBlur=useRef(false);useEffect(()=>{if(pending===null)setV(editFmt&&value?editFmt(value):(value??""));},[value]);useEffect(()=>{if(ed&&iRef.current){iRef.current.focus();}},[ed]);const commit=(blur)=>{if(validate&&!validate(v)){if(onInvalid)onInvalid(true);if(iRef.current)setTimeout(()=>{if(iRef.current)iRef.current.focus();},0);return;}if(onInvalid)onInvalid(false);skipBlur.current=true;if(blur&&iRef.current)iRef.current.blur();setEd(false);setPending(null);const raw=parseFmt?parseFmt(v):v;if(raw!==value)onChange(raw);};const cancel=()=>{if(onInvalid)onInvalid(false);skipBlur.current=true;setV(editFmt&&value?editFmt(value):value);setPending(null);setEd(false);if(iRef.current)iRef.current.blur();};const onInput=e=>{const nv=e.target.value;setV(nv);if(validate&&onInvalid&&validate(nv))onInvalid(false);};const shown=displayFmt&&value?displayFmt(value):value;const awRef=useRef(null);useEffect(()=>{if(commitRef){commitRef.current={commit:()=>{if(pending!==null){const raw=parseFmt?parseFmt(pending):pending;if(raw!==value)onChange(raw);setPending(null);commitRef.current._done=true;}},cancel:()=>{if(commitRef.current._done){delete commitRef.current._done;return;}setPending(null);setV(editFmt&&value?editFmt(value):value);setEd(false);}};}},[pending,value,v]);if(autoWidth){const hasPending=pending!==null&&!ed;const displayVal=hasPending?(pending||placeholder||"\u00a0"):(shown||placeholder||"\u00a0");const displayColor=hasPending&&!pending?"#cbd5e1":(hasPending||value?"#64748b":"#cbd5e1");return<div ref={awRef} className={"dp-fval dp-fval-aw"+(ed?" is-editing":"")} style={{flex:"none",position:"relative"}} tabIndex={ed?-1:0} onFocus={()=>{if(!ed){if(pending!==null)setV(pending);setEd(true);}}} onClick={()=>{if(!ed){if(pending!==null)setV(pending);setEd(true);}}}><span className={(!value&&!hasPending)?"dp-empty-placeholder":""} style={{color:displayColor,visibility:ed?"hidden":"visible",whiteSpace:"pre"}}>{ed?(v||placeholder||"\u00a0"):displayVal}</span>{ed&&<input ref={iRef} value={v} onChange={onInput} placeholder={placeholder||""} onBlur={e=>{
  if(skipBlur.current){skipBlur.current=false;return;}
  if(e.target.dataset.commit){delete e.target.dataset.commit;commit();return;}
  if(e.key==="Escape")return; // escape path handled by keyDown's cancel
  // Always preserve typed value as pending. Earlier versions cancelled
  // on click-outside-row, which lost values when the user typed in state,
  // moved to zip, typed, then clicked Save before the row's onActive(false)
  // had a chance to commit. The row's onActive(false) is responsible for
  // committing pending values; if neither field deactivates the row (e.g.
  // user truly abandons via Escape), the pending value lives with the
  // component and the user can resume the edit by re-clicking.
  setPending(v);
  setEd(false);
}} onKeyDown={e=>{if(e.key==="Tab"&&validate&&!validate(v)){e.preventDefault();if(onInvalid)onInvalid(true);return;}if(e.key==="Enter"){e.target.dataset.commit="1";commit(true);}if(e.key==="Escape")cancel();}} style={{position:"absolute",left:0,top:0,width:"100%",height:"100%",boxSizing:"border-box",padding:"inherit",fontSize:"inherit",fontFamily:"inherit"}}/>}</div>;}return<div className={"dp-fval"+(ed?" is-editing":"")} tabIndex={ed?-1:0} onFocus={()=>!ed&&setEd(true)} onClick={()=>!ed&&setEd(true)}>{ed?<><input ref={iRef} value={v} onChange={onInput} onBlur={()=>commit()} onKeyDown={e=>{if(e.key==="Tab"&&validate&&!validate(v)){e.preventDefault();if(onInvalid)onInvalid(true);return;}if(e.key==="Enter")commit(true);if(e.key==="Escape")cancel();}}/>{!hideCheck&&v&&String(v).trim()&&<div className="dp-chk-wrap" style={{position:"absolute",right:10,top:0,bottom:0,display:"flex",alignItems:"center",zIndex:3}}><span style={{display:"inline-flex",alignItems:"center",justifyContent:"center",cursor:"pointer",transition:"color .12s",padding:6,color:"#b0b8c8"}} onMouseDown={e=>e.preventDefault()} onMouseEnter={e=>{e.currentTarget.style.color="#ef4444";}} onMouseLeave={e=>{e.currentTarget.style.color="#b0b8c8";}} onClick={e=>{e.stopPropagation();skipBlur.current=true;setV("");setPending(null);if(value)onChange("");if(iRef.current)iRef.current.focus();}}><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg></span></div>}</>:<><span className={value?"":"dp-empty-placeholder"} style={{color:value?"#64748b":"#cbd5e1"}}>{shown||placeholder||""}</span>{value&&!hideCheck&&<div className="dp-clear-x" style={{position:"absolute",right:10,top:0,bottom:0,display:"flex",alignItems:"center",zIndex:3}}><span style={{display:"inline-flex",alignItems:"center",justifyContent:"center",cursor:"pointer",transition:"color .12s",padding:6,color:"#b0b8c8"}} onMouseDown={e=>e.preventDefault()} onMouseEnter={e=>{e.currentTarget.style.color="#ef4444";}} onMouseLeave={e=>{e.currentTarget.style.color="#b0b8c8";}} onClick={e=>{e.stopPropagation();onChange("");}}><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg></span></div>}</>}</div>;}

function DpPhoneField({value,phoneType,onChange,onTypeChange}){const[ed,setEd]=useState(false);const[v,setV]=useState(value);const iRef=useRef(null);useEffect(()=>{setV(value)},[value]);useEffect(()=>{if(ed&&iRef.current){iRef.current.focus();iRef.current.select();}},[ed]);const commit=()=>{setEd(false);const fmt=fmtPhone(v);if(fmt!==value)onChange(fmt);};const togType=e=>{e.stopPropagation();onTypeChange(phoneType==="mobile"?"office":"mobile");};const badge=<span className={"dp-fbadge "+(phoneType==="office"?"fb-off":"fb-mob")} onClick={togType} style={{cursor:"pointer"}}>{phoneType==="office"?"Office":"Mobile"}</span>;const shown=fmtPhone(value)||value;return<div className="dp-fval" onClick={()=>!ed&&setEd(true)}>{ed?<><input ref={iRef} value={v} onChange={e=>setV(e.target.value)} onBlur={commit} onKeyDown={e=>{if(e.key==="Enter")commit();if(e.key==="Escape"){setV(value);setEd(false);}}} style={{flex:1}}/>{badge}</>:<><span style={{color:value?"#64748b":"#cbd5e1",flex:1}}>{shown||"—"}</span>{value&&badge}</>}</div>;}

function HeroActBtn({label,icon,onClick}){const[show,setShow]=useState(false);const enterT=useRef(null);const hideT=useRef(null);const onEnter=e=>{clearTimeout(hideT.current);enterT.current=setTimeout(()=>{setShow(true);hideT.current=setTimeout(()=>setShow(false),2200);},550);e.currentTarget.querySelector('.abtn').style.background="rgba(255,255,255,.22)";e.currentTarget.querySelector('.abtn').style.color="#fff";};const onLeave=e=>{clearTimeout(enterT.current);clearTimeout(hideT.current);setShow(false);e.currentTarget.querySelector('.abtn').style.background="rgba(255,255,255,.10)";e.currentTarget.querySelector('.abtn').style.color="rgba(255,255,255,.6)";};return<div style={{position:"relative"}} onMouseEnter={onEnter} onMouseLeave={onLeave}><span className="abtn-lbl" style={{position:"absolute",bottom:"100%",left:"50%",transform:"translateX(-50%)",fontSize:9,fontWeight:600,color:"rgba(255,255,255,.45)",letterSpacing:".3px",lineHeight:1,marginBottom:6,opacity:show?1:0,transition:"opacity .15s",pointerEvents:"none",whiteSpace:"nowrap"}}>{label}</span><div className="abtn" style={{width:30,height:30,borderRadius:6,background:"rgba(255,255,255,.10)",border:"1px solid rgba(255,255,255,.15)",display:"flex",alignItems:"center",justifyContent:"center",cursor:"pointer",color:"rgba(255,255,255,.6)",transition:"all .15s"}} onClick={onClick}>{icon}</div></div>;}

function HeroField({label,value,color,icon,options,onSelect,dotFn,onManage,multi,selected,onToggle,readOnly,onClick:fieldClick,centered}){const[hov,setHov]=useState(false);const[open,setOpen]=useState(false);const ref=useRef(null);const heroScrollRef=useRef(null);const showLabel=hov||open;const isDropdown=!!options&&!readOnly;const isClickable=isDropdown||!!fieldClick;useEffect(()=>{if(!open)return;const h=e=>{if(ref.current&&!ref.current.contains(e.target))setOpen(false);};const ROW_H=36;const kh=e=>{if(e.key==="Escape"){setOpen(false);return;}const ch=e.key.toLowerCase();if(ch.length===1&&ch>="a"&&ch<="z"&&heroScrollRef.current&&options){const list=multi?options:options.filter(opt=>opt!==value);const idx=list.findIndex(x=>x.toLowerCase().startsWith(ch));if(idx>=0)heroScrollRef.current.scrollTop=idx*ROW_H;}};document.addEventListener("mousedown",h);document.addEventListener("keydown",kh);return()=>{document.removeEventListener("mousedown",h);document.removeEventListener("keydown",kh);};},[open,options,multi,value]);const displayVal=multi&&selected&&selected.length?null:value;const heroMulti=multi&&selected&&selected.length>0;return<div ref={ref} onClick={()=>{if(isDropdown)setOpen(!open);else if(fieldClick)fieldClick();}} style={{position:"relative",flexShrink:0,width:170,cursor:isClickable?"pointer":"default"}}><span style={{position:"absolute",bottom:"100%",left:0,right:0,textAlign:centered?"center":"left",fontSize:9,fontWeight:600,color:"rgba(255,255,255,.45)",textTransform:"uppercase",letterSpacing:".4px",lineHeight:1,marginBottom:8,opacity:showLabel?1:0,transition:"opacity .15s",pointerEvents:"none",paddingLeft:centered?0:10}}>{label}</span><div onMouseEnter={()=>setHov(true)} onMouseLeave={()=>setHov(false)} style={{display:"flex",alignItems:"center",gap:6,height:34,boxSizing:"border-box",padding:isDropdown?"0 8px 0 10px":"0 10px",background:open&&isClickable?"linear-gradient(rgba(255,255,255,.08),rgba(255,255,255,.08)),#1a2029":"#1a2029",border:"1px solid #354560",borderRadius:open?"6px 6px 0 0":6,transition:"background .15s",justifyContent:centered?"center":"flex-start"}}>{color&&<span style={{width:9,height:9,borderRadius:1,background:color,flexShrink:0,marginTop:-1}}/>}{icon&&<span style={{display:"inline-flex",alignItems:"center",color:"rgba(255,255,255,.7)",fontSize:0}}>{icon}</span>}<span style={{fontSize:11,fontWeight:600,color:"#fff",whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis",flex:centered?undefined:1,marginTop:-1}}>{heroMulti?<FmtMulti items={selected} countColor="rgba(255,255,255,.5)"/>:(displayVal||"—")}</span>{isDropdown&&<svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,.55)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{flexShrink:0,transform:open?"rotate(180deg)":"none",transition:"transform .15s"}}><polyline points="6 9 12 15 18 9"/></svg>}</div>{open&&options&&<div ref={heroScrollRef} style={{position:"absolute",top:"100%",left:0,right:0,background:"#1a2029",border:"1px solid #354560",borderTop:"none",borderRadius:"0 0 8px 8px",boxShadow:"0 8px 24px rgba(0,0,0,.35)",zIndex:100,overflow:"auto",maxHeight:290}}>{(multi?options:options.filter(opt=>opt!==(multi?null:value))).map((opt,i,arr)=>{
const dc=dotFn?dotFn(opt):null;
const isOn=multi&&selected?selected.includes(opt):false;
// "None" sentinel: no dot, muted label. Caller's onSelect/onToggle is
// responsible for mapping "None" back to "" on storage.
const isNone=opt==="None";
return<div key={opt} onClick={e=>{e.stopPropagation();if(multi&&onToggle){onToggle(opt);}else if(onSelect){onSelect(opt);setOpen(false);}}} style={{display:"flex",alignItems:"center",gap:8,padding:"9px 10px",cursor:"pointer",background:"transparent",borderBottom:i<arr.length-1||onManage?"1px solid rgba(255,255,255,.15)":"none",transition:"background .12s"}} onMouseEnter={e=>{e.currentTarget.style.background="rgba(255,255,255,.08)";}} onMouseLeave={e=>{e.currentTarget.style.background="transparent";}}>{multi&&<span style={{width:14,height:14,borderRadius:3,border:"1px solid rgba(255,255,255,.25)",background:"transparent",display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0}}>{isOn&&<svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="#F4BD58" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12"/></svg>}</span>}{isNone?<span style={{display:"inline-block",width:9,height:9,flexShrink:0}}/>:(dc&&<span style={{width:9,height:9,borderRadius:1,background:dc,flexShrink:0}}/>)}<span style={{fontSize:11,fontWeight:multi&&isOn?600:400,color:multi&&isOn?"#F4BD58":(isNone?"rgba(255,255,255,.45)":"rgba(255,255,255,.75)")}}>{opt}</span></div>;})}{onManage&&<div onClick={e=>{e.stopPropagation();setOpen(false);onManage();}} style={{display:"flex",alignItems:"center",gap:multi?8:6,padding:"9px 10px",cursor:"pointer",background:"rgba(0,0,0,.3)",borderRadius:"0 0 7px 7px",transition:"color .12s"}} onMouseEnter={e=>{e.currentTarget.querySelectorAll("span").forEach(s=>s.style.color="#7c6ef6");e.currentTarget.querySelectorAll("svg").forEach(s=>s.style.color="#7c6ef6");}} onMouseLeave={e=>{e.currentTarget.querySelectorAll("span").forEach(s=>s.style.color="rgba(255,255,255,.55)");e.currentTarget.querySelectorAll("svg").forEach(s=>s.style.color="rgba(255,255,255,.45)");}}>{multi?<span style={{width:14,display:"inline-flex",alignItems:"center",justifyContent:"center",flexShrink:0}}><Ic name="Settings" size={14} style={{color:"rgba(255,255,255,.45)",transition:"color .12s"}}/></span>:<Ic name="Settings" size={14} style={{color:"rgba(255,255,255,.45)",transition:"color .12s"}}/>}<span style={{fontSize:11,fontWeight:600,color:"rgba(255,255,255,.55)",transition:"color .12s"}}>Manage</span></div>}</div>}</div>;}

function DpDropField({value,options,onChange,showDot,placeholder}){const r=useRef(null);const menuRef=useRef(null);const[hov,setHov]=useState(false);const[dd,setDd]=useState(null);const sorted=options.filter(x=>x!=="None"&&x!==value).sort((a,b)=>{if(a==="United States")return -1;if(b==="United States")return 1;return a.localeCompare(b);});const allOpts=["None",...sorted];const empty=!value;const hint=placeholder||"Select";const VISIBLE=8;const ROW_H=34;const menuH=Math.min(allOpts.length,VISIBLE)*ROW_H;const open=!!dd;useEffect(()=>{if(!open)return;const h=e=>{if(r.current&&!r.current.contains(e.target))setDd(null);};const kh=e=>{if(e.key==="Escape"){setDd(null);return;}const ch=e.key.toLowerCase();if(ch.length===1&&ch>="a"&&ch<="z"&&menuRef.current){const idx=allOpts.findIndex(x=>x.toLowerCase().startsWith(ch));if(idx>=0)menuRef.current.scrollTop=idx*ROW_H;}};document.addEventListener("mousedown",h);document.addEventListener("keydown",kh);return()=>{document.removeEventListener("mousedown",h);document.removeEventListener("keydown",kh);};},[open,allOpts]);const[clampH,setClampH]=useState(null);const spRef=useRef(null);
useEffect(()=>{if(!open&&spRef.current){spRef.current.style.overflow="";spRef.current=null;}},[open]);
const toggle=()=>{if(open){setDd(null);setClampH(null);if(spRef.current){spRef.current.style.overflow="";spRef.current=null;}}else if(r.current){const rect=r.current.getBoundingClientRect();let sp=r.current.parentElement;while(sp){const cs=getComputedStyle(sp);if(cs.overflowY==="auto"||cs.overflowY==="scroll")break;sp=sp.parentElement;}const spRect=sp?sp.getBoundingClientRect():null;const belowSp=spRect?spRect.bottom-rect.bottom:window.innerHeight-rect.bottom;const above=rect.top;if(belowSp<menuH+8){if(sp){sp.style.overflow="visible";spRef.current=sp;}const h=Math.min(menuH,Math.max(Math.floor(above/ROW_H)*ROW_H,ROW_H*3));setClampH(h-1);setDd("up");}else{const h=Math.min(menuH,Math.floor(belowSp/ROW_H)*ROW_H);setClampH(h>=ROW_H*3?h:menuH);setDd("down");}}};const flip=dd==="up";const menuOuter={position:"absolute",left:-8,right:-17,background:"#fff",border:"1px solid #d5d9e2",boxShadow:flip?"0 -4px 16px rgba(0,0,0,.08)":"0 8px 20px rgba(0,0,0,.08)",zIndex:60,overflow:"hidden",minWidth:160,...(flip?{bottom:"calc(100% + 2px)",borderRadius:"9px 9px 0 0"}:{top:"100%",borderRadius:"0 0 9px 9px"})};const scrollStyle={maxHeight:clampH||menuH,overflowY:"auto"};return<div ref={r} style={{position:"relative",flex:1,alignSelf:"stretch",display:"flex",alignItems:"center"}} onMouseEnter={()=>setHov(true)} onMouseLeave={()=>setHov(false)}><div className="dp-fval" style={{flex:1}} onClick={toggle}>{showDot&&value&&<div className="dp-sdot" style={{background:sColor(value)}}/>}{/*
  Empty placeholder follows the dp-empty-placeholder pattern used by other
  detail-page fields: invisible at rest, fades in to light gray (#cbd5e1)
  on row hover, shifts to brand purple on field hover. Without this class,
  empty Country was invisible-then-purple with no gray middle state, which
  read as inconsistent next to the address text fields just above it.
*/}<span className={empty?"dp-empty-placeholder":""} style={{flex:1,color:empty?(hov||open?"#5a52e0":"#cbd5e1"):(open||hov?"#5a52e0":"#64748b"),transition:"color .12s"}}>{empty?hint:value}</span><svg className={empty?"dp-icon-empty":""} width="10" height="10" viewBox="0 0 24 24" fill="none" stroke={open||hov?"#5a52e0":"#94a3b8"} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" style={{flexShrink:0,opacity:empty?undefined:(open||hov?1:0),transition:"opacity .12s"}}><polyline points="6 9 12 15 18 9"/></svg></div>{open&&<div style={menuOuter}><div ref={menuRef} className="dd-scroll" style={scrollStyle}>{allOpts.map((x,i)=>{const isNone=x==="None";const isSel=isNone?!value:value===x;const isLast=i===allOpts.length-1;return<div key={x} style={{display:"flex",alignItems:"center",gap:8,padding:"0 8px 0 14px",cursor:"pointer",fontSize:12,color:isNone?"#94a3b8":TXT,whiteSpace:"nowrap",height:ROW_H,boxSizing:"border-box",borderBottom:isLast?"none":"1px solid #e8eaef"}} onClick={()=>{onChange(isNone?"":x);setDd(null);}} onMouseEnter={e=>e.currentTarget.style.background="#f5f3ff"} onMouseLeave={e=>e.currentTarget.style.background=""}>{showDot&&!isNone&&<div className="dp-sdot" style={{background:sColor(x)}}/>}<span style={{fontWeight:isSel?600:400,color:isSel?"#5a52e0":(isNone?"#94a3b8":TXT)}}>{x}</span></div>;})}</div></div>}</div>;}

function DpMultiField({values,options,onChange}){const r=useRef(null);const scrollRef=useRef(null);const[o,setO]=useDrop(r);const tog=x=>onChange(values.includes(x)?values.filter(v=>v!==x):[...values,x]);
useEffect(()=>{if(!o)return;const ROW_H=34;const kh=e=>{if(e.key==="Escape"){setO(false);return;}const ch=e.key.toLowerCase();if(ch.length===1&&ch>="a"&&ch<="z"&&scrollRef.current){const idx=options.findIndex(x=>x.toLowerCase().startsWith(ch));if(idx>=0)scrollRef.current.scrollTop=idx*ROW_H;}};document.addEventListener("keydown",kh);return()=>document.removeEventListener("keydown",kh);},[o,options]);
return<div ref={r} style={{position:"relative",flex:1}}><div className="dp-fval" onClick={()=>setO(!o)}><span style={{color:values.length?"#334155":"#cbd5e1",flex:1,overflow:"hidden",minWidth:0}}>{values.length?<FmtMulti items={values}/>:"—"}</span><Ic name="ChevronDown" size={12} style={{color:"#94a3b8",opacity:o?1:0,transition:"opacity .12s"}}/></div>{o&&<div ref={scrollRef} style={{position:"absolute",top:"100%",left:0,right:0,background:"#fff",border:"1px solid #a5b4fc",borderTop:"none",borderRadius:"0 0 6px 6px",boxShadow:"0 8px 20px rgba(0,0,0,.1)",zIndex:60,maxHeight:272,overflow:"auto"}}>{options.map(x=><div key={x} style={{display:"flex",alignItems:"center",gap:8,padding:"7px 10px",cursor:"pointer",fontSize:12}} onClick={()=>tog(x)} onMouseEnter={e=>e.currentTarget.style.background="#f5f3ff"} onMouseLeave={e=>e.currentTarget.style.background=""}><div className="fchk">{values.includes(x)&&CHKSVG}</div><span style={{fontWeight:values.includes(x)?600:400,color:values.includes(x)?TXTNAME:TXT}}>{x}</span></div>)}</div>}</div>;}

const COUNTRIES=["United States","Afghanistan","Albania","Algeria","Andorra","Angola","Antigua and Barbuda","Argentina","Armenia","Australia","Austria","Azerbaijan","Bahamas","Bahrain","Bangladesh","Barbados","Belarus","Belgium","Belize","Benin","Bhutan","Bolivia","Bosnia and Herzegovina","Botswana","Brazil","Brunei","Bulgaria","Burkina Faso","Burundi","Cabo Verde","Cambodia","Cameroon","Canada","Central African Republic","Chad","Chile","China","Colombia","Comoros","Congo","Costa Rica","Croatia","Cuba","Cyprus","Czech Republic","Denmark","Djibouti","Dominica","Dominican Republic","Ecuador","Egypt","El Salvador","Equatorial Guinea","Eritrea","Estonia","Eswatini","Ethiopia","Fiji","Finland","France","Gabon","Gambia","Georgia","Germany","Ghana","Greece","Grenada","Guatemala","Guinea","Guinea-Bissau","Guyana","Haiti","Honduras","Hungary","Iceland","India","Indonesia","Iran","Iraq","Ireland","Israel","Italy","Ivory Coast","Jamaica","Japan","Jordan","Kazakhstan","Kenya","Kiribati","Kosovo","Kuwait","Kyrgyzstan","Laos","Latvia","Lebanon","Lesotho","Liberia","Libya","Liechtenstein","Lithuania","Luxembourg","Madagascar","Malawi","Malaysia","Maldives","Mali","Malta","Marshall Islands","Mauritania","Mauritius","Mexico","Micronesia","Moldova","Monaco","Mongolia","Montenegro","Morocco","Mozambique","Myanmar","Namibia","Nauru","Nepal","Netherlands","New Zealand","Nicaragua","Niger","Nigeria","North Korea","North Macedonia","Norway","Oman","Pakistan","Palau","Palestine","Panama","Papua New Guinea","Paraguay","Peru","Philippines","Poland","Portugal","Puerto Rico","Qatar","Romania","Russia","Rwanda","Saint Kitts and Nevis","Saint Lucia","Saint Vincent and the Grenadines","Samoa","San Marino","Sao Tome and Principe","Saudi Arabia","Senegal","Serbia","Seychelles","Sierra Leone","Singapore","Slovakia","Slovenia","Solomon Islands","Somalia","South Africa","South Korea","South Sudan","Spain","Sri Lanka","Sudan","Suriname","Sweden","Switzerland","Syria","Taiwan","Tajikistan","Tanzania","Thailand","Timor-Leste","Togo","Tonga","Trinidad and Tobago","Tunisia","Turkey","Turkmenistan","Tuvalu","Uganda","Ukraine","United Arab Emirates","United Kingdom","Uruguay","U.S. Virgin Islands","Uzbekistan","Vanuatu","Vatican City","Venezuela","Vietnam","Yemen","Zambia","Zimbabwe"];
const LISTING_LOCATION_GROUPS=[
  {label:"Neighborhoods",items:["Astoria, Queens, NY","Springville, Staten Island, NY","Brington, Staten Island, NY","Williamsburg, Brooklyn, NY","Long Island City, Queens, NY","Tribeca, Manhattan, NY","Upper East Side, Manhattan, NY"]},
  {label:"Cities",items:["New York City","Jersey City, NJ","Hoboken, NJ"]},
  {label:"States",items:["New York, NY","New Jersey, NJ"]},
  {label:"Counties",items:["New York County, NY","Queens County, NY","Kings County, NY","Richmond County, NY"]},
  {label:"Regions",items:["Manhattan","Brooklyn","Queens","Bronx","Staten Island"]},
];
const LISTING_AMENITIES=["Air Conditioning","Outdoor Space","Fitness Center","Doorman","Pets Allowed","Fireplace","Washer/Dryer","Loft","Furnished","Garage","Dishwasher","Penthouse","Multi-Level"];
const LISTING_VIRTUAL=["Virtual Tour 3D","Videos"];
const LISTING_TYPE_OPTIONS=["Condominium","Single Family","Townhouse","Co-op","Multi-Family"];
const LISTING_BED_OPTIONS=["0","1","2","3","4+"];
const LISTING_BATH_OPTIONS=["1","2","3+"];
const MORE_FILTER_MIN_W=120;
const MORE_LOCATION_MIN_W=340;
const MORE_BUTTON_W=120;
const PRICE_PANEL_MAX=10000000;
const PRICE_PANEL_STEP=50000;
const SQFT_PANEL_MAX=10000;
const SQFT_PANEL_STEP=50;
const ACRES_PANEL_MAX=100;
const ACRES_PANEL_STEP=0.25;

function ListingLocationField({values,onChange}){
const r=useRef(null);const iRef=useRef(null);const[o,setO]=useDrop(r);const[q,setQ]=useState("");const mapDivRef=useRef(null);const mapRef=useRef(null);const[dropPos,setDropPos]=useState(null);
const STATE_LOCATIONS={
  "New York":{
    counties:["Albany County","Bronx County","Erie County","Kings County","Monroe County","Nassau County","New York County","Onondaga County","Queens County","Richmond County","Suffolk County","Westchester County"],
    cities:["Albany","Amherst","Bronx","Brooklyn","Buffalo","Cheektowaga","Lackawanna","Manhattan","Queens","Rochester","Staten Island","Syracuse","Tonawanda","Yonkers"],
    cityCounty:{"Albany":"Albany County","Amherst":"Erie County","Bronx":"Bronx County","Brooklyn":"Kings County","Buffalo":"Erie County","Cheektowaga":"Erie County","Lackawanna":"Erie County","Manhattan":"New York County","Queens":"Queens County","Rochester":"Monroe County","Staten Island":"Richmond County","Syracuse":"Onondaga County","Tonawanda":"Erie County","Yonkers":"Westchester County"},
    cityNeighborhoods:{"Albany":[],"Amherst":[],"Bronx":["Fordham","Mott Haven","Pelham Bay","Riverdale","South Bronx"],"Brooklyn":["Bedford-Stuyvesant","Brooklyn Heights","Bushwick","Crown Heights","DUMBO","Park Slope","Williamsburg"],"Buffalo":[],"Cheektowaga":[],"Lackawanna":[],"Manhattan":["Chelsea","East Village","Financial District","Greenwich Village","Harlem","Midtown East","Midtown West","SoHo","Tribeca","Upper East Side","Upper West Side","West Village"],"Queens":["Astoria","Flushing","Forest Hills","Jackson Heights","Long Island City"],"Rochester":[],"Staten Island":[],"Syracuse":[],"Tonawanda":[],"Yonkers":[]},
    cityDistances:{"Albany":[["Troy",8.2],["Schenectady",16.5],["Saratoga Springs",34.7]],"Amherst":[["Tonawanda",4.5],["Cheektowaga",6.4],["Buffalo",11.3]],"Buffalo":[["Lackawanna",4.8],["Cheektowaga",7.5],["Tonawanda",9.2],["Amherst",11.3],["Rochester",73.2]],"Cheektowaga":[["Amherst",6.4],["Buffalo",7.5],["Tonawanda",9.0],["Lackawanna",10.1]],"Lackawanna":[["Buffalo",4.8],["Cheektowaga",10.1]],"Rochester":[["Buffalo",73.2],["Syracuse",87.5]],"Syracuse":[["Rochester",87.5],["Albany",146.0]],"Tonawanda":[["Amherst",4.5],["Cheektowaga",9.0],["Buffalo",9.2]]},
    coords:{"Albany":[42.6526,-73.7562],"Amherst":[42.9784,-78.7998],"Bronx":[40.8448,-73.8648],"Brooklyn":[40.6782,-73.9442],"Buffalo":[42.8864,-78.8784],"Cheektowaga":[42.9034,-78.7547],"Lackawanna":[42.8259,-78.8234],"Manhattan":[40.7831,-73.9712],"Queens":[40.7282,-73.7949],"Rochester":[43.1566,-77.6088],"Staten Island":[40.5795,-74.1502],"Syracuse":[43.0481,-76.1474],"Tonawanda":[43.0203,-78.8803],"Yonkers":[40.9312,-73.8987],"Troy":[42.7284,-73.6918],"Schenectady":[42.8142,-73.9396],"Saratoga Springs":[43.0831,-73.7846],"Manhattan/Chelsea":[40.7465,-74.0014],"Manhattan/East Village":[40.7264,-73.9818],"Manhattan/Financial District":[40.7075,-74.0113],"Manhattan/Greenwich Village":[40.7340,-74.0028],"Manhattan/Harlem":[40.8116,-73.9465],"Manhattan/Midtown East":[40.7549,-73.9700],"Manhattan/Midtown West":[40.7589,-73.9851],"Manhattan/SoHo":[40.7233,-74.0030],"Manhattan/Tribeca":[40.7163,-74.0086],"Manhattan/Upper East Side":[40.7736,-73.9566],"Manhattan/Upper West Side":[40.7870,-73.9754],"Manhattan/West Village":[40.7359,-74.0036],"Brooklyn/Bedford-Stuyvesant":[40.6872,-73.9418],"Brooklyn/Brooklyn Heights":[40.6960,-73.9929],"Brooklyn/Bushwick":[40.6944,-73.9213],"Brooklyn/Crown Heights":[40.6694,-73.9422],"Brooklyn/DUMBO":[40.7033,-73.9881],"Brooklyn/Park Slope":[40.6710,-73.9814],"Brooklyn/Williamsburg":[40.7081,-73.9571],"Queens/Astoria":[40.7720,-73.9302],"Queens/Flushing":[40.7654,-73.8326],"Queens/Forest Hills":[40.7202,-73.8458],"Queens/Jackson Heights":[40.7558,-73.8830],"Queens/Long Island City":[40.7447,-73.9485],"Bronx/Fordham":[40.8616,-73.8912],"Bronx/Mott Haven":[40.8094,-73.9229],"Bronx/Pelham Bay":[40.8519,-73.8281],"Bronx/Riverdale":[40.8985,-73.9050],"Bronx/South Bronx":[40.8155,-73.9064]}
  },
  "New Jersey":{
    counties:["Atlantic County","Bergen County","Essex County","Hudson County","Mercer County","Middlesex County"],
    cities:["Atlantic City","Hoboken","Jersey City","Newark","Princeton","Trenton"],
    cityCounty:{"Atlantic City":"Atlantic County","Hoboken":"Hudson County","Jersey City":"Hudson County","Newark":"Essex County","Princeton":"Mercer County","Trenton":"Mercer County"},
    cityNeighborhoods:{"Atlantic City":[],"Hoboken":[],"Jersey City":["Downtown","Greenville","Heights","Journal Square","Newport","West Side"],"Newark":["Downtown","Forest Hill","Ironbound","North Newark","Weequahic"],"Princeton":[],"Trenton":[]},
    cityDistances:{"Atlantic City":[["Margate City",4.8],["Pleasantville",5.2],["Ventnor City",3.4]],"Hoboken":[["Weehawken",1.7],["Jersey City",2.1],["Union City",2.6]],"Princeton":[["Lawrence Township",4.2],["Trenton",11.5]],"Trenton":[["Hamilton",4.8],["Princeton",11.5]]},
    coords:{"Atlantic City":[39.3643,-74.4229],"Hoboken":[40.7440,-74.0324],"Jersey City":[40.7178,-74.0431],"Newark":[40.7357,-74.1724],"Princeton":[40.3573,-74.6672],"Trenton":[40.2206,-74.7597],"Margate City":[39.3290,-74.5046],"Pleasantville":[39.3893,-74.5210],"Ventnor City":[39.3404,-74.4779],"Weehawken":[40.7686,-74.0204],"Union City":[40.7795,-74.0238],"Lawrence Township":[40.2978,-74.7297],"Hamilton":[40.2098,-74.6727],"Jersey City/Downtown":[40.7170,-74.0431],"Jersey City/Greenville":[40.7039,-74.0701],"Jersey City/Heights":[40.7470,-74.0420],"Jersey City/Journal Square":[40.7327,-74.0631],"Jersey City/Newport":[40.7268,-74.0335],"Jersey City/West Side":[40.7240,-74.0760],"Newark/Downtown":[40.7340,-74.1724],"Newark/Forest Hill":[40.7674,-74.1724],"Newark/Ironbound":[40.7322,-74.1568],"Newark/North Newark":[40.7639,-74.1741],"Newark/Weequahic":[40.7037,-74.2018]}
  },
  "Connecticut":{
    counties:["Fairfield County","Hartford County","Litchfield County","New Haven County"],
    cities:["Bridgeport","Greenwich","Hartford","New Haven","Stamford","Waterbury"],
    cityCounty:{"Bridgeport":"Fairfield County","Greenwich":"Fairfield County","Hartford":"Hartford County","New Haven":"New Haven County","Stamford":"Fairfield County","Waterbury":"New Haven County"},
    cityNeighborhoods:{"Bridgeport":[],"Greenwich":[],"Hartford":["Asylum Hill","Downtown","Frog Hollow","South End","West End"],"New Haven":["Downtown","East Rock","Westville","Wooster Square","Yale Area"],"Stamford":["Downtown","North Stamford","Shippan","Springdale"],"Waterbury":[]},
    cityDistances:{"Bridgeport":[["Stratford",4.7],["Fairfield",5.6],["Stamford",26.0]],"Greenwich":[["Port Chester",2.5],["Stamford",6.4]],"Waterbury":[["Wolcott",5.3],["Naugatuck",6.8]]},
    coords:{"Bridgeport":[41.1865,-73.1952],"Greenwich":[41.0262,-73.6282],"Hartford":[41.7658,-72.6734],"New Haven":[41.3083,-72.9279],"Stamford":[41.0534,-73.5387],"Waterbury":[41.5582,-73.0515],"Stratford":[41.1845,-73.1331],"Fairfield":[41.1408,-73.2613],"Port Chester":[41.0009,-73.6643],"Wolcott":[41.6020,-72.9959],"Naugatuck":[41.4859,-73.0509],"Hartford/Asylum Hill":[41.7715,-72.6889],"Hartford/Downtown":[41.7637,-72.6851],"Hartford/Frog Hollow":[41.7544,-72.6900],"Hartford/South End":[41.7311,-72.6809],"Hartford/West End":[41.7691,-72.7041],"New Haven/Downtown":[41.3083,-72.9279],"New Haven/East Rock":[41.3252,-72.9132],"New Haven/Westville":[41.3210,-72.9621],"New Haven/Wooster Square":[41.3019,-72.9197],"New Haven/Yale Area":[41.3163,-72.9223],"Stamford/Downtown":[41.0534,-73.5387],"Stamford/North Stamford":[41.1262,-73.5611],"Stamford/Shippan":[41.0335,-73.5361],"Stamford/Springdale":[41.1024,-73.5342]}
  }
};
const countFor=loc=>((loc.length*7)%26)+3;
const classifyChip=v=>{for(const stName in STATE_LOCATIONS){const s=STATE_LOCATIONS[stName];if((s.counties||[]).includes(v))return{kind:"county",name:v,state:stName};if((s.cities||[]).includes(v)){const nbhd=(s.cityNeighborhoods||{})[v]||[];return{kind:nbhd.length?"cityWithNbhd":"cityNoNbhd",name:v,state:stName};}const nb=s.cityNeighborhoods||{};for(const city in nb){if((nb[city]||[]).includes(v))return{kind:"neighborhood",name:v,parentCity:city,state:stName};}}return{kind:"unknown"};};
const headerLabel=chip=>{const k=classifyChip(chip);if(k.kind==="county")return"Cities In "+k.name;if(k.kind==="cityWithNbhd")return k.name+" Neighborhoods";if(k.kind==="cityNoNbhd")return"Cities Nearby "+k.name;if(k.kind==="neighborhood")return k.name+" In "+k.parentCity;return chip;};
const[activePrimary,setActivePrimary]=useState(null);
const[hdrOpen,setHdrOpen]=useState(false);
const hdrRef=useRef(null);
useEffect(()=>{if(activePrimary&&!values.includes(activePrimary))setActivePrimary(null);},[values,activePrimary]);
useEffect(()=>{if(!hdrOpen)return;const h=e=>{if(hdrRef.current&&!hdrRef.current.contains(e.target))setHdrOpen(false);};document.addEventListener("mousedown",h);return()=>document.removeEventListener("mousedown",h);},[hdrOpen]);
const defaultPrimary=values.length?values.slice().sort((a,b)=>countFor(b)-countFor(a))[0]:null;
const primary=(activePrimary&&values.includes(activePrimary))?activePrimary:defaultPrimary;
const ctx=primary?classifyChip(primary):{kind:"default"};
const showMap=ctx.kind==="cityWithNbhd"||ctx.kind==="cityNoNbhd"||ctx.kind==="neighborhood";
useEffect(()=>{if(!mapRef.current)return;const tick=()=>{if(mapRef.current)mapRef.current.invalidateSize();};const id=setInterval(tick,16);setTimeout(()=>clearInterval(id),340);return()=>clearInterval(id);},[showMap]);
useEffect(()=>{if(!o){setDropPos(null);return;}if(!r.current)return;const rect=r.current.getBoundingClientRect();const outer=r.current.parentElement?.parentElement?.parentElement;const PAD=24;if(outer){const or=outer.getBoundingClientRect();const fullRight=Math.max(PAD,window.innerWidth-or.right+PAD);const leftX=or.left+PAD;const rightX=showMap?fullRight:Math.max(fullRight,window.innerWidth-(leftX+(or.width-PAD*2)/2));setDropPos({top:rect.bottom+6,left:leftX,right:rightX});}else{setDropPos({top:rect.bottom+6,left:rect.left,right:PAD});}},[o,showMap]);
const panelContext=useMemo(()=>{const s=ctx.state?STATE_LOCATIONS[ctx.state]:null;let header={prefix:"",emphasis:"All Cities",suffix:""},rawItems=[],showDistance=false;if(ctx.kind==="county"&&s){header={prefix:"Cities In",emphasis:ctx.name,suffix:""};const cc=s.cityCounty||{};rawItems=Object.keys(cc).filter(c=>cc[c]===ctx.name).sort().map(n=>[n,null]);}else if(ctx.kind==="cityWithNbhd"&&s){header={prefix:"",emphasis:ctx.name,suffix:"Neighborhoods"};rawItems=((s.cityNeighborhoods||{})[ctx.name]||[]).slice().sort().map(n=>[n,null]);}else if(ctx.kind==="cityNoNbhd"&&s){header={prefix:"Cities Nearby",emphasis:ctx.name,suffix:""};showDistance=true;const nearby=((s.cityDistances||{})[ctx.name]||[]).filter(([,d])=>d<=30).sort((a,b)=>a[1]-b[1]).slice(0,50);rawItems=[[ctx.name,null],...nearby];}else if(ctx.kind==="neighborhood"&&s){header={prefix:"",emphasis:ctx.name,suffix:"In "+ctx.parentCity};const nbhds=((s.cityNeighborhoods||{})[ctx.parentCity]||[]).slice().sort().filter(n=>n!==ctx.name);rawItems=[[ctx.name,null],...nbhds.map(n=>[n,null])];}else{const all=new Set();for(const stName in STATE_LOCATIONS)(STATE_LOCATIONS[stName].cities||[]).forEach(c=>all.add(c));rawItems=Array.from(all).sort().map(n=>[n,null]);}return{header,items:rawItems,showDistance};},[ctx.kind,ctx.name,ctx.parentCity,ctx.state]);
const filteredItems=q.trim()?panelContext.items.filter(([n])=>n.toLowerCase().includes(q.trim().toLowerCase())):panelContext.items;
const[initialValues,setInitialValues]=useState(values);
useEffect(()=>{if(o)setInitialValues(values);},[o]);
const hasNewLocation=useMemo(()=>{if(!o)return false;if(values.length!==initialValues.length)return true;return values.some(v=>!initialValues.includes(v));},[o,values,initialValues]);
const toggleValue=v=>{if(values.includes(v))onChange(values.filter(x=>x!==v));else onChange([...values,v]);};
const removeValue=useCallback(v=>onChange(values.filter(x=>x!==v)),[onChange,values]);
const MAX_VISIBLE_CHIPS=1;
const visibleChips=values.slice(0,MAX_VISIBLE_CHIPS);
const hiddenChips=values.slice(MAX_VISIBLE_CHIPS);
const hiddenCount=hiddenChips.length;
const[moreOpen,setMoreOpen]=useState(false);
const moreBtnRef=useRef(null);
const morePopRef=useRef(null);
useEffect(()=>{if(hiddenCount===0)setMoreOpen(false);},[hiddenCount]);
useEffect(()=>{if(!moreOpen)return;const h=e=>{if(moreBtnRef.current&&moreBtnRef.current.contains(e.target))return;if(morePopRef.current&&morePopRef.current.contains(e.target))return;setMoreOpen(false);};document.addEventListener("mousedown",h);return()=>document.removeEventListener("mousedown",h);},[moreOpen]);
useEffect(()=>{if(!o||!mapDivRef.current||mapRef.current||!window.L)return;const m=window.L.map(mapDivRef.current,{zoomControl:false,attributionControl:false,scrollWheelZoom:false}).setView([40.7306,-73.9352],11);window.L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png").addTo(m);mapRef.current=m;setTimeout(()=>m.invalidateSize(),60);return()=>{if(mapRef.current){mapRef.current.remove();mapRef.current=null;}markersRef.current=[];lastFitRef.current=null;};},[o]);
const markersRef=useRef([]);
const lastFitRef=useRef(null);
const findCoords=(loc,parent)=>{const key=parent?parent+"/"+loc:loc;for(const stName in STATE_LOCATIONS){const c=(STATE_LOCATIONS[stName].coords||{})[key];if(c)return c;}return null;};
useEffect(()=>{if(!mapRef.current||!window.L)return;markersRef.current.forEach(m=>m.remove());markersRef.current=[];if(!showMap)return;const parent=ctx.kind==="cityWithNbhd"?ctx.name:ctx.kind==="neighborhood"?ctx.parentCity:null;const bounds=[];filteredItems.forEach(([loc])=>{const c=findCoords(loc,parent);if(!c)return;const checked=values.includes(loc);const html='<div style="width:26px;height:26px;border-radius:6px;border:2px solid #5a52e0;background:'+(checked?"#5a52e0":"#fff")+';box-shadow:0 2px 4px rgba(15,23,32,.25);display:flex;align-items:center;justify-content:center;cursor:pointer;">'+(checked?'<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>':"")+"</div>";const icon=window.L.divIcon({className:"loc-pin",html:html,iconSize:[26,26],iconAnchor:[13,13]});const m=window.L.marker(c,{icon:icon}).addTo(mapRef.current);m.on("click",()=>toggleValue(loc));markersRef.current.push(m);bounds.push(c);});const fitKey=ctx.kind+"|"+(ctx.name||ctx.parentCity||"")+"|"+filteredItems.length;if(bounds.length&&fitKey!==lastFitRef.current){if(bounds.length>1)mapRef.current.fitBounds(bounds,{padding:[40,40],maxZoom:13});else mapRef.current.setView(bounds[0],12);lastFitRef.current=fitKey;}},[filteredItems,values,showMap,o,ctx.kind,ctx.name,ctx.parentCity]);
return<div ref={r} className="sw" style={{flex:2,minWidth:0,position:"relative"}}>
  <div className="sb" onClick={()=>{setO(true);iRef.current&&iRef.current.focus();}} style={{gap:8,height:36,padding:"0 12px",display:"flex",alignItems:"center",flexWrap:"nowrap",overflow:"hidden"}}>
    <div style={{display:"flex",alignItems:"stretch",gap:0,flexWrap:"nowrap",flex:1,minWidth:0,marginLeft:-12,marginRight:0,height:36}}>
      {visibleChips.map((loc,i)=><div key={loc} style={{display:"flex",alignItems:"stretch",maxWidth:"100%"}}>
        <div style={{display:"inline-flex",alignItems:"center",gap:6,maxWidth:"100%",fontSize:13,fontWeight:600,color:"#8c97a8",whiteSpace:"nowrap",padding:"0 12px",lineHeight:1,background:"#f5f7fb",borderRight:"1px solid #d9deee",height:"100%"}}>
          <span style={{overflow:"hidden",textOverflow:"ellipsis"}}>{loc}</span>
          <button type="button" onClick={e=>{e.stopPropagation();removeValue(loc);}} style={{display:"inline-flex",alignItems:"center",justifyContent:"center",width:14,height:14,borderRadius:999,border:"none",color:"#94a3b8",cursor:"pointer",transition:"background .15s,color .15s",background:"transparent",padding:0,marginLeft:2}} onMouseEnter={e=>{e.currentTarget.style.background="#e0e7ff";e.currentTarget.style.color="var(--primary)";}} onMouseLeave={e=>{e.currentTarget.style.background="transparent";e.currentTarget.style.color="#94a3b8";}}><Ic name="X" size={10}/></button>
        </div>
      </div>)}
      {hiddenCount>0&&<div style={{position:"relative",display:"flex",alignItems:"stretch"}}><button ref={moreBtnRef} type="button" onClick={e=>{e.stopPropagation();setMoreOpen(v=>!v);}} style={{display:"inline-flex",alignItems:"center",gap:4,fontSize:13,fontWeight:600,color:"#8c97a8",whiteSpace:"nowrap",padding:"0 12px",lineHeight:1,background:moreOpen?"#eaeef9":"#f5f7fb",border:"none",borderRight:"1px solid #d9deee",cursor:"pointer",fontFamily:"'Open Sans',sans-serif",height:"100%"}} onMouseEnter={e=>{e.currentTarget.style.background="#eaeef9";}} onMouseLeave={e=>{e.currentTarget.style.background=moreOpen?"#eaeef9":"#f5f7fb";}}>+{hiddenCount} more</button>
        {moreOpen&&(()=>{const br=moreBtnRef.current?.getBoundingClientRect();return<div ref={morePopRef} onClick={e=>e.stopPropagation()} style={{position:"fixed",top:(br?br.bottom+6:0),left:(br?br.left:0),minWidth:220,maxWidth:320,background:"#fff",border:"1px solid #d9deee",borderRadius:8,boxShadow:"0 12px 28px rgba(15,23,32,.14)",padding:6,zIndex:1200,display:"flex",flexDirection:"column",gap:4}}>
          {hiddenChips.map(loc=><div key={loc} style={{display:"flex",alignItems:"center",gap:6,padding:"4px 6px",borderRadius:6,transition:"background .12s"}} onMouseEnter={e=>e.currentTarget.style.background="#f5f7fb"} onMouseLeave={e=>e.currentTarget.style.background="transparent"}>
            <span style={{flex:1,fontSize:12,fontWeight:600,color:"#8c97a8",whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>{loc}</span>
            <button type="button" onClick={e=>{e.stopPropagation();removeValue(loc);}} style={{display:"inline-flex",alignItems:"center",justifyContent:"center",width:18,height:18,borderRadius:999,border:"none",color:"#94a3b8",cursor:"pointer",background:"transparent",padding:0,flexShrink:0}} onMouseEnter={e=>{e.currentTarget.style.background="#eef2ff";e.currentTarget.style.color="var(--primary)";}} onMouseLeave={e=>{e.currentTarget.style.background="transparent";e.currentTarget.style.color="#94a3b8";}}><Ic name="X" size={10}/></button>
          </div>)}
        </div>;})()}
      </div>}
      <input ref={iRef} value={q} onFocus={()=>setO(true)} onChange={e=>{setQ(e.target.value);setO(true);}} onKeyDown={e=>{if(e.key==="Backspace"&&!q&&values.length){removeValue(values[values.length-1]);}}} placeholder={values.length?"Add Location":"Enter Location"} style={{border:"none",outline:"none",fontSize:13,color:"#334155",background:"transparent",flex:1,minWidth:60,width:"100%",fontFamily:"'Open Sans',sans-serif",padding:values.length?"0 12px":"0",alignSelf:"stretch"}}/>
    </div>
  </div>
  {o&&<div style={{position:"fixed",top:dropPos?.top||0,left:dropPos?.left||0,right:dropPos?.right||0,opacity:dropPos?1:0,background:"#fff",border:"1px solid #d9deee",borderRadius:10,boxShadow:"0 16px 32px rgba(15,23,32,.12)",zIndex:90,overflow:"hidden",transition:"right .3s cubic-bezier(.4,0,.2,1)"}}>
    <div style={{display:"flex",minHeight:300,alignItems:"stretch"}}>
      <div style={{flex:showMap?"1 1 50%":"1 1 100%",display:"flex",flexDirection:"column",borderRight:showMap?"1px solid #e2e8f0":"none",transition:"flex-basis .3s cubic-bezier(.4,0,.2,1)"}}>
        <div style={{padding:"14px 20px",display:"flex",flexDirection:"column",flex:1}}>
          <div style={{fontSize:12,color:"#64748b",marginBottom:12,fontWeight:600,display:"flex",alignItems:"baseline",gap:6,position:"relative"}}>{values.length>1?<div ref={hdrRef} style={{position:"relative",display:"inline-flex",alignItems:"baseline",gap:6}}><div onClick={()=>setHdrOpen(v=>!v)} style={{display:"inline-flex",alignItems:"center",gap:6,cursor:"pointer",userSelect:"none"}}>{panelContext.header.prefix&&<span>{panelContext.header.prefix}</span>}<span style={{color:"#334155"}}>{panelContext.header.emphasis}</span>{panelContext.header.suffix&&<span>{panelContext.header.suffix}</span>}<svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="#94a3b8" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" style={{transform:hdrOpen?"rotate(180deg)":"none",transition:"transform .15s"}}><polyline points="6 9 12 15 18 9"/></svg></div>{hdrOpen&&<div style={{position:"absolute",top:"calc(100% + 6px)",left:0,minWidth:200,background:"#fff",border:"1px solid #d9deee",borderRadius:8,boxShadow:"0 12px 28px rgba(15,23,32,.14)",padding:6,zIndex:130,display:"flex",flexDirection:"column",gap:2}}>{values.map(v=>{const isActive=v===primary;return<div key={v} onClick={()=>{setActivePrimary(v);setHdrOpen(false);}} style={{padding:"6px 10px",borderRadius:5,fontSize:12,fontWeight:isActive?700:500,color:isActive?"var(--primary)":"#334155",background:isActive?"#eef2ff":"transparent",cursor:"pointer",whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}} onMouseEnter={e=>{if(!isActive)e.currentTarget.style.background="#f5f7fb";}} onMouseLeave={e=>{if(!isActive)e.currentTarget.style.background="transparent";}}>{headerLabel(v)}</div>;})}</div>}</div>:<>{panelContext.header.prefix&&<span>{panelContext.header.prefix}</span>}<span style={{color:"#334155"}}>{panelContext.header.emphasis}</span>{panelContext.header.suffix&&<span>{panelContext.header.suffix}</span>}</>}{panelContext.showDistance&&<span style={{marginLeft:"auto",fontSize:11,fontWeight:600,color:"#94a3b8",letterSpacing:".04em",textTransform:"uppercase"}}>Miles</span>}</div>
          <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",columnGap:20,rowGap:10,flex:1,overflowY:"auto",maxHeight:220,alignContent:"start"}}>
            {filteredItems.length?filteredItems.map(([loc,dist])=>{const checked=values.includes(loc);return<label key={loc} style={{display:"flex",alignItems:"center",gap:8,cursor:"pointer",fontSize:12,color:"#334155"}}>
              <div onClick={e=>{e.preventDefault();toggleValue(loc);}} style={{width:14,height:14,border:checked?"1.5px solid var(--primary)":"1.5px solid #cbd5e1",borderRadius:2,background:checked?"var(--primary)":"#fff",display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0}}>{checked&&<svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3"><polyline points="20 6 9 17 4 12"/></svg>}</div>
              <span onClick={()=>toggleValue(loc)} style={{flex:1,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{loc} <span style={{color:"#94a3b8"}}>({countFor(loc)})</span></span>
              {panelContext.showDistance&&<span style={{flexShrink:0,fontSize:12,color:"#94a3b8",fontVariantNumeric:"tabular-nums"}}>{dist!=null?dist.toFixed(2):""}</span>}
            </label>;}):<div style={{gridColumn:"1 / -1",fontSize:12,color:"#94a3b8",padding:"8px 0"}}>No matches</div>}
          </div>
        </div>
        <div style={{padding:"14px 20px",background:"#e6e9f0",borderTop:"1px solid #d4d4e8",display:"flex",alignItems:"center",justifyContent:"center",gap:10,flexShrink:0}}>
          <button type="button" onClick={()=>setO(false)} onMouseEnter={e=>{if(hasNewLocation){e.currentTarget.style.background="var(--primary)";e.currentTarget.style.color="#fff";e.currentTarget.style.borderColor="var(--primary)";}}} onMouseLeave={e=>{e.currentTarget.style.background="#f8f9fb";e.currentTarget.style.color="#a0a8b8";e.currentTarget.style.borderColor="#b0b8c4";}} style={{height:34,padding:"0 18px",borderRadius:5,border:"1px solid #b0b8c4",background:"#f8f9fb",fontSize:11,fontWeight:600,letterSpacing:".04em",color:"#a0a8b8",cursor:hasNewLocation?"pointer":"default",transition:"all .15s",opacity:hasNewLocation?1:.45,fontFamily:"'Open Sans',sans-serif",textTransform:"uppercase"}}>SEARCH</button>
        </div>
      </div>
      <div ref={mapDivRef} style={{flex:showMap?"1 1 50%":"0 0 0%",minHeight:300,background:"#e5e7eb",overflow:"hidden",transition:"flex-basis .3s cubic-bezier(.4,0,.2,1)"}}/>
    </div>
  </div>}
</div>;}

function AmenitiesFilter({selected,onChange}){
const r=useRef(null);const[o,setO]=useDrop(r);const toggleAmenity=v=>onChange(selected.includes(v)?selected.filter(x=>x!==v):[...selected,v]);
return<div className="fdd" ref={r}>
  <div className={"ftrig"+(o?" open":"")} onClick={()=>setO(!o)} style={o?{borderRadius:6,borderBottomColor:"#d4d4e8"}:null}>
    <div style={{display:"flex",alignItems:"center",gap:8,overflow:"hidden",flex:1}}>
      {selected.length?<span style={{fontSize:12,color:TXT,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>{selected.join(" | ")}</span>:<span style={{color:"#94a3b8",fontSize:13}}>Amenities</span>}
    </div>
    <div style={{display:"flex",alignItems:"center",gap:2}}>
      {selected.length>0&&<span className="fclear" onClick={e=>{e.stopPropagation();onChange([]);}}><Ic name="X" size={14}/></span>}
      <span style={{color:"#94a3b8",transition:"transform .2s",transform:o?"rotate(180deg)":"",display:"flex"}}><Ic name="ChevronDown" size={15}/></span>
    </div>
  </div>
  {o&&<div className="fmenu" style={{width:680,maxWidth:"min(680px,calc(100vw - 48px))",left:"auto",right:0,padding:"12px 14px 14px",top:"calc(100% + 6px)",borderTop:"1px solid #d4d4e8",borderRadius:10,boxShadow:"0 12px 28px rgba(15,23,32,.14)"}}>
    <div style={{display:"grid",gridTemplateColumns:"repeat(3,minmax(0,1fr))",columnGap:26,rowGap:12}}>
      {LISTING_AMENITIES.map(x=>{const active=selected.includes(x);return<div key={x} onClick={()=>toggleAmenity(x)} style={{display:"flex",alignItems:"center",gap:10,cursor:"pointer",fontSize:12,color:active?TXTNAME:TXT,fontWeight:active?600:400,padding:"2px 0"}}>
        <div style={{width:18,height:18,border:"1px solid #cbd5e1",background:"#fff",display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0}}>{active&&CHKSVG}</div>
        <span>{x}</span>
      </div>;})}
    </div>
  </div>}
</div>;}

function AmenitiesPanel({selected,onChange}){
const toggleAmenity=v=>onChange(selected.includes(v)?selected.filter(x=>x!==v):[...selected,v]);
const rows=[];for(let i=0;i<LISTING_AMENITIES.length;i+=2)rows.push([LISTING_AMENITIES[i],LISTING_AMENITIES[i+1]]);
const cell=x=>{if(!x)return<div/>;const active=selected.includes(x);return<div className="fopt" style={{borderBottom:"none"}} onClick={()=>toggleAmenity(x)}>
  <div className="fchk" style={{flexShrink:0}}>{active&&CHKSVG}</div>
  <span style={{color:active?TXTNAME:TXT,fontWeight:active?600:400}}>{x}</span>
</div>;};
return<div>
  {rows.map((row,i)=><div key={i} style={{display:"grid",gridTemplateColumns:"1fr 1fr",borderBottom:i<rows.length-1?"1px solid #e8eaef":"none"}}>
    {cell(row[0])}
    {cell(row[1])}
  </div>)}
</div>;}

function VirtualFilter({selected,onChange}){
const r=useRef(null);const[o,setO]=useDrop(r);const toggleVirtual=v=>onChange(selected.includes(v)?selected.filter(x=>x!==v):[...selected,v]);
return<div className="fdd" ref={r}>
  <div className={"ftrig"+(o?" open":"")} onClick={()=>setO(!o)}>
    <div style={{display:"flex",alignItems:"center",gap:8,overflow:"hidden",flex:1}}>
      <Ic name="Video" size={15}/>
      {selected.length?<span style={{fontSize:12,color:TXT,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>{selected.join(" | ")}</span>:<span style={{color:"#94a3b8",fontSize:13}}>Virtual</span>}
    </div>
    <div style={{display:"flex",alignItems:"center",gap:2}}>
      {selected.length>0&&<span className="fclear" onClick={e=>{e.stopPropagation();onChange([]);}}><Ic name="X" size={14}/></span>}
      <span style={{color:"#94a3b8",transition:"transform .2s",transform:o?"rotate(180deg)":"",display:"flex"}}><Ic name="ChevronDown" size={15}/></span>
    </div>
  </div>
  {o&&<div className="fmenu" style={{width:240,maxWidth:"min(240px,calc(100vw - 48px))",left:"auto",right:0,padding:"12px 14px 14px"}}>
    <div style={{display:"flex",flexDirection:"column",gap:12}}>
      {LISTING_VIRTUAL.map(x=>{const active=selected.includes(x);return<div key={x} onClick={()=>toggleVirtual(x)} style={{display:"flex",alignItems:"center",gap:10,cursor:"pointer",fontSize:12,color:active?TXTNAME:TXT,fontWeight:active?600:400,padding:"2px 0"}}>
        <div style={{width:18,height:18,border:"1px solid #cbd5e1",background:"#fff",display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0}}>{active&&CHKSVG}</div>
        <span>{x}</span>
      </div>;})}
    </div>
  </div>}
</div>;}

function VirtualPanel({selected,onChange}){
const toggleVirtual=v=>onChange(selected.includes(v)?selected.filter(x=>x!==v):[...selected,v]);
return<div>
  {LISTING_VIRTUAL.map(x=>{const active=selected.includes(x);return<div key={x} className="fopt" onClick={()=>toggleVirtual(x)}>
    <div className="fchk" style={{flexShrink:0}}>{active&&CHKSVG}</div>
    <span style={{color:active?TXTNAME:TXT,fontWeight:active?600:400}}>{x}</span>
  </div>;})}
</div>;}

function KeywordFilter({value,onChange}){
const r=useRef(null);const[o,setO]=useDrop(r);
return<div className="fdd" ref={r}>
  <div className={"ftrig"+(o?" open":"")} onClick={()=>setO(!o)}>
    <div style={{display:"flex",alignItems:"center",gap:8,overflow:"hidden",flex:1}}>
      <Ic name="Search" size={15}/>
      {value?<span style={{fontSize:12,color:TXT,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>{value}</span>:<span style={{color:"#94a3b8",fontSize:13}}>Keyword</span>}
    </div>
    <div style={{display:"flex",alignItems:"center",gap:2}}>
      {value&&<span className="fclear" onClick={e=>{e.stopPropagation();onChange("");}}><Ic name="X" size={14}/></span>}
      <span style={{color:"#94a3b8",transition:"transform .2s",transform:o?"rotate(180deg)":"",display:"flex"}}><Ic name="ChevronDown" size={15}/></span>
    </div>
  </div>
  {o&&<div className="fmenu" style={{width:420,maxWidth:"min(420px,calc(100vw - 48px))",left:"auto",right:0,padding:"12px 14px 14px"}}>
    <input value={value} onChange={e=>onChange(e.target.value)} placeholder="Enter Keyword" autoFocus style={{width:"100%",height:42,border:"1px solid #d5d9e2",borderRadius:6,padding:"0 14px",fontSize:13,color:"#334155",outline:"none",fontFamily:"'Open Sans',sans-serif"}}/>
  </div>}
</div>;}

function KeywordPanel({value,onChange}){
return<div style={{padding:"12px"}}><input value={value} onChange={e=>onChange(e.target.value)} placeholder="Enter Keyword" autoFocus style={{width:"100%",height:42,border:"1px solid #d5d9e2",borderRadius:6,padding:"0 14px",fontSize:13,color:"#334155",outline:"none",fontFamily:"'Open Sans',sans-serif"}}/></div>;}

function OptionListPanel({options,value,onChange,multi}){
const selected=multi?(Array.isArray(value)?value:[]):[];
return<div>
  {options.map(x=>{const active=multi?selected.includes(x):value===x;return<div key={x} className="fopt" onClick={()=>onChange(multi?(active?selected.filter(v=>v!==x):[...selected,x]):x)}>
    {multi&&<div className="fchk" style={{flexShrink:0}}>{active&&CHKSVG}</div>}
    <span style={{color:active?TXTNAME:TXT,fontWeight:active?600:400}}>{x}</span>
  </div>;})}
</div>;}

function RangePanel({value,onChange,max,step,placeholderMin,placeholderMax,showCurrency,parseMode}){
const norm=useMemo(()=>typeof value==="object"&&value?{min:Math.max(0,Math.min(value.min??0,max)),max:Math.max(0,Math.min(value.max??max,max))}:{min:0,max:max},[value,max]);
const applyDraft=next=>onChange(next.min<=0&&next.max>=max?"":{min:Math.min(next.min,next.max),max:Math.max(next.min,next.max)});
const parseValue=raw=>{const cleaned=(raw||"").replace(parseMode==="float"?/[^0-9.]/g:/[^0-9]/g,"");const n=parseMode==="float"?parseFloat(cleaned):parseInt(cleaned,10);return Number.isFinite(n)?n:null;};
return<div style={{display:"flex",flexDirection:"column",gap:16,padding:"12px"}}>
  {showCurrency&&<div style={{fontSize:12,color:"#64748b"}}>Currency: <span style={{color:"#0f1f75",fontWeight:600}}>USD</span></div>}
  <div style={{position:"relative",height:24,display:"flex",alignItems:"center"}}>
    <div style={{position:"absolute",left:0,right:0,height:8,borderRadius:999,background:"#dbe2f1"}}/>
    <div style={{position:"absolute",left:(norm.min/max*100)+"%",right:(100-norm.max/max*100)+"%",height:8,borderRadius:999,background:"#11135d"}}/>
    <div style={{position:"absolute",left:`calc(${norm.min/max*100}% - 7px)`,width:14,height:14,borderRadius:"50%",background:"#fff",border:"1px solid #cbd5e1",boxShadow:"0 1px 3px rgba(0,0,0,.12)"}}/>
    <div style={{position:"absolute",left:`calc(${norm.max/max*100}% - 7px)`,width:14,height:14,borderRadius:"50%",background:"#fff",border:"1px solid #cbd5e1",boxShadow:"0 1px 3px rgba(0,0,0,.12)"}}/>
    <input type="range" min="0" max={max} step={step} value={norm.min} onChange={e=>applyDraft({min:Math.min(+e.target.value,norm.max),max:norm.max})} style={{position:"absolute",inset:0,opacity:0,cursor:"pointer"}}/>
    <input type="range" min="0" max={max} step={step} value={norm.max} onChange={e=>applyDraft({min:norm.min,max:Math.max(+e.target.value,norm.min)})} style={{position:"absolute",inset:0,opacity:0,cursor:"pointer"}}/>
  </div>
  <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:14}}>
    <input value={norm.min?norm.min.toLocaleString():""} placeholder={placeholderMin} onChange={e=>{const n=parseValue(e.target.value);applyDraft({min:n===null?0:Math.min(n,norm.max),max:norm.max});}} style={{height:42,border:"1px solid #d5d9e2",borderRadius:6,padding:"0 14px",fontSize:13,color:"#334155",outline:"none",minWidth:0}}/>
    <input value={norm.max<max?norm.max.toLocaleString():""} placeholder={placeholderMax} onChange={e=>{const n=parseValue(e.target.value);applyDraft({min:norm.min,max:n===null?max:Math.max(n,norm.min)});}} style={{height:42,border:"1px solid #d5d9e2",borderRadius:6,padding:"0 14px",fontSize:13,color:"#334155",outline:"none",minWidth:0}}/>
  </div>
</div>;}

function AcresPanel({value,onChange}){
return<RangePanel value={value} onChange={onChange} max={ACRES_PANEL_MAX} step={ACRES_PANEL_STEP} placeholderMin="Minimum" placeholderMax="Maximum" parseMode="float"/>;}

function MoreFilters({items,activeCount}){
const r=useRef(null);const[o,setO]=useDrop(r);const[openKey,setOpenKey]=useState("");
return<div className="fdd" ref={r} style={{flex:"0 0 120px",minWidth:120,maxWidth:120}}>
  <div className={"ftrig"+(o?" open":"")} onClick={()=>setO(!o)} style={o?{borderRadius:6,borderBottomColor:"#d4d4e8"}:null}>
    <div style={{display:"flex",alignItems:"center",gap:8,overflow:"hidden",flex:1}}>
      <span style={{fontSize:13,color:activeCount?TXT:"#94a3b8",fontWeight:activeCount?600:400,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>More{activeCount?` (${activeCount})`:""}</span>
    </div>
    <span style={{color:"#94a3b8",transition:"transform .2s",transform:o?"rotate(180deg)":"",display:"flex"}}><Ic name="ChevronDown" size={15}/></span>
  </div>
  {o&&<div className="fmenu" style={{width:320,maxWidth:"min(360px,calc(100vw - 48px))",left:"auto",right:0,padding:"12px",overflowY:"auto",overflowX:"hidden",maxHeight:"min(calc(100vh - 180px),720px)",top:"calc(100% + 6px)",borderTop:"1px solid #d4d4e8",borderRadius:10,boxShadow:"0 12px 28px rgba(15,23,32,.14)",background:"#eef1f6"}}>
    <div style={{display:"flex",flexDirection:"column",gap:10}}>
      {items.map(item=>{const isOpen=openKey===item.key;return<div key={item.key} style={{minWidth:0,border:"1px solid #d4d4e8",borderRadius:6,background:"#fff",overflow:"hidden"}}>
        <button type="button" onClick={()=>setOpenKey(k=>k===item.key?"":item.key)} style={{width:"100%",display:"flex",alignItems:"center",gap:8,padding:"7px 12px",minHeight:36,border:"none",background:"transparent",cursor:"pointer",textAlign:"left",fontFamily:"'Open Sans',sans-serif"}}>
          <span style={{flex:1,fontSize:13,color:item.active?TXTNAME:"#94a3b8",fontWeight:item.active?600:400}}>{item.label}</span>
          <Ic name="ChevronDown" size={15} style={{color:"#94a3b8",transform:isOpen?"rotate(180deg)":"none",transition:"transform .15s"}}/>
        </button>
        {isOpen&&<div style={{borderTop:"1px solid #e8eaef"}}>{item.content}</div>}
      </div>;})}
    </div>
  </div>}
</div>;}

const DEFAULT_RELATIONSHIPS=["Primary","Spouse","Partner","Co-Signer","Attorney","Family Member","Other"];

function DeletePrimaryModal({open,onClose,personName,people,onDeletePerson,onDeleteContact}){
const[tab,setTab]=useState("person");const[sel,setSel]=useState("");const ddRef=useRef(null);const[ddOpen,setDdOpen]=useDrop(ddRef);
if(!open)return null;
const others=people.filter(p=>p.role!=="Primary");
const hasTabs=others.length>0;
const RC="#ef4444";const RCL="#fef2f2";
const showPerson=hasTabs&&tab==="person";const showContact=!hasTabs||tab==="contact";
const onConfirm=()=>{if(showPerson){if(!sel)return;onDeletePerson(sel);onClose();}else{onDeleteContact();onClose();}};
const PERSON_IC=<Ic name="TabUser" size={16} style={{color:"#fff"}}/>;
const MEETING_IC=<svg width="20" height="20" viewBox="0 0 24 24" fill="#fff" style={{flexShrink:0}}><path d="M16 11c1.66 0 2.99-1.34 2.99-3S17.66 5 16 5c-1.66 0-3 1.34-3 3s1.34 3 3 3zm-8 0c1.66 0 2.99-1.34 2.99-3S9.66 5 8 5C6.34 5 5 6.34 5 8s1.34 3 3 3zm0 2c-2.33 0-7 1.17-7 3.5V19h14v-2.5c0-2.33-4.67-3.5-7-3.5zm8 0c-.29 0-.62.02-.97.05 1.16.84 1.97 1.97 1.97 3.45V19h6v-2.5c0-2.33-4.67-3.5-7-3.5z"/></svg>;
const headerIcon=showContact||!hasTabs?MEETING_IC:PERSON_IC;
const headerTitle=showContact||!hasTabs?"Delete Contact":"Delete Person";
const contactRedText=personName+" & "+others.length+" Additional "+(others.length===1?"Person":"People");
const SP=24;
return<div style={{position:"fixed",inset:0,zIndex:400,display:"flex",alignItems:"flex-start",justifyContent:"center",paddingTop:"22vh",background:"rgba(0,0,0,.35)"}} onClick={onClose}>
  <div style={{width:340,background:"#fff",borderRadius:12,boxShadow:"0 20px 60px rgba(0,0,0,.2)"}} onClick={e=>e.stopPropagation()}>
    <div style={{background:RC,padding:"12px 16px",display:"flex",alignItems:"center",gap:8,position:"relative",borderRadius:"12px 12px 0 0",WebkitFontSmoothing:"antialiased"}}>
      {headerIcon}
      <span style={{fontSize:13,fontWeight:700,color:"#fff",letterSpacing:".5px",textTransform:"uppercase"}}>{headerTitle}</span>
      <div style={{marginLeft:"auto",cursor:"pointer",color:"rgba(255,255,255,.85)",display:"flex",borderRadius:4,padding:2,transition:"all .15s"}} onMouseEnter={e=>{e.currentTarget.style.color="#fff";e.currentTarget.style.background="rgba(255,255,255,.15)";}} onMouseLeave={e=>{e.currentTarget.style.color="rgba(255,255,255,.85)";e.currentTarget.style.background="transparent";}} onClick={onClose}><Ic name="X" size={15}/></div>
    </div>
    {hasTabs&&<div style={{display:"flex",flexShrink:0,borderBottom:"1px solid #d4a0a0"}}>{[["person","Person"],["contact","Contact"]].map((t,idx)=>{const a=tab===t[0];return<div key={t[0]} onClick={()=>{setTab(t[0]);setSel("");setDdOpen(false);}} style={{flex:1,display:"flex",alignItems:"center",justifyContent:"center",padding:"13px 8px",cursor:"pointer",fontSize:9.5,fontWeight:a?700:600,color:a?RC:TXTSUB,background:a?RCL:"#eceef2",letterSpacing:".3px",textTransform:"uppercase",transition:"all .15s",borderRight:idx===0?"1px solid #d4a0a0":"none"}} onMouseEnter={e=>{if(!a)e.currentTarget.style.background="#e2e5eb";}} onMouseLeave={e=>{if(!a)e.currentTarget.style.background="#eceef2";}}><span>{t[1]}</span></div>;})}</div>}
    <div style={{padding:SP+"px 20px",textAlign:"center"}}>
      <div style={{fontSize:12,fontWeight:700,color:RC,letterSpacing:".3px",marginBottom:6}}>{showContact&&hasTabs?contactRedText:personName}</div>
      {showPerson&&<>
        <div style={{fontSize:12,fontWeight:400,color:TXTSUB,lineHeight:1.5,marginBottom:SP-6}}>Delete this Primary Contact?</div>
        <div style={{fontSize:11,fontWeight:600,color:"#94a3b8",letterSpacing:".3px",marginBottom:6,textTransform:"uppercase"}}>New Primary Contact</div>
        <div ref={ddRef} style={{position:"relative",width:"100%",maxWidth:190,margin:"0 auto"}}>
          <div style={{display:"flex",alignItems:"center",height:34,border:"1px solid #d4d4e8",borderRadius:ddOpen?"5px 5px 0 0":5,background:"#fff",cursor:"pointer",fontSize:12,color:sel?TXT:"#94a3b8",fontFamily:"'Open Sans',sans-serif",transition:"border-radius .15s",textAlign:"left"}} onClick={()=>setDdOpen(!ddOpen)}>
            <span style={{flex:1,padding:"0 10px",overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{sel?others.find(p=>p.id===sel)?.name||"Select":"Select"}</span>
            <span style={{display:"flex",alignItems:"center",justifyContent:"center",width:30,flexShrink:0,color:"#94a3b8",transition:"transform .2s",transform:ddOpen?"rotate(180deg)":""}}><Ic name="ChevronDown" size={13}/></span>
          </div>
          {ddOpen&&<div style={{position:"absolute",left:0,right:0,top:"100%",background:"#fff",border:"1px solid #d4d4e8",borderTop:"none",borderRadius:"0 0 5px 5px",zIndex:10,maxHeight:209,overflowY:"auto",boxShadow:"0 4px 12px rgba(0,0,0,.08)"}}>
            {others.map((p,idx,arr)=><React.Fragment key={p.id}>
              <div style={{display:"flex",alignItems:"center",height:34,padding:"0 10px",fontSize:12,color:TXT,cursor:"pointer",transition:"background .15s"}} onMouseEnter={e=>{e.currentTarget.style.background="#fef2f2";}} onMouseLeave={e=>{e.currentTarget.style.background="";}} onClick={()=>{setSel(p.id);setDdOpen(false);}}>{p.name||"Unnamed"}</div>
              {idx<arr.length-1&&<div style={{height:1,background:"#e8eaef"}}/>}
            </React.Fragment>)}
          </div>}
        </div>
      </>}
      {showContact&&<div style={{fontSize:12,fontWeight:400,color:TXTSUB,lineHeight:1.5}}>{hasTabs?"Delete this Contact, All People & Related Activity?":"Delete this Contact & Related Activity?"}</div>}
    </div>
    <div style={{borderTop:"1px solid #e2e8f0",background:"#eef1f6",borderRadius:"0 0 12px 12px",padding:"14px 20px",display:"flex",justifyContent:"center",gap:10}}>
      <button style={{padding:"6px 0",width:72,borderRadius:6,border:"1px solid #d5d9e2",background:"#fff",fontSize:12,fontWeight:600,color:TXT,cursor:"pointer",fontFamily:"'Open Sans',sans-serif",transition:"all .15s",textAlign:"center"}} onMouseEnter={e=>{e.currentTarget.style.background="#5a52e0";e.currentTarget.style.color="#fff";e.currentTarget.style.borderColor="#5a52e0";}} onMouseLeave={e=>{e.currentTarget.style.background="#fff";e.currentTarget.style.color=TXT;e.currentTarget.style.borderColor="#d5d9e2";}} onClick={onClose}>No</button>
      <button style={{padding:"6px 0",width:72,borderRadius:6,border:"1px solid #d5d9e2",background:"#fff",fontSize:12,fontWeight:600,color:showPerson&&!sel?"#ccc":TXT,cursor:showPerson&&!sel?"not-allowed":"pointer",fontFamily:"'Open Sans',sans-serif",transition:"all .15s",textAlign:"center",opacity:showPerson&&!sel?.5:1}} onMouseEnter={e=>{if(showPerson&&!sel)return;e.currentTarget.style.background=RC;e.currentTarget.style.color="#fff";e.currentTarget.style.borderColor=RC;}} onMouseLeave={e=>{if(showPerson&&!sel)return;e.currentTarget.style.background="#fff";e.currentTarget.style.color=TXT;e.currentTarget.style.borderColor="#d5d9e2";}} onClick={onConfirm}>Yes</button>
    </div>
  </div>
</div>;}

function PersonCard({person,idx,total,onUpdate,onRemove,onOpenMove,onOpenDelete,activities,contactId,onRoleChange,roles,onManageRoles,displayAs,onToggleDisplay,onActionClick}){
const ADDR_KEYS=["address","city","state","zip"];
const pSv=(k,v)=>{if(k==="country"&&v)window._lastCountry=v;const next={...person,[k]:v};if(ADDR_KEYS.includes(k)&&v&&!person.country&&window._lastCountry)next.country=window._lastCountry;onUpdate(next);};
const[activeField,setActiveField]=useState(null);const[hdrHov,setHdrHov]=useState(false);const stateRef=useRef({});const zipRef=useRef({});
const[personMenuOpen,setPersonMenuOpen]=useState(false);const[personHov,setPersonHov]=useState(false);const personMenuRef=useRef(null);
useEffect(()=>{if(!personMenuOpen)return;const h=e=>{if(personMenuRef.current&&!personMenuRef.current.contains(e.target))setPersonMenuOpen(false);};document.addEventListener("mousedown",h);return()=>document.removeEventListener("mousedown",h);},[personMenuOpen]);
const[socialHov,setSocialHov]=useState(false);const[emailErr,setEmailErr]=useState(false);const[socialErr,setSocialErr]=useState(false);const[phone1Err,setPhone1Err]=useState(false);const[phone2Err,setPhone2Err]=useState(false);
const fmtBday=(v)=>{const m=v.match(/^(\d{4})-(\d{2})-(\d{2})$/);return m?m[2]+"/"+m[3]+"/"+m[1].slice(2):v;};
const editBday=(v)=>{const m=v.match(/^(\d{4})-(\d{2})-(\d{2})$/);return m?m[2]+"/"+m[3]+"/"+m[1].slice(2):v;};
const parseBday=(v)=>{const m=v.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})$/);if(!m)return v;const yr=m[3].length===2?(parseInt(m[3])>50?"19":"20")+m[3]:m[3];return yr+"-"+m[1].padStart(2,"0")+"-"+m[2].padStart(2,"0");};
const ini=person.name?person.name.split(" ").map(w=>w[0]).join("").slice(0,2):"?";
const HC="#94a3b8";
const CONNECT_ICON_F=<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke={HC} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><circle cx="18" cy="5" r="3.5" fill={HC} stroke="none"/><circle cx="6" cy="12" r="3.5" fill={HC} stroke="none"/><circle cx="18" cy="19" r="3.5" fill={HC} stroke="none"/><line x1="8.7" y1="10.7" x2="15.3" y2="6.3" stroke={HC} strokeWidth="1.2"/><line x1="8.7" y1="13.3" x2="15.3" y2="17.7" stroke={HC} strokeWidth="1.2"/></svg>;
const ADDR_ICON_F=<svg width="15" height="15" viewBox="0 0 24 24" fill={HC} stroke="none"><path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5a2.5 2.5 0 110-5 2.5 2.5 0 010 5z"/></svg>;
const HDR_LBL={fontSize:11,fontWeight:600,color:HC,textTransform:"uppercase",letterSpacing:".5px"};
const BR="1px solid #e8eaef";
const W="#fff";const A="#f9fafb";
const CL=(bg,right)=>({background:bg,padding:"0 14px",borderBottom:BR,display:"flex",alignItems:"center",...(right?{borderRight:BR}:{})});
const PhIcon=({type})=>type==="mobile"?<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#b0b8c4" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" style={{flexShrink:0}}><rect x="6" y="2" width="12" height="20" rx="2"/><line x1="10" y1="18" x2="14" y2="18"/></svg>:<svg width="13" height="13" viewBox="0 0 24 24" fill="#b0b8c4" stroke="none" style={{flexShrink:0,transform:"rotate(15deg)"}}><path d="M6.62 10.79c1.44 2.83 3.76 5.15 6.59 6.59l2.2-2.2c.27-.27.67-.36 1.02-.24 1.12.37 2.33.57 3.57.57.55 0 1 .45 1 1V20c0 .55-.45 1-1 1-9.39 0-17-7.61-17-17 0-.55.45-1 1-1h3.5c.55 0 1 .45 1 1 0 1.25.2 2.45.57 3.57.11.35.03.74-.25 1.02l-2.2 2.2z"/></svg>;
const CARD_WRAP={background:"#fff",borderRadius:10,border:"1px solid #d5d9e2",overflow:"hidden",boxShadow:"0 1px 3px rgba(0,0,0,.04)"};
const HDR_BAR={display:"flex",alignItems:"center",padding:"6px 16px",background:"#eef1f6",minHeight:42,boxSizing:"border-box",borderBottom:"1px solid #d5d9e2",borderRadius:"9px 9px 0 0"};
const RW=(bg,active)=>({background:active?"#fff":bg,padding:"0 16px",display:"flex",alignItems:"center",minHeight:42,borderBottom:"1px solid #e5e7eb",position:"relative",outline:active?"2px solid #5a52e0":"none",outlineOffset:"-1px",zIndex:active?3:"auto"});
const RW_LAST=(bg,active)=>({background:active?"#fff":bg,padding:"0 16px",display:"flex",alignItems:"center",minHeight:42,borderRadius:"0 0 9px 9px",position:"relative",outline:active?"2px solid #5a52e0":"none",outlineOffset:"-1px",zIndex:active?3:"auto"});
const roleRef=useRef(null);
const[roleOpen,setRoleOpen]=useDrop(roleRef);
const role=person.role||"";
const isPrimary=role==="Primary";
const STAR=<svg width="14" height="14" viewBox="0 0 24 24" fill="#F4BD58" stroke="none"><path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"/></svg>;
const filtered=(roles||DEFAULT_RELATIONSHIPS).filter(r=>r!==role);
const CARD_WRAP_ROLE=(roleOpen||(isPrimary&&onToggleDisplay)||activeField||hdrHov)?{...CARD_WRAP,overflow:"visible"}:CARD_WRAP;
return<div style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:24}}>
  <div style={CARD_WRAP_ROLE} onMouseEnter={()=>setHdrHov(true)} onMouseLeave={()=>setHdrHov(false)}>
    <div style={{...HDR_BAR,position:"relative"}}>
      {(()=>{const active=personHov||personMenuOpen;const avColor=active?"#5a52e0":"#a0a8b8";return<div ref={personMenuRef} onClick={()=>setPersonMenuOpen(o=>!o)} onMouseEnter={()=>setPersonHov(true)} onMouseLeave={()=>setPersonHov(false)} style={{display:"flex",alignItems:"center",cursor:"pointer",minWidth:0,flexShrink:1,position:"relative"}}>
        <div style={{width:30,height:30,borderRadius:"50%",background:"#fff",border:"1.5px solid #d5d9e2",display:"flex",alignItems:"center",justifyContent:"center",fontSize:10,fontWeight:700,color:avColor,flexShrink:0,marginRight:8,lineHeight:1,transition:"color .15s"}}>{ini}</div>
        <span style={{fontSize:11,fontWeight:600,color:active?"#5a52e0":HC,textTransform:"uppercase",letterSpacing:".5px",whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis",minWidth:0,transition:"color .15s"}}>{person.name||"New Contact"}</span>
        <Ic name="ChevronDown" size={11} style={{color:"#5a52e0",marginLeft:4,flexShrink:0,opacity:active?1:0,transform:personMenuOpen?"rotate(180deg)":"none",transition:"opacity .15s, transform .15s"}}/>
        {personMenuOpen&&<div style={{position:"absolute",top:"calc(100% + 6px)",left:-17,background:"#fff",border:"1px solid #d5d9e2",borderRadius:"0 0 9px 9px",boxShadow:"0 6px 12px rgba(0,0,0,.08), -2px 2px 6px rgba(0,0,0,.04), 2px 2px 6px rgba(0,0,0,.04)",zIndex:50,width:170,overflow:"hidden"}} onClick={e=>e.stopPropagation()}>
          {total>1&&<div onClick={()=>{setPersonMenuOpen(false);onOpenMove&&onOpenMove(person);}} style={{display:"flex",alignItems:"center",gap:8,padding:"10px 16px",fontSize:12,color:"#64748b",cursor:"pointer",transition:"background .12s",borderBottom:"1px solid #e8eaef"}} onMouseEnter={e=>{e.currentTarget.style.background="#f5f3ff";const ic=e.currentTarget.querySelector('svg');if(ic)ic.style.color="#8b5cf6";}} onMouseLeave={e=>{e.currentTarget.style.background="";const ic=e.currentTarget.querySelector('svg');if(ic)ic.style.color="#94a3b8";}}><div style={{width:30,display:"flex",justifyContent:"center",flexShrink:0}}><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{color:"#94a3b8",flexShrink:0}}><path d="M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg></div><span>Move Contact</span></div>}
          <div onClick={()=>{setPersonMenuOpen(false);onOpenDelete&&onOpenDelete(person);}} style={{display:"flex",alignItems:"center",gap:8,padding:"10px 16px",fontSize:12,color:"#ef4444",cursor:"pointer",transition:"background .12s"}} onMouseEnter={e=>{e.currentTarget.style.background="#fef2f2";}} onMouseLeave={e=>{e.currentTarget.style.background="";}}><div style={{width:30,display:"flex",justifyContent:"center",flexShrink:0}}><Ic name="Trash" size={13} style={{color:"#ef4444"}}/></div><span>Delete Contact</span></div>
        </div>}
      </div>;})()}
      <div style={{flex:1}}/>
      {total>1&&(isPrimary?<div style={{display:"flex",alignItems:"center",gap:5,marginLeft:8,flexShrink:0}}>
          {STAR}<span style={{fontSize:11,fontWeight:600,color:HC,whiteSpace:"nowrap"}}>Primary</span>
        </div>:<div ref={roleRef} style={{position:"relative",flexShrink:0,marginLeft:8}}>
        <div onClick={()=>setRoleOpen(!roleOpen)} style={{display:"flex",alignItems:"center",gap:5,cursor:"pointer",padding:"3px 4px",transition:"color .12s"}} onMouseEnter={e=>{e.currentTarget.querySelector("span").style.color="#5a52e0";const sv=e.currentTarget.querySelector("svg");if(sv)sv.style.color="#5a52e0";}} onMouseLeave={e=>{if(roleOpen)return;e.currentTarget.querySelector("span").style.color=role?HC:"#c0c8d4";const sv=e.currentTarget.querySelector("svg");if(sv)sv.style.color="#94a3b8";}}>
          <span style={{fontSize:11,fontWeight:600,color:roleOpen?"#5a52e0":(role?HC:"#c0c8d4"),whiteSpace:"nowrap",transition:"color .12s"}}>{role||"Relationship"}</span>
          <Ic name="ChevronDown" size={11} style={{color:roleOpen?"#5a52e0":"#94a3b8",transform:roleOpen?"rotate(180deg)":"none",transition:"transform .15s,color .12s",flexShrink:0}}/>
        </div>
        {roleOpen&&<div style={{position:"absolute",top:"calc(100% + 10px)",right:-17,background:"#fff",border:"1px solid #d5d9e2",borderRadius:"0 0 9px 9px",boxShadow:"0 6px 12px rgba(0,0,0,.08), -2px 2px 6px rgba(0,0,0,.04), 2px 2px 6px rgba(0,0,0,.04)",zIndex:61,width:170,overflow:"hidden",display:"flex",flexDirection:"column"}}><div style={{overflowY:"auto",maxHeight:240}}>{filtered.map((r,i,arr)=><React.Fragment key={r}><div onClick={()=>{onRoleChange(person.id,r);setRoleOpen(false);}} style={{display:"flex",alignItems:"center",gap:6,padding:"10px 16px",fontSize:12,color:"#64748b",cursor:"pointer",transition:"background .15s"}} onMouseEnter={e=>{e.currentTarget.style.background="#f5f3ff";}} onMouseLeave={e=>{e.currentTarget.style.background="";}}>{r==="Primary"&&STAR}{r}</div>{i<arr.length-1&&<div style={{height:1,background:"#e8eaef"}}/>}</React.Fragment>)}</div><DdManageFooter label="Manage" onClick={()=>{setRoleOpen(false);if(onManageRoles)onManageRoles();}}/></div>}
      </div>)}
    </div>
    <div style={RW(W,activeField==="name")}><FRow lbl="Name" onActive={v=>setActiveField(v?"name":null)}><DpTextField value={person.name} onChange={v=>pSv("name",v)} placeholder="Name"/></FRow>{isPrimary&&onToggleDisplay&&person.name&&person.company&&(()=>{const active=!displayAs||displayAs==="individual";return<div className="dp-eye" style={{position:"absolute",right:10,top:0,bottom:0,display:"flex",alignItems:"center",justifyContent:"flex-end",zIndex:3,transition:"opacity .15s"}}><Tip text="Display as Individual" pos="top" delay={700}><div onClick={e=>{e.stopPropagation();onToggleDisplay("individual");}} onMouseEnter={e=>{if(!active){const svg=e.currentTarget.querySelector("svg");if(svg)svg.style.color="#5a52e0";}}} onMouseLeave={e=>{if(!active){const svg=e.currentTarget.querySelector("svg");if(svg)svg.style.color="#c0c8d4";}}} style={{display:"flex",alignItems:"center",cursor:"pointer",padding:6}}>{active?<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#94a3b8" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3" fill="#94a3b8"/></svg>:<Ic name="Eye" size={14} style={{color:"#c0c8d4",transition:"color .15s"}}/>}</div></Tip></div>;})()}</div>
    <div style={RW(A,activeField==="company")}><FRow lbl="Company" onActive={v=>setActiveField(v?"company":null)}><DpTextField value={person.company} onChange={v=>pSv("company",v)} placeholder="Company"/></FRow>{isPrimary&&onToggleDisplay&&person.name&&person.company&&(()=>{const active=displayAs==="company";return<div className="dp-eye" style={{position:"absolute",right:10,top:0,bottom:0,display:"flex",alignItems:"center",justifyContent:"flex-end",zIndex:3,transition:"opacity .15s"}}><Tip text="Display as Company" pos="top" delay={700}><div onClick={e=>{e.stopPropagation();onToggleDisplay("company");}} onMouseEnter={e=>{if(!active){const svg=e.currentTarget.querySelector("svg");if(svg)svg.style.color="#5a52e0";}}} onMouseLeave={e=>{if(!active){const svg=e.currentTarget.querySelector("svg");if(svg)svg.style.color="#c0c8d4";}}} style={{display:"flex",alignItems:"center",cursor:"pointer",padding:6}}>{active?<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#94a3b8" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3" fill="#94a3b8"/></svg>:<Ic name="Eye" size={14} style={{color:"#c0c8d4",transition:"color .15s"}}/>}</div></Tip></div>;})()}</div>
    <div style={RW(W,activeField==="title")}><FRow lbl="Title" onActive={v=>setActiveField(v?"title":null)}><DpTextField value={person.title} onChange={v=>pSv("title",v)} placeholder="Title"/></FRow></div>
    <div style={RW_LAST(A,activeField==="birthday")}><FRow lbl="Birthday" onActive={v=>setActiveField(v?"birthday":null)}><DpTextField value={person.birthday} onChange={v=>pSv("birthday",v)} displayFmt={fmtBday} editFmt={editBday} parseFmt={parseBday} placeholder="00/00/00"/></FRow></div>
  </div>
  <div style={activeField?{...CARD_WRAP,overflow:"visible"}:CARD_WRAP}>
    <div style={{...HDR_BAR,gap:6}}>{CONNECT_ICON_F}<span style={HDR_LBL}>Connect</span></div>
    {(()=>{const canSwap=!!person.phone1&&!!person.phone2;const doSwap=e=>{e.stopPropagation();onUpdate({...person,phone1:person.phone2,phone2:person.phone1,phone1Type:person.phone2Type,phone2Type:person.phone1Type});};const SwapArrow=({dir})=>canSwap?<div style={{position:"absolute",right:10,top:0,bottom:0,display:"flex",alignItems:"center",justifyContent:"center",zIndex:3,opacity:0,transition:"opacity .15s"}} className="phone-swap"><div onClick={doSwap} onMouseEnter={e=>{const svg=e.currentTarget.querySelector("svg");if(svg)svg.style.color="#5a52e0";}} onMouseLeave={e=>{const svg=e.currentTarget.querySelector("svg");if(svg)svg.style.color="#c0c8d4";}} style={{display:"flex",alignItems:"center",cursor:"pointer",padding:6}}><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{color:"#c0c8d4",transition:"color .15s"}}>{dir==="down"?<><polyline points="12 3 12 21"/><polyline points="6 15 12 21 18 15"/></>:<><polyline points="12 3 12 21"/><polyline points="6 9 12 3 18 9"/></>}</svg></div></div>:null;return<><div style={{position:"relative"}}><div style={RW(W,activeField==="phone1")} onMouseEnter={e=>{const s=e.currentTarget.querySelector(".phone-swap");if(s)s.style.opacity="1";}} onMouseLeave={e=>{const s=e.currentTarget.querySelector(".phone-swap");if(s)s.style.opacity="0";}}><FRow lbl="Phone 1" onActive={v=>setActiveField(v?"phone1":null)}><div className="dp-fval" style={{fontSize:12,color:"#64748b"}} onClick={()=>{}}><Tip text={person.phone1Type==="mobile"?"Change to Phone":"Change to Mobile"} pos="top" delay={700}><span className={person.phone1?"":"dp-icon-empty"} style={{cursor:"pointer",display:"inline-flex",alignItems:"center",padding:6,margin:-6,borderRadius:4,transition:"background .12s,opacity .15s"}} onClick={e=>{e.stopPropagation();pSv("phone1Type",person.phone1Type==="mobile"?"office":"mobile");}} onMouseEnter={e=>{const fr=e.currentTarget.closest(".dp-frow");if(fr)fr.classList.add("icon-hov");const svg=e.currentTarget.querySelector("svg");if(svg){svg.style.stroke=person.phone1Type==="mobile"?"#5a52e0":"none";svg.style.fill=person.phone1Type==="mobile"?"none":"#5a52e0";}}} onMouseLeave={e=>{const fr=e.currentTarget.closest(".dp-frow");if(fr)fr.classList.remove("icon-hov");const svg=e.currentTarget.querySelector("svg");if(svg){svg.style.stroke=person.phone1Type==="mobile"?"#b0b8c4":"none";svg.style.fill=person.phone1Type==="mobile"?"none":"#b0b8c4";}}}><PhIcon type={person.phone1Type}/></span></Tip><DpTextField value={person.phone1} onChange={v=>pSv("phone1",fmtPhone(v)||v)} displayFmt={fmtPhone} validate={cfValidPhone} onInvalid={setPhone1Err} placeholder="(000) 000-0000"/></div></FRow><SwapArrow dir="down"/></div>{phone1Err&&<div style={{position:"absolute",left:0,right:0,display:"flex",justifyContent:"center",top:"100%",marginTop:7,zIndex:10}}><div style={CF_ERR_STYLE}>Invalid Phone Number<div style={CF_ERR_ARR}/></div></div>}</div><div style={{position:"relative"}}><div style={RW(A,activeField==="phone2")} onMouseEnter={e=>{const s=e.currentTarget.querySelector(".phone-swap");if(s)s.style.opacity="1";}} onMouseLeave={e=>{const s=e.currentTarget.querySelector(".phone-swap");if(s)s.style.opacity="0";}}><FRow lbl="Phone 2" onActive={v=>setActiveField(v?"phone2":null)}><div className="dp-fval" style={{fontSize:12,color:"#64748b"}} onClick={()=>{}}><Tip text={person.phone2Type==="mobile"?"Change to Phone":"Change to Mobile"} pos="top" delay={700}><span className={person.phone2?"":"dp-icon-empty"} style={{cursor:"pointer",display:"inline-flex",alignItems:"center",padding:6,margin:-6,borderRadius:4,transition:"background .12s,opacity .15s"}} onClick={e=>{e.stopPropagation();pSv("phone2Type",person.phone2Type==="mobile"?"office":"mobile");}} onMouseEnter={e=>{const fr=e.currentTarget.closest(".dp-frow");if(fr)fr.classList.add("icon-hov");const svg=e.currentTarget.querySelector("svg");if(svg){svg.style.stroke=person.phone2Type==="mobile"?"#5a52e0":"none";svg.style.fill=person.phone2Type==="mobile"?"none":"#5a52e0";}}} onMouseLeave={e=>{const fr=e.currentTarget.closest(".dp-frow");if(fr)fr.classList.remove("icon-hov");const svg=e.currentTarget.querySelector("svg");if(svg){svg.style.stroke=person.phone2Type==="mobile"?"#b0b8c4":"none";svg.style.fill=person.phone2Type==="mobile"?"none":"#b0b8c4";}}}><PhIcon type={person.phone2Type}/></span></Tip><DpTextField value={person.phone2} onChange={v=>pSv("phone2",fmtPhone(v)||v)} displayFmt={fmtPhone} validate={cfValidPhone} onInvalid={setPhone2Err} placeholder="(000) 000-0000"/></div></FRow><SwapArrow dir="up"/></div>{phone2Err&&<div style={{position:"absolute",left:0,right:0,display:"flex",justifyContent:"center",top:"100%",marginTop:7,zIndex:10}}><div style={CF_ERR_STYLE}>Invalid Phone Number<div style={CF_ERR_ARR}/></div></div>}</div></>;})()}

    <div style={{position:"relative"}}><div style={RW(W,activeField==="email")}><FRow lbl="Email" onActive={v=>setActiveField(v?"email":null)}><DpTextField value={person.email} onChange={v=>pSv("email",v)} validate={cfValidEmail} onInvalid={setEmailErr} placeholder="name@email.com"/></FRow></div>
    {emailErr&&<div style={{position:"absolute",left:0,right:0,display:"flex",justifyContent:"center",top:"100%",marginTop:7,zIndex:10}}><div style={CF_ERR_STYLE}>Invalid Email Address<div style={CF_ERR_ARR}/></div></div>}</div>
    <div style={{position:"relative"}}><div style={RW_LAST(A,activeField==="social")} onMouseEnter={e=>{const el=e.currentTarget.querySelector(".social-open");if(el)el.style.opacity="1";}} onMouseLeave={e=>{const el=e.currentTarget.querySelector(".social-open");if(el)el.style.opacity="0";}}>
    <FRow lbl="Social" onActive={v=>setActiveField(v?"social":null)}>
    <div className="dp-fval" style={{fontSize:12,color:"#64748b",gap:0}} onClick={()=>{}}>
    <div style={{display:"flex",alignItems:"center",padding:"12px 6px 12px 0",margin:"-12px 0"}} onMouseEnter={e=>{setSocialHov(true);const fr=e.currentTarget.closest(".dp-frow");if(fr)fr.classList.add("icon-hov");}} onMouseLeave={e=>{setSocialHov(false);const fr=e.currentTarget.closest(".dp-frow");if(fr)fr.classList.remove("icon-hov");}}>
    <Tip text={CF_SOCIAL_LABELS[person.socialType||"website"]} pos="top" delay={700} persistent>
    <span className={person.social?"":"dp-icon-empty"} style={{cursor:"pointer",display:"inline-flex",alignItems:"center",padding:6,margin:-6,borderRadius:4,transition:"background .12s,opacity .15s"}} onClick={e=>{e.stopPropagation();const cur=person.socialType||"website";const idx2=CF_SOCIAL_TYPES.indexOf(cur);const newType=CF_SOCIAL_TYPES[(idx2+1)%CF_SOCIAL_TYPES.length];pSv("socialType",newType);setSocialErr(person.social&&!cfValidSocial(person.social,newType));}}>
    <CfSocialIcon type={person.socialType||"website"} color={socialHov?"#5a52e0":"#b0b8c4"}/>
    </span></Tip></div>
    <DpTextField value={person.social} onChange={v=>pSv("social",v)} placeholder={CF_SOCIAL_PLACEHOLDERS[person.socialType||"website"]||"Social"} validate={v=>cfValidSocial(v,person.socialType||"website")} onInvalid={setSocialErr}/>
    </div></FRow>
    {person.social&&activeField!=="social"&&<div className="social-open" style={{position:"absolute",right:10,top:0,bottom:0,display:"flex",alignItems:"center",zIndex:3,opacity:0,transition:"opacity .15s"}}>
    <Tip text={"Open "+CF_SOCIAL_LABELS[person.socialType||"website"]} pos="top" delay={500}>
    <div onClick={e=>{e.stopPropagation();const url=cfSocialUrl(person.social,person.socialType||"website");if(url)window.open(url,"_blank");}} onMouseEnter={e=>{const svg=e.currentTarget.querySelector("svg");if(svg)svg.style.stroke="#5a52e0";}} onMouseLeave={e=>{const svg=e.currentTarget.querySelector("svg");if(svg)svg.style.stroke="#c0c8d4";}} style={{display:"flex",alignItems:"center",cursor:"pointer",padding:6}}>
    <CF_EXT_LINK/>
    </div></Tip></div>}
    </div>
    {socialErr&&<div style={{position:"absolute",left:0,right:0,display:"flex",justifyContent:"center",top:"100%",marginTop:7,zIndex:10}}><div style={CF_ERR_STYLE}>Invalid {CF_SOCIAL_LABELS[person.socialType||"website"]||"Social"} URL<div style={CF_ERR_ARR}/></div></div>}</div>
  </div>
  <div style={{...CARD_WRAP,overflow:"visible"}}>
    <div style={{...HDR_BAR,justifyContent:"space-between"}}>
      <div style={{display:"flex",alignItems:"center",gap:6}}>{ADDR_ICON_F}<span style={HDR_LBL}>Address</span></div>
    </div>
    <div style={RW(W,activeField==="street")}><FRow lbl="Street" onActive={v=>setActiveField(v?"street":null)}><DpTextField value={person.address} onChange={v=>pSv("address",v)} placeholder="Street"/></FRow></div>
    <div style={RW(A,activeField==="city")}><FRow lbl="City" onActive={v=>setActiveField(v?"city":null)}><DpTextField value={person.city} onChange={v=>pSv("city",v)} placeholder="City"/></FRow></div>
    <div style={RW(W,activeField==="statezip")}><FRow lbl="State Zip" onActive={v=>{setActiveField(v?"statezip":null);if(!v){
  // Row is deactivating — user moved focus outside the entire row. Commit
  // any pending state/zip values that were captured during in-row blur.
  // Previously this called cancel() which silently dropped typed values
  // when the user clicked Save (or anywhere outside the row) before
  // pressing the explicit checkmark.
  if(stateRef.current.commit)stateRef.current.commit();
  if(zipRef.current.commit)zipRef.current.commit();
}}}><div style={{display:"flex",alignItems:"center",flex:1,gap:0}}><DpTextField value={person.state} onChange={v=>pSv("state",v)} autoWidth placeholder="State" commitRef={stateRef}/><DpTextField value={person.zip} onChange={v=>pSv("zip",v)} autoWidth placeholder="Zip" commitRef={zipRef}/></div></FRow>{activeField==="statezip"&&<div className="dp-chk-wrap" style={{position:"absolute",right:10,top:0,bottom:0,display:"flex",alignItems:"center",zIndex:3}}><span style={{display:"inline-flex",alignItems:"center",justifyContent:"center",cursor:"pointer",transition:"color .12s",padding:6,color:"#b0b8c8"}} onMouseDown={e=>e.preventDefault()} onMouseEnter={e=>{e.currentTarget.style.color="#5a52e0";}} onMouseLeave={e=>{e.currentTarget.style.color="#b0b8c8";}} onClick={e=>{e.stopPropagation();if(stateRef.current.commit)stateRef.current.commit();if(zipRef.current.commit)zipRef.current.commit();const el=document.activeElement;if(el&&el.tagName==="INPUT"){el.dataset.commit="1";el.blur();}}}><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12"/></svg></span></div>}</div>
    <div style={RW_LAST(A)}><FRow lbl="Country"><DpDropField value={person.country||""} options={COUNTRIES} onChange={v=>pSv("country",v)} placeholder="Select"/></FRow></div>
  </div>
</div>;}

function ContactTabV2({f,sv,setF,onSave,activities,contactId,onActionClick,onDeleteContact,onContactAction,contacts,onBack,scrollToPersonRef}){
const[moveTarget,setMoveTarget]=useState(null);
const[delTarget,setDelTarget]=useState(null);
const dispatchAction=(result)=>{
  if(onContactAction)onContactAction(result);
  if(result.action==="deleteContact"){if(onBack)onBack();return;}
  if(result.action==="deletePerson"||result.action==="makeStandalone"||result.action==="moveToContact"){
    const without=(f.people||[]).filter(p=>p.id!==result.personId);
    const final=result.newPrimaryId?without.map(p=>p.id===result.newPrimaryId?{...p,role:"Primary"}:p):without;
    setPeople(final);
    setF(prev=>({...prev,people:final}));
  }
};
const mkPerson=(c,role)=>({id:uid(),name:c?.name||"",company:c?.company||"",title:c?.title||"",birthday:c?.birthday||"",phone1:c?.phone1||"",phone1Type:c?.phone1Type||"mobile",phone2:c?.phone2||"",phone2Type:c?.phone2Type||"office",email:c?.email||"",social:c?.social||"",socialType:c?.socialType||"website",address:c?.address||"",city:c?.city||"",state:c?.state||"",zip:c?.zip||"",country:c?.country||"United States",role:c?.role||role||""});
const ensureRoles=(pp)=>pp.map((p,i)=>p.role?p:{...p,role:i===0?"Primary":""});
const[people,setPeople]=useState(()=>f.people&&f.people.length?ensureRoles(f.people):[mkPerson(f,"Primary")]);
useEffect(()=>{if(f.people&&f.people.length)setPeople(ensureRoles(f.people));else setPeople([mkPerson(f,"Primary")]);},[f.id]);
const syncPeople=(np)=>{setPeople(np);const p0=np[0]||{};setF(prev=>{const n={...prev,people:np,name:p0.name||prev.name,company:p0.company||"",title:p0.title||"",birthday:p0.birthday||"",phone1:p0.phone1||"",phone1Type:p0.phone1Type||"mobile",phone2:p0.phone2||"",phone2Type:p0.phone2Type||"office",email:p0.email||"",address:p0.address||"",city:p0.city||"",state:p0.state||"",zip:p0.zip||"",country:p0.country||"United States"};onSave(n);return n;});};
const updatePerson=(idx,updated)=>{const np=[...people];np[idx]=updated;syncPeople(np);};
const removePerson=(idx)=>{if(people.length<=1)return;const np=people.filter((_,i)=>i!==idx);syncPeople(np);};
const[delPersonIdx,setDelPersonIdx]=useState(null);
const[delPrimary,setDelPrimary]=useState(false);
const confirmDeletePerson=(idx)=>{const p=people[idx];if(!p)return;if(p.role==="Primary"){setDelPrimary(true);return;}if(people.length<=1)return;setDelPersonIdx(idx);};
const deletePrimaryAndReassign=(newPrimaryId)=>{const np=people.filter(p=>p.role==="Primary").length?people.filter(p=>p.role!=="Primary").map(p=>p.id===newPrimaryId?{...p,role:"Primary"}:{...p,role:""}):people;const pri=np.filter(p=>p.role==="Primary");const rest=np.filter(p=>p.role!=="Primary").sort((a,b)=>(a.name||"").localeCompare(b.name||""));syncPeople([...pri,...rest]);};
const addPerson=()=>{syncPeople([...people,mkPerson()]);};
const[roles,setRoles]=useState(()=>[...DEFAULT_RELATIONSHIPS]);
const[showManageRoles,setShowManageRoles]=useState(false);
const addRole=(name)=>{setRoles(prev=>[...prev,name]);};
const renameRole=(old,nw)=>{setRoles(prev=>prev.map(r=>r===old?nw:r));const np=people.map(p=>p.role===old?{...p,role:nw}:p);syncPeople(np);};
const deleteRole=(name)=>{setRoles(prev=>prev.filter(r=>r!==name));const np=people.map(p=>p.role===name?{...p,role:""}:p);syncPeople(np);};
const containerRef=useRef(null);
const prevRects=useRef({});
const capturePositions=()=>{if(!containerRef.current)return;const cards=containerRef.current.querySelectorAll("[data-pid]");const r={};cards.forEach(c=>{r[c.dataset.pid]=c.getBoundingClientRect();});prevRects.current=r;};
const onRoleChange=(personId,newRole)=>{capturePositions();let np=people.map(p=>{if(p.id===personId)return{...p,role:newRole};if(newRole==="Primary"&&p.role==="Primary")return{...p,role:"Other"};return p;});const pri=np.filter(p=>p.role==="Primary");const rest=np.filter(p=>p.role!=="Primary").sort((a,b)=>(a.name||"").localeCompare(b.name||""));np=[...pri,...rest];syncPeople(np);};
useLayoutEffect(()=>{const prev=prevRects.current;if(!Object.keys(prev).length||!containerRef.current)return;const cards=containerRef.current.querySelectorAll("[data-pid]");cards.forEach(c=>{const id=c.dataset.pid;const old=prev[id];if(!old)return;const nw=c.getBoundingClientRect();const dy=old.top-nw.top;if(Math.abs(dy)<2)return;c.style.transform="translateY("+dy+"px)";c.style.transition="none";requestAnimationFrame(()=>{requestAnimationFrame(()=>{c.style.transition="transform .35s ease";c.style.transform="";});});});prevRects.current={};});
useEffect(()=>{if(!scrollToPersonRef||!scrollToPersonRef.current||!containerRef.current)return;const pid=scrollToPersonRef.current;scrollToPersonRef.current=null;setTimeout(()=>{const el=containerRef.current?.querySelector('[data-pid="'+pid+'"]');if(!el){setScrollPad(false);return;}let sp=el.parentElement;while(sp){const s=getComputedStyle(sp);if(s.overflow==="auto"||s.overflowY==="auto"||s.overflow==="scroll"||s.overflowY==="scroll"){break;}sp=sp.parentElement;}if(sp){const elTop=el.getBoundingClientRect().top;const parentTop=sp.getBoundingClientRect().top;const offset=elTop-parentTop+sp.scrollTop-28;sp.scrollTo({top:offset,behavior:"smooth"});}else{el.scrollIntoView({behavior:"smooth",block:"start"});}},100);},[contactId]);
const displayName=f.name||(people[0]?.name)||"";
const priIdx=people.findIndex(p=>p.role==="Primary");
const[scrollPad,setScrollPad]=useState(()=>scrollToPersonRef&&scrollToPersonRef.current?true:false);
return<div ref={containerRef} style={{display:"flex",flexDirection:"column",gap:28,paddingBottom:scrollPad?"50vh":0}}>
  {people.map((p,i)=><React.Fragment key={p.id}>{i>0&&priIdx===0&&i===1&&<div style={{borderTop:"1px dashed #d5d9e2",margin:"-6px 0"}}/>}<div data-pid={p.id}><PersonCard person={p} idx={i} total={people.length} onUpdate={u=>updatePerson(i,u)} onOpenMove={per=>setMoveTarget(per)} onOpenDelete={per=>setDelTarget(per)} activities={activities} contactId={contactId} onRoleChange={onRoleChange} roles={roles} onManageRoles={()=>setShowManageRoles(true)} displayAs={f.displayAs} onToggleDisplay={mode=>sv("displayAs",mode)} onActionClick={onActionClick}/></div></React.Fragment>)}
  <div style={{display:"flex",justifyContent:"flex-start",marginTop:8}}><button onClick={addPerson} style={{display:"inline-flex",alignItems:"center",justifyContent:"center",gap:5,padding:"6px 14px",borderRadius:6,border:"1px dashed #d5d9e2",background:"transparent",cursor:"pointer",fontSize:11,fontWeight:500,color:"#c0c8d4",transition:"all .15s"}} onMouseEnter={e=>{e.currentTarget.style.borderColor="#5a52e0";e.currentTarget.style.color="#5a52e0";}} onMouseLeave={e=>{e.currentTarget.style.borderColor="#d5d9e2";e.currentTarget.style.color="#c0c8d4";}}><svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg><span>Add Contact</span></button></div>
  {showManageRoles&&<ManageListModal open={true} onClose={()=>setShowManageRoles(false)} title="Manage Relationships" items={roles.filter(r=>r!=="Primary")} onAdd={addRole} onRename={renameRole} onDelete={deleteRole} icon="Users"/>}
  {delPersonIdx!=null&&<ConfirmModal open={true} onClose={()=>setDelPersonIdx(null)} onConfirm={()=>{removePerson(delPersonIdx);setDelPersonIdx(null);}} icon={<Ic name="TabUser" size={16} style={{color:"#fff"}}/>} title="Delete Person" itemName={people[delPersonIdx]?.name||"This Person"} message="Delete this Person?" destructive/>}
  {delPrimary&&<DeletePrimaryModal open={true} onClose={()=>setDelPrimary(false)} personName={people.find(p=>p.role==="Primary")?.name||"Primary Contact"} people={people} onDeletePerson={newPrimaryId=>{deletePrimaryAndReassign(newPrimaryId);setDelPrimary(false);}} onDeleteContact={()=>{setDelPrimary(false);if(onDeleteContact)onDeleteContact();}}/>}
  {moveTarget&&<MoveContactModal contact={f} person={moveTarget} contacts={contacts||[]} onClose={()=>setMoveTarget(null)} onConfirm={r=>{setMoveTarget(null);dispatchAction(r);}}/>}
  {delTarget&&<DeleteContactModal contact={f} person={people.length>1?delTarget:null} onClose={()=>setDelTarget(null)} onConfirm={r=>{setDelTarget(null);dispatchAction(r);}}/>}
</div>;}

function ActProviderChip({emailUser,openConnectModal,disconnectProvider}){
  const ref=useRef(null);
  const[open,setOpen]=useDrop(ref);
  const[hover,setHover]=useState(false);
  // emailProvider.providerLabel() returns "Google" / "Microsoft 365" — NOT
  // "Gmail". The contacts-page provider chip already uses "Google" here;
  // detail-page was the lone outlier, which is why the Microsoft logo
  // showed even when Gmail was connected.
  const isGmail=emailProvider.providerLabel()==="Google";
  const GmailLogo=({sz=14})=><svg width={sz} height={sz} viewBox="0 0 48 48" style={{flexShrink:0}}><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>;
  const MsLogo=({sz=14})=><svg width={sz} height={sz} viewBox="0 0 48 48" style={{flexShrink:0}}><rect fill="#F25022" x="1" y="1" width="21" height="21"/><rect fill="#7FBA00" x="26" y="1" width="21" height="21"/><rect fill="#00A4EF" x="1" y="26" width="21" height="21"/><rect fill="#FFB900" x="26" y="26" width="21" height="21"/></svg>;
  const ProviderIcon=()=>isGmail?<GmailLogo/>:<MsLogo/>;
  // Match ActDD chip dimensions: 30px tall, 6px radius, #d4d4e8 border, 12px font.
  // Width is fixed so the chip doesn't reflow when toggling between connected/disconnected states.
  const CHIP_W=150;
  const ChevDown=()=><svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="#94a3b8" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{position:"absolute",right:8,top:"50%",transform:"translateY(-50%)"}}><polyline points="6 9 12 15 18 9"/></svg>;
  if(!emailUser){
    // Disconnected — single button (no chevron, no dropdown). Click opens unified Connect modal.
    // Hover turns text + globe purple to signal it's interactive.
    return<div style={{position:"relative",width:CHIP_W}}>
      <div onClick={()=>{if(openConnectModal)openConnectModal();}} onMouseEnter={()=>setHover(true)} onMouseLeave={()=>setHover(false)} style={{height:30,padding:"0 10px",fontSize:12,fontWeight:500,color:hover?"#5a52e0":TXT,border:"1px solid #d4d4e8",borderRadius:6,background:"#fff",cursor:"pointer",display:"flex",alignItems:"center",gap:8,fontFamily:"'Open Sans',sans-serif",userSelect:"none",whiteSpace:"nowrap"}}>
        <Ic name="Sync" size={14} style={{color:hover?"#5a52e0":"#818cf8",flexShrink:0}}/>
        <span>Sync Email</span>
      </div>
    </div>;
  }
  return<div ref={ref} style={{position:"relative",width:CHIP_W}}>
    <div onClick={()=>setOpen(!open)} style={{height:30,padding:"0 28px 0 10px",fontSize:12,fontWeight:500,color:TXT,border:"1px solid #d4d4e8",borderRadius:open?"6px 6px 0 0":6,background:"#fff",cursor:"pointer",display:"flex",alignItems:"center",gap:8,fontFamily:"'Open Sans',sans-serif",userSelect:"none",position:"relative",whiteSpace:"nowrap"}}>
      <ProviderIcon/>
      <span style={{color:"#22c55e",fontWeight:400}}>Connected</span>
      <ChevDown/>
    </div>
    {open&&<div className="fmenu" style={{minWidth:"100%",left:0,maxHeight:288}}>
      <div onClick={()=>{setOpen(false);if(openConnectModal)openConnectModal();}} className="fopt">Switch Provider</div>
      <div onClick={()=>{setOpen(false);if(disconnectProvider)disconnectProvider();}} className="fopt" style={{color:"#ef4444"}}>Disconnect</div>
    </div>}
  </div>;
}

function DetailPage({contact,scrollToPersonRef,initialTab,onBack,onSave,contacts,allContacts,onNavigate,tags,onAddTag,activities,gCalOrphans,onLogActivity,onDeleteActivity,onDeleteOrphan,onDeleteContact,onContactAction,emailUser,connectProvider,disconnectProvider,openConnectModal}){const[tab,setTab]=useState(initialTab||"contact");const setTabP=setTab;const[f,setF]=useState({...contact});const[editAct,setEditAct]=useState(null);const[sType,setSType]=useState("Sales");const[priceF,setPriceF]=useState("");const[bedsF,setBedsF]=useState("");const[bathsF,setBathsF]=useState("");const[sqftF,setSqftF]=useState("");const[acresF,setAcresF]=useState("");const[typeF,setTypeF]=useState([]);const[amenitiesF,setAmenitiesF]=useState([]);const[virtualF,setVirtualF]=useState([]);const[keywordF,setKeywordF]=useState("");const[listingLocations,setListingLocations]=useState(["New York City"]);useEffect(()=>{setF({...contact});setTabP(initialTab||"contact");setSType("Sales");setPriceF("");setBedsF("");setBathsF("");setSqftF("");setAcresF("");setTypeF([]);setAmenitiesF([]);setVirtualF([]);setKeywordF("");setListingLocations(["New York City"]);},[contact.id,initialTab]);const sv=useCallback((k,v)=>{setF(p=>{const n={...p,[k]:v};onSave(n);return n;});},[onSave]);const isCompanyDisplay=f.displayAs==="company";const heroName=isCompanyDisplay&&f.company?f.company:f.name;const heroSub=isCompanyDisplay&&f.company?f.name:null;const ini=f.name?f.name.split(" ").map(w=>w[0]).join("").slice(0,2):"?";const ci=contacts.findIndex(c=>c.id===contact.id);const hasPrev=ci>0;const hasNext=ci<contacts.length-1;const act=useMemo(()=>{const ca=activities[contact.id]||[];return[...ca].sort((a,b)=>b.d.localeCompare(a.d));},[activities,contact.id]);const la=getLastAction(contact.id,activities);
const[manageField,setManageField]=useState(null);const[localTypes,setLocalTypes]=useState(()=>[...TYPES]);const[localSources,setLocalSources]=useState(()=>[...IMP_SRC]);
const[actFPerson,setActFPerson]=useState("all");const[actFAction,setActFAction]=useState("all");const[actSort,setActSort]=useState("date");const[actPage,setActPage]=useState(1);const[actSearch,setActSearch]=useState("");const[actSearchFoc,setActSearchFoc]=useState(false);const ACT_PP=50;
// Email sync with caching + auto-refresh
const[syncedEmails,setSyncedEmails]=useState([]);const[syncing,setSyncing]=useState(false);const[syncKey,setSyncKey]=useState(0);const triggerSync=()=>setSyncKey(k=>k+1);
const[readEmail,setReadEmail]=useState(null);
const dismissedRef=useRef(new Set());// dismissed synced email IDs (CRM-only, doesn't touch mailbox)
const[delAct,setDelAct]=useState(null);// activity pending delete confirmation
const emailCacheRef=useRef({});// {contactId: {emails:[], lastSync:timestamp}}
const doSync=React.useCallback(async(force)=>{if(!emailUser)return;const cacheKey=contact.id;const cached=emailCacheRef.current[cacheKey];
// Skip if cached less than 30s ago and not forced
if(!force&&cached&&Date.now()-cached.lastSync<30000){setSyncedEmails(cached.emails);return;}
setSyncing(true);
try{const emails=[];const seen=new Set();const peopleEmails=f.people?f.people.map(p=>p.email).filter(Boolean):f.email?[f.email]:[];
const emailToName={};if(f.people){f.people.forEach(p=>{if(p.email)emailToName[p.email.toLowerCase()]=p.name;});}
for(const em of peopleEmails){const result=await emailProvider.fetchEmails(em,50);
result.received.forEach(e=>{if(seen.has(e.msgId))return;seen.add(e.msgId);
e.n=emailToName[e.from]||e.fromName||f.name;e.cid=contact.id;emails.push(e);});
result.sent.forEach(e=>{if(seen.has(e.msgId))return;seen.add(e.msgId);
e.n=typeof AGENT_SIG!=="undefined"?AGENT_SIG.name:"Me";e.cid=contact.id;emails.push(e);});}
emailCacheRef.current[cacheKey]={emails,lastSync:Date.now()};
setSyncedEmails(emails);}catch(e){console.error("Email sync error:",e);}finally{setSyncing(false);}},[emailUser,contact.id,f]);
// Sync on first tab open (uses cache if available), and on manual refresh
useEffect(()=>{if(!emailUser||tab!=="activity")return;doSync(syncKey>0);},[emailUser,contact.id,tab,syncKey,doSync]);
// Auto-refresh every 5 minutes while on activity tab
useEffect(()=>{if(!emailUser||tab!=="activity")return;const iv=setInterval(()=>doSync(true),5*60*1000);return()=>clearInterval(iv);},[emailUser,tab,doSync]);
// Merge synced emails with manual activities (excluding dismissed)
const[dismissedVer,setDismissedVer]=useState(0);
const actWithSync=useMemo(()=>{const manual=activities[contact.id]||[];const seen=new Set(manual.map(a=>a.id));const merged=[...manual];syncedEmails.forEach(e=>{if(!seen.has(e.id)&&!dismissedRef.current.has(e.id)){merged.push(e);seen.add(e.id);}});return merged.sort((a,b)=>(b.dt||b.d).localeCompare(a.dt||a.d));},[activities,contact.id,syncedEmails,dismissedVer]);
const dismissActivity=(id)=>{dismissedRef.current.add(id);setDismissedVer(v=>v+1);};
const actFiltered=useMemo(()=>{let r=[...actWithSync];if(actFPerson!=="all")r=r.filter(a=>a.n===actFPerson);if(actFAction!=="all")r=r.filter(a=>a.t===actFAction);const q=actSearch.trim().toLowerCase();if(q){r=r.filter(a=>{const subj=(a.t==="Tour"?(a.l||""):(a.subject||"")).toLowerCase();const body=(a.preview||a.m||"").toLowerCase();return subj.includes(q)||body.includes(q);});}const sk2=actSort.replace("-desc","");const desc=!actSort.endsWith("-desc");if(sk2==="date")r.sort((a,b)=>desc?(b.dt||b.d).localeCompare(a.dt||a.d):(a.dt||a.d).localeCompare(b.dt||b.d));else if(sk2==="name")r.sort((a,b)=>desc?a.n.localeCompare(b.n):b.n.localeCompare(a.n));else if(sk2==="action")r.sort((a,b)=>desc?a.t.localeCompare(b.t):b.t.localeCompare(a.t));return r;},[actWithSync,actFPerson,actFAction,actSort,actSearch]);
const actPaged=actFiltered.slice((actPage-1)*ACT_PP,actPage*ACT_PP);const actPages=Math.ceil(actFiltered.length/ACT_PP);
const actPeople=useMemo(()=>{const s=new Set();actWithSync.forEach(a=>s.add(a.n));return[...s].sort();},[actWithSync]);
const actTypes=useMemo(()=>{const s=new Set();actWithSync.forEach(a=>s.add(a.t));return[...s].sort();},[actWithSync]);
const listingsToolbarRef=useRef(null);const[toolbarW,setToolbarW]=useState(9999);
useEffect(()=>{if(tab!=="listings"||!listingsToolbarRef.current)return;const el=listingsToolbarRef.current;const upd=()=>setToolbarW(el.clientWidth||9999);upd();if(typeof ResizeObserver!=="undefined"){const ro=new ResizeObserver(upd);ro.observe(el);return()=>ro.disconnect();}window.addEventListener("resize",upd);return()=>window.removeEventListener("resize",upd);},[tab]);
const listingsFilterItems=useMemo(()=>[
  {key:"price",label:"Price",icon:"DollarSign",active:!!priceF,minWidth:MORE_FILTER_MIN_W,node:<LstFilter icon="DollarSign" label="Price" value={priceF} options={["Under $500K","$500K–$1M","$1M–$3M","$3M–$5M","$5M+"]} onChange={setPriceF} variant="priceRange"/>,content:<RangePanel value={priceF} onChange={setPriceF} max={PRICE_PANEL_MAX} step={PRICE_PANEL_STEP} placeholderMin="Min" placeholderMax="Max" showCurrency parseMode="int"/>},
  {key:"beds",label:"Bedrooms",icon:"Home",active:!!bedsF,minWidth:MORE_FILTER_MIN_W,node:<LstFilter icon="Home" label="Bedrooms" value={bedsF} options={LISTING_BED_OPTIONS} onChange={setBedsF}/>,content:<OptionListPanel options={LISTING_BED_OPTIONS} value={bedsF} onChange={setBedsF}/>},
  {key:"baths",label:"Bathrooms",icon:"Building",active:!!bathsF,minWidth:MORE_FILTER_MIN_W,node:<LstFilter icon="Building" label="Bathrooms" value={bathsF} options={LISTING_BATH_OPTIONS} onChange={setBathsF}/>,content:<OptionListPanel options={LISTING_BATH_OPTIONS} value={bathsF} onChange={setBathsF}/>},
  {key:"type",label:"Type",icon:"Tag",active:Array.isArray(typeF)&&typeF.length>0,minWidth:MORE_FILTER_MIN_W,node:<MultiFilter label="Type" icon="Tag" options={LISTING_TYPE_OPTIONS} selected={typeF} onChange={setTypeF}/>,content:<OptionListPanel options={LISTING_TYPE_OPTIONS} value={typeF} onChange={setTypeF} multi/>},
  {key:"sqft",label:"Sq Ft",icon:"Grid",active:!!sqftF,minWidth:MORE_FILTER_MIN_W,node:<LstFilter icon="Grid" label="Sq Ft" value={sqftF} onChange={setSqftF} variant="sqftRange"/>,content:<RangePanel value={sqftF} onChange={setSqftF} max={SQFT_PANEL_MAX} step={SQFT_PANEL_STEP} placeholderMin="Min" placeholderMax="Max" parseMode="int"/>},
  {key:"amenities",label:"Amenities",icon:"Sparkles",active:Array.isArray(amenitiesF)&&amenitiesF.length>0,minWidth:MORE_FILTER_MIN_W,node:<AmenitiesFilter selected={amenitiesF} onChange={setAmenitiesF}/>,content:<AmenitiesPanel selected={amenitiesF} onChange={setAmenitiesF}/>},
  {key:"acres",label:"Acres",icon:"Layers",active:!!acresF,minWidth:MORE_FILTER_MIN_W,node:<LstFilter icon="Layers" label="Acres" value={acresF} onChange={setAcresF} variant="acresRange"/>,content:<AcresPanel value={acresF} onChange={setAcresF}/>},
],[priceF,bedsF,bathsF,typeF,sqftF,amenitiesF,acresF]);
const locationMinW=MORE_LOCATION_MIN_W;
const baseUsed=locationMinW;
let visibleCount=listingsFilterItems.length;
let hiddenFilters=[];
for(let i=listingsFilterItems.length;i>=0;i--){
  const used=baseUsed+listingsFilterItems.slice(0,i).reduce((sum,item)=>sum+item.minWidth,0)+(i<listingsFilterItems.length?MORE_BUTTON_W:0);
  if(used<=toolbarW||i===0){visibleCount=i;hiddenFilters=listingsFilterItems.slice(i);break;}
}
const visibleFilters=listingsFilterItems.slice(0,visibleCount);
const hiddenActiveCount=hiddenFilters.reduce((n,item)=>n+(item.active?1:0),0);
return<div style={{display:"flex",flexDirection:"column",height:"100%",overflow:"hidden"}}>
<div style={{background:"#354560",flexShrink:0,borderTop:"none"}}><div style={{background:"linear-gradient(to bottom, #1a2029, #354560)",padding:"34px 22px 34px",boxShadow:"inset 0 1px 0 rgba(255,255,255,.08)"}}><div style={{display:"flex",alignItems:"center",width:"100%"}}>
<div style={{display:"flex",alignItems:"center",gap:12,flex:1}}>
<div onClick={onBack} style={{width:28,height:28,borderRadius:6,background:"#262626",border:"1px solid #454545",display:"flex",alignItems:"center",justifyContent:"center",cursor:"pointer",color:"rgba(255,255,255,.5)",transition:"all .15s",flexShrink:0}} onMouseEnter={e=>{e.currentTarget.style.background="#000";e.currentTarget.style.color="#F4BD58";}} onMouseLeave={e=>{e.currentTarget.style.background="#262626";e.currentTarget.style.color="rgba(255,255,255,.5)";}}><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="15 18 9 12 15 6"/></svg></div>
<div style={{position:"relative",flexShrink:0}}>
  <div style={{width:46,height:46,borderRadius:"50%",background:"rgba(255,255,255,.10)",border:"1.5px solid rgba(255,255,255,.15)",display:"flex",alignItems:"center",justifyContent:"center",fontSize:14,fontWeight:700,color:"rgba(255,255,255,.7)"}}>{ini}</div>
  {/* Live presence dot — overlaid on the avatar's bottom-right. noBorder
      strips the white ring since the hero is dark; inset:3 pulls the dot
      onto the 46x46 circle's edge (the square corner is ~2.5px outside). */}
  {window.PresenceDot ? <window.PresenceDot email={f.email} noBorder inset={3}/> : null}
</div>
<div>
  <div style={{fontSize:18,fontWeight:700,color:"#fff",lineHeight:heroSub?"1.2":"normal",display:"inline-flex",alignItems:"center",gap:8}}>
    {heroName}
  </div>
  {heroSub&&<div style={{fontSize:12,fontWeight:500,color:"rgba(255,255,255,.55)",marginTop:1}}>{heroSub}</div>}
</div>
</div>
<div style={{display:"flex",alignItems:"flex-end",gap:8,flexShrink:0}}><HeroField label="Status" value={f.status} color={sColor(f.status)} options={STATUSES} dotFn={sColor} onSelect={v=>{
  // Map "None" sentinel to empty string — see STATUSES comment in data.js.
  const next=v==="None"?"":v;
  setF(p=>({...p,status:next,score:snapScore(next,p.score)}));
}}/><HeroField label="Type" multi selected={f.types} options={localTypes} onToggle={v=>{setF(p=>{const cur=p.types||[];const n=cur.includes(v)?cur.filter(t=>t!==v):[...cur,v];const upd={...p,types:n};onSave(upd);return upd;});}} onManage={()=>setManageField("types")}/><HeroField label="Source" value={f.source||"—"} options={localSources.map(s=>typeof s==="string"?s:s.label)} onSelect={v=>{sv("source",v);}} onManage={()=>setManageField("sources")}/>{(()=>{
  // Last Action / Last Contact pill, with multi-person disambiguation. When a
  // contact has 2+ sub-people we surface the initials of whoever the action
  // was logged against (la.personId → people lookup), and clicking the pill
  // scrolls to that person's section. For loggable activity types (Call /
  // Tour / Meeting / Email / Text / Task) the click ALSO opens the edit
  // modal; non-loggable types like "Created" only scroll. Falls back to a
  // "Last Contact" date stamp when there are no logged activities.
  //
  // NOTE: This runs in DetailPage scope, NOT ContactTabV2. The `people` state
  // and `containerRef` belong to ContactTabV2 and aren't visible here, so we
  // pull people from `f.people` (the contact's own field) and find the
  // scroll target via document.querySelector. An earlier version referenced
  // `people` directly and crashed the page with ReferenceError.
  const peopleArr=f.people||[];
  const isMulti=peopleArr.length>1;
  const laPerson=la&&la.personId?peopleArr.find(p=>p.id===la.personId):null;
  const laInitials=laPerson&&laPerson.name?laPerson.name.split(/\s+/).map(w=>w[0]||"").join("").slice(0,2).toUpperCase():"";
  // Label stays "Last Action" in all states — this field surfaces whatever
  // the last interaction with the contact was, including the implicit
  // "Created" event (when the contact was added to the CRM) for contacts
  // with no logged activities. That's more honest than "Last Contact" which
  // might confuse the user about what kind of date this is.
  const heroLabel="Last Action";
  // Fallback type for the implicit "first action" when there are no logged
  // activities. The date prefers lastContact then addedDate; if neither is
  // set we just show "—".
  const fallbackDate=f.lastContact||f.addedDate||"";
  const valueText=la
    ?(la.t+" · "+fmtD(la.d)+(isMulti&&laInitials?" ("+laInitials+")":""))
    :(fallbackDate?("Created · "+fmtD(fallbackDate)):"—");
  const onPillClick=()=>{
    if(la&&laPerson){
      // The PersonCard is rendered inside ContactTabV2 with data-pid={p.id}.
      // Document-level querySelector is fine here because pid is a UUID,
      // unique across the app.
      const el=document.querySelector('[data-pid="'+laPerson.id+'"]');
      if(el){
        let sp=el.parentElement;
        while(sp){const cs=getComputedStyle(sp);if(cs.overflowY==="auto"||cs.overflowY==="scroll")break;sp=sp.parentElement;}
        if(sp){const offset=el.getBoundingClientRect().top-sp.getBoundingClientRect().top+sp.scrollTop-28;sp.scrollTo({top:offset,behavior:"smooth"});}
        else el.scrollIntoView({behavior:"smooth",block:"start"});
      }
    }
    if(la&&ACT_TYPE_TO_KEY[la.t])setEditAct({contact:f,action:ACT_TYPE_TO_KEY[la.t]});
  };
  // Icon: real activity → that activity's type icon; fallback "Created"
  // string → use ActIc's Created glyph (person silhouette) so it visually
  // matches the value text. No date / no la → no icon.
  const heroIcon=la?<ActIc type={la.t} size={14} dark style={{color:"rgba(255,255,255,.7)"}}/>:(fallbackDate?<ActIc type="Created" size={14} dark style={{color:"rgba(255,255,255,.7)"}}/>:null);
  return<HeroField label={heroLabel} value={valueText} icon={heroIcon} centered onClick={onPillClick}/>;
})()}</div>
<div style={{display:"flex",alignItems:"center",gap:6,flex:1,justifyContent:"flex-end"}}>
{[["email","Email","Email",14],["call","Call","Call",14],["tour","Tour","Tour",14],["meeting","Meeting","Meeting",16],["sms","Text","Text",14],["task","Task",null,14]].map(([key,tt,actType,sz])=><HeroActBtn key={key} label={tt} onClick={()=>setEditAct({contact:f,action:key})} icon={actType?<ActIc type={actType} size={sz} dark style={{color:"currentColor"}}/>:<Ic name="CheckSquare" size={sz}/>}/>)}
{/* Direct message — opens the chat panel without a listing context.
    The visitor's website 'Messages' inbox surfaces this thread alongside
    per-listing threads. */}
<HeroActBtn label="Message" onClick={async ()=>{
  if(!window.__velocityChat || !window.vPortfolioApi){return;}
  // Resolve the contact's Portfolio account (same lookup the Portfolio
  // tab uses) so we can open a direct thread.
  try{
    const acctRes = await window.vPortfolioApi.listAccountsForAgent();
    const target = (f.email||"").trim().toLowerCase();
    let matchedAccount = null;
    for(const acct of (acctRes.data||[])){
      const m = await window.vPortfolioApi.getAccountMembers(acct.id);
      if((m.data||[]).some(x => (x.email||"").trim().toLowerCase() === target)){
        matchedAccount = acct; break;
      }
    }
    if(!matchedAccount){
      alert("This contact hasn't registered on a Portfolio website yet — direct chat is unavailable until they sign up.");
      return;
    }
    window.__velocityChat.open({contact:f, listing:null, account:matchedAccount});
  }catch(e){
    console.warn("[message direct] resolve account failed:", e?.message||e);
  }
}} icon={<svg width={14} height={14} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>}/>
<div style={{width:1,height:22,background:"rgba(255,255,255,.12)",margin:"0 4px"}}/>
{[["left",!hasPrev,()=>hasPrev&&onNavigate(contacts[ci-1])],["right",!hasNext,()=>hasNext&&onNavigate(contacts[ci+1])]].map(([dir,dis,fn])=><div key={dir} onClick={fn} style={{width:28,height:28,borderRadius:6,background:dis?"transparent":"#262626",border:"1px solid "+(dis?"#454545":"#454545"),display:"flex",alignItems:"center",justifyContent:"center",cursor:dis?"default":"pointer",color:dis?"rgba(255,255,255,.35)":"rgba(255,255,255,.5)",transition:"all .15s"}} onMouseEnter={e=>{if(!dis){e.currentTarget.style.background="#000";e.currentTarget.style.color="#F4BD58";}}} onMouseLeave={e=>{if(!dis){e.currentTarget.style.background="#262626";e.currentTarget.style.color="rgba(255,255,255,.5)";}}}><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points={dir==="left"?"15 18 9 12 15 6":"9 18 15 12 9 6"}/></svg></div>)}
</div>
</div></div>
<div className="dp-tabs" style={{background:"transparent",borderBottom:"none",gap:1,paddingBottom:1}}>{DTABS.map(t=>{const isActive=tab===t.key;return<div key={t.key} className={"dp-tab"+(isActive?" active":"")} style={{background:isActive?"#1a1a1a":"#262626",borderRight:"none"}} onClick={()=>setTabP(t.key)}><Ic name={t.icon} size={15}/>{t.label}</div>;})}</div>
</div>
{tab==="listings"&&<div style={{background:"#eef1f6",borderBottom:"1px solid #dde1e8",padding:"12px 24px",flexShrink:0}}><div ref={listingsToolbarRef} style={{display:"flex",gap:10,alignItems:"center"}}><div style={{flex:`1 1 ${locationMinW}px`,minWidth:locationMinW}}><ListingLocationField values={listingLocations} onChange={setListingLocations}/></div>{visibleFilters.map(item=><div key={item.key} style={{flex:`1 1 ${item.minWidth}px`,minWidth:item.minWidth}}>{item.node}</div>)}{!!hiddenFilters.length&&<MoreFilters items={hiddenFilters} activeCount={hiddenActiveCount}/>}</div></div>}
<div style={{flex:1,overflow:(tab==="listings"||tab==="portfolio")?"hidden":"auto",padding:(tab==="listings"||tab==="portfolio")?0:"28px 28px 28px",scrollbarGutter:(tab==="listings"||tab==="portfolio")?"auto":"stable",position:"relative",display:tab==="listings"?"flex":"block",flexDirection:"column",minHeight:0}}>
{tab==="contact"&&<ContactTabV2 f={f} sv={sv} setF={setF} onSave={onSave} activities={activities} contactId={contact.id} onActionClick={action=>setEditAct({contact:f,action})} onDeleteContact={onDeleteContact} onContactAction={onContactAction} contacts={contacts} onBack={onBack} scrollToPersonRef={scrollToPersonRef}/>}
{tab==="activity"&&(()=>{const BC2="#d5d9e2";const TH2={textAlign:"left",padding:"12px 16px",fontSize:11,fontWeight:600,color:TXTSUB,textTransform:"uppercase",letterSpacing:.5,background:"#eef1f6",position:"sticky",top:0,zIndex:10,boxShadow:`inset 0 1px 0 ${BC2}, inset 0 -1px 0 ${BC2}`};const TD2={padding:"10px 16px",fontSize:13,color:TXT,boxShadow:"inset 0 -1px 0 #e5e7eb",verticalAlign:"middle"};const getIni=n=>n?n.split(" ").map(w=>w[0]).join("").slice(0,2).toUpperCase():"?";const fmtActD=d=>{if(!d)return"—";const today=new Date();const yyyy=today.getFullYear();const mm=String(today.getMonth()+1).padStart(2,"0");const dd=String(today.getDate()).padStart(2,"0");const todayStr=`${yyyy}-${mm}-${dd}`;const yest=new Date(today);yest.setDate(yest.getDate()-1);const yyyyY=yest.getFullYear();const mmY=String(yest.getMonth()+1).padStart(2,"0");const ddY=String(yest.getDate()).padStart(2,"0");const yestStr=`${yyyyY}-${mmY}-${ddY}`;if(d===todayStr)return"Today";if(d===yestStr)return"Yesterday";return fmtD(d);};const FilterChip=({value,onChange,options,label,icon,getOptionIcon,getValueIcon,tip,hideIconWhenAll,noIconInField})=>{
  const isActive=value!=="all";
  const[expanded,setExpanded]=useState(isActive);
  const[open,setOpen]=useState(false);
  const[hovX,setHovX]=useState(false);
  const[hov,setHov]=useState(false);
  const ref=useRef(null);
  useEffect(()=>{setExpanded(isActive);},[isActive]);
  useEffect(()=>{if(!open&&!expanded)return;const h=e=>{if(ref.current&&!ref.current.contains(e.target)){setOpen(false);setHov(false);if(!isActive)setExpanded(false);}};document.addEventListener("mousedown",h);return()=>document.removeEventListener("mousedown",h);},[open,expanded,isActive]);
  const handleToggle=e=>{e.preventDefault();if(open){setOpen(false);setHov(false);if(!isActive)setTimeout(()=>setExpanded(false),140);return;}if(!expanded){setExpanded(true);setTimeout(()=>setOpen(true),360);}else{setOpen(true);}};
  const clearOrClose=e=>{e.stopPropagation();e.preventDefault();setHov(false);if(isActive){onChange("all");setOpen(false);setTimeout(()=>setExpanded(false),140);}else{setOpen(false);setTimeout(()=>setExpanded(false),140);}};
  const valIcon=getValueIcon&&isActive?getValueIcon(value):icon;
  const collapsed=!expanded;
  const showHover=hov&&collapsed&&!open;
  const borderColor=open?"#d4d4e8":(showHover?"var(--primary)":"#dde1e8");
  const chipBg=collapsed?(showHover?"var(--primary)":"#f8f9fb"):"#fff";
  const iconColor=collapsed?(showHover?"#fff":"#a0a8b8"):TXT;
  // X only on hover, only when expanded and no value (hover swaps chevron→X). With value, always chevron.
  const showXIcon=hov&&!collapsed&&!isActive;
  // Field icon: hide if noIconInField (only when expanded), or hideIconWhenAll && in 'all' state
  const hideFieldIcon=(!collapsed&&noIconInField)||(!collapsed&&!isActive&&hideIconWhenAll);
  const trigger=<div onMouseEnter={()=>setHov(true)} onMouseLeave={()=>{setHov(false);setHovX(false);}} onMouseDown={handleToggle} style={{height:28,width:collapsed?28:140,padding:collapsed?0:"0 4px 0 10px",fontSize:12,fontWeight:400,color:TXT,border:"1px solid "+borderColor,borderRadius:open?"5px 5px 0 0":5,backgroundColor:chipBg,cursor:"pointer",display:"flex",alignItems:"center",justifyContent:collapsed?"center":"flex-start",gap:collapsed?0:8,fontFamily:"'Open Sans',sans-serif",userSelect:"none",whiteSpace:"nowrap",boxSizing:"border-box",transition:"width .34s ease-out, border-color .15s, color .15s",overflow:"hidden",flexShrink:0}}>{!hideFieldIcon&&<span style={{display:"inline-flex",alignItems:"center",flexShrink:0,color:iconColor,opacity:collapsed?1:.6,transition:"color .15s, opacity .15s"}}>{valIcon}</span>}{!collapsed&&<><span style={{flex:1,minWidth:0,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap",color:TXT}}>{isActive?value:label}</span><span onMouseDown={showXIcon?clearOrClose:undefined} onMouseEnter={()=>setHovX(true)} onMouseLeave={()=>setHovX(false)} style={{display:"inline-flex",alignItems:"center",justifyContent:"center",width:20,height:20,borderRadius:3,flexShrink:0,color:showXIcon?(hovX?"var(--primary)":"#64748b"):"#94a3b8",cursor:showXIcon?"pointer":"default"}}>{showXIcon?<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>:<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{transform:open?"rotate(180deg)":"none"}}><polyline points="6 9 12 15 18 9"/></svg>}</span></>}</div>;
  const trig=tip&&collapsed?<Tip text={tip} pos="top" portal={true}>{trigger}</Tip>:trigger;
  return<div ref={ref} style={{position:"relative",display:"inline-flex"}}>{trig}{open&&expanded&&<div className="fmenu" style={{position:"absolute",top:"100%",right:0,minWidth:140,maxHeight:288,zIndex:50,borderTop:"none"}}>{value!=="all"&&<div onMouseDown={()=>{onChange("all");setOpen(false);setTimeout(()=>setExpanded(false),140);}} className="fopt" style={{display:"flex",alignItems:"center",gap:8,color:TXT,fontSize:12}}><span style={{display:"inline-flex",alignItems:"center",opacity:.6,flexShrink:0}}>{getOptionIcon&&getOptionIcon("all")}</span><span style={{overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap",flex:1,minWidth:0}}>{label}</span></div>}{options.filter(o=>o!==value).map(o=><div key={o} onMouseDown={()=>{onChange(o);setOpen(false);}} className="fopt" style={{display:"flex",alignItems:"center",gap:8,color:TXT,fontSize:12}}><span style={{display:"inline-flex",alignItems:"center",opacity:.6,flexShrink:0}}>{getOptionIcon&&getOptionIcon(o)}</span><span style={{overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap",flex:1,minWidth:0}}>{o}</span></div>)}</div>}</div>;
};
const ActDD=({value,onChange,options,label,align,fullWidth,getTriggerIcon,getOptionIcon})=>{const[open,setOpen]=useState(false);const ref=React.useRef(null);React.useEffect(()=>{if(!open)return;const h=e=>{if(ref.current&&!ref.current.contains(e.target))setOpen(false);};document.addEventListener("mousedown",h);return()=>document.removeEventListener("mousedown",h);},[open]);const display=value==="all"?label:value;const menuPos=align==="right"?{right:0}:{left:0};const trigIcon=getTriggerIcon?getTriggerIcon(value):null;return<div ref={ref} style={{position:"relative",display:fullWidth?"block":"inline-block",width:fullWidth?"100%":"auto"}}><div onClick={()=>setOpen(!open)} style={{height:30,minWidth:fullWidth?undefined:120,width:fullWidth?"100%":undefined,padding:trigIcon?"0 28px 0 8px":"0 28px 0 10px",fontSize:12,fontWeight:500,color:TXT,border:"1px solid #d4d4e8",borderRadius:open?"6px 6px 0 0":6,background:"#fff",cursor:"pointer",display:"flex",alignItems:"center",gap:trigIcon?6:0,fontFamily:"'Open Sans',sans-serif",userSelect:"none",position:"relative",whiteSpace:"nowrap",boxSizing:"border-box"}}>{trigIcon&&<span style={{display:"inline-flex",alignItems:"center",flexShrink:0}}>{trigIcon}</span>}<span style={{overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap",flex:1,minWidth:0}}>{display}</span><svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="#94a3b8" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{position:"absolute",right:8,top:"50%",transform:"translateY(-50%)"}}><polyline points="6 9 12 15 18 9"/></svg></div>{open&&<div className="fmenu" style={{minWidth:"100%",...menuPos,maxHeight:288}}>{value!=="all"&&<div onClick={()=>{onChange("all");setOpen(false);}} className="fopt" style={{display:"flex",alignItems:"center",gap:8,color:TXT}}>{getOptionIcon&&getOptionIcon("all")}<span style={{overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap",flex:1,minWidth:0}}>{label}</span></div>}{options.filter(o=>o!==value).map(o=><div key={o} onClick={()=>{onChange(o);setOpen(false);}} className="fopt" style={{display:"flex",alignItems:"center",gap:8,color:TXT}}>{getOptionIcon&&getOptionIcon(o)}<span style={{overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap",flex:1,minWidth:0}}>{o}</span></div>)}</div>}</div>;};
const SH2=({l,k,w,pl,style:sx})=>{const a2=actSort===k||actSort===k+"-desc";const isDesc=actSort===k+"-desc";return<th style={{...TH2,width:w,paddingLeft:pl!==undefined?pl:14,cursor:"pointer",userSelect:"none",...sx}} onClick={()=>setActSort(prev=>prev===k?k+"-desc":k)}><div style={{display:"flex",alignItems:"center",gap:4}}>{l}<span className="th-arrow" style={{display:"inline-flex",color:a2?"#5a52e0":"#cbd5e1",transform:isDesc?"rotate(180deg)":"",opacity:a2?1:0}}><Ic name="ChevronDown" size={11}/></span></div></th>;};
return<div style={{margin:"-28px -35px -28px -28px",display:"flex",flexDirection:"column",height:"calc(100% + 56px)"}}>
<div style={{padding:"20px 24px",display:"flex",alignItems:"center",flexShrink:0,gap:10,position:"relative"}}>
<div style={{display:"flex",gap:10,flexShrink:0}}><div style={{width:180}}><div style={{display:"flex",alignItems:"center",gap:6,padding:"5px 10px",borderRadius:6,border:"1px solid #d4d4e8",background:"#fff",minHeight:30,boxSizing:"border-box"}}><Ic name="Search" size={14} style={{color:"#94a3b8",flexShrink:0}}/><input value={actSearch} onFocus={()=>setActSearchFoc(true)} onBlur={()=>setActSearchFoc(false)} onChange={e=>{setActSearch(e.target.value);setActPage(1);}} placeholder={actSearchFoc?"":"Subject or Message"} style={{border:"none",outline:"none",background:"transparent",fontSize:12,color:"#1f2937",flex:1,minWidth:0,fontFamily:"inherit"}}/>{actSearch&&<div onClick={()=>{setActSearch("");setActPage(1);}} style={{cursor:"pointer",color:"#94a3b8",display:"flex",alignItems:"center",padding:2}}><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg></div>}</div></div></div>
<div style={{flex:1}}/>
<div style={{position:"absolute",left:0,right:0,top:0,bottom:0,display:"flex",alignItems:"center",justifyContent:"center",pointerEvents:"none"}}><span style={{fontSize:13,fontWeight:600,color:"#94a3b8"}}>{actFiltered.length} Activit{actFiltered.length===1?"y":"ies"}</span>{syncing&&<span style={{fontSize:10,color:"#94a3b8",display:"flex",alignItems:"center",gap:4,marginLeft:8}}><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{animation:"spin 1s linear infinite"}}><path d="M21 12a9 9 0 11-6.219-8.56"/></svg>syncing</span>}</div>
<div style={{display:"flex",gap:6,justifyContent:"flex-end",alignItems:"center",flexShrink:0,position:"relative"}}>{(()=>{const PPL_ICON=<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" style={{flexShrink:0}}><circle cx="9" cy="8" r="3.5"/><rect x="2.5" y="13" width="13" height="7.5" rx="3.75"/><circle cx="17" cy="9.5" r="2.5"/><rect x="13" y="14" width="9" height="6" rx="3"/></svg>;const ONE_ICON=<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" style={{flexShrink:0}}><circle cx="12" cy="8" r="3.5"/><rect x="5" y="13" width="14" height="7.5" rx="3.75"/></svg>;const ONE_ICON_FILLED=<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" style={{flexShrink:0}}><circle cx="12" cy="8" r="3.5"/><rect x="5" y="13" width="14" height="7.5" rx="3.75"/></svg>;const BOLT_ICON=<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{flexShrink:0}}><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>;const BOLT_ICON_FILLED=<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{flexShrink:0}}><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>;return<>{(f.people&&f.people.length>1)?<FilterChip value={actFPerson} onChange={v=>{setActFPerson(v);setActPage(1);}} options={actPeople} label="Everyone" icon={<Ic name="TabUser" size={14}/>} tip="Name Filter" hideIconWhenAll={true} noIconInField={true} getOptionIcon={v=>v==="all"?PPL_ICON:null} getValueIcon={v=><Ic name="TabUser" size={14}/>}/>:null}<FilterChip value={actFAction} onChange={v=>{setActFAction(v);setActPage(1);}} options={actTypes} label="All Actions" icon={BOLT_ICON_FILLED} tip="Action Filter" hideIconWhenAll={true} getOptionIcon={v=>v==="all"?BOLT_ICON:<ActIc type={v} size={13} dark={false}/>} getValueIcon={v=>v==="all"?BOLT_ICON:<ActIc type={v} size={13} dark={false}/>}/></>;})()}<ActProviderChip emailUser={emailUser} openConnectModal={openConnectModal} disconnectProvider={disconnectProvider}/></div>
</div>
<div className="tbl-scroll" style={{flex:1,minHeight:0}}>
<div style={{marginLeft:24,paddingRight:16}}>{(()=>{
const isLast2=i2=>i2===actPaged.length-1;
const tdFirst2={boxShadow:`inset 1px 0 0 ${BC2}, inset 0 -1px 0 #e5e7eb`};
const tdLast2={boxShadow:`inset -1px 0 0 ${BC2}, inset 0 -1px 0 #e5e7eb`};
const tdFirstL2={boxShadow:`inset 1px 0 0 ${BC2}, inset 0 -1px 0 ${BC2}`,borderRadius:"0 0 0 8px"};
const tdLastL2={boxShadow:`inset -1px 0 0 ${BC2}, inset 0 -1px 0 ${BC2}`,borderRadius:"0 0 8px 0"};
const tdMidL2={boxShadow:`inset 0 -1px 0 ${BC2}`};
return<table style={{width:"100%",borderCollapse:"separate",borderSpacing:0,tableLayout:"fixed"}}><colgroup><col style={{width:"18%"}}/><col style={{width:"13%"}}/><col style={{width:"14%"}}/><col style={{width:"13%"}}/><col/><col style={{width:44}}/></colgroup>
<thead><tr>
<SH2 l="Name" k="name" pl={14} style={{borderRadius:"8px 0 0 0",boxShadow:`inset 0 1px 0 ${BC2}, inset 0 -1px 0 ${BC2}, inset 1px 0 0 ${BC2}`}}/>
<SH2 l="Action" k="action" pl={14}/>
<SH2 l="Date" k="date"/>
<th style={TH2}>Subject</th>
<th style={TH2}>Message</th>
<th style={{...TH2,width:44,borderRadius:"0 8px 0 0",boxShadow:`inset 0 1px 0 ${BC2}, inset 0 -1px 0 ${BC2}, inset -1px 0 0 ${BC2}`}}></th>
</tr></thead>
<tbody>{actPaged.map((a,i)=>{const il=isLast2(i);const canEdit=!!ACT_TYPE_TO_KEY[a.t];const isEmail=a.synced&&a.msgId;const openRow=()=>{if(isEmail)setReadEmail(a);else if(canEdit)setEditAct({contact:f,action:ACT_TYPE_TO_KEY[a.t]});};return<tr key={a.id} className={"trow act-row"+(i%2?" trow-even":"")}>
<td style={{...TD2,padding:"6px 4px 6px 8px",width:180,...(il?tdFirstL2:tdFirst2)}}><div className="act-name-zone" onClick={openRow}><div className="nav act-av" style={{width:30,height:30,borderRadius:"50%",border:"1.5px solid #e2e8f0",display:"flex",alignItems:"center",justifyContent:"center",fontSize:11,fontWeight:700,color:"#94a3b8",flexShrink:0}}>{getIni(a.n)}</div><span className="cname act-name-txt" style={{fontWeight:600,fontSize:12,color:TXT,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis",transition:"color .15s",marginLeft:4}}>{a.n}</span></div></td>
<td className="act-action-cell" style={{...TD2,paddingLeft:14,...(il?tdMidL2:{})}}><div className="act-action-zone" onClick={openRow}><div className="act-action-inner" style={{display:"flex",alignItems:"center",gap:6,transition:"color .15s"}}><span className="act-action-ic" style={{display:"inline-flex",alignItems:"center",flexShrink:0,opacity:.5,transition:"opacity .15s"}}><ActIc type={a.t} size={13} style={{color:"currentColor"}}/></span><span style={{fontSize:12}}>{a.t}{(()=>{
  // For Chat rows we receive subtype = listingId (or 'Direct message').
  // Resolve listingId → address via LISTING_DATA so the agent sees a
  // readable label instead of the raw MLS string. The listingId stays
  // in a.sub as a stable handle for any "Open chat" follow-up wiring.
  if(a.t==="Chat" && a.sub && a.sub!=="Direct message"){
    const det = (typeof LISTING_DATA!=="undefined" && Array.isArray(LISTING_DATA))
      ? LISTING_DATA.find(l=>l.id===a.sub) : null;
    const label = det && det.addr ? det.addr : a.sub;
    const dirIc = a.direction==="outbound" ? " ↗" : a.direction==="inbound" ? " ↘" : "";
    return <span style={{color:TXTSUB}}>{" · "+label+dirIc}</span>;
  }
  return a.sub ? <span style={{color:TXTSUB}}>{" · "+a.sub}</span> : null;
})()}</span></div></div></td>
<td style={{...TD2,fontSize:12,...(il?tdMidL2:{})}}>{fmtActD(a.d)}{a.dt&&(()=>{try{const dd=new Date(a.dt);if(isNaN(dd))return"";const h=dd.getHours();const m=dd.getMinutes();const ap=h>=12?"PM":"AM";const h12=h===0?12:h>12?h-12:h;return<span style={{color:"#94a3b8",marginLeft:6,fontSize:12}}>{String(h12).padStart(2,"0")+":"+String(m).padStart(2,"0")+ap}</span>;}catch(e){return"";}})()}</td>
<td style={{...TD2,fontWeight:500,fontSize:12,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap",...(il?tdMidL2:{})}}><SubjectCell subj={a.t==="Tour"?a.l:(a.subject||"")} clickable={isEmail||canEdit} onOpen={openRow}/></td>
<td style={{...TD2,fontSize:12,color:TXTSUB,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap",...(il?tdMidL2:{})}}>{(()=>{let prev=(a.preview||a.m||"")
.replace(/&amp;/g,"&").replace(/&lt;/g,"<").replace(/&gt;/g,">").replace(/&#39;/g,"'").replace(/&quot;/g,'"')
.replace(/On\s+\w{3}\s+\d{1,2},\s+\d{4},?\s+at\s+\d{1,2}:\d{2}\s*[AP]M.*$/is,"")
.replace(/On\s+\w+,\s+\w+\s+\d{1,2},\s+\d{4}\s+at\s+\d{1,2}:\d{2}.*$/is,"")
.replace(/From:\s*.*?(Sent|Date):\s*.*$/is,"")
.trim();
return(isEmail||canEdit)?<div className="act-msg-zone" style={{cursor:"pointer",transition:"color .15s",display:"block",overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap",lineHeight:"24px",margin:"-10px -14px",padding:"10px 14px"}} onClick={e=>{e.stopPropagation();openRow();}}>{prev}</div>:<span style={{display:"block",overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{prev}</span>;})()}</td>
<td style={{...TD2,padding:"10px 14px 10px 8px",...(il?tdLastL2:tdLast2)}}><Tip text="Delete" pos="top"><button className="aicon aicon-danger act-del-btn" style={{width:26,height:26}} onClick={e=>{e.stopPropagation();setDelAct(a);}}><Ic name="Trash" size={14}/></button></Tip></td>
</tr>;})}{actFiltered.length===0&&<tr><td colSpan={6} style={{...TD2,padding:60,textAlign:"center",color:TXTSUB,boxShadow:`inset 1px 0 0 ${BC2}, inset -1px 0 0 ${BC2}, inset 0 -1px 0 ${BC2}`,borderRadius:"0 0 8px 8px"}}><Ic name="TabList" size={32} style={{color:"#dde1e8",marginBottom:12,display:"block",margin:"0 auto 12px"}}/><div style={{fontSize:15,fontWeight:600,marginBottom:4}}>No Activity</div><div style={{fontSize:12}}>Use the action buttons above to log your first activity</div></td></tr>}</tbody></table>;})()}</div>
{actPages>1&&<div style={{display:"flex",justifyContent:"center",padding:"24px 0",gap:4}}><button className="pbtn" disabled={actPage===1} onClick={()=>setActPage(actPage-1)}><Ic name="ChevronLeft" size={15}/></button>{Array.from({length:Math.min(actPages,5)},(_,i2)=>i2+Math.max(1,Math.min(actPage-2,actPages-4))).map(p2=><button key={p2} className={"pbtn"+(p2===actPage?" on":"")} onClick={()=>setActPage(p2)}>{p2}</button>)}<button className="pbtn" disabled={actPage===actPages} onClick={()=>setActPage(actPage+1)}><Ic name="ChevronRight" size={15}/></button></div>}
</div>
</div>;})()}
{tab==="notes"&&<NotesTab contact={f} onSave={v=>sv("notes",v)}/>}
{tab==="tasks"&&<TasksTab contact={f}/>}
{tab==="tags"&&<TagsTab contact={f} allTags={tags} onUpdate={v=>sv("tags",v)} onAddTag={onAddTag}/>}
{tab==="listings"&&<ListingsTab contact={f} sType={sType} setSType={setSType} priceF={priceF} setPriceF={setPriceF} bedsF={bedsF} setBedsF={setBedsF} bathsF={bathsF} setBathsF={setBathsF} sqftF={sqftF} setSqftF={setSqftF} typeF={typeF} setTypeF={setTypeF} onLogActivity={onLogActivity}/>}
{tab==="portfolio"&&<PortfolioTab contact={f} onLogActivity={onLogActivity}/>}
{tab==="events"&&<EventsTab contact={f} activities={activities} allContacts={allContacts||contacts} gCalOrphans={gCalOrphans} onDeleteActivity={onDeleteActivity} onDeleteOrphan={onDeleteOrphan}/>}
{tab==="campaigns"&&<CampaignsTab/>}
{tab==="deals"&&<DealsTab contact={f}/>}
{!["contact","activity","notes","tasks","tags","listings","portfolio","events","campaigns","deals"].includes(tab)&&<div style={{textAlign:"center",padding:60,color:TXTSUB}}><Ic name={DTABS.find(t=>t.key===tab)?.icon||"Activity"} size={32} style={{color:"#dde1e8",marginBottom:12}}/><div style={{fontSize:15,fontWeight:600,marginBottom:4}}>{DTABS.find(t=>t.key===tab)?.label}</div><div style={{fontSize:12}}>Coming soon</div></div>}
</div>
{editAct&&editAct.action==="email"&&<EmailComposer contact={editAct.contact} onClose={()=>{setEditAct(null);if(emailUser)setTimeout(triggerSync,2000);}} onLog={onLogActivity} emailUser={emailUser} replyTo={editAct.replyTo} replySubject={editAct.replySubject} origBody={editAct.origBody} origIsHtml={editAct.origIsHtml} origFrom={editAct.origFrom} origDate={editAct.origDate}/>}
{editAct&&editAct.action!=="email"&&<ActivityModalShared contact={editAct.contact} action={editAct.action} onClose={()=>setEditAct(null)} onLog={onLogActivity}/>}
{readEmail&&<EmailReader email={readEmail} contact={f} onClose={()=>setReadEmail(null)} emailUser={emailUser} onReply={({to,subject,origBody,origIsHtml,origFrom,origDate})=>{setReadEmail(null);setEditAct({contact:f,action:"email",replyTo:to,replySubject:subject,origBody,origIsHtml,origFrom,origDate});}}/>}
{delAct&&<ConfirmModal open={true} onClose={()=>setDelAct(null)} onConfirm={()=>{const isSync=delAct.synced&&delAct.msgId;if(isSync){dismissActivity(delAct.id);}else if(onDeleteActivity){onDeleteActivity(contact.id,delAct.id);}setDelAct(null);}} icon={<Ic name="Trash2" size={16} style={{color:"#fff"}}/>} title="Delete Activity" itemName={delAct.subject||(delAct.t+(delAct.sub?" · "+delAct.sub:""))} message="Delete this activity from the contact?" destructive>{delAct.synced&&delAct.msgId&&<div style={{fontSize:12,color:TXTSUB,lineHeight:1.5}}>This will not delete the email from your mailbox.</div>}</ConfirmModal>}
{manageField==="types"&&<ManageListModal open={true} onClose={()=>setManageField(null)} title="Manage Types" items={localTypes} onAdd={n=>{setLocalTypes(p=>[...p,n]);}} onRename={(o,n)=>{setLocalTypes(p=>p.map(t=>t===o?n:t));}} onDelete={n=>{setLocalTypes(p=>p.filter(t=>t!==n));}} icon="Tag"/>}
{manageField==="sources"&&<ManageListModal open={true} onClose={()=>setManageField(null)} title="Manage Sources" items={localSources.map(s=>typeof s==="string"?s:s.label)} onAdd={n=>{setLocalSources(p=>[...p,n]);}} onRename={(o,n)=>{setLocalSources(p=>p.map(s=>(typeof s==="string"?s:s.label)===o?n:s));}} onDelete={n=>{setLocalSources(p=>p.filter(s=>(typeof s==="string"?s:s.label)!==n));}} icon="Globe"/>}
</div>;}

Object.assign(window,{fmtPhone,parsePhone,cfValidPhone,FRow,DpTextField,DpPhoneField,DpDropField,DpMultiField,ListingLocationField,AmenitiesFilter,VirtualFilter,KeywordFilter,MoreFilters,DeletePrimaryModal,PersonCard,ContactTabV2,DetailPage});
