// ── Velocity CRM — API client + active-persona session ────────────
//
// Two responsibilities living together for now:
//
//   1. Tiny fetch wrapper for talking to the API service. Auto-injects
//      tenant scope headers (dev mode) or — when wired — a JWT.
//
//   2. Active-persona session: who is the user currently acting as.
//      During beta this is stored in localStorage and seeded by magic-
//      link URLs (?as=<agent-uuid>). When the host platform's auth
//      integrates, the JWT replaces this — the rest of the app code
//      never has to change.
//
// API surface:
//   window.vApi.get(path, params)
//   window.vApi.post(path, body)
//   window.vApi.patch(path, body)
//   window.vApi.delete(path)
//   window.vApi.health()
//   window.vApi.getActiveAgent()         → { id, name, initials, orgId } | null
//   window.vApi.setActiveAgent(agent)    persist + broadcast 'velocity:active-agent-changed'
//   window.vApi.computeInitials(name)    helper used by the avatar
//
// Magic link flow:
//   1. Tester opens .../?as=<agent-uuid>
//   2. This script reads the param, fetches /agents/:id, persists the
//      record to localStorage, and rewrites the URL to drop ?as so the
//      uuid isn't shared by accident on refresh.
//
// Cleanup when host auth lands: delete the magic-link block at the
// bottom and replace getActiveAgent() with a JWT decode.

