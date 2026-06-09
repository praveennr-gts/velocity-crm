// @ts-nocheck
/* eslint-disable */
// Seed data + helpers the verbatim listings port (src/legacy/listings.tsx)
// reaches for from crm/js/data.js (a global-scope script in the original).
// Copied byte-for-byte from data.js at the line ranges noted below.

// data.js:6-9 — uid()
const uid=()=>{
  if(typeof crypto!=="undefined"&&typeof crypto.randomUUID==="function")return crypto.randomUUID();
  return"xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g,c=>{const r=Math.random()*16|0;const v=c==="x"?r:(r&0x3|0x8);return v.toString(16);});
};

// data.js:17-39 — stableUid()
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

// data.js:104 — deriveActivityStatus()
function deriveActivityStatus(sub){if(sub==="Scheduled"||sub==="New")return"planned";if(sub==="Cancelled")return"cancelled";return"completed";}

// data.js:176-177 — listing status colors / thumb bg palette
const LST_STAT_CLR={Listed:"var(--success)",Contract:"var(--warning)",Reduced:"var(--danger)",Increased:"#3b82f6",Pending:"var(--violet)",Sold:"#64748b"};
const LST_THUMB_BGCLR=["#c7d2fe","#bbf7d0","#fde68a","#fecaca","#e9d5ff","#bfdbfe","#fed7aa","#d1fae5","#ddd6fe","#fbcfe8"];

// data.js:201-231 — photo pool, mkL(), LISTING_DATA seed, LD_PP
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

// data.js:430 — CARD style
const CARD={background:"#fff",borderRadius:9,border:"1px solid #e2e8f0",overflow:"hidden"};

export { uid, stableUid, deriveActivityStatus, LST_STAT_CLR, LST_THUMB_BGCLR, PEXELS_LISTING_PHOTOS, mkL, LISTING_DATA, LD_PP, CARD };
