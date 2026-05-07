// ── Velocity CRM — Invitation Gate ────────────────────────────────
// Full-screen takeover shown when a visitor has no active persona AND
// admin mode is off. Prevents random visitors at the public URL from
// landing on (and modifying) the seed agent's demo data.
//
// Bypass paths:
//   • Tester clicks their magic link  (?as=<uuid>)        → gate skipped
//   • Admin visits with admin URL     (?admin=1)          → adopts TA
//   • Returning user (localStorage)                       → gate skipped
//
// When the host platform's auth integrates, this gate is removed —
// the platform's login wall replaces it.

function InviteGate(){
  return<div style={{
    position:"fixed",inset:0,zIndex:9999,
    background:"linear-gradient(135deg, #0f172a 0%, #1c2740 50%, #283345 100%)",
    display:"flex",alignItems:"center",justifyContent:"center",
    fontFamily:"'Open Sans',sans-serif",
    color:"#e2e8f0",
    padding:"24px",
  }}>
    <div style={{
      maxWidth:480,width:"100%",textAlign:"center",
      background:"rgba(255,255,255,.04)",
      border:"1px solid rgba(255,255,255,.08)",
      borderRadius:14,
      padding:"48px 36px",
      boxShadow:"0 20px 60px rgba(0,0,0,.4)",
    }}>
      <img src="gabriels_logowhite.png" alt="Gabriels Digital Marketing Suite"
           style={{height:48,marginBottom:28,opacity:.95}}/>
      <div style={{
        fontSize:11,fontWeight:700,letterSpacing:"1px",textTransform:"uppercase",
        color:"#7c6ef6",marginBottom:14,
      }}>
        Velocity CRM · Beta
      </div>
      <h1 style={{
        fontSize:24,fontWeight:700,color:"#fff",margin:"0 0 16px 0",letterSpacing:"-.3px",
      }}>
        Invitation required
      </h1>
      <p style={{
        fontSize:13,lineHeight:1.6,color:"#cbd5e1",margin:"0 0 24px 0",
      }}>
        Velocity CRM is currently in private beta. Please sign in using the
        invitation link sent to your email.
      </p>
      <p style={{
        fontSize:12,lineHeight:1.6,color:"#94a3b8",margin:0,
      }}>
        Lost your link or need access? Contact your administrator.
      </p>
    </div>
  </div>;
}

Object.assign(window,{InviteGate});
