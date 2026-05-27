// ── Utilities ──────────────────────────────────────────────
const fmtD=d=>{if(!d)return"—";const p=d.split("-");if(p.length!==3)return d;return p[1]+"-"+p[2]+"-"+p[0].slice(2);};
// Real UUID v4 so client-generated ids are valid in the database schema.
// Falls back to a Math.random shim for ancient browsers (won't match v4 spec
// but format passes Postgres UUID validation).
const uid=()=>{
  if(typeof crypto!=="undefined"&&typeof crypto.randomUUID==="function")return crypto.randomUUID();
  return"xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g,c=>{const r=Math.random()*16|0;const v=c==="x"?r:(r&0x3|0x8);return v.toString(16);});
};

// stableUid — deterministic UUID-v4-shaped string from a seed string.
// Used for mock data whose ids must survive page reloads (so Portfolio
// service rows stored under those ids continue to JOIN after refresh).
// Two-stage 32-bit non-cryptographic hash to fill 128 bits, formatted
// xxxxxxxx-xxxx-4xxx-axxx-xxxxxxxxxxxx (v4 nibble + RFC4122 variant bits)
// so the value passes Postgres UUID validation just like crypto.randomUUID.
function stableUid(seed){
  const s=String(seed||"");
  const mix=(seedA,seedB)=>{
    let h1=seedA>>>0,h2=seedB>>>0;
    for(let i=0;i<s.length;i++){
      const c=s.charCodeAt(i);
      h1=Math.imul(h1^c,2654435761)>>>0;
      h2=Math.imul(h2^c,1597334677)>>>0;
    }
    h1=Math.imul(h1^(h1>>>16),2246822507)>>>0;
    h1=(h1^Math.imul(h2^(h2>>>13),3266489909))>>>0;
    h2=Math.imul(h2^(h2>>>16),2246822507)>>>0;
    h2=(h2^Math.imul(h1^(h1>>>13),3266489909))>>>0;
    return[h1,h2];
  };
  const[a,b]=mix(0xdeadbeef,0x41c6ce57);
  const[c,d]=mix(a,b);
  const hex=n=>("00000000"+n.toString(16)).slice(-8);
  const all=hex(a)+hex(b)+hex(c)+hex(d);  // 32 hex chars
  // Force version=4 nibble at index 12, variant=8/9/a/b at index 16.
  const v=all.slice(0,12)+"4"+all.slice(13,16)+"a"+all.slice(17,32);
  return v.slice(0,8)+"-"+v.slice(8,12)+"-"+v.slice(12,16)+"-"+v.slice(16,20)+"-"+v.slice(20,32);
}
window._lastCountry="United States";

// ── Color / Status ─────────────────────────────────────────
const TXT="#64748b";
const TXTSUB="#94a3b8";
const TXTNAME="#334155";
// Inactive is a real status — parked/lost clients that the agent doesn't want
// to delete but shouldn't appear in the active follow-up flow.
//
// "None" is a UI sentinel at the END of the list. It represents the
// no-status state (an empty string in storage). Components that render this
// list (StatusCell, StatusFilter, CfFilter, ContactsBulkBar) treat "None"
// specially: clicking it writes "" to the contact, and an empty status is
// displayed back as a blank cell (no dot, no label) in lists or as "None"
// in dropdowns. The contact form's initial status for new contacts is also
// empty, so this gives the user an explicit way to clear an accidentally-
// set status and to filter for "no status" matches.
const STATUSES=["New","Warm","Hot","Cold","Closed","Inactive","None"];
// "Active" = the 4 follow-up-relevant statuses (excludes Closed and Inactive).
// Used by the dashboard's Active Clients module for its default "All Clients".
const ACTIVE_STATUSES=["New","Warm","Hot","Cold"];
// Per-status urgency thresholds (days) — flagged red when days-since-last-action
// meets/exceeds the threshold for that status. Closed/Inactive aren't flagged.
const ACTIVE_THRESHOLDS={New:1,Hot:7,Warm:15,Cold:30};
const STATUSES_FILTER=[...STATUSES];
const TYPES=["Buyer","Seller","Renter","Landlord"];
const TIERS={Hot:{min:75,max:100,floor:80,color:"#ef4444"},Warm:{min:26,max:74,floor:50,color:"#f59e0b"},Cold:{min:0,max:25,floor:15,color:"#3b82f6"},New:{min:40,max:60,floor:50,color:"#22c55e"},Closed:{min:0,max:100,floor:null,color:"#8b5cf6"}};
const sColor=s=>(TIERS[s]?.color||"#94a3b8");
const snapScore=(ns,cs)=>{if(ns==="Closed")return 100;const t=TIERS[ns];if(!t||t.floor===null)return cs;if(cs<t.min||cs>t.max)return t.floor;return cs;};

// ── Activity / Tab config ───────────────────────────────────
const ACT_TYPE_SEED=["Email","Call","Tour","Meeting","Text","Task"];
const DTABS=[{key:"contact",label:"Contact",icon:"TabUser"},{key:"activity",label:"Activity",icon:"TabList"},{key:"listings",label:"Listings",icon:"TabSearch"},{key:"portfolio",label:"Portfolio",icon:"TabHome"},{key:"events",label:"Events",icon:"TabCalendar"},{key:"tasks",label:"Tasks",icon:"TabCheck"},{key:"tags",label:"Tags",icon:"Tag"},{key:"notes",label:"Notes",icon:"TabNote"},{key:"campaigns",label:"Campaigns",icon:"TabCampaign"},{key:"deals",label:"Deals",icon:"TabDeals"}];
const ACT_ICON_MAP={Email:"Mail",Call:"Mobile",Tour:"Tour",Meeting:"Meeting",Text:"SMS",Task:"CheckSquare"};
const ACT_TYPE_TO_KEY={Email:"email",Call:"call",Tour:"tour",Meeting:"meeting",Text:"sms",Task:"task"};

// ── Dropdown shared style constants ────────────────────────
const DD_STYLE={position:"absolute",top:"100%",left:0,right:0,background:"#fff",border:"1px solid #d4d4e8",borderTop:"none",borderRadius:"0 0 6px 6px",zIndex:50};
const DD_WRAP_OPEN={position:"relative",zIndex:50,filter:"drop-shadow(0 6px 10px rgba(0,0,0,.18))"};
const TINT="#f5f6ff";

// ── Sync board config ──────────────────────────────────────
const KB_COLS=["New","Warm","Hot","Cold","Closed"];
const KB_DEF={New:{key:"newest",dir:"desc"},Warm:{key:"lastContact",dir:"asc"},Hot:{key:"name",dir:"asc"},Cold:{key:"lastContact",dir:"asc"},Closed:{key:"name",dir:"asc"}};
const KB_SORTS=[{key:"name",label:"Name"},{key:"lastContact",label:"Last Contact"},{key:"newest",label:"Newest"},{key:"score",label:"Score"}];
const sortC=(list,key,dir)=>{const s=[...list];const d=dir==="asc"?1:-1;const _s=v=>v==null?"":String(v);switch(key){case"name":return s.sort((a,b)=>d*_s(a.name).localeCompare(_s(b.name)));case"status":const o={New:0,Warm:1,Hot:2,Cold:3,Closed:4};return s.sort((a,b)=>d*((o[a.status]??99)-(o[b.status]??99)));case"type":return s.sort((a,b)=>d*_s((a.types||[]).join(",")).localeCompare(_s((b.types||[]).join(","))));case"source":return s.sort((a,b)=>d*_s(a.source).localeCompare(_s(b.source)));case"group":return s.sort((a,b)=>d*_s((a.groups||[]).join(",")).localeCompare(_s((b.groups||[]).join(","))));case"newest":return s.sort((a,b)=>d*_s(a.created).localeCompare(_s(b.created)));case"score":return s.sort((a,b)=>d*((a.score||0)-(b.score||0)));default:return s.sort((a,b)=>d*_s(a.lastContact).localeCompare(_s(b.lastContact)));}};

