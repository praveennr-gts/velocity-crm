// @ts-nocheck
import React, { useState } from 'react';
import { TXT, TXTSUB, TXTNAME, fmtD, uid } from '../data.js';
import { Ic } from '../icons.jsx';

function TasksTab(){
const SEED=()=>[{id:uid(),subject:"Call Client",notes:"Discuss upcoming Open House.",done:false,priority:"normal",due:"2022-06-02",completed:null},{id:uid(),subject:"Send brochure",notes:"855 Peachtree St NE Unit 2606, Atlanta, ...",done:false,priority:"high",due:"2022-06-03",completed:null},{id:uid(),subject:"Send follow-up email",notes:"Are you ready to start looking",done:false,priority:"normal",due:"2022-06-04",completed:null},{id:uid(),subject:"Meet at the location",notes:"45 Ivan Allen Jr Boulevard NW PH#2704...",done:true,priority:"normal",due:"2022-06-06",completed:"2022-06-02"},{id:uid(),subject:"Follow-up call",notes:"Check on mortgage status",done:true,priority:"normal",due:"2022-07-07",completed:"2022-01-01"},{id:uid(),subject:"Schedule showing",notes:"Client requested Sunday afternoon viewing",done:false,priority:"normal",due:"2022-06-08",completed:null},{id:uid(),subject:"Send contract",notes:"Prepare and send purchase agreement",done:false,priority:"high",due:"2022-06-10",completed:null}];
const[tasks,setTasks]=useState(SEED);
const[filter,setFilter]=useState("All");
const[sortKey,setSortKey]=useState("due");
const[sortDir,setSortDir]=useState("asc");
const[editId,setEditId]=useState(null);
const[editData,setEditData]=useState({});
const[adding,setAdding]=useState(false);
const[newTask,setNewTask]=useState({subject:"",notes:"",due:"",priority:"normal"});
const togDone=id=>setTasks(p=>p.map(t=>t.id===id?{...t,done:!t.done,completed:!t.done?new Date().toISOString().slice(0,10):null}:t));
const del=id=>setTasks(p=>p.filter(t=>t.id!==id));
const sort=k=>{if(sortKey===k)setSortDir(d=>d==="asc"?"desc":"asc");else{setSortKey(k);setSortDir("asc");}};
const filtered=tasks.filter(t=>filter==="All"?true:filter==="Done"?t.done:!t.done).sort((a,b)=>{const d=sortDir==="asc"?1:-1;if(sortKey==="due")return d*((a.due||"9").localeCompare(b.due||"9"));if(sortKey==="status")return d*((a.done?1:0)-(b.done?1:0));return 0;});
const sDot=t=>t.done?"#94a3b8":t.priority==="high"?"#ef4444":"#f59e0b";
const TH={padding:"10px 14px",fontSize:11,fontWeight:600,color:"#94a3b8",textTransform:"uppercase",letterSpacing:".5px",background:"#eef1f6",borderBottom:"1px solid #e8eaef",whiteSpace:"nowrap",textAlign:"left"};
const TD={padding:"10px 14px",fontSize:13,borderBottom:"1px solid #e8eaef",verticalAlign:"middle",overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"};
const SortIc=({k})=>{const active=sortKey===k;return<span style={{display:"inline-flex",marginLeft:3,color:active?"var(--primary)":"#c0c8d4",verticalAlign:"middle"}}><Ic name={active&&sortDir==="desc"?"ChevronDown":"ChevronUp"} size={11}/></span>;};
const saveEdit=()=>{setTasks(p=>p.map(t=>t.id===editId?{...t,...editData}:t));setEditId(null);};
const addTask=()=>{if(!newTask.subject.trim())return;setTasks(p=>[{id:uid(),...newTask,done:false,completed:null},...p]);setNewTask({subject:"",notes:"",due:"",priority:"normal"});setAdding(false);};
return<div style={{display:"flex",flexDirection:"column"}}>
<div style={{display:"flex",alignItems:"center",justifyContent:"space-between",marginBottom:14}}>
  <div style={{position:"relative"}}>
    <select value={filter} onChange={e=>setFilter(e.target.value)} style={{padding:"6px 28px 6px 10px",borderRadius:5,border:"1px solid #d1d5db",fontSize:12,color:TXTNAME,background:"#fff",cursor:"pointer",fontFamily:"'Open Sans',sans-serif",appearance:"none",WebkitAppearance:"none",minWidth:90}}>
      <option value="All">All</option><option value="To Do">To Do</option><option value="Done">Done</option>
    </select>
    <span style={{position:"absolute",right:8,top:"50%",transform:"translateY(-50%)",pointerEvents:"none",color:"#94a3b8"}}><Ic name="ChevronDown" size={11}/></span>
  </div>
  <div className="aicon" title="Add Task" onClick={()=>setAdding(v=>!v)} style={{width:30,height:30,background:adding?"var(--primary)":"",borderColor:adding?"var(--primary)":"",color:adding?"#fff":""}}><Ic name="CheckSquare" size={14}/></div>
</div>
{adding&&<div style={{marginBottom:14,background:"#f8f9ff",border:"1px solid #c7d2fe",borderRadius:8,padding:14}}>
  <div style={{display:"grid",gridTemplateColumns:"1fr 1fr auto",gap:8,marginBottom:8}}>
    <input value={newTask.subject} onChange={e=>setNewTask(p=>({...p,subject:e.target.value}))} placeholder="Subject" autoFocus style={{padding:"7px 10px",borderRadius:5,border:"1px solid #d4d4e8",fontSize:12,outline:"none",color:"#334155",fontFamily:"'Open Sans',sans-serif"}}/>
    <input value={newTask.notes} onChange={e=>setNewTask(p=>({...p,notes:e.target.value}))} placeholder="Notes" style={{padding:"7px 10px",borderRadius:5,border:"1px solid #d4d4e8",fontSize:12,outline:"none",color:"#334155",fontFamily:"'Open Sans',sans-serif"}}/>
    <input type="date" value={newTask.due} onChange={e=>setNewTask(p=>({...p,due:e.target.value}))} style={{padding:"7px 10px",borderRadius:5,border:"1px solid #d4d4e8",fontSize:12,outline:"none",color:"#334155",fontFamily:"'Open Sans',sans-serif"}}/>
  </div>
  <div style={{display:"flex",gap:8,justifyContent:"flex-end"}}>
    <button className="btn-ghost" onClick={()=>{setAdding(false);setNewTask({subject:"",notes:"",due:"",priority:"normal"});}} style={{height:28,padding:"0 12px",fontSize:11}}>Cancel</button>
    <button className="tbtn on" onClick={addTask} style={{height:28,padding:"0 12px",fontSize:11}}>Add Task</button>
  </div>
</div>}
<div style={{border:"1px solid #e2e8f0",borderRadius:8,overflow:"hidden"}}>
  <table style={{width:"100%",borderCollapse:"collapse",tableLayout:"fixed"}}>
    <colgroup><col style={{width:36}}/><col style={{width:"19%"}}/><col/><col style={{width:"13%"}}/><col style={{width:"10%"}}/><col style={{width:"10%"}}/><col style={{width:80}}/></colgroup>
    <thead><tr>
      <th style={TH}/>
      <th style={TH}>Subject</th>
      <th style={TH}>Notes</th>
      <th style={{...TH,cursor:"pointer"}} onClick={()=>sort("status")}>Status<SortIc k="status"/></th>
      <th style={{...TH,cursor:"pointer"}} onClick={()=>sort("due")}>Due Date<SortIc k="due"/></th>
      <th style={TH}>Completed</th>
      <th style={TH}/>
    </tr></thead>
    <tbody>
      {filtered.map((t,i)=>{const bg=i%2===0?"#fff":"#f9fafb";return<tr key={t.id} style={{background:bg}} onMouseEnter={e=>e.currentTarget.style.background="#f8f9ff"} onMouseLeave={e=>e.currentTarget.style.background=bg}>
        <td style={{...TD,textAlign:"center",padding:"10px 4px"}}>
          <div onClick={()=>togDone(t.id)} style={{width:16,height:16,borderRadius:3,border:t.done?"2px solid #818cf8":"2px solid #cbd5e1",background:t.done?"#818cf8":"#fff",display:"flex",alignItems:"center",justifyContent:"center",cursor:"pointer",margin:"0 auto"}}>
            {t.done&&<svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3"><polyline points="20 6 9 17 4 12"/></svg>}
          </div>
        </td>
        <td style={{...TD}}><span style={{color:"var(--primary)",fontWeight:500,cursor:"pointer"}}>{t.subject}</span></td>
        <td style={{...TD,color:TXT}}>{t.notes}</td>
        <td style={{...TD}}>
          <div style={{display:"flex",alignItems:"center",gap:6}}>
            <div style={{width:10,height:10,borderRadius:2,background:sDot(t),flexShrink:0}}/>
            <span style={{fontSize:12,color:t.done?TXTSUB:TXT}}>{t.done?"Done":"To Do"}</span>
          </div>
        </td>
        <td style={{...TD,fontSize:12,color:TXT}}>{t.due?fmtD(t.due):"—"}</td>
        <td style={{...TD,fontSize:12,color:TXTSUB}}>{t.completed?fmtD(t.completed):"—"}</td>
        <td style={{...TD,padding:"10px 10px 10px 4px"}}>
          <div style={{display:"flex",gap:4,justifyContent:"flex-end"}}>
            <div className="aicon" title="Edit" onClick={()=>{setEditId(t.id);setEditData({subject:t.subject,notes:t.notes,due:t.due,priority:t.priority});}} style={{width:26,height:26}}><Ic name="Edit" size={11}/></div>
            <div className="aicon aicon-danger" title="Delete" onClick={()=>del(t.id)} style={{width:26,height:26}}><Ic name="Trash" size={11}/></div>
          </div>
        </td>
      </tr>;})}
      {filtered.length===0&&<tr><td colSpan={7} style={{padding:40,textAlign:"center",color:TXTSUB,fontSize:12}}>No tasks</td></tr>}
    </tbody>
  </table>
</div>
{editId&&<div style={{position:"fixed",inset:0,background:"rgba(0,0,0,.4)",zIndex:300,display:"flex",alignItems:"center",justifyContent:"center"}} onClick={()=>setEditId(null)}>
  <div style={{background:"#fff",borderRadius:10,padding:24,width:420,boxShadow:"0 16px 48px rgba(0,0,0,.2)"}} onClick={e=>e.stopPropagation()}>
    <div style={{fontSize:14,fontWeight:700,color:TXTNAME,marginBottom:16}}>Edit Task</div>
    <div style={{display:"flex",flexDirection:"column",gap:10}}>
      <input value={editData.subject||""} onChange={e=>setEditData(p=>({...p,subject:e.target.value}))} placeholder="Subject" autoFocus style={{padding:"8px 12px",borderRadius:6,border:"1px solid #d4d4e8",fontSize:13,outline:"none",color:"#334155",fontFamily:"'Open Sans',sans-serif"}}/>
      <input value={editData.notes||""} onChange={e=>setEditData(p=>({...p,notes:e.target.value}))} placeholder="Notes" style={{padding:"8px 12px",borderRadius:6,border:"1px solid #d4d4e8",fontSize:13,outline:"none",color:"#334155",fontFamily:"'Open Sans',sans-serif"}}/>
      <input type="date" value={editData.due||""} onChange={e=>setEditData(p=>({...p,due:e.target.value}))} style={{padding:"8px 12px",borderRadius:6,border:"1px solid #d4d4e8",fontSize:13,outline:"none",color:"#334155",fontFamily:"'Open Sans',sans-serif"}}/>
    </div>
    <div style={{display:"flex",gap:8,justifyContent:"flex-end",marginTop:16}}>
      <button className="btn-ghost" onClick={()=>setEditId(null)} style={{height:32}}>Cancel</button>
      <button className="tbtn on" onClick={saveEdit} style={{height:32,padding:"0 16px"}}>Save</button>
    </div>
  </div>
</div>}
</div>;}

Object.assign(window,{TasksTab});
export { TasksTab };
