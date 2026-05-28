// @ts-nocheck
import React, { useState } from 'react';
import { TXT, TXTSUB, TXTNAME, fmtD, uid } from '../data.js';
import { Ic } from '../icons.jsx';

function NotesTab({contact,onSave}){
const SEED=()=>[{id:uid(),subject:"Property Access",text:"Awaiting further instructions from the client.",date:"2024-05-21"},{id:uid(),subject:"Showing Instructions",text:"Sent showing instructions to the client for review.",date:"2024-05-20"},{id:uid(),subject:"Condo Rules",text:"Client requested modifications to the initial draft.",date:"2024-05-19"},{id:uid(),subject:"Price Flexibility",text:"Discussing potential price flexibility with stakeholders.",date:"2024-05-18"},{id:uid(),subject:"Lease Terms",text:"Draft lease terms sent to the client. Awaiting feedback.",date:"2024-05-17"},{id:uid(),subject:"Family Members",text:"Received client approval for family member details.",date:"2024-05-16"},{id:uid(),subject:"Beware of Dog",text:"Notified client about safety measures and signage.",date:"2024-05-15"}];
const[notes,setNotes]=useState(SEED);
const[search,setSearch]=useState("");
const[sortDir,setSortDir]=useState("desc");
const[modal,setModal]=useState(false);
const[form,setForm]=useState({subject:"",text:""});
const[editId,setEditId]=useState(null);
const del=id=>{const up=notes.filter(n=>n.id!==id);setNotes(up);onSave(up.map(x=>x.text).join("\n---\n"));};
const save=()=>{if(!form.subject.trim()&&!form.text.trim())return;if(editId){const up=notes.map(n=>n.id===editId?{...n,...form}:n);setNotes(up);onSave(up.map(x=>x.text).join("\n---\n"));}else{const nn={id:uid(),subject:form.subject.trim(),text:form.text.trim(),date:new Date().toISOString().slice(0,10)};const up=[nn,...notes];setNotes(up);onSave(up.map(x=>x.text).join("\n---\n"));}setModal(false);setEditId(null);setForm({subject:"",text:""});};
const openEdit=n=>{setEditId(n.id);setForm({subject:n.subject,text:n.text});setModal(true);};
const openAdd=()=>{setEditId(null);setForm({subject:"",text:""});setModal(true);};
const filtered=notes.filter(n=>!search||n.subject.toLowerCase().includes(search.toLowerCase())||n.text.toLowerCase().includes(search.toLowerCase())).sort((a,b)=>sortDir==="desc"?b.date.localeCompare(a.date):a.date.localeCompare(b.date));
const TH={padding:"10px 14px",fontSize:11,fontWeight:600,color:"#94a3b8",background:"#eef1f6",borderBottom:"1px solid #e8eaef",textTransform:"uppercase",letterSpacing:".5px",textAlign:"left"};
const TD={padding:"10px 14px",fontSize:13,borderBottom:"1px solid #e8eaef",verticalAlign:"middle",overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"};
return<div style={{display:"flex",flexDirection:"column"}}>
<div style={{display:"flex",alignItems:"center",gap:8,marginBottom:12}}>
  <div style={{position:"relative",minWidth:160}}>
    <Ic name="Search" size={13} style={{position:"absolute",left:9,top:"50%",transform:"translateY(-50%)",color:"#94a3b8",pointerEvents:"none"}}/>
    <input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Note" style={{paddingLeft:28,paddingRight:8,paddingTop:7,paddingBottom:7,borderRadius:5,border:"1px solid #d1d5db",fontSize:12,outline:"none",color:"#334155",fontFamily:"'Open Sans',sans-serif",width:"100%",background:"#fff"}}/>
  </div>
  <div style={{flex:1}}/>
  <div className="aicon" title="Add Note" onClick={openAdd} style={{width:30,height:30}}><Ic name="TabNote" size={14}/></div>
</div>
<div style={{border:"1px solid #e2e8f0",borderRadius:8,overflow:"hidden"}}>
  <table style={{width:"100%",borderCollapse:"collapse",tableLayout:"fixed"}}>
    <colgroup><col style={{width:"11%"}}/><col style={{width:"22%"}}/><col/><col style={{width:80}}/></colgroup>
    <thead><tr>
      <th style={{...TH,cursor:"pointer",userSelect:"none"}} onClick={()=>setSortDir(d=>d==="desc"?"asc":"desc")}>
        Date<span style={{display:"inline-flex",marginLeft:3,color:"var(--primary)",verticalAlign:"middle"}}><Ic name={sortDir==="desc"?"ChevronDown":"ChevronUp"} size={11}/></span>
      </th>
      <th style={TH}>Subject</th>
      <th style={TH}>Note</th>
      <th style={TH}/>
    </tr></thead>
    <tbody>
      {filtered.map((n,i)=>{const bg=i%2===0?"#fff":"#f9fafb";return<tr key={n.id} style={{background:bg}} onMouseEnter={e=>e.currentTarget.style.background="#f8f9ff"} onMouseLeave={e=>e.currentTarget.style.background=bg}>
        <td style={{...TD,fontSize:12,color:TXT}}>{fmtD(n.date)}</td>
        <td style={{...TD}}><span style={{color:"var(--primary)",fontWeight:500,cursor:"pointer"}} onClick={()=>openEdit(n)}>{n.subject||"—"}</span></td>
        <td style={{...TD,color:TXT}}>{n.text}</td>
        <td style={{...TD,padding:"10px 10px 10px 4px"}}>
          <div style={{display:"flex",gap:4,justifyContent:"flex-end"}}>
            <div className="aicon" title="Edit" onClick={()=>openEdit(n)} style={{width:26,height:26}}><Ic name="Edit" size={11}/></div>
            <div className="aicon aicon-danger" title="Delete" onClick={()=>del(n.id)} style={{width:26,height:26}}><Ic name="Trash" size={11}/></div>
          </div>
        </td>
      </tr>;})}
      {filtered.length===0&&<tr><td colSpan={4} style={{padding:40,textAlign:"center",color:TXTSUB,fontSize:12}}>No notes yet</td></tr>}
    </tbody>
  </table>
</div>
{modal&&<div style={{position:"fixed",inset:0,background:"rgba(0,0,0,.4)",zIndex:300,display:"flex",alignItems:"center",justifyContent:"center"}} onClick={()=>{setModal(false);setEditId(null);}}>
  <div style={{background:"#fff",borderRadius:10,padding:24,width:420,boxShadow:"0 16px 48px rgba(0,0,0,.2)"}} onClick={e=>e.stopPropagation()}>
    <div style={{display:"flex",alignItems:"center",gap:8,marginBottom:18}}>
      <Ic name="TabNote" size={15} style={{color:"var(--primary)"}}/>
      <span style={{fontSize:12,fontWeight:700,color:TXTNAME,textTransform:"uppercase",letterSpacing:".8px"}}>{editId?"Edit Note":"New Note"}</span>
      <div style={{flex:1}}/>
      <button className="btn-icon" onClick={()=>{setModal(false);setEditId(null);}}><Ic name="X" size={14}/></button>
    </div>
    <label style={{fontSize:12,fontWeight:600,color:TXT,display:"block",marginBottom:6}}>Subject</label>
    <input value={form.subject} onChange={e=>setForm(p=>({...p,subject:e.target.value}))} autoFocus style={{width:"100%",padding:"8px 12px",borderRadius:6,border:"1px solid #d4d4e8",fontSize:13,outline:"none",color:"#334155",fontFamily:"'Open Sans',sans-serif",marginBottom:12,boxSizing:"border-box"}}/>
    <label style={{fontSize:12,fontWeight:600,color:TXT,display:"block",marginBottom:6}}>Note</label>
    <textarea value={form.text} onChange={e=>setForm(p=>({...p,text:e.target.value}))} style={{width:"100%",padding:"8px 12px",borderRadius:6,border:"1px solid #d4d4e8",fontSize:13,outline:"none",resize:"vertical",minHeight:90,fontFamily:"'Open Sans',sans-serif",color:"#334155",boxSizing:"border-box",marginBottom:18}}/>
    <div style={{display:"flex",justifyContent:"center"}}>
      <button className="tbtn on" onClick={save} style={{height:34,padding:"0 36px",fontSize:12,letterSpacing:".5px"}}>SAVE</button>
    </div>
  </div>
</div>}
</div>;}

Object.assign(window,{NotesTab});
export { NotesTab };