// ── Contacts seed data ──────────────────────────────────────
const PP=25;
const IS=["Zillow","Referral","Website","LinkedIn","Open House","Realtor.com","Social Media","Cold Call"];
const PC=[{id:"ps_1",name:"Mom",phone:"(555) 999-0001"},{id:"ps_2",name:"Tony Ramirez",phone:"(555) 888-1234"},{id:"ps_3",name:"Dr. Patel Office",phone:"(555) 777-5678"},{id:"ps_4",name:"Jennifer Wu",phone:"(555) 666-9012"},{id:"ps_5",name:"Pizza Palace",phone:"(555) 555-3456"},{id:"ps_6",name:"Alex Thornton",phone:"(555) 444-7890"},{id:"ps_7",name:"Gym",phone:"(555) 333-2345"},{id:"ps_8",name:"Maria Santos",phone:"(555) 222-6789"}];
const IMP_SRC=[{key:"google",label:"Google Contacts",sub:"Gmail & Google",color:"#4285f4",emoji:"📧"},{key:"outlook",label:"Outlook",sub:"Microsoft 365",color:"#0078d4",emoji:"📬"},{key:"iphone",label:"iPhone",sub:"iCloud Contacts",color:"#333",emoji:"📱"},{key:"csv",label:"CSV Upload",sub:"Spreadsheet",color:"#22c55e",emoji:"📄"},{key:"zillow",label:"Zillow",sub:"Lead provider",color:"#006aff",emoji:"🏠"},{key:"realtor",label:"Realtor.com",sub:"Lead provider",color:"#d92228",emoji:"🔑"}];
function mkC(n,e,p1,p1t,p2,p2t,ty,st,sr,gr,sc,no,cr,lc,ad,ci,sta,zp,co,ti,bd,tg){return{id:uid(),name:n,email:e,phone1:p1,phone1Type:p1t,phone2:p2,phone2Type:p2t,types:ty,status:st,source:sr,groups:gr,score:sc,notes:no,created:cr,lastContact:lc,address:ad||"",city:ci||"",state:sta||"",zip:zp||"",country:"United States",company:co||"",title:ti||"",birthday:bd||"",tags:tg||[],displayAs:"individual"};}
const IC=[mkC("Sarah Mitchell","sarah@example.com","(555) 123-4567","mobile","(555) 123-9999","office",["Buyer"],"Hot","Zillow",["VIP Clients"],92,"Looking for 3BR downtown","2026-01-15","2026-03-15","450 Park Ave","New York","New York","10022","Mitchell Corp","VP Marketing","1985-06-12",["Hot Lead","Priority"]),mkC("James Rodriguez","james.r@example.com","(555) 234-5678","mobile","","office",["Seller"],"Warm","Referral",["Spring Sellers"],55,"Selling 4BR colonial","2026-02-01","2026-03-10","120 Oak St","Austin","Texas","78701","","","1978-11-03",["Follow Up"]),mkC("Emily Chen","emily.c@example.com","(555) 345-6789","mobile","(555) 345-0001","office",["Buyer"],"Hot","Website",["First-Time Buyers"],88,"Interested in condos","2026-02-10","2026-03-16","","San Francisco","California","","Chen Design","Designer","1992-03-22",["Hot Lead"]),mkC("Michael Brooks","mbrooks@example.com","(555) 456-7890","office","(555) 456-0002","mobile",["Buyer","Landlord"],"Cold","LinkedIn",["Investors"],20,"Multi-family","2025-11-20","2026-01-05","789 Elm Dr","Chicago","Illinois","60601","Brooks Holdings","CEO","1970-08-15",["Nurture"]),mkC("Lisa Thompson","lisa.t@example.com","(555) 567-8901","mobile","","office",["Buyer"],"New","Open House",[],50,"Suburban home","2026-03-01","2026-03-14",[]),mkC("David Park","dpark@example.com","(555) 678-9012","mobile","(555) 678-0003","office",["Seller"],"Hot","Referral",["VIP Clients"],85,"Luxury listing","2026-02-20","2026-03-17","1200 Sunset Blvd","Los Angeles","California","90028","Park Ventures","Managing Partner","1982-01-30",["Hot Lead","Referral Source"]),mkC("Angela Rivera","a.rivera@example.com","(555) 711-2233","mobile","(555) 711-4400","office",["Buyer"],"Warm","Realtor.com",["First-Time Buyers"],55,"Townhome","2026-01-28","2026-03-12","842 Coral Way","Miami","Florida","33145","Rivera Education Group","Teacher","1990-07-18",["Follow Up"]),mkC("Robert Kim","rkim@example.com","(555) 822-3344","office","(555) 822-0004","mobile",["Seller"],"New","Cold Call",["Spring Sellers"],45,"Inherited property","2026-03-05","2026-03-15",[]),mkC("Natasha Volkov","n.volkov@example.com","(555) 933-4455","mobile","","office",["Buyer"],"Hot","Social Media",["Relocation"],90,"Relocating","2026-02-14","2026-03-18","","","","","Volkov Media","Director","1988-12-05",["Urgent","Hot Lead"]),mkC("William Carter","wcarter@example.com","(555) 044-5566","mobile","","office",["Buyer"],"Cold","Open House",["Investors"],12,"Browsing","2025-10-15","2025-12-20",[]),mkC("Priya Sharma","priya.s@example.com","(555) 155-6677","mobile","","office",["Buyer"],"Warm","Website",["First-Time Buyers"],60,"2BR condo","2026-02-22","2026-03-11","","","","","","Software Engineer","1994-09-08",["Nurture"]),mkC("Marcus Johnson","m.johnson@example.com","(555) 266-7788","mobile","(555) 266-0005","office",["Seller","Landlord"],"Hot","Referral",["VIP Clients","Investors"],95,"Luxury portfolio","2026-01-10","2026-03-17","350 5th Ave","New York","New York","10118","Johnson Capital","Founder","1968-04-20",["Priority","Referral Source"]),mkC("Catherine O'Brien","cobrien@example.com","(555) 377-8899","mobile","","office",["Renter"],"Warm","Zillow",[],40,"1BR rental","2026-03-08","2026-03-16","","Boston","Massachusetts","","","Nurse","",[]),mkC("Derek Washington","d.wash@example.com","(555) 488-9900","mobile","","office",["Buyer"],"New","LinkedIn",["Relocation"],50,"Transfer","2026-03-10","2026-03-14",["Follow Up"]),mkC("Hannah Lee","hannah.l@example.com","(555) 599-0011","office","(555) 599-0006","mobile",["Seller"],"Warm","Social Media",["Spring Sellers"],52,"Downsizing","2026-02-05","2026-03-09","88 Maple Ct","Portland","Oregon","97201","","Retired","1955-10-30",[]),mkC("Omar Hassan","o.hassan@example.com","(555) 600-1122","mobile","","office",["Buyer","Landlord"],"Hot","Referral",["Investors"],87,"6+ units","2026-01-22","2026-03-18","","Houston","Texas","","Hassan Group","Investor","1975-06-01",["Hot Lead","Priority"]),mkC("Stephanie Moore","s.moore@example.com","(555) 711-2234","mobile","","office",["Buyer"],"Cold","Open House",[],18,"Early stage","2025-12-01","2026-02-10",[]),mkC("Kevin Nguyen","k.nguyen@example.com","(555) 822-3345","mobile","(555) 822-0007","office",["Landlord"],"Warm","Realtor.com",["Investors"],62,"3 rentals","2026-02-18","2026-03-13","","San Jose","California","","","Dentist","1980-03-15",["Nurture"]),mkC("Rachel Foster","r.foster@example.com","(555) 933-4456","mobile","","office",["Buyer"],"New","Website",["First-Time Buyers"],48,"Pre-approval","2026-03-12","2026-03-16",["Follow Up"]),mkC("Thomas Bennett","t.bennett@example.com","(555) 044-5567","office","(555) 044-0008","mobile",["Seller"],"Warm","Cold Call",[],44,"Vacation home","2026-02-25","2026-03-08","44 Beach Rd","Naples","Florida","34102","","Attorney","1965-07-04",[]),mkC("Diana Cruz","d.cruz@example.com","(555) 100-2001","mobile","","office",["Buyer"],"Warm","Zillow",["First-Time Buyers"],58,"Looking for starter home","2026-03-02","2026-03-20","","Denver","Colorado","","","Accountant","1991-04-10",["Follow Up"]),mkC("Frank Moretti","f.moretti@example.com","(555) 100-2002","mobile","(555) 100-2012","office",["Seller"],"Hot","Referral",["VIP Clients"],82,"Selling duplex","2026-01-18","2026-03-19","77 Beacon St","Boston","Massachusetts","02108","Moretti Law","Partner","1972-09-22",["Hot Lead"]),mkC("Grace Tanaka","g.tanaka@example.com","(555) 100-2003","mobile","","office",["Buyer"],"New","Website",[],46,"Condo search","2026-03-15","2026-03-21","","Seattle","Washington","","Tanaka Design","Architect","1989-01-17",[]),mkC("Ivan Petrov","i.petrov@example.com","(555) 100-2004","office","","mobile",["Buyer","Landlord"],"Hot","LinkedIn",["Investors"],89,"Commercial portfolio","2026-02-08","2026-03-22","","Atlanta","Georgia","","Petrov Capital","Managing Dir","1974-11-28",["Priority","Hot Lead"]),mkC("Julia Santos","j.santos@example.com","(555) 100-2005","mobile","","office",["Renter"],"Warm","Open House",[],42,"2BR apartment","2026-03-06","2026-03-18","","Austin","Texas","","","Marketing Mgr","1993-08-05",["Nurture"]),mkC("Kyle Henderson","k.henderson@example.com","(555) 100-2006","mobile","(555) 100-2016","office",["Seller"],"Cold","Cold Call",["Spring Sellers"],22,"Estate sale","2025-11-10","2026-01-15","200 Pine St","Charlotte","North Carolina","28202","","","1960-02-14",[]),mkC("Lauren Mitchell","l.mitchell@example.com","(555) 100-2007","mobile","","office",["Buyer"],"New","Social Media",["Relocation"],51,"Relocating from LA","2026-03-11","2026-03-20","","Phoenix","Arizona","","","Product Mgr","1987-05-30",["Follow Up"]),mkC("Nathan Cooper","n.cooper@example.com","(555) 100-2008","mobile","","office",["Buyer"],"Warm","Realtor.com",["First-Time Buyers"],56,"Townhouse preferred","2026-02-28","2026-03-17","","Minneapolis","Minnesota","","Cooper Tech","Engineer","1990-12-08",["Nurture"]),mkC("Olivia Grant","o.grant@example.com","(555) 100-2009","mobile","(555) 100-2019","office",["Seller","Landlord"],"Hot","Referral",["VIP Clients","Investors"],91,"Luxury rentals","2026-01-25","2026-03-21","500 Lake Shore Dr","Chicago","Illinois","60611","Grant Properties","Owner","1976-07-19",["Hot Lead","Referral Source"]),mkC("Patrick Dunn","p.dunn@example.com","(555) 100-2010","office","","mobile",["Buyer"],"Cold","Website",[],15,"Just browsing","2025-09-20","2025-11-30","","Tampa","Florida","","","Freelancer","1995-03-25",[]),mkC("Rosa Herrera","r.herrera@example.com","(555) 100-2011","mobile","","office",["Buyer"],"Warm","Zillow",["Relocation"],59,"Moving for work","2026-02-15","2026-03-14","","Dallas","Texas","","Herrera Corp","VP Sales","1983-10-12",["Follow Up"]),mkC("Samuel Wright","s.wright@example.com","(555) 100-2012","mobile","(555) 100-2022","office",["Seller"],"New","Open House",[],47,"First time seller","2026-03-14","2026-03-22","150 Elm Ave","Nashville","Tennessee","37201","","Teacher","1979-06-18",[]),mkC("Tina Patel","t.patel@example.com","(555) 100-2013","mobile","","office",["Buyer"],"Hot","Website",["First-Time Buyers"],86,"Ready to close","2026-02-12","2026-03-23","","San Diego","California","","Patel Med","Physician","1986-08-22",["Hot Lead","Urgent"]),mkC("Victor Chang","v.chang@example.com","(555) 100-2014","mobile","","office",["Landlord"],"Warm","LinkedIn",["Investors"],65,"Multi-unit expansion","2026-02-20","2026-03-19","","Portland","Oregon","","Chang Holdings","CEO","1971-01-09",["Priority"]),mkC("Wendy Blake","w.blake@example.com","(555) 100-2015","mobile","","office",["Buyer"],"New","Referral",[],49,"Suburban family home","2026-03-18","2026-03-24","","Raleigh","North Carolina","","","Consultant","1988-04-02",["Follow Up"])];
// Seed Angela Rivera with two people
(function(){const ar=IC.find(c=>c.name==="Angela Rivera");if(ar){ar.displayAs="company";ar.people=[{id:uid(),name:"Angela Rivera",company:"Rivera Education Group",title:"Teacher",birthday:"1990-07-18",phone1:"(555) 711-2233",phone1Type:"mobile",phone2:"(555) 711-4400",phone2Type:"office",email:"a.rivera@example.com",website:"",address:"842 Coral Way",city:"Miami",state:"Florida",zip:"33145",country:"United States",role:"Primary"},{id:uid(),name:"Marco Rivera",company:"Rivera Construction LLC",title:"General Contractor",birthday:"1988-03-24",phone1:"(555) 711-5566",phone1Type:"mobile",phone2:"(555) 711-5500",phone2Type:"office",email:"m.rivera@example.com",website:"",address:"842 Coral Way",city:"Miami",state:"Florida",zip:"33145",country:"United States",role:"Spouse"},{id:uid(),name:"Sofia Rivera",company:"Rivera Education Group",title:"Administrator",birthday:"1995-02-10",phone1:"(555) 711-7788",phone1Type:"mobile",phone2:"",phone2Type:"office",email:"sofia.r@example.com",website:"",address:"842 Coral Way",city:"Miami",state:"Florida",zip:"33145",country:"United States",role:"Family Member"},{id:uid(),name:"Carlos Rivera",company:"Rivera Construction LLC",title:"Project Manager",birthday:"1986-11-05",phone1:"(555) 711-9900",phone1Type:"office",phone2:"",phone2Type:"mobile",email:"carlos.r@example.com",website:"",address:"842 Coral Way",city:"Miami",state:"Florida",zip:"33145",country:"United States",role:"Family Member"}];}})();
// Seed Gabriels team as multi-person contact
(function(){const gt=mkC("Tom Morgan","tmorgan@gabriels.net","","mobile","","office",[],"Warm","Referral",["VIP Clients"],75,"Testing email sync","2026-04-01","2026-04-15","","New York","New York","","","","",["Priority"]);gt.people=[{id:uid(),name:"Tom Morgan",company:"",title:"",birthday:"",phone1:"",phone1Type:"mobile",phone2:"",phone2Type:"office",email:"tmorgan@gabriels.net",website:"",address:"",city:"New York",state:"New York",zip:"",country:"United States",role:"Primary"},{id:uid(),name:"Matt Baren",company:"",title:"",birthday:"",phone1:"",phone1Type:"mobile",phone2:"",phone2Type:"office",email:"mbaren@gabriels.net",website:"",address:"",city:"New York",state:"New York",zip:"",country:"United States",role:"Friend"},{id:uid(),name:"Tan Chan",company:"",title:"",birthday:"",phone1:"",phone1Type:"mobile",phone2:"",phone2Type:"office",email:"tchan@gabriels.net",website:"",address:"",city:"New York",state:"New York",zip:"",country:"United States",role:"Friend"}];IC.unshift(gt);})();
const IG=["VIP Clients","First-Time Buyers","Investors","Spring Sellers","Relocation","Luxury Buyers","Pre-Foreclosure","Cash Buyers","Commercial","Downsizers","Veterans","International"];
const IT=["Hot Lead","Follow Up","Nurture","Urgent","Priority","Referral Source","Open House Lead","Newsletter","Social Media","Past Client","Do Not Call","Spanish Speaking"];

