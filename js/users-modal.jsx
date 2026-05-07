// ── Velocity CRM — Users (beta-tester) Management Modal ──────────
// Triggered from ACCOUNT > Users in the top nav. Lists agents in the
// current org, lets an admin add a new tester (name + optional email),
// generates a magic-link URL the tester can click to "log in" as that
// agent, and supports removing testers.
//
// When the host platform's auth integrates, this modal goes away — user
// management moves to the platform. The agents themselves stay (they're
// real schema rows mapped to platform user ids via agents.external_id).

const{useState:useStateUM,useEffect:useEffectUM,useCallback:useCallbackUM}=React;

function UsersModal({onClose}){
  const[agents,setAgents]=useStateUM([]);
  const[loading,setLoading]=useStateUM(true);
  const[error,setError]=useStateUM(null);
  const[name,setName]=useStateUM("");
  const[email,setEmail]=useStateUM("");
  const[saving,setSaving]=useStateUM(false);
  const[copiedId,setCopiedId]=useStateUM(null);

  const active=window.vApi.getActiveAgent();

  const load=useCallbackUM(async()=>{
    setLoading(true);setError(null);
    try{const r=await window.vApi.get("/agents");setAgents(r.data||[]);}
    catch(e){setError(e.message||String(e));}
    finally{setLoading(false);}
  },[]);

  useEffectUM(()=>{load();},[load]);

  const handleAdd=async()=>{
    const n=name.trim();if(!n)return;
    setSaving(true);setError(null);
    try{
      await window.vApi.post("/agents",{name:n,email:email.trim()||null});
      setName("");setEmail("");
      await load();
    }catch(e){setError(e.message||String(e));}
    finally{setSaving(false);}
  };

  const magicLinkFor=(agent)=>{
    const{origin,pathname}=window.location;
    return origin+pathname+"?as="+agent.id;
  };
  const copyLink=async(agent)=>{
    try{
      await navigator.clipboard.writeText(magicLinkFor(agent));
      setCopiedId(agent.id);
      setTimeout(()=>setCopiedId(null),1500);
    }catch(e){
      // Fallback: select+show the URL in an alert
      window.prompt("Copy this magic link:",magicLinkFor(agent));
    }
  };

  const handleDelete=async(agent)=>{
    if(active&&active.id===agent.id){
      alert("You can't delete the agent you're currently signed in as.");
      return;
    }
    if(!confirm(`Delete "${agent.name}"? This removes ALL of their contacts and activities.`))return;
    try{
      await window.vApi.delete("/agents/"+agent.id);
      await load();
    }catch(e){setError(e.message||String(e));}
  };
  const handleSwitch=async(agent)=>{
    // Sync safety: clear any active Google/Outlook session before switching
    // personas. Otherwise the new persona inherits the previous tester's
    // OAuth token and would push their email/calendar data to the wrong agent.
    try{
      if(window.emailProvider&&typeof window.emailProvider.disconnect==="function"){
        const conn=window.emailProvider.providerLabel&&window.emailProvider.providerLabel();
        if(conn)await window.emailProvider.disconnect();
      }
    }catch(e){console.warn("[velocity] provider disconnect during switch failed:",e.message||e);}
    // Persist the new active persona; the app's listener for
    // "velocity:active-agent-changed" refetches all per-agent data
    // (contacts/activities/leads/people) so we don't need a full reload.
    window.vApi.setActiveAgent(agent);
    onClose();
  };

  // ── Styling ────────────────────────────────────────────────────────
  const overlay={position:"fixed",inset:0,zIndex:1100,background:"rgba(0,0,0,.4)",display:"flex",alignItems:"flex-start",justifyContent:"center",paddingTop:"max(40px, calc(50vh - 280px))"};
  const wrap={width:560,maxWidth:"calc(100vw - 32px)",background:"#fff",borderRadius:12,boxShadow:"0 20px 60px rgba(0,0,0,.2)",overflow:"hidden",display:"flex",flexDirection:"column",maxHeight:"calc(100vh - 80px)"};
  const hdr={background:"#283345",padding:"14px 20px",display:"flex",alignItems:"center",gap:10};
  const body={padding:"18px 20px",overflow:"auto"};
  const ftr={borderTop:"1px solid #e2e8f0",background:"#eef1f6",padding:"12px 20px",display:"flex",justifyContent:"flex-end",gap:8};
  const sectionLabel={fontSize:11,fontWeight:700,letterSpacing:".5px",textTransform:"uppercase",color:TXTSUB,marginBottom:8};
  const input={padding:"8px 12px",borderRadius:6,border:"1px solid #d4d4e8",fontSize:13,outline:"none",color:TXTNAME,fontFamily:"'Open Sans',sans-serif",boxSizing:"border-box",background:"#fff"};
  const btnPrimary={background:"var(--primary)",color:"#fff",border:"none",height:32,padding:"0 16px",borderRadius:6,fontSize:12,fontWeight:600,cursor:"pointer",letterSpacing:".3px",textTransform:"uppercase"};
  const btnGhost={background:"transparent",color:TXT,border:"1px solid #d4d4e8",height:32,padding:"0 14px",borderRadius:6,fontSize:12,fontWeight:600,cursor:"pointer"};
  const avatar=(initials,activeRing)=>({width:32,height:32,borderRadius:"50%",background:"#ede9fe",color:"#5a52e0",fontSize:12,fontWeight:700,display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0,border:activeRing?"2px solid #22c55e":"1.5px solid transparent",boxSizing:"border-box"});

  return<div style={overlay} onClick={onClose}>
    <div style={wrap} onClick={e=>e.stopPropagation()}>
      <div style={hdr}>
        <Ic name="TabUser" size={16} style={{color:"#fff"}}/>
        <span style={{fontSize:13,fontWeight:700,color:"#fff",letterSpacing:".5px",textTransform:"uppercase"}}>Users</span>
        <span style={{fontSize:11,color:"rgba(255,255,255,.55)",marginLeft:8}}>Beta-tester management</span>
        <div style={{flex:1}}/>
        <div onClick={onClose} style={{cursor:"pointer",color:"rgba(255,255,255,.85)",display:"flex",borderRadius:4,padding:2}} onMouseEnter={e=>{e.currentTarget.style.color="#fff";e.currentTarget.style.background="rgba(255,255,255,.15)";}} onMouseLeave={e=>{e.currentTarget.style.color="rgba(255,255,255,.85)";e.currentTarget.style.background="transparent";}}>
          <Ic name="X" size={15}/>
        </div>
      </div>

      <div style={body}>
        {/* Add form */}
        <div style={sectionLabel}>Add Tester</div>
        <div style={{display:"flex",gap:8,marginBottom:18}}>
          <input style={{...input,flex:"1 1 40%"}} placeholder="Name (e.g. Sarah Mitchell)" value={name} onChange={e=>setName(e.target.value)} onKeyDown={e=>e.key==="Enter"&&handleAdd()}/>
          <input style={{...input,flex:"1 1 40%"}} placeholder="Email (optional)" value={email} onChange={e=>setEmail(e.target.value)} onKeyDown={e=>e.key==="Enter"&&handleAdd()}/>
          <button style={{...btnPrimary,opacity:saving||!name.trim()?.6:1,cursor:saving||!name.trim()?"default":"pointer"}} disabled={saving||!name.trim()} onClick={handleAdd}>{saving?"Adding…":"Add"}</button>
        </div>

        {error&&<div style={{padding:"10px 14px",background:"#fef2f2",border:"1px solid #fecaca",borderRadius:6,color:"#991b1b",fontSize:12,marginBottom:14}}>{error}</div>}

        {/* List */}
        <div style={sectionLabel}>Testers · {agents.length}</div>
        {loading&&<div style={{padding:30,textAlign:"center",color:TXTSUB,fontSize:12}}>Loading…</div>}
        {!loading&&agents.length===0&&<div style={{padding:30,textAlign:"center",color:TXTSUB,fontSize:12}}>No agents yet. Add one above.</div>}
        {!loading&&agents.map(a=>{
          const isActive=active&&active.id===a.id;
          const initials=window.vApi.computeInitials(a.name||a.email||"?");
          return<div key={a.id} style={{display:"flex",alignItems:"center",gap:12,padding:"10px 12px",borderRadius:8,background:isActive?"#f5f3ff":"#fff",border:"1px solid "+(isActive?"#d4d4e8":"#e2e8f0"),marginBottom:6}}>
            <div style={avatar(initials,isActive)}>{initials}</div>
            <div style={{flex:1,minWidth:0}}>
              <div style={{fontSize:13,fontWeight:600,color:TXTNAME,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>
                {a.name||"(unnamed)"}
                {isActive&&<span style={{fontSize:10,fontWeight:700,color:"#22c55e",marginLeft:8,letterSpacing:".5px"}}>YOU</span>}
              </div>
              {a.email&&<div style={{fontSize:11,color:TXTSUB,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>{a.email}</div>}
            </div>
            {!isActive&&<button style={{...btnGhost,height:28,padding:"0 10px",fontSize:11,color:"var(--primary)",borderColor:"#d4d4e8"}} onClick={()=>handleSwitch(a)} title="Sign in as this user">
              Switch
            </button>}
            <button style={{...btnGhost,height:28,padding:"0 10px",fontSize:11}} onClick={()=>copyLink(a)} title="Copy magic-link URL to share with this tester">
              {copiedId===a.id?"Copied!":"Copy Link"}
            </button>
            {!isActive&&<button style={{...btnGhost,height:28,width:28,padding:0,color:"#ef4444",borderColor:"#fecaca"}} onClick={()=>handleDelete(a)} title="Delete tester">
              <Ic name="Trash" size={12}/>
            </button>}
          </div>;
        })}

        <div style={{marginTop:16,padding:"10px 14px",background:"#f8fafc",border:"1px dashed #d4d4e8",borderRadius:6,fontSize:11,color:TXTSUB,lineHeight:1.5}}>
          <strong style={{color:TXTNAME}}>How it works:</strong> Click <strong>Switch</strong> to sign in as that tester right here. Click <strong>Copy Link</strong> to send a URL to someone else — they click it once and the app remembers them on their browser. Deleting an agent also removes their contacts and activities.
        </div>
      </div>

      <div style={ftr}>
        <button style={btnGhost} onClick={onClose}>Close</button>
      </div>
    </div>
  </div>;
}

Object.assign(window,{UsersModal});
