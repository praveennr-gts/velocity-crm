// @ts-nocheck
import React, { useState } from 'react';
import { TXTSUB, TXTNAME, uid } from '../data.js';
import { Ic } from '../icons.jsx';

function CampaignsTab(){
const SEED=()=>[{id:uid(),name:"Customer - Newly Closed",desc:"Congratulate, thank and follow up with a newly closed customer.",start:"2024-03-31",duration:"360 Day(s)",emails:6,events:2,completed:2,active:true},{id:uid(),name:"Happy Anniversary",desc:"Wish your contact a Happy Anniversary.",start:"2024-04-02",duration:"Ongoing",emails:1,events:1,completed:0,active:true},{id:uid(),name:"Happy Birthday",desc:"Wish your contact a Happy Birthday.",start:"2024-04-02",duration:"Ongoing",emails:1,events:1,completed:0,active:true},{id:uid(),name:"Listing Alert",desc:"Follow up with an inquiry on a listing.",start:"2024-02-21",duration:"Ongoing",emails:5,events:3,completed:3,active:false},{id:uid(),name:"Buyer - Website Inquiry",desc:"Follow up with an inquiry on a listing.",start:"2024-12-28",duration:"45 Day(s)",emails:5,events:3,completed:7,active:false}];
const[campaigns,setCampaigns]=useState(SEED);
const[search,setSearch]=useState("");
const[sortKey,setSortKey]=useState("start");
const[sortDir,setSortDir]=useState("asc");
const togActive=id=>setCampaigns(p=>p.map(c=>c.id===id?{...c,active:!c.active}:c));
const del=id=>setCampaigns(p=>p.filter(c=>c.id!==id));
const sort=k=>{if(sortKey===k)setSortDir(d=>d==="asc"?"desc":"asc");else{setSortKey(k);setSortDir("asc");}};
const fmtStart=d=>{if(!d)return"—";const p=d.split("-");return p[1]+"-"+p[2]+"-"+p[0].slice(2);};
const filtered=campaigns.filter(c=>!search||c.name.toLowerCase().includes(search.toLowerCase())||c.desc.toLowerCase().includes(search.toLowerCase())).sort((a,b)=>{const d=sortDir==="asc"?1:-1;if(sortKey==="name")return d*a.name.localeCompare(b.name);if(sortKey==="start")return d*a.start.localeCompare(b.start);if(sortKey==="status")return d*((a.active?0:1)-(b.active?0:1));return 0;});
const TH={padding:"10px 14px",fontSize:11,fontWeight:600,color:"#94a3b8",background:"#eef1f6",borderBottom:"1px solid #e8eaef",textTransform:"uppercase",letterSpacing:".5px",textAlign:"left",whiteSpace:"nowrap"};
const TD={padding:"10px 14px",fontSize:13,borderBottom:"1px solid #e8eaef",verticalAlign:"middle",overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"};
const SortIc=({k})=>{const active=sortKey===k;return<span style={{display:"inline-flex",marginLeft:3,color:active?"var(--primary)":"#c0c8d4",verticalAlign:"middle"}}><Ic name={active&&sortDir==="desc"?"ChevronDown":"ChevronUp"} size={11}/></span>;};
return<div style={{display:"flex",flexDirection:"column"}}>
<div style={{display:"flex",alignItems:"center",gap:8,marginBottom:12}}>
  <div style={{position:"relative",minWidth:160}}>
    <Ic name="Search" size={13} style={{position:"absolute",left:9,top:"50%",transform:"translateY(-50%)",color:"#94a3b8",pointerEvents:"none"}}/>
    <input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Campaign" style={{paddingLeft:28,paddingRight:8,paddingTop:7,paddingBottom:7,borderRadius:5,border:"1px solid #d1d5db",fontSize:12,outline:"none",color:"#334155",fontFamily:"'Open Sans',sans-serif",width:"100%",background:"#fff"}}/>
  </div>
  <div style={{flex:1}}/>
  <button className="tbtn on" style={{height:28,padding:"0 10px",fontSize:11,gap:4}}><svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round"><line x1="12" y1="4" x2="12" y2="20"/><line x1="4" y1="12" x2="20" y2="12"/></svg>Campaign</button>
</div>
<div style={{border:"1px solid #e2e8f0",borderRadius:8,overflow:"hidden"}}>
  <table style={{width:"100%",borderCollapse:"collapse",tableLayout:"fixed"}}>
    <colgroup><col style={{width:"18%"}}/><col/><col style={{width:"11%"}}/><col style={{width:"9%"}}/><col style={{width:"6%"}}/><col style={{width:"6%"}}/><col style={{width:"8%"}}/><col style={{width:"9%"}}/><col style={{width:68}}/></colgroup>
    <thead><tr>
      <th style={{...TH,cursor:"pointer"}} onClick={()=>sort("name")}>Name<SortIc k="name"/></th>
      <th style={TH}>Description</th>
      <th style={{...TH,cursor:"pointer"}} onClick={()=>sort("start")}>Start Date<SortIc k="start"/></th>
      <th style={TH}>Duration</th>
      <th style={TH}>Emails</th>
      <th style={TH}>Events</th>
      <th style={TH}>Completed</th>
      <th style={{...TH,cursor:"pointer"}} onClick={()=>sort("status")}>Status<SortIc k="status"/></th>
      <th style={TH}/>
    </tr></thead>
    <tbody>
      {filtered.map((c,i)=>{const bg=i%2===0?"#fff":"#f9fafb";return<tr key={c.id} style={{background:bg}} onMouseEnter={e=>e.currentTarget.style.background="#f8f9ff"} onMouseLeave={e=>e.currentTarget.style.background=bg}>
        <td style={{...TD}}><span style={{color:"var(--primary)",fontWeight:500,cursor:"pointer"}}>{c.name}</span></td>
        <td style={{...TD,color:"#64748b"}}>{c.desc}</td>
        <td style={{...TD,fontSize:12,color:"#64748b"}}>{fmtStart(c.start)}</td>
        <td style={{...TD,fontSize:12,color:"#64748b"}}>{c.duration}</td>
        <td style={{...TD,fontSize:12,color:"#64748b",textAlign:"center"}}>{c.emails}</td>
        <td style={{...TD,fontSize:12,color:"#64748b",textAlign:"center"}}>{c.events}</td>
        <td style={{...TD,fontSize:12,color:"#64748b",textAlign:"center"}}>{c.completed}</td>
        <td style={{...TD,fontSize:12,color:c.active?"#64748b":TXTSUB}}>{c.active?"Active":"Inactive"}</td>
        <td style={{...TD,padding:"10px 10px 10px 4px"}}>
          <div style={{display:"flex",gap:4,justifyContent:"flex-end"}}>
            <div title={c.active?"Deactivate":"Activate"} onClick={()=>togActive(c.id)} style={{width:26,height:26,borderRadius:5,border:"1px solid "+(c.active?"#22c55e":"#dde1e8"),background:c.active?"#22c55e":"#f8f9fb",display:"flex",alignItems:"center",justifyContent:"center",cursor:"pointer",color:c.active?"#fff":"#a0a8b8",transition:"all .15s"}}>
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M18.36 6.64a9 9 0 11-12.73 0"/><line x1="12" y1="2" x2="12" y2="12"/></svg>
            </div>
            <div className="aicon aicon-danger" title="Delete" onClick={()=>del(c.id)} style={{width:26,height:26}}><Ic name="Trash" size={11}/></div>
          </div>
        </td>
      </tr>;})}
      {filtered.length===0&&<tr><td colSpan={9} style={{padding:40,textAlign:"center",color:TXTSUB,fontSize:12}}>No campaigns</td></tr>}
    </tbody>
  </table>
</div>
</div>;}

Object.assign(window,{CampaignsTab});
export { CampaignsTab };