// ── Activities ──────────────────────────────────────────────
// Map a sub-type to activity lifecycle status.
// planned = future/expected; completed = occurred; cancelled = explicitly cancelled.
function deriveActivityStatus(sub){if(sub==="Scheduled"||sub==="New")return"planned";if(sub==="Cancelled")return"cancelled";return"completed";}
function seedActivities(contacts){const acts={};contacts.forEach((c,idx)=>{if(c.email==="tmorgan@gabriels.net"){acts[c.id]=[
{id:uid(),cid:c.id,n:"Michael Gabriel",d:"2026-04-14",dt:"2026-04-14T10:30:00",t:"Call",sub:"Connected",l:"",m:"Discussed Q2 marketing budget and upcoming campaign launch."},
{id:uid(),cid:c.id,n:"Tom Morgan",d:"2026-04-13",dt:"2026-04-13T14:15:00",t:"Call",sub:"Voicemail",l:"",m:"Left voicemail about scheduled meeting follow-up."},
{id:uid(),cid:c.id,n:"Michael Gabriel",d:"2026-04-12",dt:"2026-04-12T11:00:00",t:"Meeting",sub:"Attended",l:"",m:"Strategy meeting at 44 East 74th St — reviewed listing performance."},
{id:uid(),cid:c.id,n:"Matt Baren",d:"2026-04-11",dt:"2026-04-11T09:45:00",t:"Call",sub:"Connected",l:"",m:"Spoke with Matt about product demo scheduling."},
{id:uid(),cid:c.id,n:"Michael Gabriel",d:"2026-04-10",dt:"2026-04-10T16:20:00",t:"Tour",sub:"Toured",l:"250 Collins Ave 25C",m:"Walked the unit with Tom — very interested in the layout."},
{id:uid(),cid:c.id,n:"Michael Gabriel",d:"2026-04-09",dt:"2026-04-09T08:30:00",t:"Text",sub:"Sent",l:"",m:"Reminder: meeting tomorrow at 11am."},
{id:uid(),cid:c.id,n:"Tan Chan",d:"2026-04-08",dt:"2026-04-08T13:00:00",t:"Meeting",sub:"Attended",l:"",m:"Tan joined the call to discuss tech integration for the portal."},
{id:uid(),cid:c.id,n:"Michael Gabriel",d:"2026-04-07",dt:"2026-04-07T15:45:00",t:"Task",sub:"Completed",l:"",m:"Prepared comparison report for Tom's review."},
{id:uid(),cid:c.id,n:"Tom Morgan",d:"2026-04-05",dt:"2026-04-05T10:10:00",t:"Text",sub:"Received",l:"",m:"Got it, thanks! Will review and get back to you Monday."},
{id:uid(),cid:c.id,n:"Michael Gabriel",d:"2026-04-03",dt:"2026-04-03T11:30:00",t:"Call",sub:"No Answer",l:"",m:"Tried calling Tom — no answer, will follow up."}
];return;}const cActs=[];const base=new Date(c.lastContact||"2026-03-15");const seed=c.id.split("").reduce((a,ch)=>a+ch.charCodeAt(0),0);const rng=i=>((seed*7+i*13)%97)/97;const lp=["250 Collins Ave 25C","1200 Ocean Dr 10A","100 South Pointe Dr 30A","50 Alton Rd 35B","150 Brickell Ave 32D","88 Park Row 15F","320 Riverside Blvd 22A","475 West End Ave 8C","1500 Wilshire Blvd 18D","200 Central Park S 40B"];const forced=ACT_TYPE_SEED[idx];if(forced){const subMap={Email:"Sent",Call:"Connected",Tour:"Toured",Meeting:"Attended",Text:"Sent",Task:"Completed"};cActs.push({id:uid(),cid:c.id,n:"Michael Gabriel",d:new Date(base.getTime()-1*86400000).toISOString().slice(0,10),t:forced,sub:subMap[forced],l:forced==="Tour"?lp[0]:"",m:forced+" activity logged."});}else{cActs.push({id:uid(),cid:c.id,n:"Michael Gabriel",d:new Date(base.getTime()-1*86400000).toISOString().slice(0,10),t:"Email",sub:"Sent",l:lp[Math.floor(rng(1)*lp.length)],m:"Sent listing details."});}cActs.push({id:uid(),cid:c.id,n:c.name,d:new Date(base.getTime()-2*86400000).toISOString().slice(0,10),t:"Email",sub:"Received",l:"",m:"Thanks! I'd love to schedule a viewing."});cActs.push({id:uid(),cid:c.id,n:"Michael Gabriel",d:new Date(base.getTime()-3*86400000).toISOString().slice(0,10),t:"Call",sub:"Connected",l:lp[Math.floor(rng(3)*lp.length)],m:"Discussed financing options."});cActs.push({id:uid(),cid:c.id,n:"Michael Gabriel",d:new Date(base.getTime()-7*86400000).toISOString().slice(0,10),t:"Tour",sub:"Toured",l:lp[Math.floor(rng(7)*lp.length)],m:"Client toured the property."});cActs.push({id:uid(),cid:c.id,n:"Michael Gabriel",d:new Date(base.getTime()-10*86400000).toISOString().slice(0,10),t:"Meeting",sub:"Attended",l:"",m:"In-person strategy meeting."});cActs.push({id:uid(),cid:c.id,n:"Michael Gabriel",d:new Date(base.getTime()-1.5*86400000).toISOString().slice(0,10),t:"Text",sub:"Sent",l:"",m:"Just listed! New 3BR in your area."});cActs.push({id:uid(),cid:c.id,n:"Michael Gabriel",d:new Date(base.getTime()-2*86400000).toISOString().slice(0,10),t:"Task",sub:"Completed",l:"",m:"Sent pre-approval checklist."});
cActs.push({id:uid(),cid:c.id,n:"Michael Gabriel",d:new Date(base.getTime()-12*86400000).toISOString().slice(0,10),t:"Call",sub:"Voicemail",l:"",m:"Left voicemail about open house."});
cActs.push({id:uid(),cid:c.id,n:c.name,d:new Date(base.getTime()-14*86400000).toISOString().slice(0,10),t:"Email",sub:"Received",l:"",m:"Can you send me the HOA docs?"});
cActs.push({id:uid(),cid:c.id,n:"Michael Gabriel",d:new Date(base.getTime()-15*86400000).toISOString().slice(0,10),t:"Email",sub:"Sent",l:lp[Math.floor(rng(15)*lp.length)],m:"Attached HOA documents and bylaws."});
cActs.push({id:uid(),cid:c.id,n:"Michael Gabriel",d:new Date(base.getTime()-18*86400000).toISOString().slice(0,10),t:"Tour",sub:"Scheduled",l:lp[Math.floor(rng(18)*lp.length)],m:"Scheduled showing for Saturday."});
cActs.push({id:uid(),cid:c.id,n:"Michael Gabriel",d:new Date(base.getTime()-20*86400000).toISOString().slice(0,10),t:"Text",sub:"Received",l:"",m:"Thanks for the info!"});
cActs.push({id:uid(),cid:c.id,n:"Michael Gabriel",d:new Date(base.getTime()-22*86400000).toISOString().slice(0,10),t:"Meeting",sub:"Scheduled",l:"",m:"Buyer consultation scheduled."});
cActs.push({id:uid(),cid:c.id,n:"Michael Gabriel",d:new Date(base.getTime()-25*86400000).toISOString().slice(0,10),t:"Call",sub:"Connected",l:lp[Math.floor(rng(25)*lp.length)],m:"Reviewed comparable sales in the area."});
cActs.push({id:uid(),cid:c.id,n:c.name,d:new Date(base.getTime()-28*86400000).toISOString().slice(0,10),t:"Email",sub:"Received",l:"",m:"We're also interested in rentals."});
cActs.push({id:uid(),cid:c.id,n:"Michael Gabriel",d:new Date(base.getTime()-30*86400000).toISOString().slice(0,10),t:"Task",sub:"New",l:"",m:"Follow up on mortgage pre-approval."});
cActs.push({id:uid(),cid:c.id,n:"Michael Gabriel",d:new Date(base.getTime()-33*86400000).toISOString().slice(0,10),t:"Text",sub:"Sent",l:"",m:"New price reduction on 250 Collins!"});
cActs.push({id:uid(),cid:c.id,n:"Michael Gabriel",d:new Date(base.getTime()-35*86400000).toISOString().slice(0,10),t:"Call",sub:"Connected",l:"",m:"Initial discovery call."});
cActs.push({id:uid(),cid:c.id,n:"Michael Gabriel",d:new Date(base.getTime()-37*86400000).toISOString().slice(0,10),t:"Email",sub:"Sent",l:lp[Math.floor(rng(37)*lp.length)],m:"Market update report attached."});
cActs.push({id:uid(),cid:c.id,n:c.name,d:new Date(base.getTime()-39*86400000).toISOString().slice(0,10),t:"Email",sub:"Received",l:"",m:"What about the 2BR on Ocean Dr?"});
cActs.push({id:uid(),cid:c.id,n:"Michael Gabriel",d:new Date(base.getTime()-40*86400000).toISOString().slice(0,10),t:"Call",sub:"Voicemail",l:"",m:"Follow up on showing request."});
cActs.push({id:uid(),cid:c.id,n:"Michael Gabriel",d:new Date(base.getTime()-42*86400000).toISOString().slice(0,10),t:"Tour",sub:"Toured",l:lp[Math.floor(rng(42)*lp.length)],m:"Second showing — client very interested."});
cActs.push({id:uid(),cid:c.id,n:"Michael Gabriel",d:new Date(base.getTime()-44*86400000).toISOString().slice(0,10),t:"Text",sub:"Sent",l:"",m:"Open house this weekend at 250 Collins."});
cActs.push({id:uid(),cid:c.id,n:"Michael Gabriel",d:new Date(base.getTime()-46*86400000).toISOString().slice(0,10),t:"Task",sub:"Completed",l:"",m:"Updated CMA report."});
cActs.push({id:uid(),cid:c.id,n:c.name,d:new Date(base.getTime()-48*86400000).toISOString().slice(0,10),t:"Text",sub:"Received",l:"",m:"Can we see that place Saturday?"});
cActs.push({id:uid(),cid:c.id,n:"Michael Gabriel",d:new Date(base.getTime()-50*86400000).toISOString().slice(0,10),t:"Meeting",sub:"Attended",l:"",m:"Review of financing options with lender."});
cActs.push({id:uid(),cid:c.id,n:"Michael Gabriel",d:new Date(base.getTime()-52*86400000).toISOString().slice(0,10),t:"Call",sub:"Connected",l:lp[Math.floor(rng(52)*lp.length)],m:"Discussed offer strategy."});
cActs.push({id:uid(),cid:c.id,n:"Michael Gabriel",d:new Date(base.getTime()-54*86400000).toISOString().slice(0,10),t:"Email",sub:"Sent",l:lp[Math.floor(rng(54)*lp.length)],m:"Sent comp analysis for neighborhood."});
cActs.push({id:uid(),cid:c.id,n:c.name,d:new Date(base.getTime()-56*86400000).toISOString().slice(0,10),t:"Email",sub:"Received",l:"",m:"Budget increased to $500K."});
cActs.push({id:uid(),cid:c.id,n:"Michael Gabriel",d:new Date(base.getTime()-58*86400000).toISOString().slice(0,10),t:"Tour",sub:"Scheduled",l:lp[Math.floor(rng(58)*lp.length)],m:"Booked private showing."});
cActs.push({id:uid(),cid:c.id,n:"Michael Gabriel",d:new Date(base.getTime()-60*86400000).toISOString().slice(0,10),t:"Text",sub:"Sent",l:"",m:"New listing alert — matches your criteria."});
cActs.push({id:uid(),cid:c.id,n:"Michael Gabriel",d:new Date(base.getTime()-62*86400000).toISOString().slice(0,10),t:"Task",sub:"New",l:"",m:"Schedule home inspection."});
cActs.push({id:uid(),cid:c.id,n:"Michael Gabriel",d:new Date(base.getTime()-64*86400000).toISOString().slice(0,10),t:"Call",sub:"Connected",l:"",m:"Weekly check-in call."});
cActs.push({id:uid(),cid:c.id,n:c.name,d:new Date(base.getTime()-66*86400000).toISOString().slice(0,10),t:"Text",sub:"Received",l:"",m:"Got the docs, reviewing tonight."});
cActs.push({id:uid(),cid:c.id,n:"Michael Gabriel",d:new Date(base.getTime()-68*86400000).toISOString().slice(0,10),t:"Email",sub:"Sent",l:"",m:"School district info for the area."});
cActs.push({id:uid(),cid:c.id,n:"Michael Gabriel",d:new Date(base.getTime()-70*86400000).toISOString().slice(0,10),t:"Meeting",sub:"Scheduled",l:"",m:"Set up intro with mortgage broker."});
cActs.push({id:uid(),cid:c.id,n:"Michael Gabriel",d:new Date(base.getTime()-72*86400000).toISOString().slice(0,10),t:"Tour",sub:"Toured",l:lp[Math.floor(rng(72)*lp.length)],m:"Toured 3BR — too small."});
cActs.push({id:uid(),cid:c.id,n:"Michael Gabriel",d:new Date(base.getTime()-74*86400000).toISOString().slice(0,10),t:"Call",sub:"Voicemail",l:"",m:"Left message about price drop."});
cActs.push({id:uid(),cid:c.id,n:c.name,d:new Date(base.getTime()-76*86400000).toISOString().slice(0,10),t:"Email",sub:"Received",l:"",m:"Any pet-friendly buildings?"});
cActs.push({id:uid(),cid:c.id,n:"Michael Gabriel",d:new Date(base.getTime()-78*86400000).toISOString().slice(0,10),t:"Email",sub:"Sent",l:"",m:"Pet-friendly options list attached."});
cActs.push({id:uid(),cid:c.id,n:"Michael Gabriel",d:new Date(base.getTime()-80*86400000).toISOString().slice(0,10),t:"Text",sub:"Sent",l:"",m:"Price reduced on Ocean Dr unit!"});
cActs.push({id:uid(),cid:c.id,n:"Michael Gabriel",d:new Date(base.getTime()-82*86400000).toISOString().slice(0,10),t:"Task",sub:"Completed",l:"",m:"Verified pre-approval letter."});
cActs.push({id:uid(),cid:c.id,n:"Michael Gabriel",d:new Date(base.getTime()-84*86400000).toISOString().slice(0,10),t:"Call",sub:"Connected",l:lp[Math.floor(rng(84)*lp.length)],m:"Went over new listings together."});
cActs.push({id:uid(),cid:c.id,n:c.name,d:new Date(base.getTime()-86*86400000).toISOString().slice(0,10),t:"Text",sub:"Received",l:"",m:"We love the Coral Way area."});
cActs.push({id:uid(),cid:c.id,n:"Michael Gabriel",d:new Date(base.getTime()-88*86400000).toISOString().slice(0,10),t:"Meeting",sub:"Attended",l:"",m:"Neighborhood walkthrough."});
cActs.push({id:uid(),cid:c.id,n:"Michael Gabriel",d:new Date(base.getTime()-90*86400000).toISOString().slice(0,10),t:"Email",sub:"Sent",l:lp[Math.floor(rng(90)*lp.length)],m:"Welcome packet and buyer guide."});
cActs.push({id:uid(),cid:c.id,n:"Michael Gabriel",d:new Date(base.getTime()-92*86400000).toISOString().slice(0,10),t:"Call",sub:"Connected",l:"",m:"Introductory call."});
cActs.push({id:uid(),cid:c.id,n:"Michael Gabriel",d:new Date(base.getTime()-94*86400000).toISOString().slice(0,10),t:"Task",sub:"New",l:"",m:"Add to drip campaign."});
cActs.push({id:uid(),cid:c.id,n:c.name,d:new Date(base.getTime()-96*86400000).toISOString().slice(0,10),t:"Email",sub:"Received",l:"",m:"Interested in learning more."});
cActs.push({id:uid(),cid:c.id,n:"Michael Gabriel",d:new Date(base.getTime()-98*86400000).toISOString().slice(0,10),t:"Email",sub:"Sent",l:"",m:"Initial outreach email."});
cActs.sort((a,b)=>b.d.localeCompare(a.d));acts[c.id]=cActs;});
// Normalize: backfill personId (null = group-level) and status (derived from sub).
Object.keys(acts).forEach(cid=>{acts[cid]=acts[cid].map(a=>({personId:null,status:deriveActivityStatus(a.sub),...a}));});
// Migrate listings (l) -> subject for non-Tour activities; ensure every email + voicemail/no-answer call has a subject; add sample subjects for others.
const EMAIL_SUBJ_OUT=["Listing details for 250 Collins Ave","Updated comp report","Q2 market overview","Pre-approval letter request","HOA documents attached","Pet-friendly building options","Open house this Saturday","School district summary","New listing alert — matches your criteria","Welcome packet & buyer guide","Following up on yesterday's call","Price reduction notice","Your buyer consultation","Comp analysis for the neighborhood","Tour confirmation — Saturday 11am"];
const EMAIL_SUBJ_IN=["Re: Listing details","Thanks — quick question","Re: Saturday showing","Re: HOA docs","Pet-friendly buildings?","Re: Open house","Following up","Re: Pre-approval","Budget update","Re: Comparable sales","Got it — reviewing","Question about Coral Way","Re: Welcome packet","Re: New listing alert","Re: Market update"];
const MEETING_SUBJ=["Buyer consultation","Listing strategy review","Lender introduction","Neighborhood walkthrough","Offer strategy session","Quarterly check-in","Closing prep","Listing presentation"];
const TEXT_SUBJ=["Quick reminder","Open house this weekend","Price drop alert","New listing match","Saturday showing confirmation","Following up","Drop-off notice","Pre-approval status"];
const CALL_CONN_SUBJ=["Discussed financing options","Reviewed comparable sales","Weekly check-in","Initial discovery call","Discussed offer strategy","Walked through new listings","Reviewed loan pre-approval","Q2 marketing budget review","Talked through neighborhood options","Closing logistics call"];
const TASK_SUBJ=["Follow up on pre-approval","Update CMA report","Schedule home inspection","Add to drip campaign","Verify pre-approval letter","Send welcome packet","Confirm Saturday showing"];
Object.keys(acts).forEach(cid=>{const seed=cid.split("").reduce((a,ch)=>a+ch.charCodeAt(0),0);acts[cid]=acts[cid].map((a,i)=>{const o={...a};const pick=arr=>arr[(seed+i)%arr.length];if(!o.dt&&o.d){const hh=8+((seed+i*3)%10);const mm=[0,15,30,45][(seed+i)%4];o.dt=o.d+"T"+String(hh).padStart(2,"0")+":"+String(mm).padStart(2,"0")+":00";}if(o.t!=="Tour"){const carryL=o.l&&!o.subject&&!(o.t==="Call"&&o.sub==="Connected");if(carryL)o.subject=o.l;o.l="";}if(!o.subject){if(o.t==="Email"){o.subject=pick(o.sub==="Received"?EMAIL_SUBJ_IN:EMAIL_SUBJ_OUT);}else if(o.t==="Call"&&(o.sub==="Voicemail"||o.sub==="No Answer"||o.sub==="Left Message")){o.subject="Left Message";}else if(o.t==="Call"&&o.sub==="Connected"){o.subject=pick(CALL_CONN_SUBJ);}else if(o.t==="Meeting"){o.subject=pick(MEETING_SUBJ);}else if(o.t==="Text"){o.subject=pick(TEXT_SUBJ);}else if(o.t==="Task"){o.subject=pick(TASK_SUBJ);}}return o;});});
return acts;}
function getLastAction(cid,activities){const ca=activities[cid];if(!ca||!ca.length)return null;return[...ca].filter(a=>a.status!=="planned").sort((a,b)=>{const at=a.dt||a.d||"";const bt=b.dt||b.d||"";return bt.localeCompare(at);})[0]||null;}

