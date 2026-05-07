const{useState,useRef,useMemo}=React;

function StatusFilter({selected,onChange}){
  const r=useRef(null);const scrollRef=useRef(null);const[o,setO]=useDrop(r);const[xHov,setXHov]=useState(false);
  const tog=s=>onChange(selected.includes(s)?selected.filter(x=>x!==s):[...selected,s]);
  React.useEffect(()=>{if(!o)return;const ROW_H=36;const kh=e=>{if(e.key==="Escape"){setO(false);return;}const ch=e.key.toLowerCase();if(ch.length===1&&ch>="a"&&ch<="z"&&scrollRef.current){const idx=STATUSES_FILTER.findIndex(x=>x.toLowerCase().startsWith(ch));if(idx>=0)scrollRef.current.scrollTop=idx*ROW_H;}};document.addEventListener("keydown",kh);return()=>document.removeEventListener("keydown",kh);},[o]);
  return<div className="fdd" ref={r}>
    <div className={"ftrig"+(o?" open":"")} onClick={()=>setO(!o)} onMouseEnter={()=>setXHov(true)} onMouseLeave={()=>setXHov(false)}>
      <div style={{display:"flex",alignItems:"center",gap:8,overflow:"hidden",flex:1}}>
        <Ic name="Signal" size={15} style={{color:"#818cf8"}}/>
        {selected.length>0?<span style={{fontSize:12,color:TXT,overflow:"hidden",flex:1,minWidth:0}}><FmtMulti items={selected}/></span>:<span style={{color:"#94a3b8",fontSize:13}}>Status</span>}
      </div>
      {selected.length>0&&xHov?<span className="fclear-swap" onClick={e=>{e.stopPropagation();onChange([]);}}><Ic name="X" size={14}/></span>:<span style={{color:"#94a3b8",transition:"transform .2s",transform:o?"rotate(180deg)":"",display:"flex"}}><Ic name="ChevronDown" size={15}/></span>}
    </div>
    {o&&<div className="fmenu"><div className="fmenu-scroll" ref={scrollRef}>
      {STATUSES_FILTER.map(s=>{
        const isNone=s==="None";
        // "None" filter row matches contacts with empty status. Render
        // without a status dot (since it represents "no status") and with
        // a muted label so it visually distinguishes from the colored
        // status options above.
        return<div key={s} className="fopt" onClick={()=>tog(s)}>
          <div className="fchk">{selected.includes(s)&&CHKSVG}</div>
          {isNone?<span style={{display:"inline-block",width:12,height:12,flexShrink:0}}/>:<SDot status={s} size={12}/>}
          <span style={{color:selected.includes(s)?TXTNAME:(isNone?TXTSUB:TXT),fontWeight:selected.includes(s)?600:400}}>{s}</span>
        </div>;
      })}
    </div></div>}
  </div>;
}

function MultiFilter({label,icon,options,selected,onChange}){const r=useRef(null);const scrollRef=useRef(null);const[o,setO]=useDrop(r);const[xHov,setXHov]=useState(false);const tog=v=>onChange(selected.includes(v)?selected.filter(x=>x!==v):[...selected,v]);const allOpts=[...options,"None"];
React.useEffect(()=>{if(!o)return;const ROW_H=36;const kh=e=>{if(e.key==="Escape"){setO(false);return;}const ch=e.key.toLowerCase();if(ch.length===1&&ch>="a"&&ch<="z"&&scrollRef.current){const idx=allOpts.findIndex(x=>x.toLowerCase().startsWith(ch));if(idx>=0)scrollRef.current.scrollTop=idx*ROW_H;}};document.addEventListener("keydown",kh);return()=>document.removeEventListener("keydown",kh);},[o,allOpts]);
return<div className="fdd" ref={r}><div className={"ftrig"+(o?" open":"")} onClick={()=>setO(!o)} onMouseEnter={()=>setXHov(true)} onMouseLeave={()=>setXHov(false)}><div style={{display:"flex",alignItems:"center",gap:8,overflow:"hidden",flex:1}}>{selected.length>0?<span style={{fontSize:12,color:TXT,overflow:"hidden",flex:1,minWidth:0}}><FmtMulti items={selected}/></span>:<span style={{color:"#94a3b8",fontSize:13}}>{label}</span>}</div>{selected.length>0&&xHov?<span className="fclear-swap" onClick={e=>{e.stopPropagation();onChange([]);}}><Ic name="X" size={14}/></span>:<span style={{color:"#94a3b8",transition:"transform .2s",transform:o?"rotate(180deg)":"",display:"flex"}}><Ic name="ChevronDown" size={15}/></span>}</div>{o&&<div className="fmenu"><div className="fmenu-scroll" ref={scrollRef}>{allOpts.map(x=><div key={x} className="fopt" onClick={()=>tog(x)}><div className="fchk">{selected.includes(x)&&CHKSVG}</div><span style={{color:selected.includes(x)?TXTNAME:TXT,fontWeight:selected.includes(x)?600:400}}>{x}</span></div>)}</div></div>}</div>;}

