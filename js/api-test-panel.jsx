// ── Velocity CRM — API Test Panel ─────────────────────────────────
// Floating bottom-right dev panel that ONLY renders when the URL contains
// ?api=1. Proves the end-to-end data flow (browser → API → Postgres) without
// changing any production UI. Uses plain fetch (no TanStack Query yet) — once
// we adopt a build step we'll graduate this to a proper hooks library.
//
// To enable: append ?api=1 to the URL (e.g. velocity_crm.html?api=1).
// To disable: remove the query param.

const{useState:useStateAP,useEffect:useEffectAP,useCallback:useCallbackAP}=React;

function ApiTestPanel(){
  // Visibility gate. Returning early before any state is fine because every
  // hook below this point belongs to a single render path.
  const enabled=(()=>{try{return new URLSearchParams(window.location.search).get("api")==="1";}catch(e){return false;}})();

  // All hooks unconditionally declared above any early return.
  const[health,setHealth]=useStateAP({status:"idle"});
  const[contacts,setContacts]=useStateAP(null);
  const[error,setError]=useStateAP(null);
  const[loading,setLoading]=useStateAP(false);
  const[collapsed,setCollapsed]=useStateAP(false);
  const[lastFetch,setLastFetch]=useStateAP(null);

  const refresh=useCallbackAP(async()=>{
    if(!enabled||!window.vApi)return;
    setLoading(true);setError(null);
    try{
      const h=await window.vApi.health();
      setHealth({status:"ok",db:!!h.db});
      const r=await window.vApi.get("/contacts",{status:"Hot",limit:5,sort:"score",dir:"desc"});
      setContacts(r);
      setLastFetch(new Date());
    }catch(e){
      setHealth({status:"error"});
      setError(e.message||String(e));
    }finally{
      setLoading(false);
    }
  },[enabled]);

  useEffectAP(()=>{if(enabled)refresh();},[enabled,refresh]);

  if(!enabled)return null;

  // ── Styling ────────────────────────────────────────────────────
  // Distinct dark theme so the panel reads as a dev tool, not part of the app.
  const wrap={position:"fixed",right:16,bottom:16,zIndex:9999,width:360,fontFamily:"'Open Sans',sans-serif",borderRadius:10,overflow:"hidden",boxShadow:"0 12px 40px rgba(0,0,0,.35)",border:"1px solid #2d3a55",background:"#0f172a",color:"#cbd5e1"};
  const hdr={display:"flex",alignItems:"center",gap:8,padding:"10px 14px",background:"#1c2740",borderBottom:"1px solid #2d3a55",cursor:"pointer",userSelect:"none"};
  const dot=(c)=>({width:8,height:8,borderRadius:"50%",background:c,flexShrink:0,boxShadow:`0 0 6px ${c}`});
  const body={padding:"12px 14px",display:collapsed?"none":"block"};
  const row={display:"flex",alignItems:"center",justifyContent:"space-between",padding:"6px 0",borderBottom:"1px solid #1c2740",fontSize:12};
  const btn={background:"#5a52e0",border:"none",color:"#fff",fontSize:11,fontWeight:600,padding:"6px 12px",borderRadius:5,cursor:"pointer",letterSpacing:".3px",textTransform:"uppercase"};

  const statusColor=health.status==="ok"?"#22c55e":(health.status==="error"?"#ef4444":"#94a3b8");
  const statusLabel=health.status==="ok"?"Connected":(health.status==="error"?"Error":(loading?"Loading…":"Idle"));

  return(
    <div style={wrap}>
      <div style={hdr} onClick={()=>setCollapsed(c=>!c)}>
        <span style={dot(statusColor)}></span>
        <span style={{fontSize:11,fontWeight:700,letterSpacing:".5px",textTransform:"uppercase",color:"#fff"}}>API Test Panel</span>
        <span style={{fontSize:10,color:"#94a3b8",marginLeft:"auto"}}>{collapsed?"▸":"▾"}</span>
      </div>
      <div style={body}>
        <div style={row}>
          <span style={{color:"#94a3b8"}}>Endpoint</span>
          <span style={{fontFamily:"monospace",fontSize:11,color:"#fff"}}>{(window.vApi&&window.vApi.base)||"—"}</span>
        </div>
        <div style={row}>
          <span style={{color:"#94a3b8"}}>Status</span>
          <span style={{color:statusColor,fontWeight:600}}>{statusLabel}</span>
        </div>
        <div style={row}>
          <span style={{color:"#94a3b8"}}>DB reachable</span>
          <span style={{color:health.db?"#22c55e":"#94a3b8",fontWeight:600}}>{health.db===true?"yes":(health.db===false?"no":"—")}</span>
        </div>
        <div style={row}>
          <span style={{color:"#94a3b8"}}>Total contacts</span>
          <span style={{color:"#fff",fontWeight:600}}>{contacts?contacts.pagination.total:"—"}</span>
        </div>
        <div style={row}>
          <span style={{color:"#94a3b8"}}>Last fetch</span>
          <span style={{color:"#fff"}}>{lastFetch?lastFetch.toLocaleTimeString():"—"}</span>
        </div>
        {error&&<div style={{padding:"8px 10px",background:"#3b1620",border:"1px solid #ef4444",borderRadius:5,marginTop:10,color:"#fecaca",fontSize:11,lineHeight:1.5}}>{error}</div>}
        {contacts&&contacts.data&&contacts.data.length>0&&<div style={{marginTop:10}}>
          <div style={{fontSize:10,color:"#64748b",fontWeight:600,letterSpacing:".5px",textTransform:"uppercase",marginBottom:6}}>Top Hot · Live from Database</div>
          {contacts.data.map(c=>(
            <div key={c.id} style={{display:"flex",alignItems:"center",justifyContent:"space-between",padding:"5px 8px",borderRadius:4,background:"rgba(255,255,255,.03)",marginBottom:3,fontSize:11}}>
              <span style={{color:"#e2e8f0"}}>{c.name}</span>
              <span style={{display:"flex",gap:8,alignItems:"center"}}>
                <span style={{color:"#94a3b8",fontSize:10}}>{c.status}</span>
                <span style={{color:"#fff",fontWeight:700,minWidth:24,textAlign:"right"}}>{c.score}</span>
              </span>
            </div>
          ))}
        </div>}
        <div style={{display:"flex",gap:6,marginTop:12,alignItems:"center"}}>
          <button style={btn} onClick={refresh} disabled={loading}>{loading?"Loading…":"Refresh"}</button>
          <span style={{fontSize:10,color:"#64748b",marginLeft:"auto"}}>?api=1 to toggle</span>
        </div>
      </div>
    </div>
  );
}

Object.assign(window,{ApiTestPanel});