// ── Listings seed data ──────────────────────────────────────
const PFLIO_CFG={"Interested":{c:"#f59e0b",bg:"#fef3c7"},"Go Tour":{c:"#22c55e",bg:"#dcfce7"},"Suggested":{c:"#f97316",bg:"#ffedd5"},"Toured":{c:"#8b5cf6",bg:"#ede9fe"},"Contracted":{c:"#3b82f6",bg:"#dbeafe"}};
const LST_STAT_CLR={Listed:"#22c55e",Contract:"#f59e0b",Reduced:"#ef4444",Increased:"#3b82f6",Pending:"#8b5cf6",Sold:"#64748b"};
const LST_THUMB_BGCLR=["#c7d2fe","#bbf7d0","#fde68a","#fecaca","#e9d5ff","#bfdbfe","#fed7aa","#d1fae5","#ddd6fe","#fbcfe8"];
// Listing ids are STABLE across page reloads (derived from address+city)
// so Portfolio API rows stored under those ids continue to match after a
// refresh. Without this, every reload regenerates ids and previously-saved
// listings appear as orphans in the Portfolio tab. When the real listings
// backend (ElasticSearch / MLS) ships, those ids will come from there.
//
// ── Listing photos ─────────────────────────────────────────────────
// Demo photo pool — curated Pexels real-estate IDs that already render on
// the simulated public website (website/affinity_listing.html). Each
// listing is assigned 8 photos via a deterministic offset so listings
// don't all share an identical photo set, but the same listing ALWAYS
// gets the same photos across reloads (offset is derived from the
// listing's index in LISTING_DATA, set inside mkL via a closure).
//
// In production the photos array will come from MLS / a real listings
// service — this seed is just enough to demo Social Marketing's
// auto-photo-grab behaviour.
//
// IMPORTANT — every URL here must be a HOME / property photo, not an
// agent / person photo. Agent imagery comes from the agents table and
// is rendered separately on the social post end card. Earlier the
// pool included three thumbnail-sized URLs from the website that
// turned out to be person photos; those are removed.
const PEXELS_LISTING_PHOTOS=[
  "https://images.pexels.com/photos/1396122/pexels-photo-1396122.jpeg?auto=compress&cs=tinysrgb&w=1600",
  "https://images.pexels.com/photos/2089696/pexels-photo-2089696.jpeg?auto=compress&cs=tinysrgb&w=1600",
  "https://images.pexels.com/photos/1396132/pexels-photo-1396132.jpeg?auto=compress&cs=tinysrgb&w=1600",
  "https://images.pexels.com/photos/261102/pexels-photo-261102.jpeg?auto=compress&cs=tinysrgb&w=1600",
  "https://images.pexels.com/photos/1438832/pexels-photo-1438832.jpeg?auto=compress&cs=tinysrgb&w=1600",
  "https://images.pexels.com/photos/2724749/pexels-photo-2724749.jpeg?auto=compress&cs=tinysrgb&w=1600",
  "https://images.pexels.com/photos/2102587/pexels-photo-2102587.jpeg?auto=compress&cs=tinysrgb&w=1600",
  // Pool expanded to 10 so Social Marketing previews can exercise all
  // 8 Ken Burns patterns (P1-P8) plus a couple of repeats for testing
  // continuity across pattern wraparound.
  "https://images.pexels.com/photos/1029599/pexels-photo-1029599.jpeg?auto=compress&cs=tinysrgb&w=1600",
  "https://images.pexels.com/photos/259588/pexels-photo-259588.jpeg?auto=compress&cs=tinysrgb&w=1600",
  "https://images.pexels.com/photos/2360673/pexels-photo-2360673.jpeg?auto=compress&cs=tinysrgb&w=1600",
];
let _mkLCounter=0;
function mkL(addr,city,price,beds,baths,sqft,type,status,pflio,laIc,laDt,laAct){
  const idx=_mkLCounter++;
  // Take 10 photos starting at a per-listing offset, wrapping around
  // the pool. Each listing gets a different rotation so two adjacent
  // listings don't show identical first photos. (10 photos = full
  // pool; every listing shows every home photo in a unique order.)
  const photoCount=10;
  const photos=[];
  for(let i=0;i<photoCount;i++){
    photos.push(PEXELS_LISTING_PHOTOS[(idx+i)%PEXELS_LISTING_PHOTOS.length]);
  }
  return{id:stableUid(addr+"|"+city),addr,city,price,beds,baths,sqft,type,status,pflio:pflio||"",laIc:laIc||"",laDt:laDt||"",laAct:laAct||"",photos};
}
const LISTING_DATA=[mkL("16075 Tuscany Estates Drive","New York, NY",4180000,2,3,1200,"Condominium","Listed","Interested","Mobile","05-15-24","Connected"),mkL("63-24 254th St","New York, NY",1575000,3,2,1800,"Single Family","Increased","Go Tour","Mail","05-15-24","Received"),mkL("159 Jennings Rd","New York, NY",5950000,5,2,1796,"Single Family","Contract","Suggested","Mail","05-15-24","Sent"),mkL("9 Windy Hill Ln","New York, NY",818000,2,2,1796,"Condominium","Reduced","Interested","Video","05-15-24","Attended"),mkL("3030 Suncrest Dr, 412","New York, NY",319900,1,2,1800,"Single Family","Increased","","Globe","05-15-24","Inquiry"),mkL("1261 Ribolla Drive","New York, NY",700000,0,0,1200,"Condominium","Reduced","Toured","Home","05-15-24","Toured"),mkL("1431 N Beverly Glen","New York, NY",6280000,4,6,1800,"Condominium","Reduced","Interested","Send","05-15-24","Suggested"),mkL("15 Sydney St","New York, NY",3290000,3,1,1200,"Condominium","Listed","","","",""),mkL("289 Vista Dr","New York, NY",2395000,2,0,456,"Single Family","Contract","Suggested","CheckSquare","05-15-24","Done"),mkL("851 NE 1st Ave, 3124","New York, NY",795000,0,0,1200,"Condominium","Listed","","Mail","05-15-24","Sent"),mkL("16075 Tuscany Estates Drive, Unit 5A","New York, NY",4180000,2,3,1200,"Condominium","Listed","","","",""),mkL("63-26 254th St","New York, NY",1575000,3,2,1800,"Single Family","Contract","Suggested","Send","05-15-24","Suggested"),mkL("161 Jennings Rd","New York, NY",5950000,5,2,1796,"Single Family","Reduced","","","",""),mkL("11 Windy Hill Ln","New York, NY",818000,2,2,1796,"Condominium","Listed","","","",""),mkL("3030 Suncrest Dr, 20A","New York, NY",319900,1,0,953,"Single Family","Listed","Go Tour","CheckSquare","05-15-24","Done"),mkL("450 Park Ave, 18C","New York, NY",8500000,3,3,2100,"Condominium","Listed","Interested","Mail","05-14-24","Sent"),mkL("22 River Terrace, 5A","New York, NY",1250000,2,2,980,"Condominium","Listed","Go Tour","Mobile","05-14-24","Connected"),mkL("777 Madison Ave, 42F","New York, NY",12500000,4,4,3200,"Condominium","Contract","Suggested","Video","05-14-24","Attended"),mkL("88 Morningside Dr","New York, NY",625000,3,2,1450,"Single Family","Reduced","Toured","Home","05-13-24","Toured"),mkL("310 West 52nd St, 20B","New York, NY",2100000,2,2,1050,"Condominium","Listed","Interested","Mail","05-13-24","Received"),mkL("55 Water St, 31D","New York, NY",945000,1,1,780,"Condominium","Listed","","","",""),mkL("1 Columbus Pl, 28N","New York, NY",1875000,2,2,1120,"Co-op","Listed","Go Tour","Mail","05-12-24","Sent"),mkL("215 E 68th St, 14C","New York, NY",4250000,3,3,1900,"Co-op","Contract","Suggested","Mobile","05-12-24","Connected"),mkL("101 W 78th St","New York, NY",3750000,4,3,2400,"Townhouse","Listed","Interested","Video","05-11-24","Attended"),mkL("500 W 56th St, 6J","New York, NY",788000,1,1,650,"Condominium","Reduced","Toured","Home","05-11-24","Toured"),mkL("120 Riverside Blvd, 22A","New York, NY",1650000,2,2,1050,"Condominium","Listed","","Mail","05-10-24","Sent"),mkL("330 E 49th St, 12H","New York, NY",895000,1,1,720,"Condominium","Increased","Interested","Send","05-10-24","Suggested"),mkL("40 Mercer St, 4B","New York, NY",2850000,2,2,1650,"Condominium","Contract","Go Tour","Mobile","05-09-24","Connected"),mkL("175 W 73rd St","New York, NY",5200000,5,4,3100,"Townhouse","Listed","Suggested","Mail","05-09-24","Received"),mkL("260 Park Ave S, 8E","New York, NY",1125000,1,1,850,"Co-op","Listed","","","","")];
const LD_PP=10;