const STAR_S=<svg width="14" height="14" viewBox="0 0 24 24" fill="#F4BD58" stroke="none" style={{flexShrink:0}}><path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"/></svg>;
const BLDG_S=<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#94a3b8" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{flexShrink:0}}><rect x="4" y="2" width="16" height="20" rx="2"/><path d="M9 22v-4h6v4"/></svg>;
function HlText({text,query}){if(!query||!text)return<span>{text}</span>;const idx=text.toLowerCase().indexOf(query.toLowerCase());if(idx===-1)return<span style={{fontWeight:400}}>{text}</span>;return<span style={{fontWeight:400}}>{text.slice(0,idx)}<strong style={{fontWeight:700}}>{text.slice(idx,idx+query.length)}</strong>{text.slice(idx+query.length)}</span>;}
function SearchBox({search,setSearch,contacts,onSelect}){const r=useRef(null);const[f,setF]=useDrop(r);const MIN_CHARS=3;
const sg=useMemo(()=>{const q=search.trim().toLowerCase();if(!q||q.length<MIN_CHARS||!f)return[];const results=[];const isCompany=c=>c.displayAs==="company";
contacts.forEach(c=>{const people=c.people&&c.people.length?c.people:null;const primary=people?people.find(p=>p.role==="Primary"):null;const companyDisplay=isCompany(c);
if(people){let primaryMatched=false;people.forEach(p=>{const nm=(p.name||"").toLowerCase();const co2=(p.company||"").toLowerCase();if(nm.includes(q)||co2.includes(q)){const isP=p.role==="Primary";if(isP)primaryMatched=true;if(isP&&companyDisplay&&p.company){results.push({id:c.id+"-"+p.id,contact:c,matchType:"primary",matchedName:p.company,contextLine:p.name,isPrimary:true});}else{results.push({id:c.id+"-"+p.id,contact:c,matchType:isP?"primary":"secondary",matchedName:p.name||"Unnamed",contextLine:isP?(p.company||""):(primary?primary.name:c.name),isPrimary:isP,person:p});}}});if(!primaryMatched&&(c.company||"").toLowerCase().includes(q)){if(companyDisplay){results.push({id:c.id+"-co",contact:c,matchType:"primary",matchedName:c.company,contextLine:primary?primary.name:c.name,isPrimary:true});}else if(primary){results.push({id:c.id+"-"+primary.id,contact:c,matchType:"primary",matchedName:primary.name||"Unnamed",contextLine:c.company||"",isPrimary:true});}}}else{const nm=c.name.toLowerCase();const co=(c.company||"").toLowerCase();if(nm.includes(q)||co.includes(q)){if(companyDisplay&&c.company){results.push({id:c.id+"-p",contact:c,matchType:"primary",matchedName:c.company,contextLine:c.name,isPrimary:true});}else{results.push({id:c.id+"-p",contact:c,matchType:"primary",matchedName:c.name,contextLine:c.company||"",isPrimary:true});}}}});
return results.slice(0,8);},[search,contacts,f]);
const sh=f&&search.trim().length>=MIN_CHARS&&sg.length>0;const q=search.trim();
const[foc,setFoc]=useState(false);
return<div className="sw" ref={r}><div className={"sb"+(sh?" sopen":"")}><Ic name="Search" size={16}/><input placeholder={foc?"":"Name or Company"} value={search} onChange={e=>setSearch(e.target.value)} onFocus={()=>{setFoc(true);setF(true);}} onBlur={()=>setFoc(false)} onKeyDown={e=>{if(e.key==="Enter"){setF(false);e.target.blur();}}}/>{search&&<span className="fclear" onClick={()=>{setSearch("");setF(false);}}><Ic name="X" size={14}/></span>}</div>{sh&&<div className="smenu">{sg.map(r2=><div key={r2.id} className="sitem" onClick={()=>{if(onSelect){onSelect(r2.contact,r2);setF(false);}else{setSearch(r2.matchedName);setF(false);}}}><div style={{width:14,display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0}}>{r2.matchType==="primary"?STAR_S:r2.matchType==="secondary"?<Ic name="Link" size={12} style={{color:"#94a3b8"}}/>:BLDG_S}</div><div style={{minWidth:0,flex:1,overflow:"hidden"}}><div style={{color:TXTNAME,fontSize:12,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}><HlText text={r2.matchedName} query={q}/></div>{r2.contextLine&&<div style={{fontSize:10,color:TXTSUB,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis",marginTop:1,lineHeight:1.3}}>{r2.contextLine}</div>}</div></div>)}</div>}</div>;}

Object.assign(window,{StatusFilter,MultiFilter,SearchBox});