(function(){
  const BASE = window.VELOCITY_API_BASE || "http://localhost:3000";

  // Default fallback persona — the seed agent. Used until a tester opens a
  // magic-link URL or until host auth populates the session.
  const SEED_ORG_ID   = "00000000-0000-0000-0000-000000000001";
  const SEED_AGENT_ID = "00000000-0000-0000-0000-000000000002";
  const STORAGE_KEY   = "velocity-active-agent";
  const ADMIN_KEY     = "velocity-admin-mode";

  // ── Beta admin mode ───────────────────────────────────────────────
  // Toggled via ?admin=1 / ?admin=0 in the URL, persisted in localStorage.
  // Controls visibility of admin-only UI (currently: ACCOUNT > Users).
  // No real security boundary — for beta only. When the host platform's auth
  // integrates, this whole block is removed and roles come from the JWT.
  function getAdminMode(){
    try{return localStorage.getItem(ADMIN_KEY)==="1";}catch(e){return false;}
  }
  function setAdminMode(on){
    try{if(on)localStorage.setItem(ADMIN_KEY,"1");else localStorage.removeItem(ADMIN_KEY);}catch(e){}
    window.dispatchEvent(new CustomEvent("velocity:admin-mode-changed",{detail:!!on}));
  }

  // ── Persona helpers ────────────────────────────────────────────────
  function computeInitials(name){
    if(!name)return "?";
    const parts=String(name).trim().split(/\s+/).filter(Boolean);
    if(parts.length===0)return "?";
    if(parts.length===1)return parts[0].slice(0,2).toUpperCase();
    return(parts[0][0]+parts[parts.length-1][0]).toUpperCase();
  }
  function getActiveAgent(){
    try{
      const raw=localStorage.getItem(STORAGE_KEY);
      if(!raw)return null;
      return JSON.parse(raw);
    }catch(e){return null;}
  }
  function setActiveAgent(agent){
    if(agent){
      const enriched={
        id:agent.id,
        name:agent.name||"",
        email:agent.email||"",
        orgId:agent.orgId||agent.org_id||SEED_ORG_ID,
        initials:computeInitials(agent.name||""),
      };
      localStorage.setItem(STORAGE_KEY,JSON.stringify(enriched));
      window.dispatchEvent(new CustomEvent("velocity:active-agent-changed",{detail:enriched}));
      return enriched;
    }else{
      localStorage.removeItem(STORAGE_KEY);
      window.dispatchEvent(new CustomEvent("velocity:active-agent-changed",{detail:null}));
      return null;
    }
  }

  // ── Header builder ─────────────────────────────────────────────────
  function authHeaders(){
    const active=getActiveAgent();
    return{
      "X-Dev-Org-Id":   active?active.orgId:SEED_ORG_ID,
      "X-Dev-Agent-Id": active?active.id:SEED_AGENT_ID,
    };
  }

  // ── Fetch core ─────────────────────────────────────────────────────
  function buildUrl(path,params){
    const url=new URL(BASE+path);
    if(params){
      Object.entries(params).forEach(([k,v])=>{
        if(v!==undefined&&v!==null&&v!=="")url.searchParams.set(k,String(v));
      });
    }
    return url.toString();
  }
  async function request(method,path,{params,body}={}){
    // Only set Content-Type when actually sending a body. Fastify rejects
    // requests that declare application/json with an empty payload.
    const headers={...authHeaders()};
    if(body)headers["Content-Type"]="application/json";
    const r=await fetch(buildUrl(path,params),{
      method,
      headers,
      body:body?JSON.stringify(body):undefined,
    });
    const text=await r.text();
    let data=null;
    try{data=text?JSON.parse(text):null;}catch(e){data=text;}
    if(!r.ok){
      const err=new Error(`API ${r.status}: ${r.statusText}`);
      err.status=r.status;err.body=data;
      throw err;
    }
    return data;
  }

  // ── Field-name mappers ─────────────────────────────────────────────
  // The in-memory frontend shape predates the DB schema. Mappers translate
  // both ways so existing components keep using their field names while the
  // API/DB owns the canonical shape.
  //
  // ── Empty-string handling ──
  // The API uses Zod schemas with format validators (email, regex, enum,
  // datetime). These validators reject empty strings but accept null/
  // undefined. The frontend convention is "" for unset fields. Without
  // coercion, every PATCH/POST that included an empty-but-format-validated
  // field would 400 silently. nullifyEmpty centralizes the conversion so
  // mappers don't drift — adding a new field to the schema means adding it
  // to one list, not three.
  const nullifyEmpty=(o,fields)=>{
    for(const f of fields)if(o[f]==="")o[f]=null;
    return o;
  };
  // Canonical lists. Keep these in sync with the corresponding Zod *Body
  // schemas in api/src/routes/. A field belongs here if its Zod validator
  // chokes on empty string (email, enum, regex, datetime). Plain
  // z.string().nullish() accepts empties so doesn't need to be listed,
  // but listing it is harmless and protects against future validator
  // tightening.
  const CONTACT_NULLABLE_FIELDS=[
    "email","addedDate","lastContact","birthday",
    "phone1","phone1Type","phone2","phone2Type",
    "source","notes",
    "address","city","state","zip","country",
    "company","title",
    "social","socialType",
    "syncId","resourceName",
  ];
  const PERSON_NULLABLE_FIELDS=[
    "email","phone1","phone1Type","phone2","phone2Type",
    "company","title","birthday",
    "address","city","state","zip","country",
    "website","social","socialType",
    "role","resourceName",
  ];
  const LEAD_NULLABLE_FIELDS=[
    "name","email","phone","source","message","listing",
  ];
  const ACTIVITY_NULLABLE_FIELDS=[
    "subject","message","location","subtype","externalId","externalEtag","direction",
  ];
  function contactFromApi(c){
    if(!c)return c;
    return{
      ...c,
      created:c.addedDate||c.created||"",
      tags:c.tagLabels||c.tags||[],
      groups:c.groupLabels||c.groups||[],
      displayAs:c.displayAs==="company"?"company":"individual",
    };
  }
  function activityFromApi(a){
    if(!a)return a;
    return{
      ...a,
      cid:a.contactId||a.cid||"",
      t:a.type||a.t||"",
      sub:a.subtype||a.sub||"",
      m:a.message||a.m||"",
      l:a.location||a.l||"",
      // `n` is the in-memory "actor name" (e.g. "Michael Gabriel" or contact name).
      // The DB doesn't store actor names yet — leave empty so the frontend
      // falls back to a default avatar instead of showing subject initials.
      n:a.n||"",
      duration:a.durationMinutes!=null?a.durationMinutes:(a.duration||null),
      googleEventId:a.externalId&&a.source==="google"?a.externalId:(a.googleEventId||null),
    };
  }
  function personFromApi(p){
    if(!p)return p;
    return{...p};
  }
  function personToApi(p){
    if(!p)return p;
    const o={...p};
    delete o.createdAt;delete o.updatedAt;delete o.deletedAt;
    return nullifyEmpty(o,PERSON_NULLABLE_FIELDS);
  }
  function leadFromApi(l){
    if(!l)return l;
    return{
      ...l,
      // Frontend uses `date` (string YYYY-MM-DD) on lead seeds; API uses receivedAt timestamp.
      date:l.receivedAt?String(l.receivedAt).slice(0,10):(l.date||""),
    };
  }
  function leadToApi(l){
    if(!l)return l;
    const o={...l};
    delete o.id;delete o.orgId;delete o.agentId;
    delete o.deletedAt;delete o.receivedAt;
    if("date" in o)delete o.date; // server tracks receivedAt itself
    return nullifyEmpty(o,LEAD_NULLABLE_FIELDS);
  }
  function activityToApi(a){
    if(!a)return a;
    const o={...a};
    if("cid" in o){o.contactId=o.cid;delete o.cid;}
    if("t" in o){o.type=o.t;delete o.t;}
    if("sub" in o){o.subtype=o.sub;delete o.sub;}
    if("m" in o){o.message=o.m;delete o.m;}
    if("l" in o){o.location=o.l;delete o.l;}
    if("n" in o){o.subject=o.subject||o.n;delete o.n;}
    if("duration" in o){o.durationMinutes=o.duration;delete o.duration;}
    delete o.id;delete o.orgId;delete o.agentId;
    delete o.createdAt;delete o.updatedAt;delete o.deletedAt;
    nullifyEmpty(o,ACTIVITY_NULLABLE_FIELDS);
    if(o.dt===""||o.dt==null)o.dt=null;
    else if(typeof o.dt==="string"&&!/[zZ]|[+-]\d{2}:?\d{2}$/.test(o.dt)){
      // Naive datetime like "2026-05-15T09:00:00" — append Z so Zod's
      // .datetime() validator accepts it.
      o.dt=o.dt+"Z";
    }
    if(o.contactId==="")o.contactId=null;
    if(o.personId==="")o.personId=null;
    // Drop in-memory-only activity types the API doesn't accept (e.g. "Created"
    // synthetic events fired on contact creation). The frontend can keep
    // showing them; we just don't try to persist them.
    if(!["Call","Tour","Meeting","Email","Text"].includes(o.type))return null;
    return o;
  }
  function contactToApi(c){
    if(!c)return c;
    const o={...c};
    if("created" in o){o.addedDate=o.created;delete o.created;}
    if("tags" in o){o.tagLabels=o.tags;delete o.tags;}
    if("groups" in o){o.groupLabels=o.groups;delete o.groups;}
    if(o.displayAs==="individual"||!o.displayAs)o.displayAs="person";
    // Strip fields the API server-side ignores (or computes itself).
    delete o.id; delete o.orgId; delete o.agentId;
    delete o.createdAt; delete o.updatedAt; delete o.deletedAt;
    // syncId / resourceName / syncSource were previously stripped here. That
    // dropped sync linkage on every persist: imports + push-link-updates set
    // these in memory, but the next refresh loaded the contact from the API
    // with NULL linkage, leaving every dismissed entry orphaned in the
    // Dismissed view and causing duplicate-create on subsequent push. The
    // API ContactBody Zod schema now accepts these fields and the contacts
    // route writes them to the corresponding DB columns.
    delete o.people; // sub-people handled via separate endpoint
    nullifyEmpty(o,CONTACT_NULLABLE_FIELDS);
    // Status is a Zod enum on the API side, NOT nullish — it accepts a known
    // value or "missing" but not null/empty. The CRM uses "" to mean "no
    // status" (the new "None" sentinel). Drop the field entirely when empty
    // so the API sees it as not-provided and the row gets the column default.
    // Without this, importing a contact with no status (e.g. via batch
    // import) returns 400 from /contacts and the row never persists —
    // resulting in contacts disappearing on the next page reload.
    if(o.status==="")delete o.status;
    return o;
  }

  // ── Public API ─────────────────────────────────────────────────────
  window.vApi={
    contactFromApi,
    contactToApi,
    activityFromApi,
    activityToApi,
    leadFromApi,
    leadToApi,
    personFromApi,
    personToApi,
    base:BASE,
    seedOrgId:SEED_ORG_ID,
    seedAgentId:SEED_AGENT_ID,
    get:    (path,params)=>request("GET",   path,{params}),
    post:   (path,body)  =>request("POST",  path,{body}),
    patch:  (path,body)  =>request("PATCH", path,{body}),
    // DELETE accepts an optional body — used by /dismissed which keys on
    // (provider, providerId) and would otherwise need percent-encoding the
    // slash in Google's "people/c123" IDs in the URL.
    delete: (path,body)  =>request("DELETE",path,body?{body}:undefined),
    health: ()=>request("GET","/health"),
    // ── Dismissed sync blocklist helpers ────────────────────────────
    // Backend storage for the per-agent "do not show in sync column" set.
    // Replaces the prior localStorage-only implementation; the frontend keeps
    // localStorage as a write-through cache for offline resilience and instant
    // UI response, with API as source of truth on next load.
    listDismissed:    (provider)            =>request("GET", "/dismissed",{params:provider?{provider}:undefined}),
    addDismissed:     (provider,providerId) =>request("POST","/dismissed",{body:{provider,providerId}}),
    bulkAddDismissed: (provider,providerIds)=>request("POST","/dismissed/bulk",{body:{provider,providerIds}}),
    removeDismissed:  (provider,providerId) =>request("DELETE","/dismissed",{body:{provider,providerId}}),
    getActiveAgent,
    setActiveAgent,
    computeInitials,
    getAdminMode,
    setAdminMode,
  };

  // ── Impersonation banner ──────────────────────────────────────────
  // Fixed top strip shown when the current session was started via an
  // impersonation link. Purely informational — shows who you're viewing
  // as and offers an Exit button that clears the session.
  const IMPERSONATE_KEY="velocity-impersonated-by";
  function showImpersonationBanner(){
    if(document.getElementById("velo-impersonate-banner"))return;
    const agent=getActiveAgent();
    const name=agent?(agent.name||agent.email||"this user"):"this user";
    const bar=document.createElement("div");
    bar.id="velo-impersonate-banner";
    bar.style.cssText=[
      "position:fixed","top:0","left:0","right:0","z-index:99999",
      "background:#7c3aed","color:#fff",
      "display:flex","align-items:center","justify-content:center","gap:16px",
      "padding:8px 20px","font-size:13px","font-family:'Open Sans',sans-serif",
      "box-shadow:0 2px 12px rgba(0,0,0,.35)",
    ].join(";");
    bar.innerHTML=
      '<span style="display:flex;align-items:center;gap:8px;">'
      +'<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>'
      +'<strong>Impersonating:</strong>&nbsp;'+name+'</span>'
      +'<button id="velo-impersonate-exit" style="'
      +'background:rgba(255,255,255,.2);border:1px solid rgba(255,255,255,.4);'
      +'color:#fff;padding:3px 12px;border-radius:4px;font-size:12px;cursor:pointer;'
      +'font-family:inherit;">Exit</button>';
    document.body.insertBefore(bar,document.body.firstChild);
    // Push the rest of the page content down so the banner doesn't overlap the nav
    document.body.style.paddingTop="41px";
    document.getElementById("velo-impersonate-exit").addEventListener("click",exitImpersonation);
  }
  function exitImpersonation(){
    try{
      localStorage.removeItem("velocity-access-token");
      localStorage.removeItem("velocity-refresh-token");
      localStorage.removeItem(IMPERSONATE_KEY);
    }catch(e){}
    setActiveAgent(null);
    window.location.replace(window.location.pathname);
  }
  // Re-show banner on page reload if a prior impersonation session exists
  function restoreImpersonationBanner(){
    try{
      if(localStorage.getItem(IMPERSONATE_KEY)&&getActiveAgent())showImpersonationBanner();
    }catch(e){}
  }

  // ── Active-persona bootstrap ───────────────────────────────────────
  // 1. If the URL contains ?as=<uuid>, fetch that agent and adopt them as
  //    the active persona, then strip the param from the URL so it doesn't
  //    get re-shared on refresh / copy.
  // 2. Otherwise, if no persona is set in localStorage, bootstrap the seed
  //    agent so the avatar shows initials and testers see who they're
  //    acting as without having to use a magic link.
  (async function bootstrapPersona(){
    try{
      const params=new URLSearchParams(window.location.search);
      let urlChanged=false;
      // ?admin=1 / ?admin=0 — toggle beta admin mode (persists to localStorage).
      // ?admin=1 also forces the persona to TA so the URL means "act as
      // admin", not just "show admin UI while staying as my current persona".
      const adm=params.get("admin");
      let forceSeed=false;
      if(adm==="1"){setAdminMode(true);forceSeed=true;params.delete("admin");urlChanged=true;}
      else if(adm==="0"){setAdminMode(false);params.delete("admin");urlChanged=true;}
      // ?as=<uuid> — magic-link persona switch.
      const asId=params.get("as");
      if(asId){
        const agent=await request("GET","/agents/"+asId);
        setActiveAgent(agent);
        params.delete("as");urlChanged=true;
      }
      // ?token=<impersonate-token> — redeem a one-time admin impersonation link.
      // POSTs to the .NET auth API via nginx proxy (/api/auth/*), decodes the
      // returned JWT, and adopts the target user as the active persona.
      const impToken=params.get("token");
      if(impToken){
        params.delete("token");urlChanged=true;
        try{
          const resp=await fetch(window.location.origin+"/api/auth/impersonate/redeem",{
            method:"POST",
            headers:{"Content-Type":"application/json"},
            body:JSON.stringify({token:impToken}),
          });
          if(resp.ok){
            const session=await resp.json();
            const b64=session.accessToken.split(".")[1].replace(/-/g,"+").replace(/_/g,"/");
            const payload=JSON.parse(atob(b64));
            setActiveAgent({
              id:   payload.sub,
              name: ((payload.given_name||"")+" "+(payload.family_name||"")).trim(),
              email:payload.email,
              orgId:payload.org_id,
            });
            try{
              localStorage.setItem("velocity-access-token",  session.accessToken);
              localStorage.setItem("velocity-refresh-token", session.refreshToken);
              if(payload.impersonated_by)
                localStorage.setItem("velocity-impersonated-by",payload.impersonated_by);
            }catch(e){}
            showImpersonationBanner();
          }else{
            console.error("[velocity] impersonation token invalid or expired.");
          }
        }catch(e){
          console.error("[velocity] impersonate redeem failed:",e.message||e);
        }
      }
      // Strip handled params from the URL so they don't get re-shared on reload.
      if(urlChanged){
        const newQs=params.toString();
        const newUrl=window.location.pathname+(newQs?"?"+newQs:"")+window.location.hash;
        window.history.replaceState({},"",newUrl);
      }
      if(asId||impToken)return;
      // ?admin=1 forces TA so the admin URL always lands on the demo source
      // regardless of any prior persona stored on this browser.
      if(forceSeed){
        const agent=await request("GET","/agents/"+SEED_AGENT_ID);
        setActiveAgent(agent);
        return;
      }
      // Returning user with a stored persona → keep it.
      if(getActiveAgent())return;
      // No magic link, no stored persona, but admin mode is on → admin gets
      // dropped onto the seed agent (TA) so they can manage testers / curate
      // the demo template. Without admin mode we leave activeAgent null and
      // the app renders an invitation-required gate, protecting TA's data
      // from random visitors at the public URL.
      if(getAdminMode()){
        const agent=await request("GET","/agents/"+SEED_AGENT_ID);
        setActiveAgent(agent);
      }
    }catch(e){
      console.warn("[velocity] persona bootstrap failed:",e.message||e);
    }
  })();
  restoreImpersonationBanner();

  // ════════════════════════════════════════════════════════════════════
  //   PORTFOLIO API CLIENT (port 3001 — saved searches, listings, etc.)
  // ════════════════════════════════════════════════════════════════════
  // Parallel to window.vApi, this hits the separate Portfolio API service.
  // Portfolio owns: saved searches, saved listings, listing-level chat,
  // visitor identities, alert subscriptions. Shared across CRM and websites.
  //
  // Auth header shape is different from CRM: Portfolio's auth distinguishes
  // visitor (website user) from agent (CRM user) via a single header.
  //
  // Usage:
  //   window.vPortfolioApi.get("/saved-searches",{accountId:"..."})
  //   window.vPortfolioApi.post("/saved-listings",{accountId,listingId,status:"Suggested"})
  //   window.vPortfolioApi.patch("/saved-listings/:id",{status:"Toured"})
  //   window.vPortfolioApi.delete("/listing-messages/:id")
  //
  // CRM frontend calls always go as the active agent (no visitor mode here —
  // that's for the website pages). See website/js/affinity-data.js for the
  // visitor-side client.
  const PORTFOLIO_BASE = window.VELOCITY_PORTFOLIO_API_BASE || "http://localhost:3001";
  function portfolioAuthHeaders(){
    const active=getActiveAgent();
    const agentId=active?active.id:SEED_AGENT_ID;
    return{
      "X-Portfolio-Auth-Type": "agent",
      "X-Portfolio-Agent-Id":  agentId,
    };
  }
  function portfolioBuildUrl(path,params){
    const url=new URL(PORTFOLIO_BASE+path);
    if(params){
      Object.entries(params).forEach(([k,v])=>{
        if(v!==undefined&&v!==null&&v!=="")url.searchParams.set(k,String(v));
      });
    }
    return url.toString();
  }
  async function portfolioRequest(method,path,{params,body}={}){
    const headers={...portfolioAuthHeaders()};
    if(body)headers["Content-Type"]="application/json";
    const r=await fetch(portfolioBuildUrl(path,params),{
      method,
      headers,
      body:body?JSON.stringify(body):undefined,
    });
    const text=await r.text();
    let data=null;
    try{data=text?JSON.parse(text):null;}catch(e){data=text;}
    if(!r.ok){
      const err=new Error(`Portfolio API ${r.status}: ${r.statusText}`);
      err.status=r.status;err.body=data;
      throw err;
    }
    return data;
  }

  window.vPortfolioApi={
    base: PORTFOLIO_BASE,
    get:    (path,params)=>portfolioRequest("GET",   path,{params}),
    post:   (path,body)  =>portfolioRequest("POST",  path,{body}),
    patch:  (path,body)  =>portfolioRequest("PATCH", path,{body}),
    delete: (path)       =>portfolioRequest("DELETE",path),
    health: ()=>portfolioRequest("GET","/health"),

    // ── Convenience helpers — most-used Portfolio operations ─────────
    // These wrap the lower-level get/post so calling code reads naturally.
    // Add more here as the CRM frontend's needs become clear.
    listAccountsForAgent: ()=>portfolioRequest("GET","/accounts/by-agent"),
    getAccountMembers:    (accountId)=>portfolioRequest("GET","/accounts/"+accountId+"/members"),

    listSavedSearches: (accountId,opts)=>portfolioRequest(
      "GET","/saved-searches",
      {params:{accountId,includeArchived:opts?.includeArchived?true:undefined}}
    ),
    createSavedSearch: (accountId,name,criteria,alertFrequency)=>portfolioRequest(
      "POST","/saved-searches",
      {body:{accountId,name,criteria,alertFrequency:alertFrequency||"off"}}
    ),
    updateSavedSearch: (id,patch)=>portfolioRequest("PATCH","/saved-searches/"+id,{body:patch}),
    deleteSavedSearch: (id)=>portfolioRequest("DELETE","/saved-searches/"+id),

    // ── Realtime event stream (SSE) ────────────────────────────────
    // Holds one EventSource open while the CRM is loaded, scoped to the
    // current agent. Pushes:
    //   • listing_message_created — visitor sent a chat message
    // Subscribers register via vPortfolioApi.onEvent(({type, data}) => ...)
    // and receive scoped events filtered server-side by agentId.
    onEvent: (function(){
      let _es = null;
      const subs = new Set();
      function _open(){
        if(_es) return;
        const agentId = (window.__velocity && window.__velocity.activeAgentId)
          || "00000000-0000-0000-0000-000000000002";  // SEED_AGENT_ID fallback
        // Browsers' EventSource can't send headers; pass auth via querystring.
        const url = BASE + "/events?agentId=" + encodeURIComponent(agentId);
        try{
          const es = new EventSource(url);
          _es = es;
          es.addEventListener("error", () => { if(es.readyState===2)_es=null; });
          // Forward each event type to all subscribers. Add new types
          // here as the server emits them (presence, status changes, etc.).
          const dispatch = (type) => (e) => {
            try{
              const data = JSON.parse(e.data);
              for(const fn of subs){ try{ fn({type, data}); }catch(err){ console.warn("[crm onEvent]", err); } }
            }catch{}
          };
          es.addEventListener("listing_message_created", dispatch("listing_message_created"));
          es.addEventListener("presence_changed",        dispatch("presence_changed"));
          es.addEventListener("lead_created",            dispatch("lead_created"));
        }catch(e){
          console.warn("[crm onEvent] open failed:", e?.message||e);
        }
      }
      return function onEvent(fn){
        subs.add(fn);
        _open();
        return () => subs.delete(fn);
      };
    })(),

    listSavedListings: (accountId,status)=>portfolioRequest(
      "GET","/saved-listings",
      {params:{accountId,status}}
    ),
    suggestListing: (accountId,listingId,notes)=>portfolioRequest(
      "POST","/saved-listings",
      {body:{accountId,listingId,status:"Suggested",notes:notes||undefined}}
    ),
    setListingStatus: (id,status)=>portfolioRequest(
      "PATCH","/saved-listings/"+id,
      {body:{status}}
    ),

    listMessages: (accountId,listingId)=>portfolioRequest(
      "GET","/listing-messages",
      {params:{accountId,listingId}}
    ),
    sendMessage: (accountId,listingId,body)=>portfolioRequest(
      "POST","/listing-messages",
      {body:{accountId,listingId,body}}
    ),
    markMessageRead: (id)=>portfolioRequest("PATCH","/listing-messages/"+id+"/read"),

    listNotifications: (unread)=>portfolioRequest(
      "GET","/notifications",
      {params:{unread:unread?true:undefined}}
    ),
    notificationsUnreadCount: ()=>portfolioRequest("GET","/notifications/unread-count"),
    markNotificationRead: (id)=>portfolioRequest("PATCH","/notifications/"+id+"/read"),
    markAllNotificationsRead: ()=>portfolioRequest("POST","/notifications/mark-all-read"),
  };

  // ── window.vSocialApi — Social Marketing posts + platform accounts ──
  //
  // Phase 1 (DB foundation): replaces the localStorage-based
  // velocity:social-posts store with real CRM DB persistence. Posts are
  // saved on every composer interaction (autosave); the recent-posts
  // grid lists them; publish records the intent (the actual upload +
  // post to platforms ships in a later stage).
  //
  // Conventions:
  //   - Field names are camelCase on the wire (Drizzle does the
  //     snake_case translation server-side).
  //   - status field on the post drives the lifecycle: draft →
  //     scheduled / publishing → published / failed / archived.
  //   - Soft delete: DELETE sets deletedAt; list endpoint hides
  //     deleted rows automatically.
  //
  // Posts surface:
  //   window.vSocialApi.listPosts({ status, listingId, limit, offset })
  //   window.vSocialApi.getPost(id)
  //   window.vSocialApi.createPost(body)
  //   window.vSocialApi.updatePost(id, body)        // PATCH
  //   window.vSocialApi.deletePost(id)
  //   window.vSocialApi.publishPost(id)             // queues platform fanout
  //
  // Connected accounts surface:
  //   window.vSocialApi.listAccounts({ platform })
  //   window.vSocialApi.getAccount(id)
  //   window.vSocialApi.upsertAccount(body)         // OAuth callback writes here
  //   window.vSocialApi.disconnectAccount(id)
  window.vSocialApi={
    listPosts:    (params)=>request("GET",   "/social-posts",{params:params||{}}),
    getPost:      (id)    =>request("GET",   "/social-posts/"+encodeURIComponent(id)),
    createPost:   (body)  =>request("POST",  "/social-posts",{body}),
    updatePost:   (id,body)=>request("PATCH","/social-posts/"+encodeURIComponent(id),{body}),
    deletePost:   (id)    =>request("DELETE","/social-posts/"+encodeURIComponent(id)),
    publishPost:  (id)    =>request("POST",  "/social-posts/"+encodeURIComponent(id)+"/publish"),
    // Trigger a render of the post. Returns { jobId, mock }.
    // Frontend should then poll getPost(id) until rendered_video_url
    // is populated (typically ~5-30s end-to-end).
    // Optional body: { patternOverride: 0..7 } to force every photo
    // to use a single Ken Burns pattern — used by the composer's
    // P1-P8 debug buttons. Omit for normal rotation.
    renderPost:   (id,body)=>request("POST",  "/social-posts/"+encodeURIComponent(id)+"/render",body?{body}:undefined),
    // Poll while a render is in flight to surface real progress %.
    // Returns {progress: 0-100, state: 'active'|'waiting'|'completed'|'failed'} OR
    // {progress: null, state: null} when no job is found in BullMQ history.
    getRenderProgress: (id)=>request("GET", "/social-posts/"+encodeURIComponent(id)+"/render-progress"),
    // Synthesize voiceover audio (Azure AI Speech) from the post's
    // narration_script. Returns { ok, durationMs, mock }. The audio
    // URL itself is written to narration_audio_url on the post — the
    // frontend re-fetches the post via getPost(id) to retrieve it.
    synthesizeVoice:(id)  =>request("POST",  "/social-posts/"+encodeURIComponent(id)+"/synthesize-voice"),
    // AI-generate a caption from listing data via Anthropic Claude.
    // Returns { ok, text, mock }. Also writes text to the post's
    // caption column server-side. In mock mode (no ANTHROPIC_API_KEY)
    // returns a deterministic template — same as the frontend's old
    // local templates — so the AI Generate button keeps working.
    generateCaption: (id,params)=>request("POST","/social-posts/"+encodeURIComponent(id)+"/generate-caption",{params:params||{}}),
    // AI-generate a narration script. Server picks the default char
    // budget based on the post's tone + photo count (matches the
    // composer's narration budget math). Caller can override via
    // params.maxChars. Returns { ok, text, mock, maxChars }.
    generateNarration:(id,params)=>request("POST","/social-posts/"+encodeURIComponent(id)+"/generate-narration",{params:params||{}}),
    // STATELESS generation — no post id required, nothing written to
    // the DB. Composer uses these on AI Generate so the agent can
    // preview AI output without committing the post. body = {
    // listingId, tone, maxChars?, agentVoiceNotes?, photoCount? }.
    generateCaptionStateless:  (body)=>request("POST","/social-marketing/generate-caption",  {body}),
    generateNarrationStateless:(body)=>request("POST","/social-marketing/generate-narration",{body}),
    // Stage 8 compliance lint. body = { text, kind:"caption"|"narration" }.
    // Returns { issues:[{snippet, severity, reason, suggestion, category?}], mock }.
    lintCopy:                  (body)=>request("POST","/social-marketing/lint-copy",         {body}),
    // Stage 3 stateless voice synthesis. body = { text, voice, rate?: "slow"|"medium"|"fast" }.
    // Returns { audioUrl, durationMs, mock }. audioUrl is either a
    // public CDN URL (live mode) or a base64 data URL (mock + small
    // outputs). The composer plays it via <audio> in the preview;
    // on Save it's persisted as the post's narrationAudioUrl.
    synthesizeVoiceStateless:  (body)=>request("POST","/social-marketing/synthesize-voice",  {body}),
    // Stage 4 music library. params = { style?: "cinematic"|"luxury"|"inspirational"|"upbeat"|"ambient" }.
    // Returns { tracks:[{id, title, style, durationMs, url, available}] }.
    // `url` is the path under the API base (e.g. /music/cinematic-1.mp3).
    // `available` is true when the underlying MP3 file is on disk —
    // grey out unavailable entries in the UI. The actual audio is
    // served unauthenticated at GET /music/<file> so the browser
    // <audio> element can fetch directly without API headers.
    listMusicTracks:           (params)=>request("GET","/social-marketing/music-tracks",     {params:params||{}}),
    listAccounts:    (params)=>request("GET",   "/social-accounts",{params:params||{}}),
    getAccount:      (id)    =>request("GET",   "/social-accounts/"+encodeURIComponent(id)),
    upsertAccount:   (body)  =>request("POST",  "/social-accounts",{body}),
    disconnectAccount:(id)   =>request("DELETE","/social-accounts/"+encodeURIComponent(id)),

    // ── Phase A publish flow (May 2026) ──────────────────────────────
    //
    // publishPost(id, {platforms}) — enqueue one BullMQ publish job per
    //   requested platform. Returns 202 + the per-platform publish row
    //   ids. The actual publishing happens async; poll publishStatus().
    //
    // publishStatus(id) — current state of every publish row for this
    //   post (one per platform). Returns { allTerminal, publishes: [...] }.
    //   The composer polls every ~3s until allTerminal === true, then
    //   shows the final per-platform success/failure result.
    //
    // oauthStartUrl(platform, returnTo) — builds the URL to navigate
    //   the browser to. NOT an XHR — the OAuth dance requires a real
    //   browser redirect to the platform's consent screen and back to
    //   our /oauth/<platform>/callback. Returns a string; the caller
    //   does window.location.href = url (or window.open for a popup).
    //   The base comes from BASE (the same constant request() uses)
    //   so the redirect originates from the API origin (not the
    //   frontend nginx) — that's what the CSRF state binding is
    //   scoped to.
    publishPost:     (id,body)=>request("POST", "/social-posts/"+encodeURIComponent(id)+"/publish",{body}),
    publishStatus:   (id)    =>request("GET",  "/social-posts/"+encodeURIComponent(id)+"/publish-status"),
    // Retry a single failed publish row. Resets it to pending and
    // enqueues a fresh BullMQ job (idempotency key includes the new
    // attempt count). The detail panel's polling effect will pick up
    // the state change within ~3s of the click.
    retryPublish:    (id,publishRowId)=>request("POST", "/social-posts/"+encodeURIComponent(id)+"/publish/"+encodeURIComponent(publishRowId)+"/retry"),
    // Insights / analytics for a single post. window: '24h' | '7d' |
    // '30d' | 'all'. platform: optional filter. Returns headline KPIs,
    // engagement time-series, and demographic dimensions ready for the
    // Analytics view to render directly.
    getInsights:     (id,{platform,window}={})=>request("GET", "/social-posts/"+encodeURIComponent(id)+"/insights"+(platform||window?"?":"")+(platform?`platform=${encodeURIComponent(platform)}`:"")+(platform&&window?"&":"")+(window?`window=${encodeURIComponent(window)}`:"")),
    // Cross-post leaderboard: ranks the agent's posts by engagement
    // rate over the window. Powers the Top Performers section in the
    // Analytics modal. window: '7d' | '30d' | '90d' | 'all'.
    getInsightsLeaderboard:(opts={})=>{
      const{window,platform,limit}=opts;
      const qs=[];
      if(window) qs.push(`window=${encodeURIComponent(window)}`);
      if(platform) qs.push(`platform=${encodeURIComponent(platform)}`);
      if(limit) qs.push(`limit=${encodeURIComponent(limit)}`);
      return request("GET", "/social-posts/insights/leaderboard"+(qs.length?"?"+qs.join("&"):""));
    },
    // Listing performance — same shape as the leaderboard but grouped
    // by listing_id so the agent sees which PROPERTIES drive engagement
    // across all posts for that listing combined.
    getInsightsListings:(opts={})=>{
      const{window,platform,limit}=opts;
      const qs=[];
      if(window) qs.push(`window=${encodeURIComponent(window)}`);
      if(platform) qs.push(`platform=${encodeURIComponent(platform)}`);
      if(limit) qs.push(`limit=${encodeURIComponent(limit)}`);
      return request("GET", "/social-posts/insights/listings"+(qs.length?"?"+qs.join("&"):""));
    },
    // Hashtag performance — extracts hashtags from captions and ranks
    // by average reach across posts that used them.
    getInsightsHashtags:(opts={})=>{
      const{window,limit,minPosts}=opts;
      const qs=[];
      if(window) qs.push(`window=${encodeURIComponent(window)}`);
      if(limit) qs.push(`limit=${encodeURIComponent(limit)}`);
      if(minPosts) qs.push(`minPosts=${encodeURIComponent(minPosts)}`);
      return request("GET", "/social-posts/insights/hashtags"+(qs.length?"?"+qs.join("&"):""));
    },
    // Engagement-timing heatmap — aggregates deltas across all the
    // agent's posts and buckets by (day-of-week, hour-of-day) so the
    // Analytics view can render the "best time to post" 7×24 heatmap.
    // Returns sparse cells (non-zero only) plus the peak bucket.
    getInsightsTiming:(opts={})=>{
      const{window,platform}=opts;
      const qs=[];
      if(window) qs.push(`window=${encodeURIComponent(window)}`);
      if(platform) qs.push(`platform=${encodeURIComponent(platform)}`);
      return request("GET", "/social-posts/insights/timing"+(qs.length?"?"+qs.join("&"):""));
    },
    // Builds the OAuth-start URL the browser navigates to. Maps
    // platform → OAuth PROVIDER:
    //   instagram + facebook → meta (one OAuth dance grants both;
    //     scopes include instagram_basic + page management together)
    //   tiktok → its own provider (TBD)
    // Org + agent IDs are passed as query params because the OAuth
    // start is a full-page browser navigation (no XHR), so the usual
    // X-Dev-Org-Id / X-Dev-Agent-Id auth headers aren't sent. The
    // server bakes them into the signed state token; the callback
    // reads identity from state, not from any request param.
    oauthStartUrl:   (platform,returnTo)=>{
      const PROVIDER_FOR={instagram:"meta",facebook:"meta",tiktok:"tiktok"};
      const provider=PROVIDER_FOR[platform]||platform;
      const u=new URL(BASE+"/oauth/"+encodeURIComponent(provider)+"/start");
      if(returnTo)u.searchParams.set("return_to",returnTo);
      // Pull active agent identity from the same source vApi uses for
      // its dev-mode header auth.
      try{
        const a=window.vApi&&window.vApi.getActiveAgent&&window.vApi.getActiveAgent();
        if(a&&a.orgId)u.searchParams.set("org_id",a.orgId);
        if(a&&a.id)   u.searchParams.set("agent_id",a.id);
      }catch{/* fall through — server will 400 with a clear message */}
      return u.toString();
    },
  };

  // ── window.vListingsApi — read-only listings catalog ────────────────
  //
  // The Listings service exposes a read-only HTTP surface backed by the
  // velocity_listings Postgres DB (dev) — or, eventually, an MLS-mirror /
  // listings service that Jeya wires up. From the frontend's perspective
  // it's the same API either way.
  //
  // Surface:
  //   window.vListingsApi.list(filters)     → { data, page, limit, total }
  //   window.vListingsApi.get(id)           → { data: <listing> }
  //
  // filters is an object whose keys map directly to /listings query params
  // (priceMin, priceMax, sqftMin, sqftMax, beds, baths, type, city, status,
  // page, limit). Unset filters are omitted from the request.
  //
  // The endpoint lives on the CRM API (port 3000) — NOT on a separate
  // service — to keep CORS and auth simple. The CRM API connects to the
  // listings DB as a SELECT-only role internally.
  window.vListingsApi={
    list: (filters)=>request("GET","/listings",{params:filters||{}}),
    get:  (id)     =>request("GET","/listings/"+encodeURIComponent(id)),
  };
})();