// Dev-time guard: stableUid(addr|city) means two seed entries with the
// same address+city collide on `id`, which makes the Listings tab show
// "two rows that share a checkbox" (selecting one selects the other,
// because sel uses l.id as the key). Warn loudly in the console if any
// duplicate ids exist so a future seed bug is caught immediately. The
// fix is to make the addresses unique (e.g. add a unit suffix), not to
// dedupe at render time — duplicates likely indicate a real seed error.
try{
  const _seen=new Map();
  for(const l of LISTING_DATA){
    if(_seen.has(l.id)){
      const prev=_seen.get(l.id);
      console.warn("[data.js] Duplicate LISTING_DATA id — both rows will share selection state. Fix the seed (unique addresses). id=%s addr1=%s addr2=%s",l.id,prev.addr,l.addr);
    }else{
      _seen.set(l.id,l);
    }
  }
}catch(e){}

// Special-case: 777 Madison Ave is the designated "controlled testing"
// listing for the Social Marketing video preview (Ken Burns patterns
// and, eventually, the Listing Videos / YouTube surface). It gets a
// curated set of 12 photos forced to a uniform **4:3 landscape**
// aspect — the most common aspect for real-estate MLS imagery
// (interior shots especially benefit from 4:3 because the taller
// frame captures more ceiling + floor than a 3:2 crop). Locking the
// aspect ratio ensures every pattern pans / zooms the same pixel
// distance regardless of which photo is on screen, so transitions
// can be evaluated consistently.
//
// Why 12: matches the 12-pattern matrix (P1–P12) so one full cycle
// hits every pattern once, then a second pass with a different photo
// gives visual variety to compare against. Real estate listings on
// Instagram Reels typically use 6–15 photos; 12 sits squarely in the
// recommended range.
//
// How 4:3 is enforced: Pexels uses imgix-style URL params, so passing
// `&w=1600&h=1200` makes the CDN server-side crop each image to a
// 1600×1200 (= exactly 4:3) JPEG before serving. Whatever the source
// photo's native aspect was (3:2 DSLR, 16:9 wide, etc.), every photo
// returned here is the same shape. Center crop (Pexels' default when
// both w and h are specified).
// Sotheby's "Burnt Point" estate showcase photos. Sourced from the
// Sotheby's listing for 2020 & 1995 Meadow Lane, Southampton NY.
// Files live in crm/zPhotos/ and are served via the frontend nginx
// at /zPhotos/N.webp. The render-worker has URL-rewrite logic
// (lib/photo-cache.ts) that translates localhost:8000 → frontend
// inside the docker network, so the same URLs work in the browser
// AND inside the render pipeline without per-environment branching.
const SEVEN_SEVEN_SEVEN_TEST_PHOTOS=[
  "http://localhost:8000/zPhotos/1.webp",
  "http://localhost:8000/zPhotos/2.webp",
  "http://localhost:8000/zPhotos/3.webp",
  "http://localhost:8000/zPhotos/4.webp",
  "http://localhost:8000/zPhotos/5.webp",
  "http://localhost:8000/zPhotos/6.webp",
  "http://localhost:8000/zPhotos/7.webp",
  "http://localhost:8000/zPhotos/8.webp",
];
// The legacy "777 Madison Ave, 42F" demo entry is now repurposed as
// the Burnt Point showcase. Same stableUid (so historical references
// still resolve), new address / price / size / photos. This is THE
// first-listing demo across the CRM and the Social Marketing composer.
// The variable name SEVEN_SEVEN_SEVEN_TEST_PHOTOS is kept to minimize
// diff noise — its purpose is just "the showcase listing's photos."
(function applyBurntPointShowcase(){
  const m=LISTING_DATA.find(l=>l.addr==="777 Madison Ave, 42F");
  if(!m)return;
  m.addr   = "2020 & 1995 Meadow Lane";
  m.city   = "Southampton, NY";
  m.price  = 145000000;
  m.beds   = 7;
  m.baths  = 10;
  m.sqft   = 13500;
  m.type   = "Single Family";
  m.photos = SEVEN_SEVEN_SEVEN_TEST_PHOTOS.slice();
})();

