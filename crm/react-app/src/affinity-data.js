// @ts-nocheck
// Affinity public-site data bridge.
// Reads listings from localStorage (written by the CRM) with a fallback seed
// so the public pages render even when opened directly.
//
// NOTE: this file was previously committed as a git symlink pointing at
// website/js/affinity-data.js. Symlinks don't check out cleanly on Windows
// without core.symlinks=true + Developer Mode, so the file arrived as a
// plain text file containing the link target — parsed by the browser as
// JS, the first '../' produced "Unexpected token '.'" and broke the page.
// Replaced with a copy of the source content so it works on any platform.
// If website/js/affinity-data.js changes, mirror the change here.

(function(){
  const SEED = [
    {id:"l01",addr:"16075 Tuscany Estates Drive",city:"New York, NY",price:4180000,beds:2,baths:3,sqft:1200,type:"Condominium",status:"Listed"},
    {id:"l02",addr:"63-24 254th St",city:"New York, NY",price:1575000,beds:3,baths:2,sqft:1850,type:"Single Family",status:"Listed"},
    {id:"l03",addr:"303 Easy 57th Street",city:"Midtown East, NY",price:5500000,beds:6,baths:4,sqft:15000,type:"Single Family",status:"Reduced"},
    {id:"l04",addr:"250 Collins Ave 25C",city:"Miami Beach, FL",price:2895000,beds:3,baths:3,sqft:2400,type:"Condominium",status:"Listed"},
    {id:"l05",addr:"44 East 74th Street",city:"Upper East Side, NY",price:8950000,beds:5,baths:5,sqft:5200,type:"Townhouse",status:"Listed"},
    {id:"l06",addr:"120 Ocean Drive",city:"Malibu, CA",price:12400000,beds:6,baths:7,sqft:8800,type:"Single Family",status:"Listed"},
    {id:"l07",addr:"77 Bay Street, PH4",city:"San Francisco, CA",price:6750000,beds:4,baths:4,sqft:3900,type:"Penthouse",status:"Pending"},
    {id:"l08",addr:"18 Greenwich Lane",city:"West Village, NY",price:3250000,beds:2,baths:2,sqft:1450,type:"Condominium",status:"Listed"},
    {id:"l09",addr:"905 Coral Way",city:"Coral Gables, FL",price:1995000,beds:4,baths:3,sqft:3100,type:"Single Family",status:"Listed"},
    {id:"l10",addr:"22 Beacon Hill Road",city:"Boston, MA",price:4625000,beds:5,baths:4,sqft:4400,type:"Townhouse",status:"Listed"},
    {id:"l11",addr:"1500 Hudson Yards",city:"Hudson Yards, NY",price:7200000,beds:3,baths:4,sqft:2950,type:"Condominium",status:"Listed"},
    {id:"l12",addr:"412 Mountain Vista",city:"Aspen, CO",price:9850000,beds:5,baths:6,sqft:6200,type:"Single Family",status:"Listed"}
  ];

  // Seed localStorage on first load so consumers that read the key
  // directly (instead of going through loadListings) also get data.
  try{
    const existing = localStorage.getItem("affinity:listings");
    let needsSeed = !existing;
    if(existing){
      try{ const p = JSON.parse(existing); if(!Array.isArray(p) || !p.length) needsSeed = true; }
      catch(e){ needsSeed = true; }
    }
    if(needsSeed) localStorage.setItem("affinity:listings", JSON.stringify(SEED));
  }catch(e){}

  function loadListings(){
    try{
      const raw = localStorage.getItem("affinity:listings");
      if(raw){
        const parsed = JSON.parse(raw);
        if(Array.isArray(parsed) && parsed.length) return parsed;
      }
    }catch(e){}
    return SEED;
  }

  function findListing(id){
    const all = loadListings();
    return all.find(l => String(l.id) === String(id)) || all[0];
  }

  // Deterministic synthesized fields (mirror CRM listing-detail-overlay logic)
  function synth(listing){
    const id = String(listing.id || "xx");
    const seed = id.charCodeAt(0) || 80;
    const seed2 = id.charCodeAt(1) || 50;
    const price = listing.price || 0;
    const sqft = listing.sqft || 1;
    const baths = listing.baths || 1;
    return {
      pricePerSqft: Math.round(price / sqft),
      monthlyFees: Math.round(price * 0.0007),
      monthlyTaxes: Math.round(price * 0.0004),
      annualTaxes: Math.round(price * 0.0004) * 12,
      acres: Math.max(1, Math.floor(sqft / 4000)),
      fullBaths: baths,
      partialBaths: Math.max(0, Math.floor(baths / 2) - 1),
      yearBuilt: 2004 + (seed % 16),
      daysPosted: 20 + (seed % 55),
      listingId: "AHC" + (id + "00000").slice(0,5).toUpperCase(),
      schoolDist: "School District " + (1 + (seed % 9)),
      photoCount: 9 + (seed2 % 6),
      thumbHues: [
        200 + (seed % 60),
        180 + (seed2 % 80),
        30 + (seed % 30),
        260 + (seed2 % 40),
        140 + (seed % 50)
      ]
    };
  }

  function fmtPrice(p){ return "$" + Number(p||0).toLocaleString(); }
  function fmtNum(n){ return Number(n||0).toLocaleString(); }

  function getQuery(name){
    const u = new URL(window.location.href);
    return u.searchParams.get(name) || "";
  }

  window.AFFINITY = { loadListings, findListing, synth, fmtPrice, fmtNum, getQuery };
})();