// Publish LISTING_DATA to localStorage so the simulated public website
// (affinity-data.js) sees the SAME listings + ids the CRM is using. Without
// this, the website falls back to its hardcoded SEED (l01..l12) and any
// "save listing" action from the public site stores a listing_id that
// doesn't match anything in the agent's CRM — orphan rows.
//
// Same-origin localStorage is shared across tabs, so writing it here from
// the CRM tab makes it available to the website tab on the next load.
// In production both the CRM and the broker site point at the real listings
// backend (ElasticSearch / MLS) and this whole bridge goes away.
try {
  localStorage.setItem("affinity:listings", JSON.stringify(
    LISTING_DATA.map(l => ({
      id: l.id, addr: l.addr, city: l.city, price: l.price,
      beds: l.beds, baths: l.baths, sqft: l.sqft, type: l.type, status: l.status,
    }))
  ));
} catch (e) { /* localStorage unavailable; website falls back to its SEED */ }

// ── Boot-time listings fetch from the CRM API (/listings) ──────────────────
//
// Until today this file was the canonical source of listings (the JS const
// above). Going forward listings live in a real DB (the temporary
// velocity_listings Postgres in dev, the production MLS-mirror eventually)
// and the frontend fetches them on app boot.
//
// The boot sequence:
//   1. The const seed above runs synchronously — gives us a baseline so any
//      module that reads LISTING_DATA at import time doesn't see undefined.
//   2. window.LISTING_DATA is explicitly assigned so window-prefixed reads
//      (used in app.jsx / dashboard / realtime-toast) resolve the same array.
//   3. window.LISTINGS_READY = a promise that the API fetch hangs on. app.jsx
//      awaits this before mounting <App/> so React only sees the post-fetch
//      data — no flash-of-stale-listings.
//   4. On a successful fetch, LISTING_DATA's contents are replaced in place
//      (we splice rather than reassign so any code that captured a reference
//      sees the updated rows).
//   5. If the API is unreachable (CRM API down or LISTINGS_DATABASE_URL not
//      set on the API side), the boot still resolves — we just fall back to
//      the JS const seed. The CRM stays usable; only freshness suffers.
//
// When Jeya wires up the real listings source he won't need to change this
// file. The /listings endpoint shape stays the same; only what's behind it
// changes (listings/db/client.ts).
window.LISTING_DATA = LISTING_DATA;
window.LISTINGS_READY = (async function bootstrapListings(){
  // The CRM API base mirrors api-client.js's VELOCITY_API_BASE convention.
  const base = window.VELOCITY_API_BASE || "http://localhost:3000";
  try{
    // Pull every listing (limit=500 is the API's hard cap). When the catalog
    // grows past a few hundred, this fetch becomes paginated and the Listings
    // tab moves to server-side filter calls — see crm/api/src/routes/listings.ts
    // for the filter contract that's already in place.
    const r = await fetch(base+"/listings?limit=500", {
      headers:{
        "X-Dev-Org-Id":   "00000000-0000-0000-0000-000000000001",
        "X-Dev-Agent-Id": "00000000-0000-0000-0000-000000000002",
      },
    });
    if(!r.ok){
      console.warn("[data.js] /listings returned",r.status,"— using JS seed fallback");
      return {source:"seed-fallback",count:LISTING_DATA.length};
    }
    const body = await r.json();
    const apiRows = Array.isArray(body?.data) ? body.data : [];
    if(!apiRows.length){
      console.warn("[data.js] /listings returned empty array — using JS seed fallback");
      return {source:"seed-fallback",count:LISTING_DATA.length};
    }
    // Map API rows to the legacy LISTING_DATA shape the rest of the CRM
    // expects. The API returns fields snake-cased per Drizzle's column names;
    // the JS array uses camelCase. Add the legacy fields (pflio, laIc, laDt,
    // laAct) as empty strings — those are CRM-only annotations not stored
    // in the listings DB.
    const mapped = apiRows.map(row => ({
      id:     row.id,
      addr:   row.addr,
      city:   row.state ? (row.city + ", " + row.state) : row.city,
      price:  row.price,
      beds:   row.beds,
      baths:  row.baths,
      sqft:   row.sqft,
      type:   row.type,
      status: row.status,
      // MLS prose description — pre-fills narration textarea + serves as
      // context for AI Generate. Optional; some seed rows lack it.
      description: row.description ?? "",
      photos: Array.isArray(row.photos) ? row.photos : [],
      // Legacy CRM annotations — not in the listings DB. Frontend components
      // may overlay these from contact/portfolio state.
      pflio:  "",
      laIc:   "",
      laDt:   "",
      laAct:  "",
    }));
    // In-place replace so external references stay valid.
    LISTING_DATA.splice(0, LISTING_DATA.length, ...mapped);
    // Re-publish the same payload to localStorage so the simulated public
    // website (website/js/affinity-data.js) sees the API-sourced data too.
    try{
      localStorage.setItem("affinity:listings", JSON.stringify(
        LISTING_DATA.map(l => ({
          id:l.id, addr:l.addr, city:l.city, price:l.price,
          beds:l.beds, baths:l.baths, sqft:l.sqft, type:l.type, status:l.status,
        }))
      ));
    }catch(e){}
    return {source:"api",count:LISTING_DATA.length};
  }catch(e){
    console.warn("[data.js] /listings fetch failed:",e?.message||e,"— using JS seed fallback");
    return {source:"seed-fallback",count:LISTING_DATA.length,error:String(e?.message||e)};
  }
})();

// ── Detail page style constants ────────────────────────────
const HBG="rgba(0,0,0,.05)";const HBDR="rgba(255,255,255,.20)";const HLBL="rgba(255,255,255,.70)";const HVAL="#fff";
const BOX={display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",padding:"8px 0",background:HBG,border:"1px solid "+HBDR,borderRadius:6,width:90,flexShrink:0};
const LBL={fontSize:8,fontWeight:700,color:HLBL,textTransform:"uppercase",letterSpacing:".7px",marginBottom:4,lineHeight:1,display:"block"};
const VAL={fontSize:10,fontWeight:600,color:HVAL,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis",maxWidth:"90%",textAlign:"center",lineHeight:1,display:"block"};
const CARD={background:"#fff",borderRadius:9,border:"1px solid #e2e8f0",overflow:"hidden"};
const CARD_HDR={padding:"9px 14px",background:"#eef1f6",borderBottom:"1px solid #e8eaef",display:"flex",alignItems:"center",gap:7};
const CARD_TITLE={fontSize:10.5,fontWeight:700,color:"#475569",textTransform:"uppercase",letterSpacing:".6px"};
const CARD_BODY={padding:"10px 14px"};
const IBOX={width:24,height:24,borderRadius:5,background:"#eef0ff",display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0};

// ── Activity modal constants ────────────────────────────────
const AM_C="#5e6a9a";const AM_SP=24;const AM_IC_CLR="#e2e4ec";

// ── Table layout constants ──────────────────────────────────
const ROW_PAD=14;
const COL_NAME="18%";const COL_REST="13.67%";const COL_PAD=14;

// ── Nav config ──────────────────────────────────────────────
// Top-level nav and per-tab submenus. Restructured to match the
// industry-standard real-estate-CRM IA (Follow Up Boss / Sierra /
// kvCORE / BoomTown all use: Contacts as primary CRM hub, Marketing
// as its own top-level for campaigns + social + collateral).
//
// CONTACTS submenu — daily-driver views narrower than "all contacts":
//   • Active Clients (filtered to working-pipeline statuses)
//   • Inbox (full Gmail/Outlook-style threads page)
//   • Calendar (Outlook-style full-screen calendar)
// Parent "Contacts" tab itself shows the full contacts list — submenu
// items are NARROWER views beneath it.
const CONTACTS_NAV=[
  {key:"active",  label:"Active Clients", icon:"Users"},
  {key:"inbox",   label:"Inbox",          icon:"Mail"},
  {key:"calendar",label:"Calendar",       icon:"Calendar"}
];
// MARKETING submenu — agent's outbound-growth product surfaces.
// Social Media (built) is the daily-use action; Campaigns is the
// aggregate view of drip/email campaigns (paired with the contact-
// detail Campaigns tab which shows per-contact campaign membership).
const MARKETING_NAV=[
  {key:"social",   label:"Social Media", icon:"Share2"},
  {key:"campaigns",label:"Campaigns",    icon:"Sparkles", comingSoon:true}
];
// Backward-compat: agents.html and offices.html still reference
// CRM_NAV. Re-expose it as a flat union of Contacts + Marketing items
// so their sidebar nav continues to render every product surface.
const CRM_NAV=[
  {key:"contacts", label:"Contacts",       icon:"Users"},
  ...CONTACTS_NAV,
  ...MARKETING_NAV
];
// TN is the top-level nav. Contacts is the primary CRM hub; Marketing
// is its sibling for growth-side tools. When this CRM folds into the
// Gabriels suite chrome these become two of several product slots.
const TN=["Dashboard","Contacts","Marketing","Websites","Company","Account","Help"];
// Website lead sources — the 3 inbound channels we currently track.
const LEAD_SOURCES=["Broker Website","Agent Website","Property Website"];
// Seeds upcoming/scheduled activities across the next ~2 weeks for the
// dashboard's Schedule module. Real-world data would come from the activity
// store; this provides a populated demo so users see the layout in action.
function seedUpcomingActivities(contacts){
  const result={};
  if(!contacts||!contacts.length)return result;
  const sample=contacts.slice(0,12);
  // Email is intentionally absent — drip emails belong in Campaigns and
  // listing-alert emails belong in Listings, not in agents' personal Schedule.
  const types=["Call","Tour","Meeting","Text","Task"];
  const subMap={Call:"Scheduled",Tour:"Scheduled",Meeting:"Scheduled",Text:"Scheduled",Task:"New"};
  const subjects=["Discuss financing","Walkthrough — 250 Collins Ave","Strategy session","Send listing details","Review pre-approval","Closing prep","Inspection scheduling","Submit paperwork","Follow-up on offer","Open house prep","Title review","Initial consultation"];
  const now=new Date();
  const today=new Date(now.getFullYear(),now.getMonth(),now.getDate());
  sample.forEach((c,i)=>{
    const dayOffset=Math.floor(i*1.2);
    const d=new Date(today);d.setDate(d.getDate()+dayOffset);
    const hour=9+(i*3)%8;
    const min=(i*15)%60;
    const dStr=d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0");
    const tStr=String(hour).padStart(2,"0")+":"+String(min).padStart(2,"0");
    const dtStr=dStr+"T"+tStr+":00";
    const t=types[i%types.length];
    const sub=subMap[t];
    const subject=subjects[i%subjects.length];
    const act={id:uid(),cid:c.id,n:c.name,d:dStr,dt:dtStr,t,sub,status:"planned",l:"",subject,m:""};
    result[c.id]=(result[c.id]||[]).concat([act]);
  });
  return result;
}
// Match a lead to an existing contact by email only (case-insensitive). Walks
// the top-level contact AND every sub-person in people[], preferring Primary
// when multiple matches exist. Phone is intentionally NOT used as a match
// signal because office/household lines can be shared across people — a wrong
// auto-attach is much worse than a missed match (the lead just stays in the
// New Leads queue for the agent to handle manually).
function findContactByLeadEmail(lead,contacts){
  if(!lead||!lead.email)return null;
  const target=lead.email.trim().toLowerCase();
  if(!target)return null;
  for(const c of contacts){
    if(c.people&&c.people.length){
      const primary=c.people.find(p=>p.role==="Primary");
      if(primary&&primary.email&&primary.email.trim().toLowerCase()===target)return{contact:c,person:primary};
      for(const p of c.people){
        if(p===primary)continue;
        if(p.email&&p.email.trim().toLowerCase()===target)return{contact:c,person:p};
      }
    }
    if(c.email&&c.email.trim().toLowerCase()===target)return{contact:c,person:null};
  }
  return null;
}

// Partition seed leads at init time: leads whose email matches an existing
// contact get auto-attached as inbox items (subtype "Lead"); the rest remain
// in the New Leads queue. In production, this same partition runs on each
// lead arrival via the form/webhook path.
function partitionLeadsByMatch(leads,contacts){
  const matched=[];const unmatched=[];
  (leads||[]).forEach(lead=>{
    const m=findContactByLeadEmail(lead,contacts);
    if(m){
      matched.push({
        id:"in_lead_"+lead.id,
        contactId:m.contact.id,
        contactName:m.person?m.person.name:m.contact.name,
        channel:"email",
        subtype:"Lead",
        subject:"Lead from "+(lead.source||"website"),
        snippet:lead.message||"",
        listing:lead.listing||"",
        // Prefer full receivedAt timestamp when available so the inbox
        // can sort and roll up by precise submission time. Falls back
        // to "<date>T09:00:00" for legacy/seed leads with no time.
        dt:lead.receivedAt||((lead.date||"")+"T09:00:00"),
        leadId:lead.id,
        // Email is duplicated onto the inbox row so the InboxSection
        // can group multiple Lead rows from the same person without
        // needing a join through contacts. Mirrors the WebsiteLeadsSection
        // rollup pattern.
        email:lead.email||"",
        // Phone submitted on the lead form (may differ from the contact's
        // stored phone1/phone2). The Inbox phone cell uses this to detect
        // mismatches and render the submitted number in amber so the agent
        // can choose to add it to the contact record.
        phone:lead.phone||""
      });
    }else{
      unmatched.push(lead);
    }
  });
  return{matched,unmatched};
}

// Seed leads — used for the dashboard demo. Replace with real DB feed when wiring up.
//
// Two flavors mixed in here intentionally:
//   • MATCHED leads (email already in IC contacts) — get partitioned to
//     the Inbox as "Lead" subtype on app init, demoing the auto-attach
//     flow for inbound from known contacts.
//   • UNMATCHED leads (emails NOT in IC) — surface in the dashboard's
//     "New Leads" widget so that section demos with content out of the
//     box. Without these, the widget would render empty since every
//     other seed lead has a matching contact.
const SEED_LEADS=[
  {id:"l_1",name:"Jennifer Adams",date:"2026-04-27",source:"Broker Website",message:"Looking for a 3BR/2BA home in the Riverside area. Budget around $750k. Can we schedule a showing?",phone:"(555) 234-1187",email:"j.adams@example.com",listing:""},
  {id:"l_1b",name:"Jennifer Adams",date:"2026-04-27",source:"Property Website",message:"Is the listing at 240 Maple Ave still available? Would love to see it this weekend.",phone:"(555) 234-1187",email:"j.adams@example.com",listing:"240 Maple Ave, Boston, MA"},
  {id:"l_1c",name:"Jennifer Adams",date:"2026-04-26",source:"Property Website",message:"Quick question on 88 Oak Lane — what are the property taxes?",phone:"(555) 234-1187",email:"j.adams@example.com",listing:"88 Oak Lane, Boston, MA"},
  {id:"l_2",name:"Robert Chen",date:"2026-04-26",source:"Agent Website",message:"Interested in selling my condo. Need a market analysis.",phone:"(555) 891-3344",email:"rchen@example.com"},
  {id:"l_3",name:"Maria Lopez",date:"2026-04-25",source:"Property Website",message:"Is this property still available? I'd like to schedule a tour this weekend.",phone:"",email:"m.lopez@example.com",listing:"125 Riverside Dr, Miami, FL"},
  {id:"l_4",name:"Thomas Wright",date:"2026-04-24",source:"Broker Website",message:"Investment property inquiry — what's the cap rate on this listing?",phone:"(555) 663-2218",email:"t.wright@example.com",listing:"77 Beacon Ave, Austin, TX"},
  {id:"l_5",name:"Sarah Khan",date:"2026-04-22",source:"Agent Website",message:"First-time buyer looking for guidance on the home buying process.",phone:"",email:"skhan@example.com"},
  {id:"l_6",name:"Daniel Park",date:"2026-04-20",source:"Property Website",message:"What are the HOA fees for this development?",phone:"(555) 778-4421",email:"dpark@example.com"},
  {id:"l_7",name:"Olivia Martinez",date:"2026-04-18",source:"Broker Website",message:"Need to relocate for work — looking for rentals near downtown.",phone:"",email:"o.martinez@example.com"},
  {id:"l_8",name:"Kevin O'Brien",date:"2026-04-15",source:"Agent Website",message:"Saw your listing on the open house tour. Interested in making an offer.",phone:"(555) 514-8807",email:"kobrien@example.com"},
  // Matches existing contact (James Rodriguez) by email — at app init this
  // gets partitioned into the Inbox as a "Lead" subtype, demonstrating the
  // auto-attach flow for incoming leads from known contacts. James has TWO
  // seeded inbox leads to demo the rollup popup overlay. The newer lead
  // (l_9b) submits a phone that MATCHES the contact's stored phone1
  // ((555) 234-5678) — renders normally. The older lead (l_9) submits a
  // DIFFERENT phone — renders amber in the popup with the "+" hover to
  // signal "we have a number on file we haven't reconciled yet."
  {id:"l_9b",name:"James Rodriguez",date:"2026-05-02",source:"Property Website",message:"Quick question on the Austin listing — what are the property taxes and HOA fees?",phone:"(555) 234-5678",email:"james.r@example.com",listing:"412 Elm Ridge Rd, Austin, TX"},
  {id:"l_9",name:"James Rodriguez",date:"2026-04-30",source:"Agent Website",message:"Following up on our discussion last week - ready to move forward with the listing if you have time this week.",phone:"(555) 999-0042",email:"james.r@example.com",listing:"412 Elm Ridge Rd, Austin, TX"},
  // ── Unmatched leads (gmail/yahoo addresses, NOT in IC) — these
  // populate the dashboard's "New Leads" widget so it demos with
  // content. Realistic buyer / seller / open-house scenarios.
  {id:"l_u1",name:"Rachel Bauer",   date:"2026-05-18",source:"Property Website",message:"Saw the open house on 240 Maple Ave. Loved the kitchen — can we get pricing details and an inspection report?",phone:"(555) 412-9023",email:"rachel.bauer@gmail.com",listing:"240 Maple Ave, Boston, MA"},
  {id:"l_u2",name:"Marcus Hill",    date:"2026-05-17",source:"Broker Website", message:"Relocating from Denver — looking for a 4BR family home in good school district. Budget $1.2M. Available to tour next weekend.",phone:"(555) 718-3344",email:"marcus.hill@yahoo.com",listing:""},
  {id:"l_u3",name:"Priya Shah",     date:"2026-05-16",source:"Agent Website",  message:"Considering selling our condo downtown. Could you send a market analysis and your commission structure?",phone:"",email:"priya.shah@outlook.com",listing:""},
  {id:"l_u4",name:"Diego Alvarez",  date:"2026-05-14",source:"Property Website",message:"Interested in the 77 Beacon Ave listing. Is it still available, and are sellers open to negotiation?",phone:"(555) 226-8841",email:"diego.alvarez@gmail.com",listing:"77 Beacon Ave, Austin, TX"}
];

// Seed inbox — incoming email + text from existing contacts that the agent
// hasn't responded to yet. Resolved via contactName at render time so we don't
// have to track the runtime uid().
// Sample social-marketing posts seeded into localStorage on first
// run so beta testers land on a populated Recent Posts grid instead
// of an empty state. Each post demos a different lifecycle pill
// (Draft / Scheduled / Past due) and a different status preset, so
// the surface shows its visual variety in one screen.
//
// Lookups against LISTING_DATA happen at first-load time (the
// loadSocialPosts boot path) — see SEED_SOCIAL_POSTS_FACTORY below.
// Listings are referenced by address since LISTING_DATA ids are
// generated at runtime via mkL() and aren't stable across reloads.
const SEED_SOCIAL_POSTS_FACTORY=()=>{
  const byAddr=(addr)=>LISTING_DATA.find(l=>l.addr===addr);
  const now=Date.now();
  const oneDay=86400000;
  const iso=(t)=>new Date(t).toISOString();
  // Universal helper — builds a post payload with the schema
  // SocialPostGenerator's handleSave emits. Photos default to the
  // first 8 selected (in listing order). hide* flags all off.
  const mkPost=({listing,id,caption,customStatus,customHeadline,customSubhead,customPrice,tone,music,voice,narrationScript,scheduledAt,createdAt,platforms})=>{
    if(!listing)return null;
    const photos=listing.photos||[];
    return {
      id,
      listingId:listing.id,
      listingAddr:listing.addr,
      listingCity:listing.city,
      primaryPhoto:photos[0]||"",
      caption,
      aspectRatio:"9:16",
      customHeadline:customHeadline||listing.addr,
      customSubhead :customSubhead ||listing.city,
      customStatus,
      customPrice:customPrice||("$"+Number(listing.price||0).toLocaleString()),
      tone:tone||"cinematic",
      music:music||"luxury",
      voice:voice||"aria",
      narrationScript,
      hidePrice:false,hideStats:false,hideStatus:false,hideHeadline:false,hideSubhead:false,hideEnd:false,
      photoOrder:photos.slice(0,8).map((_,i)=>({idx:i,included:true})),
      // Platforms — defaults to all 3 (broadcast). Specific seed posts
      // can override to demo subset publishing (e.g. luxury post that
      // skips TikTok where audience-match is poor).
      platforms:Array.isArray(platforms)?platforms:["instagram","facebook","tiktok"],
      scheduledAt:scheduledAt||null,
      createdAt:createdAt||iso(now-3*oneDay),
    };
  };
  // Four posts demoing the lifecycle states + status palette:
  //   1. Past due  · Open House (the agent meant to post for last
  //                  weekend's showing but missed it)
  //   2. Scheduled · Featured  (tomorrow morning, primary listing)
  //   3. Draft     · New Listing (just-listed, not yet scheduled)
  //   4. Draft     · Price Reduced (price-drop callout)
  // Helper — inline URL builder for seed captions. Mirrors
  // generateListingUrl() in social-marketing.jsx (kept inline so this
  // file has no cross-file dependency on the social-marketing module).
  const urlFor=(L)=>L&&L.id?`https://gabriels.com/listings/${encodeURIComponent(L.id)}`:"https://gabriels.com/listings/";
  const posts=[
    mkPost({
      listing:byAddr("101 W 78th St"),
      id:"sp_seed_pastdue_openhouse",
      caption:"OPEN HOUSE this Sunday 1–3pm. Townhouse living on the Upper West Side — 4BR, 3BA, ~2,400 sq ft, original mantelpieces, modern kitchen. Come walk through with me. DM for directions.\n"+urlFor(byAddr("101 W 78th St"))+"\n\n#OpenHouse #NYCRealEstate #UpperWestSide #Townhouse",
      customStatus:{label:"Open House",color:"#3b82f6"},
      tone:"cinematic",
      music:"ambient",
      voice:"aria",
      narrationScript:"Open House this Sunday, one to three PM. A four bedroom Upper West Side townhouse with original mantelpieces, a modern kitchen, and twenty four hundred square feet of refined living space. Come walk through with me.",
      scheduledAt:iso(now-1*oneDay-3*3600000),
      createdAt:iso(now-3*oneDay),
    }),
    mkPost({
      listing:byAddr("777 Madison Ave, 42F"),
      id:"sp_seed_scheduled_featured",
      caption:"Manhattan from 42 floors up. 4BR, 4BA, 3,200 sq ft on Madison — corner exposures, full-floor private elevator, every finish considered. Offered at $12,500,000. Reach out for a private tour.\n"+urlFor(byAddr("777 Madison Ave, 42F"))+"\n\n#LuxuryRealEstate #ManhattanLuxury #MadisonAve #LuxuryLiving",
      customStatus:{label:"Featured Listing",color:"#d4af37"},
      tone:"luxury",
      music:"luxury",
      voice:"guy",
      narrationScript:"Welcome to seven seventy seven Madison Avenue, forty second floor. Four bedrooms, four baths, thirty two hundred square feet on a private full floor. Corner exposures across the Manhattan skyline. Offered at twelve million five hundred thousand. Reach out today to schedule your private tour.",
      // Subset platforms — ultra-luxury listings typically skip TikTok
      // because the audience-match is poor. Demo this in the seed so
      // agents see the per-post platform feature in action.
      platforms:["instagram","facebook"],
      scheduledAt:iso(now+1*oneDay+9*3600000),
      createdAt:iso(now-2*oneDay),
    }),
    mkPost({
      listing:byAddr("159 Jennings Rd"),
      id:"sp_seed_draft_newlisting",
      caption:"Just listed — 159 Jennings Rd. 5BR / 2BA single family on a quiet block, ~1,800 sq ft, recently updated kitchen and roof. $5,950,000. Tour requests filling fast — message me.\n"+urlFor(byAddr("159 Jennings Rd"))+"\n\n#JustListed #NYCHomes #SingleFamily #NewListing",
      customStatus:{label:"New Listing",color:"#10b981"},
      tone:"energetic",
      music:"upbeat",
      voice:"jenny",
      narrationScript:"Just listed at one fifty nine Jennings Road. Five bedrooms, two baths, eighteen hundred square feet on a quiet block. Recently updated kitchen and roof. Offered at five million nine fifty. Reach out today to schedule your private tour.",
      scheduledAt:null,
      createdAt:iso(now-1*oneDay-5*3600000),
    }),
    mkPost({
      listing:byAddr("9 Windy Hill Ln"),
      id:"sp_seed_draft_pricereduced",
      caption:"Price drop on 9 Windy Hill Ln — now $818K. 2BR / 2BA condo, ~1,800 sq ft, deeded parking included. This one's been quiet but the new number changes the math. DM if you want to walk it this week.\n"+urlFor(byAddr("9 Windy Hill Ln"))+"\n\n#PriceReduced #NYCCondo #DealAlert #JustReduced",
      customStatus:{label:"Price Reduced",color:"#ef4444"},
      tone:"cinematic",
      music:"cinematic",
      voice:"aria",
      narrationScript:"Price reduced on nine Windy Hill Lane. A two bedroom condo with deeded parking and eighteen hundred square feet. Now offered at eight hundred eighteen thousand. Message me to schedule a walkthrough this week.",
      scheduledAt:null,
      createdAt:iso(now-6*3600000),
    }),
  ].filter(Boolean);
  return posts;
};

const SEED_INBOX=[
  {id:"in_1",contactName:"Sarah Mitchell",channel:"email",subject:"Re: Riverside listing tour",snippet:"Saturday at 2pm works perfectly. Should I bring my partner along?",dt:"2026-04-30T08:32:00"},
  {id:"in_2",contactName:"Emily Chen",channel:"text",subject:"",snippet:"Hey — can you send me the disclosures for the Bayview condo when you get a chance?",dt:"2026-04-30T07:15:00"},
  {id:"in_3",contactName:"Marcus Johnson",channel:"email",subject:"Question on offer terms",snippet:"Wanted to circle back on the contingency timeline we discussed yesterday.",dt:"2026-04-29T22:48:00"},
  {id:"in_4",contactName:"Tina Patel",channel:"text",subject:"",snippet:"Thanks for sending those over. I'll review tonight and circle back.",dt:"2026-04-29T18:02:00"},
  {id:"in_5",contactName:"David Park",channel:"email",subject:"Re: Sunset Blvd showing",snippet:"Could we push the showing to Wednesday afternoon? Something came up Tuesday.",dt:"2026-04-29T14:20:00"},
  {id:"in_6",contactName:"Omar Hassan",channel:"text",subject:"",snippet:"Just saw the listing you sent. Definitely interested — when can we walk it?",dt:"2026-04-29T11:05:00"}
];

// Seed a busy day on the Events tab so we can visually verify all activity
// types and sources (this-contact / other-contact / orphan-Google-event) on
// a single day. Day chosen: Friday 2026-05-15.
function seedEventsTabDemo(contacts){
  const result={};
  if(!contacts||!contacts.length)return result;
  const day="2026-05-15";
  const mk=(c,t,sub,timeHM,subject,location)=>({
    id:uid(),cid:c.id,n:c.name,d:day,dt:day+"T"+timeHM+":00",t,sub,status:"planned",l:"",subject:subject||"",m:"",location:location||""
  });
  const sarah=contacts.find(c=>c.name==="Sarah Mitchell");
  const james=contacts.find(c=>c.name==="James Rodriguez");
  const emily=contacts.find(c=>c.name==="Emily Chen");
  const david=contacts.find(c=>c.name==="David Park");
  const tom=contacts.find(c=>c.email==="tmorgan@gabriels.net");
  if(tom){
    result[tom.id]=[
      mk(tom,"Meeting","Scheduled","09:30","Quarterly portfolio review"),
      mk(tom,"Tour","Scheduled","12:00","Walkthrough — 1200 Ocean Dr","1200 Ocean Drive, 10A")
    ];
  }
  if(sarah){
    result[sarah.id]=[
      mk(sarah,"Call","Scheduled","09:00","Pre-approval check-in"),
      mk(sarah,"Tour","Scheduled","11:00","Walkthrough — 250 Collins","250 Collins Avenue, 25C"),
      mk(sarah,"Meeting","Scheduled","14:00","Strategy session — financing"),
      mk(sarah,"Task","New","17:00","Send disclosure packet")
    ];
  }
  if(james)result[james.id]=[mk(james,"Call","Scheduled","10:30","Listing prep call")];
  if(emily)result[emily.id]=[mk(emily,"Meeting","Scheduled","13:00","Closing prep — Bayview")];
  if(david)result[david.id]=[mk(david,"Tour","Scheduled","15:30","Walk Sunset Blvd","1200 Sunset Blvd")];
  return result;
}

// Seed orphan Google Calendar events — events with no matching CRM contact.
// These render in the Events tab muted and labeled "Google Calendar".
const SEED_ORPHAN_GCAL_EVENTS=[
  {id:"gcal_seed_1",cid:null,t:"Meeting",sub:"Scheduled",status:"planned",d:"2026-05-15",dt:"2026-05-15T16:30:00",duration:30,subject:"Coffee with broker",m:"",location:"Joe's Coffee Shop",googleEventId:"gcal_seed_1"}
];

// ── Exports ─────────────────────────────────────────────────
Object.assign(window,{fmtD,uid,TXT,TXTSUB,TXTNAME,STATUSES,STATUSES_FILTER,ACTIVE_STATUSES,ACTIVE_THRESHOLDS,TYPES,TIERS,sColor,snapScore,ACT_TYPE_SEED,DTABS,ACT_ICON_MAP,ACT_TYPE_TO_KEY,DD_STYLE,DD_WRAP_OPEN,TINT,KB_COLS,KB_DEF,KB_SORTS,sortC,PP,IS,PC,IMP_SRC,mkC,IC,IG,IT,seedActivities,seedUpcomingActivities,seedEventsTabDemo,SEED_ORPHAN_GCAL_EVENTS,deriveActivityStatus,getLastAction,PFLIO_CFG,LST_STAT_CLR,LST_THUMB_BGCLR,mkL,LISTING_DATA,LD_PP,HBG,HBDR,HLBL,HVAL,BOX,LBL,VAL,CARD,CARD_HDR,CARD_TITLE,CARD_BODY,IBOX,AM_C,AM_SP,AM_IC_CLR,ROW_PAD,COL_NAME,COL_REST,COL_PAD,CRM_NAV,CONTACTS_NAV,MARKETING_NAV,TN,LEAD_SOURCES,SEED_LEADS,SEED_INBOX,SEED_SOCIAL_POSTS_FACTORY,findContactByLeadEmail,partitionLeadsByMatch});
