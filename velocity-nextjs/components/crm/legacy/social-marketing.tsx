"use client";
// @ts-nocheck
/* eslint-disable */
// Verbatim port of crm/js/social-marketing.jsx. In the original, React
// hooks (useState, useEffect, useMemo, useRef) and Ic came from scripts
// loaded earlier in velocity_crm.html (Babel-transformed inline scripts
// share top-level scope). In the new Vite app we import them explicitly.
//
// window.vSocialApi / window.vApi are wired by main.tsx at app boot
// (see crm/app/src/main.tsx), so legacy `window.X` calls continue to work.

import React, { useState, useEffect, useMemo, useRef, useLayoutEffect, useCallback } from 'react';
import ReactDOM from 'react-dom';
import { Ic } from '@/components/crm/Ic';
import { Tip, Toast, Modal, useDrop } from './ui';
import { vSocialApi, vApi } from '@/lib/crm/client';

// social-marketing.jsx — Social Marketing surface for Velocity CRM.
//
// Phase 1 of the Listing → Social workflow (see docs/Social Media
// Project Plan.pdf). Built to beat Luxury Presence's recent feature
// drop on three axes:
//
//   1. CINEMATIC MOTION  — every photo gets a Ken Burns pass tailored
//      to its content (slow zoom-in, gentle pan), with crossfades
//      between photos. Reads as "video" without being one.
//   2. INTELLIGENT SEQUENCING — photos play in a real-estate story
//      arc: exterior → entry → main living → kitchen → bedrooms →
//      outdoor → dusk. Even with deterministic photo assignment,
//      the order tells a tour story.
//   3. AGENT-VOICE COPY — platform-specific patterns that read like
//      a real agent wrote them, NOT a ChatGPT fill-in. Multiple
//      template variants per platform; the agent edits inline.
//
// What ships in v1:
//   • SocialMarketingPage  — list of recent posts + create CTA
//   • ListingPickerModal   — pick which listing to feature
//   • SocialPostGenerator  — 3-panel modal (preview / copy / actions)
//   • generatePostCopy()   — mock AI text generation per platform
//   • Animated post preview (CSS-only, 9:16 / 1:1 / 16:9 toggle)
//   • Per-platform editable copy + copy-to-clipboard + deep links
//   • localStorage history of generated posts
//
// Deferred to v2 / Phase 2:
//   • Real Claude/OpenAI generation (currently mocked)
//   • MP4 export of the animated preview
//   • OAuth + direct posting (Meta, TikTok)
//   • Photo reordering UI
//   • Multiple "vibe" presets (Luxury / Energetic / Lifestyle)
//   • Agent watermark / brand stamp

// ── Storage ────────────────────────────────────────────────────────
// Recent posts persist in localStorage so the agent's history
// survives reloads. The shape mirrors what we'll write to a real
// posts table when the DB dev arrives — listingId, perPlatformCopy,
// timestamp, primaryPhoto for the thumbnail.
const SOCIAL_STORAGE_KEY="velocity:social-posts";
// Seeded-once flag — set after the first auto-seed so we don't keep
// re-seeding posts the user has intentionally deleted. Reset Demo
// Data clears both this flag and the posts list so testers get a
// fresh seeded state on reset.
const SOCIAL_SEEDED_KEY="velocity:social-posts-seeded";
// Hard cap on photos per social post. Capped at 8 for three reasons:
// (1) Instagram Reels / TikTok / YouTube Shorts engagement peaks at
// 5-10 photos per video — viewer retention drops noticeably beyond
// that. (2) Total video length stays predictable: at the 8-photo cap,
// even the slowest "luxury" tone (7s/photo) tops out at 63s, fitting
// every platform's hard limits. (3) Most competitor tools (BombBomb,
// Animoto, Coffee & Contracts, Listing Copilot) cluster around 5-10
// photos as their typical reel count. Enforced both at the picker
// (can't select a 9th photo) AND at initial selection (when the post
// modal opens with a fresh listing, take the first 8 photos).
const MAX_POST_PHOTOS=8;

// ── Photo quality grading (no AI, no API cost) ─────────────────────
// Three free signals computed in the browser:
//   1. Resolution — image.naturalWidth/Height after load. Anything
//      with a short side < 1200px will look soft after our 3072px
//      render pipeline upscale.
//   2. Bytes/pixel — Content-Length / (w × h). Below ~0.07 indicates
//      heavy compression that shows up as blocky artifacts when
//      motion runs across the image.
//   3. Aspect ratio — portrait or near-square photos on a 9:16
//      canvas have little horizontal slack for the pan patterns to
//      sweep through, so motion looks static.
//
// Used to (a) auto-skip flagged photos when picking the default 8 on
// modal open, and (b) show a small ⚠ badge on flagged photos so the
// agent can swap them out. Zero per-photo cost, no API calls, no data
// leaves the agent's browser.
//
// Cached at module level keyed by URL. Same listing opened in 5 modals
// = grading runs once. Cache survives until page reload, which is
// long enough — listings don't change their photos within a session.
const _photoGradeCache=new Map();

function gradePhoto(url){
  if(_photoGradeCache.has(url))return _photoGradeCache.get(url);
  const promise=(async()=>{
    try{
      // Run dimension load + size HEAD in parallel — independent.
      const [dims,sizeBytes]=await Promise.all([
        new Promise((res,rej)=>{
          const img=new Image();
          img.onload=()=>res({w:img.naturalWidth,h:img.naturalHeight});
          img.onerror=()=>rej(new Error("img load failed"));
          img.src=url;
        }),
        (async()=>{
          try{
            const r=await fetch(url,{method:"HEAD"});
            return parseInt(r.headers.get("content-length")||"0",10);
          }catch{return 0;}
        })(),
      ]);
      const minDim=Math.min(dims.w,dims.h);
      const pixels=dims.w*dims.h;
      const bpp=pixels>0?sizeBytes/pixels:0;
      const ar=dims.h>0?dims.w/dims.h:1;
      const issues=[];
      // Resolution thresholds tuned for our 9:16 canvas (1080×1920)
      // upscaled to 3072 during render-side photo cache:
      //   < 800px short side  → very low, will be soft even after lanczos3
      //   < 1200px short side → low, marginal sharpness in zoom
      if(minDim<800)issues.push("Very low resolution");
      else if(minDim<1200)issues.push("Low resolution");
      // Heavy compression. Skip the check when HEAD didn't return
      // a Content-Length (some CDNs strip it for cached resources) —
      // bpp=0 means "unknown, don't penalize."
      if(bpp>0&&bpp<0.07)issues.push("Heavy compression");
      // Aspect — anything narrower than 1.2 (taller than 5:6 landscape)
      // gives < 30% horizontal slack on a 9:16 canvas, motion looks
      // static. Portrait (<1.0) is worse.
      if(ar<0.95)issues.push("Portrait — pan motion will look static");
      else if(ar<1.2)issues.push("Near-square — limited pan motion");
      // Category for the badge:
      //   good       — no issues, no badge
      //   borderline — one minor issue (single yellow ⚠)
      //   poor       — two or more issues OR resolution very low (red ⚠)
      //   portrait   — special-cased so the badge tooltip explains why
      //                motion looks slow on this one
      let category="good";
      if(issues.length>0){
        if(ar<0.95)category="portrait";
        else if(minDim<800||issues.length>=2)category="poor";
        else category="borderline";
      }
      return{url,dims,sizeBytes,bpp,ar,issues,category};
    }catch{
      return{url,category:"unknown",issues:["could not load"]};
    }
  })();
  _photoGradeCache.set(url,promise);
  return promise;
}

// Grade all photos in parallel. Returns array of grade objects (or
// "unknown" placeholders for ones that failed to load).
async function gradePhotos(urls){
  if(!urls||urls.length===0)return [];
  return Promise.all(urls.map(u=>gradePhoto(u)));
}

// Helper: pick first N indices that are NOT in a "skip" set, then
// pad with skipped ones if we run out. Used to auto-select first
// 8 unflagged photos with fallback to flagged-but-not-portrait if
// the listing is short on good photos.
function pickFirstUnflagged(grades,n){
  const flagged=new Set();
  grades.forEach((g,i)=>{
    if(g&&(g.category==="poor"||g.category==="portrait"))flagged.add(i);
  });
  const out=[];
  // Pass 1: unflagged photos in source order
  for(let i=0;i<grades.length&&out.length<n;i++){
    if(!flagged.has(i))out.push(i);
  }
  // Pass 2: fill from flagged if we ran out of clean photos
  for(let i=0;i<grades.length&&out.length<n;i++){
    if(flagged.has(i))out.push(i);
  }
  return out;
}
// ── Legacy localStorage persistence (kept as fallback) ──────────────────────
// Posts now live in the CRM DB via window.vSocialApi. These localStorage
// helpers stay around as a graceful-degradation path: if the API is
// unreachable (CRM API down, offline development), reads return the last
// known state from localStorage. Writes are best-effort to both API and
// localStorage so the composer keeps working even when the network is
// flaky. When LOCAL_FALLBACK_ENABLED is flipped off (see below), this
// path is fully retired.
const LOCAL_FALLBACK_ENABLED=true;
function loadSocialPosts(){
  try{
    const raw=localStorage.getItem(SOCIAL_STORAGE_KEY);
    if(raw){const list=JSON.parse(raw);if(Array.isArray(list))return list;}
    if(localStorage.getItem(SOCIAL_SEEDED_KEY)==="1")return[];
    if(typeof SEED_SOCIAL_POSTS_FACTORY==="function"){
      const seeded=SEED_SOCIAL_POSTS_FACTORY();
      if(Array.isArray(seeded)&&seeded.length){
        localStorage.setItem(SOCIAL_STORAGE_KEY,JSON.stringify(seeded));
        localStorage.setItem(SOCIAL_SEEDED_KEY,"1");
        return seeded;
      }
    }
    return[];
  }catch{return[];}
}
function saveSocialPostToStorage(post){
  try{
    const list=loadSocialPosts();
    const updated=[post,...list.filter(p=>p.id!==post.id)].slice(0,100);
    localStorage.setItem(SOCIAL_STORAGE_KEY,JSON.stringify(updated));
  }catch(e){console.warn("[social] localStorage save failed:",e);}
}
function deleteSocialPostFromStorage(id){
  try{
    const list=loadSocialPosts().filter(p=>p.id!==id);
    localStorage.setItem(SOCIAL_STORAGE_KEY,JSON.stringify(list));
  }catch{}
}

// ── API-backed persistence (primary) ────────────────────────────────────────
// Wraps window.vSocialApi with try/catch and a localStorage fallback so
// the composer keeps working even if the CRM API is down. Legacy
// localStorage posts (with 'sp_*' string ids) are migrated lazily on
// first save — they get re-created server-side with a fresh UUID.
function isApiPostId(id){
  return typeof id==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
}
// Strip fields the server owns / rejects (id on create, server-managed
// timestamps, the embedded publishes array on read-back).
function postBodyForApi(post){
  const{id,createdAt,updatedAt,deletedAt,publishes,orgId,agentId,firstPublishedAt,...rest}=post||{};
  // Filter undefined so PATCH semantics stay clean (undefined = "don't touch").
  const out={};
  for(const k of Object.keys(rest))if(rest[k]!==undefined)out[k]=rest[k];
  return out;
}
async function loadSocialPostsAsync(){
  if(!window.vSocialApi){
    return LOCAL_FALLBACK_ENABLED?loadSocialPosts():[];
  }
  try{
    const r=await window.vSocialApi.listPosts({limit:100});
    const apiPosts=Array.isArray(r?.data)?r.data:[];
    // The legacy "if API is empty, re-push localStorage" auto-seed was
    // removed May 2026. It caused a bad failure mode: after an agent
    // wiped posts from the DB (e.g., via SQL or a future bulk-delete
    // UI), the next page-load would silently re-create every post
    // that lived in localStorage from earlier testing — sometimes
    // dozens of them — and they'd all try to render. Agents reported
    // it as "I deleted my posts but a grid full of failed renders
    // came back."
    //
    // The API is now the canonical source. localStorage is read-only
    // here for the offline-fallback case (no API). If an empty grid
    // is wanted, just don't seed — the agent creates posts manually.
    return apiPosts;
  }catch(e){
    console.warn("[social] API list failed, falling back to localStorage:",e?.message||e);
    return LOCAL_FALLBACK_ENABLED?loadSocialPosts():[];
  }
}
async function saveSocialPostAsync(post){
  // Always update localStorage too — gives offline resilience and keeps
  // the legacy fallback in sync. Cheap (single JSON write).
  if(LOCAL_FALLBACK_ENABLED)saveSocialPostToStorage(post);
  if(!window.vSocialApi)return post;
  try{
    const body=postBodyForApi(post);
    if(isApiPostId(post.id)){
      const updated=await window.vSocialApi.updatePost(post.id,body);
      return updated||post;
    }
    // Fresh / legacy 'sp_*' id → create on the API; mutate the post id
    // in place so subsequent saves PATCH the same row instead of
    // re-creating. Caller is expected to retain the post reference.
    const created=await window.vSocialApi.createPost(body);
    if(created&&created.id){post.id=created.id;}
    return created||post;
  }catch(e){
    console.warn("[social] API save failed (localStorage still updated):",e?.message||e);
    return post;
  }
}
async function deleteSocialPostAsync(id){
  if(LOCAL_FALLBACK_ENABLED)deleteSocialPostFromStorage(id);
  if(!window.vSocialApi)return;
  if(!isApiPostId(id))return;   // legacy id only existed in localStorage
  try{await window.vSocialApi.deletePost(id);}
  catch(e){console.warn("[social] API delete failed:",e?.message||e);}
}

// ── Money formatter ────────────────────────────────────────────────
// "$3,750,000" for the body, "$3.75M" for short-form posts (X, IG).
function fmtMoney(p){
  if(!p&&p!==0)return"";
  return"$"+p.toLocaleString("en-US");
}
function fmtMoneyShort(p){
  if(!p&&p!==0)return"";
  if(p>=1000000)return"$"+(p/1000000).toFixed(p%1000000===0?0:2).replace(/\.?0+$/,"")+"M";
  if(p>=1000)return"$"+Math.round(p/1000)+"K";
  return"$"+p;
}

// ── Mock AI copy generator ─────────────────────────────────────────
// Real Claude/OpenAI integration goes here in Phase 2. For now this
// produces convincing platform-tailored output from listing data.
// Multiple variants per platform; pick one randomly so "Regenerate"
// produces different copy.
function pick(arr){return arr[Math.floor(Math.random()*arr.length)];}

function generateInstagramCopy(L){
  // Short, emoji-heavy, hashtag-rich. Real estate IG accounts lean
  // into vibe over detail.
  const openers=["✨ JUST LISTED ✨","🏡 NEW LISTING","🔑 New on the market","🌟 Just hit the market","Welcome home →"];
  const closers=["Tap the bio to learn more.","DM for a private tour.","Schedule a showing — link in bio.","Reach out to make it yours."];
  const hashtagPools={
    luxury:"#LuxuryRealEstate #LuxuryLiving #DreamHome #HighEnd",
    modern:"#ModernHome #DesignLover #InteriorInspo",
    classic:"#TimelessDesign #ClassicHome #CharmAndCharacter",
    location:`#${(L.city||"").split(",")[0].replace(/\s+/g,"")}RealEstate #${(L.city||"").split(",")[0].replace(/\s+/g,"")}Homes`,
  };
  const tier=L.price>=5000000?"luxury":L.price>=2000000?"modern":"classic";
  const hashtags=`${hashtagPools[tier]} ${hashtagPools.location} #JustListed #NewListing #ForSale`;
  const bedsStr=L.beds?`${L.beds} bed`:"";
  const bathsStr=L.baths?`${L.baths} bath`:"";
  const sqftStr=L.sqft?`${L.sqft.toLocaleString()} sqft`:"";
  const stats=[bedsStr,bathsStr,sqftStr].filter(Boolean).join(" | ");
  return `${pick(openers)}\n\n${stats}\nOffered at ${fmtMoneyShort(L.price)}\n\n📍 ${L.addr}\n${L.city}\n\n${pick(closers)}\n\n${hashtags}`;
}

function generateFacebookCopy(L){
  // Conversational, warm, medium length. Facebook is the "tell me a story" platform.
  const openers=[
    `Just listed and I'm so excited to share this one! 🏡`,
    `New on the market today — and worth a closer look. 🌟`,
    `Friends — wanted you to be the first to see this one. 🔑`,
  ];
  const middles=[
    `This ${L.type.toLowerCase()} at ${L.addr} offers ${L.beds||"—"} bedrooms, ${L.baths||"—"} baths, and ${L.sqft?L.sqft.toLocaleString()+" sqft":"generous square footage"}.`,
    `Located at ${L.addr} in ${L.city}, this ${L.type.toLowerCase()} features ${L.beds||"multiple"} bedrooms, ${L.baths||"multiple"} baths${L.sqft?", and "+L.sqft.toLocaleString()+" sqft of beautifully appointed space":""}.`,
  ];
  const closers=[
    `Listed at ${fmtMoney(L.price)} — and it won't last long. Want a private tour? Send me a message and I'll set it up.`,
    `Offered at ${fmtMoney(L.price)}. The location, the layout, the light — it's all here. Comment or DM if you want to see it in person.`,
  ];
  return `${pick(openers)}\n\n${pick(middles)}\n\n${pick(closers)}`;
}

function generateXCopy(L){
  // Concise. ≤280 chars, dense info, one CTA.
  const lines=[];
  lines.push("NEW LISTING 🏡");
  const stats=[];
  if(L.beds)stats.push(`${L.beds}BR`);
  if(L.baths)stats.push(`${L.baths}BA`);
  if(L.sqft)stats.push(`${L.sqft.toLocaleString()} sqft`);
  if(stats.length)lines.push(stats.join(" / ")+" "+L.type);
  lines.push(`📍 ${L.addr}, ${(L.city||"").split(",")[0]}`);
  lines.push(`💰 ${fmtMoneyShort(L.price)}`);
  lines.push("DM for a showing →");
  return lines.join("\n");
}

function generateEmailCopy(L,contactName){
  // Email is longer-form. Include a personal opener, the core listing
  // facts, a "why it stands out" beat, and a concrete CTA. Subject
  // line written to drive open rate without being clickbait.
  const greet=contactName?`Hi ${contactName.split(" ")[0]},`:`Hi there,`;
  const subject=`New listing in ${(L.city||"").split(",")[0]}: ${L.type} at ${L.addr} — ${fmtMoney(L.price)}`;
  const intros=[
    `I wanted to share a new listing I think you'll love.`,
    `Just listed — and based on what we've talked about, I had to send this your way.`,
    `New to the market today; thought of you immediately.`,
  ];
  const body=`${greet}\n\n${pick(intros)}\n\n📍 ${L.addr}\n     ${L.city}\n\nThe details:\n  • ${L.beds||"—"} bedrooms\n  • ${L.baths||"—"} bathrooms\n  • ${L.sqft?L.sqft.toLocaleString()+" sqft":"Generous square footage"}\n  • ${L.type}\n  • Offered at ${fmtMoney(L.price)}\n\nIf you'd like to walk through, I can set up a private showing this week. Just reply to this email or give me a call.\n\nTalk soon,`;
  return{subject,body};
}

function generatePostCopy(listing,contactName){
  return{
    instagram:generateInstagramCopy(listing),
    facebook:generateFacebookCopy(listing),
    x:generateXCopy(listing),
    email:generateEmailCopy(listing,contactName),
  };
}

// Universal caption — written once, posted everywhere. Hybrid of
// the IG / FB style (emoji-friendly opener, clean stats, location
// pin, hashtag tail) that works across Instagram, Facebook, and
// TikTok without modification. The character cap is platform-aware:
// see computeCaptionMax() — the lowest hard cap among the selected
// platforms wins, so the agent never publishes a caption that any
// selected platform would reject.
//
// The earlier per-platform tabs were over-engineered — agents
// post the same content everywhere in real life. Single caption
// matches the real workflow.
// Caption sizing model (two-tier, mirrors narration):
//   • CAPTION_BUDGET — recommended length, matches what every real-
//     estate template service ships (Coffee & Contracts, Listings-to-
//     Leads, HighNote, BoomTown all land in the 150–400 range). Past
//     this the counter goes amber: still publishable, but feed views
//     on the stricter platforms start truncating with "…more".
//   • Hard cap — the publish limit of the STRICTEST selected platform.
//     Past this the platform itself rejects the post. Counter goes
//     red and shows the Max number; hidden the rest of the time so
//     it doesn't compete with the recommended number visually.
const CAPTION_BUDGET=350;
const CAPTION_HARD_CAPS={instagram:2200,facebook:63206,tiktok:2200};
const DEFAULT_CAPTION_MAX=2200;
function computeCaptionMax(selectedPlatforms){
  if(!selectedPlatforms||!selectedPlatforms.size)return DEFAULT_CAPTION_MAX;
  let min=Infinity;
  for(const p of selectedPlatforms){
    const cap=CAPTION_HARD_CAPS[p];
    if(typeof cap==="number"&&cap<min)min=cap;
  }
  return min===Infinity?DEFAULT_CAPTION_MAX:min;
}
// Build the listing's public-facing URL — what the caption's "View
// listing" link points to. Today this targets the simulated website's
// affinity_listing.html; production hands off to whatever live URL
// the broker site exposes (LD_PP / portfolio link). Falls back to
// the broker root if a listing id isn't available, so the URL is
// never broken-looking.
function generateListingUrl(L){
  if(!L||!L.id)return"https://gabriels.com/listings/";
  return `https://gabriels.com/listings/${encodeURIComponent(L.id)}`;
}

// Map the listing's MLS status field to a marketing-grade caption
// tagline. The opener has to be accurate — agents lose trust fast if a
// post says "JUST LISTED" on a property that's actually under contract.
// Falls back to "FEATURED LISTING" for any status we don't have a
// specific marketing line for (incl. null/empty MLS data), which is
// always factually safe to say.
function captionOpenerForStatus(status){
  switch((status||"").toLowerCase()){
    case "listed":    return "✨ JUST LISTED ✨";
    case "reduced":   return "💰 PRICE REDUCED";
    case "increased": return "📈 PRICE UPDATE";
    case "contract":  return "🔒 UNDER CONTRACT";
    case "sold":      return "🎉 SOLD";
    case "pending":   return "⏳ SALE PENDING";
    default:          return "⭐ FEATURED LISTING";
  }
}
function generateUniversalCaption(L){
  const stats=[];
  if(L.beds)stats.push(`${L.beds} bed`);
  if(L.baths)stats.push(`${L.baths} bath`);
  if(L.sqft)stats.push(`${L.sqft.toLocaleString()} sqft`);
  const statLine=stats.join(" | ");
  const tier=L.price>=5000000?"luxury":L.price>=2000000?"modern":"classic";
  const hashtagPools={
    luxury:"#LuxuryRealEstate #LuxuryLiving #DreamHome #HighEnd",
    modern:"#ModernHome #DesignLover #NewListing",
    classic:"#TimelessDesign #ClassicHome #JustListed",
  };
  const cityClean=(L.city||"").split(",")[0].replace(/\s+/g,"");
  const hashtags=`${hashtagPools[tier]} #${cityClean}RealEstate #ForSale`;
  const closers=[
    "DM for a private tour.",
    "Reach out to make it yours.",
    "Schedule a showing today.",
  ];
  // URL line: lives BETWEEN the closer and the hashtags. Why there?
  // Hashtags push the link out of the visible preview on most feeds;
  // putting the URL just-above-hashtags keeps it visible while
  // remaining clickable on Facebook. Instagram/TikTok don't
  // render it as a link (platform restriction) — agents handle those
  // via "Link in Bio" using the smart-link feature (Phase 2).
  const url=generateListingUrl(L);
  return `${captionOpenerForStatus(L.status)}\n\n${statLine}\nOffered at ${fmtMoneyShort(L.price)}\n\n📍 ${L.addr}\n${L.city}\n\n${pick(closers)}\n${url}\n\n${hashtags}`;
}

// ── Voiceover narration generator ──────────────────────────────────
// Produces a 30-45 second narration script (~150-250 words) for the
// listing — agent can preview, edit, regenerate. Phase 2 ships the
// script + selected voice to the backend, which calls Microsoft
// Azure Speech Service to synthesize the MP3 and mixes it under the
// post's animation. For the demo the agent can preview using the
// browser's SpeechSynthesis API (quality varies by OS — production
// uses Azure consistently).
// Compute the narration character budget from video duration. Speaking
// rate is ~150 wpm ≈ 750 chars/min ≈ 12.5 chars/sec for typical TTS;
// we target 85% of that to leave breathing room (intentional pauses,
// slight rate variation between voices). Floored at 60 so even very
// short videos generate something usable rather than a stub.
// ── Stage 8 compliance lint panel ─────────────────────────────────────────
// Renders below caption / narration textareas after the agent clicks
// "Check FHA". Three visual states:
//   - issues.length === 0 → small green confirmation strip
//   - issues.length  >  0 → list of issue cards (severity-colored, with
//     snippet, reason, suggested rewrite, and an Apply button that does
//     an in-place search/replace)
//   - stale === true      → amber strip prompting the agent to re-check,
//     since they've edited since the last lint
// onApply: (issue) => void — applies the suggestion in place.
// onRecheck: () => void — re-runs the lint with current text.
// onDismiss: () => void — clears the panel.
function LintPanel({issues,mock,stale,onApply,onRecheck,onDismiss}){
  // Severity → border + accent color. Matches the rest of the dark UI
  // (#ef4444 red high, #f59e0b amber medium, #64748b slate low).
  const colorBySev={high:"#ef4444",medium:"#f59e0b",low:"#64748b"};
  const labelBySev={high:"FHA VIOLATION",medium:"RISKY LANGUAGE",low:"STYLE"};
  // Clean state (no issues found) — collapsed strip with a check icon.
  if(!issues.length){
    return (
      <div style={{marginTop:10,display:"flex",alignItems:"center",justifyContent:"space-between",padding:"10px 12px",background:"rgba(16,185,129,.10)",border:"1px solid rgba(16,185,129,.35)",borderRadius:8,fontSize:11,color:"#10b981",fontWeight:600,letterSpacing:".2px"}}>
        <span style={{display:"inline-flex",alignItems:"center",gap:6}}>
          <span style={{width:14,height:14,borderRadius:"50%",background:"#10b981",display:"inline-flex",alignItems:"center",justifyContent:"center",color:"#fff",fontSize:9,fontWeight:900}}>✓</span>
          No Fair Housing concerns found{mock?" (regex check)":""}
        </span>
        <button onClick={onDismiss} style={{background:"transparent",border:"none",color:"#64748b",cursor:"pointer",padding:"2px 6px",fontSize:11,fontWeight:600}} title="Dismiss">×</button>
      </div>
    );
  }
  return (
    <div style={{marginTop:10,display:"flex",flexDirection:"column",gap:6}}>
      {/* Header strip — issue count + recheck/dismiss actions. */}
      <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",padding:"8px 12px",background:"rgba(239,68,68,.08)",border:"1px solid rgba(239,68,68,.35)",borderRadius:8,fontSize:11,color:"#fca5a5",fontWeight:700,letterSpacing:".2px"}}>
        <span>{issues.length} Fair Housing issue{issues.length===1?"":"s"} to review{mock?" (regex check)":""}</span>
        <span style={{display:"inline-flex",gap:6}}>
          {stale&&(<button onClick={onRecheck} style={{background:"#0f1720",border:"1px solid rgba(245,158,11,.5)",color:"#f59e0b",cursor:"pointer",padding:"3px 8px",fontSize:10,fontWeight:700,borderRadius:4,letterSpacing:".2px"}}>Re-check</button>)}
          <button onClick={onDismiss} style={{background:"transparent",border:"none",color:"#64748b",cursor:"pointer",padding:"2px 6px",fontSize:14,fontWeight:600}} title="Dismiss">×</button>
        </span>
      </div>
      {/* Per-issue cards. Severity color drives the left border accent
          so the eye picks out reds before yellows. */}
      {issues.map((issue,idx)=>{
        const c=colorBySev[issue.severity]||"#64748b";
        return (
          <div key={idx} style={{padding:"10px 12px",background:"#0f1720",border:"1px solid #2d2640",borderLeft:`3px solid ${c}`,borderRadius:6,fontSize:11.5,color:"#cbd5e1",lineHeight:1.5}}>
            <div style={{display:"flex",alignItems:"center",gap:8,marginBottom:6}}>
              <span style={{fontSize:9,fontWeight:800,letterSpacing:".5px",color:c,background:`${c}22`,padding:"2px 6px",borderRadius:3}}>{labelBySev[issue.severity]||issue.severity?.toUpperCase()}</span>
              {issue.category&&(<span style={{fontSize:9,color:"#64748b",letterSpacing:".3px",textTransform:"uppercase"}}>{issue.category}</span>)}
            </div>
            <div style={{marginBottom:4}}>
              <span style={{color:"#94a3b8"}}>Flagged: </span>
              <span style={{color:"#fbbf24",fontWeight:600}}>&ldquo;{issue.snippet}&rdquo;</span>
            </div>
            <div style={{color:"#94a3b8",marginBottom:6}}>{issue.reason}</div>
            <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",gap:10,padding:"6px 8px",background:"rgba(90,82,224,.08)",border:"1px dashed rgba(90,82,224,.4)",borderRadius:4}}>
              <span style={{flex:1,minWidth:0,color:"#cbd5e1"}}><span style={{color:"#5a52e0",fontWeight:700}}>Suggestion: </span>{issue.suggestion}</span>
              <button onClick={()=>onApply(issue)} style={{background:"#5a52e0",border:"none",color:"#fff",cursor:"pointer",padding:"4px 10px",fontSize:10,fontWeight:700,borderRadius:4,letterSpacing:".3px",whiteSpace:"nowrap"}}>Apply</button>
            </div>
          </div>
        );
      })}
    </div>
  );
}

function computeNarrationBudget({tone,photoCount}){
  // Slot values MUST match TONE_PRESETS (this file) and
  // SLOT_MS_BY_TONE (render/timing.ts). Schema column is `tone`;
  // UI labels show Slow/Medium/Fast.
  const slot=tone==="energetic"?6000:tone==="luxury"?9000:7500;
  const photos=Math.max(1,photoCount||8);
  // Total video duration uses the SAME math as the render now
  // (preview/render parity): photos × slot - (photos-1) × overlap.
  // Dropped the old `+1 end-card slot` because the rendered MP4
  // doesn't include one — narration was being budgeted for a
  // phantom slot of empty time.
  const overlap=slot*0.20;
  const loopSec=Math.round((photos*slot-Math.max(0,photos-1)*overlap)/1000);
  // Budget = 70% of the loop. Leaves ~30% of the video as music-
  // only space for the agent to ADD content (call to action, agent
  // intro, etc.) without going over. Was 85% which left almost no
  // editing room.
  // 12.5 = approximate chars-per-second of natural speech at medium rate.
  return Math.max(60,Math.round(loopSec*12.5*0.70));
}

// Narration generator — now budget-aware. Builds the script from
// prioritized chunks (opening → stats → highlight → price → close)
// and concatenates as many as fit under `budgetChars`. The OPENING is
// always included (otherwise the narration starts mid-sentence); every
// other chunk is added only if its addition stays within budget. If
// nothing else fits we trim the opening at the last sentence boundary.
//
// `budgetChars` is the soft target — we never go OVER even if it means
// dropping the close. Real estate TTS that runs past the loop sounds
// broken on every social platform, so under-budget is always preferred.
function generateNarrationScript(listing,budgetChars){
  // Default budget = 8 photos + cinematic tone (most common starting
  // state). Caller passes a budget to override on regenerate.
  const budget=typeof budgetChars==="number"?budgetChars:computeNarrationBudget({tone:"cinematic",photoCount:8});
  const opens=[
    `Welcome to ${listing.addr}.`,
    `Step inside ${listing.addr}.`,
    `Allow me to introduce ${listing.addr}.`,
    `Now showing — ${listing.addr}.`,
  ];
  const stats=[];
  if(listing.beds)stats.push(`${listing.beds} bedroom${listing.beds>1?"s":""}`);
  if(listing.baths)stats.push(`${listing.baths} bath${listing.baths>1?"s":""}`);
  const statLine=stats.length?`Featuring ${stats.join(" and ")}`:"A standout offering";
  const sqftLine=listing.sqft?`across ${listing.sqft.toLocaleString()} square feet of refined living space.`:"in an exceptional setting.";
  const highlights=[
    `Located in ${listing.city}, this ${listing.type.toLowerCase()} represents a rare opportunity.`,
    `This ${listing.type.toLowerCase()} in ${listing.city} brings together craftsmanship, design, and an unbeatable address.`,
    `Set in ${listing.city}, this ${listing.type.toLowerCase()} delivers the lifestyle today's buyers are seeking.`,
  ];
  // Shorter alternatives for tight budgets — we fall through to these
  // if the standard highlight wouldn't fit. Same idea, half the words.
  const highlightsShort=[
    `A rare ${listing.city} ${listing.type.toLowerCase()}.`,
    `Refined ${listing.type.toLowerCase()} in ${listing.city}.`,
  ];
  const priceLine=listing.price?`Offered at ${fmtMoney(listing.price)}.`:"Inquire for pricing.";
  const closes=[
    `Reach out today to schedule your private tour.`,
    `Get in touch to make this home yours.`,
    `Contact me for a private showing — opportunities like this don't last.`,
    `Let's tour together — call or message anytime.`,
  ];
  // Tighter close fallback for short videos.
  const closesShort=[
    `Schedule your private tour today.`,
    `Reach out for a showing.`,
    `Inquire for a private tour.`,
  ];
  // Lifestyle / feature lines that fill remaining budget when we have
  // room. These are added ONLY if there's space after the core script
  // (open + stats + highlight + price + close) — agents don't want
  // padding when the video is short, but a 32s video reads thin without
  // them. Drawn from a generic real-estate-luxury vocabulary so they
  // work for any listing without specific MLS feature data.
  const fillers=[
    `Every detail has been considered.`,
    `Designed for those who appreciate the finer things.`,
    `A residence that defines its category.`,
    `Where architectural integrity meets modern living.`,
    `Bright, open, and unmistakably elevated.`,
    `Crafted with care, finished with intention.`,
    `Spaces that invite, surfaces that endure.`,
    `Quietly distinguished from the moment you arrive.`,
  ];
  // Build incrementally — never exceed budget. tryAdd appends only if
  // the result still fits; otherwise the chunk is dropped.
  const parts=[pick(opens)]; // opening always included
  const tryAdd=(chunk)=>{
    if(!chunk)return false;
    const next=parts.concat(chunk).join(" ");
    if(next.length<=budget){parts.push(chunk);return true;}
    return false;
  };
  tryAdd(`${statLine} ${sqftLine}`);
  // Highlight: try standard, fall through to short, fall through to skip.
  if(parts.concat(pick(highlights)).join(" ").length<=budget){
    tryAdd(pick(highlights));
  }else{
    tryAdd(pick(highlightsShort));
  }
  tryAdd(priceLine);
  // Close: prefer full close, fall through to short close.
  if(parts.concat(pick(closes)).join(" ").length<=budget){
    tryAdd(pick(closes));
  }else{
    tryAdd(pick(closesShort));
  }
  // Filler pass — only runs if we still have meaningful budget remaining
  // (>40 chars, roughly enough for one more sentence). Insert before the
  // close line so the script ends on the call-to-action, not on filler.
  // Picks from filler pool without repetition until budget is ~95% used.
  const closeLine=parts[parts.length-1];
  const used=parts.slice(0,-1);
  const usedFillers=new Set();
  while(true){
    const remaining=budget-(used.concat(closeLine).join(" ").length);
    if(remaining<40)break;
    const candidates=fillers.filter(f=>!usedFillers.has(f)&&f.length<=remaining-1);
    if(!candidates.length)break;
    const next=pick(candidates);
    if(used.concat(next,closeLine).join(" ").length>budget)break;
    used.push(next);
    usedFillers.add(next);
  }
  parts.length=0;
  parts.push(...used,closeLine);
  let out=parts.join(" ");
  // Final guard — if even the opening blew the budget (very short
  // video + long address), trim at last sentence break. Never cut
  // mid-word; better to ship a slightly-shorter line than garbled audio.
  if(out.length>budget){
    const cut=out.slice(0,budget);
    const lastDot=Math.max(cut.lastIndexOf("."),cut.lastIndexOf("!"),cut.lastIndexOf("?"));
    out=lastDot>20?cut.slice(0,lastDot+1):cut.replace(/\s+\S*$/,"")+"…";
  }
  return out;
}

// Voice presets — production maps these to specific Microsoft Azure
// neural voice names. The browser-TTS preview attempts to match
// each preset to the closest voice available on the agent's machine
// (so Mac agents hear something close to the production voice; Win
// agents get a rougher approximation).
// Curated 10-voice set, 5 female + 5 male. Each voice has a gender
// field so the accordion dropdown can group them; descriptor is the
// secondary label shown next to the name ("Aria — Professional"
// instead of just "Aria"). British voices (Sonia, Ryan) are en-GB-*
// — included because high-end / luxury listings often benefit from a
// refined accent. Brian + Emma replace the legacy aliases that
// previously redirected to other voices.
const VOICE_PRESETS=[
  {value:"none",     label:"None",     descriptor:"",             gender:"none"},
  // ── Female (7) ──
  {value:"aria",     label:"Aria",     descriptor:"Professional", gender:"female", azure:"en-US-AriaNeural"},
  {value:"ava",      label:"Ava",      descriptor:"Casual",       gender:"female", azure:"en-US-AvaNeural"},
  {value:"cora",     label:"Cora",     descriptor:"Mature",       gender:"female", azure:"en-US-CoraNeural"},
  {value:"emma",     label:"Emma",     descriptor:"Refined",      gender:"female", azure:"en-US-EmmaNeural"},
  {value:"jenny",    label:"Jenny",    descriptor:"Warm",         gender:"female", azure:"en-US-JennyNeural"},
  {value:"michelle", label:"Michelle", descriptor:"Broadcast",    gender:"female", azure:"en-US-MichelleNeural"},
  {value:"sonia",    label:"Sonia",    descriptor:"British",      gender:"female", azure:"en-GB-SoniaNeural"},
  // ── Male (7) ──
  {value:"andrew",   label:"Andrew",   descriptor:"Deep",         gender:"male",   azure:"en-US-AndrewNeural"},
  {value:"brian",    label:"Brian",    descriptor:"Warm",         gender:"male",   azure:"en-US-BrianNeural"},
  {value:"davis",    label:"Davis",    descriptor:"Casual",       gender:"male",   azure:"en-US-DavisNeural"},
  {value:"eric",     label:"Eric",     descriptor:"Gravitas",     gender:"male",   azure:"en-US-EricNeural"},
  {value:"jason",    label:"Jason",    descriptor:"Young",        gender:"male",   azure:"en-US-JasonNeural"},
  {value:"ryan",     label:"Ryan",     descriptor:"British",      gender:"male",   azure:"en-GB-RyanNeural"},
  {value:"tony",     label:"Tony",     descriptor:"Friendly",     gender:"male",   azure:"en-US-TonyNeural"},
];

// Per-voice loudness compensation. Azure's neural voices render at
// different intrinsic loudness levels even when given the same SSML
// volume setting. Measured by analyzing the RMS of each voice sample
// against a 0 dB reference; values >1 boost quieter voices, <1
// attenuate louder ones. Used in both the in-modal audition (this
// file) and the rendered-MP4 mux (api/src/lib/audio-mux mirror).
//
// Agent feedback: "Sonia is a bit quieter than the others." The en-GB
// British voices (Sonia, Ryan) ship from Azure ~3 dB below the en-US
// set. 1.4 ≈ +3 dB linear gain, which matches them to the rest.
// 1.0 = pass through unchanged.
const VOICE_GAIN_COMPENSATION={
  // Female (7)
  aria:1.0, ava:1.0, cora:1.0, emma:1.0, jenny:1.0, michelle:1.0,
  sonia:1.4,                           // British female — +3 dB
  // Male (7)
  andrew:1.0, brian:1.0, davis:1.0, eric:1.0, jason:1.0, tony:1.0,
  ryan:1.4,                            // British male — +3 dB
};

// ── Favorites (voices + music) ─────────────────────────────────────
// Stored as localStorage so an agent's picks persist across sessions
// and tabs. Per-agent (browser-local), not per-org — different agents
// on the same laptop would share, but in practice each agent has
// their own login session/browser profile.
//
// Schema: { voices: ["aria","sonia"], music: ["lounge-1","lounge-2"] }
//   • voices — array of voice value strings (e.g. "aria")
//   • music  — array of track-id strings (e.g. "lounge-1") OR style
//              names for legacy bookmark resilience
// Empty arrays = "no favorites" → dropdowns render normally without
// the pinned Favorites section.
//
// Behavior on modal open:
//   • Voice default — first favorite (or fallback). NOT randomized;
//     voice character is a deliberate choice per-agent, randomizing
//     would feel sloppy.
//   • Music default — if 1+ favorites, RANDOMLY picked from the list
//     to give variety in the agent's social feed. If none, falls back
//     to the locked default (lounge-1 = Cinematic Time Lapse).
const FAVORITES_STORAGE_KEY="velocity-social-favorites";
function readFavorites(){
  try{
    const raw=localStorage.getItem(FAVORITES_STORAGE_KEY);
    if(!raw)return{voices:[],music:[]};
    const parsed=JSON.parse(raw);
    return{
      voices:Array.isArray(parsed.voices)?parsed.voices:[],
      music:Array.isArray(parsed.music)?parsed.music:[],
    };
  }catch{return{voices:[],music:[]};}
}
function writeFavorites(favs){
  try{localStorage.setItem(FAVORITES_STORAGE_KEY,JSON.stringify(favs));}catch{}
  // Custom event so other components in the same tab also re-read.
  // `storage` event only fires across tabs, not within one.
  try{window.dispatchEvent(new CustomEvent("velocity-favorites-change",{detail:favs}));}catch{}
}
function toggleFavorite(kind,id){
  const favs=readFavorites();
  const list=favs[kind]||[];
  const idx=list.indexOf(id);
  if(idx>=0)list.splice(idx,1);else list.push(id);
  favs[kind]=list;
  writeFavorites(favs);
  return favs;
}

// React hook — subscribe to favorites changes. Updates state when
// any star is clicked anywhere on the page (this tab or another).
function useFavorites(){
  const[favs,setFavs]=React.useState(()=>readFavorites());
  React.useEffect(()=>{
    const onChange=(e)=>setFavs(e.detail||readFavorites());
    const onStorage=(e)=>{if(e.key===FAVORITES_STORAGE_KEY)setFavs(readFavorites());};
    window.addEventListener("velocity-favorites-change",onChange);
    window.addEventListener("storage",onStorage);
    return()=>{
      window.removeEventListener("velocity-favorites-change",onChange);
      window.removeEventListener("storage",onStorage);
    };
  },[]);
  return favs;
}

// Star icon. e.stopPropagation inside the onClick so clicking the
// star doesn't also fire the parent row's onClick (which would
// select the voice/track). Gold when favorited, muted slate when
// not — both visible enough to invite clicking.
function FavoriteStar({favorited,onClick,size=14}){
  return (
    // Custom <Tip> (dark, above the icon, 300ms delay) instead of the
    // native title — matches the neighboring "Unmute" tip and won't pop
    // instantly for agents who already know the star. `portal` so it
    // escapes the scrollable dropdown's overflow instead of being clipped.
    <Tip text={favorited?"Remove from favorites":"Add to favorites"} pos="top" delay={300} portal tipStyle={{background:"#0f1720",border:"1px solid #1e293b",color:"#fff",fontWeight:600}} arrowBg="#0f1720" arrowBorder="#1e293b">
      <span
        onClick={(e)=>{e.stopPropagation();onClick();}}
        style={{cursor:"pointer",color:favorited?"#F4BD58":"rgba(148,163,184,.5)",display:"inline-flex",alignItems:"center",justifyContent:"center",transition:"color .12s, transform .12s",lineHeight:0,padding:2}}
        onMouseEnter={e=>{e.currentTarget.style.color=favorited?"#F4BD58":"#cbd5e1";e.currentTarget.style.transform="scale(1.18)";}}
        onMouseLeave={e=>{e.currentTarget.style.color=favorited?"#F4BD58":"rgba(148,163,184,.5)";e.currentTarget.style.transform="scale(1)";}}
      >
        <svg width={size} height={size} viewBox="0 0 24 24" fill={favorited?"currentColor":"none"} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>
        </svg>
      </span>
    </Tip>
  );
}

// ── Animated post preview ──────────────────────────────────────────
// Pure CSS animation: each photo gets a Ken Burns pass (slow zoom +
// gentle pan), photos crossfade between slots. Timing is controlled
// by the `--slot-duration` CSS var so we can speed up / slow down
// without re-coding. Text overlays (address, price, beds/baths,
// outro CTA) are stamped at scripted moments tied to the same
// duration cycle.
//
// Why CSS-only over canvas: zero dependencies, looks great in every
// modern browser, mobile-friendly, and easy to swap photo content
// without re-rendering. Trade-off: can't be exported as MP4 — that's
// Phase 2 (ffmpeg.wasm or server-side rendering).
// Agent end card — closing slide that follows the photo sequence.
// Why this exists: every Luxury-Presence-style listing post should
// CLOSE with the agent's brand, not just trail off after the last
// photo. Adds a recognizable end frame the viewer associates with
// the agent. We render real agent data from window.vApi when
// available; placeholder otherwise.
function resolveAgent(agentProp){
  // Prefer the explicit prop, fall back to active agent in api-client.
  if(agentProp) return agentProp;
  try{
    if(window.vApi&&window.vApi.getActiveAgent){
      const a=window.vApi.getActiveAgent();
      if(a) return a;
    }
  }catch{}
  return{name:"Your Agent",initials:"YA",email:"hello@gabriels.com"};
}

// CarouselOrPhotoPreview — static (Photo) or auto-rotating (Carousel)
// preview frame. Extracted as its own component so we can use hooks
// (useState/useEffect) for the carousel auto-advance without
// violating React's hooks-in-conditionals rule inside the parent's
// early-return branch. Cycles ~2.5s per photo; matches the way
// Instagram auto-previews a carousel before the user swipes.
function CarouselOrPhotoPreview({photos,photoCount,postType,aspectStyle,aspectRatio,tonePreset,audioMuted,onToggleMute,hideStatus,hideHeadline,hideSubhead,hideStats,hidePrice,resolvedStatus,resolvedStatusColor,resolvedHeadline,resolvedSubhead,priceText,listing}){
  const[idx,setIdx]=useState(0);
  const[hovered,setHovered]=useState(false);
  // Auto-advance speed comes from the active Tone preset's slot
  // duration — same knob that drives the video Ken Burns timing.
  // Cinematic/Lifestyle ~3.5s, Energetic ~2s, Luxury ~5s. So the
  // Tone field controls both modes' pacing in a consistent way.
  const advanceMs=(tonePreset&&tonePreset.slot)||2500;
  const prevPhoto=()=>setIdx(i=>(i-1+photoCount)%photoCount);
  const nextPhoto=()=>setIdx(i=>(i+1)%photoCount);
  useEffect(()=>{
    if(postType!=="carousel"||photoCount<=1)return;
    const t=setInterval(()=>setIdx(i=>(i+1)%photoCount),advanceMs);
    return()=>clearInterval(t);
  },[postType,photoCount,advanceMs]);
  // Photo mode always shows photo 0 (the active post image — the
  // photo grid's position-1 card determines which photo is at
  // index 0 of the photos array).
  const currentIdx=postType==="photo"?0:idx;
  return (
    <div style={{display:"flex",flexDirection:"column",alignItems:"center",height:"100%",width:"100%"}}>
      <div style={{flex:1,minHeight:0,width:"100%"}}/>
      <div className="vp-frame" onMouseEnter={()=>setHovered(true)} onMouseLeave={()=>setHovered(false)} style={{...aspectStyle,maxWidth:"100%",maxHeight:"calc(100% - 70px)",width:aspectRatio==="9:16"?"auto":"100%",height:aspectRatio==="9:16"?"100%":"auto",position:"relative",background:"#000",borderRadius:14,overflow:"hidden",boxShadow:"0 25px 60px rgba(0,0,0,.45), 0 0 0 1px rgba(255,255,255,.08)",filter:tonePreset.filter}}>
        {/* Prev / next arrows — appear on hover for carousels with
            >1 photo. Subtle chrome treatment (low-opacity dark
            circle with chevron) so they don't compete with the
            photo content. Click jumps to adjacent photo. */}
        {postType==="carousel"&&photoCount>1&&hovered&&(
          <>
            <button onClick={(e)=>{e.stopPropagation();prevPhoto();}} title="Previous photo" style={{position:"absolute",left:10,top:"50%",transform:"translateY(-50%)",width:32,height:32,borderRadius:"50%",background:"rgba(0,0,0,.5)",border:"none",color:"#fff",cursor:"pointer",display:"flex",alignItems:"center",justifyContent:"center",zIndex:18,backdropFilter:"blur(6px)",WebkitBackdropFilter:"blur(6px)",transition:"background .15s, transform .15s"}} onMouseEnter={e=>{e.currentTarget.style.background="rgba(0,0,0,.85)";e.currentTarget.style.transform="translateY(-50%) scale(1.1)";}} onMouseLeave={e=>{e.currentTarget.style.background="rgba(0,0,0,.5)";e.currentTarget.style.transform="translateY(-50%)";}}>
              {/* pointerEvents:none on the icon so the cursor +
                  click target stay on the button itself (otherwise
                  some browsers render the SVG-default cursor when
                  hovering directly over the icon). */}
              <Ic name="ChevronLeft" size={16} style={{pointerEvents:"none"}}/>
            </button>
            <button onClick={(e)=>{e.stopPropagation();nextPhoto();}} title="Next photo" style={{position:"absolute",right:10,top:"50%",transform:"translateY(-50%)",width:32,height:32,borderRadius:"50%",background:"rgba(0,0,0,.5)",border:"none",color:"#fff",cursor:"pointer",display:"flex",alignItems:"center",justifyContent:"center",zIndex:18,backdropFilter:"blur(6px)",WebkitBackdropFilter:"blur(6px)",transition:"background .15s, transform .15s"}} onMouseEnter={e=>{e.currentTarget.style.background="rgba(0,0,0,.85)";e.currentTarget.style.transform="translateY(-50%) scale(1.1)";}} onMouseLeave={e=>{e.currentTarget.style.background="rgba(0,0,0,.5)";e.currentTarget.style.transform="translateY(-50%)";}}>
              <Ic name="ChevronRight" size={16} style={{pointerEvents:"none"}}/>
            </button>
          </>
        )}
        {/* Mute toggle */}
        {onToggleMute&&(
          <button onClick={(e)=>{e.stopPropagation();onToggleMute();}} title={audioMuted?"Unmute":"Mute"} style={{position:"absolute",top:10,right:10,width:32,height:32,borderRadius:"50%",background:"rgba(0,0,0,.4)",border:"none",color:"#fff",cursor:"pointer",display:"flex",alignItems:"center",justifyContent:"center",zIndex:20,backdropFilter:"blur(6px)",WebkitBackdropFilter:"blur(6px)",opacity:.55,transition:"opacity .15s, background .15s, transform .15s"}} onMouseEnter={e=>{e.currentTarget.style.opacity="1";e.currentTarget.style.background="rgba(0,0,0,.65)";e.currentTarget.style.transform="scale(1.08)";}} onMouseLeave={e=>{e.currentTarget.style.opacity=".55";e.currentTarget.style.background="rgba(0,0,0,.4)";e.currentTarget.style.transform="";}}>
            <Ic name={audioMuted?"VolumeX":"Volume2"} size={16}/>
          </button>
        )}
        {/* All photo layers stacked with cross-fade opacity. Each
            layer holds one photo; only the current one is visible
            (opacity 1); others stay at opacity 0. CSS transition
            handles the cross-fade on idx change. Much smoother than
            swapping a single background-image. */}
        {photos.map((src,i)=>(
          <div key={i} style={{position:"absolute",inset:0,backgroundImage:`url("${src}")`,backgroundSize:"cover",backgroundPosition:"center",opacity:i===currentIdx?1:0,transition:`opacity ${(tonePreset&&tonePreset.crossFade)||600}ms ease-in-out`}}/>
        ))}
        <div style={{position:"absolute",inset:0,background:"linear-gradient(to top, rgba(0,0,0,.75) 0%, rgba(0,0,0,.25) 35%, transparent 60%)",pointerEvents:"none"}}/>
        {!hideStatus&&(()=>{
          // Same solid-color filled pill the AnimatedPostPreview uses.
          // Kept the two renderings in sync so video and carousel/photo
          // post types look identical at the status corner. When the
          // agent picks Custom / No Color, render a subtle dark
          // backdrop so the label still reads as a pill (vs floating
          // text against the photo) — keeps the visual frame without
          // the bold brand-status color.
          const isTransparent=resolvedStatusColor==="transparent"||!resolvedStatusColor;
          const pillBg=isTransparent?"rgba(15,23,32,.15)":resolvedStatusColor;
          return (
            <div style={{position:"absolute",top:60,left:14,padding:"7px 14px",background:pillBg,borderRadius:5,fontSize:10,fontWeight:800,color:"#ffffff",letterSpacing:"1.2px",textTransform:"uppercase",boxShadow:"0 4px 12px rgba(0,0,0,.35)",whiteSpace:"nowrap",backdropFilter:isTransparent?"blur(4px)":"none",WebkitBackdropFilter:isTransparent?"blur(4px)":"none"}}>
              {resolvedStatus}
            </div>
          );
        })()}
        <div style={{position:"absolute",left:18,right:18,bottom:60,display:"flex",flexDirection:"column",gap:8,pointerEvents:"none"}}>
          {(!hideHeadline||!hideSubhead)&&(
            <div style={{color:"#fff",fontSize:aspectRatio==="9:16"?20:18,fontWeight:700,lineHeight:1.2,letterSpacing:"-0.01em",textShadow:"0 2px 8px rgba(0,0,0,.5)"}}>
              {!hideHeadline&&resolvedHeadline}
              {!hideSubhead&&<div style={{fontSize:aspectRatio==="9:16"?12:11,fontWeight:500,opacity:.85,marginTop:!hideHeadline?3:0}}>{resolvedSubhead}</div>}
            </div>
          )}
          {!hideStats&&(
            <div style={{display:"inline-flex",alignSelf:"flex-start",alignItems:"center",gap:14,padding:"8px 14px",background:"rgba(15,23,32,.72)",borderRadius:6,backdropFilter:"blur(3px)"}}>
              {listing.beds>0&&<div style={{display:"flex",flexDirection:"column",alignItems:"center",lineHeight:1}}><span style={{fontSize:15,fontWeight:800,color:"#fff",letterSpacing:"-.01em"}}>{listing.beds}</span><span style={{fontSize:8.5,fontWeight:700,color:"rgba(244,189,88,.85)",letterSpacing:"1.2px",textTransform:"uppercase",marginTop:5}}>Bed{listing.beds>1?"s":""}</span></div>}
              {listing.beds>0&&listing.baths>0&&<span style={{width:3,height:3,borderRadius:"50%",background:"rgba(244,189,88,.7)"}}/>}
              {listing.baths>0&&<div style={{display:"flex",flexDirection:"column",alignItems:"center",lineHeight:1}}><span style={{fontSize:15,fontWeight:800,color:"#fff",letterSpacing:"-.01em"}}>{listing.baths}</span><span style={{fontSize:8.5,fontWeight:700,color:"rgba(244,189,88,.85)",letterSpacing:"1.2px",textTransform:"uppercase",marginTop:5}}>Bath{listing.baths>1?"s":""}</span></div>}
              {(listing.beds>0||listing.baths>0)&&listing.sqft>0&&<span style={{width:3,height:3,borderRadius:"50%",background:"rgba(244,189,88,.7)"}}/>}
              {listing.sqft>0&&<div style={{display:"flex",flexDirection:"column",alignItems:"center",lineHeight:1}}><span style={{fontSize:15,fontWeight:800,color:"#fff",letterSpacing:"-.01em"}}>{listing.sqft.toLocaleString()}</span><span style={{fontSize:8.5,fontWeight:700,color:"rgba(244,189,88,.85)",letterSpacing:"1.2px",textTransform:"uppercase",marginTop:5}}>Sq Ft</span></div>}
            </div>
          )}
          {!hidePrice&&(
            <div style={{color:"#fff",fontSize:aspectRatio==="9:16"?28:24,fontWeight:800,letterSpacing:"-0.02em",textShadow:"0 2px 12px rgba(0,0,0,.6)"}}>
              {priceText&&priceText.trim()?priceText:fmtMoney(listing.price)}
            </div>
          )}
        </div>
        {/* Carousel dot indicators — uniform circles (no widening
            pill on the active one), toned down so they read as
            chrome rather than competing with the photo content.
            Same .65 alpha as the video progress bar's fill.
            Clickable: tap a dot to jump to that photo. */}
        {postType==="carousel"&&photoCount>1&&(
          <div style={{position:"absolute",bottom:10,left:"50%",transform:"translateX(-50%)",display:"flex",gap:6}}>
            {Array.from({length:Math.min(photoCount,10)}).map((_,i)=>(
              <button
                key={i}
                onClick={(e)=>{e.stopPropagation();setIdx(i);}}
                title={`Photo ${i+1}`}
                style={{width:6,height:6,borderRadius:"50%",background:i===currentIdx?"rgba(255,255,255,.65)":"rgba(255,255,255,.22)",border:"none",padding:0,cursor:"pointer",transition:"background .3s, transform .15s"}}
                onMouseEnter={e=>e.currentTarget.style.transform="scale(1.4)"}
                onMouseLeave={e=>e.currentTarget.style.transform=""}
              />
            ))}
          </div>
        )}
      </div>
      <div style={{flex:1,minHeight:0}}/>
    </div>
  );
}

function AnimatedPostPreview({listing,agent,aspectRatio,headline,subhead,statusText,priceText,hidePrice,hideStats,hideStatus,hideHeadline,hideSubhead,hideEnd,tone,audioMuted,onToggleMute,muteFlash,postType,voice,patternOverride}){
  // patternOverride: null = normal PATTERN_ORDER rotation. 0-7 = force
  // every photo to that single Ken Burns pattern. Wired up to the
  // P1-P8 debug buttons in the composer so an agent can scrub
  // through patterns visually before committing a render.
  // aspectRatio: "9:16" (Reels/TikTok), "1:1" (IG feed), "16:9" (legacy)
  // headline / subhead / statusText: optional agent overrides for the
  //   text overlays. Default to listing.addr / listing.city / auto-
  //   computed from listing.status.
  // priceText: optional override (e.g., "Inquire" or "$3.75M+").
  // hidePrice / hideStats / hideStatus / hideEnd: hide individual
  //   overlay elements. Pure CSS effect, no behavior change.
  // tone: "cinematic" | "energetic" | "lifestyle" | "luxury" — adjusts
  //   the animation pace and a subtle filter overlay.
  const photos=(listing&&listing.photos)||[];
  // Tone preset adjusts per-photo dwell time and an optional filter.
  // "energetic" speeds the cycle up; "luxury" slows it down. The
  // filter is a subtle hue/contrast tweak; "cinematic" stays neutral.
  // Tone presets — three options, even 1.5s steps between speeds.
  // No color filters; photos render true-to-life (NAR Article 12 +
  // MLS rules require accurate property representation). The
  // differentiation is pacing + transition + Ken Burns motion.
  //
  // Every tone uses the SAME total Ken Burns zoom (20% over the
  // slot duration). Same camera move, three speeds — the
  // cinematographer's instinct. zoom is the percentage delta; the
  // animation engine scales it across the slot via CSS keyframes.
  //   • energetic — 4.5s/photo, brisk camera move
  //   • cinematic — 6.0s/photo, classic pace
  //   • luxury    — 7.5s/photo, slow drift
  //
  // crossFade controls the carousel cross-fade duration. Roughly
  // 20% of slot (900 / 1200 / 1500 ms) so transitions feel
  // proportional to the pacing.
  //
  // Speeds re-tuned alongside the 8-photo hard cap (see MAX_POST_PHOTOS).
  // At 8 photos + 1 end card per video, total lengths land at:
  //   Fast    6.0s/photo  → 8-photo render 39.6s  — brisk, not rushed
  //   Medium  7.5s/photo  → 8-photo render 49.5s — engagement sweet spot
  //   Slow    9.0s/photo  → 8-photo render 59.4s — premium showcase
  // Even 1.5s gap between tiers so the speed change is obvious.
  // Render's SLOT_MS_BY_TONE matches — change both places or preview
  // drifts from output. crossFade column = slot × 0.20 (CROSSFADE_RATIO).
  // The schema column is still `tone` but the UI labels these Slow /
  // Medium / Fast — keys here remain energetic/cinematic/luxury only
  // to avoid breaking existing saved-post rows.
  const TONE_PRESETS={
    energetic:{slot:6000,filter:"none",zoomDelta:0.20,crossFade:1200},  // "Fast"
    cinematic:{slot:7500,filter:"none",zoomDelta:0.20,crossFade:1500},  // "Medium"
    luxury:   {slot:9000,filter:"none",zoomDelta:0.20,crossFade:1800},  // "Slow"
  };
  // Lifestyle was retired — map any legacy saved post that used
  // it back to cinematic (the closest pace at ~3.5s/photo).
  const tonePreset=TONE_PRESETS[tone]||TONE_PRESETS.cinematic;
  const SLOT_MS=tonePreset.slot;
  // ── Preview/Render timing parity ──
  // Mirrors the render's totalDurationSec(): TOTAL = N×slot - (N-1)×overlap.
  // Each photo's delay is i×(slot-overlap) so adjacent photos overlap
  // by `overlap` ms — same packing the render uses. The opacity
  // keyframes (vp-opacity-dyn below) are recomputed per-render based
  // on these values so each photo's fade-in / hold / fade-out windows
  // line up exactly with the render's interpolate() schedule.
  //
  // What changed from the old math:
  //   • Dropped the "+1 end-card slot" — render doesn't show an end
  //     card so the preview's phantom trailing slot made it run ~SLOT_MS
  //     longer than the actual MP4. Now both match.
  //   • Delay packs by (slot - overlap) instead of slot, so 8 photos
  //     fit in `8×slot - 7×overlap` time, identical to render.
  //   • Opacity keyframes are dynamic (template literal) so the fade
  //     boundaries scale with TOTAL_MS instead of being hard-coded
  //     percentages tuned for the old end-card-included cycle.
  const OVERLAP_MS=Math.round(SLOT_MS*0.20);  // CROSSFADE_RATIO
  const totalSlots=Math.max(photos.length,1);
  const TOTAL_MS=totalSlots*SLOT_MS-Math.max(0,totalSlots-1)*OVERLAP_MS;
  // Per-photo offset between successive photos (matches render's
  // `i * (slot - overlap)` schedule).
  const SLOT_STEP_MS=SLOT_MS-OVERLAP_MS;
  // End-card animation no longer used (composer hides it for renders).
  // Kept for legacy vp-end keyframe references; firing past the last
  // photo means the styling is invisible anyway.
  const endCardDelayMs=totalSlots*SLOT_STEP_MS;
  // Pre-compute dynamic keyframe percentages for vp-opacity.
  // Render's opacity envelope is:
  //   [0, overlap, slot-overlap, slot] → [0, 1, 1, 0]
  // Translated to a CSS keyframe spanning TOTAL_MS:
  //   0% → 0 opacity (photo starts hidden)
  //   (overlap / TOTAL_MS)% → opacity 1 (fade-in done)
  //   ((slot - overlap) / TOTAL_MS)% → opacity 1 (fade-out starts)
  //   (slot / TOTAL_MS)% → opacity 0 (fade-out done)
  //   100% → 0 (photo stays hidden the rest of the cycle)
  const _pctFadeInEnd  =(OVERLAP_MS/TOTAL_MS*100).toFixed(3);
  const _pctHoldEnd    =((SLOT_MS-OVERLAP_MS)/TOTAL_MS*100).toFixed(3);
  const _pctFadeOutEnd =(SLOT_MS/TOTAL_MS*100).toFixed(3);
  const a=resolveAgent(agent);
  // Re-key the preview when listing or aspect changes so the animation
  // restarts from photo 1 (otherwise CSS animation keeps running with
  // the previous timing, mid-cycle when the user toggles aspect).
  // animKey drives a remount of the vp-frame whenever it changes, which
  // restarts every CSS animation in the preview from t=0 (photo 1, end
  // card delay reset, status pill reset, etc.). We include the fields
  // that meaningfully affect timing / narration so the agent gets a
  // fresh-start preview when they change them — speed because the slot
  // duration changes per-tone (mid-cycle speed swap would visibly
  // jitter), voice because narration is tied to the listing's opening
  // beat (catching a new voice mid-sentence is disorienting). Music is
  // intentionally NOT included — it's ambient background and smooth
  // transitions feel better than a hard reset.
  // patternOverride included so flipping P1↔P2 inside the composer
  // remounts vp-frame and the new CSS keyframes (which embed the
  // per-pattern bp0/bp1/sf/st/ox/oy values) regenerate cleanly.
  const animKey=`${listing?.id||""}-${aspectRatio}-${photos.length}-${tone}-${voice}-${patternOverride??"x"}`;
  // Aspect ratio is enforced via aspect-ratio + a uniform 380×380
  // BOUNDING BOX that the frame is centered within. Every aspect
  // shrinks to fit: 9:16 → 214w × 380h, 1:1 → 380×380, 16:9 → 380w
  // × 214h. Because the bounding box is constant, the panel height
  // never changes when the agent toggles the aspect — only the
  // frame inside changes shape. No more modal resizing.
  // No square bounding box — we let the frame fill the available
  // panel space using max-width/max-height: 100% with aspect-ratio.
  // 9:16 (tall) fills the column's HEIGHT (giving ~378×672 instead
  // of being capped at 460×460); 1:1 fills as a square inside the
  // column; 16:9 fills the WIDTH (and gets ~width × 9/16 height).
  // Modal stays the same height because the panel container is
  // fixed-height and the frame sizes itself within.
  const aspectStyle=(()=>{
    if(aspectRatio==="9:16")return{aspectRatio:"9 / 16"};
    if(aspectRatio==="1:1") return{aspectRatio:"1 / 1"};
    return{aspectRatio:"16 / 9"};
  })();
  if(!listing||!photos.length){
    return (
      <div style={{...aspectStyle,background:"#0e0a1c",borderRadius:14,display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",color:"#94a3b8",fontSize:13,textAlign:"center",padding:"24px 32px",gap:10,border:"1px dashed #2d2640"}}>
        <Ic name="Building" size={28} style={{color:"#5a52e0",opacity:.6}}/>
        <div style={{fontSize:13,fontWeight:600,color:"#cbd5e1"}}>Add photos to start</div>
        <div style={{fontSize:11,color:"#64748b",lineHeight:1.5,maxWidth:200}}>This listing doesn't have any photos yet. Upload some to generate a social post.</div>
      </div>
    );
  }
  // Resolved overlay text — fall back to MLS data when no override.
  const resolvedHeadline=headline&&headline.trim()?headline:listing.addr;
  const resolvedSubhead =subhead&&subhead.trim()?subhead:listing.city;
  // statusText is now an object: {label, color}. Older callers may
  // still pass a plain string — normalize either form so the pill
  // always has both a label string and a color.
  const _st=statusText&&typeof statusText==="object"?statusText:{label:String(statusText||""),color:"#d4af37"};
  const resolvedStatus     =_st.label&&_st.label.trim()?_st.label:"Featured Listing";
  const resolvedStatusColor=_st.color||"#d4af37";
  // Status pill text uses the same gold as the Beds/Baths/Sq Ft
  // labels (the brand accent color). The semantic-color switch
  // (green/red/amber/blue) was removed when Status became a free-
  // text field — there's no longer a closed list of preset values
  // to map to specific colors.

  // Static render branch — Carousel and Photo post types. No Ken
  // Burns animation, no end card, no overlay entrance animations.
  // Carousel adds dot indicators at the bottom. Photo just shows
  // the first photo with the overlay stack. Mute button still
  // renders so music (if any) can be toggled.
  if(postType==="carousel"||postType==="photo"){
    const photoCount=postType==="carousel"?Math.max(photos.length,1):1;
    const a=resolveAgent(agent);
    // Carousel preview cycles through the photos so the agent sees
    // what their swipe gallery will look like. ~2.5s per photo —
    // brisk enough to feel like browsing, slow enough to dwell on
    // each shot. Photo mode stays static (single photo, no cycle).
    return <CarouselOrPhotoPreview
      key={(listing&&listing.id)+"-"+postType+"-"+photos.length}
      photos={photos}
      photoCount={photoCount}
      postType={postType}
      aspectStyle={aspectStyle}
      aspectRatio={aspectRatio}
      tonePreset={tonePreset}
      audioMuted={audioMuted}
      onToggleMute={onToggleMute}
      hideStatus={hideStatus}
      hideHeadline={hideHeadline}
      hideSubhead={hideSubhead}
      hideStats={hideStats}
      hidePrice={hidePrice}
      resolvedStatus={resolvedStatus}
      resolvedStatusColor={resolvedStatusColor}
      resolvedHeadline={resolvedHeadline}
      resolvedSubhead={resolvedSubhead}
      priceText={priceText}
      listing={listing}
    />;
  }
  return (
    // Three-section vertical layout — top spacer / frame / bottom
    // region. Top and bottom flex:1 so margins above and below the
    // frame are EQUAL, regardless of which aspect is selected. The
    // caption text sits centered inside the bottom region (so it's
    // vertically centered within that bottom margin), giving wide
    // aspects like 16:9 a balanced composition with the caption
    // floating in the empty space below.
    // Three-section layout — top spacer (flex:1) / frame / bottom
    // region (flex:1, caption centered inside it). Equal flex on
    // top and bottom = EQUAL margins above and below the frame.
    // Caption sits centered in the bottom margin so it's perfectly
    // visible without needing space outside the post block.
    // Frame max-height reserves enough room (60px) so the bottom
    // region always has space for the caption to breathe even when
    // the aspect is tall (9:16).
    <div style={{display:"flex",flexDirection:"column",alignItems:"center",height:"100%",width:"100%"}}>
      {/* Inline keyframe for vp-opacity-dyn — percentages depend on
          photo count and slot duration so we can't put it in the
          global stylesheet. Each preview mount emits its own
          keyframe matching the render's interpolate schedule
          exactly: 0% hidden, fade-in over OVERLAP_MS, hold visible,
          fade-out over OVERLAP_MS at the slot tail, hidden until
          the cycle ends. This is the piece that aligns preview and
          render speeds. */}
      <style dangerouslySetInnerHTML={{__html:`
        @keyframes vp-opacity-dyn {
          0%                       { opacity: 0; }
          ${_pctFadeInEnd}%        { opacity: 1; }
          ${_pctHoldEnd}%          { opacity: 1; }
          ${_pctFadeOutEnd}%       { opacity: 0; }
          100%                     { opacity: 0; }
        }
      `}}/>
      <div style={{flex:1,minHeight:0,width:"100%"}}/>
      <div key={animKey} className="vp-frame" style={{...aspectStyle,maxWidth:"100%",maxHeight:"calc(100% - 70px)",width:aspectRatio==="9:16"?"auto":"100%",height:aspectRatio==="9:16"?"100%":"auto",position:"relative",background:"#000",borderRadius:14,overflow:"hidden",boxShadow:"0 25px 60px rgba(0,0,0,.45), 0 0 0 1px rgba(255,255,255,.08)",filter:tonePreset.filter}}>
        {/* Mute toggle — IG/TikTok/Reels-style chrome on the video
            itself, top-right of the frame. Tuned to be "there but not
            in the way": small (26px), low-opacity at rest (~45%), only
            fully visible on hover. Sits above all overlays via z-index
            so it's always tappable even during the agent end card. */}
        {onToggleMute&&(
          <button
            onClick={(e)=>{e.stopPropagation();onToggleMute();}}
            aria-label={audioMuted?"Unmute":"Mute"}
            // v-mute-flash class triggers the keyframe pulse defined in
            // velocity_crm.html. Driven by parent state that flips true
            // for ~1.4s when the agent changes voice/music while muted.
            className={muteFlash?"v-mute-flash":undefined}
            // data-mute-button is the target the FlyingIcon
            // animation queries via document.querySelector to find
            // its landing coordinates. Don't remove without
            // updating triggerUnmute() too.
            data-mute-button="1"
            style={{position:"absolute",top:10,right:10,width:32,height:32,borderRadius:"50%",background:muteFlash?"rgba(244,189,88,.85)":"rgba(0,0,0,.4)",border:"none",color:"#fff",cursor:"pointer",display:"flex",alignItems:"center",justifyContent:"center",zIndex:20,backdropFilter:"blur(6px)",WebkitBackdropFilter:"blur(6px)",opacity:muteFlash?1:.55,transition:"opacity .15s, background .15s, transform .15s"}}
            onMouseEnter={e=>{if(muteFlash)return;e.currentTarget.style.opacity="1";e.currentTarget.style.background="rgba(0,0,0,.65)";e.currentTarget.style.transform="scale(1.08)";}}
            onMouseLeave={e=>{if(muteFlash)return;e.currentTarget.style.opacity=".55";e.currentTarget.style.background="rgba(0,0,0,.4)";e.currentTarget.style.transform="";}}
          >
            <Ic name={audioMuted?"VolumeX":"Volume2"} size={16}/>
          </button>
        )}
        {/* Cinematic motion patterns — six distinct moves cycle across
            photos so the eye never sees the same Ken Burns twice in a
            row. Each pattern is expressed as four CSS variables driving
            the start/end transform; the keyframe consumes them so the
            animation engine handles everything. Patterns:
              0 = zoom in toward TOP-LEFT
              1 = zoom in toward BOTTOM-RIGHT
              2 = horizontal pan (left → right, no zoom)
              3 = zoom in toward TOP-RIGHT
              4 = zoom OUT from center (subject pulls back)
              5 = zoom in toward BOTTOM-LEFT
            With 7 photos and 6 patterns, every photo gets a different
            motion than its neighbours and the cycle never repeats two
            in a row. */}
        {photos.map((src,i)=>{
          // Ken Burns patterns — now using background-position for
          // the pan and transform: scale for the zoom. This is the
          // RIGHT way to do it for cover-fit backgrounds: the div
          // stays exactly frame-sized (no element-translate gaps),
          // and background-position slides the photo WITHIN the div.
          //
          // background-position percentages slide the photo:
          //   0%  = far-left edge of photo aligned with div's left
          //   50% = photo centered (default)
          //   100% = far-right edge aligned
          //
          // The photo always covers the div (no gaps possible at
          // any scale ≥ 1). Pan ranges can go 0%→100% if we want
          // full edge-to-edge traversal. Combined with scale for
          // zoom, we get true Ken Burns motion without breaking
          // the frame.
          //
          // bp0/bp1 = background-position at start / end of slot.
          // sf/st = scale at start / end. All scales ≥ 1.0 to keep
          // the photo fully covering the frame.
          // Eight DIFFERENT motion types so the agent's video has real
          // variety — not just "everything pans left-right." Three
          // axes of variation combined per pattern:
          //   • pan direction: horizontal / vertical / diagonal / none
          //   • zoom direction: in / out / none
          //   • bp range: edge-to-edge (0%↔100%) / partial / static
          //
          // background-size:auto 120% (set on each slot below) gives
          // 10% Y overflow per side AND ~62% X overflow per side, so
          // Y panning actually moves the photo (cover-fit alone has
          // zero Y slack for landscape-photo-in-vertical-frame).
          //
          // bp values now reach 0% / 100% on the wide patterns so the
          // photo's actual edges are visible at pattern extremes.
          //
          // bp0/bp1 = background-position start/end as "X% Y%"
          // sf/st  = transform scale start/end (≥ 1.0; no gaps)
          // ox/oy  = transform-origin (zoom anchor in the frame)
          // Eight patterns. SIX of them reach the absolute max-wide
          // cover-fit view at one extreme (scale 1.0 with bg cover —
          // photo fills the frame at minimum zoom, edges aligned).
          // TWO patterns (vertical + diagonal) trade max-wide for Y-
          // axis motion capability, which requires the photo to be
          // slightly oversized (bg auto 120%) so it has vertical slack.
          //
          // bgSize is per-pattern so the trade-off is opt-in, not
          // global. Most patterns show max photo at their extreme;
          // motion-variety patterns accept slight zoom as the cost
          // of diagonal/vertical movement.
          //
          // bp0/bp1 = background-position start/end (X% Y%)
          // sf/st   = transform scale start/end (≥ 1.0; no gaps)
          // ox/oy   = transform-origin (zoom anchor in frame)
          // bgSize  = "cover" (max wide possible) or "auto 120%" (Y slack)
          // ── Final settings (premium quality, smooth motion) ──
          // 1.0↔1.5 zoom range + 0%/100% endpoints + LINEAR motion
          // @60fps. No overshoots: with linear easing the destination
          // edge lands flush at end-of-slot (during fade-out, fine —
          // the next photo is already crossfading in). No black bars
          // from -6% offsets, no fast-middle from ease-in-out, just
          // a uniform cinematic pan/zoom across each slot. Render's
          // PATTERNS in SocialPostComposition.tsx mirrors these —
          // change BOTH places or preview drifts from output.
          const PATTERNS=[
            // 1. Wide L→R + zoom IN. ox:100% anchors zoom to right edge.
            {sf:1.0,  st:1.50, bp0:"0% 50%",   bp1:"100% 50%", ox:"100%",oy:"50%", bgSize:"cover"},
            // 2. Wide R→L + zoom IN. ox:0% anchors zoom to left edge.
            {sf:1.0,  st:1.50, bp0:"100% 50%", bp1:"0% 50%",   ox:"0%",  oy:"50%", bgSize:"cover"},
            // 3. Wide L→R + zoom OUT. Starts zoomed on the left,
            //    pulls back wide while panning right.
            {sf:1.50, st:1.0,  bp0:"0% 50%",   bp1:"100% 50%", ox:"0%",  oy:"50%", bgSize:"cover"},
            // 4. Wide R→L + zoom OUT. Mirror of P3.
            {sf:1.50, st:1.0,  bp0:"100% 50%", bp1:"0% 50%",   ox:"100%",oy:"50%", bgSize:"cover"},
            // 5. Diagonal BL→TR + zoom OUT — cinematic real-estate
            //    reveal (tight detail → wide vista). Opening bookend.
            {sf:1.50, st:1.0,  bp0:"0% 100%",  bp1:"100% 0%",  ox:"0%",  oy:"100%", bgSize:"auto 120%"},
            // 6. Diagonal BR→TL + zoom OUT. Closing bookend. Mirror of P5.
            {sf:1.50, st:1.0,  bp0:"100% 100%",bp1:"0% 0%",    ox:"100%",oy:"100%", bgSize:"auto 120%"},
            // 7. Pure horizontal pan L→R, no zoom.
            {sf:1.0,  st:1.0,  bp0:"0% 50%",   bp1:"100% 50%", ox:"50%", oy:"50%",  bgSize:"cover"},
            // 8. Pure horizontal pan R→L, no zoom. Mirror of P7.
            {sf:1.0,  st:1.0,  bp0:"100% 50%", bp1:"0% 50%",   ox:"50%", oy:"50%",  bgSize:"cover"},
            // NOTE: 14 additional patterns were evaluated and retired
            // from this Social Marketing set: 4 vertical pan+zoom variants
            // (only show ~65% of photo width — center slice only), 2
            // diagonal zoom-IN variants (end frame shows ~2x less of the
            // photo than the zoom-OUT counterpart), 4 sky-landing
            // diagonals, 2 pure center zooms, and 2 pure vertical pans.
            // All retired patterns may be strong candidates for the
            // future Listing Video / YouTube product (16:9 aspect) where
            // the geometry inverts and many become viable. Full specs
            // preserved in docs/KEN_BURNS_PATTERNS_REFERENCE.md.
          ];
          // Pattern assignment — NARRATIVE-ORDERED with cinematic
          // bookends. The 8 patterns above split into 4 families:
          //   H zoom-IN  (P1, P2)  — indexes 0, 1
          //   H zoom-OUT (P3, P4)  — indexes 2, 3
          //   D zoom-OUT (P5, P6)  — indexes 4, 5
          //   pure H pan (P7, P8)  — indexes 6, 7
          //
          // PATTERN_ORDER visits every family without ever placing two
          // adjacent photos from the same family. It also intentionally
          // bookends the post with the most cinematic moves (diagonal
          // wide reveals — P5 and P6) and flows L→R then R→L so the
          // eye doesn't get whiplash:
          //
          //   Photo 1 → P5 (D OUT, BL→TR)   ⭐ wide-reveal opener
          //   Photo 2 → P1 (H IN, L→R)
          //   Photo 3 → P7 (pure pan, L→R)
          //   Photo 4 → P3 (H OUT, L→R)
          //   Photo 5 → P2 (H IN, R→L)
          //   Photo 6 → P4 (H OUT, R→L)
          //   Photo 7 → P8 (pure pan, R→L)
          //   Photo 8 → P6 (D OUT, BR→TL)   ⭐ wide-reveal closer
          //
          // Real estate convention: photo 1 is almost always the hero
          // exterior shot. Opening on a diagonal zoom-OUT (tight detail
          // of the property → wide vista) is the classic
          // "movie establishing shot" — the strongest possible first
          // impression. Closing on the mirror move gives a polished
          // bookend before the agent end card. Deterministic so the
          // same listing always gets the same pattern sequence (stable
          // previews + saved posts).
          const PATTERN_ORDER=[4,0,6,2,1,3,7,5];
          // Pattern lookup with optional override. When the composer's
          // P1-P8 buttons set patternOverride to 0..7, EVERY photo
          // uses that one pattern (matches the render's
          // RENDER_PATTERN_OVERRIDE behavior + the per-job
          // patternOverride prop the worker now reads).
          const _validOverride=typeof patternOverride==="number"
            && patternOverride>=0
            && patternOverride<PATTERNS.length;
          const _patIdx=_validOverride?patternOverride:PATTERN_ORDER[i%PATTERN_ORDER.length];
          const p=PATTERNS[_patIdx];
          return (
            <div key={i} className="vp-slot" style={{
              position:"absolute",inset:0,opacity:0,
              // TWO STACKED animations on the same element:
              //   1. vp-opacity (LINEAR) — perfect 50/50 crossfade
              //      with no dim moment, since linear opacity overlap
              //      sums to 1.0 at every instant.
              //   2. vp-motion  (LINEAR) — uniform velocity end-to-end.
              //      Ease-in-out was tried; the mid-slot peak velocity
              //      (~2× linear at the same duration) made the middle
              //      of each slot feel jarringly fast, especially on
              //      the diagonal patterns. Linear gives a consistent
              //      pace throughout, paired with 0%/100% endpoints
              //      (no overshoots) so the photo edges always sit
              //      flush against the canvas. Render mirror uses
              //      Remotion's default linear interpolate.
              // Animation timing now matches the render exactly:
              //   delay = i × (SLOT_MS - OVERLAP_MS)  (packed, not raw slot)
              //   duration = TOTAL_MS  (one full cycle, end-card slot removed)
              // The opacity keyframe set below (vp-opacity-dyn) has
              // dynamically-computed fade percentages so each photo's
              // visible window lines up with the render's interpolate
              // schedule.
              animation:`vp-opacity-dyn ${TOTAL_MS}ms linear ${i*SLOT_STEP_MS}ms infinite, vp-motion ${TOTAL_MS}ms linear ${i*SLOT_STEP_MS}ms infinite`,
              backgroundImage:`url("${src}")`,
              // Per-pattern bgSize. "cover" = max photo visible at
              // scale 1.0 (absolute wide). "auto 120%" = photo 20%
              // oversized vertically, giving Y slack for the
              // vertical/diagonal pattern variants. Most patterns
              // use "cover" so the agent sees max-wide regularly.
              backgroundSize:p.bgSize||"cover",
              backgroundPosition:p.bp0,
              transformOrigin:`${p.ox} ${p.oy}`,
              willChange:"opacity, transform, background-position",
              // CSS variables consumed by the @keyframes vp-slot rule.
              // bp0/bp1 = background-position; sf/st = transform scale.
              "--sf":p.sf,"--st":p.st,
              "--bp0":p.bp0,"--bp1":p.bp1,
            }}/>
          );
        })}
        {/* Agent end card — wrapped in hideEnd toggle so the agent
            can suppress it if they want a photos-only post. */}
        {!hideEnd&&<>
        {/* Agent end card — final slot of the cycle, branded close.
            Uses vp-end keyframes (fade only, no Ken Burns scale) so
            the gradient + text stay sharp. Layered above photos via
            stacking order; while the cycle plays photos, this slot
            sits at opacity 0 thanks to its delayed animation. */}
        <div className="vp-end-card" style={{position:"absolute",inset:0,opacity:0,animation:`vp-end ${TOTAL_MS}ms ease-in-out ${endCardDelayMs}ms infinite`,background:"linear-gradient(135deg, #1a1a2e 0%, #2d3a55 45%, #5a52e0 100%)",display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",padding:"40px 24px",textAlign:"center"}}>
          {/* Subtle radial light so the gradient feels dimensional */}
          <div style={{position:"absolute",inset:0,backgroundImage:"radial-gradient(circle at 30% 25%, rgba(244,189,88,.18), transparent 50%), radial-gradient(circle at 70% 80%, rgba(255,255,255,.08), transparent 50%)",pointerEvents:"none"}}/>
          {/* Avatar circle (initials in gold ring) */}
          <div style={{position:"relative",width:78,height:78,borderRadius:"50%",border:"2px solid rgba(244,189,88,.65)",background:"rgba(15,23,32,.55)",display:"flex",alignItems:"center",justifyContent:"center",fontSize:26,fontWeight:800,color:"#F4BD58",letterSpacing:".5px",marginBottom:18,boxShadow:"0 0 24px rgba(244,189,88,.25), inset 0 0 12px rgba(244,189,88,.08)"}}>
            {a.initials||"?"}
          </div>
          {/* Agent name */}
          <div style={{position:"relative",fontSize:aspectRatio==="9:16"?20:18,fontWeight:700,color:"#fff",letterSpacing:"-0.01em",marginBottom:4}}>{a.name||"Your Agent"}</div>
          {/* Tagline (small caps) */}
          <div style={{position:"relative",fontSize:9.5,fontWeight:600,color:"rgba(244,189,88,.9)",letterSpacing:"2px",textTransform:"uppercase",marginBottom:14}}>Let's tour together</div>
          {/* Contact info — email + brand line */}
          <div style={{position:"relative",fontSize:11,color:"rgba(255,255,255,.85)",lineHeight:1.55,maxWidth:240}}>
            {a.email||""}
            {a.email&&<div style={{height:1,background:"rgba(255,255,255,.18)",margin:"10px auto",width:60}}/>}
            <div style={{fontSize:10,color:"rgba(255,255,255,.55)",letterSpacing:".5px"}}>Powered by Velocity · Gabriels</div>
          </div>
        </div>
        </>}
        {/* Bottom dark gradient so text overlays are always legible */}
        <div style={{position:"absolute",inset:0,background:"linear-gradient(to top, rgba(0,0,0,.75) 0%, rgba(0,0,0,.25) 35%, transparent 60%)",pointerEvents:"none"}}/>
        {/* Top-left status pill — slides in from the left with a
            subtle scale at the start of each cycle, holds across
            photos, fades out before the agent end card. */}
        {!hideStatus&&(()=>{
          // Transparent (no dot) status pill: drop the dot, center
          // the text. The pill itself stays the same shape and size
          // so the agent's "label-only" choice is intentional, not
          // accidental. Same approach Sotheby's / Christie's print
          // ads use when the label is the entire branding.
          // Solid-color filled pill — matches the rendered MP4's status
          // pill exactly. Previously we used a white pill with a colored
          // dot; testing showed the filled-color version reads more
          // boldly as a "status flag" and matches print-real-estate
          // conventions ("JUST LISTED" on a colored sticker, not a chip
          // with a dot). Color from resolvedStatusColor.
          const isTransparent=resolvedStatusColor==="transparent"||!resolvedStatusColor;
          const pillBg=isTransparent?"rgba(15,23,32,.15)":resolvedStatusColor;
          return (
            <div className="vp-status" style={{position:"absolute",top:60,left:14,padding:"7px 14px",background:pillBg,borderRadius:5,fontSize:10,fontWeight:800,color:"#ffffff",letterSpacing:"1.2px",textTransform:"uppercase",boxShadow:"0 4px 12px rgba(0,0,0,.35)",opacity:0,transform:"translateX(-30px) scale(.85)",animation:`vp-status ${TOTAL_MS}ms cubic-bezier(.2,.85,.3,1.05) infinite`,whiteSpace:"nowrap",backdropFilter:isTransparent?"blur(4px)":"none",WebkitBackdropFilter:isTransparent?"blur(4px)":"none"}}>
              {resolvedStatus}
            </div>
          );
        })()}
        {/* Text overlay stack — flex column with explicit gap so
            address ↔ stats ↔ price all have proper breathing room.
            Each element animates ONCE per master cycle (duration =
            TOTAL_MS, not SLOT_MS) so the agent's eye isn't constantly
            re-reading the same text every photo. They fade in early,
            hold across photos 1-7, fade out before the agent end card. */}
        <div style={{position:"absolute",left:18,right:18,bottom:60,display:"flex",flexDirection:"column",gap:8,pointerEvents:"none"}}>
          {/* Address + city */}
          {(!hideHeadline||!hideSubhead)&&<div className="vp-address" style={{color:"#fff",fontSize:aspectRatio==="9:16"?20:18,fontWeight:700,lineHeight:1.2,letterSpacing:"-0.01em",textShadow:"0 2px 8px rgba(0,0,0,.5)",opacity:0,animation:`vp-address ${TOTAL_MS}ms ease-in-out infinite`}}>
            {!hideHeadline&&resolvedHeadline}
            {!hideSubhead&&<div style={{fontSize:aspectRatio==="9:16"?12:11,fontWeight:500,opacity:.85,marginTop:!hideHeadline?3:0}}>{resolvedSubhead}</div>}
          </div>}
          {/* Stats — stacked magazine layout. Number on top, gold
              uppercase label below. Compact horizontally so the
              ribbon fits even in 9:16 (narrow) without wrapping.
              Number-on-top reads like a luxury real estate flyer
              ("THE PRESS" / Christie's / Sotheby's house style). */}
          {!hideStats&&<div className="vp-stats" style={{display:"inline-flex",alignSelf:"flex-start",alignItems:"center",gap:14,padding:"8px 14px",background:"rgba(15,23,32,.72)",borderRadius:6,opacity:0,transform:"translateX(40px)",animation:`vp-stats ${TOTAL_MS}ms ease-out infinite`,backdropFilter:"blur(3px)"}}>
            {listing.beds>0&&<div style={{display:"flex",flexDirection:"column",alignItems:"center",lineHeight:1}}>
              <span style={{fontSize:15,fontWeight:800,color:"#fff",letterSpacing:"-.01em"}}>{listing.beds}</span>
              <span style={{fontSize:8.5,fontWeight:700,color:"rgba(244,189,88,.85)",letterSpacing:"1.2px",textTransform:"uppercase",marginTop:5}}>Bed{listing.beds>1?"s":""}</span>
            </div>}
            {listing.beds>0&&listing.baths>0&&<span style={{width:3,height:3,borderRadius:"50%",background:"rgba(244,189,88,.7)"}}/>}
            {listing.baths>0&&<div style={{display:"flex",flexDirection:"column",alignItems:"center",lineHeight:1}}>
              <span style={{fontSize:15,fontWeight:800,color:"#fff",letterSpacing:"-.01em"}}>{listing.baths}</span>
              <span style={{fontSize:8.5,fontWeight:700,color:"rgba(244,189,88,.85)",letterSpacing:"1.2px",textTransform:"uppercase",marginTop:5}}>Bath{listing.baths>1?"s":""}</span>
            </div>}
            {(listing.beds>0||listing.baths>0)&&listing.sqft>0&&<span style={{width:3,height:3,borderRadius:"50%",background:"rgba(244,189,88,.7)"}}/>}
            {listing.sqft>0&&<div style={{display:"flex",flexDirection:"column",alignItems:"center",lineHeight:1}}>
              {/* Sqft uses thousands separator — 5-digit values like
                  13,500 read better with the comma than as a solid
                  "13500" string at this size. Matches the price field
                  pattern (which also uses commas via fmtMoney). */}
              <span style={{fontSize:15,fontWeight:800,color:"#fff",letterSpacing:"-.01em"}}>{listing.sqft.toLocaleString()}</span>
              <span style={{fontSize:8.5,fontWeight:700,color:"rgba(244,189,88,.85)",letterSpacing:"1.2px",textTransform:"uppercase",marginTop:5}}>Sq Ft</span>
            </div>}
          </div>}
          {/* Price — slides up from below. Uses custom override if
              the agent supplied one (e.g. "Inquire" or "$3.75M+"),
              otherwise the MLS price formatted as currency. */}
          {!hidePrice&&<div className="vp-price" style={{color:"#fff",fontSize:aspectRatio==="9:16"?28:24,fontWeight:800,letterSpacing:"-0.02em",textShadow:"0 2px 12px rgba(0,0,0,.6)",opacity:0,transform:"translateY(20px)",animation:`vp-price ${TOTAL_MS}ms ease-out infinite`}}>
            {priceText&&priceText.trim()?priceText:fmtMoney(listing.price)}
          </div>}
        </div>
        {/* Photo position dots — bottom-center indicator. Subtle on
            purpose: pure white at full opacity competed with the bold
            white price text directly above it. Now the unfilled track
            is rgba(255,255,255,.18) and the filled sweep is .65 — still
            readable as "playback chrome", no longer fights the price. */}
        <div style={{position:"absolute",bottom:6,left:"50%",transform:"translateX(-50%)",display:"flex",gap:3}}>
          {Array.from({length:totalSlots}).map((_,i)=>(
            <div key={i} className="vp-dot" style={{width:12,height:2,borderRadius:1.5,background:"rgba(255,255,255,.18)",overflow:"hidden",position:"relative"}}>
              <div style={{position:"absolute",inset:0,background:"rgba(255,255,255,.65)",transformOrigin:"left",animation:`vp-dot ${TOTAL_MS}ms linear ${i*SLOT_STEP_MS}ms infinite`}}/>
            </div>
          ))}
        </div>
      </div>
      {/* Bottom spacer — kept (with no caption) so the preview panel
          maintains symmetric margins around the frame. The "Loops
          every Xs · N photos" summary moved to the Photos section in
          the Tools column where it's tied to the cause (photo count). */}
      <div style={{flex:1,minHeight:0}}/>
    </div>
  );
}

// CSS for the animations — injected once on first preview mount.
function ensureSocialStyles(){
  if(document.getElementById("velocity-social-styles"))return;
  // Keyframe percentages for the photo slot are calibrated for an
  // 8-photo cycle (each photo gets 12.5% of the total). If photo
  // count changes, fade-in (1.5%), hold-end (11%), and fade-out end
  // (12.5%) need to be recomputed proportionally. The overlays
  // (address / price / stats) use SLOT_MS as their duration so they
  // run 0-100% per photo and naturally repeat — no recalibration
  // needed when photo count changes.
  const css=`
    /* Each photo: fade up to opacity 1, hold visible while a slow
       Ken Burns zoom drifts across its focal area, then fade out as
       the next photo fades in (overlap ~140ms). Each photo's
       transform-origin is set inline in JS so the motion direction
       varies — the eye never sees identical pans back-to-back. */
    /* OPACITY keyframes — driven by 'vp-opacity' with LINEAR easing.
       Two photos overlapping linearly always sum to 1.0 brightness,
       so the crossfade has no dim spot. */
    @keyframes vp-opacity{
      /* 2% fade-in / 2% fade-out (was 3%/3%). Gives each photo more
         "moment" at full opacity before the next starts crossfading
         in. Transition durations at each tone:
           energetic (40.5s total) → 810ms fade
           cinematic (54s total)   → 1080ms fade
           luxury    (67.5s total) → 1350ms fade
         Total fully-visible window per photo widens from 11.5% to
         13.5% of the cycle, so the photo's actual edges land closer
         to the visible end with the linear vp-motion easing. */
      0%    { opacity: 0; }
      2%    { opacity: 1; }
      15.5% { opacity: 1; }
      17.5% { opacity: 0; }
      100%  { opacity: 0; }
    }
    /* MOTION keyframes — driven by 'vp-motion' with EASE-IN-OUT
       easing. Motion spans the ENTIRE photo lifecycle (0%→17.5%)
       so it's already happening (slowly) during the fade-in and
       still happening (slowly) during the fade-out. The ease curve
       slows the pan at the start and end and accelerates it
       through the middle, so the eye sees most of the pan range
       during the fully-visible window while still perceiving
       continuous motion across the transition between photos.
       bp1 (and scale st) are reached at the very last frame of
       fade-out — the agent sees the full photo end-to-end with
       the photo's edge being the last thing visible before the
       next photo takes over. */
    @keyframes vp-motion{
      0%    { transform: scale(var(--sf,1.0));  background-position: var(--bp0, 50% 50%); }
      17.5% { transform: scale(var(--st,1.15)); background-position: var(--bp1, 50% 50%); }
      100%  { transform: scale(var(--sf,1.0));  background-position: var(--bp0, 50% 50%); }
    }
    /* Why fade-out extends to 15% (past the photo's 12.5% slot end):
       lets it crossfade with the next photo. The next photo's
       animation-delay = SLOT_MS makes its 0%-4% fade-in run
       3500-4620ms absolute; this photo's 11%-15% fade-out runs
       3080-4200ms absolute. Overlap window of ~700ms gives a
       smooth crossfade — neither photo is fully invisible during
       the transition. CSS variables --sf/--st (scale from/to) and
       --tx0/--tx1/--ty0/--ty1 (translate from/to) are set per
       photo in JS, letting each photo run a different cinematic
       motion (zoom-in-corner, pan, zoom-out) while sharing one
       keyframe rule. */
    /* "Just Listed" status pill — slides in from the left with a
       gentle scale-up at the start of the cycle (the cubic-bezier
       gives a tiny overshoot for liveliness), holds across photos,
       then slides back slightly while fading out before the end card. */
    @keyframes vp-status{
      0%   { opacity: 0; transform: translateX(-30px) scale(.85); }
      4%   { opacity: 1; transform: translateX(0) scale(1); }
      80%  { opacity: 1; transform: translateX(0) scale(1); }
      84%  { opacity: 0; transform: translateX(-10px) scale(.95); }
      100% { opacity: 0; transform: translateX(-10px) scale(.95); }
    }
    /* Address / Stats / Price — animate ONCE per master cycle
       (duration = TOTAL_MS in inline style). With 7 photos + end
       card, the photo phase runs 0%-87.5% of cycle; end card runs
       87.5%-100%. Overlays fade in early, HOLD across all 7 photos
       (eye reads them once and they stay), fade out at ~84% so the
       end card has clean visual space to take over.
       Stagger: address → stats → price by ~3% so they cascade in. */
    @keyframes vp-address{
      0%   { opacity: 0; transform: translateY(8px); }
      3%   { opacity: 1; transform: translateY(0); }
      80%  { opacity: 1; transform: translateY(0); }
      84%  { opacity: 0; transform: translateY(-4px); }
      100% { opacity: 0; transform: translateY(-4px); }
    }
    @keyframes vp-stats{
      0%   { opacity: 0; transform: translateX(40px); }
      4%   { opacity: 0; transform: translateX(40px); }
      7%   { opacity: 1; transform: translateX(0); }
      80%  { opacity: 1; transform: translateX(0); }
      84%  { opacity: 0; transform: translateX(8px); }
      100% { opacity: 0; transform: translateX(8px); }
    }
    @keyframes vp-price{
      0%   { opacity: 0; transform: translateY(20px); }
      6%   { opacity: 0; transform: translateY(20px); }
      10%  { opacity: 1; transform: translateY(0); }
      80%  { opacity: 1; transform: translateY(0); }
      84%  { opacity: 0; transform: translateY(-4px); }
      100% { opacity: 0; transform: translateY(-4px); }
    }
    /* Agent end card — fade-only (no Ken Burns scale on text /
       gradient). Same fade timing as photos so the visible window
       lines up with the final slot, but no transform = sharp text
       and stable gradient throughout. */
    @keyframes vp-end{
      0%    { opacity: 0; }
      5%    { opacity: 1; }   /* matches vp-slot fade-in for clean crossfade with photo 6's fade-out */
      11%   { opacity: 1; }
      12.5% { opacity: 0; }   /* fade-out at end of slot, end card fully gone by cycle end */
      100%  { opacity: 0; }
    }
    /* Dark-themed scrollbar for any container inside the social
       modals — track matches the modal's #0f172a background so the
       scrollbar reads as part of the chrome rather than a stark
       light-grey strip. Thumb is a slightly lighter navy that's
       still legible against the dark track. Falls back gracefully
       on Firefox via scrollbar-color / scrollbar-width. */
    .vp-scroll-dark{
      scrollbar-width: thin;
      scrollbar-color: #3a304f #181426;
    }
    .vp-scroll-dark::-webkit-scrollbar{
      width: 10px;
      height: 10px;
    }
    .vp-scroll-dark::-webkit-scrollbar-track{
      background: #181426;
    }
    .vp-scroll-dark::-webkit-scrollbar-thumb{
      background: #3a304f;
      border-radius: 6px;
      border: 2px solid #181426;
    }
    .vp-scroll-dark::-webkit-scrollbar-thumb:hover{
      background: #534477;
    }
    .vp-scroll-dark::-webkit-scrollbar-corner{
      background: #181426;
    }
    /* Story-dot progress fill — sweeps left-to-right during each
       slot (1/9 = 11.1% of the cycle for 8 photos + 1 end card).
       Uses TOTAL_MS like the photos (with per-slot delay). */
    @keyframes vp-dot{
      0%        { transform: scaleX(0); }
      11.1%     { transform: scaleX(1); }
      11.6%,100%{ transform: scaleX(0); }
    }
    /* Recent-post card play-button pulse — a soft, continuous breath
       on the halo ring so the agent's eye is drawn to playable cards
       in the grid. 2.4s cycle is slow enough that it never feels
       distracting; opacity tops out at .6 so it doesn't drown the
       actual photo content underneath. */
    @keyframes v-play-pulse-anim{
      0%   { transform: scale(1);    opacity: .6; }
      70%  { transform: scale(1.35); opacity: 0;  }
      100% { transform: scale(1.35); opacity: 0;  }
    }
    .v-play-pulse{
      animation: v-play-pulse-anim 2.4s ease-out infinite;
    }
  `;
  const s=document.createElement("style");
  s.id="velocity-social-styles";
  s.textContent=css;
  document.head.appendChild(s);
}

// ── Generator modal ────────────────────────────────────────────────
// Three-panel layout (preview | platform copy editor | actions).
// On a narrower screen this stacks vertically — the modal scrolls.
// ── Tools panel field helpers ──────────────────────────────────────
// ToolField wraps each control in the Tools panel with a consistent
// label row (uppercase muted label + optional eye/trailing slot) and
// the input below. The eye toggle replaces the old standalone
// Show/Hide grid: each field that has a visibility flag gets an eye
// icon in its label row that flips the corresponding hide* state.
//
// When `hidden=true` the input is dimmed to ~50% so the agent can
// still see what's there but knows it's not appearing on the post.
// MusicSelect — accordion dropdown for picking a specific music track.
// Two-level hierarchy: top-level None + 5 category headers; clicking a
// header expands that category to show its 3 tracks (auto-collapsing
// any other open one — only one expanded at a time so the panel stays
// scannable). The category containing the currently-selected track
// auto-expands when the panel opens.
//
// State:
//   value      = track id ("cinematic-1") OR "none" OR a legacy style
//                name ("cinematic"). Legacy form auto-resolves to
//                first available track in that style on display.
//   tracks     = full library (array of {id,title,style,available,url})
//   onChange   = fired with a track id or "none"
function MusicSelect({value,tracks,onChange,audioMuted,onUnmute}){
  const[open,setOpen]=useState(false);
  const ref=useRef(null);
  // Live-subscribed favorites — re-renders when the agent stars any
  // track. Drives both the pinned "Favorites" section at the top of
  // the dropdown and the per-row star highlighting.
  const favs=useFavorites();
  useEffect(()=>{
    if(!open)return;
    const handler=(e)=>{if(ref.current&&!ref.current.contains(e.target))setOpen(false);};
    document.addEventListener("mousedown",handler);
    return()=>document.removeEventListener("mousedown",handler);
  },[open]);
  // Resolve `value` to a track + its style for the auto-expand on open.
  // currentTrack resolves the dropdown's value to a concrete track
  // record. Three resolution steps so legacy values (where music is
  // a STYLE NAME like "cinematic" rather than a track id) still
  // produce a non-null currentTrack — that way the ✓ shows on the
  // matching track inside the expanded category, matching what the
  // trigger label displays.
  //   1. exact track-id match
  //   2. first available track in the named style
  //   3. first track in the named style (even if file missing)
  const currentTrack=tracks.find(t=>t.id===value)
    ||((value&&value!=="none")?(tracks.find(t=>t.style===value&&t.available)||tracks.find(t=>t.style===value)):null);
  const currentStyle=currentTrack?currentTrack.style:null;
  // Which category is expanded inside the panel. Resets to the
  // selected track's category each time the panel opens — agent
  // never has to scroll to find what they picked last time.
  // When the dropdown opens, auto-expand:
  //   • Favorites — if the currently-selected track is a favorite OR
  //     the agent just has favorites and they're scanning
  //   • else the current track's actual category
  // Without this, the agent always has to manually expand to see
  // their favorites.
  const _isFavorite=currentTrack&&(favs.music||[]).includes(currentTrack.id);
  const _initialExpanded=_isFavorite?"favorites":currentStyle;
  const[expandedStyle,setExpandedStyle]=useState(_initialExpanded);
  useEffect(()=>{if(open)setExpandedStyle(_isFavorite?"favorites":currentStyle);},[open,currentStyle,_isFavorite]);
  // Display label on the closed trigger. Prefer the resolved track's
  // title so the trigger always reads the SAME thing as the ✓ row in
  // the panel — never "Cinematic" up top and "Cinematic Time Lapse"
  // below. For legacy posts where music is a style name, we look up
  // the first available track in that style and show its title.
  let displayLabel="None";
  if(value&&value!=="none"){
    if(currentTrack)displayLabel=currentTrack.title;
    else{
      // Style-name legacy resolution → show the track that WILL play.
      const resolved=tracks.find(t=>t.style===value&&t.available)||tracks.find(t=>t.style===value);
      displayLabel=resolved?resolved.title:(value.charAt(0).toUpperCase()+value.slice(1));
    }
  }
  // Group tracks by style. Categories ordered ALPHABETICALLY so the
  // agent scans the dropdown with no surprises — same as alphabetized
  // contact lists, voice gender groups, etc. across the rest of the
  // CRM. Styles with no manifest entries on disk are skipped by the
  // .filter() below so the dropdown only shows what'll play.
  const STYLES=["classical","happy","jazz","lounge","pop","upbeat"];
  const baseGrouped=STYLES.map(s=>({
    style:s,
    label:s.charAt(0).toUpperCase()+s.slice(1),
    tracks:tracks.filter(t=>t.style===s),
  })).filter(g=>g.tracks.length>0);
  // Pinned "Favorites" group at the top of the dropdown — only
  // appears when the agent has starred at least one track. Pulls
  // from the agent's saved favorite ids; filters to tracks still
  // present in the manifest (so a deleted track doesn't leave a
  // broken row). Sort matches the order the agent originally
  // starred them in so their first favorite reads as the "top
  // pick" — that's also what the modal's default-music logic uses
  // as the seed for randomized rotation.
  const favTracks=(favs.music||[])
    .map(id=>tracks.find(t=>t.id===id))
    .filter(Boolean);
  const grouped=favTracks.length>0
    ? [{style:"favorites",label:"Favorites",tracks:favTracks},...baseGrouped]
    : baseGrouped;
  const triggerStyle={
    ...fieldInputStyle(),
    textAlign:"left",
    cursor:"pointer",
    display:"flex",
    alignItems:"center",
    justifyContent:"space-between",
    gap:8,
    // Set BOTH borderBottomLeftRadius and -RightRadius explicitly in
    // each state — React's diffing sometimes leaves the open-state's
    // 0-radius "stuck" on the DOM when the panel closes because the
    // closed-state spread only resets other props. Explicit values in
    // both states guarantees clean reconciliation. Same trick we use
    // for borderBottomColor below.
    ...(open
      ?{borderBottomLeftRadius:0,borderBottomRightRadius:0,borderBottomColor:"#2d2640",position:"relative",zIndex:51}
      :{borderBottomLeftRadius:6,borderBottomRightRadius:6,borderBottomColor:"#2d2640"}
    ),
  };
  return (
    <div ref={ref} style={{position:"relative"}}>
      <button onClick={()=>setOpen(o=>!o)} type="button" style={triggerStyle}>
        <span style={{whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>{displayLabel}</span>
        <Ic name="ChevronDown" size={11} style={{color:"#64748b",flexShrink:0,transform:open?"rotate(180deg)":"rotate(0)",transition:"transform .15s"}}/>
      </button>
      {open&&(
        <div className="vp-scroll-dark" style={{position:"absolute",top:"100%",left:0,right:0,background:"#181426",border:"1px solid #2d2640",borderTop:"none",borderRadius:"0 0 6px 6px",boxShadow:"0 14px 30px rgba(0,0,0,.5)",zIndex:50,maxHeight:320,overflowY:"auto",padding:0}}>
          {/* "None" — top-of-dropdown "no music" option. Styled to
              read as a sibling of the category headers below, not as
              a track row. Same padding as headers + a small muted-
              speaker icon in the same slot as the chevron, so "None"
              text aligns vertically with the category labels. The
              icon gives a clear visual signal: "no audio selected."
              The 3px left-border accent still marks selection. */}
          {(()=>{
            const selected=value==="none"||!value;
            return (
              <div
                onClick={()=>{if(!selected)onChange("none");setOpen(false);}}
                style={{padding:"9px 12px 9px 9px",minHeight:34,boxSizing:"border-box",display:"flex",alignItems:"center",fontSize:12.5,color:selected?"#a5b4fc":"#cbd5e1",cursor:"pointer",transition:"background .12s, color .12s, border-left-color .12s",background:"transparent",fontWeight:selected?600:500,letterSpacing:".1px",borderLeft:"3px solid "+(selected?"#5a52e0":"transparent"),gap:6}}
                onMouseEnter={e=>{if(!selected){e.currentTarget.style.background="rgba(90,82,224,.08)";e.currentTarget.style.color="#fff";}}}
                onMouseLeave={e=>{e.currentTarget.style.background="transparent";e.currentTarget.style.color=selected?"#a5b4fc":"#cbd5e1";}}
              >
                <Ic name="VolumeX" size={10} style={{color:"#64748b",flexShrink:0}}/>
                <span>None</span>
              </div>
            );
          })()}
          {/* Category accordion */}
          {grouped.map(g=>{
            const expanded=expandedStyle===g.style;
            // Highlight the category header if it contains the
            // currently-selected track (so the agent can see at a
            // glance which category their pick belongs to even when
            // it's collapsed elsewhere).
            // containsSelection was previously used to color the
            // category header purple+bold when it contained the
            // selected track/voice. Removed — the expanded bg color
            // is enough indication of which category is active; the
            // text color/weight no longer changes based on selection.
            return (
              <div key={g.style} style={{borderTop:"1px solid #2d2640"}}>
                <div
                  onClick={()=>setExpandedStyle(expanded?null:g.style)}
                  // Two-state bg so headers always read as separators
                  // (never blend into track rows):
                  //   collapsed → #1c172a (subtle elevation; clearly
                  //               distinct from the panel's #181426
                  //               and from transparent track rows)
                  //   expanded  → #241e3a (more elevated; reads as
                  //               "actively open section")
                  // Hover bumps both states up one shade so the
                  // interactive feel stays consistent regardless of
                  // open/closed state.
                  style={{padding:"9px 12px",fontSize:12.5,color:"#cbd5e1",cursor:"pointer",transition:"background .12s, color .12s",background:expanded?"#241e3a":"#1c172a",fontWeight:500,display:"flex",alignItems:"center",justifyContent:"space-between",gap:8}}
                  onMouseEnter={e=>{e.currentTarget.style.background=expanded?"#2c2547":"#241e3a";}}
                  onMouseLeave={e=>{e.currentTarget.style.background=expanded?"#241e3a":"#1c172a";}}
                >
                  <span style={{display:"inline-flex",alignItems:"center",gap:6}}>
                    <Ic name="ChevronDown" size={10} style={{color:"#64748b",transform:expanded?"rotate(0)":"rotate(-90deg)",transition:"transform .15s"}}/>
                    {g.label}
                  </span>
                  <span style={{fontSize:10,color:"#475569",fontWeight:500}}>{g.tracks.length} {g.tracks.length===1?"Track":"Tracks"}</span>
                </div>
                {expanded&&g.tracks.map(t=>{
                  const selected=currentTrack&&currentTrack.id===t.id;
                  const isFavorited=(favs.music||[]).includes(t.id);
                  // Row layout (May 2026 favorites rework):
                  //   LEFT: star icon (always present, aligned column
                  //         down the dropdown) + track title
                  //   RIGHT: unmute icon (only on selected row, when
                  //          audio is muted)
                  //
                  // Selection indicator is a 3px purple LEFT BORDER
                  // instead of a ✓ checkmark — frees up the leftmost
                  // slot for the star, which the agent asked to align
                  // in a single column. Purple text + 600 weight on
                  // the selected row still differentiates it without
                  // re-using a background color that would compete
                  // with the category-header backgrounds.
                  return (
                    <div
                      key={t.id}
                      // Keep the menu open after a track pick so the
                      // agent can audition multiple tracks without
                      // reopening (same UX as VoiceSelect). Click
                      // outside (or the trigger again) to close.
                      onClick={()=>{if(!selected)onChange(t.id);}}
                      style={{padding:"9px 12px 9px 9px",minHeight:34,boxSizing:"border-box",fontSize:11.5,color:selected?"#a5b4fc":"#94a3b8",cursor:"pointer",transition:"background .12s, color .12s, border-left-color .12s",background:"transparent",fontWeight:selected?600:400,letterSpacing:".1px",borderTop:"1px solid #2d2640",borderLeft:"3px solid "+(selected?"#5a52e0":"transparent"),display:"flex",alignItems:"center",justifyContent:"space-between",gap:10}}
                      onMouseEnter={e=>{if(!selected){e.currentTarget.style.background="rgba(90,82,224,.10)";e.currentTarget.style.color="#fff";}}}
                      onMouseLeave={e=>{e.currentTarget.style.background="transparent";e.currentTarget.style.color=selected?"#a5b4fc":"#94a3b8";}}
                    >
                      <span style={{display:"inline-flex",alignItems:"center",gap:10,minWidth:0}}>
                        <FavoriteStar
                          favorited={isFavorited}
                          onClick={()=>toggleFavorite("music",t.id)}
                        />
                        <span>{t.title}</span>
                      </span>
                      {selected&&audioMuted&&onUnmute&&(
                        <Tip text="Unmute" pos="top" delay={300} tipStyle={{background:"#0f1720",border:"1px solid #1e293b",color:"#fff",fontWeight:600}} arrowBg="#0f1720" arrowBorder="#1e293b">
                          <span
                            onClick={(e)=>{e.stopPropagation();onUnmute(e);}}
                            style={{display:"inline-flex",alignItems:"center",justifyContent:"center",color:"#5a52e0",cursor:"pointer",transition:"color .12s",lineHeight:0,flexShrink:0}}
                            onMouseEnter={e=>{e.currentTarget.style.color="#F4BD58";}}
                            onMouseLeave={e=>{e.currentTarget.style.color="#5a52e0";}}
                          >
                            <Ic name="Volume2" size={16}/>
                          </span>
                        </Tip>
                      )}
                    </div>
                  );
                })}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// FlyingIcon — animation that visually "throws" a small Volume2
// icon from the clicked-unmute spot to the preview's mute button.
// Renders position:fixed so it floats above the dropdown panel and
// across the whole viewport. Uses a two-pass mount (initial render
// at start coords, then requestAnimationFrame flips transform to
// the destination delta) so the CSS transition has somewhere to go.
// Slight cubic-bezier overshoot reads as "physical" rather than
// linear; scale shrinks to 0.6 at landing to suggest the icon
// "snapping into" the mute button.
function FlyingIcon({startX,startY,endX,endY,duration}){
  const[transform,setTransform]=useState("translate(-50%,-50%) scale(1)");
  useEffect(()=>{
    let raf=requestAnimationFrame(()=>{
      raf=requestAnimationFrame(()=>{
        const dx=endX-startX;
        const dy=endY-startY;
        setTransform(`translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(0.6)`);
      });
    });
    return()=>cancelAnimationFrame(raf);
  },[endX,endY,startX,startY]);
  return (
    <div style={{
      position:"fixed",
      left:startX,
      top:startY,
      transform,
      transition:`transform ${duration}ms cubic-bezier(.55,.0,.35,1.25)`,
      zIndex:9999,
      pointerEvents:"none",
      color:"#F4BD58",
      filter:"drop-shadow(0 2px 8px rgba(244,189,88,.6))",
    }}>
      <Ic name="Volume2" size={20}/>
    </div>
  );
}

// VoiceSelect — accordion dropdown for voice picking. Same shape
// as MusicSelect (two-level: None + 2 gender categories, only one
// category expanded at a time, audition-on-click) but with voices
// instead of tracks. Each row shows the voice name + descriptor
// (e.g. "Aria" + "Professional"). Voices are pre-grouped by gender
// in VOICE_PRESETS.
function VoiceSelect({value,voices,onChange,audioMuted,onUnmute,onAudition}){
  const[open,setOpen]=useState(false);
  const ref=useRef(null);
  // Live favorites — see MusicSelect for the full rationale.
  const favs=useFavorites();
  useEffect(()=>{
    if(!open)return;
    const handler=(e)=>{if(ref.current&&!ref.current.contains(e.target))setOpen(false);};
    document.addEventListener("mousedown",handler);
    return()=>document.removeEventListener("mousedown",handler);
  },[open]);
  const currentVoice=voices.find(v=>v.value===value);
  const currentGender=currentVoice?currentVoice.gender:null;
  // When the current voice is favorited, auto-expand Favorites. Else
  // open the current voice's gender section so the agent sees their
  // pick highlighted without having to navigate.
  const _voiceIsFavorite=currentVoice&&(favs.voices||[]).includes(currentVoice.value);
  const _initialExpandedVoice=_voiceIsFavorite?"favorites":currentGender;
  const[expandedGender,setExpandedGender]=useState(_initialExpandedVoice);
  useEffect(()=>{if(open)setExpandedGender(_voiceIsFavorite?"favorites":currentGender);},[open,currentGender,_voiceIsFavorite]);
  // Trigger label — voice name (no descriptor — closed trigger
  // should stay compact). "Aria" / "Sonia" / "None".
  const displayLabel=(value==="none"||!value)?"None":(currentVoice?currentVoice.label:value.charAt(0).toUpperCase()+value.slice(1));
  // Group: Female first, Male second (alpha). None is rendered
  // separately at top of the panel, like MusicSelect.
  const GROUPS=[
    {gender:"female",label:"Female"},
    {gender:"male",  label:"Male"},
  ];
  const baseGrouped=GROUPS.map(g=>({
    ...g,
    voices:voices.filter(v=>v.gender===g.gender),
  })).filter(g=>g.voices.length>0);
  // Pinned "Favorites" group — only present when the agent has
  // starred at least one voice. Pulls from saved favorite values in
  // the order they were starred. Uses gender:"favorites" as the
  // expand-key so it co-exists with the gender sections cleanly.
  const favVoices=(favs.voices||[])
    .map(val=>voices.find(v=>v.value===val))
    .filter(Boolean);
  const grouped=favVoices.length>0
    ? [{gender:"favorites",label:"Favorites",voices:favVoices},...baseGrouped]
    : baseGrouped;
  const triggerStyle={
    ...fieldInputStyle(),
    textAlign:"left",
    cursor:"pointer",
    display:"flex",
    alignItems:"center",
    justifyContent:"space-between",
    gap:8,
    // Set BOTH borderBottomLeftRadius and -RightRadius explicitly in
    // each state — React's diffing sometimes leaves the open-state's
    // 0-radius "stuck" on the DOM when the panel closes because the
    // closed-state spread only resets other props. Explicit values in
    // both states guarantees clean reconciliation. Same trick we use
    // for borderBottomColor below.
    ...(open
      ?{borderBottomLeftRadius:0,borderBottomRightRadius:0,borderBottomColor:"#2d2640",position:"relative",zIndex:51}
      :{borderBottomLeftRadius:6,borderBottomRightRadius:6,borderBottomColor:"#2d2640"}
    ),
  };
  return (
    <div ref={ref} style={{position:"relative"}}>
      <button onClick={()=>setOpen(o=>!o)} type="button" style={triggerStyle}>
        <span style={{whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>{displayLabel}</span>
        <Ic name="ChevronDown" size={11} style={{color:"#64748b",flexShrink:0,transform:open?"rotate(180deg)":"rotate(0)",transition:"transform .15s"}}/>
      </button>
      {open&&(
        <div className="vp-scroll-dark" style={{position:"absolute",top:"100%",left:0,right:0,background:"#181426",border:"1px solid #2d2640",borderTop:"none",borderRadius:"0 0 6px 6px",boxShadow:"0 14px 30px rgba(0,0,0,.5)",zIndex:50,maxHeight:340,overflowY:"auto",padding:0}}>
          {/* "None" — top-of-dropdown "no voice" option. Same styling
              treatment as MusicSelect's None row: looks like a sibling
              of category headers (chevron-sized icon, same padding,
              same text weight), with a muted-speaker icon signaling
              "no audio selected." */}
          {(()=>{
            const selected=value==="none"||!value;
            return (
              <div
                onClick={()=>{if(!selected)onChange("none");setOpen(false);}}
                style={{padding:"9px 12px 9px 9px",minHeight:34,boxSizing:"border-box",display:"flex",alignItems:"center",fontSize:12.5,color:selected?"#a5b4fc":"#cbd5e1",cursor:"pointer",transition:"background .12s, color .12s, border-left-color .12s",background:"transparent",fontWeight:selected?600:500,letterSpacing:".1px",borderLeft:"3px solid "+(selected?"#5a52e0":"transparent"),gap:6}}
                onMouseEnter={e=>{if(!selected){e.currentTarget.style.background="rgba(90,82,224,.08)";e.currentTarget.style.color="#fff";}}}
                onMouseLeave={e=>{e.currentTarget.style.background="transparent";e.currentTarget.style.color=selected?"#a5b4fc":"#cbd5e1";}}
              >
                <Ic name="VolumeX" size={10} style={{color:"#64748b",flexShrink:0}}/>
                <span>None</span>
              </div>
            );
          })()}
          {grouped.map(g=>{
            const expanded=expandedGender===g.gender;
            // (containsSelection removed — see MusicSelect for the
            // rationale: bg color is enough state indicator.)
            return (
              <div key={g.gender} style={{borderTop:"1px solid #2d2640"}}>
                <div
                  onClick={()=>setExpandedGender(expanded?null:g.gender)}
                  // Two-state bg matching MusicSelect — see that
                  // component for the rationale. Keeps category
                  // headers always visually distinct from voice rows.
                  style={{padding:"9px 12px",fontSize:12.5,color:"#cbd5e1",cursor:"pointer",transition:"background .12s, color .12s",background:expanded?"#241e3a":"#1c172a",fontWeight:500,display:"flex",alignItems:"center",justifyContent:"space-between",gap:8}}
                  onMouseEnter={e=>{e.currentTarget.style.background=expanded?"#2c2547":"#241e3a";}}
                  onMouseLeave={e=>{e.currentTarget.style.background=expanded?"#241e3a":"#1c172a";}}
                >
                  <span style={{display:"inline-flex",alignItems:"center",gap:6}}>
                    <Ic name="ChevronDown" size={10} style={{color:"#64748b",transform:expanded?"rotate(0)":"rotate(-90deg)",transition:"transform .15s"}}/>
                    {g.label}
                  </span>
                  <span style={{fontSize:10,color:"#475569",fontWeight:500}}>{g.voices.length} {g.voices.length===1?"Voice":"Voices"}</span>
                </div>
                {expanded&&g.voices.map(v=>{
                  const selected=value===v.value;
                  const isFavorited=(favs.voices||[]).includes(v.value);
                  // Row layout (May 2026 favorites rework):
                  //   LEFT cluster: star + name + (selected ? unmute icon)
                  //   RIGHT: descriptor (right-aligned, fixed slot)
                  // Selection marker = 3px purple LEFT BORDER (replaces
                  // the old ✓-slot). Star slot is always present, so
                  // every row's title aligns down a single vertical
                  // column. Purple text + 600 weight on the selected
                  // row still differentiates it without re-using a
                  // background color that would compete with the
                  // category-header backgrounds.
                  return (
                    <div
                      key={v.value}
                      onClick={()=>{
                        // Always fire onAudition so clicking the same voice
                        // re-plays the sample. Without this, the parent's
                        // voice-change useEffect early-returns (state didn't
                        // change) and the audio element stays paused at the
                        // previous end-of-clip position.
                        onAudition&&onAudition(v.value);
                        if(!selected)onChange(v.value);
                      }}
                      style={{padding:"9px 12px 9px 9px",minHeight:34,boxSizing:"border-box",fontSize:11.5,color:selected?"#a5b4fc":"#94a3b8",cursor:"pointer",transition:"background .12s, color .12s, border-left-color .12s",background:"transparent",fontWeight:selected?600:400,letterSpacing:".1px",borderTop:"1px solid #2d2640",borderLeft:"3px solid "+(selected?"#5a52e0":"transparent"),display:"flex",alignItems:"center",justifyContent:"space-between",gap:10}}
                      onMouseEnter={e=>{if(!selected){e.currentTarget.style.background="rgba(90,82,224,.10)";e.currentTarget.style.color="#fff";}}}
                      onMouseLeave={e=>{e.currentTarget.style.background="transparent";e.currentTarget.style.color=selected?"#a5b4fc":"#94a3b8";}}
                    >
                      <span style={{display:"inline-flex",alignItems:"center",gap:10,minWidth:0}}>
                        <FavoriteStar
                          favorited={isFavorited}
                          onClick={()=>toggleFavorite("voices",v.value)}
                        />
                        <span>{v.label}</span>
                        {selected&&audioMuted&&onUnmute&&(
                          <Tip text="Unmute" pos="top" delay={300} tipStyle={{background:"#0f1720",border:"1px solid #1e293b",color:"#fff",fontWeight:600}} arrowBg="#0f1720" arrowBorder="#1e293b">
                            <span
                              onClick={(e)=>{e.stopPropagation();onUnmute(e);}}
                              style={{display:"inline-flex",alignItems:"center",justifyContent:"center",color:"#5a52e0",cursor:"pointer",transition:"color .12s",lineHeight:0,flexShrink:0}}
                              onMouseEnter={e=>{e.currentTarget.style.color="#F4BD58";}}
                              onMouseLeave={e=>{e.currentTarget.style.color="#5a52e0";}}
                            >
                              <Ic name="Volume2" size={16}/>
                            </span>
                          </Tip>
                        )}
                      </span>
                      <span style={{fontSize:10.5,color:selected?"#a5b4fc":"#64748b",fontWeight:400,letterSpacing:".1px",flexShrink:0}}>
                        {v.descriptor}
                      </span>
                    </div>
                  );
                })}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// Reusable 3-bar volume preset selector. Used for both Music and
// Voice. Bars step up in height by EQUAL increments (4px) so the
// visual reads as a clean linear ramp; widths matched so each is a
// comfortable click target without dominating the field header.
// Selected level fills with brand purple; unselected stay slate
// with subtle hover to mid-gray.
function VolumeBars({value,onChange}){
  // marginRight shifts the bars left so the MIDDLE bar sits visually
  // above the dropdown's chevron below — chevron is ~12px from the
  // right edge of the SimpleSelect trigger; shifting the bars left by
  // a similar amount aligns the center bar with it.
  return (
    <div style={{display:"inline-flex",alignItems:"flex-end",gap:3,cursor:"pointer",padding:"2px 0",marginRight:9}}>
      {[
        {key:"low",   h:5},
        {key:"medium",h:9},
        {key:"high",  h:13},
      ].map(({key,h})=>{
        const on=value===key;
        return (
          <div
            key={key}
            onClick={()=>onChange(key)}
            style={{
              width:7,
              height:h,
              background:on?"#5a52e0":"#374151",
              borderRadius:1.5,
              transition:"background .15s",
              cursor:"pointer",
            }}
            onMouseEnter={e=>{if(!on)e.currentTarget.style.background="#64748b";}}
            onMouseLeave={e=>{if(!on)e.currentTarget.style.background="#374151";}}
          />
        );
      })}
    </div>
  );
}

function ToolField({label,hidden,onToggleHidden,trailing,children}){
  return (
    <div>
      <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",marginBottom:6,minHeight:14}}>
        <div style={{fontSize:11.5,color:"#64748b",fontWeight:700,letterSpacing:".1px",opacity:hidden?.55:1,transition:"opacity .15s"}}>{label}</div>
        {trailing}
      </div>
      {/* Input wrapper — relative-positioned so the eye toggle (when
          provided) can sit inside the input on the right edge,
          vertically aligned with dropdown chevrons. The input itself
          must reserve paddingRight to make room for the icon. */}
      <div style={{position:"relative",opacity:hidden?.55:1,transition:"opacity .15s"}}>
        {children}
        {/* Tip wraps children in its own position:relative inline-flex
            container, which broke our prior attempts to absolute-position
            the button relative to the field. The fix: tell Tip itself to
            span the full field height via wrapStyle, then render the
            button in normal flow inside it. Now flexbox alignItems:center
            on the Tip wrapper centers the eye perfectly within the field. */}
        {onToggleHidden&&(
          <Tip text={hidden?"Show on post":"Hide on post"} pos="top" delay={400} wrapStyle={{position:"absolute",right:6,top:0,bottom:0,alignItems:"center",zIndex:2}}>
            <button onClick={onToggleHidden} style={{width:24,height:24,background:"transparent",border:"none",cursor:"pointer",padding:0,lineHeight:0,display:"flex",alignItems:"center",justifyContent:"center",color:"#64748b",transition:"color .15s"}} onMouseEnter={e=>{e.currentTarget.style.color="#cbd5e1";}} onMouseLeave={e=>{e.currentTarget.style.color="#64748b";}}>
              {hidden?<Ic name="EyeOff" size={14}/>:<Ic name="Eye" size={14}/>}
            </button>
          </Tip>
        )}
      </div>
    </div>
  );
}
// StatusField — bespoke input for the Status field that combines:
//   1. A clickable color SWATCH on the left → opens a small color
//      picker popover so the agent can recolor a custom label.
//   2. An editable text input in the middle → free-text override.
//   3. A presets dropdown that opens on focus → click a preset to set
//      both label + color in one shot.
//   4. The standard eye toggle on the right (visibility).
//
// State is owned by the parent (label + color); this component is
// purely presentational + emits onChange.
function StatusField({label,color,onChange,hidden,onToggleHidden}){
  const[focused,setFocused]=useState(false);
  const[swatchOpen,setSwatchOpen]=useState(false);
  // Close the dropdown a tick after blur so a click on a preset has
  // time to fire. setTimeout(0) is enough — focusOut fires first, the
  // click handler runs, then we close.
  const blurTimer=useRef(null);
  const inputRef=useRef(null);
  return (
    <div>
      <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",marginBottom:6,minHeight:14}}>
        <div style={{fontSize:11.5,color:"#64748b",fontWeight:700,letterSpacing:".1px",opacity:hidden?.55:1,transition:"opacity .15s"}}>Status</div>
      </div>
      <div style={{position:"relative",opacity:hidden?.55:1,transition:"opacity .15s"}}>
        {/* When the dropdown is open, the input row drops its bottom
            corners and bottom border — same trick SimpleSelect uses to
            visually fuse the trigger with the dropdown popup below. */}
        <div style={{position:"relative",display:"flex",alignItems:"center",background:"#181426",border:"1px solid #2d2640",borderRadius:(focused||swatchOpen)?"6px 6px 0 0":6,borderBottomColor:(focused||swatchOpen)?"#181426":"#2d2640",paddingLeft:8,paddingRight:36,zIndex:(focused||swatchOpen)?31:1}}>
          {/* Color swatch — small rounded-square button that opens
              the color picker popover. Square (with a 2px corner
              radius) rather than a circle so it reads as "clickable
              control" instead of "decorative dot" — the status pill
              now uses the selected color as its full background,
              not as a leading dot, so the trigger should look like
              a button. Transparent state preserved for legacy posts
              that may have saved color="transparent" — new posts
              can't pick it since the picker dropped that option. */}
          {(()=>{
            const isTransparent=color==="transparent"||!color;
            return (
              <button
                onClick={(e)=>{e.stopPropagation();setSwatchOpen(v=>!v);}}
                style={{position:"relative",flexShrink:0,width:14,height:14,borderRadius:2,background:isTransparent?"transparent":color,border:isTransparent?"1px solid rgba(255,255,255,.45)":"none",boxSizing:"border-box",cursor:"pointer",padding:0,boxShadow:isTransparent?"none":"0 0 6px "+color+"66",transition:"transform .15s, box-shadow .15s"}}
                onMouseEnter={e=>{e.currentTarget.style.transform="scale(1.3)";if(!isTransparent)e.currentTarget.style.boxShadow="0 0 10px "+color+"cc";}}
                onMouseLeave={e=>{e.currentTarget.style.transform="";if(!isTransparent)e.currentTarget.style.boxShadow="0 0 6px "+color+"66";}}
              />
            );
          })()}
          {/* Text input — free-form label. We attach a ref so we can
              actively blur it after a preset is selected; without that,
              the input keeps focus and the dropdown stays closed (since
              focused=false but focus is still on the input → re-clicking
              the input doesn't fire onFocus again). Blurring forces a
              fresh focus cycle on the next click. */}
          <input
            ref={inputRef}
            value={label}
            onChange={e=>onChange({label:e.target.value,color})}
            onFocus={()=>{clearTimeout(blurTimer.current);setFocused(true);}}
            onClick={()=>{clearTimeout(blurTimer.current);setFocused(true);}}
            onBlur={()=>{blurTimer.current=setTimeout(()=>setFocused(false),140);}}
            style={{flex:1,minWidth:0,background:"transparent",border:"none",padding:"8px 10px",fontSize:12.5,color:"#cbd5e1",fontFamily:"inherit",outline:"none"}}
          />
        </div>
        {/* Eye visibility toggle (mirrors ToolField pattern). */}
        {onToggleHidden&&(
          <Tip text={hidden?"Show on post":"Hide on post"} pos="top" delay={400} wrapStyle={{position:"absolute",right:6,top:0,bottom:0,alignItems:"center",zIndex:2}}>
            <button onClick={onToggleHidden} style={{width:24,height:24,background:"transparent",border:"none",cursor:"pointer",padding:0,lineHeight:0,display:"flex",alignItems:"center",justifyContent:"center",color:"#64748b",transition:"color .15s"}} onMouseEnter={e=>{e.currentTarget.style.color="#cbd5e1";}} onMouseLeave={e=>{e.currentTarget.style.color="#64748b";}}>
              {hidden?<Ic name="EyeOff" size={14}/>:<Ic name="Eye" size={14}/>}
            </button>
          </Tip>
        )}
        {/* Presets dropdown — shown when input is focused. Each row is
            a {dot + label} so the agent can see the color match before
            selecting. mousedown (not click) so the input's blur doesn't
            close the dropdown before the selection registers. */}
        {focused&&(
          // Dropdown — top:100% so it sits flush against the field
          // with no gap, but keeps a borderTop:1px so there's a clear
          // visual separator line between the field's current value
          // and the preset options below. Connected enough to read as
          // one surface; separated enough that the agent's eye knows
          // where the input ends and the options begin.
          <div style={{position:"absolute",top:"100%",left:0,right:0,background:"#181426",border:"1px solid #2d2640",borderRadius:"0 0 6px 6px",boxShadow:"0 14px 30px rgba(0,0,0,.5)",zIndex:30,overflow:"hidden"}}>
            {STATUS_PRESETS.filter(p=>p.label!==label).map(p=>(
              <div
                key={p.label}
                onMouseDown={(e)=>{
                  e.preventDefault();
                  onChange({label:p.label,color:p.color});
                  setFocused(false);
                  // Force-blur the input so the next click on the field
                  // fires onFocus again and reopens the dropdown.
                  // Without this, focus stays on the input and clicking
                  // it does nothing (focused=false, but no focus event).
                  if(inputRef.current)inputRef.current.blur();
                }}
                style={{display:"flex",alignItems:"center",gap:10,padding:"9px 12px",fontSize:12.5,color:"#cbd5e1",cursor:"pointer",transition:"background .12s"}}
                onMouseEnter={e=>e.currentTarget.style.background="#1d172e"}
                onMouseLeave={e=>e.currentTarget.style.background=""}
              >
                <span style={{width:14,height:14,borderRadius:2,background:p.color,boxShadow:"0 0 6px "+p.color+"66"}}/>
                {p.label}
              </div>
            ))}
            {/* Custom — 5th row. Same visual style as preset rows
                (small swatch + label). Defaults to transparent so the
                Custom label renders cleanly without a colored backdrop
                competing with the agent's free-form copy. Agent can
                still swap to any of the 5 colors via the field's
                swatch picker. */}
            <div
              onMouseDown={(e)=>{
                e.preventDefault();
                onChange({label:"",color:"transparent"});
                setFocused(false);
                clearTimeout(blurTimer.current);
              }}
              style={{display:"flex",alignItems:"center",gap:10,padding:"9px 12px",fontSize:12.5,color:"#cbd5e1",cursor:"pointer",transition:"background .12s"}}
              onMouseEnter={e=>e.currentTarget.style.background="#1d172e"}
              onMouseLeave={e=>e.currentTarget.style.background=""}
            >
              {/* Hollow rounded square — same shape as the colored
                  preset swatches above, just unfilled. Earlier this
                  had a diagonal slash inside but at this small size
                  the slash created an optical illusion that read as
                  a circle. The hollow box alone is sufficient signal
                  for "no specific color set" against the filled
                  preset swatches above. */}
              <span style={{width:14,height:14,borderRadius:2,background:"transparent",border:"1px solid rgba(255,255,255,.5)",boxSizing:"border-box",flexShrink:0}}/>
              Custom
            </div>
          </div>
        )}
        {/* Color picker popover — connected to the field below (no
            gap, shared border) the same way the preset dropdown
            connects. Renders 8 swatches in a 4×2 grid with even
            spacing. Outside click closes via the backdrop layer. */}
        {swatchOpen&&(
          <>
            <div onClick={()=>setSwatchOpen(false)} style={{position:"fixed",inset:0,zIndex:40}}/>
            {/* Picker swatches are CIRCLES — agents preferred this shape
                over rounded squares in the dropdown. Vertical padding
                bumped to 18px top and 18px bottom to give the circles
                clearly equal breathing room above and below. The
                Transparent swatch uses a custom Tip ("Transparent")
                in place of a diagonal slash so the meaning is explicit
                rather than decorative. */}
            <div style={{position:"absolute",top:"100%",left:0,right:0,background:"#181426",border:"1px solid #2d2640",borderTop:"1px solid #2d2640",borderRadius:"0 0 6px 6px",boxShadow:"0 14px 30px rgba(0,0,0,.5)",zIndex:50,padding:"14px 14px",display:"grid",gridTemplateColumns:"repeat(5, 1fr)",gap:10,justifyItems:"center",alignItems:"center"}}>
              {STATUS_COLOR_SWATCHES.map(c=>{
                const isTransparent=c==="transparent";
                const isSelected=c===color;
                if(isTransparent){
                  return (
                    <Tip key={c} text="Transparent" pos="top" delay={300} tipStyle={{background:"#0f1720",border:"1px solid #1e293b",color:"#fff",fontWeight:600,fontSize:11}} arrowBg="#0f1720" arrowBorder="#1e293b">
                      <button
                        onClick={()=>{onChange({label,color:c});setSwatchOpen(false);}}
                        style={{width:28,height:28,borderRadius:"50%",background:"transparent",border:isSelected?"1px solid rgba(255,255,255,.85)":"1.5px solid rgba(255,255,255,.45)",cursor:"pointer",padding:0,transition:"transform .12s"}}
                        onMouseEnter={e=>e.currentTarget.style.transform="scale(1.15)"}
                        onMouseLeave={e=>e.currentTarget.style.transform=""}
                      />
                    </Tip>
                  );
                }
                return (
                  <button
                    key={c}
                    onClick={()=>{onChange({label,color:c});setSwatchOpen(false);}}
                    style={{width:28,height:28,borderRadius:"50%",background:c,border:isSelected?"1px solid rgba(255,255,255,.85)":"1.5px solid rgba(255,255,255,.15)",cursor:"pointer",padding:0,boxShadow:"0 0 6px "+c+"66",transition:"transform .12s"}}
                    onMouseEnter={e=>e.currentTarget.style.transform="scale(1.15)"}
                    onMouseLeave={e=>e.currentTarget.style.transform=""}
                  />
                );
              })}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
// FieldGate — wraps a Media Production field so it visually
// inactivates (dim + non-clickable) when the current postType doesn't
// support it. Tone / Voiceover / Narration are video-specific; gating
// them keeps the modal layout stable (vs hiding) so the Tools column
// height never reflows when the agent switches between Video /
// Carousel / Photo. The optional hint badge in the top-right of the
// gated field tells the agent why it's dimmed.
function FieldGate({active,hint,children}){
  if(active)return children;
  return (
    <div style={{position:"relative",opacity:.42,pointerEvents:"none",transition:"opacity .2s",userSelect:"none"}}>
      {children}
      {hint&&(
        <div style={{position:"absolute",top:0,right:0,fontSize:8.5,color:"#5a52e0",fontWeight:700,letterSpacing:".5px",textTransform:"uppercase",background:"rgba(90,82,224,.12)",border:"1px solid rgba(90,82,224,.35)",borderRadius:3,padding:"1px 5px"}}>{hint}</div>
      )}
    </div>
  );
}

function fieldInputStyle(hidden){
  return {
    width:"100%",
    background:"#181426",
    border:"1px solid #2d2640",
    borderRadius:6,
    padding:"8px 10px",
    fontSize:12.5,
    // Slate-300 (#cbd5e1) — softer than near-white. Easier on the
    // eye against the dark-navy input backgrounds while staying
    // legible. Matches the textarea text color too so values look
    // identical across input fields, dropdowns, and the textarea.
    color:"#cbd5e1",
    fontFamily:"inherit",
    outline:"none",
    boxSizing:"border-box",
  };
}

// Themed dropdown — replaces native <select> so we can fully control
// hover states (the OS-level dropdown menu didn't match our chrome),
// chevron arrow size + spacing (now small + subtle, like the contacts
// filters), and exclude the currently-selected option from the open
// list (no point showing what's already chosen).
function SimpleSelect({value,options,onChange,keepOpenOnSelect,audioMuted,onUnmute}){
  const[open,setOpen]=useState(false);
  const ref=useRef(null);
  // Close when clicking outside the component.
  useEffect(()=>{
    if(!open)return;
    const handler=(e)=>{
      if(ref.current&&!ref.current.contains(e.target))setOpen(false);
    };
    document.addEventListener("mousedown",handler);
    return ()=>document.removeEventListener("mousedown",handler);
  },[open]);
  const current=options.find(o=>o.value===value);
  // Trigger button — matches fieldInputStyle but when the dropdown
  // is open we round only the TOP corners + remove the bottom border
  // so the panel below appears as a continuation of the trigger
  // (consistent with `.tn-dd` elsewhere in the CRM).
  // Explicit borderBottomColor in BOTH states so React reconciles
  // cleanly when the dropdown closes. Earlier the closed state
  // simply omitted the property; React sometimes left the previous
  // "transparent" value sticking to the DOM, leaving the bottom of
  // the trigger looking unbordered after the panel closed.
  const triggerStyle={
    ...fieldInputStyle(),
    textAlign:"left",
    cursor:"pointer",
    display:"flex",
    alignItems:"center",
    justifyContent:"space-between",
    gap:8,
    // When open: square the bottom corners + keep the bottom border
    // visible (so a single hairline separates the trigger from the
    // panel below — matching the standard CRM dropdown pattern).
    ...(open
      ?{borderBottomLeftRadius:0,borderBottomRightRadius:0,borderBottomColor:"#2d2640",position:"relative",zIndex:51}
      :{borderBottomColor:"#2d2640"}
    ),
  };
  return (
    <div ref={ref} style={{position:"relative"}}>
      <button onClick={()=>setOpen(o=>!o)} type="button" style={triggerStyle}>
        <span style={{whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>{current?current.label:""}</span>
        <Ic name="ChevronDown" size={11} style={{color:"#64748b",flexShrink:0,transform:open?"rotate(180deg)":"rotate(0)",transition:"transform .15s"}}/>
      </button>
      {open&&(
        // Panel is FLUSH with the trigger (top:100%, no gap, top-
        // corners squared, top-border absent) so the two visually
        // merge into one continuous surface — same connected look
        // as the navbar dropdown (.tn-dd).
        <div className="vp-scroll-dark" style={{position:"absolute",top:"100%",left:0,right:0,background:"#181426",border:"1px solid #2d2640",borderTop:"none",borderRadius:"0 0 6px 6px",boxShadow:"0 14px 30px rgba(0,0,0,.5)",zIndex:50,maxHeight:280,overflowY:"auto",padding:0}}>
          {/* Show ALL options including the selected one. The selected
              row gets a purple tint + checkmark on the left so the
              agent can see what's currently chosen when auditioning
              voices/styles (toggling through options used to be
              confusing because the dropdown hid the current selection
              entirely). Clicking the selected row is a no-op that
              just closes the dropdown — handy if the user is just
              checking what they picked. */}
          {options.map(o=>{
            const selected=o.value===value;
            return (
              <div
                key={o.value}
                onClick={()=>{
                  if(!selected)onChange(o.value);
                  // keepOpenOnSelect=true keeps the dropdown open after
                  // a pick so the agent can audition multiple options
                  // (Voice, where each pick plays a sample) without
                  // having to reopen the menu six times. For
                  // set-and-forget dropdowns (Music style, Tone) we
                  // close immediately — standard select behavior.
                  if(!keepOpenOnSelect||selected)setOpen(false);
                }}
                style={{padding:"9px 12px 9px 28px",fontSize:12.5,color:selected?"#a5b4fc":"#cbd5e1",cursor:"pointer",transition:"background .12s, color .12s",background:selected?"rgba(90,82,224,.14)":"transparent",position:"relative",fontWeight:selected?600:400}}
                onMouseEnter={e=>{if(!selected){e.currentTarget.style.background="rgba(90,82,224,.22)";e.currentTarget.style.color="#fff";}}}
                onMouseLeave={e=>{if(!selected){e.currentTarget.style.background="transparent";e.currentTarget.style.color="#cbd5e1";}}}
              >
                {selected&&(
                  <span style={{position:"absolute",left:10,top:"50%",transform:"translateY(-50%)",color:"#5a52e0",fontSize:11,fontWeight:900,lineHeight:1}}>✓</span>
                )}
                {o.label}
                {/* Unmute icon on selected non-None row when audio is
                    muted. Same pattern as MusicSelect — discovery
                    moment for the agent to find the preview's mute
                    button. Excluded from None because muting a
                    "no voice" pick is meaningless. */}
                {selected&&o.value!=="none"&&audioMuted&&onUnmute&&(
                  <Tip text="Unmute" pos="top" delay={300}>
                    <span
                      onClick={(e)=>{e.stopPropagation();onUnmute(e);}}
                      style={{position:"absolute",right:8,top:"50%",transform:"translateY(-50%)",display:"inline-flex",alignItems:"center",justifyContent:"center",color:"#5a52e0",cursor:"pointer",transition:"color .12s",lineHeight:0}}
                      onMouseEnter={e=>{e.currentTarget.style.color="#F4BD58";}}
                      onMouseLeave={e=>{e.currentTarget.style.color="#5a52e0";}}
                    >
                      <Ic name="Volume2" size={16}/>
                    </span>
                  </Tip>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// Auto-suggest the status pill text from the listing's MLS status.
// Agents can override via the dropdown in Tools.
// Status presets — 4 canonical options, each with a brand color that
// matches the rest of the CRM's status palette. Order is intentional:
// New Listing first (most common post), then Open House, Price Reduced
// (urgency), Featured Listing (the catch-all default for evergreen posts).
//
// We deliberately dropped "Under Contract" — agents very rarely post a
// listing that already has a deal on it; if they want a victory-lap
// post we'll add a "Just Sold" status in Phase 2 with its own card style.
const STATUS_PRESETS=[
  {label:"New Listing",      color:"#10b981"}, // emerald
  {label:"Open House",       color:"#3b82f6"}, // blue
  {label:"Price Reduced",    color:"#ef4444"}, // red
  {label:"Featured Listing", color:"#d4af37"}, // gold (default)
];
// Free-form color swatches the agent can pick from when overriding the
// preset color (e.g. they want a custom label like "Coming Soon" with
// a custom color). Curated to the same brand palette so the post still
// feels on-brand.
// 5 brand status options in a single row — Gold (default), Green
// (new/listed), Blue (open house), Red (reduced/urgent), and
// transparent (no color — pill renders without a colored backdrop,
// label-only mode). Purple/orange/pink were dropped as off-brand;
// black/gray fail on the dark video gradient. The transparent
// option is the natural "Custom" default since agents using a
// non-standard label often want a clean label-only look.
const STATUS_COLOR_SWATCHES=[
  "#d4af37","#10b981","#3b82f6","#ef4444","transparent",
];
// Sentinel for "no color" — used in place of a real hex so the
// status-pill render can detect it cleanly and skip the dot.
const STATUS_COLOR_NONE="transparent";
function defaultStatusPreset(L){
  // Map MLS status → preset. Anything that doesn't match a current
  // brand status falls back to Featured Listing (the gold default).
  const s=L&&L.status?String(L.status).toLowerCase():"";
  if(s==="listed")  return STATUS_PRESETS[0]; // New Listing
  if(s==="reduced"||s==="increased") return STATUS_PRESETS[2]; // Price Reduced
  if(s==="open_house"||s==="oh")     return STATUS_PRESETS[1]; // Open House
  return STATUS_PRESETS[3]; // Featured Listing (default)
}
// Back-compat: some older code still calls defaultStatusText() expecting
// a plain string. Keep it as a thin wrapper around defaultStatusPreset.
function defaultStatusText(L){return defaultStatusPreset(L).label;}

// ─────────────────────────────────────────────────────────────────
// Typeable Date / Time pickers — same UX as the Call modal in
// activity.jsx (text input + parser + popup), reskinned for the
// dark-violet social marketing modal palette. Logic mirrors
// activity.jsx so behavior stays consistent across the app.
// ─────────────────────────────────────────────────────────────────
function parseSocialDate(s){
  if(!s)return null;
  s=s.trim();
  const mt=s.match(/^(\d{1,2})[\/\-\.](\d{1,2})(?:[\/\-\.](\d{2,4}))?$/);
  if(!mt)return null;
  const mo=parseInt(mt[1]);const da=parseInt(mt[2]);
  let yr=mt[3]?parseInt(mt[3]):new Date().getFullYear();
  if(yr<100)yr+=2000;
  if(mo<1||mo>12||da<1||da>31)return null;
  const dim=new Date(yr,mo,0).getDate();
  if(da>dim)return null;
  return yr+"-"+String(mo).padStart(2,"0")+"-"+String(da).padStart(2,"0");
}
function parseSocialTime(s){
  if(!s)return null;
  s=s.trim().toLowerCase().replace(/\s+/g,"");
  let ap=null;
  if(s.endsWith("am")){ap="am";s=s.slice(0,-2);}
  else if(s.endsWith("pm")){ap="pm";s=s.slice(0,-2);}
  else if(s.endsWith("a")){ap="am";s=s.slice(0,-1);}
  else if(s.endsWith("p")){ap="pm";s=s.slice(0,-1);}
  let h,m;
  if(s.includes(":")){const parts=s.split(":");h=parseInt(parts[0]);m=parseInt(parts[1]||"0");}
  else if(s.length<=2){h=parseInt(s);m=0;}
  else if(s.length===3){h=parseInt(s.slice(0,1));m=parseInt(s.slice(1));}
  else if(s.length===4){h=parseInt(s.slice(0,2));m=parseInt(s.slice(2));}
  else return null;
  if(isNaN(h)||isNaN(m))return null;
  if(ap==="pm"&&h<12)h+=12;
  if(ap==="am"&&h===12)h=0;
  if(ap==null&&h<8)h+=12;
  if(h<0||h>23||m<0||m>59)return null;
  return String(h).padStart(2,"0")+":"+String(m).padStart(2,"0");
}
function fmtSocialDateDisplay(ymd){
  if(!ymd)return"";
  const p=ymd.split("-");
  if(p.length!==3)return ymd;
  return String(parseInt(p[1]))+"/"+String(parseInt(p[2]))+"/"+p[0].slice(2);
}
function fmtSocialTimeDisplay(hhmm){
  if(!hhmm)return"";
  const p=hhmm.split(":");
  let h=parseInt(p[0]);const m=parseInt(p[1]||"0");
  const ap=h>=12?"PM":"AM";
  h=h%12;if(h===0)h=12;
  return h+":"+String(m).padStart(2,"0")+" "+ap;
}

// Dark popup palette (matches modal Aubergine):
const DT_POP_BG="#100c1a";
const DT_POP_BORDER="#2d2640";
const DT_POP_HOVER="#2e2545";
const DT_BRAND="#5a52e0";
const DT_MONTHS=["January","February","March","April","May","June","July","August","September","October","November","December"];
const DT_DAYS=["S","M","T","W","T","F","S"];

function DatePickerField({value,onChange,minDate}){
  // minDate: optional "YYYY-MM-DD" string. When set, any day strictly
  // before it renders disabled (grayed + no click). Used by the
  // Publish section to prevent scheduling into the past — picking
  // yesterday for a future-publish is never meaningful.
  const[text,setText]=useState(()=>fmtSocialDateDisplay(value));
  const[open,setOpen]=useState(false);
  const wrapRef=useRef(null);
  const inputRef=useRef(null);
  const initial=(value||"").split("-");
  const[calMonth,setCalMonth]=useState(initial[1]?parseInt(initial[1])-1:new Date().getMonth());
  const[calYear, setCalYear ]=useState(initial[0]?parseInt(initial[0]):new Date().getFullYear());
  // Keep the visible text in sync if `value` changes externally.
  useEffect(()=>{if(!open)setText(fmtSocialDateDisplay(value));},[value,open]);
  // Click outside closes the popup.
  useEffect(()=>{
    const h=(e)=>{if(wrapRef.current&&!wrapRef.current.contains(e.target))setOpen(false);};
    document.addEventListener("mousedown",h);
    return()=>document.removeEventListener("mousedown",h);
  },[]);
  const commit=()=>{
    const p=parseSocialDate(text);
    if(p){onChange(p);setText(fmtSocialDateDisplay(p));}
    else if(value){setText(fmtSocialDateDisplay(value));}
    else setText("");
  };
  // Build calendar grid for the current calMonth/calYear.
  const firstDow=new Date(calYear,calMonth,1).getDay();
  const dim=new Date(calYear,calMonth+1,0).getDate();
  const cells=[];
  for(let i=0;i<firstDow;i++)cells.push(null);
  for(let d=1;d<=dim;d++)cells.push(d);
  const today=new Date();
  const[ty,tm,td]=[today.getFullYear(),today.getMonth(),today.getDate()];
  const[sy,sm,sd]=value?value.split("-").map(Number):[null,null,null];
  return (
    <div ref={wrapRef} style={{position:"relative"}}>
      <div style={{position:"relative"}}>
        {/* Calendar icon — clickable focus trigger so the input opens
            the popup even when the user clicks the icon itself, with
            a hand cursor + brand-purple hover state to read as
            interactive. zIndex above the input so the click registers. */}
        <div
          onClick={()=>{if(inputRef.current)inputRef.current.focus();}}
          onMouseEnter={e=>{e.currentTarget.style.color="#5a52e0";}}
          onMouseLeave={e=>{e.currentTarget.style.color="#64748b";}}
          style={{position:"absolute",left:10,top:0,bottom:0,display:"flex",alignItems:"center",color:"#64748b",cursor:"pointer",transition:"color .15s",zIndex:2}}
        >
          <Ic name="Calendar" size={14}/>
        </div>
        <input
          ref={inputRef}
          value={text}
          placeholder="MM/DD/YY"
          onChange={e=>setText(e.target.value)}
          onFocus={(e)=>{setOpen(true);e.target.select();}}
          onBlur={commit}
          onKeyDown={(e)=>{if(e.key==="Enter"){commit();setOpen(false);e.target.blur();}else if(e.key==="Escape"){setOpen(false);e.target.blur();}}}
          className="vp-dark-input"
          style={{...fieldInputStyle(),paddingLeft:32,cursor:"text"}}
        />
      </div>
      {(
        // Popup opens UPWARD because the Publish field sits near the
        // bottom of the Tools column. Always rendered + opacity-toggled
        // (rather than conditionally mounted) so the unmount/remount
        // cycle doesn't cause a brief paint flash when closing.
        <div style={{position:"absolute",bottom:"calc(100% + 4px)",left:0,right:0,background:DT_POP_BG,border:"1px solid "+DT_POP_BORDER,borderRadius:8,boxShadow:"0 -12px 32px rgba(0,0,0,.55)",zIndex:open?60:-1,overflow:"hidden",opacity:open?1:0,pointerEvents:open?"auto":"none",transition:"opacity .12s",visibility:open?"visible":"hidden"}}>
          {/* Month/year header */}
          <div style={{background:DT_BRAND,padding:"11px 10px",display:"flex",alignItems:"center",justifyContent:"space-between"}}>
            <button onMouseDown={e=>e.preventDefault()} onClick={()=>{if(calMonth===0){setCalMonth(11);setCalYear(y=>y-1);}else setCalMonth(m=>m-1);}} style={{background:"transparent",border:"none",color:"#fff",cursor:"pointer",padding:2,display:"flex"}}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><polyline points="15 18 9 12 15 6"/></svg>
            </button>
            <span style={{fontSize:12,fontWeight:700,color:"#fff",letterSpacing:".3px"}}>{DT_MONTHS[calMonth]} {calYear}</span>
            <button onMouseDown={e=>e.preventDefault()} onClick={()=>{if(calMonth===11){setCalMonth(0);setCalYear(y=>y+1);}else setCalMonth(m=>m+1);}} style={{background:"transparent",border:"none",color:"#fff",cursor:"pointer",padding:2,display:"flex"}}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><polyline points="9 18 15 12 9 6"/></svg>
            </button>
          </div>
          {/* Day-of-week labels — sit on a tinted band that matches the
              Call modal's gray-on-light treatment, reskinned to a
              slightly-lighter Aubergine so the row visually separates
              from the day grid below. */}
          <div style={{display:"grid",gridTemplateColumns:"repeat(7,1fr)",borderBottom:"1px solid "+DT_POP_BORDER,background:"#251c40"}}>
            {DT_DAYS.map((d,i)=><div key={i} style={{padding:"9px 0",textAlign:"center",fontSize:9.5,fontWeight:700,color:"#cbd5e1",textTransform:"uppercase",letterSpacing:".6px"}}>{d}</div>)}
          </div>
          {/* Day grid */}
          <div style={{display:"grid",gridTemplateColumns:"repeat(7,1fr)",gridAutoRows:"28px",padding:4}}>
            {cells.map((d,i)=>{
              if(!d)return<div key={"e"+i}/>;
              const isT=d===td&&calMonth===tm&&calYear===ty;
              const isS=d===sd&&calMonth===sm-1&&calYear===sy;
              const cellStr=calYear+"-"+String(calMonth+1).padStart(2,"0")+"-"+String(d).padStart(2,"0");
              const isPast=!!(minDate&&cellStr<minDate);
              return (
                <div
                  key={i}
                  onMouseDown={isPast?undefined:(e)=>{
                    e.preventDefault();
                    onChange(cellStr);
                    setText(fmtSocialDateDisplay(cellStr));
                    setOpen(false);
                  }}
                  style={{margin:"0 auto",width:28,height:28,display:"flex",alignItems:"center",justifyContent:"center",fontSize:12,fontWeight:isS?700:isT?700:500,color:isPast?"#475569":(isS?"#fff":isT?"#fff":"#cbd5e1"),background:isS?DT_BRAND:"transparent",border:isT&&!isS?"1.5px solid "+DT_BRAND:"1.5px solid transparent",boxSizing:"border-box",borderRadius:4,cursor:isPast?"not-allowed":"pointer",opacity:isPast?.4:1,transition:"background .12s"}}
                  onMouseEnter={e=>{if(isPast||isS)return;e.currentTarget.style.background=DT_POP_HOVER;}}
                  onMouseLeave={e=>{if(isPast||isS)return;e.currentTarget.style.background="transparent";}}
                >{d}</div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

function TimePickerField({value,onChange,minTime}){
  // minTime: optional "HH:MM" string. When set, every slot at or before
  // it renders disabled (grayed + no click). Used by the Publish modal
  // when today's date is selected — the picker only offers future
  // times, so the agent can't schedule into the past at the source.
  // String compare works because slots are zero-padded "HH:MM".
  const[text,setText]=useState(()=>fmtSocialTimeDisplay(value));
  const[open,setOpen]=useState(false);
  const wrapRef=useRef(null);
  const listRef=useRef(null);
  const inputRef=useRef(null);
  useEffect(()=>{if(!open)setText(fmtSocialTimeDisplay(value));},[value,open]);
  useEffect(()=>{
    const h=(e)=>{if(wrapRef.current&&!wrapRef.current.contains(e.target))setOpen(false);};
    document.addEventListener("mousedown",h);
    return()=>document.removeEventListener("mousedown",h);
  },[]);
  const commit=()=>{
    const p=parseSocialTime(text);
    // Reject typed times at or before minTime — same guard as the
    // picker dropdown so the input can't be used to bypass.
    if(p&&minTime&&p<=minTime){
      if(value)setText(fmtSocialTimeDisplay(value));
      else setText("");
      return;
    }
    if(p){onChange(p);setText(fmtSocialTimeDisplay(p));}
    else if(value){setText(fmtSocialTimeDisplay(value));}
    else setText("");
  };
  // 30-min increments across 24 hours.
  const _full=[];
  for(let h=0;h<24;h++)for(let m of[0,30])_full.push(String(h).padStart(2,"0")+":"+String(m).padStart(2,"0"));
  // Filter out any slot at or before minTime — when today's date is
  // selected we just don't show the past times rather than render them
  // disabled. Less visual clutter, the dropdown always opens straight
  // to bookable slots.
  // minTime represents the EARLIEST acceptable slot (inclusive). The
  // parent already rounded it UP to a real 30-min slot, so >= here lets
  // that slot show up as the first option rather than getting filtered.
  const allTimes=minTime?_full.filter(t=>t>=minTime):_full;
  // Auto-scroll to current value when opening. We scroll the LIST
  // container directly via scrollTop instead of using scrollIntoView,
  // which by default scrolls every ancestor (including the page and
  // the modal body) — that was causing a visible "flash" / page jump
  // when the time popup opened and again when it closed.
  useEffect(()=>{
    if(!open||!listRef.current)return;
    // Center the selected value if present. If empty, default scroll
    // target is:
    //   • Today's date (minTime in play) → top of the filtered list,
    //     which is the next bookable slot.
    //   • Future date (no minTime) → current wall-clock hour rounded
    //     to the nearest half-hour. Agents anchor mentally on "now"
    //     and scroll from there, not from midnight.
    let idx=allTimes.indexOf(value);
    if(idx<0){
      if(minTime){listRef.current.scrollTop=0;return;}
      const n=new Date();
      const half=n.getMinutes()>=30?"30":"00";
      const anchor=String(n.getHours()).padStart(2,"0")+":"+half;
      idx=allTimes.indexOf(anchor);
      if(idx<0){listRef.current.scrollTop=0;return;}
    }
    const el=listRef.current.children[idx];
    if(!el)return;
    listRef.current.scrollTop=el.offsetTop-(listRef.current.clientHeight/2)+(el.clientHeight/2);
  },[open]);
  return (
    <div ref={wrapRef} style={{position:"relative"}}>
      <div style={{position:"relative"}}>
        <div
          onClick={()=>{if(inputRef.current)inputRef.current.focus();}}
          onMouseEnter={e=>{e.currentTarget.style.color="#5a52e0";}}
          onMouseLeave={e=>{e.currentTarget.style.color="#64748b";}}
          style={{position:"absolute",left:10,top:0,bottom:0,display:"flex",alignItems:"center",color:"#64748b",cursor:"pointer",transition:"color .15s",zIndex:2}}
        >
          <Ic name="Timer" size={14}/>
        </div>
        {/* Read-only input — clicking opens the picker; no keyboard
            typing. Eliminates parse-error edge cases (agent typed
            "9:13 AM" but slots are :00/:30) and guarantees every
            selection lines up with a real 30-min slot the scheduler
            can act on cleanly. */}
        <input
          ref={inputRef}
          value={text}
          placeholder="HH:MM AM/PM"
          readOnly
          onClick={()=>setOpen(true)}
          onFocus={()=>setOpen(true)}
          onKeyDown={(e)=>{if(e.key==="Escape"){setOpen(false);e.target.blur();}}}
          className="vp-dark-input"
          style={{...fieldInputStyle(),paddingLeft:32,cursor:"pointer"}}
        />
      </div>
      {(
        // Same upward-flip as the date picker. Always-rendered with
        // opacity toggle to avoid mount/unmount paint flash on close.
        <div ref={listRef} className="vp-scroll-dark" style={{position:"absolute",bottom:"calc(100% + 4px)",left:0,right:0,maxHeight:220,overflowY:"auto",background:DT_POP_BG,border:"1px solid "+DT_POP_BORDER,borderRadius:8,boxShadow:"0 -12px 32px rgba(0,0,0,.55)",zIndex:open?60:-1,opacity:open?1:0,pointerEvents:open?"auto":"none",transition:"opacity .12s",visibility:open?"visible":"hidden"}}>
          {allTimes.map(t=>{
            const sel=t===value;
            return (
              <div
                key={t}
                onMouseDown={(e)=>{e.preventDefault();onChange(t);setText(fmtSocialTimeDisplay(t));setOpen(false);}}
                style={{padding:"7px 12px",fontSize:12,color:sel?"#fff":"#cbd5e1",background:sel?DT_BRAND:"transparent",cursor:"pointer",transition:"background .1s",fontWeight:sel?700:500}}
                onMouseEnter={e=>{if(!sel)e.currentTarget.style.background=DT_POP_HOVER;}}
                onMouseLeave={e=>{if(!sel)e.currentTarget.style.background="transparent";}}
              >{fmtSocialTimeDisplay(t)}</div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function SocialPostGenerator({listing,agent,initialPost,onClose,onSave,setToast}){
  // When reopening an existing post, every state hook below seeds from
  // the saved snapshot via _init.<field>; otherwise it falls back to
  // the same defaults a brand-new post uses. We also remember
  // `initialPost.id` so handleSave can UPDATE that post in place
  // instead of inserting a duplicate row.
  const _init=initialPost||{};
  // User preferences — sticky defaults for the composer's "style"
  // fields. Two scopes:
  //
  //   • Per-postType  (tone, voice, music, aspectRatio)
  //     Nested under prefs[postType]. Switching Video → Carousel and
  //     back restores the agent's last Video picks; same for Carousel
  //     and Photo. Prevents "I made a quick photo post and now my
  //     Video defaults are wrong" friction.
  //
  //   • Global         (musicVolume, voiceVolume, lastType)
  //     Top-level. Volume preferences are about the agent's listening
  //     setup, not the post style — should carry across all post
  //     types. lastType records what was last chosen so a fresh
  //     modal lands on it instead of a hardcoded default.
  //
  // Shape:
  //   { lastType, musicVolume, voiceVolume,
  //     video:    { tone, voice, music, aspectRatio },
  //     carousel: { tone, voice, music, aspectRatio },
  //     photo:    { tone, voice, music, aspectRatio } }
  const _userPrefs=(()=>{
    try{return JSON.parse(localStorage.getItem("velocity:social-marketing:user-prefs")||"{}");}
    catch{return{};}
  })();
  // Resolve the postType FIRST so the per-type defaults below can
  // reference its prefs bucket.
  const _initialPostType=_init.postType||_userPrefs.lastType||"video";
  const _initialTypePrefs=_userPrefs[_initialPostType]||{};
  // _editingId starts from the initial post (if reopening) but is now
  // STATE rather than a constant, so flows like "auto-save on first AI
  // Generate" can promote a brand-new post to having a real API UUID
  // without remounting the composer. Once set, every subsequent
  // operation (AI Generate, Render, Save) treats this as an UPDATE
  // against the same DB row instead of creating duplicates.
  const[_editingId,_setEditingId]=useState(initialPost?.id||null);
  // Aspect ratio — hardcoded to 9:16 in v1 (universal across all
  // platforms, highest engagement in 2024-2025 data). Phase 2 brings
  // back format choice or auto-adapts server-side per platform.
  // Kept as state (vs constant) so handleSave still emits the field
  // and so reopened legacy posts with other ratios still hydrate
  // (we just don't expose the switch anymore).
  const[aspectRatio,setAspectRatio]=useState(_init.aspectRatio||_initialTypePrefs.aspectRatio||"9:16");
  // Single universal caption — same text used across all platforms.
  // Earlier we had per-platform tabs (Instagram / FB / TikTok /
  // Email) but agents post the same content everywhere in
  // practice, so the multi-tab editor was added cognitive load
  // without value. Email was also misplaced here — emailing a
  // listing to a contact is a CRM action that lives on the contact
  // detail page, not in social marketing.
  // Structured scaffold from listing data for NEW posts. NOT AI output
  // — it's a deterministic layout (opener / stats / address / closer /
  // URL / hashtags) so the agent has a formatted starting point rather
  // than a blank canvas with no context. Raw listing.description prose
  // isn't a usable post (no hook, no hashtags, no CTA), and an empty
  // textarea creates "what do I even type" friction. The scaffold gives
  // structure; the agent edits it OR hits AI Generate to rewrite the
  // copy while keeping the same shape. Editing an existing post still
  // rehydrates the saved caption (string check preserves "" as valid).
  const[caption,setCaption]=useState(()=>typeof _init.caption==="string"?_init.caption:generateUniversalCaption(listing));
  // Customization state — pre-filled with the MLS defaults so all
  // input fields show their actual current value (in regular text
  // color) instead of empty + placeholder text. Visually
  // consistent with dropdown fields like Music ("No Music"),
  // which show their selected value in the same color. Agent edits
  // the value to override; clearing the field falls back to the
  // MLS default again via the resolved* logic in the preview.
  const[customHeadline,setCustomHeadline]=useState(typeof _init.customHeadline==="string"?_init.customHeadline:(listing.addr||""));
  const[customSubhead, setCustomSubhead] =useState(typeof _init.customSubhead==="string"?_init.customSubhead:(listing.city||""));
  // Status carries BOTH a label and a color now (was just a string).
  // Defaults to the preset matched against the listing's MLS status,
  // falling back to "Featured Listing" gold for anything unmatched.
  const[customStatus,  setCustomStatus]  =useState(()=>{
    // Saved posts may carry customStatus either as the new {label,color}
    // object or as a legacy plain string (pre-Status-field-redesign).
    // Normalize both forms back to {label,color} so the field stays
    // consistent regardless of when the post was created.
    const v=_init.customStatus;
    if(v&&typeof v==="object"&&v.label)return v;
    if(typeof v==="string"&&v.trim())return{label:v,color:"#d4af37"};
    return defaultStatusPreset(listing);
  });
  const[customPrice,   setCustomPrice]   =useState(typeof _init.customPrice==="string"?_init.customPrice:fmtMoney(listing.price));
  // Hide overlays — toggled by per-field eye icons. Each major
  // overlay (status / headline / subhead / price) has its own
  // visibility flag; the eye in the field's header row flips it.
  const[hideStatus,  setHideStatus]  =useState(!!_init.hideStatus);
  const[hideHeadline,setHideHeadline]=useState(!!_init.hideHeadline);
  const[hideSubhead, setHideSubhead] =useState(!!_init.hideSubhead);
  const[hidePrice,   setHidePrice]   =useState(!!_init.hidePrice);
  // Stats and end card don't have corresponding fields, so they
  // stay always-on for v1 (Phase 2 may surface a separate toggle
  // if customer feedback wants it).
  const hideStats=false;
  const hideEnd=false;
  // Tone preset — drives animation pace + an optional filter overlay.
  // "cinematic" (default) = current calm Ken Burns; others bias the
  // motion or color treatment. Pure-CSS effects, no backend.
  const[tone,setTone]=useState(_init.tone||_initialTypePrefs.tone||"cinematic");
  // Background music — preset selection. Drives a small Web Audio
  // synthesizer (see useEffect below) that plays ambient drone
  // tones in the agent's browser while they preview the post. The
  // selected preset also persists with the saved post so Phase 2
  // can mix in the corresponding licensed track when rendering MP4.
  // Music + Voice both default ON so agents discover the features —
  // BUT actual audio playback is gated by `audioMuted` (true by default)
  // so the modal never auto-plays sound. The agent toggles a mute
  // button on the preview to actually hear the post.
  // Default to Cinematic — it's currently the only style with a real
  // MP3 on disk, so making it the default eliminates the "I picked
  // Luxury but heard Cinematic because cross-style fallback kicked in"
  // confusion. Flip back to whatever you want once each style has its
  // own curated track.
  // Default music — three-step resolution:
  //   1. _init.music — exact value the post was saved with (when
  //      editing an existing post, always honor)
  //   2. type-specific saved pref (photo/carousel/video each can have
  //      their own preferred default)
  //   3. Agent's FAVORITES — if any music tracks starred, pick one
  //      AT RANDOM on each new-post open. This gives variety in the
  //      agent's social feed (algorithm penalizes formulaic content)
  //      while staying inside the curated set they pre-approved.
  //   4. Hard fallback to "lounge-1" (Cinematic Time Lapse) — the
  //      proven good default everyone gets out of the box.
  // Random pick uses `_init?.id ? deterministic : Math.random()` — a
  // post being EDITED keeps its existing music; only fresh-new posts
  // get a random pick from favorites.
  const _favs=React.useMemo(()=>readFavorites(),[]);
  const _favMusic=_favs.music||[];
  const _defaultMusic=_initialTypePrefs.music
    ||(_favMusic.length>0?_favMusic[Math.floor(Math.random()*_favMusic.length)]:"lounge-1");
  const[music,setMusic]=useState(_init.music||_defaultMusic);
  // Stage 4 music library. Loaded from /social-marketing/music-tracks
  // whenever the music style changes. When the library has at least
  // one track with available=true (file is on disk), we play the real
  // MP3 via an <audio> element below; otherwise we fall back to the
  // existing Web Audio synth so the preview still has SOMETHING.
  // Full music library — fetched once and reused for both the
  // composer dropdown (MusicSelect needs all tracks grouped by style)
  // and the preview-track selector. Refetched whenever `music`
  // changes so the available-on-disk flags stay fresh.
  const[musicTracks,setMusicTracks]=useState([]);
  // The single track currently chosen for preview playback. Resolved
  // from `music` state by the useEffect below.
  const[musicTrack,setMusicTrack]=useState(null);
  // Music volume preset — agent-controlled via the 3-bar indicator
  // next to the Music label. Voiceover sits at full volume; music
  // sits under it. Linear values chosen so "medium" feels like a
  // typical "music behind narration" mix without overpowering.
  // Default LOW because most users were complaining the music was
  // burying the voice — better to err on the quiet side.
  const[musicVolume,setMusicVolume]=useState(_init.musicVolume||_userPrefs.musicVolume||"medium");
  // 0.04 (the old low) was effectively inaudible alongside voice at
  // 1.0 — bumped the floor + ceiling so even "low" is hearable and
  // "high" feels assertive but still below voice. All three remain
  // below the file's native level (no track ever plays at 1.0).
  const MUSIC_VOLUME_LEVELS={low:0.08,medium:0.20,high:0.40};
  // Voice volume preset — added because the rendered MP3 plays at the
  // file's native (loud) level by default and was burying the music
  // mix. Defaults to medium so the agent gets a balanced first hit;
  // they can crank to high for solo voice or drop to low when they
  // want music to feel more present.
  const[voiceVolume,setVoiceVolume]=useState(_init.voiceVolume||_userPrefs.voiceVolume||"medium");
  // Bumped from 0.45/0.75/1.00 so agents auditioning voices hear
  // them clearly even at "low" without needing to crank system
  // volume. With per-voice compensation (VOICE_GAIN_COMPENSATION)
  // also applied, all voices land at the same perceived loudness
  // at each slider position. Final gain is clamped to 1.0 in the
  // audition effect so the British voices don't clip at high.
  const VOICE_VOLUME_LEVELS={low:0.65,medium:0.88,high:1.00};
  const musicAudioRef=useRef(null);
  useEffect(()=>{
    const el=musicAudioRef.current;
    if(!el){
      console.warn("[social] music audio element not mounted");
      return;
    }
    if(!musicTrack||!musicTrack.url){
      console.log("[social] music: no track selected — pausing");
      try{el.pause();}catch{}
      return;
    }
    const base=window.VELOCITY_API_BASE||"http://localhost:3000";
    const url=`${base}${musicTrack.url}?t=${Date.now()}`;
    console.log("[social] loading music track:",musicTrack.id,"→",url,"volume=",musicVolume);
    el.src=url;
    el.volume=MUSIC_VOLUME_LEVELS[musicVolume]??MUSIC_VOLUME_LEVELS.low;
    el.load();
    // Always call play(). Browsers allow autoplay of MUTED media, so
    // the element can start playing while the user has audio off; the
    // <audio muted={audioMuted}> attribute keeps it silent until they
    // unmute, at which point it becomes audible mid-loop (no restart,
    // no race against the user-gesture autoplay policy that used to
    // bite us when play() was gated on !audioMuted).
    el.play().then(()=>{
      console.log("[social] music playback started:",musicTrack.id);
    }).catch(err=>{
      if(err?.name!=="AbortError"){
        console.warn("[social] music play() rejected:",musicTrack.id,err?.message||err);
      }
    });
  },[musicTrack]);
  // Apply volume changes live (no reload). Separate effect so the
  // agent can drag the volume control while music is playing
  // without restarting the track.
  useEffect(()=>{
    const el=musicAudioRef.current;
    if(!el)return;
    el.volume=MUSIC_VOLUME_LEVELS[musicVolume]??MUSIC_VOLUME_LEVELS.low;
  },[musicVolume]);
  // Live volume changes for both voice playback paths — voice sample
  // (audition) and synthesized-narration <audio>. Both update without
  // restarting so the agent can adjust while listening. Per-voice
  // loudness compensation is applied so e.g. Sonia (British female)
  // sounds at the same perceived volume as Aria when the slider is
  // at the same step.
  useEffect(()=>{
    const slider=VOICE_VOLUME_LEVELS[voiceVolume]??VOICE_VOLUME_LEVELS.medium;
    const gain=VOICE_GAIN_COMPENSATION[voice]??1.0;
    const v=Math.min(1,slider*gain);
    if(voiceSampleRef.current)voiceSampleRef.current.volume=v;
    if(synthAudioRef.current)synthAudioRef.current.volume=v;
  },[voiceVolume,voice]);
  // Fetch the full library ONCE per modal mount. The MusicSelect
  // dropdown needs all tracks grouped by category; the resolver
  // below picks one of them based on current `music`. Refetching on
  // every `music` change would be wasteful since the library doesn't
  // change between picks.
  useEffect(()=>{
    let cancelled=false;
    (async()=>{
      try{
        if(!window.vSocialApi)return;
        const r=await window.vSocialApi.listMusicTracks({});
        if(cancelled)return;
        setMusicTracks((r&&r.tracks)||[]);
      }catch(e){
        console.warn("[social] music library load failed:",e?.message||e);
      }
    })();
    return()=>{cancelled=true;};
  },[]);
  // Resolve the chosen `music` value into a concrete track for
  // playback. Re-runs when either the user's pick changes or the
  // library loads (so the initial track resolves once the fetch
  // completes). `music` can be a track id, a style name (legacy),
  // or "none".
  useEffect(()=>{
    if(!musicTracks.length){setMusicTrack(null);return;}
    if(!music||music==="none"){setMusicTrack(null);return;}
    //   1. exact track id with file on disk
    //   2. first available track in the requested style
    //   3. any available track (curation-phase fallback)
    let pick=musicTracks.find(t=>t.id===music&&t.available);
    if(!pick)pick=musicTracks.find(t=>t.style===music&&t.available);
    if(!pick)pick=musicTracks.find(t=>t.available);
    console.log("[social] music: pick="+music+" → resolved to:",pick?pick.id:"(none — synth fallback)");
    setMusicTrack(pick||null);
  },[music,musicTracks]);
  // Voiceover — agent picks an Azure neural voice for the listing
  // narration. Script is auto-generated from MLS data, editable
  // inline. Phase 2 ships script + voice id to the backend → Azure
  // Speech Service → MP3 cached on our CDN → mixed into the post.
  // Default voice — same three-step resolution as music EXCEPT we
  // don't randomize voice favorites. Voice character is a strong
  // brand-identity choice; randomizing it would feel sloppy across
  // a series of posts. Take the FIRST starred voice instead — gives
  // the agent a stable signature voice until they explicitly change.
  const _favVoice=(_favs.voices||[])[0];
  const[voice,setVoice]=useState(_init.voice||_initialTypePrefs.voice||_favVoice||"aria");
  // Preview state — when the agent clicks PREVIEW at the bottom of
  // the modal, we synthesize the narration via Azure and start a
  // synchronized in-modal playback: photo carousel restarts, music
  // restarts from 0, voiceover plays from 0. Replaces the old
  // "Generate Voice" affordance under the narration field.
  //
  // Hydrate from saved post: cached narrationAudioUrl (from a prior
  // render's auto-synthesis) is reused so reopening doesn't re-burn
  // Azure quota.
  const[previewAudio,setPreviewAudio]=useState(_init.narrationAudioUrl?{
    audioUrl:_init.narrationAudioUrl,
    scriptAtSynth:_init.narrationScript||"",
    voiceAtSynth:_init.voice||"aria",
    // Voice rate is always 'medium' — see runPreview comment.
    // Stored for the cache-staleness check so reopening a post
    // with an already-synthesized narration doesn't re-burn quota.
    rateAtSynth:"medium",
    mock:false,
  }:null);
  // Single state for the whole Preview lifecycle: flips true the
  // moment the agent clicks Preview, stays true through synthesis
  // AND the one-shot playback, flips back to false when the voice
  // audio finishes (or the agent cancels by clicking again).
  // Drives the button's pulsing-dots indicator end-to-end, so the
  // agent has a visible signal that the preview is running and a
  // way to stop it mid-playback.
  const[previewActive,setPreviewActive]=useState(false);
  // Hover state for the Preview button. Tracked in React (not via
  // imperative onMouseEnter/Leave) because the active state changes
  // bg+color and React's style-diffing doesn't clean up imperative
  // inline styles when state transitions — caused the "title stays
  // white after preview ends" bug. With state-driven styling React
  // owns every render, no stuck-style ghosts.
  const[previewHovered,setPreviewHovered]=useState(false);
  // Red error tip shown over the Preview or Create button when the
  // agent tries to render/preview a narration that's over the max
  // (would overrun the video loop). Values: null | "preview" | "create".
  // Auto-clears 3s later — or sooner if the user edits the narration
  // back under max — so the agent isn't stuck staring at it.
  const[overMaxTip,setOverMaxTip]=useState(null);
  // Guard against rapid duplicate clicks on CREATE / SAVE DRAFT —
  // without this, an agent clicking CREATE twice while the await chain
  // (save → renderPost → animation → close) is mid-flight creates TWO
  // posts. The 2026-05-19 incident produced 7 duplicate Meadow Lane
  // drafts from a frustrated multi-click during a slow render-queue
  // round trip. Locked === true short-circuits both handlers until
  // the in-flight save finishes.
  const[saveLocked,setSaveLocked]=useState(false);
  // Parallel state for the caption-over-max guard. Tracked separately
  // so the tip text can read "Post Character Count Over Max" vs the
  // narration's wording. Same auto-dismiss rules below.
  const[captionOverMaxTip,setCaptionOverMaxTip]=useState(null);
  // Schedule validation tip — fires when the agent clicks Create with
  // Schedule toggled on but the date or time is missing. Same red-tip
  // pattern as the over-max guards; null | "create".
  const[invalidDateTimeTip,setInvalidDateTimeTip]=useState(null);
  // Auto-dismiss the over-max tip after 3s OR the moment the agent
  // trims the narration back under the hard cap — whichever happens
  // first. Keeps the warning visible long enough to register but
  // doesn't leave a stale red bubble on screen after the fix.
  useEffect(()=>{
    if(!overMaxTip)return;
    const _max=Math.round(computeNarrationBudget({tone,photoCount:(photoState.filter(p=>p.included).length||1)})/0.70*0.90);
    if(narrationScript.length<=_max){setOverMaxTip(null);return;}
    const t=setTimeout(()=>setOverMaxTip(null),3000);
    return()=>clearTimeout(t);
  },[overMaxTip,narrationScript,tone,photoState]);
  // Same dismiss rules for the caption-over-max tip.
  useEffect(()=>{
    if(!captionOverMaxTip)return;
    const _max=computeCaptionMax(selectedPlatforms);
    if(caption.length<=_max){setCaptionOverMaxTip(null);return;}
    const t=setTimeout(()=>setCaptionOverMaxTip(null),3000);
    return()=>clearTimeout(t);
  },[captionOverMaxTip,caption,selectedPlatforms]);
  // Schedule validation tip auto-clears the moment date+time both
  // resolve to a future moment (scheduleEnabled) or after 3 seconds,
  // whichever comes first.
  useEffect(()=>{
    if(!invalidDateTimeTip)return;
    if(!scheduleToggle||scheduleEnabled){setInvalidDateTimeTip(null);return;}
    const t=setTimeout(()=>setInvalidDateTimeTip(null),3000);
    return()=>clearTimeout(t);
  },[invalidDateTimeTip,scheduleToggle,scheduleEnabled]);
  // Ref to the in-modal synthesized-narration <audio> element so
  // runPreview can drive playback imperatively + the live-volume
  // useEffect can update without remounting.
  const synthAudioRef=useRef(null);
  // Anchor for the Schedule-toggle tip so the tooltip centers over the
  // switch pill itself (not the wider label that contains "Manual" /
  // "Schedule" text). Tip's anchorRef takes precedence over wrapRef
  // for position calc but doesn't change the hover trigger.
  const scheduleToggleRef=useRef(null);
  // Bumped on Preview click to remount AnimatedPostPreview, which
  // restarts the CSS Ken Burns animations from frame 0 in sync with
  // the fresh music + voiceover playback.
  const[animKey,setAnimKey]=useState(0);
  // Voice sample preview. When the agent changes the voice dropdown
  // (and audio is unmuted), we play a short pre-rendered sample of
  // that voice so they can audition without burning Azure quota.
  // Files live at /voice-samples/<voice>.mp3 on the API. While the
  // sample is playing, browser TTS / full synthesized narration are
  // both suppressed — the sample finishes, sampleEnded flips, normal
  // playback resumes.
  const[voiceSamplePlaying,setVoiceSamplePlaying]=useState(false);
  const voiceSampleRef=useRef(null);
  const lastSampledVoiceRef=useRef(_init.voice||"aria");
  // When the agent picks a voice while audio is muted, remember it so
  // we can play the sample as soon as they unmute. Previously the
  // voice-change effect would early-return on mute and the sample
  // never queued up — agents had to re-select the voice after
  // unmuting. Storing the deferred voice here means: pick voice
  // (muted, silent) → tap unmute → sample plays automatically.
  const pendingVoiceSampleRef=useRef(null);
  // Click-to-replay tick. The voice-change useEffect below early-
  // returns when the voice dropdown VALUE didn't change — which means
  // clicking the SAME voice (to replay the sample) used to do nothing.
  // The audition tick bumps on every voice-row click; the effect
  // listens for tick changes too so a same-voice click re-fires.
  const[voiceAuditionTick,setVoiceAuditionTick]=useState(0);
  const lastAuditionTickRef=useRef(0);
  useEffect(()=>{
    // Three triggers this effect handles:
    //   (a) Voice dropdown changed AND audio unmuted → play sample now
    //   (b) Voice dropdown changed AND audio muted → DEFER (queue)
    //   (c) Agent just unmuted AND we have a queued voice → play it now
    //   (d) Audition tick incremented (same-voice click) → play sample now
    // First mount: don't auto-play. Only play when the user CHANGES
    // the voice dropdown after the modal is open, or unmutes after
    // having queued a deferred sample, or explicitly clicks to audition.
    const voiceChanged=lastSampledVoiceRef.current!==voice;
    const queuedVoice=pendingVoiceSampleRef.current;
    const justUnmuted=!audioMuted&&!!queuedVoice;
    const auditionRequested=voiceAuditionTick>0&&lastAuditionTickRef.current!==voiceAuditionTick;
    lastAuditionTickRef.current=voiceAuditionTick;
    if(!voiceChanged&&!justUnmuted&&!auditionRequested)return;
    // Decide which voice to actually play (or queue) and update bookkeeping.
    let voiceToPlay=null;
    if(voiceChanged){
      lastSampledVoiceRef.current=voice;
      if(voice==="none"){pendingVoiceSampleRef.current=null;return;}
      if(audioMuted){
        // Defer — wait for unmute.
        pendingVoiceSampleRef.current=voice;
        return;
      }
      voiceToPlay=voice;
    }else if(justUnmuted){
      voiceToPlay=queuedVoice;
    }else if(auditionRequested){
      // Same-voice replay request from a click. If muted, queue and
      // wait; otherwise play the current voice fresh.
      if(voice==="none")return;
      if(audioMuted){pendingVoiceSampleRef.current=voice;return;}
      voiceToPlay=voice;
    }
    pendingVoiceSampleRef.current=null;
    if(!voiceToPlay||voiceToPlay==="none")return;
    const el=voiceSampleRef.current;
    if(!el){
      console.warn("[social] voice sample audio element not mounted — cannot play",voiceToPlay);
      return;
    }
    // Hard-stop whatever was playing before swapping src. Without
    // pause() first, the previous .play() promise can resolve AFTER
    // we set the new src, which causes the OLD audio to keep playing
    // alongside the new one. This was the "voices speaking over each
    // other" bug. .load() then resets the element to a clean state
    // so the new src starts fresh.
    try{el.pause();}catch{}
    el.currentTime=0;
    const base=window.VELOCITY_API_BASE||"http://localhost:3000";
    const url=`${base}/voice-samples/${voiceToPlay}.mp3?t=${Date.now()}`;
    // Per-voice gain compensation. Azure's neural voices render at
    // different intrinsic loudness levels (Sonia in particular is
    // ~3 dB quieter than the en-US set). VOICE_GAIN_COMPENSATION
    // is multiplied with the slider's linear gain so the agent
    // hears consistent loudness across voices when auditioning.
    // Mirror table lives server-side in audio-mux for the rendered
    // MP4 — change BOTH places or audition won't match the render.
    const sliderGain=VOICE_VOLUME_LEVELS[voiceVolume]??VOICE_VOLUME_LEVELS.medium;
    const voiceGain=VOICE_GAIN_COMPENSATION[voiceToPlay]??1.0;
    const finalGain=Math.min(1,sliderGain*voiceGain);
    console.log("[social] playing voice sample:",voiceToPlay,"→",url,"slider="+sliderGain,"gain="+voiceGain,"final="+finalGain);
    setVoiceSamplePlaying(true);
    el.src=url;
    el.volume=finalGain;
    el.load();
    el.play().then(()=>{
      console.log("[social] voice sample playback started:",voiceToPlay);
    }).catch(err=>{
      // AbortError is expected when a new play() interrupts an
      // in-flight one — not a real failure, swallow quietly.
      if(err?.name!=="AbortError"){
        console.warn("[social] voice sample play() rejected:",voiceToPlay,err?.message||err);
      }
    });
  },[voice,audioMuted,voiceAuditionTick]);
  // runPreview — the new flagship "experience your video" action.
  // Replaces the old "Generate Voice" button: combines narration
  // synthesis with a synchronized restart of music + carousel +
  // voiceover so the agent gets a true in-modal simulation of the
  // rendered MP4. Costs ~$0.0001 of Azure quota per click (caches
  // the synth in previewAudio; re-clicking with the same inputs
  // skips re-synthesis). Saves the agent from triggering a paid
  // Shotstack render to evaluate the result.
  // Stop an in-flight preview. Used both by the onClick-while-active
  // path (agent wants to cancel) and by the synth audio's onEnded
  // (preview finished naturally). Doesn't pause music — music loops
  // as background ambiance independent of the preview lifecycle.
  const stopPreview=()=>{
    if(synthAudioRef.current){
      try{synthAudioRef.current.pause();}catch{}
    }
    setPreviewActive(false);
  };
  const runPreview=async()=>{
    // Click-during-active = cancel + bail. Lets the agent stop
    // the preview mid-playback without waiting for the voice to
    // finish reading the script.
    if(previewActive){stopPreview();return;}
    const script=(narrationScript||"").trim();
    // Allow Preview with voice="none" (music-only). Only require a
    // script when a voice IS selected.
    if(voice!=="none"&&!script){
      setToast&&setToast("Write or generate a narration script first","");
      return;
    }
    // Block Preview when narration is over the hard max — synthesizing
    // a voiceover that overruns the video loop wastes Azure quota AND
    // produces audio the render would clip. Surface the red tip over
    // the button so the agent sees exactly why nothing happened.
    // Skipped when voice="none" — no narration is synthesized in
    // music-only mode, so the script length doesn't matter.
    if(voice!=="none"){
      const _max=Math.round(computeNarrationBudget({tone,photoCount:(photoState.filter(p=>p.included).length||1)})/0.70*0.90);
      if(narrationScript.length>_max){setOverMaxTip("preview");return;}
    }
    // No caption guard on Preview — Preview doesn't use the caption at
    // all (just the video carousel + voice synth). The caption guard
    // lives in handleSave where it actually matters.
    // previewActive flips true IMMEDIATELY so the button switches
    // to dots even when synthesis is cached and skipped (otherwise
    // the dots would flash for ~10ms and disappear, looking broken).
    setPreviewActive(true);
    try{
      // Voice rate ALWAYS medium — never derived from tone. The post
      // "tone" (Fast/Medium/Slow) controls visual pacing (Ken Burns
      // slot duration), not speech speed. Azure's "slow" rate
      // elongates vowels in a way that makes any voice sound robotic
      // for the short, single-sentence narrations we typically use.
      // Matches the locked 'medium' rate the render-time synthesis
      // uses in api/routes/social-posts.ts:564.
      const rate="medium";
      let pa=previewAudio;
      const stale=!pa||pa.scriptAtSynth!==script||pa.voiceAtSynth!==voice||pa.rateAtSynth!==rate;
      // Synthesize only when there's a voice AND the cached audio
      // doesn't match the current inputs. Stateless server call —
      // no post row touched.
      if(voice!=="none"&&stale){
        const r=await window.vSocialApi.synthesizeVoiceStateless({text:script,voice,rate});
        if(r&&r.audioUrl){
          pa={audioUrl:r.audioUrl,scriptAtSynth:script,voiceAtSynth:voice,rateAtSynth:rate,mock:!!r.mock};
          setPreviewAudio(pa);
        }else{
          setToast&&setToast("Voice synthesis failed","");
        }
      }
      // Auto-unmute — the agent clicked Preview specifically to
      // experience the audio.
      setAudioMuted(false);
      // Restart photo carousel (remount via animKey bump).
      setAnimKey(k=>k+1);
      // Restart music + voice from time 0 imperatively (faster than
      // waiting for React's effect cycle).
      if(musicAudioRef.current){
        try{musicAudioRef.current.currentTime=0;musicAudioRef.current.play().catch(()=>{});}catch{}
      }
      if(synthAudioRef.current){
        try{synthAudioRef.current.currentTime=0;synthAudioRef.current.play().catch(()=>{});}catch{}
      }
      // If voice is "none", there's no synth audio to drive onEnded,
      // so the dots would stay forever. Auto-clear after a beat so
      // the music-only case behaves predictably.
      if(voice==="none"){
        setTimeout(()=>setPreviewActive(false),1500);
      }
    }catch(e){
      console.warn("[social] preview failed:",e?.message||e);
      setToast&&setToast("Preview failed","");
      setPreviewActive(false);
    }
  };
  // Mute state — gates BOTH music synth output and voice preview. Default
  // true so opening the modal is silent. Single toggle button on the
  // preview panel flips this, and the music useEffect re-runs to start
  // playback when unmuted.
  const[audioMuted,setAudioMuted]=useState(true);
  // Per-render Ken Burns pattern override (0..7) or null for normal
  // PATTERN_ORDER rotation. Drives both the in-modal preview (so the
  // agent can scrub patterns visually) AND the render call below —
  // whatever's set when they click Create gets baked into the MP4.
  const[patternOverride,setPatternOverride]=useState(null);
  // Mute-button awareness — two-phase animation when the agent
  // clicks unmute inside a dropdown row:
  //   1. A floating Volume2 icon flies from the clicked spot to the
  //      preview's mute button (~650ms, slight ease-overshoot).
  //   2. The mute button pulses gold (1.4s, existing keyframe).
  //
  // Without this the gold pulse on the preview mute button was
  // missed because the agent was looking at the dropdown. The
  // flying icon physically draws their eye to where it lands.
  const[muteFlash,setMuteFlash]=useState(false);
  const muteFlashTimerRef=useRef(null);
  const[flyingIcon,setFlyingIcon]=useState(null);
  const flyingTimerRef=useRef(null);
  const triggerUnmute=(e)=>{
    setAudioMuted(false);
    // Restart synthesized voiceover from the beginning so the
    // agent doesn't hear "...schedule a tour today" mid-script
    // when they unmute. Without this, the audio element has been
    // playing muted since the modal opened and is at whatever
    // position. Reset to currentTime=0 to start fresh.
    if(synthAudioRef.current){
      try{synthAudioRef.current.currentTime=0;}catch{}
    }
    // Compute source + destination rects for the flying icon. If
    // we can't get them (no event passed, or no mute button on
    // screen), skip straight to the pulse.
    const sourceEl=e&&e.currentTarget;
    const muteBtn=document.querySelector('[data-mute-button="1"]');
    if(sourceEl&&muteBtn){
      const s=sourceEl.getBoundingClientRect();
      const d=muteBtn.getBoundingClientRect();
      setFlyingIcon({
        startX:s.left+s.width/2,
        startY:s.top+s.height/2,
        endX:d.left+d.width/2,
        endY:d.top+d.height/2,
        id:Date.now(),
      });
      if(flyingTimerRef.current)clearTimeout(flyingTimerRef.current);
      // Fire the mute-button pulse ~50ms before the icon lands so
      // they overlap visually — the pulse "catches" the incoming
      // icon. 600ms fly + 50ms early = pulse at 550ms after click.
      flyingTimerRef.current=setTimeout(()=>{
        setFlyingIcon(null);
        setMuteFlash(true);
        if(muteFlashTimerRef.current)clearTimeout(muteFlashTimerRef.current);
        muteFlashTimerRef.current=setTimeout(()=>setMuteFlash(false),1400);
      },550);
    }else{
      // Fallback: just pulse, no fly.
      setMuteFlash(true);
      if(muteFlashTimerRef.current)clearTimeout(muteFlashTimerRef.current);
      muteFlashTimerRef.current=setTimeout(()=>setMuteFlash(false),1400);
    }
  };
  // Cleanup on unmount so a pending timer doesn't fire after the
  // modal closes.
  useEffect(()=>()=>{
    if(muteFlashTimerRef.current)clearTimeout(muteFlashTimerRef.current);
    if(flyingTimerRef.current)clearTimeout(flyingTimerRef.current);
  },[]);
  // Render trigger state. True while a Shotstack render submission is
  // in flight (POST /social-posts/:id/render). The actual MP4
  // generation happens server-side / async; the button just shows
  // "rendering…" until the API confirms the job was queued.
  const[renderBusy,setRenderBusy]=useState(false);
  // Loading state for AI Generate buttons. Disables the trigger
  // while a generation is in-flight so impatient agents don't fire
  // multiple parallel requests (which costs LLM tokens AND results
  // in the LATER response overwriting the EARLIER one's text).
  const[captionBusy,setCaptionBusy]=useState(false);
  const[narrationBusy,setNarrationBusy]=useState(false);
  // Stage 8 compliance lint. Per-textarea: { busy, issues, lastTextAtCheck }.
  // lastTextAtCheck records the text snapshot the issues were derived from
  // so we can show a stale-warning badge if the agent edits afterward.
  const[captionLint,setCaptionLint]=useState({busy:false,issues:null,checkedAt:null});
  const[narrationLint,setNarrationLint]=useState({busy:false,issues:null,checkedAt:null});
  // Run a compliance lint on either the caption or the narration. The
  // server is Claude-powered (Fair Housing trained system prompt) with
  // a regex fallback when no ANTHROPIC_API_KEY is set, so this always
  // returns SOMETHING — never throws "no AI configured."
  const runLint=async(kind)=>{
    const text=kind==="caption"?caption:narrationScript;
    if(!text||!text.trim())return;
    const setLint=kind==="caption"?setCaptionLint:setNarrationLint;
    setLint(prev=>({...prev,busy:true}));
    try{
      if(window.vSocialApi){
        const r=await window.vSocialApi.lintCopy({text,kind});
        if(r&&Array.isArray(r.issues)){
          setLint({busy:false,issues:r.issues,checkedAt:text,mock:!!r.mock});
          setToast&&setToast(r.issues.length?`${r.issues.length} compliance issue${r.issues.length===1?"":"s"} found`:"No compliance issues found","");
          return;
        }
      }
      // No API client (shouldn't happen in normal flow) — surface a hint.
      setLint({busy:false,issues:[],checkedAt:text});
      setToast&&setToast("Compliance check unavailable","");
    }catch(e){
      console.warn("[social] lint failed:",e?.message||e);
      setLint(prev=>({...prev,busy:false}));
      setToast&&setToast("Compliance check failed","");
    }
  };
  // Apply a single suggestion in place. We do a simple first-occurrence
  // replace — the snippet from the lint response is always a verbatim
  // substring of the original text, so indexOf is safe. The issue is
  // removed from the panel after apply so the agent sees forward
  // progress.
  const applyLintSuggestion=(kind,issue)=>{
    const text=kind==="caption"?caption:narrationScript;
    const setText=kind==="caption"?setCaption:setNarrationScript;
    const setLint=kind==="caption"?setCaptionLint:setNarrationLint;
    const idx=text.indexOf(issue.snippet);
    if(idx<0){
      setToast&&setToast("Couldn't locate the flagged phrase — it may have been edited","");
      return;
    }
    const next=text.slice(0,idx)+issue.suggestion+text.slice(idx+issue.snippet.length);
    setText(next);
    setLint(prev=>({...prev,issues:(prev.issues||[]).filter(i=>i!==issue),checkedAt:next}));
  };
  const dismissLint=(kind)=>{
    const setLint=kind==="caption"?setCaptionLint:setNarrationLint;
    setLint({busy:false,issues:null,checkedAt:null});
  };
  // Per-post platform selection. Defaults to all four (broadcast-to-
  // all) since that's the most common case. Agent can toggle off any
  // platform via the chips in the modal header. Hydrated from the
  // saved post on reopen so prior selections persist. The chips ARE
  // the publish-target selector — same pattern Buffer / Later /
  // Hootsuite use, agents who've used any other social tool will
  // recognize it immediately.
  const PLATFORM_KEYS=["instagram","facebook","tiktok"];
  // Post type — drives which Media Production fields are active and
  // how the preview + photo grid render. Three values:
  //   "video"    — current animated Ken Burns + music + voiceover
  //   "carousel" — multi-photo swipe gallery (static, music allowed)
  //   "photo"    — single static photo, no audio by default
  // Hydrated from a saved post on reopen; defaults to "video" for new.
  const[postType,setPostType]=useState(_initialPostType);
  // Two prefs effects working together:
  //
  // 1. Load-on-postType-change. When the agent flips Video → Carousel
  //    (or back), we re-hydrate tone/voice/music/aspectRatio from
  //    that postType's saved prefs bucket. Skipped on initial mount
  //    via prevPostTypeRef — state is already correctly initialized
  //    from prefs above. skipNextSaveRef tells the save effect to
  //    bail one cycle so it doesn't overwrite the newly-loaded
  //    prefs with the previous postType's stale field values.
  //
  // 2. Save-on-change. Writes per-postType style settings AND
  //    global volume / lastType every time anything changes.
  const prevPostTypeRef=useRef(_initialPostType);
  const skipNextSaveRef=useRef(false);
  useEffect(()=>{
    if(prevPostTypeRef.current===postType)return;
    prevPostTypeRef.current=postType;
    let prefs={};
    try{prefs=JSON.parse(localStorage.getItem("velocity:social-marketing:user-prefs")||"{}");}catch{}
    const tp=prefs[postType]||{};
    // Only flip the skip flag if we actually have something to load
    // — otherwise the save effect would skip needlessly and the
    // current state wouldn't get saved under the new postType.
    let anyLoaded=false;
    if(tp.tone){setTone(tp.tone);anyLoaded=true;}
    if(tp.voice){setVoice(tp.voice);anyLoaded=true;}
    if(tp.music){setMusic(tp.music);anyLoaded=true;}
    if(tp.aspectRatio){setAspectRatio(tp.aspectRatio);anyLoaded=true;}
    if(anyLoaded)skipNextSaveRef.current=true;
  },[postType]);
  useEffect(()=>{
    if(skipNextSaveRef.current){
      skipNextSaveRef.current=false;
      return;
    }
    try{
      let prefs={};
      try{prefs=JSON.parse(localStorage.getItem("velocity:social-marketing:user-prefs")||"{}");}catch{}
      prefs.lastType=postType;
      prefs[postType]={tone,voice,music,aspectRatio};
      prefs.musicVolume=musicVolume;
      prefs.voiceVolume=voiceVolume;
      localStorage.setItem("velocity:social-marketing:user-prefs",JSON.stringify(prefs));
    }catch{}
  },[postType,tone,voice,music,aspectRatio,musicVolume,voiceVolume]);
  // When switching INTO photo mode for the first time, auto-set music
  // to "none" — single photos rarely have music. Switching back to
  // video / carousel keeps the user's current music selection. Run
  // once-per-transition rather than every render. Tracked by previous-
  // type ref so we don't fire on the initial mount.
  // Separate ref from prevPostTypeRef above (which gates the prefs-
  // reload effect) — same idea, different effect lifecycle, kept
  // independent to avoid coupling the two responsibilities. Alex's
  // affinity-search-results branch independently renamed the same
  // duplicate-const to prevPostTypeMusicRef; resolved here in favor
  // of the local name since it's already referenced elsewhere.
  const prevPostTypeForSilenceRef=useRef(postType);
  useEffect(()=>{
    const prev=prevPostTypeForSilenceRef.current;
    if(prev!==postType){
      // Carousel + Photo both default to silent — most carousels
      // in real estate are scrolled-without-audio; agents who want
      // sound on the carousel pick a track manually. Voice stays
      // technically supported for carousel (rare but valid), just
      // not enabled by default. Photo always silent — voiceover
      // doesn't make sense for a single static image.
      if(postType==="carousel"||postType==="photo"){
        if(music!=="none")setMusic("none");
        if(voice!=="none"){
          setVoice("none");
          if(typeof window.speechSynthesis!=="undefined")try{window.speechSynthesis.cancel();}catch{}
        }
      }
      prevPostTypeForSilenceRef.current=postType;
    }
  },[postType]);
  // Connected accounts drive which platform icons in the modal header
  // are enabled vs. disabled. Same hook the hero chip strip uses, so
  // any connect/disconnect anywhere in the app updates the composer
  // header live.
  const{accounts:connectedAccounts}=useSocialAccounts();
  const isPlatformConnected=(key)=>!!connectedAccounts[key];
  const[selectedPlatforms,setSelectedPlatforms]=useState(()=>{
    if(_init.platforms&&Array.isArray(_init.platforms))return new Set(_init.platforms);
    return new Set(PLATFORM_KEYS);
  });
  const togglePlatform=(key)=>{
    // Disconnected platforms can't be toggled — the click is dead and
    // the user gets a "Not Connected" tooltip on hover instead.
    if(!isPlatformConnected(key))return;
    setSelectedPlatforms(prev=>{
      const next=new Set(prev);
      if(next.has(key))next.delete(key);
      else next.add(key);
      // Don't allow zero-platform posts — silently keep the last one
      // selected. Agents who want to "save a draft for nobody" should
      // just close without saving.
      if(next.size===0)next.add(key);
      return next;
    });
  };
  // Recommended format for the current platform set. Used in the
  // Format dropdown to mark which option is optimal — agent still
  // picks freely; this is guidance, not enforcement. Logic:
  //   • TikTok in set → 9:16 (TikTok's only well-rendered format)
  //   • Otherwise   → 1:1 (universal feed format across IG/FB)
  // We DON'T auto-switch the agent's choice anymore; we trust them
  // to read the recommendation and decide. Forcing a switch on
  // platform change felt like a bug ("why did my video reflow?").
  const recommendedFormat=selectedPlatforms.has("tiktok")?"9:16":"1:1";
  // Pre-fill with the raw listing description for NEW posts. The agent
  // sees their full authored MLS prose as starting material, trims /
  // edits to fit the narration max, or hits AI Generate to rewrite it
  // for spoken rhythm. Showing the entire description (even if it
  // exceeds the max) is intentional — agents asked to see ALL of it so
  // they know what's available to draw from. The textarea's maxLength
  // only restricts further TYPING, not the React-set value, so a long
  // description renders in full; the over-max guard on Preview/Create
  // prevents synth/render until they trim. Falls back to "" when the
  // listing has no description (legacy data / new listings). Editing
  // an existing post rehydrates the saved script.
  const[narrationScript,setNarrationScript]=useState(()=>typeof _init.narrationScript==="string"?_init.narrationScript:(listing?.description||""));
  const[isPreviewingVoice,setIsPreviewingVoice]=useState(false);
  // (Removed) previewVoice browser-TTS function. The voice preview is
  // now driven entirely by:
  //   1. /voice-samples/*.mp3 — short audition clips on dropdown change
  //   2. Synthesized narration <audio> — full Azure neural voice after
  //      the agent clicks Generate Voice
  // Both match what the rendered MP4 will contain; browser TTS does
  // not, so keeping it as a "preview" was misleading the agent.
  // Stop any preview audio when the modal unmounts.
  useEffect(()=>()=>{try{window.speechSynthesis&&window.speechSynthesis.cancel();}catch{}},[]);
  // No more browser-TTS auto-loop. The old design auto-played the
  // narration script in the modal preview via window.speechSynthesis,
  // which sounded NOTHING like the actual Azure neural voice that
  // ends up in the rendered MP4 — it was a misleading preview and
  // (per user feedback) it kicked in automatically when the modal
  // opened, surprising the agent.
  //
  // New design: preview audio is silent for voice until the agent
  // explicitly clicks Generate Voice. At that point the synthesized
  // <audio> element renders and loops the real neural voice. Voice
  // SAMPLES still play on dropdown change (audition), independent
  // of narration. Everything you hear in preview = something the
  // rendered MP4 will contain.
  //
  // This effect now only CANCELS any in-flight TTS — handles the
  // case where TTS was started by an older code path and the modal
  // reopened (defensive cleanup).
  useEffect(()=>{
    if(!window.speechSynthesis)return;
    try{window.speechSynthesis.cancel();}catch{}
    setIsPreviewingVoice(false);
    return ()=>{
      try{window.speechSynthesis.cancel();}catch{}
      setIsPreviewingVoice(false);
    };
    // Empty deps — runs once on mount to cancel anything in flight.
    // The synth/sample paths drive new audio explicitly; this just
    // ensures we never leak browser TTS that someone else started.
  },[]);
  // Web Audio context — created lazily on first non-"none" preset.
  // Persists across music changes so we don't tear down/rebuild on
  // every dropdown change. AudioContext creation is gated by a
  // user gesture (the dropdown click) to satisfy autoplay policies.
  const audioCtxRef=useRef(null);
  const audioNodesRef=useRef([]);
  useEffect(()=>{
    // Stop any currently-playing tones with a fade-out so we don't
    // get a hard click when switching presets or selecting "None".
    const stopExisting=()=>{
      const ctx=audioCtxRef.current;
      if(!ctx)return;
      const nodes=audioNodesRef.current||[];
      nodes.forEach(({osc,gain})=>{
        try{
          gain.gain.cancelScheduledValues(ctx.currentTime);
          gain.gain.linearRampToValueAtTime(0,ctx.currentTime+0.35);
          setTimeout(()=>{try{osc.stop();}catch{}},420);
        }catch{}
      });
      audioNodesRef.current=[];
    };
    stopExisting();
    if(music==="none")return;
    // Audio is muted — don't spin up oscillators at all. We re-run
    // this effect when audioMuted flips so playback starts on unmute.
    if(audioMuted)return;
    // Stage 4: if we have a real licensed MP3 to play, the synth is
    // redundant noise. Skip the oscillator path; the <audio ref="…">
    // element below handles real-music playback. Synth only runs as
    // fallback when the music library doesn't have a usable track for
    // the current style (file not yet on disk).
    if(musicTrack&&musicTrack.url)return;
    // Lazily create the AudioContext on first play. iOS Safari
    // requires this to happen during a user gesture (the click on
    // the dropdown counts).
    if(!audioCtxRef.current){
      try{audioCtxRef.current=new (window.AudioContext||window.webkitAudioContext)();}catch{return;}
    }
    const ctx=audioCtxRef.current;
    // Resume context if it was auto-suspended by the browser
    // (Chrome auto-suspends until user gesture; resume() is a noop
    // if it's already running).
    try{if(ctx.state==="suspended")ctx.resume();}catch{}
    // ── Music presets — chord + bass + reverb recipes ───────────
    // Each preset is a chord stack + a low bass note. The synth
    // engine adds 3 detuned voices per chord note (chorus richness)
    // plus a synthesized convolution reverb (~3s tail) for hall
    // ambience. Sounds noticeably more pleasant than naked oscillators.
    // Won't match licensed tracks (Phase 2 work) but gives the demo
    // real audio that varies meaningfully by preset.
    const PRESETS={
      inspirational:{wave:"sine",    bass:130.81, notes:[261.63,329.63,392.00,523.25],            reverb:0.55}, // C maj add 8va
      cinematic:    {wave:"sawtooth",bass:98.00,  notes:[196.00,233.08,293.66,349.23],            reverb:0.7},  // G min triad
      upbeat:       {wave:"triangle",bass:110.00, notes:[220.00,277.18,329.63,415.30,554.37],     reverb:0.4},  // A maj7
      ambient:      {wave:"sine",    bass:65.41,  notes:[130.81,196.00,261.63,392.00],            reverb:0.65}, // C ambient stack
      luxury:       {wave:"sine",    bass:87.31,  notes:[174.61,220.00,261.63,329.63,440.00],     reverb:0.6},  // F maj7 + 9
    };
    const preset=PRESETS[music];
    if(!preset)return;
    // Build a synthesized hall reverb by generating an exponential-
    // decay impulse response in a 2-channel buffer. Gives diffuse
    // tail without needing an external impulse file.
    const buildReverb=()=>{
      const seconds=2.8;
      const length=Math.floor(ctx.sampleRate*seconds);
      const buffer=ctx.createBuffer(2,length,ctx.sampleRate);
      for(let ch=0;ch<2;ch++){
        const data=buffer.getChannelData(ch);
        for(let i=0;i<length;i++){
          data[i]=(Math.random()*2-1)*Math.pow(1-i/length,2.2);
        }
      }
      const conv=ctx.createConvolver();
      conv.buffer=buffer;
      return conv;
    };
    const master=ctx.createGain();
    master.gain.value=0.075;
    master.connect(ctx.destination);
    const reverb=buildReverb();
    const wetGain=ctx.createGain();
    wetGain.gain.value=preset.reverb;
    reverb.connect(wetGain).connect(master);
    const dryGain=ctx.createGain();
    dryGain.gain.value=1-preset.reverb*0.3;
    dryGain.connect(master);
    // Low-pass filter to soften harsh edges of saw/triangle waves.
    const filter=ctx.createBiquadFilter();
    filter.type="lowpass";
    filter.frequency.value=2200;
    filter.Q.value=0.4;
    filter.connect(dryGain);
    filter.connect(reverb);
    const startVoice=(freq,detuneCents,gainTarget,attackSec,wave)=>{
      const osc=ctx.createOscillator();
      osc.type=wave||preset.wave;
      osc.frequency.value=freq;
      osc.detune.value=detuneCents;
      const gain=ctx.createGain();
      // Slow attack so the chord swells in pleasantly (film-score pad feel).
      gain.gain.setValueAtTime(0,ctx.currentTime);
      gain.gain.linearRampToValueAtTime(gainTarget,ctx.currentTime+attackSec);
      osc.connect(gain).connect(filter);
      osc.start();
      return{osc,gain};
    };
    const nodes=[];
    // Bass — single low note, sine wave, slow attack.
    nodes.push(startVoice(preset.bass,0,0.5,2.4,"sine"));
    // Chord — three detuned voices per note for chorus richness.
    preset.notes.forEach((freq,i)=>{
      const baseGain=0.35-i*0.04;
      [-7,0,7].forEach(detune=>{
        nodes.push(startVoice(freq,detune,baseGain,1.6+i*0.15));
      });
    });
    audioNodesRef.current=nodes;
    return ()=>{
      // Cleanup on unmount or next music change — fade out + stop.
      nodes.forEach(({osc,gain})=>{
        try{
          gain.gain.cancelScheduledValues(ctx.currentTime);
          gain.gain.linearRampToValueAtTime(0,ctx.currentTime+0.35);
          setTimeout(()=>{try{osc.stop();}catch{}},420);
        }catch{}
      });
    };
  },[music,audioMuted,musicTrack]);
  // Stop audio fully when the modal unmounts (close).
  useEffect(()=>()=>{
    try{
      audioNodesRef.current.forEach(({osc})=>{try{osc.stop();}catch{}});
      if(audioCtxRef.current&&audioCtxRef.current.state!=="closed"){
        audioCtxRef.current.close();
      }
    }catch{}
  },[]);
  // Schedule — when set, the post is saved with a scheduled-publish
  // timestamp. UI only for now; Phase 2 wires this to a real job
  // queue + platform OAuth so the post actually fires at that time.
  // Publish defaults to NOW (current date + current time). Two separate
  // inputs (date + time) so the agent can change one without re-entering
  // the other. If the user leaves both at the current moment, posting is
  // immediate; if they bump the date/time forward it becomes a schedule.
  const _pubInit=(()=>{
    // Reopening a post — hydrate from the saved scheduledAt so the
    // agent sees the same publish moment they previously chose.
    // The server stores scheduledAt as a UTC ISO timestamp; we
    // convert BACK to the agent's local timezone for display so the
    // round-trip (enter local → save UTC → load UTC → show local)
    // preserves "March 15 at 2:30 PM" verbatim regardless of TZ.
    if(_init.scheduledAt){
      const d=new Date(_init.scheduledAt);
      if(Number.isFinite(d.getTime())){
        const pad=(n)=>String(n).padStart(2,"0");
        return{
          date:`${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`,
          time:`${pad(d.getHours())}:${pad(d.getMinutes())}`,
        };
      }
    }
    // Brand-new post — default to NOW.
    const t=new Date();
    const pad=(n)=>String(n).padStart(2,"0");
    return {
      date:`${t.getFullYear()}-${pad(t.getMonth()+1)}-${pad(t.getDate())}`,
      time:`${pad(t.getHours())}:${pad(t.getMinutes())}`,
    };
  })();
  const[publishDate,setPublishDate]=useState(_pubInit.date);
  const[publishTime,setPublishTime]=useState(_pubInit.time);
  // Explicit "schedule for later" toggle. Removes the ambiguity of the
  // old model where leaving the date/time at "now" silently meant draft
  // — fields looked like a schedule but did nothing. Now the toggle
  // states the agent's intent: off = save as draft (Publish manually
  // from the card later), on = auto-publish at the chosen moment.
  // Defaults to ON when reopening a post that has a future scheduledAt
  // so the agent sees the same state they previously saved.
  // Drafts: any saved target date shows toggle ON (reminders may be
  // past — still useful to see what was set). Scheduled posts: only
  // future moments (past schedules are stale and shouldn't reopen
  // with the toggle on, since the publish-at-this-time semantics no
  // longer apply).
  const _scheduledInitially=!!_init.scheduledAt&&(
    _init.status==="draft"
      ?true
      :new Date(_init.scheduledAt).getTime()>Date.now()+60000
  );
  const[scheduleToggle,setScheduleToggle]=useState(_scheduledInitially);
  // Toggle handler: flipping ON also bumps the date/time forward to a
  // sensible future default (tomorrow 9am) if it's currently "now" or
  // earlier — otherwise the toggle would visibly turn on but the post
  // would still resolve to "draft" because the time isn't future.
  const toggleSchedule=()=>{
    if(scheduleToggle){setScheduleToggle(false);return;}
    // Flip-on clears the date/time so the agent must explicitly pick
    // a future moment rather than relying on a guess-default. Removes
    // the "schedule for whenever it happened to default to" accident.
    // Editing a previously-saved scheduled post is unaffected — that
    // state initializes scheduleToggle to true without going through
    // this handler, so the saved date/time persists on reopen.
    setPublishDate("");
    setPublishTime("");
    setScheduleToggle(true);
  };
  // Derived: combined local-datetime string used for the schedule
  // validity check (does this resolve to a future moment in the
  // agent's timezone). For saving to the API, see `scheduleAtIso`
  // below — the server's Zod schema requires a full ISO datetime
  // with offset, so we convert local-time → UTC ISO via Date round
  // trip. (Earlier code sent `${date}T${time}` which Zod rejected
  // silently, then localStorage held the post but the API didn't,
  // and the schedule "disappeared" on re-open.)
  const scheduleAt=`${publishDate}T${publishTime}`;
  const localDateTimeToIso=(dateStr,timeStr)=>{
    if(!dateStr)return null;
    const d=new Date(`${dateStr}T${timeStr||"12:00"}`);
    return Number.isFinite(d.getTime())?d.toISOString():null;
  };
  const scheduleEnabled=(()=>{
    // "Scheduled" requires BOTH the toggle ON and a future datetime.
    // Toggle off → always draft, regardless of fields.
    if(!scheduleToggle)return false;
    const when=new Date(scheduleAt).getTime();
    return Number.isFinite(when)&&when>Date.now()+60000;
  })();
  const setScheduleAt=(v)=>{
    // Back-compat shim — older callers (datetime-local input) used a
    // single combined value. Split it back into date + time.
    const [d,t]=String(v||"").split("T");
    if(d) setPublishDate(d);
    if(t) setPublishTime(t.slice(0,5));
  };
  const setScheduleEnabled=()=>{}; // no-op now (always implicit from date/time)
  // Photo state — ordered list of {idx, included} where idx points
  // back into listing.photos. Preserves both selection (toggle on/off)
  // and ORDER (drag-drop reorder). Default: first 8 photos selected
  // (typical post is a 4×2 grid; Instagram caps a carousel at 10
  // anyway). Listings with more photos than 8 default to first 8
  // selected; agent uses "+ Add photos" to bring more in. Both default
  // and max are MAX_POST_PHOTOS (8) — the default IS the cap.
  const[photoState,setPhotoState]=useState(()=>{
    // Restore the saved photo order + selection when reopening. Filter
    // out any indices that no longer exist (listing photos can change
    // out from under a saved post if the MLS feed swaps assets), then
    // top up with any new photo indices so they appear deselected at
    // the end — agent can drag them into the order if they want.
    if(Array.isArray(_init.photoOrder)&&_init.photoOrder.length){
      const photoCount=(listing.photos||[]).length;
      let validSaved=_init.photoOrder.filter(p=>p&&typeof p.idx==="number"&&p.idx<photoCount);
      // Defensive: if a pre-cap saved post has > MAX_POST_PHOTOS
      // included, trim the excess (keep the first MAX in order). This
      // can happen for posts saved before the cap was introduced.
      let inc=0;
      validSaved=validSaved.map(p=>{
        if(p.included){
          if(inc>=MAX_POST_PHOTOS)return{...p,included:false};
          inc++;
        }
        return p;
      });
      const seen=new Set(validSaved.map(p=>p.idx));
      const newOnes=[];
      for(let i=0;i<photoCount;i++)if(!seen.has(i))newOnes.push({idx:i,included:false});
      if(validSaved.length)return[...validSaved,...newOnes];
    }
    return (listing.photos||[]).map((_,i)=>({idx:i,included:i<MAX_POST_PHOTOS}));
  });
  // Photo quality grades — null until the async grading completes.
  // Keyed by photo index in listing.photos. Drives both:
  //   1. A subtle ⚠ badge on flagged photos in the picker grid
  //   2. Auto-skip flagged photos when picking the default 8 on
  //      modal open (only fires if the agent hasn't manually
  //      reordered/toggled photos yet — see _userPickedPhotosRef)
  const[photoGrades,setPhotoGrades]=useState(null);
  // Track whether the agent has manually touched photo selection.
  // If they have, we leave their picks alone even when grades arrive.
  // Initial useState() default doesn't count as "touched" — only
  // explicit toggle/reorder via the photo picker or drag handlers.
  const _userPickedPhotosRef=React.useRef(false);
  // Kick off grading once per listing. Grades cache module-level so
  // re-opening the same listing in a new composer is instant. Wrapped
  // in a single effect with the listing id as the dep so a different
  // listing triggers a fresh grading pass.
  React.useEffect(()=>{
    let cancelled=false;
    const urls=(listing.photos||[]).slice();
    if(urls.length===0)return;
    gradePhotos(urls).then(grades=>{
      if(cancelled)return;
      setPhotoGrades(grades);
      // If we're editing an existing post (photoOrder came from the
      // DB) OR the agent has already started picking, don't override
      // their choices. Otherwise re-pick first 8 unflagged.
      if(_userPickedPhotosRef.current)return;
      if(Array.isArray(_init.photoOrder)&&_init.photoOrder.length)return;
      const pickedIdx=new Set(pickFirstUnflagged(grades,MAX_POST_PHOTOS));
      setPhotoState(prev=>prev.map(p=>({...p,included:pickedIdx.has(p.idx)})));
    });
    return()=>{cancelled=true;};
  // eslint-disable-next-line react-hooks/exhaustive-deps
  },[listing?.id]);
  const[photoPickerOpen,setPhotoPickerOpen]=useState(false);
  const[draggedPos,setDraggedPos]=useState(null);
  // Position the drop indicator hovers over while dragging — gives
  // the agent a clear visual of "drop will happen HERE" instead of
  // relying on the browser's faded-ghost feedback alone.
  const[dragOverPos,setDragOverPos]=useState(null);
  // Mouse position used to render our custom drag ghost. Native HTML5
  // drag image is a frozen snapshot from dragstart, so we suppress it
  // (transparent setDragImage) and follow the cursor manually here.
  // Updates on every dragover event from the photo grid.
  const[ghostPos,setGhostPos]=useState({x:0,y:0});
  // Card dimensions captured at dragstart so the floating ghost matches
  // the actual photo card size in the grid. Without this the ghost was
  // hard-coded to 60×60 which looked tiny compared to the source.
  const[ghostSize,setGhostSize]=useState({w:120,h:80});
  // Which photo card the cursor is currently over (for hover overlay
  // visibility). Stored as React state instead of mutated inline DOM
  // style — when cards reorder on drop, React reuses DOM nodes and
  // any leftover inline opacity:1 from the previous position would
  // visibly stick to the wrong card. State-driven hover avoids that.
  const[hoveredPos,setHoveredPos]=useState(null);
  const togglePhotoAt=(pos)=>{
    _userPickedPhotosRef.current=true;  // lock in the agent's choices
    setPhotoState(prev=>{
      const next=prev.map((p,i)=>i===pos?{...p,included:!p.included}:p);
      // At least one photo must remain selected.
      if(!next.some(p=>p.included)){
        setToast&&setToast("Keep at least one photo","");
        return prev;
      }
      return next;
    });
  };
  const movePhoto=(fromPos,toPos)=>{
    if(fromPos===toPos)return;
    _userPickedPhotosRef.current=true;  // lock in the agent's choices
    setPhotoState(prev=>{
      const next=[...prev];
      const[moved]=next.splice(fromPos,1);
      next.splice(toPos,0,moved);
      return next;
    });
  };
  // First-included photoState index — in Photo mode this is the only
  // "active" photo card; others render dimmed + greyscale to signal
  // they're not in use until dragged into position 1.
  const firstIncludedPos=photoState.findIndex(p=>p.included);
  // Build the photo subset the preview animates over.
  const effectivePhotos=photoState.filter(p=>p.included).map(p=>listing.photos[p.idx]);
  const effectiveListing={...listing,photos:effectivePhotos};
  useEffect(()=>{ensureSocialStyles();},[]);
  // Mount-in animation parity with the connect-modal pattern.
  const[mounted,setMounted]=useState(false);
  useEffect(()=>{const t=setTimeout(()=>setMounted(true),60);return()=>clearTimeout(t);},[]);

  // Accurate platform SVG marks instead of generic emojis. Each is a
  // simplified single-path version of the brand glyph (Instagram
  // camera outline, Facebook "f", TikTok note) drawn in the tab's
  // text color so the selected-tab brand color flows through naturally.
  const PlatformGlyph=({platform,size})=>{
    const sz=size||14;
    const p={width:sz,height:sz,viewBox:"0 0 24 24",style:{flexShrink:0}};
    if(platform==="instagram")return <svg {...p} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="2" y="2" width="20" height="20" rx="5"/><path d="M16 11.37A4 4 0 1112.63 8 4 4 0 0116 11.37z"/><line x1="17.5" y1="6.5" x2="17.51" y2="6.5"/></svg>;
    if(platform==="facebook")return <svg {...p} fill="currentColor"><path d="M24 12.07C24 5.45 18.63.07 12 .07S0 5.45 0 12.07c0 5.99 4.39 10.95 10.13 11.85v-8.38H7.08v-3.47h3.05V9.43c0-3.01 1.79-4.67 4.53-4.67 1.31 0 2.69.23 2.69.23v2.95h-1.51c-1.49 0-1.96.93-1.96 1.87v2.25h3.33l-.53 3.47h-2.8v8.38C19.61 23.03 24 18.06 24 12.07z"/></svg>;
    if(platform==="tiktok")return <svg {...p} fill="currentColor"><path d="M19.59 6.69a4.83 4.83 0 01-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 01-5.2 1.74 2.89 2.89 0 012.31-4.64 2.93 2.93 0 01.88.13V9.4a6.84 6.84 0 00-1-.05A6.33 6.33 0 005.8 20.1a6.34 6.34 0 0010.86-4.43V8.42a8.16 8.16 0 004.77 1.52v-3.4a4.85 4.85 0 01-1.84-.85z"/></svg>;
    if(platform==="email")return <svg {...p} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/></svg>;
    return null;
  };
  // Platform metadata kept around for the future "Open in <platform>"
  // share actions in Phase 2 (when we wire OAuth posting). The
  // platformMeta + PlatformGlyph helpers above stay as utilities;
  // the in-modal tab UI was removed since the agent now writes a
  // single universal caption.
  const _unused_platformMeta_kept_for_phase2={
    instagram:{label:"Instagram",color:"#E1306C"},
    facebook: {label:"Facebook", color:"#1877F2"},
    tiktok:   {label:"TikTok",   color:"#000000"},
    email:    {label:"Email",    color:"#5a52e0"},
  };
  // Regenerate the universal caption. Two paths:
  //   1. If the post has been saved (has an API UUID), hit the new
  //      /social-posts/:id/generate-caption endpoint which uses
  //      Anthropic Claude server-side (real LLM generation tuned to
  //      this specific listing's data).
  //   2. Otherwise (unsaved or API down), fall back to the local
  //      deterministic template generator — same behavior as before.
  // The API endpoint itself also has a mock fallback when no
  // ANTHROPIC_API_KEY is set, so it's always safe to call.
  const regenerate=async()=>{
    if(captionBusy)return;        // ignore double-clicks while one is in-flight
    setCaptionBusy(true);
    // Min 450ms spinner so the generating dots are visible even
    // when the API returns instantly (template fallback when
    // ANTHROPIC_API_KEY is unset).
    const _busyStart=Date.now();
    try{
      // STATELESS generation — calls Claude with the listing data
      // inline, no post is created or modified. Pure preview action.
      // The post only gets persisted when the agent explicitly clicks
      // Save / Publish. (See generateCaption(id) for the per-post
      // variant used by automation pipelines.)
      if(window.vSocialApi&&listing?.id){
        try{
          const r=await window.vSocialApi.generateCaptionStateless({
            listingId:listing.id,
            tone,
            // Give Claude ~50 chars of headroom over the recommended
            // 350 budget (CAPTION_BUDGET). Hashtags are required by
            // the system prompt; the headroom lets Claude include
            // them without compromising the body copy. Total caps
            // around 400 chars — comfortably above the engagement-
            // truncation thresholds while staying scannable.
            maxChars:CAPTION_BUDGET+50,
          });
          if(r&&typeof r.text==="string"){
            console.log("[social] AI caption updated:",{length:r.text.length,mock:!!r.mock,preview:r.text.slice(0,80)});
            setCaption(r.text);
            // Toast removed — the textarea visibly updates with the
            // new caption, which is its own confirmation. The toast
            // was redundant + cluttered the lower-right corner during
            // iteration.
            return;
          }
        }catch(e){
          console.warn("[social] API caption generation failed, falling back to local:",e?.message||e);
        }
      }
      // Local fallback — preserves prior behavior when offline / API down.
      setCaption(generateUniversalCaption(listing));
    }finally{
      const elapsed=Date.now()-_busyStart;
      if(elapsed<450)await new Promise(r=>setTimeout(r,450-elapsed));
      setCaptionBusy(false);
    }
  };

  // (Removed: copyToClipboard + openInPlatform helpers.) Direct
  // posting is Phase 2 work — it needs platform OAuth + app review.
  // Until then, the agent edits the caption inline and clicks Save
  // to keep the post in their history; pasting into a platform is a
  // manual step done outside this app.

  // Build the API payload from the current composer state. Used by
  // both handleSave and ensureApiPostId (auto-save-on-first-action).
  // Centralized so adding a new field only requires one edit.
  const buildPostBodyForApi=()=>{
    // Persist the cached preview synthesis if it's fresh — saves
    // the server from re-synthesizing on the first render. If
    // script/voice has changed since the last Preview, omit it and
    // let the render route synthesize fresh. Same staleness logic
    // the Preview button uses. Voice rate is always 'medium' —
    // tone drives video pacing, not speech speed.
    const rate="medium";
    const previewFresh=!!previewAudio?.audioUrl
      && previewAudio.scriptAtSynth===narrationScript
      && previewAudio.voiceAtSynth===voice
      && previewAudio.rateAtSynth===rate;
    return {
      listingId:listing.id,
      listingAddr:listing.addr,
      listingCity:listing.city,
      primaryPhoto:effectivePhotos[0]||(listing.photos||[])[0]||"",
      caption,
      narrationScript,
      narrationAudioUrl:previewFresh?previewAudio.audioUrl:null,
      postType,
      aspectRatio,
      tone,
      voice,
      music,
      // Agent's preview-time volume slider values — persisted so the
      // rendered MP4 matches the loudness mix they heard in preview.
      musicVolume,
      voiceVolume,
      customHeadline,
      customSubhead,
      customStatus,
      customPrice,
      hidePrice,hideStats,hideStatus,hideHeadline,hideSubhead,hideEnd,
      photoOrder:photoState,
      platforms:Array.from(selectedPlatforms),
      scheduledAt:scheduleEnabled?scheduleAt:null,
    };
  };

  // Ensure the composer has a real API post UUID. If the post was
  // opened from the Recent Posts grid (or auto-promoted earlier in
  // this session) _editingId is already a UUID and this is a no-op.
  // Otherwise we POST the current composer state to /social-posts to
  // create the row, promote _editingId so subsequent operations PATCH
  // the same row, and return the new UUID. Callers that need an API
  // id (AI Generate, Render, Publish) use this so the agent never has
  // to manually save first.
  const isUuid=(s)=>typeof s==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);
  const ensureApiPostId=async()=>{
    if(isUuid(_editingId))return _editingId;
    if(!window.vSocialApi)return null;
    try{
      const created=await window.vSocialApi.createPost(buildPostBodyForApi());
      if(created&&created.id){
        _setEditingId(created.id);
        return created.id;
      }
    }catch(e){
      console.warn("[social] auto-save before AI action failed:",e?.message||e);
    }
    return null;
  };

  // Save → persist to API, fire onSave with the canonical post (real
  // UUID + server timestamps), then close. When reopening a saved post
  // (`_editingId` set) we preserve the original id + createdAt so the
  // recent-posts grid updates in place; new posts get fresh ids.
  //
  // Why this function is async + awaits the save (changed from the
  // earlier "fire-and-forget" implementation): the parent's
  // handlePostSaved fires `loadSocialPostsAsync().then(setRecent)`,
  // and that GET was racing the POST — the refresh would return the
  // OLD list before the new post had committed, so the card never
  // appeared in the grid until the next polling cycle (which never
  // came for non-pending posts). We also had a duplicate POST going
  // out from the auto-render block re-saving via ensureApiPostId.
  // Awaiting once up-front fixes both: parent gets the real post
  // object to insert, and the render uses the same UUID.
  // Single source of truth for serializing the composer's current
  // state to a post-shaped object. Both Save Draft and Create call
  // this so the two flows can never diverge on which fields get
  // persisted (the address-not-saving bug from earlier was a
  // field-divergence risk; centralizing eliminates it). Caller
  // overrides `status` + `scheduledAt` to express intent.
  const buildPostFromComposer=(overrides={})=>({
    id:_editingId||("sp_"+Date.now()+"_"+Math.random().toString(36).slice(2,8)),
    listingId:listing.id,
    listingAddr:listing.addr,
    listingCity:listing.city,
    primaryPhoto:effectivePhotos[0]||(listing.photos||[])[0]||"",
    caption,
    aspectRatio,
    customHeadline,customSubhead,customStatus,customPrice,
    tone,music,voice,narrationScript,hidePrice,hideStats,hideStatus,hideHeadline,hideSubhead,hideEnd,
    musicVolume,voiceVolume,
    photoOrder:photoState,
    platforms:Array.from(selectedPlatforms),
    postType,
    scheduledAt:overrides.scheduledAt!==undefined?overrides.scheduledAt:(scheduleEnabled?localDateTimeToIso(publishDate,publishTime):null),
    // status: caller always overrides — for new posts the existing
    // create path needs scheduleEnabled?"scheduled":"draft"; the
    // draft path forces "draft". For edits (_editingId set) we omit
    // the field entirely so the server keeps whatever the existing
    // row had (UPDATE DRAFT shouldn't accidentally demote a Ready).
    ..._editingId?{}:{status:overrides.status||"draft"},
    createdAt:_init.createdAt||new Date().toISOString(),
    updatedAt:new Date().toISOString(),
  });

  // Save the post as a DRAFT without kicking off a render. This is the
  // pre-render workspace state — the agent can come back later, open
  // the post, change anything, and either save again or hit CREATE to
  // burn the render. No render compute is consumed by this action.
  // Validation: still block over-max captions (the caption gets
  // persisted) but skip narration / schedule validation since those
  // only matter when a render or a scheduled publish is in play.
  const handleSaveDraft=async()=>{
    // Bail if a save is already in flight — prevents the duplicate-
    // create rapid-click bug. Setting state synchronously at the top
    // of the handler is enough; subsequent React-event-loop clicks
    // will observe saveLocked=true and short-circuit before any
    // network call fires.
    if(saveLocked)return;
    {
      const _capMax=computeCaptionMax(selectedPlatforms);
      if(caption.length>_capMax){setCaptionOverMaxTip("create");return;}
    }
    setSaveLocked(true);
    try{
    // Schedule on a DRAFT is a target/reminder, not an auto-publish
    // trigger — drafts never fire because they have no rendered MP4
    // and status="draft" is the sweeper firewall. Unlike the strict
    // scheduled-post path (requires both date AND time AND future),
    // drafts accept date-only ("post by Mar 15"). If time is blank,
    // default to noon as a neutral placeholder so the saved value
    // is a complete ISO timestamp — agents see noon on re-open and
    // can change it or ignore it. Toggle off → no target date.
    const targetDate=(scheduleToggle&&publishDate)
      ?localDateTimeToIso(publishDate,publishTime)
      :null;
    const draft=buildPostFromComposer({status:"draft",scheduledAt:targetDate});
    let persisted;
    try{
      persisted=await saveSocialPostAsync(draft);
    }catch(e){
      console.warn("[social] draft save failed:",e?.message||e);
      persisted=draft;
    }
    const post=persisted&&persisted.id?persisted:draft;
    onSave&&onSave(post);
    setToast&&setToast(_editingId?"Draft updated":"Draft saved","");
    onClose();
    }finally{
      // Release the lock so the next legitimate save can proceed. In
      // practice the modal closes via onClose() above before the
      // finally fires; this matters only on validation-bail paths
      // that throw before onClose.
      setSaveLocked(false);
    }
  };

  const handleSave=async()=>{
    // Concurrent-click guard — see saveLocked declaration. Critical
    // for CREATE because the await chain (save → renderPost →
    // onClose) is the longest in the modal; the agent might think
    // their first click missed and re-click, racing N posts onto
    // the server. saveLocked short-circuits before any network call.
    if(saveLocked)return;
    // Schedule intent without a complete future date/time = invalid.
    // Could be: date or time missing, or the resolved moment is at/
    // before now. All three states block Create with the same tip.
    if(scheduleToggle&&!scheduleEnabled){
      setInvalidDateTimeTip("create");
      return;
    }
    setSaveLocked(true);
    try{
    // Block Create when narration is over the hard max — same reason
    // as the Preview guard above: a render with an over-budget script
    // would either get clipped or overrun the loop. Cheaper to stop
    // the agent here than to consume a render slot + Azure synth.
    // Skipped when voice="none" — music-only renders ignore the
    // narration script entirely, so its length is irrelevant.
    if(voice!=="none"){
      const _max=Math.round(computeNarrationBudget({tone,photoCount:(photoState.filter(p=>p.included).length||1)})/0.70*0.90);
      if(narrationScript.length>_max){setOverMaxTip("create");return;}
    }
    // Caption over-max guard — the caption gets persisted on Create
    // and would be rejected by the strictest selected platform at
    // publish time. Block here so the agent fixes it before a render
    // slot + Azure synth are consumed.
    {
      const _capMax=computeCaptionMax(selectedPlatforms);
      if(caption.length>_capMax){setCaptionOverMaxTip("create");return;}
    }
    // Use buildPostFromComposer so SAVE DRAFT and CREATE persist the
    // exact same field set — no field-divergence risk. Status reflects
    // the agent's CREATE intent (scheduled / draft based on whether
    // they've set a future schedule date). The block below kept its
    // own copy historically but was redundant once buildPostFromComposer
    // existed. Comments inline reference the same fields for context.
    const draft={
      ...buildPostFromComposer({status:scheduleEnabled?"scheduled":"draft",scheduledAt:scheduleEnabled?scheduleAt:null}),
      // (all fields come from buildPostFromComposer above)
    };
    // ──── 1. PERSIST ────
    // Single source of truth: wait for the save to commit so we get
    // the real server post (UUID, server-side timestamps, default
    // columns the server populated). If the save fails, fall back to
    // the local draft — the user still sees their post; the next
    // page load will reconcile from the API or localStorage.
    let persisted;
    try{
      persisted=await saveSocialPostAsync(draft);
    }catch(e){
      console.warn("[social] save failed, using local draft:",e?.message||e);
      persisted=draft;
    }
    const post=persisted&&persisted.id?persisted:draft;

    // ──── 2. QUEUE RENDER (fire-and-forget) ────
    // Don't await — awaiting here delays modal close by 200-500ms
    // (BullMQ network round-trip + Shotstack submit), which the agent
    // experiences as a "cursor spinning" hang. Fire-and-forget keeps
    // the click→close transition snappy. The visual gap where the
    // newly-created card briefly reads as "Saved Draft" before the
    // BullMQ poll catches up is closed by the optimistic flag below
    // (see KICKING_OFF_RENDER): we mark the postId locally so the
    // card UI shows the rendering spinner from frame 1, no waiting
    // for the poll. Render fail path: toast surfaces, agent retries
    // from the card's failed badge.
    const renderId=post.id&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(post.id)?post.id:null;
    if(postType==="video"&&window.vSocialApi&&renderId){
      // Optimistic signal — broadcast to parent before the modal
      // closes so the new card mounts with "expecting render" state.
      try{
        window.dispatchEvent(new CustomEvent("velocity:social-render-kickoff",{detail:{postId:renderId}}));
      }catch{}
      (async()=>{
        try{
          const _body=typeof patternOverride==="number"?{patternOverride}:undefined;
          await window.vSocialApi.renderPost(renderId,_body);
        }catch(e){
          console.warn("[social] auto-render-on-create failed:",e?.message||e);
          const raw=String(e?.message||e||"unknown error");
          const clean=raw.replace(/^.*Shotstack render submit failed:\s*\d+\s*/i,"").slice(0,140);
          setToast&&setToast(`Couldn't start render — open the post and tap Retry. (${clean||"check API logs"})`,"");
        }
      })();
    }

    // ──── 3. NOTIFY PARENT ────
    // Parent's handlePostSaved refreshes the recent list AFTER this
    // returns — by now the POST has definitely committed, so the
    // refresh GET will include the new post. No more race.
    onSave&&onSave(post);

    // ──── 3. FLIGHT ANIMATION ────
    // Snap-to-card flying clone. Only for NEW posts (creating); edits
    // skip because the card already exists in the grid.
    let willAnimate=false;
    if(!_editingId){
      const frameEl=document.querySelector(".vp-frame");
      if(frameEl){
        const r=frameEl.getBoundingClientRect();
        const sourceRect={top:r.top,left:r.left,width:r.width,height:r.height};
        const primaryPhoto=post.primaryPhoto;
        try{
          window.dispatchEvent(new CustomEvent("velocity:social-post-flight",{
            detail:{post,sourceRect,primaryPhoto},
          }));
          willAnimate=true;
        }catch{}
      }
    }
    // Toast: for edits or when no flight is happening, fire immediately.
    // For new-post flights, SocialMarketingPage fires the toast at the
    // end of the animation so the order feels: animate → land → toast.
    if(!willAnimate){
      if(scheduleEnabled){
        const when=new Date(scheduleAt);
        const niceWhen=when.toLocaleDateString("en-US",{month:"short",day:"numeric"})+" at "+when.toLocaleTimeString("en-US",{hour:"numeric",minute:"2-digit"});
        setToast&&setToast(_editingId?`Updated · Scheduled for ${niceWhen}`:`Scheduled for ${niceWhen}`,"");
      }else{
        setToast&&setToast(_editingId?"Post updated · Saved to your history":"Post created · Saved to your history","");
      }
    }

    // Render queue kickoff moved to step 2 (before parent refresh)
    // so the BullMQ job exists before the new card mounts + polls.
    onClose();
    }finally{
      // Release the lock — modal usually closes via onClose() before
      // this fires, but the finally still matters if an exception
      // unwinds the await chain before close.
      setSaveLocked(false);
    }
  };

  // Backdrop click intentionally does NOT close the composer — the
  // agent has unsaved edits (caption, narration, photo reordering,
  // voice/music picks) that a misclick on the dim outer area would
  // silently destroy. Only the X button + Esc close the modal.
  return (
    <div style={{position:"fixed",inset:0,background:"rgba(0,0,0,.35)",display:"flex",alignItems:"center",justifyContent:"center",zIndex:1500,padding:24,opacity:mounted?1:0,transition:"opacity .35s ease-out"}}>
      <div style={{background:"#0f172a",borderRadius:14,width:"100%",maxWidth:1500,maxHeight:"calc(100vh - 48px)",display:"flex",flexDirection:"column",boxShadow:"0 30px 80px rgba(0,0,0,.45)",overflow:"hidden",transform:mounted?"scale(1) translateY(0)":"scale(.96) translateY(-12px)",transition:"transform .45s cubic-bezier(.2,.9,.3,1.05)"}}>
        {/* Header — title on the left, social platform icons absolute-
            centered (showing where the post is going), close X on
            the right. Centering the icons makes the modal's purpose
            immediately legible: this is for posting to social media. */}
        <div style={{background:"#5a52e0",padding:"14px 20px",display:"flex",alignItems:"center",flexShrink:0,borderBottom:"1px solid rgba(255,255,255,.1)",position:"relative"}}>
          <div style={{display:"flex",alignItems:"center",gap:10}}>
            <Ic name="Send" size={18} style={{color:"#fff"}}/>
            <span style={{fontSize:12,fontWeight:700,color:"#fff",letterSpacing:".4px",textTransform:"uppercase"}}>Social Media Post</span>
          </div>
          {/* Platform icons — absolute-centered so they sit at the
              true visual middle of the header regardless of title /
              close button widths. Color: light gold accent so they
              read clearly against the purple chrome. */}
          {/* Platform chips — clickable toggles. Larger now, label
              dropped. Tooltip on hover communicates the action
              (Add / Remove) so discoverability holds without the
              shouty "POST TO" header. Uses the app's Tip component
              for consistent styling with the rest of the modal. */}
          <div style={{position:"absolute",left:"50%",top:"50%",transform:"translate(-50%,-50%)",display:"flex",alignItems:"center",gap:24,color:"rgba(255,255,255,.95)"}}>
            {PLATFORM_KEYS.map(k=>{
              const on=selectedPlatforms.has(k);
              const connected=isPlatformConnected(k);
              // Instagram is OUTLINED while the others are FILLED, so
              // visually reads smaller at the same numeric size.
              // Bumping Instagram one step to balance optical weight.
              const sz=k==="instagram"?30:26;
              const label=k.charAt(0).toUpperCase()+k.slice(1);
              // Tooltip wording follows three states:
              //   - Not Connected → can't be selected for this post
              //   - Currently selected (and connected) → click to remove
              //   - Not selected (and connected) → click to add
              const tipText=!connected?"Not Connected":(on?`Remove ${label}`:`Add ${label}`);
              return (
                <Tip key={k} text={tipText} pos="bottom" delay={250} tipStyle={{background:"#0f1720",border:"1px solid #1e293b",color:"#fff",fontWeight:600}} arrowBg="#0f1720" arrowBorder="#1e293b">
                  <button
                    onClick={()=>togglePlatform(k)}
                    disabled={!connected}
                    style={{
                      background:"transparent",
                      border:"none",
                      padding:0,
                      cursor:connected?"pointer":"not-allowed",
                      // Three states, opacity-differential only — no
                      // background pill behind icons. Active = bright
                      // ONLY when both connected AND selected; both
                      // "deselected (connected, off)" and "disconnected"
                      // share the subtle .45 alpha. Cursor + tooltip
                      // carry the "not clickable" signal for the
                      // disconnected case instead of dim opacity.
                      color:(connected&&on)?"rgba(255,255,255,.98)":"rgba(255,255,255,.45)",
                      display:"flex",
                      alignItems:"center",
                      transition:"color .15s, transform .12s",
                      lineHeight:0,
                    }}
                    onMouseEnter={e=>{if(!connected)return;e.currentTarget.style.transform="scale(1.15)";if(!on)e.currentTarget.style.color="rgba(255,255,255,.75)";}}
                    onMouseLeave={e=>{if(!connected)return;e.currentTarget.style.transform="";e.currentTarget.style.color=(connected&&on)?"rgba(255,255,255,.98)":"rgba(255,255,255,.45)";}}
                  >
                    <PlatformGlyph platform={k} size={sz}/>
                  </button>
                </Tip>
              );
            })}
          </div>
          <div style={{marginLeft:"auto",cursor:"pointer",color:"rgba(255,255,255,.85)",display:"flex",borderRadius:4,padding:4,transition:"all .15s"}} onMouseEnter={e=>{e.currentTarget.style.color="#fff";e.currentTarget.style.background="rgba(255,255,255,.15)";}} onMouseLeave={e=>{e.currentTarget.style.color="rgba(255,255,255,.85)";e.currentTarget.style.background="transparent";}} onClick={onClose}>
            <Ic name="X" size={16}/>
          </div>
        </div>
        {/* Body — three EQUAL columns (Preview / Tools / Caption+Save).
            overflow-x: hidden prevents the modal from ever showing a
            horizontal scrollbar; per-column overflow:auto handles
            internal vertical scroll. */}
        <div style={{flex:1,minHeight:0,display:"flex",overflowX:"hidden",overflowY:"hidden"}}>
          {/* PREVIEW PANEL — flex:1 (equal share). Just the post,
              centered. Tools and Caption columns share the same
              flex:1 below, giving all three equal generous space. */}
          <div style={{flex:1,minWidth:0,padding:"24px",borderRight:"1px solid #2d2640",display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",height:"min(820px, calc(100vh - 110px))",background:"#000"}}>
            <AnimatedPostPreview
              key={animKey}
              listing={effectiveListing}
              agent={agent}
              aspectRatio={aspectRatio}
              headline={customHeadline}
              subhead={customSubhead}
              statusText={customStatus}
              priceText={customPrice}
              hidePrice={hidePrice}
              hideStats={hideStats}
              hideStatus={hideStatus}
              hideHeadline={hideHeadline}
              hideSubhead={hideSubhead}
              hideEnd={hideEnd}
              tone={tone}
              voice={voice}
              audioMuted={audioMuted}
              onToggleMute={()=>setAudioMuted(m=>!m)}
              muteFlash={muteFlash}
              postType={postType}
              patternOverride={patternOverride}
            />
            {/* Pattern test buttons (P1-P8 + Mix) removed May 2026 —
                they were a debugging affordance while we were
                isolating which Ken Burns pattern was causing the
                30fps choppiness. That work is finished (we're at
                60fps + tamed motion + lanczos3 upscaling) so the
                buttons are no longer needed. The plumbing remains:
                patternOverride state, the renderPost body param,
                and the worker's per-job override handling — so we
                can reintroduce the UI quickly if we need to debug
                a future pattern issue. */}
            {/* Stage 4: real-music playback in the preview. Hidden
                <audio> element drives MP3 playback when the library has
                a track for the current style. The audio tag's `muted`
                attribute is bound to the preview mute toggle so the
                single mute button in AnimatedPostPreview controls BOTH
                voiceover (speechSynthesis) and music (this element).
                Looping: tracks are typically 90-130s vs the post loop
                is 30-50s, so the browser won't actually hit loop in a
                normal preview session, but we set it anyway so very
                short tracks don't trail off into silence. Volume is
                bumped to 0.6 because in-browser playback feels quiet
                next to the system's other sounds — the rendered MP4
                uses Shotstack's -18 dB ducking (volume:0.13) which is
                a different equalization context. */}
            {/* Voice sample preview. Short pre-rendered clip that plays
                ONCE when the agent changes the voice dropdown — gives them
                an audition of the voice without burning Azure quota. While
                playing, all other voice audio (TTS / full synth) is
                suppressed via voiceSamplePlaying flag. Sample is cached by
                the browser after first play (cache-control on the API)
                so re-selecting a voice is instant. */}
            {/* Always-rendered voice sample audio. Conditional rendering
                was leaving voiceSampleRef.current null when the effect
                tried to drive playback — by the time React mounted the
                element, the effect had already early-returned. Now the
                element is permanently in the tree and the effect just
                pokes it (.src, .load, .play) on each voice change. */}
            <audio
              ref={voiceSampleRef}
              muted={audioMuted}
              style={{display:"none"}}
              onEnded={()=>setVoiceSamplePlaying(false)}
              onError={(e)=>{
                console.warn("[social] voice sample audio element error:",e?.message||e);
                setVoiceSamplePlaying(false);
              }}
            />
            {/* Stage 3 synthesized voiceover playback. Plays the actual
                Azure-rendered audio in preview ONLY when fresh — staleness
                guard mirrors the suppression check in the speechSynthesis
                effect above so the two systems can never run in parallel.
                src handles both data: URLs (mock + small live outputs)
                and absolute https:// URLs (future S3-backed live mode). */}
            {(()=>{
              // Voice rate is locked to 'medium' (tone drives video
              // pacing, not speech speed). Keep the check in place
              // for cache hits from older preview blobs that still
              // carry a non-medium rateAtSynth.
              const rate="medium";
              const fresh=!!previewAudio?.audioUrl
                && previewAudio.scriptAtSynth===narrationScript
                && previewAudio.voiceAtSynth===voice
                && previewAudio.rateAtSynth===rate;
              if(!fresh||voiceSamplePlaying)return null;
              // data: URLs are self-contained, https URLs go through as
              // is, relative URLs (future "/voiceovers/abc.mp3") get the
              // API base prefix.
              const src=previewAudio.audioUrl.startsWith("data:")||previewAudio.audioUrl.startsWith("http")
                ? previewAudio.audioUrl
                : (window.VELOCITY_API_BASE||"http://localhost:3000")+previewAudio.audioUrl;
              return (
                <audio
                  // synthAudioRef lets the live-volume useEffect update
                  // .volume without remounting + lets runPreview drive
                  // playback imperatively.
                  ref={synthAudioRef}
                  src={src}
                  autoPlay
                  // No `loop` — Preview is a one-shot simulation.
                  // After the narration ends, onEnded stops music too
                  // so the whole preview concludes naturally.
                  muted={audioMuted}
                  style={{display:"none"}}
                  onEnded={()=>{
                    // Voice finished — preview is "over." Music keeps
                    // playing (loops as background ambiance), only
                    // the narration was one-shot. Carousel keeps its
                    // CSS animation running.
                    setPreviewActive(false);
                  }}
                  onError={(e)=>{
                    console.warn("[social] voiceover audio failed:",e?.message||"");
                    setPreviewActive(false);
                  }}
                />
              );
            })()}
            {/* Always-rendered music audio. Same rationale as the voice
                sample <audio> above — conditional rendering was leaving
                musicAudioRef.current null when the music load effect
                tried to drive playback. */}
            <audio
              ref={musicAudioRef}
              loop
              muted={audioMuted}
              style={{display:"none"}}
              onError={(e)=>{
                console.warn("[social] music audio element error:",e?.message||"");
              }}
            />
          </div>
          {/* TOOLS PANEL — flex:1 equal share. Controls for the post.
              Aspect, tone, status, headline / subhead overrides,
              photo grid with drag-reorder + toggle. Scrolls
              vertically if content exceeds the panel height. */}
          <div className="vp-scroll-dark" style={{flex:1,minWidth:0,padding:"28px 22px 14px",borderRight:"1px solid #2d2640",display:"flex",flexDirection:"column",gap:18,height:"min(820px, calc(100vh - 110px))",overflowY:"auto",background:"#0e0a1c"}}>
            {/* VIDEO PRODUCTION section — visual + audio styling fields */}
            <div style={{fontSize:13,color:"#94a3b8",fontWeight:700,letterSpacing:"1px",textTransform:"uppercase",marginBottom:-2}}>Media Production</div>
            {/* Paired-field rows save vertical space — Format/Tone,
                Voiceover/Music. */}
            <div style={{display:"flex",gap:14}}>
              <div style={{flex:1,minWidth:0}}>
                <ToolField label="Type">
                  <SimpleSelect value={postType} onChange={setPostType} options={[
                    {value:"video",   label:"AI Video"},
                    {value:"carousel",label:"Photo Carousel"},
                    {value:"photo",   label:"Single Photo"},
                  ]}/>
                </ToolField>
              </div>
              <div style={{flex:1,minWidth:0}}>
                <FieldGate active={postType!=="photo"} hint="Not for photo">
                  <ToolField label="Speed">
                    <SimpleSelect value={tone} onChange={setTone} options={[
                      // UI labels: Slow / Medium / Fast (agent-facing
                      // vocabulary — speeds up or slows down the
                      // photo carousel). Internal `tone` values stay
                      // as luxury/cinematic/energetic because the
                      // backend (SLOT_MS_BY_TONE, Azure rate map,
                      // prompt routing) references those names. The
                      // mapping is intentionally hidden from the UI;
                      // agents see speed labels, code sees tone names.
                      {value:"luxury",   label:"Slow"},
                      {value:"cinematic",label:"Medium"},
                      {value:"energetic",label:"Fast"},
                    ]}/>
                  </ToolField>
                </FieldGate>
              </div>
            </div>
            <div style={{display:"flex",gap:14}}>
              <div style={{flex:1,minWidth:0}}>
                <FieldGate active={postType!=="photo"} hint="Not for photo">
                  <ToolField label="Voice" trailing={voice!=="none"?(
                    <VolumeBars value={voiceVolume} onChange={setVoiceVolume}/>
                  ):null}>
                    {/* Accordion picker — None at top, then Female and
                        Male categories each with 5 voices. Audition
                        on click: dropdown stays open so the agent can
                        click through all 10 without reopening; click
                        outside closes. */}
                    <VoiceSelect
                      value={voice}
                      voices={VOICE_PRESETS.filter(p=>p.value!=="none")}
                      onChange={setVoice}
                      audioMuted={audioMuted}
                      onUnmute={triggerUnmute}
                      onAudition={()=>setVoiceAuditionTick(t=>t+1)}
                    />
                  </ToolField>
                </FieldGate>
              </div>
              <div style={{flex:1,minWidth:0}}>
                <ToolField label="Music" trailing={music!=="none"?(
                  <VolumeBars value={musicVolume} onChange={setMusicVolume}/>
                ):null}>
                  {/* Accordion picker — None at top, then 5 categories
                      each containing 3 tracks. Opens with the agent's
                      current-track category expanded; clicking another
                      category collapses the previous one (only one
                      open at a time). Backward-compat: legacy posts
                      where music is a style name show that style's
                      first available track as the "current" pick. */}
                  <MusicSelect value={music} tracks={musicTracks} onChange={setMusic} audioMuted={audioMuted} onUnmute={triggerUnmute}/>
                </ToolField>
              </div>
            </div>
            {/* LISTING DETAILS section — text overlays drawn on top
                of the post (Status Tag, Headline, Subhead, Price). */}
            <div style={{fontSize:13,color:"#94a3b8",fontWeight:700,letterSpacing:"1px",textTransform:"uppercase",marginBottom:-2,marginTop:10}}>Listing Details</div>
            <div style={{display:"flex",gap:14}}>
              <div style={{flex:1,minWidth:0}}>
                <StatusField
                  label={customStatus.label}
                  color={customStatus.color}
                  onChange={setCustomStatus}
                  hidden={hideStatus}
                  onToggleHidden={()=>setHideStatus(!hideStatus)}
                />
              </div>
              <div style={{flex:1,minWidth:0}}>
                <ToolField label="Headline" hidden={hideHeadline} onToggleHidden={()=>setHideHeadline(!hideHeadline)}>
                  <input value={customHeadline} onChange={e=>setCustomHeadline(e.target.value)} placeholder={listing.addr} style={{...fieldInputStyle(),paddingRight:36}}/>
                </ToolField>
              </div>
            </div>
            <div style={{display:"flex",gap:14}}>
              <div style={{flex:1,minWidth:0}}>
                <ToolField label="Subhead" hidden={hideSubhead} onToggleHidden={()=>setHideSubhead(!hideSubhead)}>
                  <input value={customSubhead} onChange={e=>setCustomSubhead(e.target.value)} placeholder={listing.city} style={{...fieldInputStyle(),paddingRight:36}}/>
                </ToolField>
              </div>
              <div style={{flex:1,minWidth:0}}>
                <ToolField label="Price" hidden={hidePrice} onToggleHidden={()=>setHidePrice(!hidePrice)}>
                  <input value={customPrice} onChange={e=>setCustomPrice(e.target.value)} placeholder={fmtMoney(listing.price)} style={{...fieldInputStyle(),paddingRight:36}}/>
                </ToolField>
              </div>
            </div>
            {/* Publish — moved to the Caption column footer to free
                vertical space here in Tools so the photo strip
                consistently fits without panel scroll. */}
            {/* Photo strip — shows only INCLUDED photos in a 4-column
                grid. Drag to reorder, hover an entry to reveal an X
                that removes it from the post (the photo stays in the
                listing's full set, just deselected). Total post photo
                count + "+ Add photos" link sit below the grid. */}
            <div style={{marginTop:10}}>
              {/* Photos section title — promoted to the same visual
                  weight as VIDEO PRODUCTION / LISTING DETAILS / PUBLISH
                  since it's a top-level section, not a field. The
                  "+ Add photos" action lives inline on the right of the
                  title row instead of as a separate dashed button —
                  fewer visual lanes, more like Notion / Linear inline
                  actions. */}
              <div style={{display:"flex",alignItems:"baseline",justifyContent:"space-between",marginBottom:10}}>
                <div style={{fontSize:13,color:"#94a3b8",fontWeight:700,letterSpacing:"1px",textTransform:"uppercase"}}>Photos</div>
                {photoState.some(p=>!p.included)&&(
                  <button onClick={()=>setPhotoPickerOpen(true)} style={{background:"transparent",border:"none",color:"#64748b",fontSize:11,fontWeight:700,cursor:"pointer",padding:"0 2px",display:"inline-flex",alignItems:"center",gap:2,letterSpacing:".2px",transition:"color .15s"}} onMouseEnter={e=>e.currentTarget.style.color="#5a52e0"} onMouseLeave={e=>e.currentTarget.style.color="#64748b"}>
                    {/* + glyph sized to match the label's cap height
                        rather than dominate it. Smaller size + tighter
                        gap reads as a single token "+Photos" rather
                        than two separate elements. */}
                    <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{flexShrink:0}}><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
                    Photos
                  </button>
                )}
              </div>
              {/* Photo strip — natural height, no internal scroll.
                  Earlier we capped this at maxHeight: 280 with
                  overflow: auto, but that nested a scroll INSIDE the
                  panel's own scroll — when 8 photos sat at the bottom
                  of a panel that was already scrolling, only the first
                  row was visible until the user scrolled the strip
                  too. With natural height the panel handles all
                  scrolling and 2 rows of 8 photos always render fully
                  once the section comes into view. */}
              {/* Photo-mode drag hint removed — adding it caused
                  layout shift in the Tools column. The intent is
                  conveyed visually: position 1 lights up in brand
                  purple, others go grayscale. Drag-to-reorder is
                  a learned interaction across the modal anyway.
                  Help docs explain it explicitly. */}
              <div style={{display:"grid",gridTemplateColumns:"repeat(4, 1fr)",gap:6}}>
                {photoState.map((p,pos)=>p.included&&(
                  <div
                    key={`${p.idx}-${pos}`}
                    className="v-photo-tile"
                    draggable
                    onDragStart={(e)=>{
                      setDraggedPos(pos);
                      try{e.dataTransfer.effectAllowed="move";}catch{}
                      // Force the "grabbing" cursor everywhere on the
                      // document during the active drag. HTML5 native
                      // drag often falls back to the default arrow
                      // cursor (or a "no" indicator) once dragstart
                      // fires — overriding via body.style.cursor keeps
                      // the closed-hand visible while the agent drags
                      // the photo. Reset in onDragEnd / onDrop.
                      try{document.body.style.cursor="grabbing";}catch{}
                      // Suppress the browser's native drag image (a
                      // 1×1 transparent canvas) so our custom floating
                      // ghost can show the live destination number.
                      try{
                        const c=document.createElement("canvas");c.width=1;c.height=1;
                        e.dataTransfer.setDragImage(c,0,0);
                      }catch{}
                      // Capture the source card's actual dimensions so
                      // the floating ghost is the same size as the card
                      // — matches the user's expectation of "this thing
                      // I'm dragging" rather than a tiny 60px thumbnail.
                      const r=e.currentTarget.getBoundingClientRect();
                      setGhostSize({w:r.width,h:r.height});
                      setGhostPos({x:e.clientX,y:e.clientY});
                    }}
                    onDragOver={(e)=>{e.preventDefault();setGhostPos({x:e.clientX,y:e.clientY});if(draggedPos!==null&&draggedPos!==pos)setDragOverPos(pos);}}
                    onDragLeave={(e)=>{if(dragOverPos===pos)setDragOverPos(null);}}
                    onDrop={(e)=>{
                      e.preventDefault();
                      if(draggedPos!==null&&draggedPos!==pos)movePhoto(draggedPos,pos);
                      setDraggedPos(null);
                      setDragOverPos(null);
                      try{document.body.style.cursor="";}catch{}
                    }}
                    onDragEnd={()=>{setDraggedPos(null);setDragOverPos(null);try{document.body.style.cursor="";}catch{}}}
                    style={(()=>{
                      // Photo-mode visual gate: only position 1 (the
                      // first-included card) reads as active. Others
                      // dim + desaturate so the agent sees their full
                      // selection but knows what's actually being used.
                      // HOVER on an inactive card pops it back to full
                      // opacity + no grayscale — gives the agent a
                      // clear preview of "what this photo would look
                      // like if I dragged it to position 1."
                      const inactiveInPhotoMode=postType==="photo"&&pos!==firstIncludedPos;
                      const isHovered=hoveredPos===pos;
                      const showDimmed=inactiveInPhotoMode&&!isHovered;
                      return {
                        position:"relative",
                        aspectRatio:"3 / 2",
                        borderRadius:6,
                        overflow:"hidden",
                        cursor:draggedPos===pos?"grabbing":"grab",
                        border:dragOverPos===pos?"2px solid #5a52e0":(postType==="photo"&&pos===firstIncludedPos?"2px solid #5a52e0":"1.5px solid #2d2640"),
                        opacity:draggedPos===pos?.4:(showDimmed?.32:1),
                        filter:showDimmed?"grayscale(40%)":"none",
                        transition:"opacity .2s, border-color .15s, filter .2s",
                        boxShadow:postType==="photo"&&pos===firstIncludedPos?"0 0 0 1px rgba(90,82,224,.25), 0 4px 12px rgba(90,82,224,.18)":"none",
                      };
                    })()}
                    onMouseEnter={()=>setHoveredPos(pos)}
                    onMouseLeave={()=>setHoveredPos(p=>p===pos?null:p)}
                  >
                    <div style={{position:"absolute",inset:0,backgroundImage:`url("${listing.photos[p.idx]}")`,backgroundSize:"cover",backgroundPosition:"center"}}/>
                    {/* Position number — circular dark badge, always
                        visible in upper-left. While dragging, the badge
                        on the SOURCE card displays the *destination*
                        position instead of its own — so the dimmed
                        source card visually previews "this is where
                        I'll land if I drop here." The browser's native
                        drag image is a static snapshot from dragstart
                        and can't be mutated mid-drag, so updating the
                        source card itself (opacity .4 makes it the
                        clear "ghost") is the pragmatic substitute. */}
                    {(()=>{
                      // Number badge hidden on inactive Photo-mode
                      // cards (they're not numbered because they're
                      // not in the post). Active card always shows
                      // its position number.
                      const inactiveInPhotoMode=postType==="photo"&&pos!==firstIncludedPos;
                      if(inactiveInPhotoMode)return null;
                      return (
                        <div style={{position:"absolute",top:4,left:4,width:18,height:18,borderRadius:"50%",background:postType==="photo"?"#5a52e0":"rgba(0,0,0,.7)",display:"flex",alignItems:"center",justifyContent:"center",fontSize:10,fontWeight:600,color:"#fff",letterSpacing:0,pointerEvents:"none",zIndex:1,WebkitFontSmoothing:"antialiased",MozOsxFontSmoothing:"grayscale"}}>
                          {pos+1}
                        </div>
                      );
                    })()}
                    {/* Hover overlay — translucent dark wash + a
                        subtle centered move icon (smaller, dimmer
                        than before) cueing "you can drag this". */}
                    <div style={{position:"absolute",inset:0,background:"rgba(0,0,0,.35)",opacity:hoveredPos===pos?1:0,transition:"opacity .15s",pointerEvents:"none",display:"flex",alignItems:"center",justifyContent:"center"}}>
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,.75)" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
                        <polyline points="5 9 2 12 5 15"/><polyline points="9 5 12 2 15 5"/><polyline points="15 19 12 22 9 19"/><polyline points="19 9 22 12 19 15"/><line x1="2" y1="12" x2="22" y2="12"/><line x1="12" y1="2" x2="12" y2="22"/>
                      </svg>
                    </div>
                    {/* Hover-revealed X for remove. Bare heavy-weight
                        X (no circle background) so it doesn't visually
                        compete with the position-number circle in the
                        upper-left. Softer-white at rest (a hard #fff
                        was too bright against varied photo content);
                        bright red on hover. Strong drop-shadow on both
                        states so the X reads clearly regardless of
                        photo brightness underneath. */}
                    <div
                      className="v-photo-x"
                      onClick={(e)=>{e.stopPropagation();togglePhotoAt(pos);}}
                      onMouseEnter={e=>{e.currentTarget.style.color="#f87171";}}
                      onMouseLeave={e=>{e.currentTarget.style.color="rgba(255,255,255,.85)";}}
                      style={{position:"absolute",top:0,right:0,width:20,height:20,display:"flex",alignItems:"center",justifyContent:"center",cursor:"pointer",opacity:hoveredPos===pos?1:0,transition:"opacity .15s, color .15s",color:"rgba(255,255,255,.85)",zIndex:2,pointerEvents:hoveredPos===pos?"auto":"none",filter:"drop-shadow(0 1px 3px rgba(0,0,0,.95)) drop-shadow(0 0 4px rgba(0,0,0,.7))"}}>
                      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><line x1="6" y1="6" x2="18" y2="18"/><line x1="18" y1="6" x2="6" y2="18"/></svg>
                    </div>
                    <PhotoQualityBadge grade={photoGrades?photoGrades[p.idx]:null}/>
                  </div>
                ))}
              </div>
              {/* Custom drag ghost — follows the cursor while dragging
                  a photo. Shows the LIVE destination number (where the
                  photo will land if dropped now), which is what the
                  user actually wants to see. Rendered via portal-style
                  fixed positioning so it floats above all panel chrome.
                  Hidden by pointer-events:none so it doesn't block the
                  drop targets underneath. */}
              {draggedPos!==null&&(()=>{
                const src=photoState[draggedPos];
                if(!src)return null;
                const targetNum=(dragOverPos!==null?dragOverPos:draggedPos)+1;
                // Ghost matches the source card's exact dimensions so
                // it visually reads as "the card you grabbed", anchored
                // to the cursor at the card's center.
                return ReactDOM.createPortal(
                  <div style={{position:"fixed",top:ghostPos.y-ghostSize.h/2,left:ghostPos.x-ghostSize.w/2,width:ghostSize.w,height:ghostSize.h,borderRadius:6,backgroundImage:`url("${listing.photos[src.idx]}")`,backgroundSize:"cover",backgroundPosition:"center",pointerEvents:"none",zIndex:9999,boxShadow:"0 12px 32px rgba(0,0,0,.55), 0 0 0 2px #5a52e0",opacity:.95}}>
                    <div style={{position:"absolute",top:4,left:4,width:18,height:18,borderRadius:"50%",background:"rgba(0,0,0,.7)",display:"flex",alignItems:"center",justifyContent:"center",fontSize:10,fontWeight:600,color:"#fff",boxShadow:"0 1px 3px rgba(0,0,0,.4)"}}>{targetNum}</div>
                  </div>,
                  document.body
                );
              })()}
              {/* Loops-every summary — sits below the grid since photo
                  count is what drives loop length. Cause-and-effect
                  link is now visually obvious. Slot timing comes from
                  the tone preset (cinematic 3.5s / energetic 2.4s /
                  lifestyle 3.5s / luxury 4.5s) plus +1 slot for the
                  agent end card. */}
              <div style={{marginTop:10,fontSize:11,color:"#64748b",letterSpacing:".2px",textAlign:"center"}}>
                {(()=>{
                  const includedCount=photoState.filter(p=>p.included).length;
                  if(postType==="photo")return "Single Photo";
                  // Slot match TONE_PRESETS / SLOT_MS_BY_TONE (Fast 6.0s,
                  // Medium 7.5s, Slow 9.0s). Old 2000/3500/5000 values
                  // here were stale and produced a duration label that
                  // didn't match the actual rendered MP4 length.
                  const slot=tone==="energetic"?6000:tone==="luxury"?9000:7500;
                  const included=includedCount||1;
                  if(postType==="carousel"){
                    // Auto-cycle duration for the preview = slot × N
                    // photos. No end card on carousel posts. Same
                    // format as Video so the subtitle stays consistent.
                    const sec=Math.round(slot*included/1000);
                    return `${sec}s · ${includedCount} ${includedCount===1?"Photo":"Photos"}`;
                  }
                  // Video — adds +1 slot for the agent end card.
                  const sec=Math.round(slot*(included+1)/1000);
                  return `${sec}s Video · ${includedCount} ${includedCount===1?"Photo":"Photos"}`;
                })()}
              </div>
            </div>
            {/* PUBLISH — section header with the Schedule toggle
                inlined on the same row to keep the vertical footprint
                tight. Toggle OFF = save as draft (Publish manually
                from the rendered card later); a sub-line below the
                header surfaces that default action. Toggle ON =
                reveals Date + Time pickers below; no sub-line needed
                since the fields themselves communicate the schedule. */}
            {/* PUBLISH header + state-label + toggle, all on one row.
                Left:   PUBLISH header (section style)
                Right:  state label ("Manual" / "Scheduled") + switch
                Hovering the toggle shows a Tip describing the action
                clicking it would perform (verb-based, mirrors the rest
                of the modal's tooltip pattern). */}
            <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",marginTop:10,marginBottom:6}}>
              <div style={{fontSize:13,color:"#94a3b8",fontWeight:700,letterSpacing:"1px",textTransform:"uppercase"}}>Post</div>
              <Tip
                text={scheduleToggle?"Manual Post":"Schedule Post"}
                pos="top" delay={300} portal anchorRef={scheduleToggleRef}
                tipStyle={{background:"#0f1720",border:"1px solid #1e293b",color:"#fff",fontWeight:600,fontSize:11}}
                arrowBg="#0f1720" arrowBorder="#1e293b"
              >
                <label onClick={toggleSchedule} style={{display:"flex",alignItems:"center",gap:8,cursor:"pointer",userSelect:"none"}}>
                  {/* Both states use the same gray so the label visually
                      rotates rather than emphasizing one side over the
                      other — the toggle pill carries the active signal. */}
                  <span style={{fontSize:11,color:"#94a3b8",fontWeight:600,letterSpacing:".3px"}}>{scheduleToggle?"Schedule":"Manual"}</span>
                  <span ref={scheduleToggleRef} style={{position:"relative",display:"inline-block",width:28,height:16,borderRadius:8,background:scheduleToggle?"#5a52e0":"#3a3550",transition:"background .15s",flexShrink:0}}>
                    <span style={{position:"absolute",top:2,left:2,width:12,height:12,borderRadius:"50%",background:"#fff",transform:scheduleToggle?"translateX(12px)":"translateX(0)",transition:"transform .15s"}}/>
                  </span>
                </label>
              </Tip>
            </div>
            {/* Reserved height so toggling Manual ↔ Schedule doesn't
                shift the Preview/Create buttons below. Date+Time row
                renders ~40px tall (input + border + padding); flex-
                centering keeps the helper text vertically aligned in
                the same slot when Manual. Constant minHeight removes
                the few-pixel shift the buttons used to make. */}
            <div style={{minHeight:42,display:"flex",alignItems:"center"}}>
              <div style={{width:"100%"}}>
              {scheduleToggle?(()=>{
                // When today is selected, derive a minTime that gives
                // the render pipeline a 30-min lead before publish.
                // Renders take 30-90s in practice; the buffer keeps us
                // safely above that AND aligns the picker to a clean
                // discrete slot. Logic:
                //   • Add 30 min to "now"
                //   • Round UP to the next :00 or :30 slot
                //   • Filter t > minTime in the picker (strict gt)
                // Future dates need no minTime — render lead is never
                // a concern when scheduling tomorrow or later.
                const _now=new Date();
                const _pad=(n)=>String(n).padStart(2,"0");
                const _todayStr=`${_now.getFullYear()}-${_pad(_now.getMonth()+1)}-${_pad(_now.getDate())}`;
                const _isToday=publishDate===_todayStr;
                let _minTime=null;
                if(_isToday){
                  const _lead=new Date(_now.getTime()+30*60*1000);
                  let _hh=_lead.getHours();
                  let _mm=_lead.getMinutes();
                  // Round up to next slot. Any minute past :30 rolls
                  // to next hour's :00; any minute past :00 (but <=30)
                  // rolls to :30.
                  if(_mm===0)_mm=0;
                  else if(_mm<=30)_mm=30;
                  else{_mm=0;_hh=(_hh+1)%24;}
                  _minTime=`${_pad(_hh)}:${_pad(_mm)}`;
                }
                return (
                  // Time only renders after Date is picked — progressive
                  // disclosure. The Date field expands to full width
                  // when alone so it doesn't visually shrink without a
                  // partner. When both are picked they share 50/50.
                  publishDate?(
                    <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:14}}>
                      <DatePickerField value={publishDate} onChange={setPublishDate} minDate={_todayStr}/>
                      <TimePickerField value={publishTime} onChange={setPublishTime} minTime={_minTime}/>
                    </div>
                  ):(
                    <DatePickerField value={publishDate} onChange={setPublishDate} minDate={_todayStr}/>
                  )
                );
              })():(
                // Same field chrome (bg + border + radius + padding)
                // the Date / Time pickers use, so toggling Manual ↔
                // Schedule swaps the field's contents in a visually
                // consistent container rather than collapsing into a
                // plain text line. Centered, muted-color text reads
                // as a status indicator rather than an input value.
                <div style={{background:"#181426",border:"1px solid #2d2640",borderRadius:6,padding:"8px 10px",fontSize:12,color:"#64748b",textAlign:"center",lineHeight:1.4,cursor:"default",userSelect:"none"}}>
                  Save Draft & Publish Manually
                </div>
              )}
              </div>
            </div>
            {/* PREVIEW + CREATE — bottom-of-Tools action pair.
                PREVIEW: in-modal simulation. Synthesizes narration
                via Azure, restarts photo carousel + music + voice
                in sync, unmutes preview. ~$0.0001 of Azure quota
                per click (caches; re-click with same inputs reuses
                the cached synth).
                CREATE: save the post + kick off the Shotstack
                render in one click. The render route auto-
                synthesizes voice server-side if not already cached
                from a Preview click, so the rendered MP4 always
                has voiceover when a voice is selected.
                Workflow help will be surfaced via a dedicated help
                affordance later — no inline helper text here so the
                button pair stays clean. */}
            <div style={{display:"flex",alignItems:"center",justifyContent:"center",gap:10,marginTop:6}}>
              {postType==="video"&&(
                <div style={{position:"relative",display:"inline-flex"}}>
                  {overMaxTip==="preview"&&(
                    // Red error tip — only narration triggers this on
                    // Preview since Preview doesn't use the caption.
                    <div style={{position:"absolute",bottom:"calc(100% + 12px)",left:"50%",transform:"translateX(-50%)",background:"#ef4444",borderRadius:4,padding:"5px 10px",fontSize:12,fontWeight:600,color:"#fff",boxShadow:"0 2px 8px rgba(0,0,0,.25)",lineHeight:1.3,whiteSpace:"nowrap",zIndex:50,pointerEvents:"none"}}>
                      Narration Character Count Over Max
                      <div style={{position:"absolute",left:"50%",transform:"translateX(-50%)",bottom:-5,width:0,height:0,borderLeft:"5px solid transparent",borderRight:"5px solid transparent",borderTop:"5px solid #ef4444"}}/>
                    </div>
                  )}
                <button
                  onClick={runPreview}
                  // Active state matches the AI Generate "engaged"
                  // aesthetic — dark black-purple fill (#100c20)
                  // with the purple border + purple dots inside.
                  // Reads as "this is doing something" rather than
                  // a neutral hover state. Hover handlers are
                  // suppressed while active so the colors don't
                  // flicker if the cursor sits over the button.
                  // Style is fully derived from React state — no
                  // imperative DOM writes. Three pieces:
                  //   active → dark fill, purple text (engaged look)
                  //   hovered (and not active) → purple fill, white text
                  //   default → transparent fill, purple text
                  // When previewActive flips false, React re-renders
                  // with the correct (hover or default) style; no
                  // stuck-imperative-color bug.
                  style={{background:previewActive?"#100c20":(previewHovered?"#5a52e0":"transparent"),border:"1.5px solid #5a52e0",color:previewActive?"#5a52e0":(previewHovered?"#fff":"#5a52e0"),padding:"9px 19px 9px 22px",borderRadius:6,fontSize:12,fontWeight:700,letterSpacing:".5px",cursor:"pointer",transition:"background .15s, color .15s",whiteSpace:"nowrap",display:"inline-flex",alignItems:"center",justifyContent:"center",gap:7,minWidth:150,minHeight:38,boxSizing:"border-box"}}
                  onMouseEnter={()=>setPreviewHovered(true)}
                  onMouseLeave={()=>setPreviewHovered(false)}
                >
                  {previewActive?(
                    // Explicit color matches the AI Generate buttons'
                    // busy-state dots (currentColor #5a52e0) so the
                    // two visual states are identical across the
                    // composer.
                    <span className="v-busydots" style={{color:"#5a52e0"}} aria-label="Preview playing — click to stop"><span/><span/><span/></span>
                  ):(<>
                    {/* marginLeft: -2 nudges icon-text group left slightly
                        — the speaker icon has visual mass on its LEFT
                        (body) with sound waves trailing right, so its
                        bbox center sits visually too far right inside
                        the button. Same flex-recenter trick used on
                        the Create button's paper-plane icon. */}
                    <Ic name="Volume2" size={15} style={{marginLeft:-2}}/>
                    <span>PREVIEW</span>
                  </>)}
                </button>
                </div>
              )}
              {/* SAVE DRAFT — saves the post as a draft (no render).
                  Same outlined treatment as PREVIEW + CREATE so the
                  three read as an equal-weight action triplet, but
                  the action is "preserve work, don't burn compute."
                  Wired to handleSaveDraft which forces status="draft"
                  and skips the render kickoff. */}
              <button
                onClick={handleSaveDraft}
                disabled={saveLocked}
                style={{background:"transparent",border:"1.5px solid #5a52e0",color:"#5a52e0",padding:"9px 20px",borderRadius:6,fontSize:12,fontWeight:700,letterSpacing:".5px",cursor:saveLocked?"wait":"pointer",transition:"background .15s, color .15s, opacity .15s",whiteSpace:"nowrap",display:"inline-flex",alignItems:"center",justifyContent:"center",gap:7,minWidth:150,boxSizing:"border-box",opacity:saveLocked?.6:1}}
                onMouseEnter={e=>{if(saveLocked)return;e.currentTarget.style.background="#5a52e0";e.currentTarget.style.color="#fff";}}
                onMouseLeave={e=>{if(saveLocked)return;e.currentTarget.style.background="transparent";e.currentTarget.style.color="#5a52e0";}}
              >
                <Ic name="Edit" size={14}/>
                <span>SAVE DRAFT</span>
              </button>
              {/* CREATE button — saves the post AND kicks off render
                  in one action. Render runs asynchronously via
                  Shotstack; the modal closes immediately. The toast
                  confirms render is queued. Server auto-synthesizes
                  voice if not already cached. */}
              <div style={{position:"relative",display:"inline-flex"}}>
                {(overMaxTip==="create"||captionOverMaxTip==="create"||invalidDateTimeTip==="create")&&(
                  // Right-anchored so the tip extends LEFT into the
                  // modal rather than right past its edge — CREATE
                  // sits at the far-right of the action row, and the
                  // earlier center-anchored tip was clipping. Arrow
                  // points up at the CREATE button's center (75px
                  // from the right, half the 150px button width).
                  <div style={{position:"absolute",bottom:"calc(100% + 12px)",right:0,background:"#ef4444",borderRadius:4,padding:"5px 10px",fontSize:12,fontWeight:600,color:"#fff",boxShadow:"0 2px 8px rgba(0,0,0,.25)",lineHeight:1.3,whiteSpace:"nowrap",zIndex:50,pointerEvents:"none"}}>
                    {invalidDateTimeTip==="create"?"Invalid Date/Time":overMaxTip==="create"?"Narration Character Count Over Max":"Post Character Count Over Max"}
                    <div style={{position:"absolute",right:70,bottom:-5,width:0,height:0,borderLeft:"5px solid transparent",borderRight:"5px solid transparent",borderTop:"5px solid #ef4444"}}/>
                  </div>
                )}
              {/* Button stays clickable even when Schedule intent is
                  incomplete; the validation tip + return-early in
                  handleSave provides the feedback instead of a
                  disabled state, matching the over-max guard UX. */}
              {/* Padding had been "9px 19px 9px 22px" (heavier on the
                  LEFT) — earlier sibling-button convention. That made
                  content sit visually right-of-center. Swapped to
                  heavier RIGHT padding + a -4 marginLeft on the
                  Stars icon to optically center the icon+text group
                  in the button. The Stars glyph's outer corners are
                  perfectly symmetric so this is pure layout, not
                  visual-mass compensation. */}
              <button
                onClick={handleSave}
                disabled={saveLocked}
                style={{background:"transparent",border:"1.5px solid #5a52e0",color:"#5a52e0",padding:"9px 22px 9px 19px",borderRadius:6,fontSize:12,fontWeight:700,letterSpacing:".5px",cursor:saveLocked?"wait":"pointer",transition:"background .15s, color .15s, opacity .15s",whiteSpace:"nowrap",display:"inline-flex",alignItems:"center",justifyContent:"center",gap:7,minWidth:150,boxSizing:"border-box",opacity:saveLocked?.6:1}}
                onMouseEnter={e=>{if(saveLocked)return;e.currentTarget.style.background="#5a52e0";e.currentTarget.style.color="#fff";}}
                onMouseLeave={e=>{if(saveLocked)return;e.currentTarget.style.background="transparent";e.currentTarget.style.color="#5a52e0";}}
              >
                <Ic name="Stars" size={15} style={{marginLeft:-5}}/>
                <span>{scheduleToggle?(_editingId?"RESCHEDULE":"SCHEDULE"):(_editingId?"UPDATE":"CREATE")}</span>
              </button>
              </div>
            </div>
          </div>
          {/* CAPTION + SAVE — flex:1 equal share. Platform tabs +
              editable copy + regenerate + Save button at bottom. */}
          <div style={{flex:1,minWidth:0,display:"flex",flexDirection:"column",padding:"28px 24px 24px",gap:28,height:"min(820px, calc(100vh - 110px))",background:"#0e0a1c"}}>
            {/* Platform tabs — compacted padding/gap so all 5 fit
                inside an equal-share column without overflow. Each
                tab gets just enough padding to read cleanly; the
                selected one is bolded + colored-underline. */}
            {/* POST compose box — flex:1 share with the Narration
                compose box below, so both have equal height. */}
            <div style={{flex:1,minHeight:0,display:"flex",flexDirection:"column"}}>
              {/* Title row — same hierarchy as Column B's section
                  headers (VIDEO PRODUCTION etc.) since this IS a
                  section title, not a field label. Character indicator
                  pairs with the title on the right and behaves like a
                  countdown so agents instantly recognize the pattern:
                  gray when there's plenty of room, red once they go
                  over. The cap is platform-aware (computeCaptionMax) —
                  the lowest hard cap across selected platforms wins. */}
              <div style={{display:"flex",alignItems:"baseline",justifyContent:"space-between",marginBottom:10}}>
                <div style={{fontSize:13,color:"#94a3b8",fontWeight:700,letterSpacing:"1px",textTransform:"uppercase"}}>Social Media Post</div>
                {/* Check FHA link removed from header — surfacing it
                    will move into the help affordance later. Lint
                    code paths remain wired (runLint, LintPanel)
                    so we can reintroduce easily. */}
                <div style={{display:"flex",alignItems:"baseline",gap:10}}>
                  {(()=>{
                    // Two-tier model (mirrors narration):
                    //   under budget   → gray (recommended zone)
                    //   over budget    → amber (stretch — still publishable)
                    //   over hard cap  → red (platform would reject)
                    // The hard cap is rarely hit (smallest is IG/TikTok
                    // at 2,200), so the Max half of the counter is
                    // hidden until the agent actually gets close to it.
                    const captionMax=computeCaptionMax(selectedPlatforms);
                    const remaining=CAPTION_BUDGET-caption.length;
                    const over=remaining<0;
                    const atOrOverMax=caption.length>=captionMax;
                    const num=over?Math.abs(remaining):remaining;
                    const verb=over?"Over":"Left";
                    const charsOverMax=Math.max(0,caption.length-captionMax);
                    return (
                      <Tip
                        text="A post of up to 350 characters is recommended to give context at a glance — the video tells the story."
                        pos="top" delay={400} portal persistent
                        tipStyle={{maxWidth:220,whiteSpace:"normal",fontSize:12,lineHeight:1.5,padding:"8px 12px"}}
                      >
                        <div className="v-charcount" style={{fontSize:11,letterSpacing:".2px",fontWeight:500,transition:"color .15s",color:"#64748b",cursor:"pointer"}}>
                          {/* No amber on over-budget for captions — going
                              past the recommended 300 doesn't degrade
                              anything (unlike narration, where over-
                              budget runs voice into the music tail). The
                              count stays gray until the platform hard
                              cap, where red signals an actual problem. */}
                          <span>{num} {verb}</span>
                          {" of "}{CAPTION_BUDGET}
                          {atOrOverMax&&(<>
                            {" · "}
                            <span style={{color:"#ef4444",fontWeight:700,transition:"color .15s, font-weight .15s"}}>
                              {captionMax} Max{charsOverMax>0&&` (${charsOverMax} Over)`}
                            </span>
                          </>)}
                        </div>
                      </Tip>
                    );
                  })()}
                </div>
              </div>
              <div style={{flex:1,minHeight:0,position:"relative",display:"flex",flexDirection:"column",border:"1px solid #2d2640",borderRadius:8,overflow:"hidden",background:"#181426"}}>
                <textarea className="vp-scroll-dark" value={caption} onChange={e=>setCaption(e.target.value)} style={{flex:1,minHeight:80,background:"#181426",border:"none",padding:"12px 14px",fontSize:13,color:"#cbd5e1",fontFamily:"inherit",lineHeight:1.45,resize:"none",outline:"none",whiteSpace:"pre-wrap"}}/>
                {/* AI Generate — disabled + spinner while in-flight so
                    the agent doesn't double-click. Network round-trip
                    to Claude can take 2-4s; without visible feedback
                    they assume nothing happened and click again, which
                    we used to silently allow (now ignored by the
                    regenerate() busy guard, but the disabled visual
                    is the real fix). */}
                <button onClick={regenerate} disabled={captionBusy} style={{width:"100%",minHeight:40,background:captionBusy?"#100c20":"rgba(90,82,224,.16)",border:"none",borderTop:"1px solid rgba(90,82,224,.4)",padding:"11px 14px",color:captionBusy?"#5a52e0":"#cbd5e1",fontSize:12,fontWeight:700,cursor:captionBusy?"default":"pointer",display:"flex",alignItems:"center",justifyContent:"center",gap:8,transition:"background .15s, color .15s",letterSpacing:".2px",boxSizing:"border-box"}} onMouseEnter={e=>{if(captionBusy)return;e.currentTarget.style.background="#100c20";e.currentTarget.style.color="#5a52e0";}} onMouseLeave={e=>{if(captionBusy)return;e.currentTarget.style.background="rgba(90,82,224,.16)";e.currentTarget.style.color="#cbd5e1";}}>
                  {captionBusy?(
                    <span className="v-busydots" aria-label="Generating"><span/><span/><span/></span>
                  ):(<>
                    <Ic name="Sparkles" size={14} style={{color:"currentColor"}}/>
                    AI Generate
                  </>)}
                </button>
              </div>
              {/* Compliance lint result panel — only renders after Check
                  FHA has been clicked. Empty array = clean (small green
                  confirmation); non-empty = list of issue cards with
                  suggestion + Apply. The stale indicator triggers when
                  the caption text differs from the snapshot at check
                  time, so the agent knows to re-run after edits. */}
              {captionLint.issues!==null&&(
                <LintPanel
                  issues={captionLint.issues}
                  mock={captionLint.mock}
                  stale={captionLint.checkedAt!==caption}
                  onApply={(issue)=>applyLintSuggestion("caption",issue)}
                  onRecheck={()=>runLint("caption")}
                  onDismiss={()=>dismissLint("caption")}
                />
              )}
            </div>
            {/* Voiceover dropdown moved to Tools column (paired with
                Music). Narration script stays here in Caption since
                it's a textarea — appears when a voice is selected. */}
            {/* Narration Script — same compose-box shape as POST so
                they read as a matched pair. flex:1 share gives them
                equal height. Footer has Regenerate + Preview side by
                side instead of a single AI Generate button. */}
            {postType!=="photo"&&voice!=="none"&&(
              <div style={{flex:1,minHeight:0,display:"flex",flexDirection:"column"}}>
                {/* Title + dynamic budget. Narration is read aloud over
                    the looping video, so any script longer than the loop
                    gets cut off mid-sentence on restart. Budget =
                    loop_seconds × ~12.5 chars/sec × 0.70 (typical TTS
                    speaking rate of ~150 wpm, with 30% music-only tail).
                    Updates live as photos / tone change. */}
                {(()=>{
                  // Lifted from the counter IIFE so the textarea below
                  // can use `narrationBudget` as a hard maxLength cap.
                  // Re-computed every render so it tracks photo count
                  // and tone changes live.
                  // (No-op IIFE — see hoisted consts below.)
                  return null;
                })()}
                <div style={{display:"flex",alignItems:"baseline",justifyContent:"space-between",marginBottom:10}}>
                  <div style={{fontSize:13,color:"#94a3b8",fontWeight:700,letterSpacing:"1px",textTransform:"uppercase"}}>Video Narration</div>
                  <div style={{display:"flex",alignItems:"baseline",gap:10}}>
                  {/* Counter — wrapped in a Tip explaining the budget
                      math. Text color shifts to brand purple on hover so
                      the agent knows it's interactive (the Tip wrapper
                      is the hover target). */}
                  {(()=>{
                    // Two-tier budget model:
                    //   • narrationBudget — the RECOMMENDED soft target
                    //     (70% of speech capacity). Narration ends ~30%
                    //     before the video ends, leaving a music tail.
                    //   • narrationMax — the HARD cap (90% of speech
                    //     capacity ≈ budget / 0.70 × 0.90). Narration
                    //     ends ~10% before the video, near-zero tail.
                    //     Set as the textarea's maxLength so the agent
                    //     can't type past it.
                    //
                    // Color states:
                    //   under budget   → gray (recommended zone)
                    //   over budget    → amber (stretch — still valid)
                    //   over max       → unreachable via typing (cap)
                    //                    but possible if tone shrinks
                    //                    the budget after script exists
                    const included=photoState.filter(p=>p.included).length||1;
                    const narrationBudget=computeNarrationBudget({tone,photoCount:included});
                    const narrationMax=Math.round(narrationBudget/0.70*0.90);
                    const remaining=narrationBudget-narrationScript.length;
                    const over=remaining<0;
                    const overMax=narrationScript.length>narrationMax;
                    const num=over?Math.abs(remaining):remaining;
                    const verb=over?"Over":"Left";
                    // "X Over" stays amber even past the hard cap — red
                    // is reserved for the Max number alone so the agent's
                    // eye lands on the one figure that needs to move.
                    // Two red numbers competing for attention reads as
                    // confusing; one red number reads as "trim toward this."
                    const overColor="#f59e0b";
                    // Max turns red when chars hit or exceed it. At cap
                    // (chars === max): maxLength blocks further typing →
                    // "you've reached the wall" signal. Over cap (only
                    // reachable when tone change shrinks max below an
                    // existing longer script): same red signal + the
                    // count also turns red so the agent knows to trim.
                    const atOrOverMax=narrationScript.length>=narrationMax;
                    // How many chars past the hard cap. Only displayed
                    // when strictly over max (chars > narrationMax),
                    // i.e. the tone-shrunk-budget case — typing past the
                    // cap is blocked by maxLength. Gives the agent the
                    // exact trim target without making them subtract.
                    const charsOverMax=Math.max(0,narrationScript.length-narrationMax);
                    return (
                      <Tip
                        text="Recommended narration length so the voice finishes around 30% before the video ends, leaving room for the music to close. Max is nearly the entire length of the video."
                        pos="top" delay={400} portal persistent
                        tipStyle={{maxWidth:290,whiteSpace:"normal",fontSize:12,lineHeight:1.5,padding:"8px 12px"}}
                      >
                        <div className="v-charcount" style={{fontSize:11,letterSpacing:".2px",fontWeight:over?700:500,transition:"color .15s",color:"#64748b",cursor:"pointer"}}>
                          {/* When Max is red (at/over cap), neutralize
                              the "X Over" amber so the agent's eye lands
                              on Max — the single number that needs to
                              come down. Amber + red competing reads as
                              two warnings; one red reads as a target. */}
                          <span style={{color:over?(atOrOverMax?"#64748b":overColor):"inherit"}}>{num} {verb}</span>
                          {" of "}{narrationBudget}
                          {" · "}
                          <span style={{color:atOrOverMax?"#ef4444":"#64748b",fontWeight:atOrOverMax?700:500,transition:"color .15s, font-weight .15s"}}>
                            {narrationMax} Max{charsOverMax>0&&` (${charsOverMax} Over)`}
                          </span>
                        </div>
                      </Tip>
                    );
                  })()}
                  </div>
                </div>
                <div style={{flex:1,minHeight:0,position:"relative",display:"flex",flexDirection:"column",border:"1px solid #2d2640",borderRadius:8,overflow:"hidden",background:"#181426"}}>
                  {/* lineHeight matches the caption textarea (1.55) —
                      anything higher and each sentence reads as its own
                      paragraph with a blank line, so the agent has to
                      scroll to see content that easily fits.
                      maxLength = narration HARD MAX (90% of speech
                      capacity), not the recommended budget (70%). The
                      agent can type into the stretch zone (counter
                      turns amber) but can't type past max where the
                      voice would overrun the video loop. */}
                  <textarea
                    className="vp-scroll-dark"
                    value={narrationScript}
                    onChange={e=>setNarrationScript(e.target.value)}
                    maxLength={Math.round(computeNarrationBudget({tone,photoCount:(photoState.filter(p=>p.included).length||1)})/0.70*0.90)}
                    style={{flex:1,minHeight:80,background:"#181426",border:"none",padding:"12px 14px",fontSize:13,color:"#cbd5e1",fontFamily:"inherit",lineHeight:1.55,resize:"none",outline:"none",whiteSpace:"pre-wrap"}}
                  />
                  {/* AI Generate — full width now that the standalone
                      Preview button is gone. Voiceover plays live in
                      the post preview when the agent unmutes, so a
                      separate preview action is redundant. */}
                  <button onClick={async()=>{
                    // Re-fit narration to the CURRENT video duration on
                    // every explicit click. If the photo count or tone
                    // changed since the last generate, the character
                    // indicator goes amber/red — that's their cue to click.
                    //
                    // Two paths (same pattern as the caption regenerate):
                    //  1. Saved post (API UUID): hit the server's
                    //     /generate-narration endpoint, which uses
                    //     Anthropic Claude to produce real-LLM output
                    //     sized to the current photo count + tone.
                    //  2. Unsaved / API unreachable: fall back to the
                    //     local deterministic template, preserving
                    //     prior behavior.
                    if(narrationBusy)return;        // ignore double-clicks while one is in-flight
                    setNarrationBusy(true);
                    // Ensure the busy state is visible for at least
                    // 450ms even when the API returns instantly
                    // (template fallback when ANTHROPIC_API_KEY is
                    // unset). Without this, the generating dots
                    // flicker for ~50ms and agents think the button
                    // isn't doing anything.
                    const _busyStart=Date.now();
                    try{
                      const photoCount=photoState.filter(p=>p.included).length;
                      // STATELESS generation — server uses listing data
                      // inline, doesn't write to any post row. Matches the
                      // caption AI Generate pattern. Agent can preview AI
                      // output without committing the post; the script
                      // only gets persisted when they click Save / Publish.
                      if(window.vSocialApi&&listing?.id){
                        try{
                          const r=await window.vSocialApi.generateNarrationStateless({
                            listingId:listing.id,
                            tone,
                            photoCount,
                            // Pin the budget to what the UI is showing.
                            // Server-side slot constants differ from the
                            // frontend preview's (4500/6000/7500 vs
                            // 2000/3500/5000), so without an explicit
                            // maxChars the server would compute roughly
                            // 2× the budget the agent sees and Claude's
                            // output would land "over" the displayed cap.
                            maxChars:computeNarrationBudget({tone,photoCount}),
                          });
                          if(r&&typeof r.text==="string"){
                            console.log("[social] AI narration updated:",{length:r.text.length,mock:!!r.mock,preview:r.text.slice(0,80)});
                            setNarrationScript(r.text);
                            // Toast removed — textarea visibly updates.
                            return;
                          }
                        }catch(e){
                          console.warn("[social] API narration generation failed, falling back to local:",e?.message||e);
                        }
                      }
                      setNarrationScript(generateNarrationScript(listing,computeNarrationBudget({tone,photoCount})));
                    }finally{
                      // Keep dots visible for at least 450ms total
                      const elapsed=Date.now()-_busyStart;
                      if(elapsed<450)await new Promise(r=>setTimeout(r,450-elapsed));
                      setNarrationBusy(false);
                    }
                  }} disabled={narrationBusy} style={{width:"100%",minHeight:40,background:narrationBusy?"#100c20":"rgba(90,82,224,.16)",border:"none",borderTop:"1px solid rgba(90,82,224,.4)",padding:"11px 14px",color:narrationBusy?"#5a52e0":"#cbd5e1",fontSize:12,fontWeight:700,cursor:narrationBusy?"default":"pointer",display:"flex",alignItems:"center",justifyContent:"center",gap:8,transition:"background .15s, color .15s",letterSpacing:".2px",boxSizing:"border-box"}} onMouseEnter={e=>{if(narrationBusy)return;e.currentTarget.style.background="#100c20";e.currentTarget.style.color="#5a52e0";}} onMouseLeave={e=>{if(narrationBusy)return;e.currentTarget.style.background="rgba(90,82,224,.16)";e.currentTarget.style.color="#cbd5e1";}}>
                    {narrationBusy?(
                      <span className="v-busydots" aria-label="Generating"><span/><span/><span/></span>
                    ):(<>
                      <Ic name="Sparkles" size={14}/> AI Generate
                    </>)}
                  </button>
                </div>
                {/* (Removed) "Generate Voice" button — synthesis now
                    runs on PREVIEW click at the bottom of the modal,
                    and again automatically server-side on render
                    if the cache is empty. Reduces UI clutter; the
                    agent has fewer steps to think through. */}
                {narrationLint.issues!==null&&(
                  <LintPanel
                    issues={narrationLint.issues}
                    mock={narrationLint.mock}
                    stale={narrationLint.checkedAt!==narrationScript}
                    onApply={(issue)=>applyLintSuggestion("narration",issue)}
                    onRecheck={()=>runLint("narration")}
                    onDismiss={()=>dismissLint("narration")}
                  />
                )}
              </div>
            )}
            {/* Publish + Save moved to Tools column (below Photos)
                so Caption column can give Post + Narration textareas
                more vertical room. */}
          </div>
        </div>
      </div>
      {/* Flying-icon animation that pulls the agent's eye from the
          clicked unmute toggle to the preview's mute button. Mounted
          as a sibling of the modal content so its position:fixed sits
          above everything; unmounts itself ~550ms after click via the
          flyingIcon state being cleared. */}
      {flyingIcon&&(
        <FlyingIcon
          key={flyingIcon.id}
          startX={flyingIcon.startX}
          startY={flyingIcon.startY}
          endX={flyingIcon.endX}
          endY={flyingIcon.endY}
          duration={600}
        />
      )}
      {/* Photo picker — opens when agent clicks "+ Add photos" in the
          Tools panel. Shows every photo in the listing's set with
          its current selection state; click to toggle. Closing the
          modal commits the selection back to photoState. */}
      {photoPickerOpen&&(
        <PhotoPickerModal
          allPhotos={listing.photos||[]}
          photoState={photoState}
          photoGrades={photoGrades}
          onTogglePhoto={(idx)=>{
            _userPickedPhotosRef.current=true;
            setPhotoState(prev=>{
              const pos=prev.findIndex(p=>p.idx===idx);
              if(pos<0)return prev;
              const currentlyIncluded=prev[pos].included;
              // Hard cap: can't add a 9th photo. See MAX_POST_PHOTOS
              // comment near top of file for the engagement / video-length
              // rationale.
              if(!currentlyIncluded){
                const includedCount=prev.filter(p=>p.included).length;
                if(includedCount>=MAX_POST_PHOTOS){
                  setToast&&setToast(`Max ${MAX_POST_PHOTOS} photos per post`,"");
                  return prev;
                }
              }
              const next=prev.map((p,i)=>i===pos?{...p,included:!p.included}:p);
              if(!next.some(p=>p.included)){
                setToast&&setToast("Keep at least one photo","");
                return prev;
              }
              return next;
            });
          }}
          onClose={()=>setPhotoPickerOpen(false)}
        />
      )}
    </div>
  );
}

// ── Photo picker modal ─────────────────────────────────────────────
// Full-set photo selector. Agent toggles which photos to include in
// the post; selected photos appear in the Tools panel strip in the
// post-generator. Modal scrolls vertically when there are many
// photos (50+ on production listings).
// ── Photo quality badge ────────────────────────────────────────────
// Small ⚠ icon overlay shown on flagged photos. Three categories
// map to two visible states:
//   borderline → subtle yellow badge ("OK but could be sharper")
//   poor / portrait → orange badge ("low quality — consider swapping")
//   good / unknown → no badge
// Tooltip on hover lists the specific issues from grade.issues.
// `grade` may be null while photos are still being graded async —
// in that case we render nothing (no flicker).
function PhotoQualityBadge({grade}){
  if(!grade||!grade.category)return null;
  if(grade.category==="good"||grade.category==="unknown")return null;
  const isSerious=grade.category==="poor"||grade.category==="portrait";
  const color=isSerious?"#f97316":"#fbbf24";  // orange vs yellow
  const tip=(grade.issues||[]).join(" · ")||"Quality issue";
  return (
    <div title={tip} style={{position:"absolute",bottom:4,left:4,width:18,height:18,borderRadius:9,background:"rgba(15,12,32,.85)",border:"1px solid "+color,display:"flex",alignItems:"center",justifyContent:"center",color:color,boxShadow:"0 2px 6px rgba(0,0,0,.5)",pointerEvents:"auto",cursor:"help",zIndex:2}}>
      <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>
    </div>
  );
}

function PhotoPickerModal({allPhotos,photoState,photoGrades,onTogglePhoto,onClose}){
  const[mounted,setMounted]=useState(false);
  useEffect(()=>{const t=setTimeout(()=>setMounted(true),60);return()=>clearTimeout(t);},[]);
  const includedSet=new Set(photoState.filter(p=>p.included).map(p=>p.idx));
  return (
    <div onClick={onClose} style={{position:"fixed",inset:0,background:"rgba(0,0,0,.35)",display:"flex",alignItems:"center",justifyContent:"center",zIndex:1700,padding:24,opacity:mounted?1:0,transition:"opacity .3s ease-out"}}>
      <div onClick={e=>e.stopPropagation()} style={{background:"#0f172a",borderRadius:14,width:"100%",maxWidth:920,height:"min(720px, calc(100vh - 96px))",display:"flex",flexDirection:"column",boxShadow:"0 30px 80px rgba(0,0,0,.5)",overflow:"hidden",transform:mounted?"scale(1) translateY(0)":"scale(.96) translateY(-12px)",transition:"transform .35s cubic-bezier(.2,.9,.3,1.05)"}}>
        <div style={{background:"#5a52e0",padding:"14px 20px",display:"flex",alignItems:"center",flexShrink:0,borderBottom:"1px solid rgba(255,255,255,.1)"}}>
          {/* Three-section header — icon left, title + count
              centered, close button right. Title is title case (was
              all-uppercase) and the count info reads naturally inline
              after the title. */}
          <div style={{display:"flex",alignItems:"center",gap:10,minWidth:24}}>
            <Ic name="Grid" size={18} style={{color:"#fff"}}/>
          </div>
          <div style={{flex:1,display:"flex",alignItems:"baseline",justifyContent:"center",gap:8}}>
            <span style={{fontSize:12,fontWeight:700,color:"#fff",letterSpacing:".4px",textTransform:"uppercase"}}>Choose Photos</span>
            <span style={{fontSize:11,color:"rgba(255,255,255,.7)"}}>· {includedSet.size} / {MAX_POST_PHOTOS} selected · {allPhotos.length} available</span>
          </div>
          <div style={{minWidth:24,display:"flex",justifyContent:"flex-end"}}>
            <div style={{cursor:"pointer",color:"rgba(255,255,255,.85)",display:"flex",borderRadius:4,padding:4}} onClick={onClose}>
              <Ic name="X" size={16}/>
            </div>
          </div>
        </div>
        {/* 4-column grid — 8 photos always lay out as a clean 2×4
            with no scroll. 9+ photos (e.g. 777 Madison's 21) push
            into a 3rd row and trigger vertical scroll. */}
        <div className="vp-scroll-dark" style={{flex:1,minHeight:0,overflow:"auto",padding:"22px 22px 26px",display:"grid",gridTemplateColumns:"repeat(4, 1fr)",rowGap:24,columnGap:14,alignContent:"start"}}>
          {allPhotos.map((src,idx)=>{
            const sel=includedSet.has(idx);
            // When at the cap, unselected tiles render as disabled —
            // can't pick a 9th. Still clickable so the toggle handler
            // can fire the toast; the parent enforces the cap.
            const atCap=includedSet.size>=MAX_POST_PHOTOS;
            const disabled=!sel&&atCap;
            return (
              <div key={idx} onClick={()=>onTogglePhoto(idx)} style={{position:"relative",aspectRatio:"3 / 2",borderRadius:8,overflow:"hidden",cursor:disabled?"not-allowed":"pointer",border:sel?"2px solid #5a52e0":"2px solid transparent",transition:"border-color .15s, transform .15s, opacity .15s",opacity:disabled?.4:1}} onMouseEnter={e=>{if(disabled)return;e.currentTarget.style.transform="translateY(-2px)";if(!sel)e.currentTarget.style.borderColor="#475569";}} onMouseLeave={e=>{e.currentTarget.style.transform="";if(!sel)e.currentTarget.style.borderColor="transparent";}}>
                <div style={{position:"absolute",inset:0,backgroundImage:`url("${src}")`,backgroundSize:"cover",backgroundPosition:"center"}}/>
                {/* Selected: gold check mark badge top-right.
                    Unselected: dim overlay so the agent's eye is drawn
                    to currently-included photos first. */}
                {!sel&&<div style={{position:"absolute",inset:0,background:"rgba(0,0,0,.45)"}}/>}
                <div style={{position:"absolute",top:8,right:8,width:24,height:24,borderRadius:12,background:sel?"#F4BD58":"rgba(0,0,0,.55)",border:sel?"none":"1.5px solid rgba(255,255,255,.5)",display:"flex",alignItems:"center",justifyContent:"center",color:sel?"#1a2029":"#fff",boxShadow:"0 2px 8px rgba(0,0,0,.4)"}}>
                  {sel?<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12"/></svg>:<Ic name="Plus" size={12}/>}
                </div>
                <PhotoQualityBadge grade={photoGrades?photoGrades[idx]:null}/>
              </div>
            );
          })}
        </div>
        <div style={{padding:"14px 20px",borderTop:"1px solid #1e293b",display:"flex",justifyContent:"center",gap:10}}>
          <button onClick={onClose} style={{background:"#5a52e0",border:"1px solid #5a52e0",color:"#fff",padding:"9px 32px",borderRadius:6,fontSize:11.5,fontWeight:700,cursor:"pointer",letterSpacing:".5px",textTransform:"uppercase"}}>Done</button>
        </div>
      </div>
    </div>
  );
}

// ── Listing picker modal ───────────────────────────────────────────
// Shows the listings grid; click one to launch the generator on it.
function ListingPickerModal({listings,onPick,onClose}){
  const[mounted,setMounted]=useState(false);
  useEffect(()=>{const t=setTimeout(()=>setMounted(true),60);return()=>clearTimeout(t);},[]);
  // Styles include the dark scrollbar theme; ensure they're injected
  // even if the user opens the picker before opening the generator
  // (which would otherwise be the first to call ensureSocialStyles).
  useEffect(()=>{ensureSocialStyles();},[]);
  // Sort by price descending — luxury listings first. Most agents
  // post their highest-value listings to social, so leading with
  // those reduces scroll for the common case.
  const sortedListings=React.useMemo(
    ()=>[...(listings||[])].sort((a,b)=>(b.price||0)-(a.price||0)),
    [listings]
  );
  return (
    <div onClick={onClose} style={{position:"fixed",inset:0,background:"rgba(0,0,0,.35)",display:"flex",alignItems:"flex-start",justifyContent:"center",zIndex:1500,padding:"60px 24px 24px",opacity:mounted?1:0,transition:"opacity .3s ease-out"}}>
      <div onClick={e=>e.stopPropagation()} style={{background:"#0f172a",borderRadius:14,width:"100%",maxWidth:980,maxHeight:"calc(100vh - 96px)",display:"flex",flexDirection:"column",boxShadow:"0 30px 80px rgba(0,0,0,.45)",overflow:"hidden",transform:mounted?"scale(1) translateY(0)":"scale(.96) translateY(-12px)",transition:"transform .4s cubic-bezier(.2,.9,.3,1.05)"}}>
        <div style={{background:"#5a52e0",padding:"14px 20px",display:"flex",alignItems:"center",gap:10,flexShrink:0}}>
          <Ic name="Building" size={18} style={{color:"#fff"}}/>
          <span style={{fontSize:12,fontWeight:700,color:"#fff",letterSpacing:".4px",textTransform:"uppercase"}}>Pick a listing</span>
          <div style={{marginLeft:"auto",cursor:"pointer",color:"rgba(255,255,255,.85)",display:"flex",borderRadius:4,padding:4}} onClick={onClose}>
            <Ic name="X" size={16}/>
          </div>
        </div>
        {/* Grid sized to fit exactly 3 cards across at modal max width.
            980 modal − 36 padding (18+18) = 944 content. Three cards
            with two 18px gaps = 3 × 296 + 36 = 924; gives a touch of
            breathing room. Cards collapse to 2 across on narrower
            screens via auto-fill + minmax. */}
        <div className="vp-scroll-dark" style={{flex:1,minHeight:0,overflow:"auto",padding:18,display:"grid",gridTemplateColumns:"repeat(auto-fill, minmax(280px, 1fr))",gap:18}}>
          {sortedListings.slice(0,30).map(L=>(
            // Outer tile is just a wrapper for the photo container.
            // The photo container has an EXPLICIT height (300px) — we
            // gave up trying to coax the grid to compute height from
            // aspect-ratio or padding-top because both kept collapsing
            // in this nested flex+grid+overflow:auto context. Fixed
            // height is bulletproof and guarantees consistent tiles.
            <div key={L.id} onClick={()=>onPick(L)} style={{display:"block",background:"#1c2740",border:"1px solid #2d3a55",borderRadius:10,overflow:"hidden",cursor:"pointer",transition:"transform .15s, border-color .15s, box-shadow .15s",alignSelf:"start",minHeight:300}} onMouseEnter={e=>{e.currentTarget.style.transform="translateY(-2px)";e.currentTarget.style.borderColor="#5a52e0";e.currentTarget.style.boxShadow="0 10px 24px rgba(0,0,0,.35)";}} onMouseLeave={e=>{e.currentTarget.style.transform="";e.currentTarget.style.borderColor="#2d3a55";e.currentTarget.style.boxShadow="";}}>
              {/* Photo container: explicit 300px tall, position:relative
                  so the absolute-positioned photo / gradient / price /
                  address overlays anchor to it. min-height beats height
                  in case any inherited rule tries to set height:auto. */}
              <div style={{position:"relative",height:300,minHeight:300,overflow:"hidden",display:"block"}}>
                {/* Photo */}
                <div style={{position:"absolute",inset:0,backgroundImage:`url("${(L.photos||[])[0]||""}")`,backgroundSize:"cover",backgroundPosition:"center",backgroundColor:"#0f172a"}}/>
                {/* Strong bottom gradient — guarantees address legibility
                    on any photo (sky / dark / busy / etc.). */}
                <div style={{position:"absolute",inset:0,background:"linear-gradient(to top, rgba(0,0,0,.92) 0%, rgba(0,0,0,.7) 25%, rgba(0,0,0,.0) 55%)",pointerEvents:"none"}}/>
                {/* Price pill — top-right */}
                <div style={{position:"absolute",top:12,right:12,padding:"6px 12px",background:"rgba(244,189,88,.97)",color:"#1a2029",borderRadius:14,fontSize:12,fontWeight:800,letterSpacing:".2px",boxShadow:"0 4px 10px rgba(0,0,0,.4)"}}>
                  {fmtMoneyShort(L.price)}
                </div>
                {/* Address block — bottom of tile */}
                <div style={{position:"absolute",left:16,right:16,bottom:14,color:"#fff"}}>
                  <div style={{fontSize:15,fontWeight:700,lineHeight:1.25,letterSpacing:"-0.01em",textShadow:"0 2px 6px rgba(0,0,0,.7)",wordBreak:"break-word"}}>{L.addr}</div>
                  <div style={{fontSize:11.5,color:"rgba(255,255,255,.85)",marginTop:3,marginBottom:9,textShadow:"0 1px 4px rgba(0,0,0,.6)"}}>{L.city}</div>
                  <div style={{display:"flex",gap:6,flexWrap:"wrap"}}>
                    {L.beds>0&&<div style={{padding:"3px 8px",background:"rgba(0,0,0,.65)",borderRadius:4,fontSize:10,fontWeight:700,color:"#fff",letterSpacing:".3px"}}>{L.beds} BD</div>}
                    {L.baths>0&&<div style={{padding:"3px 8px",background:"rgba(0,0,0,.65)",borderRadius:4,fontSize:10,fontWeight:700,color:"#fff",letterSpacing:".3px"}}>{L.baths} BA</div>}
                    {L.sqft>0&&<div style={{padding:"3px 8px",background:"rgba(0,0,0,.65)",borderRadius:4,fontSize:10,fontWeight:700,color:"#fff",letterSpacing:".3px"}}>{L.sqft.toLocaleString()} SF</div>}
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// ── Video preview modal — plays the rendered MP4 ───────────────────
// Opens from a post card's play-button overlay when the Shotstack
// render is complete (post.renderedVideoUrl is set). Native HTML5
// <video controls> so the agent gets browser-standard scrub /
// volume / fullscreen. Plus a download link so they can save the
// MP4 for posting elsewhere if they want it locally.
function VideoPreviewModal({videoUrl,posterUrl,addr,onClose,aspectRatio}){
  // Esc-to-close. Modal already closes on backdrop click and on
  // the X button; keyboard is the third standard.
  useEffect(()=>{
    const h=(e)=>{if(e.key==="Escape")onClose();};
    window.addEventListener("keydown",h);
    return()=>window.removeEventListener("keydown",h);
  },[onClose]);
  // Minimal lightbox — just the video + close X + a centered replay
  // button that appears after playback ends.
  //
  // Intentional UX:
  //   • Backdrop click does NOT close — too easy to misfire mid-watch.
  //     Only X (or Esc) closes.
  //   • Plays once, then STOPS — does not auto-replay. After ending
  //     we show the poster (the listing's primary photo, same image
  //     the card shows) with a big purple play button overlay just
  //     like the card. Click → restart playback. Matches the calm
  //     "finished" state the agent expects, and replay is a clear
  //     single action instead of fiddling with browser controls.
  const videoRef = React.useRef(null);
  const [ended, setEnded] = React.useState(false);
  // Playback ended. CRITICAL: do NOT call v.load() here. The <video>
  // tag has the `autoPlay` attribute on it (so it starts playing
  // when the modal opens). Calling .load() resets the media element
  // and the browser's autoplay heuristic immediately re-starts
  // playback — that's the "keeps looping" bug from previous rounds.
  // Instead we pause + reset currentTime, then cover the video with
  // a poster-image overlay (rendered below) so the agent sees the
  // hero photo + play button, not the video's frozen last frame.
  const handleVideoEnded = () => {
    const v = videoRef.current;
    if (!v) return;
    try { v.pause(); v.currentTime = 0; } catch { /* ignore */ }
    setEnded(true);
  };
  const handleReplay = () => {
    const v = videoRef.current;
    if (!v) return;
    setEnded(false);
    try { v.currentTime = 0; v.play(); } catch { /* ignore */ }
  };
  return (
    <div style={{position:"fixed",inset:0,background:"rgba(0,0,0,.88)",zIndex:2200,display:"flex",alignItems:"center",justifyContent:"center",padding:32,backdropFilter:"blur(4px)"}}>
      <div style={{position:"relative",maxWidth:"min(640px, 90vw)",maxHeight:"calc(100vh - 64px)"}}>
        {/* Close X — top-right, semi-transparent so it doesn't fight
            the video content underneath. Esc also closes. */}
        <button onClick={onClose} style={{position:"absolute",top:12,right:12,zIndex:3,width:36,height:36,borderRadius:"50%",background:"rgba(0,0,0,.55)",border:"1px solid rgba(255,255,255,.18)",color:"#fff",cursor:"pointer",display:"flex",alignItems:"center",justifyContent:"center",transition:"background .15s"}} onMouseEnter={e=>{e.currentTarget.style.background="rgba(0,0,0,.85)";}} onMouseLeave={e=>{e.currentTarget.style.background="rgba(0,0,0,.55)";}}>
          <Ic name="X" size={15}/>
        </button>
        {/* Video player. aspect-ratio is explicit so the box is the
            right shape BEFORE the video metadata loads; object-fit
            cover fills the poster into that shape. */}
        {(()=>{
          const ar=aspectRatio==="16:9"?"16 / 9":aspectRatio==="1:1"?"1 / 1":"9 / 16";
          return (
            <video
              ref={videoRef}
              src={videoUrl}
              poster={posterUrl}
              controls
              autoPlay
              playsInline
              onEnded={handleVideoEnded}
              onPlay={()=>setEnded(false)}
              style={{maxWidth:"100%",maxHeight:"calc(100vh - 128px)",aspectRatio:ar,borderRadius:8,boxShadow:"0 30px 80px rgba(0,0,0,.7)",background:"#000",objectFit:"cover",display:"block"}}
            />
          );
        })()}
        {/* Replay overlay — only visible after playback ends. Matches
            the card's play-button style (transparent black, purple
            on hover) so the agent recognizes it as the SAME affordance
            they originally clicked to enter this modal. */}
        {ended ? (
          <>
            {/* Poster overlay covers the entire video so the agent
                doesn't see the frozen last frame. Same aspectRatio
                as the video so it lines up pixel-perfect. Click
                anywhere on it (or the play button) to replay. */}
            <div
              onClick={handleReplay}
              title="Replay"
              style={(()=>{
                const ar=aspectRatio==="16:9"?"16 / 9":aspectRatio==="1:1"?"1 / 1":"9 / 16";
                return {position:"absolute",inset:0,aspectRatio:ar,maxHeight:"calc(100vh - 128px)",borderRadius:8,cursor:"pointer",backgroundImage:posterUrl?`url("${posterUrl}")`:"none",backgroundSize:"cover",backgroundPosition:"center",backgroundColor:"#000",zIndex:1};
              })()}
            />
            <div onClick={handleReplay} title="Replay" style={{position:"absolute",top:"50%",left:"50%",transform:"translate(-50%,-50%)",width:80,height:80,borderRadius:"50%",background:"rgba(0,0,0,.5)",display:"flex",alignItems:"center",justifyContent:"center",cursor:"pointer",zIndex:2,transition:"background .15s"}} onMouseEnter={e=>{e.currentTarget.style.background="#5a52e0";}} onMouseLeave={e=>{e.currentTarget.style.background="rgba(0,0,0,.5)";}}>
              <svg width="32" height="32" viewBox="0 0 24 24" fill="#fff" style={{marginLeft:4}}>
                <path d="M8 5l11 7-11 7V5z"/>
              </svg>
            </div>
          </>
        ) : null}
      </div>
    </div>
  );
}

// ── Publish-row helpers (shared) ───────────────────────────────────
// A social_posts row fans out to one social_post_publishes row per
// (platform, attempt). These primitives are the SINGLE source of truth
// for "is a row still working" and "collapse attempts to one row per
// platform" — used by the card, the detail modal, and the grid poll.
// Previously the pending/rendering/uploading trio was hand-inlined in
// seven places and the best-outcome rank in one more; keeping them here
// stops those surfaces from drifting apart (a recurring bug source).

// Non-terminal publish states — a row in any of these is still in flight.
const INFLIGHT_PUBLISH_STATES = new Set(["pending", "rendering", "uploading"]);
function isInflightPublishState(state) {
  return INFLIGHT_PUBLISH_STATES.has(state);
}

// Best-outcome ranking for collapsing multiple attempts of the SAME
// platform to one row: posted > in-flight > failed. A platform that
// eventually posted must not read as failed just because an earlier
// attempt failed. (The publish endpoint inserts a fresh row per attempt.)
const PUBLISH_ROW_RANK = { posted: 3, uploading: 2, rendering: 2, pending: 2, failed: 1 };
function dedupePublishRowsByPlatform(rows) {
  const byPlatform = new Map();
  for (const r of rows) {
    const cur = byPlatform.get(r.platform);
    if (!cur || (PUBLISH_ROW_RANK[r.status] ?? 0) > (PUBLISH_ROW_RANK[cur.status] ?? 0)) {
      byPlatform.set(r.platform, r);
    }
  }
  return Array.from(byPlatform.values());
}

// Tally outcomes across a (preferably deduped) row set. `total` is the
// number of platforms attempted.
function countPublishStates(rows) {
  let posted = 0, failed = 0, inflight = 0;
  for (const r of rows) {
    if (r.status === "posted") posted++;
    else if (r.status === "failed") failed++;
    else if (isInflightPublishState(r.status)) inflight++;
  }
  return { posted, failed, inflight, total: rows.length };
}

// Derive a card's lifecycle status + the two publish flags the card body
// still references (isPublishing, isPublished). PURE: takes the post, the
// deduped publish `counts`, and the render-phase flags the caller already
// computed. This is the single home for the status PRECEDENCE PYRAMID,
// which was the source of several "wrong badge" bugs:
//   rendering > failed(render) > publishing > publish_failed > published
//   > created(ready) > draft > scheduled/pastdue
// Live publish rows win over post.status (a lagging mirror that can strand
// at "publishing" if a job is dropped before the worker reconciles).
// Notes baked in:
//   • isPublishing: a row genuinely in flight, OR status=="publishing" with
//     no rows yet (brief pre-insert window). A stale "publishing" with all
//     rows terminal must NOT show POSTING (the stranded-spinner bug).
//   • ANY terminal platform failure → red publish_failed for the whole
//     card (no separate amber "partial" state). The succeeded platforms
//     still surface as inline "Posted · IG" glyphs; the failed ones in the
//     strip under the pill. During auto-retries we STAY "publishing" (rows
//     still in flight), only flipping to publish_failed once all give up.
function deriveCardStatus({ post, counts, hasVideo, isVideo, scheduled, isFuture, expectingRender, renderFailed }) {
  const { posted: postedCount, failed: failedCount, inflight: inflightCount, total: totalAttempted } = counts;
  const isPublishing = inflightCount > 0
    || (post.status === "publishing" && totalAttempted === 0);
  const isPublished = post.status === "published"
    || (totalAttempted > 0 && inflightCount === 0 && postedCount > 0 && failedCount === 0);
  // post.status==="failed" path covers posts with no live rows; the
  // per-platform check covers a terminal failure on any one platform.
  const isPublishFailed = post.status === "failed" && hasVideo;
  const isAnyPlatformFailed = failedCount > 0 && inflightCount === 0;
  // Rendered, not published, nothing scheduled → the publish-nudge state.
  const isReadyToPublish = isVideo && hasVideo && !scheduled && !isPublished && !isPublishing;
  const status = expectingRender ? "rendering"
    : renderFailed ? "failed"
    : isPublishing ? "publishing"
    : (isAnyPlatformFailed || isPublishFailed) ? "publish_failed"
    : isPublished ? "published"
    : isReadyToPublish ? "created"
    : post.status === "draft" ? "draft"
    : !scheduled ? "draft"
    : (isFuture ? "scheduled" : "pastdue");
  return { isPublishing, isPublished, status };
}

// Format large numbers compactly. 1245 → "1.2K", 28500 → "28.5K", etc.
// Module-level so both the per-post AnalyticsModal and the cross-post
// SocialPerformanceReport share one implementation.
function fmtCount(n) {
  if (n == null) return "—";
  const abs = Math.abs(n);
  if (abs < 1000) return String(Math.round(n));
  if (abs < 1e6)  return (n / 1000).toFixed(n >= 10000 ? 0 : 1).replace(/\.0$/, "") + "K";
  if (abs < 1e9)  return (n / 1e6).toFixed(1).replace(/\.0$/, "") + "M";
  return (n / 1e9).toFixed(1).replace(/\.0$/, "") + "B";
}

// ── Recent posts grid card ─────────────────────────────────────────
function RecentPostCard({post,onOpen,onDelete,onWatch,justLanded,kickingOffRender}){
  // Status lifecycle (mirrors classifyPostStatus + the detail panel
  // meta row so the pill on the card always agrees with what the
  // detail panel shows):
  //   • Rendering   — video post, no MP4 URL yet, within 5min of
  //                   creation. Amber pill; centered spinner overlay.
  //   • Draft       — finished/finalized, no scheduledAt set.
  //   • Scheduled   — scheduledAt in the future.
  //   • Past due    — scheduledAt in the past (Phase 1 stuck state).
  //   • Failed      — video post, no MP4 URL, AND outside the 5min
  //                   window. The render didn't finish — agent can
  //                   retry from the detail panel.
  // We surface "Rendering" and "Failed" explicitly so the user never
  // sees a misleading "DRAFT" badge over a card that's actually mid-
  // render or post-failure. Each state has its own pill — color +
  // label + (for scheduled) the timestamp.
  const scheduled=post.scheduledAt?new Date(post.scheduledAt):null;
  const isFuture=scheduled&&scheduled.getTime()>Date.now();
  const createdMsAgo=Date.now()-new Date(post.createdAt||0).getTime();
  const isVideo=post.postType==="video";

  // ── Real render progress tracking ──
  // Polls the API for the BullMQ job's progress per-frame. The poll
  // runs for ANY video post without a rendered URL — not gated by
  // createdAt — so re-renders of OLD posts (where createdMsAgo is
  // hours/days) also surface their progress. Earlier we gated this
  // by creation age, which meant retry renders on old posts looked
  // like nothing was happening (no spinner badge).
  //
  // Returned state ('active' / 'waiting' / 'completed' / 'failed'
  // / null) is also stored so the spinner-badge decision below can
  // use the authoritative "is there an active job?" signal instead
  // of guessing from creation time.
  const[renderProgress,setRenderProgress]=React.useState(null);
  const[renderState,setRenderState]=React.useState(null);
  // Mirrors renderState in a ref so the poll effect can compare the
  // previous-tick value WITHOUT re-running the effect on every state
  // change (the effect depends on _needsRender + post.id only).
  // Lets us fire the render-complete event exactly once at the
  // active→completed transition rather than every subsequent tick.
  const renderStateRef=React.useRef(null);
  // Brief "retrying…" state shown on the failed badge between the
  // moment the agent clicks and the moment BullMQ's next poll lands
  // the new job in 'active'/'waiting' (= rendering badge takes over).
  // Cleared after 1.5s so rapid double-clicks don't enqueue two jobs.
  const[cardRetrying,setCardRetrying]=React.useState(false);
  // Hover-hint state — when the agent hovers over an action button that
  // has an associated explanatory caption (currently just the retry-failed
  // circle), we swap the bottom subtitle row for the caption. Cleaner
  // than native browser tooltips, which look out of place against the
  // card's polished chrome and pop in unpredictable positions.
  const[hoverHint,setHoverHint]=React.useState(null);
  // Mid-click "retrying publish" UI flag. Set when the agent clicks the
  // card-level retry circle so the card shows the same spinner as the
  // genuine Posting state, without waiting ~3-5s for polling to catch
  // up with the row's pending state change. Cleared shortly after the
  // /retry call resolves; the polled status takes over from there.
  const[cardRetryingPublish,setCardRetryingPublish]=React.useState(false);
  // Coming-soon Contact Support placeholder modal. Real ticketing
  // integration will replace this — for now the modal just acknowledges
  // the agent's escalation so they know they're not screaming into the
  // void. Triggered when the retry circle has reached its terminal
  // "Contact Support" state (2+ manual retries already failed).
  const[supportOpen,setSupportOpen]=React.useState(false);
  const _needsRender=isVideo&&!post.renderedVideoUrl;
  React.useEffect(()=>{
    if(!_needsRender||!window.vSocialApi?.getRenderProgress)return;
    let cancelled=false;
    const poll=async()=>{
      try{
        const r=await window.vSocialApi.getRenderProgress(post.id);
        if(!cancelled&&r){
          if(typeof r.progress==="number")setRenderProgress(r.progress);
          if(typeof r.state==="string"){
            const prev=renderStateRef.current;
            setRenderState(r.state);
            renderStateRef.current=r.state;
            // Fire a window event the moment BullMQ flips to
            // "completed". Without this, the card briefly flashes
            // "Saved Draft" between the render finishing and the
            // parent's 6-second poll cadence catching up with the
            // new renderedVideoUrl. Parent listens and refreshes
            // the post list immediately — gap goes from up to 6s
            // to ~150ms (just the API round-trip).
            if(r.state==="completed"&&prev!=="completed"){
              // Force the displayed progress to 100% so the ring
              // visibly FILLS before the card flips to the Created
              // badge. Without this, the % stalls at whatever the
              // last reported frame-progress tick was (~90% in
              // practice, since the post-render mux + faststart +
              // upload happen AFTER Remotion stops emitting progress)
              // and then the card just snaps to Created — reads as
              // "didn't quite finish." A brief 100% hold sells the
              // completion moment honestly: every frame is rendered,
              // the encode is done, we're just waiting for the
              // parent's poll to swap the badge.
              setRenderProgress(100);
              try{window.dispatchEvent(new CustomEvent("velocity:social-render-complete",{detail:{postId:post.id}}));}catch{}
            }
          }
        }
      }catch{/* network blip — keep last known progress */}
    };
    poll();
    // 2.5s cadence: fast enough to feel responsive (progress bar
    // moves visibly during a render), slow enough that 50 simul-
    // taneous rendering cards = 20 req/sec on the API — easy.
    const t=setInterval(poll,2500);
    return()=>{cancelled=true;clearInterval(t);};
  },[_needsRender,post.id]);
  const hasVideo=!!post.renderedVideoUrl;
  // Spinner badge is shown when either:
  //   (a) BullMQ has an active or waiting job for this post — covers
  //       re-renders on OLD posts where createdAt is hours/days ago
  //   (b) post was created within the last 3 minutes — covers the
  //       brief window before the first poll lands a state value
  // Eliminates the "I clicked Retry render on an old post and nothing
  // shows up" bug (the createdAt-only check returned false).
  const _hasActiveJob=renderState==="active"||renderState==="waiting";
  const _recentlyCreated=createdMsAgo<3*60*1000;
  // post.status === "draft" means "the agent saved without rendering."
  // A draft sitting at rest should NOT show the rendering spinner from
  // the 3-min recency heuristic. BUT if the agent clicks CREATE on
  // that draft, a real BullMQ job spins up — that's the authoritative
  // signal, and it should override the draft-exclusion so the card
  // flips to "Rendering…" while the job is active.
  const _isDraft=post.status==="draft";
  // BullMQ job state is authoritative (overrides _isDraft). The
  // recency / cardRetrying / kickingOffRender heuristics are NOT —
  // they bridge the gap before the first poll lands. kickingOffRender
  // is set by the composer's velocity:social-render-kickoff event
  // and lasts ~30s, covering the window between CREATE click and
  // the first BullMQ poll detecting the active job. Without it,
  // the freshly-created card would briefly read as "Saved Draft"
  // (or "Created" for rendered ones) before flipping to Rendering.
  const expectingRender=isVideo&&!hasVideo&&(_hasActiveJob||kickingOffRender||(!_isDraft&&(_recentlyCreated||cardRetrying)));
  // Drafts are intentionally unrendered — not a failure. Exclude them
  // from renderFailed so the "Render didn't finish" badge doesn't fire
  // on a state the agent explicitly chose. They get their own DRAFT
  // badge below (see status === "draft" branch).
  const renderFailed=isVideo&&!hasVideo&&!_isDraft&&!expectingRender;
  // Per-platform publish state — computed FIRST because it's the source
  // of truth. post.status is a lagging mirror that can get stranded: e.g.
  // a publish flips status to "publishing", then the job is dropped /
  // cancelled / the row deleted before the worker reconciles, leaving
  // post.status="publishing" forever even though no platform is actually
  // in flight. So we derive the card's published/publishing flags from
  // these LIVE counts, using post.status only as a fallback when there
  // are no rows yet.
  // Collapse multiple attempts to one row per platform (best outcome
  // wins), then tally — see dedupePublishRowsByPlatform / countPublishStates.
  const cardPublishesRaw = Array.isArray(post.publishes) ? post.publishes : [];
  const cardPublishes = dedupePublishRowsByPlatform(cardPublishesRaw);
  const cardCounts = countPublishStates(cardPublishes);
  const {
    posted:   cardPostedCount,
    failed:   cardFailedCount,
    inflight: cardInflightCount,
    total:    cardTotalAttempted,
  } = cardCounts;
  // Lifecycle status + publish flags — see deriveCardStatus for the full
  // precedence pyramid and the live-rows-over-post.status reasoning.
  const { isPublishing, isPublished, status } = deriveCardStatus({
    post, counts: cardCounts, hasVideo, isVideo, scheduled, isFuture, expectingRender, renderFailed,
  });
  const STATUS_TOKENS={
    // Rendering pill matches the brand purple of the spinner dots
    // below it so the card reads as one coherent "we're working on
    // this" gesture rather than two unrelated decorations.
    // All banners icon-less + minWidth-stabilized to a common width
    // so the chip reads consistently across states. The center
    // circle carries the state-specific glyph instead (Edit / Send /
    // CheckSquare / spinner / RotateCcw), which is the affordance
    // the agent actually clicks.
    draft:     {bg:"rgba(15,23,32,.78)",   color:"#fff",    label:"Saved Draft",      icon:null},
    rendering: {bg:"rgba(90,82,224,.95)",  color:"#fff",    label:"Creating",         icon:null},
    failed:    {bg:"rgba(220,38,38,.92)",  color:"#fff",    label:"Create Failed",    icon:null},
    // Gold = "your video is created, take the next step". Visually
    // distinct from neutral Draft so the agent can tell at a glance
    // which posts are awaiting action. Dark text (not white) — the
    // bright gold against white sits at only ~1.8:1 contrast; dark
    // text against the same gold is ~9.5:1 and reads instantly. The
    // "all white text" consistency was a nice-to-have, but a banner
    // that the agent has to squint to read isn't doing its job.
    // Same reasoning for Scheduled below — same gold, same call.
    created:   {bg:"rgba(244,189,88,.97)", color:"#1a2029", label:"Created",          icon:null},
    publishing:{bg:"rgba(90,82,224,.95)",  color:"#fff",    label:"Posting",          icon:null},
    // NB: there is deliberately NO "partial" token. A partial outcome
    // (some platforms posted, some failed) uses the red `publish_failed`
    // badge below — the status pyramid never resolves to "partial", and
    // the per-platform detail is carried by the failed-icon strip + the
    // "Posted · IG" inline glyphs. (An amber partial badge was one card
    // variation too many; see partialSuccess for the inline handling.)
    // Post-publish failure (distinct from render failure above). Same
    // red as `failed` so the agent's pattern-recognition is consistent
    // ("red badge = something needs attention"), but with a label that
    // tells them WHICH stage broke — render vs publish — so they know
    // whether to re-render or just retry the post.
    publish_failed:{bg:"rgba(220,38,38,.92)", color:"#fff",  label:"Post Failed",      icon:null},
    // Posted — green-600 (#16a34a) instead of the brighter green-500.
    // Darker shade reads as "settled / done", quieter on the eye —
    // appropriate for a state the agent isn't actively working on.
    // SOLID (no alpha): the old rgba(...,.97) let the photo behind the
    // badge bleed through 3%, so over a dark frame the badge read darker
    // than the published center button's solid #16a34a hover — they
    // looked mismatched. Solid #16a34a makes badge + button hover the
    // exact same green regardless of what's behind the badge.
    published: {bg:"#16a34a",  color:"#fff",    label:"Posted",           icon:null},
    scheduled: {bg:"rgba(244,189,88,.97)", color:"#1a2029", label:"Scheduled",        icon:null},
    pastdue:   {bg:"rgba(220,38,38,.92)",  color:"#fff",    label:"Past due",         icon:null},
  };
  const tok=STATUS_TOKENS[status];
  // Badge label is just the status token's label now — the old dynamic
  // "1/2 Posted" partial label is gone along with the partial state. A
  // partial outcome uses the red "Post Failed" badge; the per-platform
  // strips (failed below the pill, succeeded under the address) carry the
  // breakdown.
  const cardBadgeLabel=tok.label;
  // Photo count + post-type subtitle. Video shows loop length; Carousel
  // shows photo count; Photo just says "Single photo".
  const photoCount=(post.photoOrder||[]).filter(p=>p&&p.included).length||(post.photoOrder||[]).length||0;
  // Slot duration in ms — MUST match TONE_PRESETS in this file AND
  // SLOT_MS_BY_TONE in crm/render/src/timing.ts. Schema column is
  // still `tone`; UI labels show Slow/Medium/Fast.
  const slot=post.tone==="energetic"?6000:post.tone==="luxury"?9000:7500;
  // Crossfade overlap (20% of slot) gets subtracted from total
  // duration because adjacent photos overlap during the fade.
  // This matches totalDurationSec() in render/src/timing.ts.
  const crossfade=slot*0.20;
  // Video shows N photos with (N-1) crossfade overlaps; no end card
  // yet in the render (Stage 2 deferral) so we don't add the +1 slot.
  const videoSec=Math.round((photoCount*slot-Math.max(0,photoCount-1)*crossfade)/1000);
  const carouselSec=Math.round(slot*photoCount/1000);
  // Speed label — Title Case, matches the composer's Speed dropdown:
  //   luxury (slow)     → "Slow"
  //   cinematic (medium)→ "Medium"
  //   energetic (fast)  → "Fast"
  // Photo posts have no pacing so we drop this token entirely.
  const speedLabel=post.tone==="luxury"?"Slow":post.tone==="energetic"?"Fast":"Medium";
  // Subtitle leads with the TYPE (categorical identifier — agent's
  // eye reads "what kind of post" before "how long it is"), then
  // the specifics. Speed dropped — it's already in the post detail
  // modal's Media Production section and adds clutter at the card
  // level. Format:
  //   "Video · 32s · 8 Photos"
  //   "Carousel · 32s · 8 Photos"
  //   "Single Photo"               (type alone — no duration or count)
  const postTypeSubtitle=post.postType==="photo"
    ?"Single Photo"
    :post.postType==="carousel"
      ?`Carousel · ${carouselSec}s · ${photoCount} ${photoCount===1?"Photo":"Photos"}`
      :`Video · ${videoSec}s · ${photoCount} ${photoCount===1?"Photo":"Photos"}`;
  const[cardHovered,setCardHovered]=React.useState(false);
  return (
    <div data-post-card-id={post.id} style={{background:"#1c2740",border:"1px solid "+(justLanded?"#5a52e0":"#2d3a55"),borderRadius:10,overflow:"hidden",position:"relative",transition:"border-color .35s, box-shadow .35s, opacity .35s",cursor:"default",opacity:justLanded?0:1,boxShadow:justLanded?"0 0 0 3px rgba(90,82,224,.25), 0 8px 24px rgba(90,82,224,.35)":"none"}} onMouseEnter={e=>{setCardHovered(true);if(!justLanded&&!isPublishing)e.currentTarget.style.borderColor="#5a52e0";}} onMouseLeave={e=>{setCardHovered(false);if(!justLanded)e.currentTarget.style.borderColor="#2d3a55";}}>
      {/* No card-level onClick — the center button is the only click
          affordance for opening the post detail panel. Matches the
          visual cue: only the button changes color on hover, only the
          button shows a pointer cursor, so only the button should react
          to clicks. The card-level border-color hover stays — it's a
          "you're focused on this card" cue, not a clickability hint. */}
      <div style={{aspectRatio:"9 / 12",backgroundImage:`url("${post.primaryPhoto}")`,backgroundSize:"cover",backgroundPosition:"center",position:"relative"}}>
        <div style={{position:"absolute",inset:0,background:"linear-gradient(to top, rgba(0,0,0,.85), transparent 50%)"}}/>
        {/* Play / Rendering overlay — see comment on renderState
            inside the IIFE below. Lives over the photo so it's the
            primary visual signal of "this post has a watchable
            video now" or "we're still working on it." */}
        {(()=>{
          const v=post.renderedVideoUrl;
          const _isDraftLocal=post.status==="draft";
          // Draft AT REST (no BullMQ job running, no rendered video) →
          // Edit-icon circle. Once the render lands (v truthy) the
          // card moves on to the Send-icon "open post" state below —
          // a rendered draft IS a Ready post in UI terms, so it
          // should look like one. Mid-render falls through to the
          // rendering spinner via expectingRender. Same 62px geometry
          // across all states so the slot never resizes.
          if(_isDraftLocal&&!expectingRender&&!v){
            return (
              <div onClick={e=>{e.stopPropagation();onOpen&&onOpen();}} style={{position:"absolute",top:"50%",left:"50%",transform:"translate(-50%,-50%)",width:62,height:62,borderRadius:"50%",background:"rgba(0,0,0,.35)",display:"flex",alignItems:"center",justifyContent:"center",cursor:"pointer",zIndex:4,transition:"background .15s"}} onMouseEnter={e=>{e.currentTarget.style.background="#5a52e0";}} onMouseLeave={e=>{e.currentTarget.style.background="rgba(0,0,0,.35)";}}>
                <Ic name="Edit" size={22} style={{color:"#fff"}}/>
              </div>
            );
          }
          if(v){
            // Centered button — the icon hints at where the post is
            // in its lifecycle:
            //   Created / Scheduled → Send (paper plane) — "going out"
            //   Posted              → CheckSquare        — "done"
            // Both render at the same 62px circle size + position so
            // swapping between states doesn't shift layout.
            //
            // Hover color matches the banner for Created (gold) and
            // Posted (green) — gives a second visual cue that the
            // agent is "headed into" this state's detail view. Other
            // states (Scheduled, etc.) keep the brand-purple hover.
            // While publishing, the card's center icon swaps from the
            // Send paper-plane (which reads as an "action you can take")
            // to the same animated busy-dots used during render. The
            // circle stays clickable — opens the detail modal where the
            // Post button is greyed out so a re-click is impossible —
            // but the visual no longer invites the click. Keeping the
            // dots in brand purple matches the badge's purple "Posting"
            // pill above and the render-phase dots, so the agent reads
            // "this card is working" without any new vocabulary.
            if(isPublishing){
              return (
                <div style={{position:"absolute",top:"50%",left:"50%",transform:"translate(-50%,-50%)",width:62,height:62,borderRadius:"50%",background:"rgba(15,12,32,.85)",backdropFilter:"blur(8px)",boxShadow:"0 6px 20px rgba(0,0,0,.55)",display:"flex",alignItems:"center",justifyContent:"center",cursor:"wait",zIndex:4}}>
                  <span className="v-busydots" style={{color:"#5a52e0"}}><span/><span/><span/></span>
                </div>
              );
            }
            // Publish failed — every platform terminated as failed.
            // Red badge mirroring the renderFailed treatment so the
            // "something needs your attention" pattern is consistent.
            // Click opens the modal so the agent can read the per-
            // platform error (token expired, format rejected, etc.)
            // and hit Post again from there. We don't auto-retry here
            // because the failure cause often needs human judgement —
            // a token-expired error needs the agent to reconnect,
            // a format error might need a re-render, a rate-limit
            // error just needs them to wait.
            // Use the DERIVED status (not isPublishFailed = post.status==="failed"):
            // a PARTIAL failure (e.g. IG posted, TikTok failed) leaves
            // post.status="published" (≥1 platform succeeded), so isPublishFailed
            // is false — but the card badge is red "Post Failed" via the
            // per-row isAnyPlatformFailed check. The center button must match
            // the badge, so it keys off status==="publish_failed" and shows the
            // retry/support affordance, not the green "posted" check.
            if(status==="publish_failed"){
              // Progressive escalation across the failed-platforms set.
              // We key off manualRetryCount (USER-initiated retries only),
              // NOT retryCount. retryCount is polluted by BullMQ's internal
              // auto-retries (attempts: 5), so a post that merely exhausted
              // its automatic retries would otherwise jump straight to the
              // Contact-Support terminal state with no way to retry — the
              // exact bug this replaces. manualRetryCount increments by 1
              // each time the agent clicks Retry (see /retry route):
              //   • 0 manual retries → red "Retry Failed Post"
              //   • 1 manual retry → red "Retry Post · 2nd Attempt"
              //   • 2+ manual retries → amber "Contact Support"
              // After 2 manual retries on top of BullMQ's 5 auto-retries
              // (= up to 15 total attempts), more retries won't help — the
              // remaining failure modes (expired tokens, content
              // rejected, account suspended, platform bug) all need a
              // human, not another attempt. Escalate to support instead.
              const failedRows=cardPublishes.filter(p=>p.status==="failed");
              const maxRetryCount=failedRows.reduce((m,p)=>Math.max(m,(p.manualRetryCount!=null?p.manualRetryCount:0)),0);
              const inSupportState=maxRetryCount>=2;
              const hoverLabel=inSupportState
                ?"Contact Support"
                :maxRetryCount===1
                  ?"Retry Post · 2nd Attempt"
                  :"Retry Failed Post";
              // Same dark-default → state-colored-on-hover pattern as the
              // created / published / rendering buttons. Keeps every center-
              // circle affordance visually consistent: at rest the button
              // sits quiet against the card, on hover the state-specific
              // color (red for retry, amber for support) confirms the
              // action. Previously the failed circle was permanently red
              // which read as "shouting" — the red status pill at the top-
              // left already carries the urgency signal, so the button can
              // afford to be calm at rest.
              const bg="rgba(0,0,0,.35)";
              const bgHover=inSupportState?"#d97706":"#dc2626";
              const onClick=async(e)=>{
                e.stopPropagation();
                if(inSupportState){ setSupportOpen(true); return; }
                if(cardRetryingPublish) return;
                setCardRetryingPublish(true);
                // Fire one /retry call per failed platform in parallel.
                // Errors per-platform are non-fatal — the card-level
                // affordance is "try them all again"; if any one /retry
                // call rejects (row no longer failed, etc.) we just
                // skip it without blocking the others.
                try{
                  await Promise.allSettled(
                    failedRows.map(p=>window.vSocialApi?.retryPublish?.(post.id,p.id))
                  );
                  // Tell the parent to re-pull the post list so the
                  // card flips to Posting state without waiting on the
                  // next polling tick.
                  try{window.dispatchEvent(new CustomEvent("velocity:social-publish-started",{detail:{postId:post.id}}));}catch{}
                }finally{
                  // Brief delay so the click feels like it did something
                  // even if the API responds instantly. Polling will
                  // catch up and the card flips to Posting.
                  setTimeout(()=>setCardRetryingPublish(false),800);
                }
              };
              // Mid-click "Posting" spinner — same dots used by the
              // genuine isPublishing state. Keeps the post-retry-click
              // feedback visually consistent with what the card will
              // look like 2 seconds later when polling confirms the
              // status flip from failed → pending.
              if(cardRetryingPublish){
                return (
                  <div style={{position:"absolute",top:"50%",left:"50%",transform:"translate(-50%,-50%)",width:62,height:62,borderRadius:"50%",background:"rgba(15,12,32,.85)",backdropFilter:"blur(8px)",boxShadow:"0 6px 20px rgba(0,0,0,.55)",display:"flex",alignItems:"center",justifyContent:"center",cursor:"wait",zIndex:4}}>
                    <span className="v-busydots" style={{color:"#5a52e0"}}><span/><span/><span/></span>
                  </div>
                );
              }
              return (
                <div
                  onClick={onClick}
                  style={{position:"absolute",top:"50%",left:"50%",transform:"translate(-50%,-50%)",width:62,height:62,borderRadius:"50%",background:bg,display:"flex",alignItems:"center",justifyContent:"center",color:"#fff",cursor:"pointer",zIndex:4,transition:"background .15s"}}
                  onMouseEnter={e=>{e.currentTarget.style.background=bgHover;setHoverHint(hoverLabel);}}
                  onMouseLeave={e=>{e.currentTarget.style.background=bg;setHoverHint(null);}}>
                  {/* Icon swaps with state. RotateCcw at 26 matches the
                      Send / CheckSquare icons on neighboring created /
                      published states; HelpCircle ('?' in circle) signals
                      the escalated "this needs a human" state — reads as
                      an explicit "help me" affordance more clearly than
                      Info would.
                      Style matches the created/posted buttons exactly —
                      flat dark default, color-on-hover only, no border,
                      no blur, no scale, no shadow.
                      HelpCircle renders at 38 (vs 26 for the line glyphs)
                      because its visual extent is the bounding circle —
                      at 26 the circle was small and the icon read
                      hollow inside the 62px button. 38 brings the
                      outer ring close to the button edge so it has the
                      same visual presence as the line glyphs do at 26. */}
                  <Ic name={inSupportState?"HelpCircle":"RotateCcw"} size={inSupportState?30:26}/>
                </div>
              );
            }
            const hoverBg=isPublished?"#16a34a":status==="created"?"#f4bd58":"#5a52e0";
            // Button-hover-only footer hint for the created state.
            // Previously "Ready to Post →" swapped in whenever the WHOLE
            // card was hovered (legacy cardHovered dependency), which
            // conflicted with the new "only the button is interactive"
            // affordance rule. Now the hint sets via this button's own
            // mouseEnter (same pattern as the failed-card retry circle),
            // so the footer only swaps when the cursor is actually on
            // the click target.
            return (
              <div onClick={e=>{e.stopPropagation();onOpen&&onOpen();}} style={{position:"absolute",top:"50%",left:"50%",transform:"translate(-50%,-50%)",width:62,height:62,borderRadius:"50%",background:"rgba(0,0,0,.35)",display:"flex",alignItems:"center",justifyContent:"center",cursor:"pointer",zIndex:4,transition:"background .15s"}} onMouseEnter={e=>{e.currentTarget.style.background=hoverBg;if(status==="created")setHoverHint("Ready to Post →");}} onMouseLeave={e=>{e.currentTarget.style.background="rgba(0,0,0,.35)";if(status==="created")setHoverHint(null);}}>
                {isPublished?(
                  // CheckSquare — universal "done" signal. Bumped to
                  // 26px to match the Send icon's optical weight inside
                  // the 62px circle.
                  <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <polyline points="9 11 12 14 22 4"/>
                    <path d="M21 12v7a2 2 0 01-2 2H5a2 2 0 01-2-2V5a2 2 0 012-2h11"/>
                  </svg>
                ):(
                  // Outlined paper plane — same SVG as the badge's
                  // Send icon (line + polygon, stroked, not filled).
                  // -1px / +1px nudge compensates for the arrow's
                  // lower-left empty quadrant making it read off-center
                  // in a perfectly centered container.
                  <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{transform:"translate(-1px, 1px)"}}>
                    <line x1="22" y1="2" x2="11" y2="13"/>
                    <polygon points="22 2 15 22 11 13 2 9 22 2"/>
                  </svg>
                )}
              </div>
            );
          }
          if(expectingRender){
            // Compact in-circle layout. Per agent feedback: the old
            // external "Rendering · 65%" pill below the circle was
            // visually noisy and asymmetric vs the play button.
            // New design — single circle, same 62px size as the play
            // button, contains BOTH the animated dots (centered) AND
            // the percentage (just below, still inside the circle):
            //   ┌──────────┐
            //   │   ...    │  ← dots centered
            //   │   65%    │  ← percent just under the dots
            //   └──────────┘
            // Same size + shape as the play button → when the render
            // finishes, the visual swap from "dots+%" to "play arrow"
            // is dimensionally identical, no card-layout flicker.
            const hasRealProgress=typeof renderProgress==="number"&&renderProgress>0;
            const pctLabel=hasRealProgress?`${Math.round(renderProgress)}%`:"";
            return (
              // Circle centered like the play / edit / failed states —
              // identical positioning so swapping between states
              // doesn't shift the badge vertically. The HD-format tag
              // is now positioned absolutely BELOW the centered circle
              // rather than as part of a flex column (which was
              // pulling the circle up to make room for the tag).
              <>
                {/* Progress ring + centered %. The ring's track (low-
                    opacity white) replaces the old 1px purple border
                    as the circle's outline; the progress arc (brand
                    purple) fills clockwise from the top as the render
                    advances. While we're waiting for the first real %
                    from BullMQ, we show the animated busy dots in
                    place of the % — gives the agent the "alive" cue
                    that the ring (which has nothing to draw yet)
                    can't provide on its own.
                    Math:
                      • r = 27 (sits 1px inside the 62px wrapper edge
                        so a 3px stroke stays fully visible)
                      • circumference = 2πr ≈ 169.6
                      • strokeDashoffset = circumference × (1 - p/100)
                      • rotate(-90deg) on the SVG starts the fill at
                        the top instead of 3-o'clock. */}
                {(()=>{
                  const r=27;
                  const C=2*Math.PI*r;
                  const offset=hasRealProgress?C*(1-Math.min(100,Math.max(0,renderProgress))/100):C;
                  return (
                    <div title={hasRealProgress?`${Math.round(renderProgress)}% complete. Card flips to a play button automatically when finished.`:"Render is starting. This card will flip to a play button automatically when finished."} style={{position:"absolute",top:"50%",left:"50%",transform:"translate(-50%,-50%)",width:62,height:62,borderRadius:"50%",background:"rgba(15,12,32,.85)",backdropFilter:"blur(8px)",boxShadow:"0 6px 20px rgba(0,0,0,.55)",zIndex:4,pointerEvents:"none"}}>
                      <svg width="62" height="62" viewBox="0 0 62 62" style={{position:"absolute",top:0,left:0,transform:"rotate(-90deg)"}}>
                        <circle cx="31" cy="31" r={r} fill="none" stroke="rgba(255,255,255,.15)" strokeWidth="3"/>
                        {hasRealProgress&&(
                          <circle cx="31" cy="31" r={r} fill="none" stroke="#5a52e0" strokeWidth="3" strokeLinecap="round" strokeDasharray={C} strokeDashoffset={offset} style={{transition:"stroke-dashoffset .4s ease-out"}}/>
                        )}
                      </svg>
                      <div style={{position:"absolute",top:"50%",left:"50%",transform:"translate(-50%,-50%)",color:"rgba(255,255,255,.92)",fontWeight:500,fontSize:12,letterSpacing:".2px",lineHeight:1}}>
                        {hasRealProgress?pctLabel:(
                          // Single pulsing purple dot — distinguishes the
                          // pre-% rendering wait from the publishing burst
                          // (which uses the 3-dot v-busydots pattern). One
                          // dot reads as "warming up", three as "actively
                          // pushing." Disappears the moment BullMQ emits
                          // its first progress number.
                          <span className="v-pulsedot" style={{display:"inline-block",width:10,height:10,borderRadius:"50%",background:"#5a52e0",boxShadow:"0 0 12px rgba(90,82,224,.6)"}}/>
                        )}
                      </div>
                    </div>
                  );
                })()}
                {/* Position-matched to the Reminder chip on draft
                    cards (top:38, left:12) so the visual slot is
                    consistent across states — one line of context
                    text just under the top-left status banner. */}
                <div style={{position:"absolute",top:38,left:12,fontSize:9.5,fontWeight:700,color:"rgba(255,255,255,.91)",letterSpacing:".5px",textTransform:"uppercase",textShadow:"0 1px 2px rgba(0,0,0,.9), 0 2px 8px rgba(0,0,0,.7)",whiteSpace:"nowrap",zIndex:4,pointerEvents:"none"}}>
                  High Definition Video · 60FPS
                </div>
              </>
            );
          }
          if(renderFailed){
            // Progressive escalation for failed renders — mirrors the
            // Post Failed pattern using post.renderRetryCount (DB-backed,
            // increments each time the render endpoint is hit on a
            // failed post; resets to 0 on a successful render):
            //   • 0 manual retries → red "Retry Failed Create"
            //   • 1 manual retry  → red "Retry Create · 2nd Attempt"
            //   • 2+ manual retries → amber HelpCircle, "Contact Support"
            // After two manual retries on top of whatever BullMQ's
            // internal job-retries did, more attempts are unlikely to
            // help — escalate to support.
            const renderRetryCount=post.renderRetryCount||0;
            const inSupportState=renderRetryCount>=2;
            const hoverLabel=inSupportState
              ?"Contact Support"
              :renderRetryCount===1
                ?"Retry Create · 2nd Attempt"
                :"Retry Failed Create";
            const bgHover=inSupportState?"#d97706":"#dc2626";
            return (
              <div onClick={async(e)=>{
                e.stopPropagation();
                if(inSupportState){ setSupportOpen(true); return; }
                if(cardRetrying)return;        // prevent double-queue
                if(!window.vSocialApi?.renderPost)return;
                setCardRetrying(true);
                try{
                  await window.vSocialApi.renderPost(post.id);
                  setRenderProgress(null);
                  setRenderState("waiting");
                }catch(err){
                  console.warn("[social] card retry failed:",err?.message||err);
                }finally{
                  setTimeout(()=>setCardRetrying(false),1500);
                }
              }} style={{position:"absolute",top:"50%",left:"50%",transform:"translate(-50%,-50%)",width:62,height:62,borderRadius:"50%",background:"rgba(0,0,0,.35)",display:"flex",alignItems:"center",justifyContent:"center",color:"#fff",cursor:cardRetrying?"wait":"pointer",zIndex:4,transition:"background .15s"}} onMouseEnter={e=>{if(cardRetrying)return;e.currentTarget.style.background=bgHover;setHoverHint(hoverLabel);}} onMouseLeave={e=>{e.currentTarget.style.background="rgba(0,0,0,.35)";setHoverHint(null);}}>
                {/* Style matches the Post Failed retry circle exactly —
                    dark default, color on hover (red for retry, amber
                    for support), no border/blur/shadow/scale. */}
                {cardRetrying?(
                  <span className="v-busydots" style={{color:"#fff"}}><span/><span/><span/></span>
                ):(
                  <Ic name={inSupportState?"HelpCircle":"RotateCcw"} size={inSupportState?30:26}/>
                )}
              </div>
            );
          }
          return null;
        })()}
        {/* Status pill + (optional) per-platform strip — wrapped in a
            single flex column so the strip is mathematically centered
            under the pill regardless of pill label length. Previously
            both were independently absolute-positioned with an
            approximate left:48 anchor that drifted as labels widened
            ("Posted" vs "Post Failed" vs "Posted partially"). Flex
            alignItems:center handles centering natively. Gap controls
            the breathing room between pill and strip. */}
        <div style={{position:"absolute",top:10,left:10,display:"inline-flex",flexDirection:"column",alignItems:"center",gap:5}}>
          <div style={{minWidth:78,padding:"3px 8px",background:tok.bg,color:tok.color,borderRadius:4,fontSize:9,fontWeight:700,letterSpacing:".5px",textTransform:"uppercase",display:"inline-flex",alignItems:"center",justifyContent:"center",gap:5,boxShadow:"0 2px 8px rgba(0,0,0,.4)",textShadow:tok.color==="#fff"?"0 1px 2px rgba(0,0,0,.2)":"none",backdropFilter:status==="draft"?"blur(4px)":"none",boxSizing:"border-box",whiteSpace:"nowrap"}}>
            {tok.icon&&<Ic name={tok.icon} size={10}/>}
            <span style={{whiteSpace:"nowrap"}}>{cardBadgeLabel}</span>
            {/* Inline date suffix ONLY for the scheduled state — drafts
                with a target date get a separate "Reminder · {date}"
                line below the banner instead (status === "draft" now
                wins over a populated scheduledAt). */}
            {status==="scheduled"&&scheduled&&<><span style={{opacity:.65,fontWeight:500}}>·</span><span style={{fontWeight:600}}>{scheduled.toLocaleDateString("en-US",{month:"short",day:"numeric"})} · {scheduled.toLocaleTimeString("en-US",{hour:"numeric",minute:"2-digit"})}</span></>}
          </div>
        {/* Per-platform summary — shown below the status pill whenever
            something useful happened per-platform: in flight (Posting),
            mixed terminal (Posted to N of M), or all-failed (Post Failed,
            so the agent sees which platforms actually fell over without
            opening the modal). Renders each platform's icon as a small
            rounded chip with a corner status badge (✓ posted / ✗ failed /
            ⟳ in-flight) — cleaner than text labels and instantly
            recognizable. Each chip has its own tooltip with the platform
            name + state for accessibility / hover detail. Hidden for the
            simple pre-publish states (Draft / Ready) and the all-success
            Posted case where the pill alone tells the story. */}
        {status==="publish_failed"&&cardPublishes.length>0&&(()=>{
          // Top-strip rendering. Visual grammar split between two surfaces:
          //   • Successful platforms — surfaced inline in the bottom meta
          //     row as uncolored glyphs ("Posted May 23 · IG · FB").
          //   • Failed / in-flight platforms — rendered here, below the
          //     status pill, as colored / gray tiles so the agent's eye
          //     is drawn to what still needs attention.
          // The split keeps the Posted state visually quiet (just one
          // meta line with small inline glyphs) while making failures
          // prominent enough to act on without competing with the brand-
          // colored strip.
          //
          // Failed tiles use a muted gray fill — the absence of color
          // reads as "this didn't go". The red Post Failed pill above
          // already carries the explicit failure signal, so we drop the
          // small red ✗ glyph that used to live under each tile. Cleaner.
          //
          // In-flight tiles keep brand color + a small purple pulsing dot
          // below so "still working" reads distinctly from "done failed".
          //
          // Ordering: canonical SOCIAL_PLATFORMS order
          // (Instagram → Facebook → TikTok) — same on every surface.
          const ORDER={instagram:0,facebook:1,tiktok:2};
          const failedOrInflight=cardPublishes
            .filter(p=>p.status==="failed"||isInflightPublishState(p.status))
            .sort((a,b)=>(ORDER[a.platform]??99)-(ORDER[b.platform]??99));
          if (failedOrInflight.length===0) return null;
          return (
            // Dot-separated row, centered under the badge (parent column
            // is alignItems:center). Multiple failed platforms read as
            // "IG · FB · TikTok", mirroring the bottom meta-row's
            // "Posted · IG · FB" grammar. This replaced a centered
            // column-per-platform strip with a reserved pulsing-dot slot:
            // a publish_failed card has NO in-flight rows (status only
            // resolves to publish_failed once everything is terminal), so
            // that slot was always empty here — dead layout. Drop shadow
            // keeps the glyphs legible over any photo background.
            // translateX(2px): OPTICAL centering nudge. The strip's bounding
            // box is already mathematically centered under the badge (verified
            // 0px offset), but the leftmost glyph is always Instagram — a
            // filled rounded SQUARE that carries more visual ink than the FB
            // circle / TikTok note to its right. That pulls the row's
            // perceived center-of-mass left, so a box-centered strip reads as
            // shifted left. +2px compensates so it LOOKS centered under the
            // badge. Tested across the 2- and 3-platform cases.
            <div style={{display:"inline-flex",alignItems:"center",gap:6,color:"#fff",transform:"translateX(2px)",filter:"drop-shadow(0 2px 5px rgba(0,0,0,.85))"}}>
              {failedOrInflight.map((p,i)=>{
                const platformName=p.platform==="instagram"?"Instagram":p.platform==="facebook"?"Facebook":p.platform==="tiktok"?"TikTok":p.platform;
                const inflight=isInflightPublishState(p.status);
                const stateLabel=p.status==="failed"?"Failed":inflight?"Posting":p.status;
                return (
                  <React.Fragment key={p.platform}>
                    {i>0&&<span aria-hidden style={{fontSize:10,lineHeight:1,opacity:.7,fontWeight:700}}>·</span>}
                    <span title={`${platformName} — ${stateLabel}`} style={{display:"inline-flex",alignItems:"center"}}>
                      <PlatformGlyph platform={p.platform} size={11}/>
                    </span>
                  </React.Fragment>
                );
              })}
            </div>
          );
        })()}
        </div>
        {/* Draft reminder — surfaces the agent's target date as a
            separate line below the banner. Not a yellow scheduled
            banner (those imply auto-publish, which drafts never do) —
            just text in the card's chrome color so it reads as
            information, not action. */}
        {status==="draft"&&post.scheduledAt&&(()=>{
          const d=new Date(post.scheduledAt);
          if(!Number.isFinite(d.getTime()))return null;
          const datePart=d.toLocaleDateString("en-US",{month:"short",day:"numeric"});
          // Only show time when the agent explicitly set one — saved
          // noon-default (12:00) is treated as "date-only" and hidden.
          const timePart=(d.getHours()===12&&d.getMinutes()===0)
            ?""
            :" · "+d.toLocaleTimeString("en-US",{hour:"numeric",minute:"2-digit"});
          return (
            // Text-only with dual text-shadow — mirrors the HD-video
            // tag treatment under the rendering badge. No background
            // chip / blur so it reads as part of the card's chrome,
            // not a competing pill against the SAVED DRAFT banner.
            <div style={{position:"absolute",top:38,left:12,fontSize:9.5,fontWeight:700,color:"rgba(255,255,255,.91)",letterSpacing:".5px",textTransform:"uppercase",textShadow:"0 1px 2px rgba(0,0,0,.9), 0 2px 8px rgba(0,0,0,.7)",whiteSpace:"nowrap",display:"inline-flex",alignItems:"center",gap:5}}>
              <span style={{opacity:.7}}>Reminder</span>
              <span>·</span>
              <span>{datePart}{timePart}</span>
            </div>
          );
        })()}
        <div style={{position:"absolute",bottom:10,left:12,right:12,color:"#fff"}}>
          {/* Address — caps at 2 lines and ellipsizes long ones (e.g.,
              dual-address listings like "2020 & 1995 Meadow Lane,
              Southampton, NY"). 12.5px gives the long addresses a bit
              more breathing room without shrinking comfortable ones. */}
          <div style={{fontSize:11.5,fontWeight:700,lineHeight:1.25,textShadow:"0 2px 6px rgba(0,0,0,.6)",display:"-webkit-box",WebkitLineClamp:2,WebkitBoxOrient:"vertical",overflow:"hidden"}}>{post.listingAddr}</div>
          {/* Date row — label + date adapt to the post's lifecycle state.
              The "more actionable" timestamp wins:
                published → firstPublishedAt (when it went live)
                scheduled → scheduledAt   (when it'll go live)
                failed    → updatedAt     (when the failure landed)
                else      → createdAt     (default — drafts / created / rendering / publishing)
              For published / partial states the row ALSO inlines the
              per-platform success icons (uncolored, dot-separated) so the
              agent sees "Posted May 23 · [IG] · [FB]" at a glance without
              opening the modal. Failed platforms appear separately under
              the red badge — see the strip above. */}
          {(()=>{
            const fmt=(d)=>new Date(d).toLocaleDateString("en-US",{month:"short",day:"numeric"});
            // partialSuccess = the card is red "Post Failed" BUT at least
            // one platform actually posted. In that case the meta row reads
            // as a SUCCESS line ("Posted May 15 · IG") for the platforms
            // that landed — the red badge + top strip already carry the
            // failure. Only a total failure (zero posted) reads "Failed".
            const partialSuccess=status==="publish_failed"&&cardPostedCount>0;
            let label="Created",ts=post.createdAt;
            if(status==="published"&&post.firstPublishedAt){label="Posted";ts=post.firstPublishedAt;}
            // Fan-out in progress (e.g. TikTok posting after IG already
            // landed): keep the ORIGINAL "Posted {firstPublishedAt}" date
            // rather than reverting to "Created {createdAt}". The post was
            // already posted; only an additional platform is in flight.
            else if(status==="publishing"&&post.firstPublishedAt){label="Posted";ts=post.firstPublishedAt;}
            else if(partialSuccess){label="Posted";ts=post.firstPublishedAt||post.updatedAt||post.createdAt;}
            else if(status==="scheduled"&&post.scheduledAt){label="Scheduled for";ts=post.scheduledAt;}
            else if(status==="failed"){label="Failed";ts=post.updatedAt||post.createdAt;}
            else if(status==="publish_failed"){label="Failed";ts=post.updatedAt||post.createdAt;}
            // Drafts: always "Saved {updatedAt}" — the reminder date
            // (when set) lives in its own line below the SAVED DRAFT
            // banner, so the meta row stays focused on the more
            // useful "when did I last save this" timestamp.
            else if(status==="draft"){label="Saved";ts=post.updatedAt||post.createdAt;}
            // Show the succeeded-platform glyphs inline for full success,
            // partial success (red badge but ≥1 posted), AND while a fan-out
            // is publishing (so the already-posted platforms stay visible
            // under the address — "Posted May 15 · IG" — while TikTok posts).
            const inlineIcons=(status==="published"||partialSuccess||status==="publishing")
              ?cardPublishes.filter(p=>p.status==="posted")
                .sort((a,b)=>{const O={instagram:0,facebook:1,tiktok:2};return (O[a.platform]??99)-(O[b.platform]??99);})
              :[];
            return (
              <div style={{fontSize:10.5,color:"rgba(255,255,255,.85)",marginTop:2,display:"inline-flex",alignItems:"center",gap:5,flexWrap:"wrap"}}>
                <span>{label} {fmt(ts)}</span>
                {inlineIcons.map(p=>(
                  <React.Fragment key={p.platform}>
                    <span style={{opacity:.5}}>·</span>
                    {/* Uncolored brand glyph in the existing text color so
                        the row reads as one continuous meta line, not as
                        a separate decoration. Filled variant (default)
                        keeps Instagram at the same optical weight as
                        natively-filled Facebook + TikTok — IG uses
                        evenodd fill so the camera lens reads as a hole
                        through the rounded square, matching the solid-
                        silhouette feel of the other two. */}
                    <span title={p.platform==="instagram"?"Instagram":p.platform==="facebook"?"Facebook":p.platform==="tiktok"?"TikTok":p.platform} style={{display:"inline-flex",alignItems:"center"}}>
                      <PlatformGlyph platform={p.platform} size={11}/>
                    </span>
                  </React.Fragment>
                ))}
              </div>
            );
          })()}
        </div>
      </div>
      {/* Bottom meta row — centered text, no icon. Format:
          "32s · 8 Photos · Medium". The duration + photo count make
          the post type self-evident so the icon was redundant.
          On hover, the row swaps to a contextual affordance set by the
          card's interactive button (Send for Ready, RotateCcw for
          Failed, Info for Support). The swap fires only on button
          hover — not card hover — so visual + interaction affordance
          stay aligned: only the clickable thing changes the footer.
          Instant swap (no transition) — color easing while text snaps
          looked off-rhythm, and a hover affordance should feel snappy
          rather than animated. */}
      {(()=>{
        // Gate each hint on the card's CURRENT status. The center button
        // sets hoverHint on mouseEnter and clears it on mouseLeave — but a
        // click can flip the card's status (e.g. Retry → "publishing"),
        // which unmounts the button before mouseLeave fires, stranding a
        // stale hint ("Retry Failed Post") in the footer. Gating by status
        // makes the stale hint vanish the instant the state changes,
        // regardless of whether mouseLeave ever ran.
        const isRetryHint=(status==="publish_failed"||status==="failed")&&(hoverHint==="Retry Failed Post"||hoverHint==="Retry Post · 2nd Attempt"||hoverHint==="Retry Failed Create"||hoverHint==="Retry Create · 2nd Attempt");
        const isSupportHint=(status==="publish_failed"||status==="failed")&&hoverHint==="Contact Support";
        const isReadyHint=status==="created"&&hoverHint==="Ready to Post →";
        const hintActive=isRetryHint||isSupportHint||isReadyHint;
        const color=isSupportHint?"#f59e0b":isRetryHint?"#ef4444":isReadyHint?"#f59e0b":"#94a3b8";
        return (
          <div style={{padding:"8px 12px",fontSize:10.5,textAlign:"center",
            color,
            fontWeight:hintActive?700:400,
            letterSpacing:hintActive?".3px":"normal"}}>
            {hintActive?hoverHint:postTypeSubtitle}
          </div>
        );
      })()}
      {/* Play icon — preview-only video playback. Moved from the
          center of the card (where it competed with the primary "open
          post" action) to a small icon in the top-right stack. Order:
          [PLAY] [DOWNLOAD] [TRASH] — preview, save, delete; reads left
          to right from "I want to see it" to "I want it gone".
          Tooltips use the app's custom <Tip> component (500ms delay,
          fades in/out, anchored above) so they read consistently with
          the rest of the CRM. */}
      {post.renderedVideoUrl&&(
        <div onClick={e=>{e.stopPropagation();onWatch&&onWatch(post);}} style={{position:"absolute",top:8,right:68,zIndex:5,width:24,height:24,borderRadius:12,background:"rgba(0,0,0,.55)",display:"flex",alignItems:"center",justifyContent:"center",cursor:"pointer",color:"rgba(255,255,255,.8)",transition:"background .15s"}} onMouseEnter={e=>{e.currentTarget.style.background="#5a52e0";e.currentTarget.style.color="#fff";}} onMouseLeave={e=>{e.currentTarget.style.background="rgba(0,0,0,.55)";e.currentTarget.style.color="rgba(255,255,255,.8)";}}>
          {/* Bumped 11→13→14 so the triangle's visual mass matches the
              Download/Trash glyphs (those fill more of their 24px
              viewBox; the play triangle only fills ~46% of its).
              No marginLeft offset — the +1 right-shift overcorrected
              for the triangle's centroid asymmetry and visually read
              as too far right inside the circle. Plain flex centering
              lands closer to the perceived optical center. */}
          <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
            <path d="M8 5l11 7-11 7V5z"/>
          </svg>
        </div>
      )}
      {/* Download icon — save the MP4 with a filename built from the
          listing address. */}
      {post.renderedVideoUrl&&(
        <a href={post.renderedVideoUrl} download={(post.listingAddr||"social-post").replace(/[^a-z0-9]+/gi,"-").toLowerCase()+".mp4"} onClick={e=>e.stopPropagation()} style={{position:"absolute",top:8,right:38,zIndex:5,width:24,height:24,borderRadius:12,background:"rgba(0,0,0,.55)",display:"flex",alignItems:"center",justifyContent:"center",cursor:"pointer",color:"rgba(255,255,255,.8)",transition:"background .15s",textDecoration:"none"}} onMouseEnter={e=>{e.currentTarget.style.background="#5a52e0";e.currentTarget.style.color="#fff";}} onMouseLeave={e=>{e.currentTarget.style.background="rgba(0,0,0,.55)";e.currentTarget.style.color="rgba(255,255,255,.8)";}}>
          <Ic name="Download" size={11} style={{marginTop:-1,marginLeft:-1}}/>
        </a>
      )}
      {/* Trash icon — routes to the parent's confirm-delete modal so
          every delete path goes through the standard ConfirmModal. */}
      <div onClick={e=>{e.stopPropagation();onDelete(post);}} style={{position:"absolute",top:8,right:8,zIndex:5,width:24,height:24,borderRadius:12,background:"rgba(0,0,0,.55)",display:"flex",alignItems:"center",justifyContent:"center",cursor:"pointer",color:"rgba(255,255,255,.8)",transition:"background .15s"}} onMouseEnter={e=>{e.currentTarget.style.background="rgba(220,38,38,.85)";e.currentTarget.style.color="#fff";}} onMouseLeave={e=>{e.currentTarget.style.background="rgba(0,0,0,.55)";e.currentTarget.style.color="rgba(255,255,255,.8)";}}>
        <Ic name="Trash" size={11} style={{marginTop:-1,marginLeft:-1}}/>
      </div>
      {/* Contact-support placeholder modal — fired when the failed-post
          retry escalation reaches its terminal "Contact Support" state
          (2+ manual retries on top of BullMQ's 5 auto-retries already
          failed). Real ticketing integration will replace this; for now
          it just acknowledges the escalation so the agent knows they're
          not on their own. Modal renders at the card root so its backdrop
          can cover the whole viewport without flex layout interference. */}
      {supportOpen&&(
        <div
          onClick={e=>{e.stopPropagation();setSupportOpen(false);}}
          style={{position:"fixed",inset:0,zIndex:2000,background:"rgba(15,23,32,.65)",backdropFilter:"blur(6px)",WebkitBackdropFilter:"blur(6px)",display:"flex",alignItems:"center",justifyContent:"center",padding:24}}>
          <div onClick={e=>e.stopPropagation()} style={{background:"#fff",borderRadius:14,maxWidth:440,padding:"22px 24px 18px",boxShadow:"0 30px 80px rgba(0,0,0,.45)",animation:"v-fade-in .2s ease-out"}}>
            <div style={{display:"flex",alignItems:"center",gap:10,marginBottom:10,color:"#f59e0b"}}>
              <Ic name="HelpCircle" size={20}/>
              <div style={{fontSize:15,fontWeight:700,color:"#0f172a"}}>Contact Support</div>
            </div>
            <div style={{fontSize:13,lineHeight:1.5,color:"#334155",marginBottom:18}}>
              This post hasn't been able to publish after multiple automatic and manual retries. Our support ticket system is coming soon — in the meantime please email <a href="mailto:support@gabrielstechnology.com" style={{color:"#5a52e0",textDecoration:"none",fontWeight:600}}>support@gabrielstechnology.com</a> and we'll dig into it directly.
            </div>
            <div style={{display:"flex",justifyContent:"flex-end"}}>
              <button onClick={()=>setSupportOpen(false)} style={{padding:"8px 18px",borderRadius:8,background:"#5a52e0",color:"#fff",border:"none",cursor:"pointer",fontSize:13,fontWeight:600}}>Got it</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ── Main page ──────────────────────────────────────────────────────
// ── Connected Accounts panel ────────────────────────────────────────
// Lives on the Social Marketing main page. Shows each social
// platform with its connection status (which agent account it's
// linked to, when relevant). v1 is UI scaffold only — the Connect
// buttons are disabled with a "Phase 2 — OAuth" label since
// actual OAuth flows need server-side handling. When the DB dev
// arrives, this component reads connection status from the agents
// table and the Connect buttons launch real OAuth flows per platform.
//
// Why it lives here (Social Marketing) and not in account settings:
// social-account connections are MARKETING infrastructure. Keeping
// them in the marketing surface gives the agent a clear "everything
// social-related lives here" mental model. Same pattern Buffer /
// Hootsuite use — accounts manager is in the same product as the
// post composer.
const SOCIAL_ACCOUNTS_KEY="velocity:social-accounts";
function loadSocialAccounts(){
  try{return JSON.parse(localStorage.getItem(SOCIAL_ACCOUNTS_KEY)||"{}");}
  catch{return{};}
}
function saveSocialAccountsToStorage(map){
  try{localStorage.setItem(SOCIAL_ACCOUNTS_KEY,JSON.stringify(map));}catch{}
  // Broadcast so any other social-account view in the DOM (e.g. the
  // compact hero chip strip + the full cards panel) re-reads at once.
  try{window.dispatchEvent(new CustomEvent("velocity:social-accounts-changed"));}catch{}
}
// Per-platform metadata — shared between the hero chip strip and the
// cards panel so brand colors / icons / sample handles stay aligned.
const SOCIAL_PLATFORMS=[
  {key:"instagram",label:"Instagram",color:"#E1306C",sample:"@sarah.realestate"},
  {key:"facebook", label:"Facebook", color:"#1877F2",sample:"Sarah Mitchell Real Estate"},
  {key:"tiktok",   label:"TikTok",   color:"#000",   sample:"@sarah.realestate"},
];
function PlatformGlyph({platform,size,outlined}){
  const s=size||18;
  // Filled variants are the default — used by the modal tile chips
  // where the icon sits on a colored background and a solid white shape
  // pops nicely. Outlined variants are opted into via the `outlined`
  // prop for inline meta-row use (e.g., "Posted May 23 · IG · FB · TT"
  // below the address), where stroke-only icons sit better beside text
  // and give all three platforms matching optical weight — Instagram's
  // mark IS inherently outlined, so making FB and TikTok outlined here
  // brings the trio into a consistent typographic family.
  if(outlined){
    if(platform==="instagram")return <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="2" y="2" width="20" height="20" rx="5"/><path d="M16 11.37A4 4 0 1112.63 8 4 4 0 0116 11.37z"/><line x1="17.5" y1="6.5" x2="17.51" y2="6.5"/></svg>;
    if(platform==="facebook") return <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z"/></svg>;
    return <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M9 12a4 4 0 1 0 4 4V4a5 5 0 0 0 5 5"/></svg>;
  }
  // Filled variants — solid silhouettes that read at any background.
  // Each path is now sized to fill roughly the same fraction of the
  // 24x24 viewBox so the three glyphs read at matching optical weight
  // when rendered at the same size attribute:
  //   • Instagram — outer rect expanded from 20x20 to 22x22 (1,1 → 23,23)
  //     so it doesn't look smaller than the natively-full FB circle;
  //     flash dot bumped to r=1.3 and repositioned to match the bigger
  //     square's corner.
  //   • Facebook  — natively fills the full 24x24 (circle inscribed).
  //   • TikTok    — scaled up via transform so the note shape occupies
  //     more of the viewBox (it was rendering a hair thinner than IG/FB
  //     at small sizes).
  // Instagram uses evenodd fill so the camera lens punches a hole
  // through the rounded square; a separate circle for the flash sits
  // on top so it stays solid even where the lens cutout shows through.
  // All three glyphs now fill the FULL 24x24 viewBox so they render
  // at identical optical size at any given `size` prop:
  //   • Instagram — rounded square expanded from 22x22 to 24x24 (path
  //     starts at edges); lens centered at (12,12) at r=4.5. Flash dot
  //     pulled to (19,5) to track the new corner.
  //   • Facebook  — natively fills 24x24 (circle inscribed) — no scale.
  //   • TikTok    — scaled 1.26x around center (was 1.16) so the music
  //     note shape reaches the same outer footprint as IG/FB.
  if(platform==="instagram")return <svg width={s} height={s} viewBox="0 0 24 24"><path fill="currentColor" fillRule="evenodd" clipRule="evenodd" d="M5 0h14a5 5 0 015 5v14a5 5 0 01-5 5H5a5 5 0 01-5-5V5a5 5 0 015-5zm7 16.5a4.5 4.5 0 100-9 4.5 4.5 0 000 9z"/><circle cx="19" cy="5" r="1.3" fill="currentColor"/></svg>;
  if(platform==="facebook") return <svg width={s} height={s} viewBox="0 0 24 24" fill="currentColor"><path d="M24 12.07C24 5.45 18.63.07 12 .07S0 5.45 0 12.07c0 5.99 4.39 10.95 10.13 11.85v-8.38H7.08v-3.47h3.05V9.43c0-3.01 1.79-4.67 4.53-4.67 1.31 0 2.69.23 2.69.23v2.95h-1.51c-1.49 0-1.96.93-1.96 1.87v2.25h3.33l-.53 3.47h-2.8v8.38C19.61 23.03 24 18.06 24 12.07z"/></svg>;
  // TikTok music-note path extends asymmetrically across the viewBox —
  // the note body sits right of center (path x ~5.8 to ~21, midpoint
  // ~13.4 vs viewBox center 12). Translating by 10 instead of 12 on
  // the recover step shifts the rendered glyph ~2 viewBox units left
  // (~1px at size=13) so it optically centers like IG and FB. (SVG
  // viewBox units don't equal screen pixels — at size=13, each viewBox
  // unit is ~0.54 actual pixels, so a single-unit translate is sub-pixel
  // and visually imperceptible.)
  return <svg width={s} height={s} viewBox="0 0 24 24" fill="currentColor"><g transform="translate(10 12) scale(1.26) translate(-12 -12)"><path d="M19.59 6.69a4.83 4.83 0 01-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 01-5.2 1.74 2.89 2.89 0 012.31-4.64 2.93 2.93 0 01.88.13V9.4a6.84 6.84 0 00-1-.05A6.33 6.33 0 005.8 20.1a6.34 6.34 0 0010.86-4.43V8.42a8.16 8.16 0 004.77 1.52v-3.4a4.85 4.85 0 01-1.84-.85z"/></g></svg>;
}
// Shared hook — both the hero chip strip and the cards panel read from
// the same source.
//
// Authority order (highest first):
//   1. API /social-accounts (source of truth, populated by OAuth callback)
//   2. localStorage cache  (for offline / API-down resilience + the
//      dev shift-click escape hatch)
//
// On mount we fetch from the API; on success the API result wins and
// also overwrites localStorage so the two stay aligned. If the API
// call fails we fall back to whatever's in localStorage.
function useSocialAccounts(){
  const[accounts,setAccounts]=useState(()=>loadSocialAccounts());
  useEffect(()=>{
    // Local-cache change events from other tabs / components.
    const onChange=()=>setAccounts(loadSocialAccounts());
    window.addEventListener("velocity:social-accounts-changed",onChange);
    return()=>window.removeEventListener("velocity:social-accounts-changed",onChange);
  },[]);
  // Refresh from the API on mount + whenever the page becomes visible
  // again (covers the OAuth redirect-back case where the agent was
  // away on facebook.com for a couple minutes).
  useEffect(()=>{
    let cancelled=false;
    const sync=async()=>{
      if(!window.vSocialApi||!window.vSocialApi.listAccounts)return;
      try{
        const res=await window.vSocialApi.listAccounts({});
        // Endpoint returns { data: [...] } or raw array depending on shape.
        const rows=Array.isArray(res)?res:(res&&Array.isArray(res.data)?res.data:[]);
        if(cancelled)return;
        const map={};
        for(const r of rows){
          if(r&&r.platform&&!r.disconnectedAt){
            map[r.platform]={
              handle:r.accountLabel||r.externalAccountId,
              connectedAt:r.connectedAt||new Date().toISOString(),
              accountId:r.id,
            };
          }
        }
        // Only overwrite when the API actually returned something — an
        // empty array could mean "no connections" OR "endpoint failed
        // silently and returned []". We accept "no connections" as
        // truth, so any successful response replaces localStorage.
        saveSocialAccountsToStorage(map);
      }catch(err){
        console.warn("[useSocialAccounts] API sync failed, using localStorage:",err?.message||err);
      }
    };
    sync();
    const onVis=()=>{if(document.visibilityState==="visible")sync();};
    // Explicit refresh trigger — the OAuth popup fires this on
    // success so the chip updates without a page reload.
    const onRefresh=()=>sync();
    document.addEventListener("visibilitychange",onVis);
    window.addEventListener("velocity:social-accounts-refresh",onRefresh);
    return()=>{
      cancelled=true;
      document.removeEventListener("visibilitychange",onVis);
      window.removeEventListener("velocity:social-accounts-refresh",onRefresh);
    };
  },[]);
  const connect=(key,handle)=>{
    const next={...loadSocialAccounts(),[key]:{handle,connectedAt:new Date().toISOString()}};
    saveSocialAccountsToStorage(next);
  };
  const disconnect=(key)=>{
    const next={...loadSocialAccounts()};delete next[key];
    saveSocialAccountsToStorage(next);
  };
  return{accounts,connect,disconnect};
}
// ── Hero platform chips ─────────────────────────────────────────────
// Compact icon-only strip that sits at the bottom of the purple hero.
// Goals:
//   - Always-visible status indicator: at a glance the agent sees
//     which of the 4 platforms they're publishing to.
//   - Reclaim hero real-estate from the wide right-side mock frames
//     — at narrower viewports the chips re-flow under the headline.
//   - Single click → real OAuth start. Shift-click is a dev escape
//     hatch that simulates a successful connection so the UI can be
//     demoed before Meta app creds are wired into .env.
// Connected chip → popover with handle + Disconnect.
function HeroPlatformChips(){
  const{accounts,connect,disconnect}=useSocialAccounts();
  const[openKey,setOpenKey]=useState(null);
  const[hoverKey,setHoverKey]=useState(null);
  // Close popover on outside click / escape so it behaves like every
  // other dropdown in the app.
  useEffect(()=>{
    if(!openKey)return;
    const onDoc=(e)=>{
      if(!e.target.closest||!e.target.closest("[data-hero-chip-pop]"))setOpenKey(null);
    };
    const onKey=(e)=>{if(e.key==="Escape")setOpenKey(null);};
    document.addEventListener("mousedown",onDoc);
    document.addEventListener("keydown",onKey);
    return()=>{document.removeEventListener("mousedown",onDoc);document.removeEventListener("keydown",onKey);};
  },[openKey]);
  const connectedCount=SOCIAL_PLATFORMS.filter(p=>accounts[p.key]).length;
  const handleChipClick=(p,e)=>{
    const acct=accounts[p.key];
    if(acct){setOpenKey(openKey===p.key?null:p.key);return;}
    // Shift-click → dev stub. Skips OAuth AND seeds a backend
    // social_accounts row so the /publish endpoint's DB lookup
    // succeeds and the publish flow can be smoke-tested end-to-end
    // against MockPublisher without real Meta credentials.
    if(e.shiftKey){mockConnect(p);return;}
    try{
      const returnTo=window.location.href;
      const url=window.vSocialApi&&window.vSocialApi.oauthStartUrl
        ?window.vSocialApi.oauthStartUrl(p.key,returnTo)
        :null;
      if(!url){mockConnect(p);return;}
      // Open OAuth in a popup so the CRM page doesn't unload. The
      // backend callback posts a message back via window.opener and
      // closes itself. Falls back to a full-page redirect if the
      // browser blocks the popup. Width/height tuned for the Meta
      // consent screens (multi-step Pages → Businesses → confirm).
      const w=600,h=720;
      const left=Math.max(0,Math.round(window.screenX+(window.outerWidth-w)/2));
      const top =Math.max(0,Math.round(window.screenY+(window.outerHeight-h)/2));
      const popup=window.open(url,"velocity-oauth",`popup=yes,width=${w},height=${h},left=${left},top=${top}`);
      if(!popup||popup.closed){
        // Popup blocker engaged — full-page redirect as fallback.
        window.location.href=url;
        return;
      }
      // Listen for the completion postMessage. Tear down once we
      // either get the message OR the popup closes (user cancelled).
      const onMessage=(ev)=>{
        if(!ev.data||ev.data.type!=="velocity:oauth-complete")return;
        cleanup();
        try{popup.close();}catch{/* ignore */}
        // Tell the hook to re-pull from the API so the chip updates
        // without needing a page reload.
        window.dispatchEvent(new CustomEvent("velocity:social-accounts-refresh"));
      };
      const pollClosed=setInterval(()=>{
        if(popup.closed){cleanup();window.dispatchEvent(new CustomEvent("velocity:social-accounts-refresh"));}
      },800);
      const cleanup=()=>{
        window.removeEventListener("message",onMessage);
        clearInterval(pollClosed);
      };
      window.addEventListener("message",onMessage);
    }catch{mockConnect(p);}
  };
  // Mock-connect helper — POSTs to /social-accounts with stub data so
  // the publish path's DB lookup finds a row. Token is unused (the
  // MockPublisher ignores it). Falls back to localStorage-only if the
  // API call fails so the UI still reflects "connected" state.
  const mockConnect=async(p)=>{
    const externalAccountId=`mock_${p.key}_${Date.now()}`;
    if(window.vSocialApi&&window.vSocialApi.upsertAccount){
      try{
        await window.vSocialApi.upsertAccount({
          platform:p.key,
          externalAccountId,
          accountLabel:p.sample,
          accessToken:"mock-token",
          scopes:["mock"],
          metadata:{mockConnected:true},
        });
      }catch(err){
        console.warn("[social] mock-connect API call failed:",err?.message||err);
      }
    }
    connect(p.key,p.sample);
  };
  // Disconnect — hits the API to soft-delete the social_account row
  // (which is the source of truth for the publish flow), then clears
  // the local cache. If the API call fails we still clear local cache
  // so the UI doesn't show a connected state we can't actually use.
  const handleDisconnect=async(key,acct)=>{
    const accountId=acct&&acct.accountId;
    if(accountId&&window.vSocialApi&&window.vSocialApi.disconnectAccount){
      try{
        await window.vSocialApi.disconnectAccount(accountId);
      }catch(err){
        console.warn("[social] disconnect API call failed:",err?.message||err);
      }
    }
    disconnect(key);
  };
  return (
    <div style={{position:"relative",display:"flex",flexDirection:"column",alignItems:"center",gap:14}}>
      {/* Section label — centered above the chips. Wording follows the
          rest of the app ("Accounts" is what the API + storage layer
          all call them). */}
      <div style={{fontSize:11,color:"rgba(255,255,255,.85)",fontWeight:700,letterSpacing:".6px",textTransform:"uppercase"}}>
        {connectedCount===0?"Connect Accounts":"Connected Accounts"}
      </div>
      <div style={{display:"flex",alignItems:"center",justifyContent:"center",gap:22,flexWrap:"wrap"}}>
      {SOCIAL_PLATFORMS.map(p=>{
        const acct=accounts[p.key];
        const connected=!!acct;
        const open=openKey===p.key;
        return (
          <div key={p.key} data-hero-chip-pop style={{position:"relative"}}>
            <button
              onClick={(e)=>handleChipClick(p,e)}
              aria-label={connected?`${p.label} — ${acct.handle}`:`Connect ${p.label}`}
              style={{
                position:"relative",
                width:56,height:56,borderRadius:"50%",
                // Connected: subtle gold tint + bold gold ring + soft
                //   gold glow. The chip itself IS the indicator — no
                //   separate dot.
                // Disconnected: translucent white, thin outline.
                background:connected?"rgba(244,189,88,.18)":"rgba(255,255,255,.14)",
                border:connected?"2px solid #f4bd58":"1px solid rgba(255,255,255,.45)",
                color:"#fff",
                display:"flex",alignItems:"center",justifyContent:"center",
                cursor:"pointer",padding:0,
                transition:"background .15s, transform .15s, box-shadow .15s, border-color .15s",
                boxShadow:connected?"0 4px 14px rgba(244,189,88,.35)":"0 2px 6px rgba(0,0,0,.14)",
              }}
              onMouseEnter={e=>{setHoverKey(p.key);e.currentTarget.style.transform="translateY(-2px)";e.currentTarget.style.background=connected?"rgba(244,189,88,.28)":"rgba(255,255,255,.24)";}}
              onMouseLeave={e=>{setHoverKey(k=>k===p.key?null:k);e.currentTarget.style.transform="";e.currentTarget.style.background=connected?"rgba(244,189,88,.18)":"rgba(255,255,255,.14)";}}
            >
              <PlatformGlyph platform={p.key} size={26}/>
            </button>
            {/* Hover label — plain text centered below the chip, no
                pill / background / motion. Reads as part of the hero
                rather than a floating tooltip. Mirrors the listing
                details page pattern where the action name just sits
                under the icon. Suppressed while the connected popover
                is open so the two don't visually fight. */}
            <div aria-hidden style={{
              position:"absolute",top:62,left:"50%",transform:"translateX(-50%)",
              pointerEvents:"none",zIndex:18,
              fontSize:11,fontWeight:600,letterSpacing:".3px",
              color:"rgba(255,255,255,.9)",whiteSpace:"nowrap",
              opacity:(hoverKey===p.key&&!open)?1:0,
              transition:"opacity .12s ease",
            }}>
              {p.label}
            </div>
            {open&&connected&&(
              <div style={{
                position:"absolute",bottom:64,left:"50%",transform:"translateX(-50%)",zIndex:20,
                background:"#fff",borderRadius:10,padding:"12px 14px",minWidth:220,
                boxShadow:"0 -8px 28px rgba(0,0,0,.22), 0 0 0 1px rgba(15,23,32,.08)",
                color:"#0f1720",
              }}>
                <div style={{fontSize:11,color:"#64748b",fontWeight:600,letterSpacing:".4px",textTransform:"uppercase",marginBottom:4}}>{p.label}</div>
                <div style={{fontSize:13,fontWeight:700,marginBottom:10,wordBreak:"break-word"}}>{acct.handle}</div>
                <button onClick={()=>{handleDisconnect(p.key,acct);setOpenKey(null);}} style={{background:"transparent",border:"1px solid #e2e8f0",color:"#64748b",padding:"6px 12px",borderRadius:6,fontSize:11,fontWeight:600,cursor:"pointer",width:"100%"}} onMouseEnter={e=>{e.currentTarget.style.borderColor="#ef4444";e.currentTarget.style.color="#ef4444";}} onMouseLeave={e=>{e.currentTarget.style.borderColor="#e2e8f0";e.currentTarget.style.color="#64748b";}}>Disconnect</button>
                {/* Caret pointing down at the chip — visual tie between
                    the popover and the chip it describes. */}
                <span aria-hidden style={{position:"absolute",bottom:-6,left:"50%",transform:"translateX(-50%) rotate(45deg)",width:12,height:12,background:"#fff",boxShadow:"0 0 0 1px rgba(15,23,32,.08)"}}/>
              </div>
            )}
          </div>
        );
      })}
      </div>
    </div>
  );
}
function ConnectedAccountsPanel({agent}){
  // accounts[platform] = { handle, connectedAt } or undefined
  // Use the shared hook so changes from the hero chip strip flow in
  // here (and vice versa) without a manual re-render dance.
  const{accounts,connect,disconnect}=useSocialAccounts();
  // Click Connect → kick off real OAuth (returns user back to this page
  // after consent). Shift-click is a dev escape hatch that just flips
  // the localStorage flag so the UI flow can be demoed before Meta app
  // creds are wired into .env. Same behavior as the hero chip strip.
  const handleConnect=(p,e)=>{
    // Shift-click → dev stub. Same end-to-end mock-connect flow as
    // the hero chip strip (seeds a backend social_accounts row so
    // /publish works against MockPublisher).
    if(e&&e.shiftKey){mockConnect(p);return;}
    try{
      const returnTo=window.location.href;
      const url=window.vSocialApi&&window.vSocialApi.oauthStartUrl
        ?window.vSocialApi.oauthStartUrl(p.key,returnTo)
        :null;
      if(url)window.location.href=url;
      else mockConnect(p);
    }catch{mockConnect(p);}
  };
  const mockConnect=async(p)=>{
    const externalAccountId=`mock_${p.key}_${Date.now()}`;
    if(window.vSocialApi&&window.vSocialApi.upsertAccount){
      try{
        await window.vSocialApi.upsertAccount({
          platform:p.key,
          externalAccountId,
          accountLabel:p.sample,
          accessToken:"mock-token",
          scopes:["mock"],
          metadata:{mockConnected:true},
        });
      }catch(err){
        console.warn("[social] mock-connect API call failed:",err?.message||err);
      }
    }
    connect(p.key,p.sample);
  };
  const connectedCount=SOCIAL_PLATFORMS.filter(p=>accounts[p.key]).length;
  return (
    <div style={{marginTop:32}}>
      <div style={{display:"flex",alignItems:"baseline",justifyContent:"space-between",marginBottom:14,gap:14,flexWrap:"wrap"}}>
        <h2 style={{fontSize:14,fontWeight:700,color:"#0f1720",margin:0,letterSpacing:".2px"}}>
          Connected accounts
          {connectedCount>0&&<span style={{color:"#64748b",fontWeight:500,marginLeft:6,fontSize:13}}>· {connectedCount} of {SOCIAL_PLATFORMS.length} connected</span>}
        </h2>
        <div style={{fontSize:11,color:connectedCount===0?"#f59e0b":"#64748b",fontWeight:connectedCount===0?600:400,display:"inline-flex",alignItems:"center",gap:5}}>
          {connectedCount===0?<><Ic name="AlertTriangle" size={12} style={{color:"#f59e0b"}}/> Connect at least one account to publish posts</>:<>Posts you create will publish to every connected platform.</>}
        </div>
      </div>
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fill, minmax(220px, 1fr))",gap:12}}>
        {SOCIAL_PLATFORMS.map(p=>{
          const acct=accounts[p.key];
          const connected=!!acct;
          return (
            <div key={p.key} style={{background:"#fff",border:"1px solid "+(connected?"#5a52e0":"#e2e8f0"),borderRadius:10,padding:"14px 16px",display:"flex",flexDirection:"column",gap:8,transition:"border-color .15s",boxShadow:connected?"0 2px 8px rgba(90,82,224,.08)":"0 1px 2px rgba(0,0,0,.03)"}}>
              <div style={{display:"flex",alignItems:"center",gap:10}}>
                <div style={{width:32,height:32,borderRadius:8,background:p.color,display:"flex",alignItems:"center",justifyContent:"center",color:"#fff",flexShrink:0}}>
                  <PlatformGlyph platform={p.key} size={18}/>
                </div>
                <div style={{flex:1,minWidth:0}}>
                  <div style={{fontSize:13,fontWeight:700,color:"#0f1720",lineHeight:1.2}}>{p.label}</div>
                  <div style={{fontSize:11,color:connected?"#0f1720":"#94a3b8",marginTop:2,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>
                    {connected?<><span style={{color:"#22c55e",fontWeight:700}}>✓</span> {acct.handle}</>:<span>Not connected</span>}
                  </div>
                </div>
              </div>
              {connected?(
                <button onClick={()=>disconnect(p.key)} style={{background:"transparent",border:"1px solid #e2e8f0",color:"#64748b",padding:"6px 10px",borderRadius:6,fontSize:11,fontWeight:600,cursor:"pointer",transition:"all .15s"}} onMouseEnter={e=>{e.currentTarget.style.borderColor="#ef4444";e.currentTarget.style.color="#ef4444";}} onMouseLeave={e=>{e.currentTarget.style.borderColor="#e2e8f0";e.currentTarget.style.color="#64748b";}}>Disconnect</button>
              ):(
                <button onClick={(e)=>handleConnect(p,e)} style={{background:"#5a52e0",border:"1px solid #5a52e0",color:"#fff",padding:"6px 10px",borderRadius:6,fontSize:11,fontWeight:700,cursor:"pointer",transition:"transform .15s, box-shadow .15s",boxShadow:"0 2px 8px rgba(90,82,224,.25)"}} onMouseEnter={e=>{e.currentTarget.style.transform="translateY(-1px)";e.currentTarget.style.boxShadow="0 4px 12px rgba(90,82,224,.4)";}} onMouseLeave={e=>{e.currentTarget.style.transform="";e.currentTarget.style.boxShadow="0 2px 8px rgba(90,82,224,.25)";}}>Connect</button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ── Post-published confetti burst ───────────────────────────────────
// Fires once when a post transitions Posting → Posted (parent post
// status moves to 'published' meaning all platforms terminal + at
// least one succeeded). Unlike PostCreatedSuccess this is NOT a
// full-screen modal — the burst originates from the specific card
// that just landed so the agent immediately knows which post the
// celebration is for, and spreads outward into the surrounding grid
// area so the moment feels generous instead of clipped.
//
// Anchoring: takes the postId, looks up the card via
// [data-post-card-id="..."], computes its center on screen, and
// fixes the burst to those coordinates. The layer covers the whole
// viewport (fixed inset:0) with pointer-events:none so it never
// blocks card interaction.
//
// Lifecycle: enter → show → exit → onClose. ~2.2s total — slightly
// longer than the Create burst because this is the bigger milestone
// (work actually shipped to the public).
function PostedConfettiBurst({postId,onClose}){
  const [origin,setOrigin]=React.useState(null);
  const [phase,setPhase]=React.useState("enter");
  React.useEffect(()=>{
    // Locate the card and snapshot its center. If the card isn't on
    // screen (filtered out, scrolled away) we just bail without
    // celebrating — the post.status update still drives the badge,
    // confetti is bonus polish.
    const el=document.querySelector(`[data-post-card-id="${postId}"]`);
    if(!el){onClose();return;}
    const r=el.getBoundingClientRect();
    setOrigin({x:r.left+r.width/2,y:r.top+r.height/2});
    requestAnimationFrame(()=>requestAnimationFrame(()=>setPhase("show")));
    const t1=setTimeout(()=>setPhase("exit"),1700);
    const t2=setTimeout(()=>onClose(),2200);
    return()=>{clearTimeout(t1);clearTimeout(t2);};
  },[postId,onClose]);

  // Same particle generation pattern as PostCreatedSuccess but tuned
  // for an outward radial burst (no upward bias — this is a card-
  // centered explosion, not an upward shower) and slightly bigger
  // pieces + longer travel since the burst has the full viewport
  // to play in instead of a 380px modal.
  const confetti=React.useMemo(()=>{
    const colors=["#5a52e0","#8b5cf6","#f4bd58","#34d399","#fb7185","#60a5fa","#f97316","#a78bfa","#ec4899","#22d3ee","#16a34a"];
    const arr=[];
    for(let i=0;i<60;i++){
      const angle=Math.random()*Math.PI*2;
      const distance=180+Math.random()*320;
      arr.push({
        dx:Math.cos(angle)*distance,
        dy:Math.sin(angle)*distance+40+Math.random()*80,  // mild gravity
        rotate:(Math.random()-0.5)*1080,
        color:colors[i%colors.length],
        size:8+Math.random()*8,
        delay:Math.random()*140,
        duration:1100+Math.random()*700,
        shape:i%4===0?"circle":i%4===1?"rect":i%4===2?"rect-wide":"rect-tall",
      });
    }
    return arr;
  },[]);

  if(!origin)return null;
  return (
    <div aria-hidden style={{
      position:"fixed",inset:0,zIndex:3000,
      pointerEvents:"none",overflow:"visible",
    }}>
      {confetti.map((p,i)=>(
        <div key={i} style={{
          position:"absolute",
          top:origin.y,left:origin.x,
          width:p.shape==="rect-wide"?p.size*1.6:p.shape==="rect-tall"?p.size*.5:p.size,
          height:p.shape==="rect-wide"?p.size*.45:p.shape==="rect-tall"?p.size*1.6:p.size,
          marginLeft:-(p.shape==="rect-wide"?p.size*0.8:p.shape==="rect-tall"?p.size*0.25:p.size*0.5),
          marginTop:-(p.shape==="rect-wide"?p.size*0.225:p.shape==="rect-tall"?p.size*0.8:p.size*0.5),
          background:p.color,
          borderRadius:p.shape==="circle"?"50%":2,
          boxShadow:"0 1px 3px rgba(0,0,0,.25)",
          transform:phase==="show"||phase==="exit"
            ?`translate(${p.dx}px, ${p.dy}px) rotate(${p.rotate}deg)`
            :"translate(0, 0) rotate(0deg)",
          opacity:phase==="show"?1:phase==="exit"?0:0,
          transition:`transform ${p.duration}ms cubic-bezier(.14,.65,.35,1) ${p.delay}ms, opacity .6s ease ${Math.max(0,p.duration-400+p.delay)}ms`,
          willChange:"transform,opacity",
        }}/>
      ))}
    </div>
  );
}

// ── Post-created success overlay ────────────────────────────────────
// Full-screen celebration shown for ~1.6s right after the agent clicks
// CREATE in the composer. Three goals:
//   1. Make "yes, your post was created" unmissable — the composer
//      closes fast and the existing snap-to-card flight animation,
//      while elegant, was too subtle (users reported "I clicked but
//      nothing happened").
//   2. Set expectations for what happens next — video posts kick off
//      an async Shotstack render, so the copy tells the agent the
//      video will appear in Recent posts shortly.
//   3. Feel polished. Confetti + a satisfying check-draw + a soft pulse
//      ring around the badge sells the moment.
// Phase machine: enter (mounted, invisible) → show (animations run,
// visible 1.4s) → exit (fades out 400ms) → onClose unmounts.
function PostCreatedSuccess({post,onClose}){
  const[phase,setPhase]=React.useState("enter");
  React.useEffect(()=>{
    // Kick "show" on the next frame so the entrance transition actually
    // animates (CSS won't transition between two same-frame style sets).
    requestAnimationFrame(()=>requestAnimationFrame(()=>setPhase("show")));
    const t1=setTimeout(()=>setPhase("exit"),1500);
    const t2=setTimeout(()=>onClose(),1900);
    return()=>{clearTimeout(t1);clearTimeout(t2);};
  },[onClose]);

  // Headline + subtext keyed off the post payload. We tailor by:
  //   - schedule state (future → "scheduled", else "created")
  //   - post type (video gets a "rendering" hint so the agent knows
  //     why the play button isn't there yet on the new card)
  const scheduled=post.scheduledAt?new Date(post.scheduledAt):null;
  const isFuture=scheduled&&scheduled.getTime()>Date.now();
  const title=isFuture?"Post scheduled!":"Post created!";
  const subMsg=isFuture
    ?`Goes live ${scheduled.toLocaleDateString("en-US",{month:"short",day:"numeric"})} at ${scheduled.toLocaleTimeString("en-US",{hour:"numeric",minute:"2-digit"})}`
    :post.postType==="video"
      ?"Rendering your video — it'll appear in Recent posts the moment it's ready."
      :post.postType==="carousel"
        ?"Saved to your history. Ready to publish whenever you are."
        :"Saved to your history. Ready to publish whenever you are.";

  // Confetti: 44 pieces with deterministic-per-mount randomness. Burst
  // origin is the center of the checkmark badge (top:84, left:50%);
  // each piece has an outward angle biased UP and to the SIDES with a
  // positive Y component baked in so gravity reads naturally. Shapes
  // alternate between circle / square / wide-rect / tall-rect for the
  // "real confetti" texture that pure squares can't achieve.
  const confetti=React.useMemo(()=>{
    const colors=["#5a52e0","#8b5cf6","#f4bd58","#34d399","#fb7185","#60a5fa","#f97316","#a78bfa","#ec4899","#22d3ee"];
    const arr=[];
    for(let i=0;i<44;i++){
      const angle=-Math.PI/2+(Math.random()-0.5)*Math.PI*1.5;
      const distance=140+Math.random()*240;
      arr.push({
        dx:Math.cos(angle)*distance,
        // +60..160 gravity offset so the cloud sags downward as it
        // expands — looks "thrown into the air" rather than "exploding
        // in zero-g". Without this the burst feels mechanical.
        dy:Math.sin(angle)*distance+60+Math.random()*100,
        rotate:(Math.random()-0.5)*900,
        color:colors[i%colors.length],
        size:7+Math.random()*7,
        delay:Math.random()*120,
        duration:950+Math.random()*600,
        shape:i%4===0?"circle":i%4===1?"rect":i%4===2?"rect-wide":"rect-tall",
      });
    }
    return arr;
  },[]);

  return (
    <div role="status" aria-live="polite" style={{
      position:"fixed",inset:0,zIndex:3000,
      display:"flex",alignItems:"center",justifyContent:"center",
      background:phase==="exit"?"rgba(15,23,32,0)":"rgba(15,23,32,.55)",
      backdropFilter:phase==="exit"?"blur(0px)":"blur(8px)",
      WebkitBackdropFilter:phase==="exit"?"blur(0px)":"blur(8px)",
      transition:"background .35s ease, backdrop-filter .35s ease",
      pointerEvents:phase==="exit"?"none":"auto",
    }}>
      <div style={{
        position:"relative",
        background:"#fff",
        borderRadius:22,
        padding:"42px 56px 36px",
        boxShadow:"0 30px 80px rgba(0,0,0,.45), 0 0 0 1px rgba(90,82,224,.18)",
        textAlign:"center",
        transform:phase==="enter"?"scale(.7) translateY(20px)":phase==="exit"?"scale(.94) translateY(-8px)":"scale(1) translateY(0)",
        opacity:phase==="enter"?0:phase==="exit"?0:1,
        transition:"transform .5s cubic-bezier(.16,1.2,.3,1), opacity .35s ease",
        minWidth:380,maxWidth:440,
      }}>
        {/* Confetti layer. Each piece transitions from (0,0) at center
            to (dx,dy) with rotation; opacity fades out at the tail end
            of the transit so pieces don't snap-disappear. Pointer-events
            off so they never block backdrop clicks. */}
        <div aria-hidden style={{position:"absolute",inset:0,pointerEvents:"none",overflow:"visible"}}>
          {confetti.map((p,i)=>(
            <div key={i} style={{
              position:"absolute",
              top:84,left:"50%",
              width:p.shape==="rect-wide"?p.size*1.6:p.shape==="rect-tall"?p.size*.5:p.size,
              height:p.shape==="rect-wide"?p.size*.45:p.shape==="rect-tall"?p.size*1.6:p.size,
              marginLeft:-(p.shape==="rect-wide"?p.size*0.8:p.shape==="rect-tall"?p.size*0.25:p.size*0.5),
              marginTop:-(p.shape==="rect-wide"?p.size*0.225:p.shape==="rect-tall"?p.size*0.8:p.size*0.5),
              background:p.color,
              borderRadius:p.shape==="circle"?"50%":2,
              boxShadow:"0 1px 3px rgba(0,0,0,.18)",
              transform:phase==="show"||phase==="exit"
                ?`translate(${p.dx}px, ${p.dy}px) rotate(${p.rotate}deg)`
                :"translate(0, 0) rotate(0deg)",
              opacity:phase==="show"?1:phase==="exit"?0:0,
              transition:`transform ${p.duration}ms cubic-bezier(.14,.65,.35,1) ${p.delay}ms, opacity .5s ease ${Math.max(0,p.duration-300+p.delay)}ms`,
              willChange:"transform,opacity",
            }}/>
          ))}
        </div>

        {/* Checkmark badge — purple gradient circle with stroke-drawn
            tick + an expanding ring pulse for extra "ta-da". Stays on
            top of confetti (zIndex:2) so the visual focal point is
            clear: the burst radiates FROM this badge. */}
        <div style={{
          width:96,height:96,margin:"0 auto 20px",
          borderRadius:"50%",
          background:"linear-gradient(135deg, #5a52e0, #8b5cf6)",
          display:"flex",alignItems:"center",justifyContent:"center",
          boxShadow:"0 14px 30px rgba(90,82,224,.5), 0 0 0 10px rgba(90,82,224,.10)",
          transform:phase==="show"||phase==="exit"?"scale(1)":"scale(.4)",
          opacity:phase==="show"||phase==="exit"?1:0,
          transition:"transform .55s cubic-bezier(.16,1.4,.3,1) .1s, opacity .35s ease .1s",
          position:"relative",zIndex:2,
        }}>
          {/* Pulse ring — expands outward and fades. Triggers once on
              show; the .35s delay matches the badge scale-in so the
              ring reads as "ka-CHUNK" after the badge lands. */}
          <div style={{
            position:"absolute",inset:-10,borderRadius:"50%",
            border:"2px solid rgba(90,82,224,.5)",
            transform:phase==="show"||phase==="exit"?"scale(1.5)":"scale(1)",
            opacity:phase==="show"||phase==="exit"?0:.8,
            transition:"transform 1.2s ease-out .35s, opacity 1.2s ease-out .35s",
          }}/>
          {/* Animated stroke-draw check. The path is 44px long
              (approximate), so stroke-dasharray:44 + offset:44 hides
              it; transitioning offset to 0 draws it. */}
          <svg width="50" height="50" viewBox="0 0 50 50" fill="none" style={{position:"relative",zIndex:2}}>
            <path d="M12 25 L22 35 L38 16"
              stroke="#fff" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round"
              strokeDasharray="44"
              strokeDashoffset={phase==="show"||phase==="exit"?0:44}
              style={{transition:"stroke-dashoffset .55s cubic-bezier(.4,0,.2,1) .35s"}}
            />
          </svg>
        </div>

        <h2 style={{
          fontSize:26,fontWeight:800,color:"#0f1720",
          margin:0,marginBottom:8,
          letterSpacing:"-.01em",
        }}>{title}</h2>
        <p style={{
          fontSize:13.5,color:"#475569",
          margin:0,lineHeight:1.5,
        }}>{subMsg}</p>
      </div>
    </div>
  );
}

// Shared button style helper for PostDetailPanel actions. Three
// variants (primary purple / secondary white / danger outlined red),
// plus a disabled state used while the video render is in flight so
// Download/Copy-link gray out instead of being hidden — agents see
// what'll be available once the render finishes.
function detailBtnStyle(variant,disabled){
  const base={
    padding:"10px 14px",
    borderRadius:8,
    fontSize:12,
    fontWeight:700,
    cursor:disabled?"not-allowed":"pointer",
    display:"inline-flex",
    alignItems:"center",
    justifyContent:"center",
    gap:7,
    letterSpacing:".3px",
    transition:"transform .15s, background .15s, box-shadow .15s, border-color .15s",
    opacity:disabled?.45:1,
  };
  if(variant==="primary"){
    return{...base,background:"#5a52e0",color:"#fff",border:"1px solid #5a52e0",boxShadow:"0 2px 8px rgba(90,82,224,.3)"};
  }
  if(variant==="danger"){
    return{...base,background:"#fff",color:"#ef4444",border:"1px solid #fecaca"};
  }
  return{...base,background:"#fff",color:"#334155",border:"1px solid #e2e8f0"};
}

// ── Post detail panel ──────────────────────────────────────────────
// Opens when the agent clicks a Recent post card. Matches the Buffer /
// Later / Loomly pattern: card click = preview + metadata + actions,
// composer only opens from the explicit "Edit" button. This split
// keeps the dashboard glanceable — the agent can browse posts, watch
// renders, copy links, and duplicate without descending into the
// heavyweight editor.
//
// Layout: 2-column.
//   • Left  — preview. Video player (autoplays) once rendered, photo
//             card with rendering hint otherwise.
//   • Right — status pill, meta rows (length, created, render state),
//             platform chips, caption excerpt, action grid.
//
// Action grid (2 columns):
//   Edit · Duplicate
//   Download · Copy link    ← video posts only, gated on renderedVideoUrl
//   Reschedule · Delete
function PostDetailPanel({post,listings,onClose,onEdit,onDuplicate,onDelete,onReschedule,setToast}){
  const[mounted,setMounted]=React.useState(false);
  React.useEffect(()=>{
    requestAnimationFrame(()=>setMounted(true));
  },[]);
  React.useEffect(()=>{
    const h=(e)=>{if(e.key==="Escape")onClose();};
    window.addEventListener("keydown",h);
    return()=>window.removeEventListener("keydown",h);
  },[onClose]);

  const scheduled=post.scheduledAt?new Date(post.scheduledAt):null;
  const isFuture=scheduled&&scheduled.getTime()>Date.now();
  const _isVideoLocal=post.postType==="video";
  const _hasVideoLocal=!!post.renderedVideoUrl;
  // Status priority mirrors the card's logic so the detail modal banner
  // never disagrees with what the card showed. A post with a rendered
  // video (or a non-video post that exists at all) sits at "Created"
  // unless explicitly scheduled or published — the old logic showed
  // "Draft" for every non-published / non-scheduled post regardless
  // of render state, which read wrong on freshly-rendered Created posts.
  // NOTE: status is recomputed below after publishRows is set up so we
  // can also flip to POSTING / POSTED based on the live polled state
  // (not just the lagging post.status field).
  const _isReadyLocal=(!_isVideoLocal||_hasVideoLocal)&&post.status!=="published"&&(!scheduled||isFuture);
  const _baseStatus=post.status==="published"?"published"
    :_isReadyLocal&&(!scheduled)?"created"
    :!scheduled?"draft"
    :isFuture?"scheduled":"pastdue";
  const STATUS_TOKENS={
    draft:    {bg:"#f1f5f9",color:"#334155",border:"#cbd5e1",label:"Draft",icon:"Edit"},
    created:  {bg:"rgba(244,189,88,.20)",color:"#92400e",border:"#f4bd58",label:"Created",icon:"Send"},
    scheduled:{bg:"#fef3c7",color:"#92400e",border:"#fcd34d",label:"Scheduled",icon:"Calendar"},
    pastdue:  {bg:"#fee2e2",color:"#991b1b",border:"#fca5a5",label:"Past due",icon:"AlertTriangle"},
    publishing:{bg:"#ede9fe",color:"#5b21b6",border:"#c4b5fd",label:"Posting",icon:"Send"},
    published:{bg:"#dcfce7",color:"#166534",border:"#86efac",label:"Posted",icon:"CheckCircle"},
  };
  // `status` and `tok` get re-derived AFTER publishRows is available
  // (below) so we can fold in live POSTING / POSTED signals. The
  // _baseStatus above is the fallback used only until publishRows
  // arrive from the polling effect.
  let status=_baseStatus;
  let tok=STATUS_TOKENS[status];

  const isVideo=_isVideoLocal;
  const hasVideo=_hasVideoLocal;
  // isPublished gates actions that don't make sense once the post is
  // live: Schedule (you can't re-schedule a published post), Edit
  // (platforms don't support editing the actual video). Caption-only
  // edits are a Phase 2 feature.
  const isPublished=post.status==="published";
  const createdMsAgo=Date.now()-new Date(post.createdAt||0).getTime();

  // ── Inline-edit state for pre-publish posts ─────────────────────────
  // The detail modal lets agents tweak the three fields that DON'T
  // require a re-render — caption text, target platforms, scheduled
  // date. Each lives in local state, gets PATCHed to /social-posts/:id
  // on save, and triggers a parent refresh so the card grid reflects
  // the change. For published posts these stay read-only.
  const{accounts:detailConnectedAccounts}=useSocialAccounts();
  const isDetailPlatformConnected=(key)=>!!detailConnectedAccounts[key];
  // Local mirrors so optimistic updates feel instant. Refreshed when
  // the underlying post prop changes (e.g., parent re-fetch landed a
  // new copy).
  const[localPlatforms,setLocalPlatforms]=React.useState(()=>Array.isArray(post.platforms)?post.platforms:[]);
  const[localCaption,setLocalCaption]=React.useState(()=>post.caption||"");
  const[captionEditing,setCaptionEditing]=React.useState(false);
  // Reset ONLY when the agent opens a different post — keying on
  // post.id, not on post.caption / post.platforms. The earlier
  // dependency-on-field version fought our own optimistic update:
  // after PATCH, the parent refresh briefly re-rendered with the
  // stale post prop, and the effect reset localCaption back to the
  // OLD value, wiping the agent's edit. Locking the effect to id
  // changes only means localState always wins for the active post.
  React.useEffect(()=>{
    setLocalPlatforms(Array.isArray(post.platforms)?post.platforms:[]);
    setLocalCaption(post.caption||"");
    setCaptionEditing(false);
  },[post.id]);
  // PATCH helper — single source of truth so all three edit flows
  // share error handling + the parent-refresh ping. Logs but doesn't
  // toast on failure (the optimistic UI already showed the change;
  // a quiet log keeps the agent focused on their work).
  const patchDetailPost=React.useCallback(async(patch)=>{
    if(!window.vSocialApi||!window.vSocialApi.updatePost||!post.id)return;
    try{
      await window.vSocialApi.updatePost(post.id,patch);
      // Tell the parent grid to re-fetch so the change lands there too.
      try{window.dispatchEvent(new CustomEvent("velocity:social-render-complete",{detail:{postId:post.id}}));}catch{}
    }catch(e){
      console.warn("[social] detail panel PATCH failed:",e?.message||e);
    }
  },[post.id]);

  // Real BullMQ progress for the detail panel's render indicator.
  // Same polling pattern as RecentPostCard. Tracks BOTH progress
  // (0-100) and job state ('active' / 'waiting' / etc.) so the
  // "is rendering" decision below works even for re-renders on
  // old posts (where createdAt alone would say "not rendering").
  // NOTE: state hooks MUST be declared before isRendering reads them.
  const[detailProgress,setDetailProgress]=React.useState(null);
  const[detailRenderState,setDetailRenderState]=React.useState(null);

  // Same 3-minute window the card uses — newer = expect render in
  // progress; older without a URL = render failed / never started.
  // Same dual signal as the card: active BullMQ job OR recent creation.
  // Lets re-renders on old posts show the rendering UI in the panel.
  const _hasActiveJob=detailRenderState==="active"||detailRenderState==="waiting";
  const _recentlyCreated=createdMsAgo<3*60*1000;
  // Same authoritative-job-wins logic as the card: BullMQ active
  // job means we ARE rendering, even on a draft (CREATE was just
  // clicked). Recency heuristic still doesn't fire on drafts.
  const _isDraft=post.status==="draft";
  const isRendering=isVideo&&!hasVideo&&(_hasActiveJob||(!_isDraft&&_recentlyCreated));
  // Same "play once, then stop with a replay button" behavior the
  // watch modal uses. The detail panel video was inheriting the
  // browser's loop/replay defaults; agents reported playback
  // repeating. Now plays once, then shows poster + replay overlay.
  const detailVideoRef=React.useRef(null);
  const[detailEnded,setDetailEnded]=React.useState(false);
  // Initial idle state — agent hasn't clicked play yet. We render our
  // own poster + play overlay (same look as replay) to hide Chrome's
  // native "black circle" idle indicator that draws on top of <video
  // controls> even with preload="none".
  const[detailStarted,setDetailStarted]=React.useState(false);
  // Which platform's analytics + permalink to surface in the stats
  // strip. Single-platform posts: this is fixed to the one platform.
  // Multi-platform: clicking a tile selects it. Default = first
  // platform on the post (Instagram in the typical IG-first setup).
  const[selectedPlatform,setSelectedPlatform]=React.useState(null);
  // Fan-out queue — the set of NOT-yet-posted (idle) platforms the agent
  // has clicked to queue for posting from the Posted modal. Default empty:
  // opening a live post is a "view stats" action, so we never pre-select
  // platforms the agent may have deliberately skipped (or connected after
  // the original post). Clicking an idle tile toggles it in/out; clicking
  // a POSTED tile clears this queue and shows that platform's stats.
  const[selectedToPost,setSelectedToPost]=React.useState(()=>new Set());
  // Optimistic "just fired" set — platforms the agent just clicked POST
  // for. The publish-status poll takes a beat to create the rows, so we
  // show the Posting dots for these immediately (rather than flashing the
  // active platform's stats or an idle CTA in the gap). Each platform is
  // dropped from this set the moment its real publish row appears (any
  // non-idle state) — see the clearing effect below.
  const[firingPlatforms,setFiringPlatforms]=React.useState(()=>new Set());

  // ── Column-width + height mirroring ─────────────────────────────────
  // The black wrapper (video + 24px equal padding on all 4 sides) is
  // the visual anchor. We measure its natural size and apply it as
  // BOTH the column width (so column B matches column A) AND the
  // column height (so the modal body shrinks to the wrapper's height
  // exactly — no gray space above/below the black). Column B's cards
  // overflow internally and scroll if they exceed the wrapper height.
  //
  // CSS alone can't do this: the wrapper's height depends on the video
  // (height-driven for 9:16, but width-driven if the viewport is
  // narrow), so we measure and apply.
  const detailColARef=React.useRef(null);
  const detailWrapperRef=React.useRef(null);
  const[detailColAWidth,setDetailColAWidth]=React.useState(null);
  const[detailWrapperHeight,setDetailWrapperHeight]=React.useState(null);
  React.useEffect(()=>{
    const colA=detailColARef.current;
    const wrap=detailWrapperRef.current;
    if(typeof ResizeObserver==="undefined")return;
    const update=()=>{
      if(colA)setDetailColAWidth(colA.offsetWidth);
      if(wrap)setDetailWrapperHeight(wrap.offsetHeight);
    };
    update();
    const ro=new ResizeObserver(update);
    if(colA)ro.observe(colA);
    if(wrap)ro.observe(wrap);
    return()=>ro.disconnect();
  },[]);
  // Analytics — opened from the Analytics footer button when the post is
  // published. Renders as a DARK panel that slides up from the bottom to
  // cover this modal (PostAnalyticsPanel, nested inside the modal box).
  // Two-flag animation: `analyticsMounted` controls presence, `analyticsSlid`
  // drives the translateY transition. Open = mount, then next-frame slide
  // up. Close = slide down, then unmount after the transition so the panel
  // animates out instead of vanishing.
  const ANALYTICS_SLIDE_MS=600;
  const[analyticsMounted,setAnalyticsMounted]=React.useState(false);
  const[analyticsSlid,setAnalyticsSlid]=React.useState(false);
  // The analytics drawer slides up from — and stops just above — the
  // footer action bar, which stays visible. footerRef lets us measure the
  // bar's height so the drawer's `bottom` lands exactly on its top edge.
  const footerRef=React.useRef(null);
  const[analyticsBottom,setAnalyticsBottom]=React.useState(62);
  const openAnalytics=()=>{
    if(footerRef.current)setAnalyticsBottom(footerRef.current.offsetHeight);
    setAnalyticsMounted(true);
    // rAF (×2 for safety) so the browser paints the translateY(100%)
    // start frame before we flip to 0 — otherwise it jumps with no slide.
    requestAnimationFrame(()=>requestAnimationFrame(()=>setAnalyticsSlid(true)));
  };
  const closeAnalytics=()=>{
    setAnalyticsSlid(false);
    setTimeout(()=>setAnalyticsMounted(false),ANALYTICS_SLIDE_MS);
  };
  const handleDetailStart=()=>{
    const v=detailVideoRef.current;
    if(!v)return;
    setDetailStarted(true);
    setDetailEnded(false);
    try{v.play();}catch{/* ignore */}
  };
  const handleDetailVideoEnded=()=>{
    const v=detailVideoRef.current;
    if(!v)return;
    // CRITICAL: do NOT call v.load() — combined with the `autoPlay`
    // attribute, load() resets the element and the browser's
    // autoplay heuristic immediately restarts playback. That was
    // the source of the "keeps looping" bug. The poster overlay
    // below (rendered when detailEnded === true) covers the
    // frozen last frame so the agent sees the listing photo +
    // replay button, not a paused video.
    try{v.pause();v.currentTime=0;}catch{/* ignore */}
    setDetailEnded(true);
  };
  const handleDetailReplay=()=>{
    const v=detailVideoRef.current;
    if(!v)return;
    setDetailEnded(false);
    try{v.currentTime=0;v.play();}catch{/* ignore */}
  };
  // Poll for ANY video post without a rendered URL (not gated by
  // isRendering — that would need state from the poll to be true,
  // chicken-and-egg). The polled state value is what isRendering
  // uses to decide whether to SHOW the spinner UI.
  const _panelNeedsRender=isVideo&&!hasVideo;
  React.useEffect(()=>{
    if(!_panelNeedsRender||!window.vSocialApi?.getRenderProgress)return;
    let cancelled=false;
    const poll=async()=>{
      try{
        const r=await window.vSocialApi.getRenderProgress(post.id);
        if(!cancelled&&r){
          if(typeof r.progress==="number")setDetailProgress(r.progress);
          if(typeof r.state==="string")setDetailRenderState(r.state);
        }
      }catch{/* ignore */}
    };
    poll();
    const t=setInterval(poll,2500);
    return()=>{cancelled=true;clearInterval(t);};
  },[_panelNeedsRender,post.id]);
  // "Stale" = video post with no URL that's past the rendering window.
  // Could mean: render failed silently, agent killed it before it
  // finished, or the post predates the render pipeline. Either way we
  // offer a Retry render button so the agent can recover without
  // having to delete + re-create.
  const isStale=isVideo&&!hasVideo&&!_isDraft&&!isRendering;
  const[retrying,setRetrying]=React.useState(false);
  const handleRetryRender=async()=>{
    if(!window.vSocialApi)return;
    setRetrying(true);
    try{
      await window.vSocialApi.renderPost(post.id);
      setToast&&setToast("Render restarted — checking back in a few seconds…","");
    }catch(e){
      setToast&&setToast("Couldn't start render: "+(e?.message||"unknown error"),"");
      setRetrying(false);
    }
    // Leave `retrying` true so the button stays in its loading state
    // until the parent re-fetches and re-mounts us with fresh data
    // (the polling loop in SocialMarketingPage handles that within 6s).
  };

  // What platforms to render tiles for, by lifecycle state:
  //   • Pre-publish (draft / created / scheduled) — show ALL THREE
  //     platforms so the agent can toggle destinations on/off. Tiles
  //     for unconnected platforms render dim with a "Not Connected"
  //     tooltip (same pattern as the composer). The tile's selected
  //     state is driven by localPlatforms (the editable mirror).
  //   • Published — show only the platforms the post actually went
  //     to (platformsRaw from the saved post). Tiles become stats-
  //     view selectors at that point, not toggles.
  const platformsRaw=Array.isArray(post.platforms)?post.platforms:[];
  const ALL_PLATFORMS=["instagram","facebook","tiktok"];
  // For published posts the platform strip becomes a "where this post
  // lives" + "where to send it next" surface. We show ALL platforms the
  // agent has connected, regardless of whether THIS post has been sent
  // to them yet. Tiles for not-yet-posted platforms read as dim with a
  // "Post to [Platform]" CTA in the stats area when selected. Tiles
  // for posted platforms show real stats. Disconnected platforms are
  // omitted — connection is managed on the landing-page strip, not
  // buried in a post modal. For pre-publish posts we keep the existing
  // toggle UI showing all 3 (the toggle handles disconnected → dim
  // un-clickable + "Not Connected" tooltip).
  const platforms=isPublished
    ?ALL_PLATFORMS.filter(p=>isDetailPlatformConnected(p))
    :ALL_PLATFORMS;
  const PLATFORM_LABELS={instagram:"Instagram",facebook:"Facebook",tiktok:"TikTok"};
  const PLATFORM_COLORS={instagram:"#E1306C",facebook:"#1877F2",tiktok:"#000"};

  // ── Publish state ───────────────────────────────────────────────────
  // Live per-platform publish status. Server returns one row per
  // platform after POST /publish; we poll GET /publish-status every 3s
  // until every row reaches a terminal state (posted or failed).
  // Per-platform shape: { platform, status, externalPermalink, errorMessage }
  // Status values: pending / rendering / uploading / posted / failed
  const[publishRows,setPublishRows]=React.useState(()=>Array.isArray(post.publishes)?post.publishes:[]);
  const[publishing,setPublishing]=React.useState(false);
  const[allTerminal,setAllTerminal]=React.useState(true);
  const _pollPublish=hasVideo&&platforms.length>0;
  // Ref tracks whether we've already fired the parent-refresh event
  // for this post's publish completion — without it, every poll tick
  // after settle would re-fire the event and the parent would
  // re-fetch in a loop.
  const _publishCompleteFiredRef=React.useRef(false);
  React.useEffect(()=>{_publishCompleteFiredRef.current=false;},[post.id]);
  React.useEffect(()=>{
    if(!_pollPublish||!window.vSocialApi?.publishStatus)return;
    let cancelled=false;
    let timer=null;
    const poll=async()=>{
      try{
        const r=await window.vSocialApi.publishStatus(post.id);
        if(cancelled||!r)return;
        if(Array.isArray(r.publishes))setPublishRows(r.publishes);
        if(typeof r.allTerminal==="boolean"){
          setAllTerminal(r.allTerminal);
          // Stop polling once everything's settled. Re-polling resumes
          // if the user kicks off another Publish (post.id won't change
          // but `publishing` flipping true will retrigger via the dep).
          if(r.allTerminal&&timer){clearInterval(timer);timer=null;}
          // Settle → tell the parent to refresh the post list so the
          // card's banner flips from Created → Posted and post.status
          // reflects the server's post-sweep state. The modal's own
          // derived banner (from publishRows, computed below) already
          // updates locally, but the card on the landing page needs
          // a fresh fetch to catch up.
          if(r.allTerminal&&!_publishCompleteFiredRef.current){
            _publishCompleteFiredRef.current=true;
            try{window.dispatchEvent(new CustomEvent("velocity:social-render-complete",{detail:{postId:post.id}}));}catch{}
          }
        }
      }catch{/* ignore — keep polling */}
    };
    poll();
    timer=setInterval(poll,3000);
    return()=>{cancelled=true;if(timer)clearInterval(timer);};
  },[_pollPublish,post.id,publishing]);

  // Per-platform status lookup. Returns the freshest row for `pl`.
  // Falls back to "idle" so the chip renders neutrally for platforms
  // that haven't been published yet. Returns rowId for retry actions.
  const statusFor=(pl)=>{
    const row=publishRows.find(r=>r.platform===pl);
    if(!row)return{state:"idle",retryCount:0};
    return{
      state:row.status,
      permalink:row.externalPermalink,
      error:row.errorMessage,
      rowId:row.id,
      // postedAt — this platform's own publish timestamp. Used by the
      // POSTED section header to surface a late-added platform's date
      // (e.g. TikTok fanned out days after the IG/FB batch). Null until
      // the row reaches "posted".
      postedAt:row.postedAt||null,
      // retryCount drives the "Retrying… (2 of 5)" chip while BullMQ
      // is mid auto-retry. Set to 0 when the row has never been retried.
      retryCount:row.retryCount||0,
    };
  };
  // Live "live posted" signals — derived from publishRows (the
  // freshly-polled per-platform state). These keep the banner +
  // View Post link reactive while the server-side post.status is
  // still catching up to "published".
  //   • livePosted     — any platform has reached "posted"
  //   • allPosted      — every platform on the post has "posted"
  //   • anyInflight    — at least one platform is still working
  // anyInflight gates the "POSTING…" banner; allPosted (or
  // post.status==='published') drives the "POSTED" banner.
  const livePosted=publishRows.some(r=>r&&r.status==="posted");
  const livAllPosted=publishRows.length>0&&publishRows.every(r=>r&&r.status==="posted");
  const liveAnyInflight=publishRows.some(r=>r&&isInflightPublishState(r.status));
  // Drop a platform from the optimistic "firing" set the moment its real
  // publish row shows up (any non-idle state). After that the live row
  // (pending → posted/failed) drives the body, so the optimistic dots
  // hand off seamlessly to the polled state.
  React.useEffect(()=>{
    if(firingPlatforms.size===0)return;
    setFiringPlatforms(prev=>{
      let changed=false;const n=new Set(prev);
      for(const pl of prev){const row=publishRows.find(r=>r.platform===pl);if(row&&row.status!=="idle"){n.delete(pl);changed=true;}}
      return changed?n:prev;
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  },[publishRows]);
  const isLivelyPublished=isPublished||livAllPosted;
  // Re-derive banner status now that we have the live publishRows.
  // Order: server says published → "published". Else all live rows
  // posted → "published" (banner flips ahead of post.status). Else
  // any in-flight → "publishing". Else the base status from above.
  if(livAllPosted)status="published";
  else if(liveAnyInflight)status="publishing";
  tok=STATUS_TOKENS[status];
  // Per-row retry tracking — Set of publishRowIds currently mid-retry
  // so we can disable the button and show a spinner state in the chip.
  // Distinct from the boolean `retrying` above (render retry); naming
  // collision would crash the component.
  const[retryingPublish,setRetryingPublish]=React.useState(()=>new Set());
  const handleRetryPublish=async(publishRowId,platform)=>{
    if(!publishRowId||!window.vSocialApi?.retryPublish)return;
    setRetryingPublish(prev=>{const n=new Set(prev);n.add(publishRowId);return n;});
    try{
      await window.vSocialApi.retryPublish(post.id,publishRowId);
      setToast&&setToast(`Retrying ${PLATFORM_LABELS[platform]||platform}…`,"");
      // Flip publishing briefly so the polling effect re-subscribes
      // and picks up the new pending state without waiting a tick.
      setPublishing(true);setTimeout(()=>setPublishing(false),600);
    }catch(e){
      setToast&&setToast(`Retry failed: ${e?.message||"unknown error"}`,"");
    }finally{
      // Brief delay so the spinner is visible even when the request is
      // instant — feels less janky than a flash-on-flash-off click.
      setTimeout(()=>{
        setRetryingPublish(prev=>{const n=new Set(prev);n.delete(publishRowId);return n;});
      },300);
    }
  };
  // Visual tokens per PUBLISH status — keeps the chip color/icon logic
  // in one place. `dot` is the small status indicator; `text` is the
  // chip's own text color; `bg` and `border` style the chip itself.
  // Distinct from the existing STATUS_TOKENS above (which models the
  // POST lifecycle: draft/scheduled/pastdue). Same scope, different
  // domain — naming collision would crash the component.
  const PUBLISH_STATUS_TOKENS={
    idle:      {dot:"#cbd5e1", text:"#0f1720", border:"#e2e8f0", bg:"#fff",     label:"Not posted"},
    pending:   {dot:"#f59e0b", text:"#92400e", border:"#fcd34d", bg:"#fffbeb", label:"Queued"},
    rendering: {dot:"#f59e0b", text:"#92400e", border:"#fcd34d", bg:"#fffbeb", label:"Preparing"},
    uploading: {dot:"#5a52e0", text:"#3730a3", border:"#c7d2fe", bg:"#eef2ff", label:"Posting"},
    posted:    {dot:"#22c55e", text:"#166534", border:"#bbf7d0", bg:"#f0fdf4", label:"Posted"},
    failed:    {dot:"#ef4444", text:"#991b1b", border:"#fca5a5", bg:"#fef2f2", label:"Failed"},
  };
  // Aggregate: are all the per-post platforms in a terminal state?
  // Keyed off localPlatforms (the per-post array the agent picked) so
  // the Post button reads only the platforms the agent actually
  // chose, not the rendering grid's full-3-platform list.
  const TERMINAL=new Set(["posted","failed"]);
  const anyPostable=localPlatforms.some(pl=>!TERMINAL.has(statusFor(pl).state));
  const allPosted=localPlatforms.length>0&&localPlatforms.every(pl=>statusFor(pl).state==="posted");
  // Publish Now — fires one BullMQ job per selected platform. The
  // server's idempotency key (postId:platform:accountId) prevents
  // double-publishes from rapid clicks. Toast confirms the queue.
  // Red error tip shown above the Post button when validation fails.
  // null when clean, "no-platforms" when the agent tries to post with
  // nothing selected. Auto-clears after 3s so it doesn't linger.
  const[publishTip,setPublishTip]=React.useState(null);
  React.useEffect(()=>{
    if(!publishTip)return;
    const t=setTimeout(()=>setPublishTip(null),3000);
    return()=>clearTimeout(t);
  },[publishTip]);
  const handlePublishNow=async()=>{
    // localPlatforms = what the agent toggled ON in the tiles. We
    // ALSO filter out any platform that isn't currently connected as
    // a defensive backstop — if the post listed a platform whose
    // account got disconnected between save and publish, we don't
    // want to 422 the whole publish. The UI lets the agent toggle
    // these off explicitly, but if they forget, we just skip them.
    const eligible=localPlatforms.filter(pl=>isDetailPlatformConnected(pl));
    if(eligible.length===0){
      // Surface the red tip rather than failing silently. Same UX as
      // the composer's over-max / invalid-date-time guards.
      setPublishTip("no-platforms");
      return;
    }
    if(!hasVideo)return;
    // If we silently filtered some out, surface that in the toast so
    // the agent knows what actually went through.
    const filteredOut=localPlatforms.length-eligible.length;
    setPublishing(true);
    try{
      await window.vSocialApi.publishPost(post.id,{platforms:eligible});
      const note=filteredOut>0?` (${filteredOut} skipped — not connected)`:"";
      setToast&&setToast(`Publishing to ${eligible.length} platform${eligible.length===1?"":"s"}…${note}`,"");
      setTimeout(()=>setPublishing(false),600);
      // Tell the landing page to refresh its post list so the card
      // flips from "Created" to "Posting" immediately. The server
      // route already updated post.status='publishing' before
      // returning, so this is just nudging the parent's local state
      // to re-fetch. Mirrors the render-complete event pattern.
      try{window.dispatchEvent(new CustomEvent("velocity:social-publish-started",{detail:{postId:post.id}}));}catch{}
      // Close the modal so the agent can watch the card on the
      // landing page flip from Posting → Posted (or Failed). Publish
      // is async — the queue picks up the job and the card polls
      // publish-status — so there's nothing more for the agent to do
      // in this modal once they've clicked Post.
      onClose&&onClose();
    }catch(e){
      setToast&&setToast("Couldn't publish: "+(e?.message||"unknown error"),"");
      setPublishing(false);
    }
  };
  // Single-platform publish — invoked from the "Post to [Platform]" CTA
  // that appears in the stats area when the active platform in the
  // Posted section has never been published. Same endpoint as the bulk
  // publish; we just send a one-element platforms array. The server
  // creates ONE social_post_publishes row + fires one BullMQ job.
  // Caption stays whatever's already on the post — the platform that's
  // already live keeps its caption (which it always would; the live
  // post can't be silently rewritten), and this new platform receives
  // the same caption. No divergence risk.
  // Fan out to one OR MORE not-yet-posted platforms in a single call.
  // Backend (publishPost → {platforms:[...]}) creates one publish row per
  // platform and enqueues each. After firing we clear the fan-out queue so
  // the body flips back to the active platform's stats while the new tiles
  // go Posting → Posted via the existing publish-status polling.
  const handlePublishPlatforms=async(pls)=>{
    const valid=(pls||[]).filter(pl=>pl&&isDetailPlatformConnected(pl));
    if(!hasVideo||valid.length===0)return;
    if(!window.vSocialApi?.publishPost)return;
    setPublishing(true);
    // Optimistically flip the body to the Posting dots immediately: queue
    // clears, the fanned platforms enter firingPlatforms, and we focus the
    // first one so its body (now dots) is what's shown. No stats/idle-CTA
    // flash in the gap before the publish-status poll creates the rows.
    setSelectedToPost(new Set());
    setFiringPlatforms(new Set(valid));
    setSelectedPlatform(valid[0]);
    try{
      await window.vSocialApi.publishPost(post.id,{platforms:valid});
      const labels=valid.map(pl=>PLATFORM_LABELS[pl]||pl).join(" + ");
      setToast&&setToast(`Publishing to ${labels}…`,"");
      setTimeout(()=>setPublishing(false),600);
      try{window.dispatchEvent(new CustomEvent("velocity:social-publish-started",{detail:{postId:post.id}}));}catch{}
      // Don't close the modal — agent stays on this view, the tiles they
      // just published to flip to "Posting…" via the existing publish-
      // status polling, then to "Posted" + stats when done.
    }catch(e){
      setToast&&setToast("Couldn't publish: "+(e?.message||"unknown error"),"");
      setPublishing(false);
      setFiringPlatforms(new Set());  // clear optimistic dots on failure
    }
  };
  // Back-compat single-platform wrapper (used by the idle-active fallback
  // CTA in the per-platform body for the edge case where the *active*
  // platform itself is idle and nothing is queued).
  const handlePublishSinglePlatform=(pl)=>handlePublishPlatforms([pl]);

  const photoCount=(post.photoOrder||[]).filter(p=>p&&p.included).length||(post.photoOrder||[]).length||0;
  // Slot + crossfade math — match RecentPostCard / TONE_PRESETS /
  // render's SLOT_MS_BY_TONE. Schema column is still `tone`; UI
  // labels show Slow/Medium/Fast.
  const slot=post.tone==="energetic"?6000:post.tone==="luxury"?9000:7500;
  const crossfade=slot*0.20;
  const videoSec=Math.round((photoCount*slot-Math.max(0,photoCount-1)*crossfade)/1000);
  const carouselSec=Math.round(slot*photoCount/1000);
  const lengthLabel=post.postType==="photo"
    ?"Single photo"
    :post.postType==="carousel"
      ?`${carouselSec}s · ${photoCount} ${photoCount===1?"photo":"photos"}`
      :`${videoSec}s · ${photoCount} ${photoCount===1?"photo":"photos"}`;

  // Programmatic download: build an anchor with `download` attr and
  // click it. Works for cross-origin URLs as long as the response
  // doesn't disallow it — Shotstack's CDN serves with permissive CORS.
  const handleDownload=()=>{
    if(!post.renderedVideoUrl)return;
    const a=document.createElement("a");
    a.href=post.renderedVideoUrl;
    a.download=(post.listingAddr||"social-post").replace(/[^a-z0-9]+/gi,"-").toLowerCase()+".mp4";
    document.body.appendChild(a);a.click();a.remove();
    setToast&&setToast("Downloading video…","");
  };
  const handleCopyLink=async()=>{
    if(!post.renderedVideoUrl)return;
    try{
      await navigator.clipboard.writeText(post.renderedVideoUrl);
      setToast&&setToast("Video link copied","");
    }catch{
      setToast&&setToast("Couldn't copy — clipboard blocked","");
    }
  };

  // Section card styling — mirrors the contact-detail page's card +
  // header bar pattern so the post detail panel reads as part of the
  // same UI family. Header bar = soft gray with an uppercase muted
  // label; body = white card with 1px border + subtle shadow.
  const SC_CARD={background:"#fff",borderRadius:10,border:"1px solid #d5d9e2",overflow:"hidden"};
  const SC_HDR ={display:"flex",alignItems:"center",justifyContent:"space-between",padding:"6px 16px",background:"#eef1f6",minHeight:42,boxSizing:"border-box",borderBottom:"1px solid #d5d9e2"};
  const SC_LBL ={fontSize:11,fontWeight:700,color:"#64748b",textTransform:"uppercase",letterSpacing:".5px"};
  const SC_BODY={padding:"14px 16px"};
  // Two-column zebra row — label left, value right. Matches the
  // contact-card row pattern (alternating #fff / #f9fafb).
  const SC_ROW =(zebra,last)=>({display:"flex",alignItems:"center",justifyContent:"space-between",padding:"10px 16px",borderBottom:last?"none":"1px solid #eef1f6",background:zebra?"#f9fafb":"#fff",fontSize:12.5,gap:12});
  const SC_K   ={color:"#64748b",fontWeight:600};
  const SC_V   ={color:"#0f1720",fontWeight:600,textAlign:"right",minWidth:0,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"};

  return (
    <div style={{
      position:"fixed",inset:0,zIndex:1900,
      background:mounted?"rgba(15,23,32,.65)":"rgba(15,23,32,0)",
      backdropFilter:mounted?"blur(6px)":"blur(0px)",
      WebkitBackdropFilter:mounted?"blur(6px)":"blur(0px)",
      transition:"background .3s ease, backdrop-filter .3s ease",
      display:"flex",alignItems:"center",justifyContent:"center",
      padding:24,
    }}>
      <div onClick={e=>e.stopPropagation()} style={{
        background:"#fff",borderRadius:16,
        // width:"max-content" — the modal shrinks horizontally to the
        // sum of (colA + colB), not the legacy 1080px cap. Column B
        // mirrors column A's width via the ResizeObserver above, so
        // the modal ends up exactly (colA × 2) wide. Header/footer
        // bars (siblings of the body) extend to that same width
        // automatically since they're inside the same flex column.
        width:"max-content",maxWidth:"calc(100vw - 48px)",maxHeight:"calc(100vh - 48px)",
        display:"flex",flexDirection:"column",
        boxShadow:"0 30px 80px rgba(0,0,0,.45)",
        overflow:"hidden",
        // Bounds the absolutely-positioned analytics slide-up layer (it
        // uses inset:0 to match this box exactly).
        position:"relative",
        transform:mounted?"scale(1) translateY(0)":"scale(.94) translateY(20px)",
        opacity:mounted?1:0,
        transition:"transform .4s cubic-bezier(.2,.9,.3,1.05), opacity .25s ease",
      }}>
        {/* Header — matches the standard CRM modal header pattern
            (Call / Email / Activity modals): purple bar, padding
            16×18, state-aware title on the left, close X on the
            right. The listing address used to live here but now sits
            on the bottom of the video — same pattern as the
            landing-page card — so the header stays clean and the
            address sits in context with the visual it labels. */}
        <div style={{
          padding:"16px 18px",
          background:"linear-gradient(135deg, #5a52e0 0%, #8b5cf6 100%)",
          color:"#fff",
          display:"flex",alignItems:"center",
          flexShrink:0,
          boxSizing:"border-box",
          position:"relative",
        }}>
          <div style={{display:"flex",alignItems:"center",gap:8}}>
            <Ic name="Send" size={16}/>
            <span style={{fontSize:12,fontWeight:700,letterSpacing:".3px",textTransform:"uppercase",whiteSpace:"nowrap"}}>{tok.label}</span>
          </div>
          {/* State-aware timestamp — published-at for live posts,
              scheduled-at for scheduled, created-at otherwise.
              Absolutely centered against the full header bar (same
              technique the section-card header used to use) so the
              X icon's width on the right doesn't push it off-center. */}
          {(()=>{
            let ts=null;
            if(post.status==="published"&&post.firstPublishedAt)ts=new Date(post.firstPublishedAt);
            else if(scheduled)ts=scheduled;
            else if(post.createdAt)ts=new Date(post.createdAt);
            if(!ts)return null;
            const sameYear=ts.getFullYear()===new Date().getFullYear();
            const dateOpts=sameYear?{month:"short",day:"numeric"}:{month:"short",day:"numeric",year:"numeric"};
            return (
              <span style={{position:"absolute",left:"50%",top:"50%",transform:"translate(-50%, -50%)",fontSize:12,color:"rgba(255,255,255,.85)",fontWeight:500,letterSpacing:".2px",pointerEvents:"none",whiteSpace:"nowrap"}}>
                {ts.toLocaleDateString("en-US",dateOpts)} · {ts.toLocaleTimeString("en-US",{hour:"numeric",minute:"2-digit"})}
              </span>
            );
          })()}
          <div onClick={onClose} style={{marginLeft:"auto",cursor:"pointer",color:"rgba(255,255,255,.85)",display:"flex",borderRadius:4,padding:2,transition:"all .15s"}} onMouseEnter={e=>{e.currentTarget.style.color="#fff";e.currentTarget.style.background="rgba(255,255,255,.15)";}} onMouseLeave={e=>{e.currentTarget.style.color="rgba(255,255,255,.85)";e.currentTarget.style.background="transparent";}}>
            <Ic name="X" size={15}/>
          </div>
        </div>

        {/* Body — 2-column. Preview on the left (dark), metadata + actions
            on the right (light). Both scroll independently if content
            overflows so the action grid is always reachable. */}
        <div style={{display:"flex",minHeight:0,overflow:"hidden"}}>
          {/* LEFT — preview. flex:"1 1 0" splits the modal width equally
              with the right column. Column has light-gray background
              with ONLY a left padding (20px) — the light-gray strip on
              the left mirrors the 20px gap to the right of the section
              cards in column B, so the modal reads as two symmetric
              columns with light-gray gutter around their content. The
              black "screen" inside fills the column from header to
              footer and from the light-gray left margin to the column
              edge (no padding on top/right/bottom). Inside the black
              screen, the video is centered with the largest possible
              size that leaves at least 24px black padding on all four
              sides — for the typical taller-than-9:16 column shape,
              this means horizontal padding ends up larger than vertical,
              but both are visually balanced and the video reads as
              "framed" rather than "stuck in a corner". */}
          {/* Outer column — light-gray background, padding-left:20
              creates the visible light-gray strip on the LEFT that
              extends header-to-footer (full column height). flex:"0 0 auto"
              makes the column shrink to fit its content (light-gray
              strip + black wrapper) rather than stretching to half the
              modal width. Column B (flex:1 1 0) then absorbs whatever
              horizontal space remains, so there's NO light-gray gap
              between the black wrapper and the column-A right edge. */}
          <div ref={detailColARef} style={{flex:"0 0 auto",background:"#f8fafc",display:"flex",alignItems:"center",justifyContent:"flex-start",minWidth:0,maxHeight:"calc(100vh - 130px)"}}>
            {/* Black wrapper hugs the video with exactly 24px padding on
                all four sides — display:inline-flex so the wrapper sizes
                itself to (video + 48px) rather than stretching. The
                marginLeft:20 creates the visible light-gray strip on the
                LEFT (the column's #f8fafc background shows through the
                margin) — 20px to match the 20px right-edge gutter of
                column B's section cards, so the modal reads symmetric.
                With the outer column also sized to its content, the
                wrapper's right edge sits flush against column A's right
                edge (the divider into column B). */}
            <div ref={detailWrapperRef} style={{background:"#000",padding:24,margin:"20px 0 20px 20px",display:"inline-flex",alignItems:"center",justifyContent:"center",minHeight:0,maxHeight:"100%"}}>
            {hasVideo?(
              // Plays once, stops, shows a centered replay overlay
              // (matches the card's play button style). Mirrors the
              // watch-modal behavior so the experience is consistent.
              (()=>{const ar=post.aspectRatio==="16:9"?"16 / 9":post.aspectRatio==="1:1"?"1 / 1":"9 / 16";return (
                // display:"flex" (not inline-block) — kills the descender
                // baseline space inline-block reserves under replaced
                // elements like <video>. That was the white strip showing
                // below the video frame.
                <div style={{position:"relative",display:"flex",flexDirection:"column",maxWidth:"100%",lineHeight:0}}>
                  {/* No autoPlay — the detail panel shows the post's
                      cover photo (poster) by default. Agent clicks
                      play to start the video. Matches the pattern
                      YouTube / Vimeo / native social embeds use:
                      poster on idle, play on intent. Removes the
                      "things start moving when I open the panel"
                      surprise and saves bandwidth on accidental
                      opens. */}
                  {/* preload="none" — browser shows ONLY the poster image
                      until the agent clicks play. Without this, the
                      <video> tag fetched metadata on mount and showed
                      a brief spinner in the center of the frame —
                      the "something spinning" the agent noticed. */}
                  {/* controlsList strips three native control items that
                      don't make sense here:
                      • nodownload — we have an explicit Download
                        button in the right column; native one is
                        redundant.
                      • noplaybackrate — playback speed is irrelevant
                        for a 30-60s social post. The "speed" the
                        agent sees in the Media Production panel is
                        the Ken Burns pacing, not playback rate.
                      • noremoteplayback — hides cast/AirPlay,
                        irrelevant for in-app preview.
                      Fullscreen kept — it's standard expected
                      behavior even if 9:16 portrait on a landscape
                      monitor gets letterboxed. */}
                  <video data-detail-video ref={detailVideoRef} src={post.renderedVideoUrl} poster={post.primaryPhoto} controls={detailStarted} controlsList="nodownload noplaybackrate noremoteplayback" disablePictureInPicture playsInline preload="none" onEnded={handleDetailVideoEnded} onPlay={()=>{setDetailStarted(true);setDetailEnded(false);}} style={{maxHeight:"min(calc(100vh - 270px), 680px)",maxWidth:"calc(50vw - 110px)",aspectRatio:ar,borderRadius:6,background:"#000",objectFit:"cover",display:"block",verticalAlign:"top"}}/>
                  {/* Address overlay — sits on the bottom of the video,
                      same chrome as the landing-page card so the two
                      surfaces feel like the same family. Fades out
                      when the video starts (so it doesn't double up
                      with the burned-in overlay in the rendered MP4)
                      and fades back in when playback ends. Opacity
                      transition matches the play-button's gesture. */}
                  <div style={{position:"absolute",left:0,right:0,bottom:0,padding:"32px 24px 24px",color:"#fff",pointerEvents:"none",zIndex:3,background:"linear-gradient(to top, rgba(0,0,0,.38), transparent)",borderBottomLeftRadius:8,borderBottomRightRadius:8,opacity:(!detailStarted||detailEnded)?1:0,transition:"opacity .25s ease"}}>
                    <div style={{fontSize:15.5,fontWeight:700,lineHeight:1.25,textShadow:"0 2px 6px rgba(0,0,0,.7)",display:"-webkit-box",WebkitLineClamp:2,WebkitBoxOrient:"vertical",overflow:"hidden"}}>{post.listingAddr}</div>
                    {post.listingCity&&(<div style={{fontSize:12,opacity:.9,marginTop:10,textShadow:"0 2px 6px rgba(0,0,0,.7)"}}>{post.listingCity}</div>)}
                  </div>
                  {(!detailStarted||detailEnded)?(
                    <>
                      {/* Idle / replay state — a transparent click target
                          covering the full video frame. The video's own
                          `poster` attribute paints the cover image, so
                          we deliberately do NOT also paint a background
                          here (that was rendering the cover twice and
                          making the play button read as duplicated). */}
                      <div onClick={detailEnded?handleDetailReplay:handleDetailStart}  style={{position:"absolute",inset:0,borderRadius:8,cursor:"pointer",zIndex:1,...(detailEnded?{backgroundImage:post.primaryPhoto?`url("${post.primaryPhoto}")`:"none",backgroundSize:"cover",backgroundPosition:"center",backgroundColor:"#000"}:{})}}/>
                      <div onClick={detailEnded?handleDetailReplay:handleDetailStart}  style={{position:"absolute",top:"50%",left:"50%",transform:"translate(-50%,-50%)",width:72,height:72,borderRadius:"50%",background:"rgba(0,0,0,.55)",boxShadow:"0 8px 24px rgba(0,0,0,.55)",display:"flex",alignItems:"center",justifyContent:"center",cursor:"pointer",zIndex:2,transition:"background .15s, transform .15s"}} onMouseEnter={e=>{e.currentTarget.style.background="#5a52e0";e.currentTarget.style.transform="translate(-50%,-50%) scale(1.06)";}} onMouseLeave={e=>{e.currentTarget.style.background="rgba(0,0,0,.55)";e.currentTarget.style.transform="translate(-50%,-50%)";}}>
                        {/* viewBox "1 0 24 24" — shifts the visible window
                            slightly so the triangle's bounding-box center
                            (13.5, 12) lands near the circle's center.
                            "2 0 24 24" over-corrected to the left. */}
                        <svg width="42" height="42" viewBox="1 0 24 24" fill="#fff">
                          <path d="M8 5l11 7-11 7V5z"/>
                        </svg>
                      </div>
                    </>
                  ):null}
                </div>
              );})()
            ):(
              <div style={{position:"relative",width:"100%",maxWidth:300,aspectRatio:"9 / 16",borderRadius:10,overflow:"hidden",boxShadow:"0 10px 30px rgba(0,0,0,.5)",backgroundImage:`url("${post.primaryPhoto}")`,backgroundSize:"cover",backgroundPosition:"center"}}>
                <div style={{position:"absolute",inset:0,background:"linear-gradient(to top, rgba(0,0,0,.75), transparent 55%)"}}/>
                {isRendering&&(()=>{
                  // Detail panel mirrors the card's clean two-state
                  // display: percentage when real progress is in,
                  // "Rendering…" while waiting for the first tick.
                  // No elapsed-time fallback (was confusing — agents
                  // read "65" as a percentage when it was seconds).
                  const hasProgress=typeof detailProgress==="number"&&detailProgress>0;
                  const label=hasProgress?`${Math.round(detailProgress)}% Rendered`:"Rendering…";
                  return (
                    <div style={{position:"absolute",inset:0,display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",gap:14,padding:20}}>
                      <div style={{padding:"12px 16px",background:"rgba(15,12,32,.88)",borderRadius:12,border:"1px solid rgba(90,82,224,.5)",display:"flex",alignItems:"center",gap:10,color:"#fff",fontSize:13,fontWeight:600,backdropFilter:"blur(8px)"}}>
                        <span className="v-busydots" style={{color:"#5a52e0"}}><span/><span/><span/></span>
                        {label}
                      </div>
                      {hasProgress?(
                        <div style={{width:200,height:6,borderRadius:3,background:"rgba(255,255,255,.15)",overflow:"hidden",boxShadow:"0 1px 3px rgba(0,0,0,.4)"}}>
                          <div style={{width:`${Math.max(2,Math.min(100,detailProgress))}%`,height:"100%",background:"linear-gradient(90deg, #5a52e0, #8b5cf6)",transition:"width .4s ease-out"}}/>
                        </div>
                      ):null}
                      <div style={{fontSize:11,color:"rgba(255,255,255,.7)",textAlign:"center",maxWidth:260,lineHeight:1.45}}>
                        {hasProgress
                          ? "Frame-by-frame render in progress. Refreshes every 2.5s."
                          : "Render is starting. Typical 30–90 seconds on production, up to 2 minutes on dev."}
                      </div>
                    </div>
                  );
                })()}
                {isStale&&(
                  <div style={{position:"absolute",inset:0,display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",gap:14,padding:16}}>
                    <div style={{padding:"12px 16px",background:"rgba(220,38,38,.92)",borderRadius:12,display:"flex",alignItems:"center",gap:10,color:"#fff",fontSize:12,fontWeight:600,backdropFilter:"blur(8px)",boxShadow:"0 8px 20px rgba(0,0,0,.4)"}}>
                      <Ic name="AlertTriangle" size={14}/>
                      Render didn't finish
                    </div>
                    <div style={{fontSize:10.5,color:"rgba(255,255,255,.85)",textAlign:"center",maxWidth:240,lineHeight:1.45}}>The video render didn't complete the first time. Tap retry to kick off a fresh render.</div>
                    <button onClick={handleRetryRender} disabled={retrying} style={{padding:"9px 18px",background:"#fff",color:"#5a52e0",border:"none",borderRadius:8,fontSize:12,fontWeight:800,cursor:retrying?"wait":"pointer",letterSpacing:".5px",display:"inline-flex",alignItems:"center",gap:7,boxShadow:"0 6px 16px rgba(0,0,0,.4)",opacity:retrying?.75:1}}>
                      <Ic name="RotateCcw" size={13}/>
                      {retrying?"Retrying…":"Retry render"}
                    </button>
                  </div>
                )}
                <div style={{position:"absolute",bottom:14,left:16,right:16,color:"#fff"}}>
                  <div style={{fontSize:13,fontWeight:700,textShadow:"0 2px 6px rgba(0,0,0,.6)",lineHeight:1.25}}>{post.listingAddr}</div>
                </div>
              </div>
            )}
            </div>{/* /black screen */}
          </div>

          {/* RIGHT — details + actions. Width mirrors column A's measured
              width (detailColAWidth) so both columns are visually equal.
              maxHeight is capped to the black wrapper's measured height
              (detailWrapperHeight) so the modal body never extends past
              the bottom of the video frame — eliminating the gray gap
              above/below the wrapper in column A. Card content overflows
              internally and scrolls. Before measurements arrive we fall
              back to flex:"1 1 0" so nothing jumps. */}
          <div style={detailColAWidth?{flex:"0 0 auto",width:detailColAWidth,maxHeight:detailWrapperHeight?detailWrapperHeight+40:undefined,padding:20,display:"flex",flexDirection:"column",gap:20,minWidth:0,overflow:"auto",background:"#f8fafc"}:{flex:"1 1 0",padding:20,display:"flex",flexDirection:"column",gap:20,minWidth:0,overflow:"auto",background:"#f8fafc"}}>
            {/* PUBLISHED — section title (state-aware) on the left.
                The date/time previously centered here now lives in the
                modal's purple header bar so the timestamp reads as
                modal-scoped (about this whole post) rather than card-
                scoped (about just this section). */}
            <div style={SC_CARD}>
              <div style={{...SC_HDR,position:"relative"}}>
                <span style={SC_LBL}>{tok.label}</span>
                {/* Late-platform date — when the selected platform posted on
                    a DIFFERENT calendar day than the post's original publish
                    date (e.g. TikTok fanned out days after the IG/FB batch),
                    show that platform's own date centered in this header.
                    For platforms that went out with the original batch the
                    date equals the modal-header date, so we render nothing
                    (avoids showing the same date twice). */}
                {(()=>{
                  if(platforms.length===0)return null;
                  // No active posted platform during fan-out selection — hide
                  // the late-platform date (it keys off the active posted tile).
                  if(selectedToPost.size>0)return null;
                  const ORDER={instagram:0,facebook:1,tiktok:2};
                  const sortedPl=[...platforms].sort((a,b)=>(ORDER[a]??99)-(ORDER[b]??99));
                  const activePl=selectedPlatform&&sortedPl.includes(selectedPlatform)?selectedPlatform:sortedPl[0];
                  const ps=statusFor(activePl);
                  if(ps.state!=="posted"||!ps.postedAt)return null;
                  const pTs=new Date(ps.postedAt);
                  const origTs=post.firstPublishedAt?new Date(post.firstPublishedAt):null;
                  if(origTs&&pTs.toDateString()===origTs.toDateString())return null;
                  const sameYear=pTs.getFullYear()===new Date().getFullYear();
                  const dateOpts=sameYear?{month:"short",day:"numeric"}:{month:"short",day:"numeric",year:"numeric"};
                  return (
                    <span style={{position:"absolute",left:"50%",top:"50%",transform:"translate(-50%, -50%)",fontSize:10.5,color:"#94a3b8",fontWeight:500,letterSpacing:".2px",pointerEvents:"none",whiteSpace:"nowrap"}}>
                      {pTs.toLocaleDateString("en-US",dateOpts)} · {pTs.toLocaleTimeString("en-US",{hour:"numeric",minute:"2-digit"})}
                    </span>
                  );
                })()}
                {/* Open-on-platform icon — right edge of header. Renders
                    only when the currently selected platform has a valid
                    permalink to a live post. Click opens that URL in a
                    new tab. Tip uses portal=true so the tooltip escapes
                    the SC_CARD's overflow:hidden and renders fully above
                    the icon without clipping. */}
                {(()=>{
                  if(platforms.length===0)return null;
                  // Hide the View-on-platform linkout during fan-out selection
                  // — there's no active posted platform to link to, and showing
                  // it next to queued idle tiles is confusing (per the agreed
                  // refinement). It returns when the agent clicks a posted tile.
                  if(selectedToPost.size>0)return null;
                  const ORDER={instagram:0,facebook:1,tiktok:2};
                  const sortedPl=[...platforms].sort((a,b)=>(ORDER[a]??99)-(ORDER[b]??99));
                  const activePl=selectedPlatform&&sortedPl.includes(selectedPlatform)?selectedPlatform:sortedPl[0];
                  const ps=statusFor(activePl);
                  if(ps.state!=="posted"||!ps.permalink)return null;
                  // Hide the linkout when the permalink is just a bare domain
                  // (no path) — e.g. TikTok's fallback "https://www.tiktok.com/"
                  // when no deep link could be built (SELF_ONLY/sandbox post or
                  // username not captured at OAuth). Opening it would dump the
                  // agent on TikTok's For You feed, not their post. Only show
                  // the icon when the URL points at an actual post/profile.
                  try{ if(new URL(ps.permalink).pathname.replace(/\/+$/,"")==="")return null; }catch{ return null; }
                  const platformLabel=PLATFORM_LABELS[activePl]||activePl;
                  return (
                    <Tip text={`View on ${platformLabel}`} pos="top" delay={250} portal tipStyle={{background:"#0f1720",border:"1px solid #1e293b",color:"#fff",fontWeight:600}} arrowBg="#0f1720" arrowBorder="#1e293b">
                      <a href={ps.permalink} target="_blank" rel="noreferrer noopener" style={{display:"inline-flex",alignItems:"center",justifyContent:"center",width:28,height:28,borderRadius:6,color:"#64748b",cursor:"pointer",textDecoration:"none",transition:"color .15s, background .15s"}} onMouseEnter={e=>{e.currentTarget.style.color="#5a52e0";e.currentTarget.style.background="rgba(90,82,224,.12)";}} onMouseLeave={e=>{e.currentTarget.style.color="#64748b";e.currentTarget.style.background="transparent";}}>
                        <Ic name="ExternalLink" size={17}/>
                      </a>
                    </Tip>
                  );
                })()}
              </div>
              <div style={{padding:"10px 16px",display:"flex",flexDirection:"column",gap:10}}>
                {isVideo&&!hasVideo&&(
                  <div style={{display:"flex",alignItems:"center",gap:8,fontSize:11.5,color:isRendering?"#b45309":isStale?"#b91c1c":"#64748b"}}>
                    <Ic name={isStale?"AlertTriangle":"RotateCcw"} size={12} style={{color:isRendering?"#f59e0b":isStale?"#dc2626":"#94a3b8"}}/>
                    <span style={{fontWeight:600}}>{isRendering?"Rendering…":isStale?"Render didn't finish":"Render not started"}</span>
                    {isStale&&(
                      <button onClick={handleRetryRender} disabled={retrying} style={{marginLeft:4,padding:"3px 9px",fontSize:10.5,fontWeight:700,background:"#5a52e0",color:"#fff",border:"none",borderRadius:5,cursor:retrying?"wait":"pointer",letterSpacing:".3px",textTransform:"uppercase",opacity:retrying?.7:1}}>{retrying?"Retrying…":"Retry"}</button>
                    )}
                  </div>
                )}
                {platforms.length>0&&(()=>{
                  // Canonical platform order — Instagram → Facebook →
                  // TikTok — across every surface in the app so the
                  // agent's eye lands in the same place every time.
                  const ORDER={instagram:0,facebook:1,tiktok:2};
                  const sortedPlatforms=[...platforms].sort((a,b)=>(ORDER[a]??99)-(ORDER[b]??99));
                  // Pick the effective selected platform — explicit
                  // selection wins; otherwise fall back to the first
                  // platform on the post.
                  const activePl=selectedPlatform&&sortedPlatforms.includes(selectedPlatform)?selectedPlatform:(sortedPlatforms.find(p=>statusFor(p).state==="posted")||sortedPlatforms[0]);
                  const multi=sortedPlatforms.length>1;
                  return (
                <div style={{display:"flex",justifyContent:"space-around",alignItems:"flex-start",gap:8,flexWrap:"wrap"}}>
                  {sortedPlatforms.map(pl=>{
                    const s=statusFor(pl);
                    const inflight=isInflightPublishState(s.state);
                    // Tile chip stays in the natural status color across
                    // auto-retries — "Posting" purple with pulsing dots
                    // while in-flight, red "Failed" only after BullMQ
                    // gives up. The per-card summary line shows ✓/⟳/✗
                    // per platform for at-a-glance status without flipping
                    // the chip into a scarier amber state mid-retry.
                    const tokP=PUBLISH_STATUS_TOKENS[s.state]||PUBLISH_STATUS_TOKENS.idle;
                    const isRetrying=s.rowId&&retryingPublish.has(s.rowId);
                    const label=PLATFORM_LABELS[pl]||pl;
                    // When the agent is queuing idle platforms for fan-out,
                    // NO posted tile should read as "active" — otherwise it's
                    // ambiguous whether the posted platform is also selected.
                    // So a posted tile is only "active" when nothing's queued.
                    const isActive=multi&&pl===activePl&&selectedToPost.size===0;
                    const color=PLATFORM_COLORS[pl]||"#94a3b8";
                    const title=s.state==="failed"&&s.error?`${label} — ${tokP.label}: ${s.error}`:`${label} — ${tokP.label}`;
                    // hasAttempted = platform has a publish row in ANY
                    // non-idle state (pending / uploading / posted /
                    // failed). Used to (a) lock the tile from toggle-off
                    // — can't remove a platform mid-publish or after a
                    // posted attempt — and (b) surface the state chip +
                    // retry button on draft posts where editable is true
                    // but the platform has been attempted.
                    const hasAttempted=s.state!=="idle";
                    // Tile = stacked icon + name + state dot, centered.
                    // Failed → red retry pill overlapping the bottom of
                    // the tile. Posted → entire tile is an external link.
                    // Tile = icon + name. No state pill underneath — the
                    // section's own "PUBLISHED / SCHEDULED / DRAFT"
                    // header already conveys that. We only show a state
                    // chip when something is off (pending / failed /
                    // rendering) — i.e., when it's actionable info, not
                    // a confirmation of the section header.
                    const showStateChip=s.state!=="posted"&&s.state!=="idle";
                    // Tile interaction mode depends on the post lifecycle:
                    //   • PRE-PUBLISH (draft / created / scheduled) —
                    //     tile is a toggle: click to add/remove this
                    //     platform from post.platforms. Disconnected
                    //     platforms render dim + un-clickable with a
                    //     "Not Connected" tip.
                    //   • POSTED (multi-platform) — tile is a stats-
                    //     view selector.
                    //   • POSTED (single-platform with permalink) —
                    //     tile opens the live post on the platform.
                    const platformConnected=isDetailPlatformConnected(pl);
                    const includedInPost=localPlatforms.includes(pl);
                    // editable = "still in the agent-can-toggle-platforms
                    // phase". Pre-publish + the platform has NOT yet been
                    // attempted. Once a publish row exists for a platform
                    // we exit toggle mode for that platform regardless of
                    // the parent post's status, so an in-flight or failed
                    // attempt always shows its state chip + retry button.
                    const editable=!isPublished&&!hasAttempted;
                    // Idle platform in the Posted modal = connected but never
                    // posted (no publish row). These are the fan-out
                    // candidates: dim + "Not Posted" label until clicked,
                    // then full color + platform name once queued.
                    const isIdlePlatform=!editable&&s.state==="idle";
                    const isQueued=isIdlePlatform&&selectedToPost.has(pl);
                    const dim=editable
                      ?(!platformConnected||!includedInPost)
                      :isIdlePlatform
                        ?!isQueued
                        :(multi&&!isActive&&s.state!=="failed"&&!inflight);
                    // Three-tier opacity for the published view so the
                    // agent can read each tile's state without clicking:
                    //   • Active (selected) → 1.0   (full brand color)
                    //   • Posted (deselected) → 0.75 (partial color so
                    //     they still register as "this is posted" but
                    //     visually subordinate to the active one)
                    //   • Idle (never posted, deselected) → 0.4 (very
                    //     muted so it reads as "this hasn't been sent")
                    //   • Failed / inflight (deselected) → 1.0 (full
                    //     color so the failure / activity stands out
                    //     even when another tile is the focus)
                    //   • Editable (pre-publish toggle UI) → falls back
                    //     to the existing dim treatment (0.55 when
                    //     disconnected or not in post).
                    let tileOpacity;
                    if(editable){
                      tileOpacity=dim?.55:1;
                    }else if(isIdlePlatform){
                      tileOpacity=isQueued?1:.4;   // queued → full; "Not Posted" → muted
                    }else if(isActive||s.state==="failed"||inflight){
                      tileOpacity=1;
                    }else if(s.state==="posted"){
                      tileOpacity=.75;
                    }else{
                      tileOpacity=.4;
                    }
                    // Tile is interactive when:
                    //   • Editable + connected (can toggle either way), OR
                    //   • Editable + disconnected but in post (so the
                    //     agent can REMOVE a legacy/orphan platform), OR
                    //   • Posted with a permalink (opens the live post), OR
                    //   • Multi-platform posted state (stats selector).
                    // NOT interactive when attempted-but-not-yet-posted —
                    // the retry button below handles that case.
                    const interactive=editable
                      ?(platformConnected||includedInPost)
                      :(isIdlePlatform||multi||(s.state==="posted"&&!!s.permalink));
                    // Posted-modal tile click:
                    //   • idle tile  → toggle it in/out of the fan-out queue
                    //   • posted/failed/inflight tile → view its stats AND
                    //     clear the fan-out queue (so we don't leave other
                    //     tiles lit full-color while peeking at stats — that
                    //     was the agreed "one or two clicks beats confusion").
                    const handlePostedTileClick=()=>{
                      if(isIdlePlatform){
                        setSelectedToPost(prev=>{const n=new Set(prev);if(n.has(pl))n.delete(pl);else n.add(pl);return n;});
                      }else{
                        setSelectedPlatform(pl);
                        setSelectedToPost(new Set());
                      }
                    };
                    const handleEditableClick=()=>{
                      // Block toggling ON when the platform isn't
                      // connected (no account to publish to). But
                      // ALLOW toggling OFF — the agent may have a
                      // legacy post that listed a platform it no
                      // longer has connected, and needs a way to
                      // remove it before publishing the rest. Without
                      // this exception, the publish endpoint 422s on
                      // the un-connected platform with no UI escape.
                      if(!platformConnected&&!includedInPost)return;
                      const next=includedInPost
                        ?localPlatforms.filter(p=>p!==pl)
                        :[...localPlatforms,pl];
                      setLocalPlatforms(next);
                      patchDetailPost({platforms:next});
                    };
                    // Active tile in multi-platform posted state should
                    // not respond to hover (it's already selected — the
                    // stats below are showing its data). The dimmed
                    // non-active tiles get a quiet opacity-fade-up
                    // on hover (no translateY shift, no shadow) — the
                    // user just wants a hint that they're clickable, not
                    // a full lift-and-shadow animation that suggests
                    // "this is the primary action."
                    // Active posted tile stays click-inert for hover (it's
                    // already showing its stats). Idle tiles are ALWAYS
                    // hoverable (they're the fan-out toggles).
                    const isMultiPostedActive=!editable&&!isIdlePlatform&&multi&&isActive;
                    const tileCursor=isMultiPostedActive?"default":(interactive?"pointer":"default");
                    const tileHoverable=interactive&&!isMultiPostedActive;
                    // Label: "Not Posted" for an unqueued idle tile (the
                    // explicit text signal that beats opacity alone); the
                    // platform name otherwise (posted, or idle-and-queued).
                    const tileLabelText=(isIdlePlatform&&!isQueued)?"Not Posted":label;
                    // Label reads "active/bold dark" when: editable+included,
                    // a queued idle tile, or the active posted tile.
                    const tileLabelActive=editable?includedInPost:(isQueued||isActive);
                    const Tile=(
                      <div style={{display:"flex",flexDirection:"column",alignItems:"center",gap:5,width:78,flexShrink:0,padding:"4px 6px",borderRadius:8,transition:"opacity .18s ease",cursor:tileCursor,position:"relative",opacity:tileOpacity}}
                        onClick={editable?handleEditableClick:handlePostedTileClick}
                        onMouseEnter={tileHoverable?(e)=>{if(tileOpacity<1)e.currentTarget.style.opacity="1";}:undefined}
                        onMouseLeave={tileHoverable?(e)=>{if(tileOpacity<1)e.currentTarget.style.opacity=String(tileOpacity);}:undefined}>
                        <div style={{position:"relative",width:34,height:34,borderRadius:9,background:dim?"#cbd5e1":color,color:"#fff",display:"flex",alignItems:"center",justifyContent:"center",boxShadow:dim?"none":"0 2px 6px rgba(0,0,0,.12)",transition:"background .18s ease"}}>
                          <PlatformGlyph platform={pl} size={17}/>
                          {/* Status dot — a small corner indicator for any
                              non-idle, non-posted state (posting = pulsing,
                              failed = solid red). Absolutely positioned on
                              the icon so it NEVER changes the tile's height —
                              the chunky chip + retry button that used to sit
                              UNDER the icon made the active tile taller than
                              its siblings, growing the whole strip and
                              shifting the layout. The full state (Posting
                              dots / Failed error + Retry) now lives only in
                              the per-platform body below. */}
                          {/* Corner dot ONLY for the failed state. The
                              posting (in-flight) pulse used to live here too,
                              but it was redundant with the larger pulsing
                              dots shown in the per-platform body below — two
                              "still working" indicators on the same tile. The
                              solid red FAILED dot stays: it's the only at-a-
                              glance "this platform failed" signal on the tile
                              when another platform's body is in focus. */}
                          {showStateChip&&hasAttempted&&!inflight&&(
                            <span title={title} aria-hidden style={{position:"absolute",top:-3,right:-3,width:11,height:11,borderRadius:"50%",background:tokP.dot,border:"2px solid #fff",boxShadow:"0 1px 2px rgba(0,0,0,.2)"}}/>
                          )}
                        </div>
                        <div style={{fontSize:11,fontWeight:tileLabelActive?700:600,color:tileLabelActive?"#0f1720":"#94a3b8",textAlign:"center",lineHeight:1.1,whiteSpace:"nowrap",transition:"color .18s ease"}}>{tileLabelText}</div>
                      </div>
                    );
                    // Editable (pre-publish) — wrap with a Tip that
                    // explains the toggle action or notes the platform
                    // isn't connected. Post-publish branches preserve
                    // the existing selector + open-post behavior.
                    if(editable){
                      const tipText=!platformConnected
                        ?(includedInPost?`Remove ${label} (not connected)`:"Not Connected")
                        :(includedInPost?`Remove ${label}`:`Add ${label}`);
                      return (
                        <Tip key={pl} text={tipText} pos="top" delay={250} tipStyle={{background:"#0f1720",border:"1px solid #1e293b",color:"#fff",fontWeight:600}} arrowBg="#0f1720" arrowBorder="#1e293b">
                          {Tile}
                        </Tip>
                      );
                    }
                    if(multi){
                      // Idle (fan-out) tiles get a tooltip so the click
                      // affordance is discoverable ("this isn't posted —
                      // click to queue it"). Posted tiles get none — the
                      // stats panel below makes the selector obvious and a
                      // "View {label} stats" tip was just noise.
                      if(isIdlePlatform){
                        return (
                          <Tip key={pl} text={isQueued?`Remove ${label}`:`Post to ${label}`} pos="top" delay={250} portal tipStyle={{background:"#0f1720",border:"1px solid #1e293b",color:"#fff",fontWeight:600}} arrowBg="#0f1720" arrowBorder="#1e293b">
                            {Tile}
                          </Tip>
                        );
                      }
                      return <div key={pl}>{Tile}</div>;
                    }
                    if(s.state==="posted"&&s.permalink){
                      return (
                        <Tip key={pl} text={`Open on ${label}`} pos="top" delay={250} tipStyle={{background:"#0f1720",border:"1px solid #1e293b",color:"#fff",fontWeight:600}} arrowBg="#0f1720" arrowBorder="#1e293b">
                          <a href={s.permalink} target="_blank" rel="noreferrer noopener" style={{textDecoration:"none"}}>
                            {Tile}
                          </a>
                        </Tip>
                      );
                    }
                    return <div key={pl} title={title}>{Tile}</div>;
                  })}
                </div>
                  );
                })()}
                {/* Per-platform body — content depends on the active
                    tile's publish state:
                      • posted   → stats strip (Views / Likes / etc.)
                      • posting  → "Posting to {platform}…" with spinner
                      • failed   → error message + Retry button
                      • idle     → "Post to {platform}" CTA button so
                                   the agent can fan out to a platform
                                   they haven't sent this post to yet
                    Stays under the platform tile strip so it always
                    reflects whichever tile the agent has selected. */}
                {isPublished&&(()=>{
                  const ORDER={instagram:0,facebook:1,tiktok:2};
                  const sortedPl=[...platforms].sort((a,b)=>(ORDER[a]??99)-(ORDER[b]??99));
                  // Shared min-height for every per-platform body state
                  // (posted stats / posting / failed / idle CTA / fan-out
                  // button). Keeps the section the same height no matter
                  // which tile is selected, so switching tiles doesn't shift
                  // the modal. NO paddingTop — content is centered purely by
                  // flex/grid centering (splits empty space EVENLY top/bottom).
                  const STATS_BODY_MIN_H=56;
                  // FAN-OUT: if the agent has queued one or more idle
                  // platforms, the body becomes the "POST TO …" button that
                  // fires a single multi-platform publish — taking priority
                  // over the active platform's stats.
                  if(selectedToPost.size>0){
                    const queued=[...selectedToPost].sort((a,b)=>(ORDER[a]??99)-(ORDER[b]??99));
                    return (
                      <div style={{borderTop:"1px solid #e2e8f0",marginTop:4,minHeight:STATS_BODY_MIN_H,display:"flex",alignItems:"center",justifyContent:"center"}}>
                        <button onClick={()=>handlePublishPlatforms(queued)} disabled={publishing||!hasVideo}
                          style={{width:108,height:34,padding:0,fontSize:11,fontWeight:600,letterSpacing:".04em",border:"1px solid #b0b8c4",borderRadius:5,background:"#f8f9fb",color:"#a0a8b8",cursor:publishing?"wait":"pointer",opacity:publishing?.7:1,display:"inline-flex",alignItems:"center",justifyContent:"center",gap:6,transition:"all .15s",textTransform:"uppercase"}}
                          onMouseEnter={e=>{if(publishing)return;e.currentTarget.style.background="#5a52e0";e.currentTarget.style.color="#fff";e.currentTarget.style.borderColor="#5a52e0";}}
                          onMouseLeave={e=>{e.currentTarget.style.background="#f8f9fb";e.currentTarget.style.color="#a0a8b8";e.currentTarget.style.borderColor="#b0b8c4";}}>
                          {/* Just "POST" — the selected (full-color) tiles +
                              the "Post to {platform}" tooltip the agent saw on
                              selection already make the targets clear, so the
                              platform glyphs / "to" in the button were redundant. */}
                          <Ic name="Send" size={11}/> Post
                        </button>
                      </div>
                    );
                  }
                  // Default active platform prefers a POSTED one so the modal
                  // opens on real stats, not an idle "Post to …" CTA, when an
                  // idle platform happens to sort first (e.g. IG idle, FB posted).
                  const activePl=selectedPlatform&&sortedPl.includes(selectedPlatform)?selectedPlatform:(sortedPl.find(p=>statusFor(p).state==="posted")||sortedPl[0]);
                  if(!activePl)return null;
                  const platformLabel=PLATFORM_LABELS[activePl]||activePl;
                  const platformColor=PLATFORM_COLORS[activePl]||"#5a52e0";
                  const ps=statusFor(activePl);
                  const inflight=isInflightPublishState(ps.state);
                  // Posted → stats strip. Values are placeholder until
                  // real Insights data flows through the Analytics
                  // endpoint — the Analytics modal already renders the
                  // real numbers, this strip is the modal's at-a-glance
                  // summary so the agent doesn't have to drill in.
                  if(ps.state==="posted"){
                    // Each stat carries a feather-style outline icon to the
                    // left of its label so the strip reads at a glance.
                    const STATS_BY_PLATFORM={
                      instagram:[["Views","12.4K","Eye"],["Likes","487","Heart"],["Comments","23","MessageCircle"],["Shares","18","Share2"]],
                      facebook: [["Views","8.2K","Eye"], ["Likes","312","Heart"],["Comments","41","MessageCircle"],["Shares","27","Share2"]],
                      tiktok:   [["Views","24.8K","Eye"],["Likes","1.1K","Heart"],["Comments","87","MessageCircle"],["Shares","134","Share2"]],
                    };
                    const stats=STATS_BY_PLATFORM[activePl]||STATS_BY_PLATFORM.instagram;
                    return (
                      <div style={{borderTop:"1px solid #e2e8f0",marginTop:4,minHeight:STATS_BODY_MIN_H,display:"grid",gridTemplateColumns:"repeat(4, 1fr)",gap:8,alignContent:"center"}}>
                        {stats.map(([k,v,ic])=>(
                          <div key={k} style={{display:"flex",flexDirection:"column",alignItems:"center",gap:5}}>
                            <div style={{fontSize:17,fontWeight:600,color:"#334155",lineHeight:1,letterSpacing:"-.01em"}}>{v}</div>
                            <div style={{display:"inline-flex",alignItems:"center",gap:4,fontSize:10.5,fontWeight:500,color:"#94a3b8",letterSpacing:".2px"}}>
                              <Ic name={ic} size={12} style={{color:"#94a3b8"}}/>
                              {k}
                            </div>
                          </div>
                        ))}
                      </div>
                    );
                  }
                  // Posting → in-flight indicator. Just the pulsing dots,
                  // no "Posting to X…" text — the highlighted platform tile
                  // above already says which platform, so the dots alone
                  // read as "this one's working" without the redundant label.
                  // `activeFiring` covers the optimistic gap right after the
                  // agent clicks POST, before the publish-status poll has
                  // created the row (otherwise the body would flash the idle
                  // CTA). Once the real row lands the firing set is cleared
                  // and `inflight` takes over seamlessly.
                  const activeFiring=firingPlatforms.has(activePl);
                  if(inflight||activeFiring){
                    return (
                      <div style={{borderTop:"1px solid #e2e8f0",marginTop:4,minHeight:STATS_BODY_MIN_H,display:"flex",alignItems:"center",justifyContent:"center",color:"#5a52e0"}}>
                        <span className="v-busydots v-busydots-lg" style={{color:"#5a52e0"}}><span/><span/><span/></span>
                      </div>
                    );
                  }
                  // Failed → error + retry button.
                  if(ps.state==="failed"){
                    return (
                      <div style={{borderTop:"1px solid #e2e8f0",marginTop:4,minHeight:STATS_BODY_MIN_H,display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",gap:10,paddingTop:8,paddingBottom:8}}>
                        <div style={{fontSize:12,color:"#dc2626",fontWeight:600,textAlign:"center",maxWidth:340,lineHeight:1.4}}>{ps.error||`${platformLabel} publish failed`}</div>
                        <button onClick={()=>ps.rowId&&handleRetryPublish(ps.rowId,activePl)} disabled={!ps.rowId} style={{padding:"7px 18px",background:"#ef4444",color:"#fff",border:"none",borderRadius:6,fontSize:12,fontWeight:700,letterSpacing:".3px",textTransform:"uppercase",cursor:"pointer",display:"inline-flex",alignItems:"center",gap:6}}>
                          <Ic name="RotateCcw" size={11}/> Retry {platformLabel}
                        </button>
                      </div>
                    );
                  }
                  // Idle (no publish row yet) → Post-to-platform CTA.
                  // The connected check is implicit: the tile only renders
                  // here for connected platforms (we filtered above).
                  // Button style matches the footer action buttons exactly
                  // (gray bordered chip → purple on hover) so the whole
                  // modal's action affordances feel like one family. No
                  // helper text — the button label "Post to Instagram"
                  // says everything; the prior caption was redundant and
                  // pushed the section taller than its siblings.
                  return (
                    <div style={{borderTop:"1px solid #e2e8f0",marginTop:4,minHeight:STATS_BODY_MIN_H,display:"flex",alignItems:"center",justifyContent:"center"}}>
                      <button onClick={()=>handlePublishSinglePlatform(activePl)} disabled={publishing||!hasVideo}
                        style={{width:160,height:34,padding:0,fontSize:11,fontWeight:600,letterSpacing:".04em",border:"1px solid #b0b8c4",borderRadius:5,background:"#f8f9fb",color:"#a0a8b8",cursor:publishing?"wait":"pointer",opacity:publishing?.7:1,display:"inline-flex",alignItems:"center",justifyContent:"center",gap:6,transition:"all .15s",textTransform:"uppercase"}}
                        onMouseEnter={e=>{if(publishing)return;e.currentTarget.style.background="#5a52e0";e.currentTarget.style.color="#fff";e.currentTarget.style.borderColor="#5a52e0";}}
                        onMouseLeave={e=>{e.currentTarget.style.background="#f8f9fb";e.currentTarget.style.color="#a0a8b8";e.currentTarget.style.borderColor="#b0b8c4";}}>
                        <Ic name="Send" size={11}/> Post to {platformLabel}
                      </button>
                    </div>
                  );
                })()}
              </div>
            </div>

            {/* SOCIAL MEDIA POST — caption text card. The header gets
                a "View Post" external-link icon on the right for
                published posts — opens the live post on whichever
                platform tile is currently selected. This is the
                natural home for it (the caption IS the post) and
                keeps the footer focused on post-level actions. */}
            {(post.caption||!isPublished)&&(()=>{
              const activePl=selectedPlatform&&platforms.includes(selectedPlatform)?selectedPlatform:platforms[0];
              const activeStatus=activePl?statusFor(activePl):null;
              // Link out whenever the polled state says any selected
              // platform has a permalink — no need to wait for the
              // sweeper to flip post.status. Drops the agent's
              // "modal still says Created but I want to see my post"
              // confusion right after Publish settles.
              const canOpen=!!(activeStatus&&activeStatus.state==="posted"&&activeStatus.permalink);
              const activeLabel=activePl?(PLATFORM_LABELS[activePl]||activePl):"";
              const canEdit=!isLivelyPublished&&!liveAnyInflight;
              const commitCaption=()=>{
                setCaptionEditing(false);
                const trimmed=(localCaption||"").trim();
                if(trimmed!==(post.caption||"").trim()){
                  patchDetailPost({caption:trimmed});
                }
              };
              return (
                <div style={{...SC_CARD,flex:"1 1 auto",display:"flex",flexDirection:"column",minHeight:160}}>
                  <div style={SC_HDR}>
                    <span style={SC_LBL}>Social Media Post</span>
                    <div style={{display:"inline-flex",alignItems:"center",gap:2}}>
                      {/* Edit pencil — pre-publish only. Click flips
                          the caption body to an editable textarea;
                          blur saves via PATCH. The render-complete
                          event triggers the parent grid to re-fetch
                          so the new caption lands on the card too. */}
                      {canEdit&&!captionEditing&&(
                        <Tip text="Edit caption" pos="top" delay={250} tipStyle={{background:"#0f1720",border:"1px solid #1e293b",color:"#fff",fontWeight:600}} arrowBg="#0f1720" arrowBorder="#1e293b">
                          <button onClick={()=>setCaptionEditing(true)} style={{display:"inline-flex",alignItems:"center",justifyContent:"center",width:26,height:26,borderRadius:6,border:"none",background:"transparent",color:"#64748b",cursor:"pointer",transition:"background .15s, color .15s"}} onMouseEnter={e=>{e.currentTarget.style.background="#ede9fe";e.currentTarget.style.color="#5a52e0";}} onMouseLeave={e=>{e.currentTarget.style.background="transparent";e.currentTarget.style.color="#64748b";}}>
                            <Ic name="Edit" size={13}/>
                          </button>
                        </Tip>
                      )}
                      {/* Open-on-platform icon removed from this header
                          — same affordance now lives on the Posted header
                          above with a portal-rendered tooltip. Keeping
                          it in both spots was redundant and noisy. */}
                    </div>
                  </div>
                  {captionEditing?(
                    <textarea
                      autoFocus
                      value={localCaption}
                      onChange={e=>setLocalCaption(e.target.value)}
                      onBlur={commitCaption}
                      onKeyDown={e=>{if(e.key==="Escape"){setLocalCaption(post.caption||"");setCaptionEditing(false);}}}
                      style={{padding:"14px 16px",fontSize:12.5,lineHeight:1.55,color:"#334155",flex:"1 1 auto",border:"none",outline:"none",resize:"none",whiteSpace:"pre-wrap",fontFamily:"inherit",background:"#fffbeb"}}
                    />
                  ):(
                    <div style={{padding:"14px 16px",fontSize:12.5,lineHeight:1.55,color:"#334155",flex:"1 1 auto",whiteSpace:"pre-wrap"}}>{(()=>{
                      const raw=localCaption||post.caption||"";
                      // Collapse 3+ newlines immediately before a hashtag
                      // block down to a single blank line (\n\n). The
                      // generator emits exactly one blank line; older
                      // posts may have stored two or more from prior
                      // template revisions. Normalizing on display gives
                      // existing posts the right look without a DB
                      // migration, while preserving the intended single
                      // blank line above the hashtags.
                      const display=raw.replace(/\n{3,}(\s*#)/g,"\n\n$1");
                      if(display)return display;
                      return canEdit?<span style={{color:"#94a3b8",fontStyle:"italic"}}>No caption yet — click the pencil to add one.</span>:"";
                    })()}</div>
                  )}
                </div>
              );
            })()}

            {/* MEDIA PRODUCTION — 4-column grid (label | value | label |
                value) so values stack in their own column, left-aligned.
                Uses the contact list view palette: TXTSUB (#94a3b8) for
                labels, TXTNAME (#334155) for values — same colors used
                across the CRM list/detail surfaces so this feels native. */}
            <div style={SC_CARD}>
              <div style={SC_HDR}><span style={SC_LBL}>Media Production</span></div>
              <div style={{...SC_BODY,display:"grid",gridTemplateColumns:"auto 1fr auto 1fr",gap:"10px 14px",alignItems:"baseline"}}>
                {(()=>{
                  const pretty=(v)=>!v||v==="none"?"Off":String(v).split("-").map(w=>w.charAt(0).toUpperCase()+w.slice(1)).join(" ");
                  const typeLabel=post.postType==="photo"?"Single Photo":post.postType==="carousel"?"Photo Carousel":"Video";
                  const speedLabel=post.tone==="luxury"?"Slow":post.tone==="energetic"?"Fast":"Medium";
                  const secondsLabel=post.postType==="photo"
                    ?"—"
                    :post.postType==="carousel"
                      ?`${carouselSec}s`
                      :`${videoSec}s`;
                  const photosLabel=`${photoCount} ${photoCount===1?"photo":"photos"}`;
                  const rows=[
                    ["Type",typeLabel,"Speed",isVideo?speedLabel:"—"],
                    ...(isVideo?[["Voice",pretty(post.voice),"Music",pretty(post.music)]]:[]),
                    ["Length",secondsLabel,"Photos",photosLabel],
                  ];
                  // Hierarchy: section header (SC_LBL = 11px UPPERCASE)
                  // is the parent. Row labels are Title case at 12px
                  // weight 500 — same size as values but lighter color
                  // (#94a3b8 vs #334155 600 weight) so the eye reads
                  // value > label > section-header-as-context, not
                  // the inverted way the all-uppercase rows did.
                  const kStyle={color:"#94a3b8",fontWeight:500,fontSize:12};
                  // minWidth:0 is the CSS-grid gotcha — grid items default
                  // to min-width:auto which sizes to content, defeating
                  // overflow:hidden + text-overflow:ellipsis on long
                  // values (notably long music-track names like
                  // "Cinematic Piano Solo Long Title"). Setting it to 0
                  // lets the cell shrink and the ellipsis activate.
                  const vStyle={color:"#334155",fontWeight:600,fontSize:12,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap",minWidth:0};
                  return rows.flatMap(([k1,v1,k2,v2],i)=>[
                    <div key={"k1_"+i} style={kStyle}>{k1}</div>,
                    <div key={"v1_"+i} style={vStyle} title={v1}>{v1}</div>,
                    <div key={"k2_"+i} style={kStyle}>{k2}</div>,
                    <div key={"v2_"+i} style={vStyle} title={v2}>{v2}</div>,
                  ]);
                })()}
              </div>
            </div>

            {/* Property Information section removed — that data is
                already baked into the video's overlays so showing it
                here as text was redundant. */}

            {/* Publish — primary action when a video is rendered and at
                least one selected platform hasn't posted yet. Full-
                width so it reads as THE next thing to do. Hidden when
                everything's already posted (the chips above carry the
                "done" signal); hidden when there's no video to publish.
                Click → POST /publish enqueues one BullMQ job per
                selected platform; the chip strip above starts polling. */}
            {/* Actions moved to the modal footer below — keeps the
                right column focused on info and gives the agent a
                persistent, scroll-independent action bar. */}
          </div>
        </div>

        {/* FOOTER — persistent action bar. Mirrors the Call modal's
            pattern (light gray bg, top border, uppercase outlined
            buttons). Delete sits on the right with destructive red on
            hover; everything else hovers brand indigo. Publish appears
            as the leftmost primary call-to-action only when there's
            actually something to publish. */}
        <div ref={footerRef} style={{borderTop:"1px solid #d4d4e8",padding:"14px 24px",display:"flex",alignItems:"center",justifyContent:"center",gap:10,background:"#e6e9f0",flexShrink:0,borderRadius:"0 0 16px 16px",position:"relative",zIndex:40,boxSizing:"border-box"}}>
          {(()=>{
            // Fixed width = all buttons identical, regardless of label
            // length. Centered as a group via the footer's
            // justifyContent:center. Delete uses the same neutral
            // styling as the others; only its hover state turns red so
            // it doesn't shout from the resting bar but still reads as
            // destructive when the agent reaches for it.
            // Mirrors the Call modal's footer button exactly:
            // 34px tall, #b0b8c4 border, #f8f9fb bg, #a0a8b8 text,
            // 11px uppercase 600 weight, .04em letter-spacing. Brand
            // indigo on hover. Width is fixed at 120 so all buttons
            // are identical regardless of label length.
            const footBtn={width:120,height:34,padding:0,fontSize:11,fontWeight:600,letterSpacing:".04em",border:"1px solid #b0b8c4",borderRadius:5,background:"#f8f9fb",color:"#a0a8b8",cursor:"pointer",display:"inline-flex",alignItems:"center",justifyContent:"center",gap:6,transition:"all .15s",textTransform:"uppercase"};
            const onEnter=(e)=>{e.currentTarget.style.background="#5a52e0";e.currentTarget.style.color="#fff";e.currentTarget.style.borderColor="#5a52e0";};
            const onLeave=(e)=>{e.currentTarget.style.background="#f8f9fb";e.currentTarget.style.color="#a0a8b8";e.currentTarget.style.borderColor="#b0b8c4";};
            const onEnterDanger=(e)=>{e.currentTarget.style.background="#dc2626";e.currentTarget.style.color="#fff";e.currentTarget.style.borderColor="#dc2626";};
            return (
              <>
                <button onClick={onDuplicate} style={footBtn} onMouseEnter={onEnter} onMouseLeave={onLeave}>
                  <Ic name="Copy" size={11}/> Duplicate
                </button>
                {isVideo&&(
                  <>
                    <button onClick={handleDownload} disabled={!hasVideo} title={hasVideo?"Download MP4":"Available once the render finishes"} style={{...footBtn,opacity:hasVideo?1:.5,cursor:hasVideo?"pointer":"not-allowed"}} onMouseEnter={e=>{if(hasVideo)onEnter(e);}} onMouseLeave={onLeave}>
                      <Ic name="Download" size={11}/> Video
                    </button>
                    {/* Copy Link removed — unauthenticated render-CDN
                        URLs would let unknown viewers pull bandwidth
                        from our infra and we couldn't revoke shares.
                        Download → attach covers the same use-case
                        with the bytes under the agent's control. */}
                  </>
                )}
                {!isPublished&&(
                  <button onClick={onReschedule} style={footBtn} onMouseEnter={onEnter} onMouseLeave={onLeave}>
                    <Ic name="Calendar" size={11}/> {scheduled?"Reschedule":"Schedule"}
                  </button>
                )}
                {/* Analytics — published-only. Routes to the full
                    Reports page (placeholder toast until it exists).
                    "View Post" lives on the Social Media Post section
                    header now (the caption IS the post — that's the
                    natural home for the link-out). */}
                {isPublished&&(
                  // Toggles the analytics drawer. While open it stays in an
                  // active state — purple border + purple icon/text — and a
                  // second click closes it. (No hover swap while active so
                  // the active styling reads clearly.)
                  <button onClick={analyticsMounted?closeAnalytics:openAnalytics}
                    style={analyticsMounted?{...footBtn,borderColor:"#5a52e0",color:"#5a52e0",background:"#f3f1fe"}:footBtn}
                    onMouseEnter={analyticsMounted?undefined:onEnter}
                    onMouseLeave={analyticsMounted?undefined:onLeave}>
                    <Ic name="Signal" size={11}/> Analytics
                  </button>
                )}
                <button onClick={()=>onDelete(post)} style={footBtn} onMouseEnter={onEnterDanger} onMouseLeave={onLeave}>
                  <Ic name="Trash" size={11}/> Delete
                </button>
                {/* POST — pre-publish primary action, styled to match
                    the rest of the footer row (same 120px width, same
                    neutral pill style) but with brand-purple text +
                    border by default so it still reads as the primary
                    action. Hover-fills brand purple. Sits at the
                    rightmost end of the row so the agent's eye reads
                    the destructive Delete first, then the primary
                    "go" action — matches the right-aligned-CTA
                    convention used by Save / Send dialogs across
                    most CRM UIs. */}
                {hasVideo&&(localPlatforms.length===0||anyPostable)&&!isPublished&&(()=>{
                  // Disabled while ANY publish is in flight — local 600ms
                  // lockout, OR any live publish row still working, OR
                  // the parent post is in 'publishing' (catches the case
                  // where the modal is opened on an already-publishing
                  // post). Was previously local-only, so a re-open of
                  // the modal mid-publish would re-enable the button.
                  const isBusy=publishing||liveAnyInflight||post.status==="publishing";
                  return (
                  // Wrapper allows the red validation tip to anchor
                  // above the Post button. Same pattern as the
                  // composer's CREATE button + invalidDateTimeTip.
                  <div style={{position:"relative",display:"inline-flex"}}>
                    {publishTip==="no-platforms"&&(
                      <div style={{position:"absolute",bottom:"calc(100% + 10px)",left:"50%",transform:"translateX(-50%)",background:"#ef4444",borderRadius:4,padding:"5px 10px",fontSize:12,fontWeight:600,color:"#fff",boxShadow:"0 2px 8px rgba(0,0,0,.25)",lineHeight:1.3,whiteSpace:"nowrap",zIndex:50,pointerEvents:"none"}}>
                        Select at least one platform
                        <div style={{position:"absolute",left:"50%",bottom:-5,transform:"translateX(-50%)",width:0,height:0,borderLeft:"5px solid transparent",borderRight:"5px solid transparent",borderTop:"5px solid #ef4444"}}/>
                      </div>
                    )}
                    {/* Button now uses the footBtn defaults exactly —
                        same gray border, same gray text, same purple
                        hover — so it visually belongs to the family of
                        Duplicate / Schedule / Delete / Analytics
                        footer buttons instead of standing apart with a
                        permanently-purple border. Validation runs on
                        click (red tip above) rather than disabled state
                        so the agent always gets feedback about why
                        nothing happened, matching the composer's UX. */}
                    <button onClick={handlePublishNow} disabled={isBusy}
                      style={{...footBtn,cursor:isBusy?"wait":"pointer",opacity:isBusy?.7:1}}
                      onMouseEnter={e=>{if(isBusy)return;e.currentTarget.style.background="#5a52e0";e.currentTarget.style.color="#fff";e.currentTarget.style.borderColor="#5a52e0";}}
                      onMouseLeave={e=>{if(isBusy)return;e.currentTarget.style.background="#f8f9fb";e.currentTarget.style.color="#a0a8b8";e.currentTarget.style.borderColor="#b0b8c4";}}>
                      {isBusy?(
                        <span style={{display:"inline-flex",alignItems:"center",gap:6,color:"#5a52e0"}}>
                          <span className="v-spin" style={{width:11,height:11,border:"2px solid #c4b5fd",borderTopColor:"#5a52e0",borderRadius:"50%",display:"inline-block"}}/>
                          Posting…
                        </span>
                      ):(<><Ic name="Send" size={11}/> Post</>)}
                    </button>
                  </div>
                  );
                })()}
              </>
            );
          })()}
        </div>
        {/* Post analytics — dark drawer that slides UP from BEHIND the
            footer action bar (which stays pinned, in front). The drawer
            fills the whole box (bottom:0) but sits at a LOWER z-index than
            the footer, and reserves paddingBottom = footer height so its
            content lands above the footer while its background passes
            behind it — so the slide reads as emerging from under the
            footer. NO own border-radius: the box's overflow:hidden +
            borderRadius clips the top corners cleanly (a second radius
            here caused a light double-arc fringe). Eased, no bounce. */}
        {analyticsMounted&&(
          <div style={{position:"absolute",top:0,left:0,right:0,bottom:0,paddingBottom:analyticsBottom,boxSizing:"border-box",zIndex:10,overflow:"hidden",background:"#0b0e13",transform:analyticsSlid?"translateY(0)":"translateY(100%)",transition:`transform ${ANALYTICS_SLIDE_MS}ms cubic-bezier(.4,0,.2,1)`}}>
            <PostAnalyticsPanel post={post} platforms={platforms} statusFor={statusFor} onClose={closeAnalytics}/>
          </div>
        )}
      </div>
    </div>
  );
}

// ── Analytics Modal ─────────────────────────────────────────────────────
// Tier 1 analytics view: headline KPI strip, engagement time-series
// chart, per-platform breakdown, peak engagement time. Reads from
// /social-posts/:id/insights which aggregates social_post_insights
// rows captured periodically by the insights-poller worker.
//
// Layout:
//   ┌─ Header (Analytics · Listing addr · Window selector · X) ─┐
//   │  Platform tabs (IG | FB | TT)                              │
//   │  ┌─ KPI tiles ──────────────────────────────────────────┐ │
//   │  │ [Views] [Likes] [Comments] [Shares] [Saves] [Reach]  │ │
//   │  └──────────────────────────────────────────────────────┘ │
//   │  ┌─ Engagement chart (multi-metric over time) ──────────┐ │
//   │  │                                                       │ │
//   │  └──────────────────────────────────────────────────────┘ │
//   │  ┌─ Peak hour ───────┐  ┌─ Engagement rate ────────────┐ │
//   │  │                    │  │                              │ │
//   │  └────────────────────┘  └──────────────────────────────┘ │
//   └────────────────────────────────────────────────────────────┘
function AnalyticsModal({post,platforms,statusFor,onClose}){
  const [insights,setInsights]=React.useState(null);
  const [loading,setLoading]=React.useState(true);
  const [error,setError]=React.useState(null);
  const [window_,setWindow]=React.useState("30d");
  // NOTE: cross-post analytics (Top performers / Top listings / Top
  // hashtags / timing heatmap) moved OUT of this per-post modal into
  // SocialPerformanceReport (opened from the landing page) — they
  // aggregate across ALL the agent's posts, which isn't a per-post
  // question. This modal is now scoped to "how did THIS post do".
  // Default platform: first posted platform on the post.
  const postedPlatforms=React.useMemo(()=>{
    const ORDER={instagram:0,facebook:1,tiktok:2};
    return platforms.filter(pl=>statusFor(pl).state==="posted")
      .sort((a,b)=>(ORDER[a]??99)-(ORDER[b]??99));
  },[platforms,statusFor]);
  const [activePlatform,setActivePlatform]=React.useState(postedPlatforms[0]||"instagram");

  // Fetch insights when modal opens or window/platform changes.
  React.useEffect(()=>{
    let cancelled=false;
    setLoading(true);setError(null);
    (async()=>{
      try{
        if(!window.vSocialApi?.getInsights){throw new Error("API not available");}
        const data=await window.vSocialApi.getInsights(post.id,{platform:activePlatform,window:window_});
        if(!cancelled)setInsights(data);
      }catch(e){
        if(!cancelled)setError(e?.message||"Failed to load insights");
      }finally{
        if(!cancelled)setLoading(false);
      }
    })();
    return()=>{cancelled=true;};
  },[post.id,activePlatform,window_]);

  // Headline KPIs to display per platform. Whitelist ordering — these
  // are the metrics that matter to agents (engagement-focused) in a
  // consistent visual order across platforms. Less critical platform-
  // specific metrics (plays, total_interactions) hide unless requested.
  const KPI_ORDER={
    instagram:[
      {key:"reach",          label:"Reach",      sub:"Unique viewers"},
      {key:"plays",          label:"Plays",      sub:"Total video plays"},
      {key:"likes",          label:"Likes",      sub:""},
      {key:"comments",       label:"Comments",   sub:""},
      {key:"shares",         label:"Shares",     sub:""},
      {key:"saved",          label:"Saves",      sub:""},
    ],
    facebook:[
      {key:"total_video_impressions",  label:"Impressions",sub:"Total views (incl. repeats)"},
      {key:"total_video_views",        label:"Views",      sub:"Unique 3+ second views"},
      {key:"total_video_complete_views",label:"Completions",sub:"Watched to end"},
      {key:"likes",                    label:"Likes",      sub:""},
      {key:"comments",                 label:"Comments",   sub:""},
      {key:"reactions",                label:"Reactions",  sub:"All emoji reactions"},
    ],
    tiktok:[],  // Empty until TikTok insights API is wired (Tier 2).
  };
  const kpiSpec=KPI_ORDER[activePlatform]||[];

  // Map of metric → headline value, computed from insights.headline.
  // Latest-captured value per metric (insights.headline already gives us
  // exactly that).
  const headlineByMetric=React.useMemo(()=>{
    const m=new Map();
    for(const h of (insights?.headline||[])){m.set(h.metric,h.value);}
    return m;
  },[insights]);

  // Engagement rate = (likes + comments + shares + saves) / reach.
  // Standard formula across the industry. Falls back to plays if reach
  // is not available for that platform.
  const engagementRate=React.useMemo(()=>{
    const reach=headlineByMetric.get("reach")||headlineByMetric.get("total_video_views")||0;
    if(reach<=0)return null;
    const likes=headlineByMetric.get("likes")||0;
    const comments=headlineByMetric.get("comments")||0;
    const shares=headlineByMetric.get("shares")||0;
    const saves=headlineByMetric.get("saved")||headlineByMetric.get("reactions")||0;
    return (likes+comments+shares+saves)/reach*100;
  },[headlineByMetric]);

  // Time-series for the chart. We chart the 4 most-engaging metrics for
  // the selected platform — likes / comments / shares + reach (or plays).
  // The chart computes cumulative-to-delta as it renders so the curves
  // show new engagement per time bucket, not total cumulative counts.
  const CHART_METRICS={
    instagram:["likes","comments","shares","saved"],
    facebook:["likes","comments","reactions"],
    tiktok:[],
  };
  const seriesMetrics=(CHART_METRICS[activePlatform]||[]).filter(m=>(insights?.series||[]).some(s=>s.metric===m));
  const seriesForChart=seriesMetrics.map(m=>(insights?.series||[]).find(s=>s.metric===m)).filter(Boolean);

  // Window selector options. 'all' is implicit — we don't expose it on
  // the picker since 'all' would include very stale data the user
  // probably doesn't want by default.
  const WINDOWS=[
    {key:"24h",label:"Last 24 hours"},
    {key:"7d", label:"Last 7 days"},
    {key:"30d",label:"Last 30 days"},
  ];

  const PLATFORM_TINT={instagram:"#e1306c",facebook:"#1877f2",tiktok:"#000"};
  const tint=PLATFORM_TINT[activePlatform]||"#5a52e0";

  return (
    <div onClick={onClose} style={{position:"fixed",inset:0,zIndex:2100,background:"rgba(15,23,32,.7)",backdropFilter:"blur(8px)",WebkitBackdropFilter:"blur(8px)",display:"flex",alignItems:"center",justifyContent:"center",padding:24}}>
      <div onClick={e=>e.stopPropagation()} style={{background:"#fff",borderRadius:14,width:"100%",maxWidth:960,maxHeight:"calc(100vh - 48px)",display:"flex",flexDirection:"column",boxShadow:"0 30px 80px rgba(0,0,0,.5)",overflow:"hidden",animation:"v-fade-in .2s ease-out"}}>
        {/* Header */}
        <div style={{padding:"16px 22px",background:"linear-gradient(135deg, #5a52e0 0%, #8b5cf6 100%)",color:"#fff",display:"flex",alignItems:"center",gap:12}}>
          <Ic name="Signal" size={18}/>
          <div style={{display:"flex",flexDirection:"column"}}>
            <span style={{fontSize:12,fontWeight:700,letterSpacing:".4px",textTransform:"uppercase"}}>Analytics</span>
            <span style={{fontSize:11,opacity:.85,marginTop:1}}>{post.listingAddr}</span>
          </div>
          <div style={{marginLeft:"auto",display:"flex",alignItems:"center",gap:8}}>
            {/* Window selector */}
            <div style={{display:"inline-flex",background:"rgba(255,255,255,.15)",borderRadius:6,padding:2,gap:1}}>
              {WINDOWS.map(w=>(
                <button key={w.key} onClick={()=>setWindow(w.key)} style={{padding:"5px 10px",fontSize:11,fontWeight:600,border:"none",borderRadius:5,cursor:"pointer",background:window_===w.key?"rgba(255,255,255,.25)":"transparent",color:"#fff",letterSpacing:".2px",transition:"background .15s"}} onMouseEnter={e=>{if(window_!==w.key)e.currentTarget.style.background="rgba(255,255,255,.12)";}} onMouseLeave={e=>{if(window_!==w.key)e.currentTarget.style.background="transparent";}}>{w.label.replace("Last ","")}</button>
              ))}
            </div>
            <div onClick={onClose} style={{cursor:"pointer",color:"rgba(255,255,255,.85)",display:"flex",borderRadius:4,padding:4,transition:"all .15s"}} onMouseEnter={e=>{e.currentTarget.style.color="#fff";e.currentTarget.style.background="rgba(255,255,255,.15)";}} onMouseLeave={e=>{e.currentTarget.style.color="rgba(255,255,255,.85)";e.currentTarget.style.background="transparent";}}>
              <Ic name="X" size={16}/>
            </div>
          </div>
        </div>
        {/* Platform tabs */}
        {postedPlatforms.length>1&&(
          <div style={{display:"flex",gap:0,borderBottom:"1px solid #e5e7eb",background:"#fafafa"}}>
            {postedPlatforms.map(pl=>{
              const isActive=pl===activePlatform;
              const plTint=PLATFORM_TINT[pl];
              const plLabel=pl==="instagram"?"Instagram":pl==="facebook"?"Facebook":pl==="tiktok"?"TikTok":pl;
              return (
                <button key={pl} onClick={()=>setActivePlatform(pl)} style={{padding:"12px 20px",border:"none",background:"transparent",cursor:"pointer",display:"inline-flex",alignItems:"center",gap:8,fontSize:13,fontWeight:isActive?700:500,color:isActive?plTint:"#94a3b8",borderBottom:isActive?`2px solid ${plTint}`:"2px solid transparent",transition:"color .15s, border-color .15s",marginBottom:-1}}>
                  <span style={{color:isActive?plTint:"#94a3b8",display:"inline-flex"}}>
                    <PlatformGlyph platform={pl} size={14}/>
                  </span>
                  {plLabel}
                </button>
              );
            })}
          </div>
        )}
        {/* Body */}
        <div style={{flex:"1 1 auto",overflow:"auto",padding:"22px 24px",background:"#f8fafc"}}>
          {loading?(
            <div style={{padding:60,textAlign:"center",color:"#94a3b8",fontSize:13}}>Loading analytics…</div>
          ):error?(
            <div style={{padding:60,textAlign:"center",color:"#dc2626",fontSize:13}}>{error}</div>
          ):kpiSpec.length===0?(
            <div style={{padding:60,textAlign:"center",color:"#94a3b8",fontSize:13,lineHeight:1.6}}>
              <div style={{fontSize:32,marginBottom:8}}>📊</div>
              <div style={{fontWeight:600,color:"#475569",marginBottom:4}}>Analytics coming soon for this platform</div>
              <div>TikTok insights are pulled via a separate API that's part of our Tier 2 build.</div>
            </div>
          ):(
            <div style={{display:"flex",flexDirection:"column",gap:18}}>
              {/* KPI tiles strip */}
              <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit, minmax(140px, 1fr))",gap:10}}>
                {kpiSpec.map(k=>{
                  const v=headlineByMetric.get(k.key);
                  return (
                    <div key={k.key} style={{background:"#fff",border:"1px solid #e5e7eb",borderRadius:10,padding:"14px 16px",boxShadow:"0 1px 2px rgba(15,23,42,.04)"}}>
                      <div style={{fontSize:11,fontWeight:600,color:"#94a3b8",textTransform:"uppercase",letterSpacing:".4px",marginBottom:6}}>{k.label}</div>
                      <div style={{fontSize:24,fontWeight:700,color:"#0f172a",lineHeight:1.1}}>{fmtCount(v)}</div>
                      {k.sub&&<div style={{fontSize:10.5,color:"#94a3b8",marginTop:4}}>{k.sub}</div>}
                    </div>
                  );
                })}
              </div>
              {/* Engagement rate + Peak time row */}
              <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:10}}>
                <div style={{background:"#fff",border:"1px solid #e5e7eb",borderRadius:10,padding:"16px 18px"}}>
                  <div style={{fontSize:11,fontWeight:600,color:"#94a3b8",textTransform:"uppercase",letterSpacing:".4px",marginBottom:6}}>Engagement Rate</div>
                  <div style={{fontSize:28,fontWeight:700,color:tint,lineHeight:1.1}}>{engagementRate==null?"—":engagementRate.toFixed(2)+"%"}</div>
                  <div style={{fontSize:11,color:"#94a3b8",marginTop:6,lineHeight:1.4}}>Engagements ÷ reach. Industry benchmark: 1–3% is solid, 3–6% is strong, &gt;6% is exceptional.</div>
                </div>
                <div style={{background:"#fff",border:"1px solid #e5e7eb",borderRadius:10,padding:"16px 18px"}}>
                  <div style={{fontSize:11,fontWeight:600,color:"#94a3b8",textTransform:"uppercase",letterSpacing:".4px",marginBottom:6}}>Peak Engagement</div>
                  {(()=>{
                    // Find the hour with the most-recent delta peak across
                    // the likes series. Coarse but useful as a "when do
                    // posts pop" signal.
                    const likes=(insights?.series||[]).find(s=>s.metric==="likes");
                    if(!likes||likes.points.length<2)return <div style={{fontSize:14,color:"#94a3b8"}}>Not enough data yet</div>;
                    let peak={delta:0,t:null};
                    for(let i=1;i<likes.points.length;i++){
                      const d=likes.points[i].v-likes.points[i-1].v;
                      if(d>peak.delta){peak={delta:d,t:likes.points[i].t};}
                    }
                    if(!peak.t)return <div style={{fontSize:14,color:"#94a3b8"}}>Steady engagement</div>;
                    const dt=new Date(peak.t);
                    return (
                      <>
                        <div style={{fontSize:24,fontWeight:700,color:"#0f172a",lineHeight:1.1}}>{dt.toLocaleString("en-US",{weekday:"short",hour:"numeric"})}</div>
                        <div style={{fontSize:11,color:"#94a3b8",marginTop:6,lineHeight:1.4}}>+{fmtCount(peak.delta)} likes in this period — your top-performing window.</div>
                      </>
                    );
                  })()}
                </div>
              </div>
              {/* Time-series chart */}
              <div style={{background:"#fff",border:"1px solid #e5e7eb",borderRadius:10,padding:"16px 18px"}}>
                <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",marginBottom:14}}>
                  <div style={{fontSize:13,fontWeight:700,color:"#0f172a"}}>Engagement over time</div>
                  <div style={{display:"inline-flex",gap:12,fontSize:11,color:"#64748b"}}>
                    {seriesForChart.map((s,i)=>{
                      const c=["#5a52e0","#22c55e","#f59e0b","#ef4444"][i]||"#94a3b8";
                      const ml={likes:"Likes",comments:"Comments",shares:"Shares",saved:"Saves",reactions:"Reactions"};
                      return <span key={s.metric} style={{display:"inline-flex",alignItems:"center",gap:5}}><span style={{width:9,height:3,background:c,borderRadius:1,display:"inline-block"}}/>{ml[s.metric]||s.metric}</span>;
                    })}
                  </div>
                </div>
                {seriesForChart.length===0?(
                  <div style={{padding:30,textAlign:"center",color:"#94a3b8",fontSize:12}}>Not enough data yet — insights are pulled hourly and accumulate over time.</div>
                ):(()=>{
                  // Inline SVG multi-line chart. Width is responsive
                  // via viewBox + preserveAspectRatio=none on the x axis.
                  // Each series is plotted as cumulative-to-delta so the
                  // curve shows new engagement per time bucket rather
                  // than total counts.
                  const W=880,H=200,PAD={t:10,r:14,b:24,l:38};
                  const innerW=W-PAD.l-PAD.r,innerH=H-PAD.t-PAD.b;
                  // Convert each series to deltas.
                  const series=seriesForChart.map(s=>{
                    const pts=s.points;
                    const deltas=[];
                    for(let i=1;i<pts.length;i++){
                      deltas.push({t:new Date(pts[i].t).getTime(),v:Math.max(0,pts[i].v-pts[i-1].v)});
                    }
                    return {metric:s.metric,deltas};
                  });
                  // Find global time + value ranges across all series.
                  let tMin=Infinity,tMax=-Infinity,vMax=0;
                  for(const s of series){
                    for(const p of s.deltas){
                      if(p.t<tMin)tMin=p.t;
                      if(p.t>tMax)tMax=p.t;
                      if(p.v>vMax)vMax=p.v;
                    }
                  }
                  if(!isFinite(tMin)||tMax<=tMin)return <div style={{padding:30,textAlign:"center",color:"#94a3b8",fontSize:12}}>Not enough data yet.</div>;
                  const vTop=Math.max(5,Math.ceil(vMax*1.1));
                  const sx=t=>PAD.l+((t-tMin)/(tMax-tMin))*innerW;
                  const sy=v=>PAD.t+innerH-(v/vTop)*innerH;
                  const colors=["#5a52e0","#22c55e","#f59e0b","#ef4444"];
                  // X-axis tick labels: 4 evenly-spaced ticks.
                  const ticks=4;
                  const xTicks=Array.from({length:ticks+1},(_,i)=>tMin+(tMax-tMin)*(i/ticks));
                  // Y-axis ticks at 0, mid, top.
                  const yTicks=[0,Math.round(vTop/2),vTop];
                  return (
                    <svg width="100%" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" style={{height:200,display:"block"}}>
                      {/* Gridlines */}
                      {yTicks.map((v,i)=>(
                        <g key={i}>
                          <line x1={PAD.l} y1={sy(v)} x2={W-PAD.r} y2={sy(v)} stroke="#e5e7eb" strokeWidth="1"/>
                          <text x={PAD.l-6} y={sy(v)+4} fill="#94a3b8" fontSize="10" textAnchor="end" fontFamily="inherit">{fmtCount(v)}</text>
                        </g>
                      ))}
                      {/* X-axis labels */}
                      {xTicks.map((t,i)=>{
                        const dt=new Date(t);
                        return (
                          <text key={i} x={sx(t)} y={H-PAD.b+15} fill="#94a3b8" fontSize="10" textAnchor="middle" fontFamily="inherit">
                            {dt.toLocaleDateString("en-US",{month:"short",day:"numeric"})}
                          </text>
                        );
                      })}
                      {/* Series lines */}
                      {series.map((s,i)=>{
                        if(s.deltas.length<2)return null;
                        const d=s.deltas.map((p,idx)=>(idx===0?"M":"L")+sx(p.t)+","+sy(p.v)).join(" ");
                        return <path key={s.metric} d={d} stroke={colors[i]||"#94a3b8"} strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round"/>;
                      })}
                    </svg>
                  );
                })()}
              </div>
              {/* Cross-post analytics (Top performers / Top listings /
                  Top hashtags / timing heatmap) moved to
                  SocialPerformanceReport — see note at the top of this
                  component. This modal now ends with the post's own
                  metrics + the data-cadence footnote. */}
              {/* Footnote */}
              <div style={{fontSize:11,color:"#94a3b8",textAlign:"center",padding:"4px 0",lineHeight:1.5}}>
                Data is pulled hourly for the first 24 hours after publish, then every 6 hours. Some metrics may be delayed by the platform's own reporting cadence.
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ── Post Analytics Panel (dark, slide-up) ───────────────────────────
// The per-post analytics, restyled as a DARK panel that PostDetailPanel
// slides up from the bottom to cover the post-detail modal. Same content
// as the (now-legacy) AnalyticsModal — headline KPIs, engagement rate,
// peak engagement, trend chart — PLUS a performance-rank card that
// benchmarks this post against the agent's others. Embeddable: renders to
// fill its parent (no own backdrop); the parent owns positioning + the
// slide transform. Deep near-black bg with lifted cards so the numbers
// and the chart's bright lines pop.
function PostAnalyticsPanel({post,platforms,statusFor,onClose}){
  const BG="#0b0e13", CARD="#161c26", BORDER="#232c3a", TX="#f1f5f9", TXDIM="#94a3b8";
  const [insights,setInsights]=React.useState(null);
  const [loading,setLoading]=React.useState(true);
  const [error,setError]=React.useState(null);
  const [window_,setWindow]=React.useState("30d");
  // Leaderboard fetched purely to compute THIS post's rank among the
  // agent's posts for the window — we don't render the list here (that
  // lives in the landing-page Performance report). limit 50 (the
  // endpoint's max) so the post's true rank is found even when it's
  // outside the top few.
  const [leaderboard,setLeaderboard]=React.useState(null);
  const postedPlatforms=React.useMemo(()=>{
    const ORDER={instagram:0,facebook:1,tiktok:2};
    return platforms.filter(pl=>statusFor(pl).state==="posted").sort((a,b)=>(ORDER[a]??99)-(ORDER[b]??99));
  },[platforms,statusFor]);
  const [activePlatform,setActivePlatform]=React.useState(postedPlatforms[0]||"instagram");

  React.useEffect(()=>{
    let cancelled=false;setLoading(true);setError(null);
    (async()=>{
      try{
        if(!window.vSocialApi?.getInsights){throw new Error("API not available");}
        const data=await window.vSocialApi.getInsights(post.id,{platform:activePlatform,window:window_});
        if(!cancelled)setInsights(data);
      }catch(e){if(!cancelled)setError(e?.message||"Failed to load insights");}
      finally{if(!cancelled)setLoading(false);}
    })();
    return()=>{cancelled=true;};
  },[post.id,activePlatform,window_]);
  React.useEffect(()=>{
    let cancelled=false;
    (async()=>{
      try{
        if(!window.vSocialApi?.getInsightsLeaderboard)return;
        const data=await window.vSocialApi.getInsightsLeaderboard({window:window_,limit:50});
        if(!cancelled)setLeaderboard(data);
      }catch{/* rank is a nice-to-have, fail quiet */}
    })();
    return()=>{cancelled=true;};
  },[window_]);

  const KPI_ORDER={
    instagram:[
      {key:"reach",label:"Reach",sub:"Unique viewers"},
      {key:"plays",label:"Plays",sub:"Total video plays"},
      {key:"likes",label:"Likes",sub:""},
      {key:"comments",label:"Comments",sub:""},
      {key:"shares",label:"Shares",sub:""},
      {key:"saved",label:"Saves",sub:""},
    ],
    facebook:[
      {key:"total_video_impressions",label:"Impressions",sub:"Total views (incl. repeats)"},
      {key:"total_video_views",label:"Views",sub:"Unique 3+ second views"},
      {key:"total_video_complete_views",label:"Completions",sub:"Watched to end"},
      {key:"likes",label:"Likes",sub:""},
      {key:"comments",label:"Comments",sub:""},
      {key:"reactions",label:"Reactions",sub:"All emoji reactions"},
    ],
    tiktok:[],
  };
  const kpiSpec=KPI_ORDER[activePlatform]||[];
  // Small label icon per metric — boosts scannability (Meta/Buffer-style).
  const METRIC_ICON={
    reach:"Eye", plays:"Play", likes:"Heart", comments:"MessageCircle", shares:"Share2", saved:"Bookmark",
    total_video_impressions:"Eye", total_video_views:"Play", total_video_complete_views:"CheckCircle", reactions:"ThumbsUp",
  };
  const headlineByMetric=React.useMemo(()=>{
    const m=new Map();
    for(const h of (insights?.headline||[])){m.set(h.metric,h.value);}
    return m;
  },[insights]);
  const engagementRate=React.useMemo(()=>{
    const reach=headlineByMetric.get("reach")||headlineByMetric.get("total_video_views")||0;
    if(reach<=0)return null;
    const likes=headlineByMetric.get("likes")||0;
    const comments=headlineByMetric.get("comments")||0;
    const shares=headlineByMetric.get("shares")||0;
    const saves=headlineByMetric.get("saved")||headlineByMetric.get("reactions")||0;
    return (likes+comments+shares+saves)/reach*100;
  },[headlineByMetric]);
  // Rank + average engagement across the agent's posts for the window.
  // The leaderboard returns ONE row per post (its best-performing
  // platform), so this is a per-POST rank — match by postId only, not
  // postId+platform (there isn't a row for every platform a post went to).
  // That also means the rank is stable across the platform tabs, which is
  // correct: "how does this POST rank" isn't a per-platform question.
  const rankInfo=React.useMemo(()=>{
    const rows=leaderboard?.leaderboard||[];
    if(rows.length===0)return null;
    const mine=rows.find(r=>r.postId===post.id);
    const avg=rows.reduce((s,r)=>s+(r.engagementRate||0),0)/rows.length;
    return {rank:mine?mine.rank:null,total:rows.length,avg};
  },[leaderboard,post.id]);

  const CHART_METRICS={instagram:["likes","comments","shares","saved"],facebook:["likes","comments","reactions"],tiktok:[]};
  const seriesMetrics=(CHART_METRICS[activePlatform]||[]).filter(m=>(insights?.series||[]).some(s=>s.metric===m));
  const seriesForChart=seriesMetrics.map(m=>(insights?.series||[]).find(s=>s.metric===m)).filter(Boolean);

  const WINDOWS=[{key:"24h",label:"Last 24 hours"},{key:"7d",label:"Last 7 days"},{key:"30d",label:"Last 30 days"}];
  const PLATFORM_TINT={instagram:"#f472b6",facebook:"#60a5fa",tiktok:"#cbd5e1"};
  const tint=PLATFORM_TINT[activePlatform]||"#818cf8";

  return (
    <div style={{height:"100%",width:"100%",display:"flex",flexDirection:"column",background:BG,color:TX}}>
      {/* Header — dark bar with a down-chevron "back to post" control,
          title, window selector. */}
      <div style={{padding:"14px 18px",background:"#11161f",borderBottom:`1px solid ${BORDER}`,display:"flex",alignItems:"center",gap:12,flex:"0 0 auto"}}>
        <button onClick={onClose} title="Back to post"
          style={{width:30,height:30,borderRadius:8,border:`1px solid ${BORDER}`,background:"#0b0e13",color:TXDIM,display:"inline-flex",alignItems:"center",justifyContent:"center",cursor:"pointer",transition:"all .15s"}}
          onMouseEnter={e=>{e.currentTarget.style.color="#fff";e.currentTarget.style.borderColor="#3b4554";}}
          onMouseLeave={e=>{e.currentTarget.style.color=TXDIM;e.currentTarget.style.borderColor=BORDER;}}>
          <Ic name="ChevronDown" size={16}/>
        </button>
        <div style={{display:"flex",flexDirection:"column"}}>
          <span style={{fontSize:12,fontWeight:700,letterSpacing:".4px",textTransform:"uppercase",color:"#fff",display:"inline-flex",alignItems:"center",gap:7}}><Ic name="Signal" size={14}/> Analytics</span>
          <span style={{fontSize:11,color:TXDIM,marginTop:1}}>{post.listingAddr}</span>
        </div>
        <div style={{marginLeft:"auto",display:"inline-flex",background:"#0b0e13",border:`1px solid ${BORDER}`,borderRadius:7,padding:2,gap:1}}>
          {WINDOWS.map(w=>(
            <button key={w.key} onClick={()=>setWindow(w.key)} style={{padding:"5px 10px",fontSize:11,fontWeight:600,border:"none",borderRadius:5,cursor:"pointer",background:window_===w.key?"#2a3344":"transparent",color:window_===w.key?"#fff":TXDIM,letterSpacing:".2px",transition:"all .15s"}}>{w.label.replace("Last ","")}</button>
          ))}
        </div>
      </div>
      {/* Platform tabs — centered */}
      {postedPlatforms.length>1&&(
        <div style={{display:"flex",justifyContent:"center",borderBottom:`1px solid ${BORDER}`,background:"#0d121a",flex:"0 0 auto"}}>
          {postedPlatforms.map(pl=>{
            const isActive=pl===activePlatform;
            const plTint=PLATFORM_TINT[pl]||"#818cf8";
            const plLabel=pl==="instagram"?"Instagram":pl==="facebook"?"Facebook":pl==="tiktok"?"TikTok":pl;
            return (
              <button key={pl} onClick={()=>setActivePlatform(pl)} style={{padding:"11px 20px",border:"none",background:"transparent",cursor:"pointer",display:"inline-flex",alignItems:"center",gap:8,fontSize:13,fontWeight:isActive?700:500,color:isActive?"#fff":TXDIM,borderBottom:isActive?`2px solid ${plTint}`:"2px solid transparent",transition:"color .15s, border-color .15s",marginBottom:-1}}>
                <span style={{color:isActive?plTint:TXDIM,display:"inline-flex"}}><PlatformGlyph platform={pl} size={14}/></span>
                {plLabel}
              </button>
            );
          })}
        </div>
      )}
      {/* Body */}
      <div style={{flex:"1 1 auto",overflow:"auto",padding:"20px 22px"}}>
        {loading?(
          <div style={{padding:60,textAlign:"center",color:TXDIM,fontSize:13}}>Loading analytics…</div>
        ):error?(
          <div style={{padding:60,textAlign:"center",color:"#f87171",fontSize:13}}>{error}</div>
        ):kpiSpec.length===0?(
          <div style={{padding:60,textAlign:"center",color:TXDIM,fontSize:13,lineHeight:1.6}}>
            <div style={{fontSize:32,marginBottom:8}}>📊</div>
            <div style={{fontWeight:600,color:"#cbd5e1",marginBottom:4}}>Analytics coming soon for this platform</div>
            <div>TikTok insights are pulled via a separate API that's part of our Tier 2 build.</div>
          </div>
        ):(
          <div style={{display:"flex",flexDirection:"column",gap:16}}>
            {/* KPI tiles — all six on ONE row (no orphaned Saves). Icon +
                label per Meta/Buffer convention. */}
            <div style={{display:"grid",gridTemplateColumns:`repeat(${Math.max(kpiSpec.length,1)}, minmax(0, 1fr))`,gap:10}}>
              {kpiSpec.map(k=>{
                const v=headlineByMetric.get(k.key);
                const icon=METRIC_ICON[k.key];
                return (
                  <div key={k.key} style={{background:CARD,border:`1px solid ${BORDER}`,borderRadius:10,padding:"13px 14px"}}>
                    <div style={{display:"flex",alignItems:"center",gap:5,marginBottom:6,color:TXDIM}}>
                      {icon&&<span style={{display:"inline-flex"}}><Ic name={icon} size={11}/></span>}
                      <span style={{fontSize:10.5,fontWeight:600,textTransform:"uppercase",letterSpacing:".4px"}}>{k.label}</span>
                    </div>
                    <div style={{fontSize:23,fontWeight:700,color:"#fff",lineHeight:1.1}}>{fmtCount(v)}</div>
                    {k.sub&&<div style={{fontSize:10,color:TXDIM,marginTop:4,lineHeight:1.3}}>{k.sub}</div>}
                  </div>
                );
              })}
            </div>
            {/* Engagement rate · Performance rank · Peak engagement */}
            <div style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:10}}>
              <div style={{background:CARD,border:`1px solid ${BORDER}`,borderRadius:10,padding:"16px 18px"}}>
                <div style={{fontSize:11,fontWeight:600,color:TXDIM,textTransform:"uppercase",letterSpacing:".4px",marginBottom:6}}>Engagement Rate</div>
                <div style={{fontSize:28,fontWeight:700,color:tint,lineHeight:1.1}}>{engagementRate==null?"—":engagementRate.toFixed(2)+"%"}</div>
                <div style={{fontSize:11,color:TXDIM,marginTop:6,lineHeight:1.4}}>{
                  engagementRate==null?"Engagements ÷ reach.":
                  rankInfo&&rankInfo.avg>0?(engagementRate>=rankInfo.avg
                    ?`${(engagementRate/rankInfo.avg).toFixed(1)}× your ${rankInfo.avg.toFixed(1)}% average — above par.`
                    :`Below your ${rankInfo.avg.toFixed(1)}% average this period.`)
                  :"Engagements ÷ reach. 1–3% solid, 3–6% strong, >6% exceptional."
                }</div>
              </div>
              {/* Performance rank — benchmarks this post vs the agent's
                  others for the window. #1 gets a gold "Top performer". */}
              <div style={{background:CARD,border:`1px solid ${BORDER}`,borderRadius:10,padding:"16px 18px"}}>
                <div style={{fontSize:11,fontWeight:600,color:TXDIM,textTransform:"uppercase",letterSpacing:".4px",marginBottom:6}}>Performance Rank</div>
                {(()=>{
                  if(!rankInfo||rankInfo.rank==null)return <div style={{fontSize:14,color:TXDIM,marginTop:4}}>Not enough data yet</div>;
                  const isTop=rankInfo.rank===1;
                  return (
                    <>
                      <div style={{fontSize:28,fontWeight:700,lineHeight:1.1,color:isTop?"#fbbf24":"#fff",display:"inline-flex",alignItems:"baseline",gap:6}}>
                        {isTop&&<span style={{fontSize:20}}>🏆</span>}#{rankInfo.rank}
                        <span style={{fontSize:13,fontWeight:600,color:TXDIM}}>of {rankInfo.total}</span>
                      </div>
                      <div style={{fontSize:11,color:isTop?"#fbbf24":TXDIM,marginTop:6,lineHeight:1.4}}>{isTop?"Your top performer this period.":"By engagement rate, across your posts this period."}</div>
                    </>
                  );
                })()}
              </div>
              <div style={{background:CARD,border:`1px solid ${BORDER}`,borderRadius:10,padding:"16px 18px"}}>
                <div style={{fontSize:11,fontWeight:600,color:TXDIM,textTransform:"uppercase",letterSpacing:".4px",marginBottom:6}}>Peak Engagement</div>
                {(()=>{
                  const likes=(insights?.series||[]).find(s=>s.metric==="likes");
                  if(!likes||likes.points.length<2)return <div style={{fontSize:14,color:TXDIM,marginTop:4}}>Not enough data yet</div>;
                  let peak={delta:0,t:null};
                  for(let i=1;i<likes.points.length;i++){
                    const d=likes.points[i].v-likes.points[i-1].v;
                    if(d>peak.delta){peak={delta:d,t:likes.points[i].t};}
                  }
                  if(!peak.t)return <div style={{fontSize:14,color:TXDIM,marginTop:4}}>Steady engagement</div>;
                  const dt=new Date(peak.t);
                  return (
                    <>
                      <div style={{fontSize:24,fontWeight:700,color:"#fff",lineHeight:1.1}}>{dt.toLocaleString("en-US",{weekday:"short",hour:"numeric"})}</div>
                      <div style={{fontSize:11,color:TXDIM,marginTop:6,lineHeight:1.4}}>+{fmtCount(peak.delta)} likes — your top window.</div>
                    </>
                  );
                })()}
              </div>
            </div>
            {/* Trend chart */}
            <div style={{background:CARD,border:`1px solid ${BORDER}`,borderRadius:10,padding:"16px 18px"}}>
              <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",marginBottom:14}}>
                <div style={{fontSize:13,fontWeight:700,color:"#fff"}}>Engagement over time</div>
                <div style={{display:"inline-flex",gap:12,fontSize:11,color:TXDIM}}>
                  {seriesForChart.map((s,i)=>{
                    const c=["#818cf8","#4ade80","#fbbf24","#f87171"][i]||"#94a3b8";
                    const ml={likes:"Likes",comments:"Comments",shares:"Shares",saved:"Saves",reactions:"Reactions"};
                    return <span key={s.metric} style={{display:"inline-flex",alignItems:"center",gap:5}}><span style={{width:9,height:3,background:c,borderRadius:1,display:"inline-block"}}/>{ml[s.metric]||s.metric}</span>;
                  })}
                </div>
              </div>
              {seriesForChart.length===0?(
                <div style={{padding:30,textAlign:"center",color:TXDIM,fontSize:12}}>Not enough data yet — insights are pulled hourly and accumulate over time.</div>
              ):(()=>{
                const W=880,H=200,PAD={t:10,r:14,b:24,l:38};
                const innerW=W-PAD.l-PAD.r,innerH=H-PAD.t-PAD.b;
                const series=seriesForChart.map(s=>{
                  const pts=s.points;const deltas=[];
                  for(let i=1;i<pts.length;i++){deltas.push({t:new Date(pts[i].t).getTime(),v:Math.max(0,pts[i].v-pts[i-1].v)});}
                  return {metric:s.metric,deltas};
                });
                let tMin=Infinity,tMax=-Infinity,vMax=0;
                for(const s of series){for(const p of s.deltas){if(p.t<tMin)tMin=p.t;if(p.t>tMax)tMax=p.t;if(p.v>vMax)vMax=p.v;}}
                if(!isFinite(tMin)||tMax<=tMin)return <div style={{padding:30,textAlign:"center",color:TXDIM,fontSize:12}}>Not enough data yet.</div>;
                const vTop=Math.max(5,Math.ceil(vMax*1.1));
                const sx=t=>PAD.l+((t-tMin)/(tMax-tMin))*innerW;
                const sy=v=>PAD.t+innerH-(v/vTop)*innerH;
                const colors=["#818cf8","#4ade80","#fbbf24","#f87171"];
                const ticks=4;
                const xTicks=Array.from({length:ticks+1},(_,i)=>tMin+(tMax-tMin)*(i/ticks));
                const yTicks=[0,Math.round(vTop/2),vTop];
                return (
                  <svg width="100%" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" style={{height:200,display:"block"}}>
                    {yTicks.map((v,i)=>(
                      <g key={i}>
                        <line x1={PAD.l} y1={sy(v)} x2={W-PAD.r} y2={sy(v)} stroke="#232c3a" strokeWidth="1"/>
                        <text x={PAD.l-6} y={sy(v)+4} fill="#94a3b8" fontSize="10" textAnchor="end" fontFamily="inherit">{fmtCount(v)}</text>
                      </g>
                    ))}
                    {xTicks.map((t,i)=>{
                      const dt=new Date(t);
                      return <text key={i} x={sx(t)} y={H-PAD.b+15} fill="#94a3b8" fontSize="10" textAnchor="middle" fontFamily="inherit">{dt.toLocaleDateString("en-US",{month:"short",day:"numeric"})}</text>;
                    })}
                    {series.map((s,i)=>{
                      if(s.deltas.length<2)return null;
                      const d=s.deltas.map((p,idx)=>(idx===0?"M":"L")+sx(p.t)+","+sy(p.v)).join(" ");
                      return <path key={s.metric} d={d} stroke={colors[i]||"#94a3b8"} strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round"/>;
                    })}
                  </svg>
                );
              })()}
            </div>
            {/* Footnote */}
            <div style={{fontSize:11,color:TXDIM,textAlign:"center",padding:"4px 0",lineHeight:1.5}}>
              Data is pulled hourly for the first 24 hours after publish, then every 6 hours. Some metrics may be delayed by the platform's own reporting cadence.
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// ── Performance Report (cross-post analytics) ───────────────────────
// The agent-wide / portfolio analytics: Top performers, Top listings,
// Top hashtags, and the best-time-to-post heatmap. These aggregate across
// ALL the agent's posts, so they live HERE (opened from the landing page)
// rather than inside a single post's AnalyticsModal — that modal is now
// scoped to "how did THIS post do" only.
//
// Optional `currentPostId` / `currentListingId` / `currentCaption` props
// let a caller highlight the row/tags belonging to a specific post (so
// this same report could be opened from a post context later). When
// omitted (the landing-page case) nothing is highlighted — it's a pure
// portfolio view.
function SocialPerformanceReport({onClose,currentPostId,currentListingId,currentCaption}){
  const [window_,setWindow]=React.useState("30d");
  const [leaderboard,setLeaderboard]=React.useState(null);
  const [leaderLoading,setLeaderLoading]=React.useState(true);
  const [listingsRanking,setListingsRanking]=React.useState(null);
  const [listingsLoading,setListingsLoading]=React.useState(true);
  const [hashtagsRanking,setHashtagsRanking]=React.useState(null);
  const [hashtagsLoading,setHashtagsLoading]=React.useState(true);
  const [timingData,setTimingData]=React.useState(null);
  const [timingLoading,setTimingLoading]=React.useState(true);

  // Each ranking is an independent fail-quiet call so a backend hiccup on
  // one section doesn't block the rest. All refetch on window change.
  React.useEffect(()=>{
    let cancelled=false;setLeaderLoading(true);
    (async()=>{
      try{
        if(!window.vSocialApi?.getInsightsLeaderboard)return;
        const data=await window.vSocialApi.getInsightsLeaderboard({window:window_,limit:5});
        if(!cancelled)setLeaderboard(data);
      }catch{/* nice-to-have, fail quiet */}
      finally{if(!cancelled)setLeaderLoading(false);}
    })();
    return()=>{cancelled=true;};
  },[window_]);
  React.useEffect(()=>{
    let cancelled=false;setListingsLoading(true);
    (async()=>{
      try{
        if(!window.vSocialApi?.getInsightsListings)return;
        const data=await window.vSocialApi.getInsightsListings({window:window_,limit:5});
        if(!cancelled)setListingsRanking(data);
      }catch{/* fail quiet */}
      finally{if(!cancelled)setListingsLoading(false);}
    })();
    return()=>{cancelled=true;};
  },[window_]);
  React.useEffect(()=>{
    let cancelled=false;setHashtagsLoading(true);
    (async()=>{
      try{
        if(!window.vSocialApi?.getInsightsHashtags)return;
        const data=await window.vSocialApi.getInsightsHashtags({window:window_,limit:8});
        if(!cancelled)setHashtagsRanking(data);
      }catch{/* fail quiet */}
      finally{if(!cancelled)setHashtagsLoading(false);}
    })();
    return()=>{cancelled=true;};
  },[window_]);
  React.useEffect(()=>{
    let cancelled=false;setTimingLoading(true);
    (async()=>{
      try{
        if(!window.vSocialApi?.getInsightsTiming)return;
        const data=await window.vSocialApi.getInsightsTiming({window:window_});
        if(!cancelled)setTimingData(data);
      }catch{/* fail quiet */}
      finally{if(!cancelled)setTimingLoading(false);}
    })();
    return()=>{cancelled=true;};
  },[window_]);

  const WINDOWS=[
    {key:"24h",label:"Last 24 hours"},
    {key:"7d", label:"Last 7 days"},
    {key:"30d",label:"Last 30 days"},
  ];
  const allLoaded=!leaderLoading&&!listingsLoading&&!hashtagsLoading&&!timingLoading;
  const anyData=(leaderboard?.leaderboard?.length||0)
    +(listingsRanking?.listings?.length||0)
    +(hashtagsRanking?.hashtags?.length||0)
    +(timingData?.heatmap?.length||0)>0;

  return (
    <div onClick={onClose} style={{position:"fixed",inset:0,zIndex:2100,background:"rgba(15,23,32,.7)",backdropFilter:"blur(8px)",WebkitBackdropFilter:"blur(8px)",display:"flex",alignItems:"center",justifyContent:"center",padding:24}}>
      <div onClick={e=>e.stopPropagation()} style={{background:"#fff",borderRadius:14,width:"100%",maxWidth:960,maxHeight:"calc(100vh - 48px)",display:"flex",flexDirection:"column",boxShadow:"0 30px 80px rgba(0,0,0,.5)",overflow:"hidden",animation:"v-fade-in .2s ease-out"}}>
        {/* Header */}
        <div style={{padding:"16px 22px",background:"linear-gradient(135deg, #5a52e0 0%, #8b5cf6 100%)",color:"#fff",display:"flex",alignItems:"center",gap:12}}>
          <Ic name="Signal" size={18}/>
          <div style={{display:"flex",flexDirection:"column"}}>
            <span style={{fontSize:12,fontWeight:700,letterSpacing:".4px",textTransform:"uppercase"}}>Performance</span>
            <span style={{fontSize:11,opacity:.85,marginTop:1}}>Across all your posts</span>
          </div>
          <div style={{marginLeft:"auto",display:"flex",alignItems:"center",gap:8}}>
            <div style={{display:"inline-flex",background:"rgba(255,255,255,.15)",borderRadius:6,padding:2,gap:1}}>
              {WINDOWS.map(w=>(
                <button key={w.key} onClick={()=>setWindow(w.key)} style={{padding:"5px 10px",fontSize:11,fontWeight:600,border:"none",borderRadius:5,cursor:"pointer",background:window_===w.key?"rgba(255,255,255,.25)":"transparent",color:"#fff",letterSpacing:".2px",transition:"background .15s"}} onMouseEnter={e=>{if(window_!==w.key)e.currentTarget.style.background="rgba(255,255,255,.12)";}} onMouseLeave={e=>{if(window_!==w.key)e.currentTarget.style.background="transparent";}}>{w.label.replace("Last ","")}</button>
              ))}
            </div>
            <div onClick={onClose} style={{cursor:"pointer",color:"rgba(255,255,255,.85)",display:"flex",borderRadius:4,padding:4,transition:"all .15s"}} onMouseEnter={e=>{e.currentTarget.style.color="#fff";e.currentTarget.style.background="rgba(255,255,255,.15)";}} onMouseLeave={e=>{e.currentTarget.style.color="rgba(255,255,255,.85)";e.currentTarget.style.background="transparent";}}>
              <Ic name="X" size={16}/>
            </div>
          </div>
        </div>
        {/* Body */}
        <div style={{flex:"1 1 auto",overflow:"auto",padding:"22px 24px",background:"#f8fafc"}}>
          {!allLoaded&&!anyData?(
            <div style={{padding:60,textAlign:"center",color:"#94a3b8",fontSize:13}}>Loading analytics…</div>
          ):allLoaded&&!anyData?(
            <div style={{padding:60,textAlign:"center",color:"#94a3b8",fontSize:13,lineHeight:1.6}}>
              <div style={{fontSize:32,marginBottom:8}}>📊</div>
              <div style={{fontWeight:600,color:"#475569",marginBottom:4}}>No performance data yet</div>
              <div>Insights are pulled hourly after a post publishes and accumulate over time. Publish a few posts and check back.</div>
            </div>
          ):(
            <div style={{display:"flex",flexDirection:"column",gap:18}}>
              {/* Top performers — cross-post ranking by engagement rate. */}
              {(()=>{
                if(leaderLoading)return null;
                const rows=leaderboard?.leaderboard||[];
                if(rows.length===0)return null;
                return (
                  <div style={{background:"#fff",border:"1px solid #e5e7eb",borderRadius:10,padding:"16px 18px"}}>
                    <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",marginBottom:14}}>
                      <div style={{fontSize:13,fontWeight:700,color:"#0f172a"}}>Top performers</div>
                      <div style={{fontSize:10.5,color:"#94a3b8"}}>Your top {rows.length} posts by engagement rate · {window_==="7d"?"last 7 days":window_==="30d"?"last 30 days":window_==="90d"?"last 90 days":"last 24 hours"}</div>
                    </div>
                    <div style={{display:"flex",flexDirection:"column",gap:6}}>
                      {rows.map(r=>{
                        const isCurrent=currentPostId&&r.postId===currentPostId;
                        const PLAT={instagram:{c:"#e1306c",l:"IG"},facebook:{c:"#1877f2",l:"FB"},tiktok:{c:"#000",l:"TT"}};
                        const pl=PLAT[r.platform]||{c:"#94a3b8",l:r.platform};
                        return (
                          <div key={r.postId+r.platform} style={{display:"grid",gridTemplateColumns:"auto 36px 1fr auto auto",alignItems:"center",gap:12,padding:"10px 12px",borderRadius:8,background:isCurrent?"rgba(90,82,224,.08)":"#f8fafc",border:isCurrent?"1px solid #c7d2fe":"1px solid transparent",transition:"background .15s"}}>
                            <div style={{fontSize:13,fontWeight:700,color:isCurrent?"#5a52e0":"#64748b",width:18,textAlign:"center"}}>{r.rank}</div>
                            <div style={{width:36,height:36,borderRadius:6,overflow:"hidden",background:"#1c2740",backgroundImage:r.primaryPhoto?`url("${r.primaryPhoto}")`:"none",backgroundSize:"cover",backgroundPosition:"center"}}/>
                            <div style={{minWidth:0,overflow:"hidden"}}>
                              <div style={{fontSize:12.5,fontWeight:600,color:"#0f172a",whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>{r.listingAddr||"—"}{isCurrent&&<span style={{marginLeft:8,fontSize:10,fontWeight:700,color:"#5a52e0",letterSpacing:".3px",textTransform:"uppercase"}}>This post</span>}</div>
                              <div style={{fontSize:10.5,color:"#94a3b8",marginTop:1,display:"inline-flex",alignItems:"center",gap:5}}>
                                <span style={{display:"inline-flex",alignItems:"center",gap:3,color:pl.c}}>
                                  <PlatformGlyph platform={r.platform} size={10}/>
                                  {pl.l}
                                </span>
                                <span style={{opacity:.5}}>·</span>
                                <span>{fmtCount(r.reach)} reach</span>
                                <span style={{opacity:.5}}>·</span>
                                <span>{fmtCount(r.likes+r.comments+r.shares+r.saves)} engagements</span>
                              </div>
                            </div>
                            <div style={{fontSize:14,fontWeight:700,color:isCurrent?"#5a52e0":"#0f172a",textAlign:"right",minWidth:64}}>{r.engagementRate.toFixed(2)}%</div>
                            <div style={{fontSize:10,color:"#94a3b8",fontWeight:600,letterSpacing:".3px",textTransform:"uppercase"}}>Eng. rate</div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })()}
              {/* Top listings — posts aggregated by property. */}
              {(()=>{
                if(listingsLoading)return null;
                const rows=listingsRanking?.listings||[];
                if(rows.length===0)return null;
                return (
                  <div style={{background:"#fff",border:"1px solid #e5e7eb",borderRadius:10,padding:"16px 18px"}}>
                    <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",marginBottom:14}}>
                      <div style={{fontSize:13,fontWeight:700,color:"#0f172a"}}>Top listings</div>
                      <div style={{fontSize:10.5,color:"#94a3b8"}}>By total engagement across all posts for the listing</div>
                    </div>
                    <div style={{display:"flex",flexDirection:"column",gap:6}}>
                      {rows.map((r,i)=>{
                        const isCurrent=currentListingId&&r.listingId===currentListingId;
                        return (
                          <div key={r.listingId} style={{display:"grid",gridTemplateColumns:"auto 36px 1fr auto auto",alignItems:"center",gap:12,padding:"10px 12px",borderRadius:8,background:isCurrent?"rgba(90,82,224,.08)":"#f8fafc",border:isCurrent?"1px solid #c7d2fe":"1px solid transparent"}}>
                            <div style={{fontSize:13,fontWeight:700,color:isCurrent?"#5a52e0":"#64748b",width:18,textAlign:"center"}}>{i+1}</div>
                            <div style={{width:36,height:36,borderRadius:6,overflow:"hidden",background:"#1c2740",backgroundImage:r.primaryPhoto?`url("${r.primaryPhoto}")`:"none",backgroundSize:"cover",backgroundPosition:"center"}}/>
                            <div style={{minWidth:0,overflow:"hidden"}}>
                              <div style={{fontSize:12.5,fontWeight:600,color:"#0f172a",whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>{r.listingAddr||"—"}{isCurrent&&<span style={{marginLeft:8,fontSize:10,fontWeight:700,color:"#5a52e0",letterSpacing:".3px",textTransform:"uppercase"}}>This listing</span>}</div>
                              <div style={{fontSize:10.5,color:"#94a3b8",marginTop:1,display:"inline-flex",alignItems:"center",gap:5}}>
                                <span>{r.postCount} {r.postCount===1?"post":"posts"}</span>
                                <span style={{opacity:.5}}>·</span>
                                <span>{fmtCount(r.totalReach)} total reach</span>
                                <span style={{opacity:.5}}>·</span>
                                <span>{fmtCount(r.totalEng)} engagements</span>
                              </div>
                            </div>
                            <div style={{fontSize:14,fontWeight:700,color:isCurrent?"#5a52e0":"#0f172a",textAlign:"right",minWidth:64}}>{r.avgEngagementRate.toFixed(2)}%</div>
                            <div style={{fontSize:10,color:"#94a3b8",fontWeight:600,letterSpacing:".3px",textTransform:"uppercase"}}>Avg. rate</div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })()}
              {/* Top hashtags — content-strategy lens. */}
              {(()=>{
                if(hashtagsLoading)return null;
                const rows=hashtagsRanking?.hashtags||[];
                if(rows.length===0)return null;
                const currentTags=new Set();
                const cap=(currentCaption||"").toLowerCase();
                let m;
                const re=/#([a-z0-9_]+)/g;
                while((m=re.exec(cap))!==null){currentTags.add(m[1]);}
                return (
                  <div style={{background:"#fff",border:"1px solid #e5e7eb",borderRadius:10,padding:"16px 18px"}}>
                    <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",marginBottom:14}}>
                      <div style={{fontSize:13,fontWeight:700,color:"#0f172a"}}>Top hashtags</div>
                      <div style={{fontSize:10.5,color:"#94a3b8"}}>Hashtags ranked by average reach across the posts that used them</div>
                    </div>
                    <div style={{display:"flex",flexWrap:"wrap",gap:8}}>
                      {rows.map(r=>{
                        const inCurrent=currentTags.has(r.tag);
                        return (
                          <div key={r.tag} style={{display:"inline-flex",alignItems:"center",gap:8,padding:"8px 12px",borderRadius:8,background:inCurrent?"rgba(90,82,224,.08)":"#f8fafc",border:inCurrent?"1px solid #c7d2fe":"1px solid #e5e7eb"}}>
                            <span style={{fontSize:12.5,fontWeight:700,color:inCurrent?"#5a52e0":"#0f172a"}}>#{r.tag}</span>
                            <span style={{fontSize:10.5,color:"#94a3b8"}}>{fmtCount(r.avgReach)} avg reach · {r.avgEngagementRate.toFixed(1)}% rate · {r.postCount} {r.postCount===1?"post":"posts"}</span>
                            {inCurrent&&<span style={{fontSize:9,fontWeight:700,color:"#5a52e0",letterSpacing:".3px",textTransform:"uppercase",padding:"2px 6px",background:"rgba(90,82,224,.12)",borderRadius:4}}>In this post</span>}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })()}
              {/* Best time to post heatmap — 7×24 grid across all posts. */}
              {(()=>{
                if(timingLoading)return null;
                const cells=timingData?.heatmap||[];
                if(cells.length===0)return null;
                const grid=Array.from({length:7},()=>Array(24).fill(0));
                for(const c of cells){grid[c.dayOfWeek][c.hour]=c.engagement;}
                let maxV=0;
                for(let d=0;d<7;d++)for(let h=0;h<24;h++)if(grid[d][h]>maxV)maxV=grid[d][h];
                if(maxV===0)return null;
                const DAYS=["Sun","Mon","Tue","Wed","Thu","Fri","Sat"];
                const peakDow=timingData.peakDayOfWeek;
                const peakHour=timingData.peakHour;
                const peakValue=timingData.peakValue;
                const fmtHour=(h)=>{const m=h%12;return (m===0?12:m)+(h<12?"a":"p");};
                const cellColor=(v)=>{
                  if(v===0)return"#f8fafc";
                  const t=Math.pow(v/maxV,0.5);
                  const lightness=Math.round(96-t*46);
                  return `hsl(244, 70%, ${lightness}%)`;
                };
                return (
                  <div style={{background:"#fff",border:"1px solid #e5e7eb",borderRadius:10,padding:"16px 18px"}}>
                    <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",marginBottom:6}}>
                      <div style={{fontSize:13,fontWeight:700,color:"#0f172a"}}>When your audience engages</div>
                      <div style={{fontSize:10.5,color:"#94a3b8"}}>Day × hour · darker = more engagement</div>
                    </div>
                    <div style={{fontSize:11.5,color:"#475569",marginBottom:14,lineHeight:1.5}}>
                      Peak activity: <span style={{fontWeight:700,color:"#5a52e0"}}>{DAYS[peakDow]} at {fmtHour(peakHour)}</span>{" "}— {fmtCount(peakValue)} engagements happened in that window. Schedule new posts a couple hours before this for your best shot at the wave.
                    </div>
                    <div style={{display:"grid",gridTemplateColumns:"34px repeat(24, 1fr)",gap:2,fontSize:9}}>
                      <div/>
                      {Array.from({length:24},(_,h)=>(
                        <div key={"hh_"+h} style={{textAlign:"center",color:"#94a3b8",fontWeight:600,paddingBottom:4}}>
                          {h%3===0?fmtHour(h):""}
                        </div>
                      ))}
                      {DAYS.map((d,dow)=>(
                        <React.Fragment key={"row_"+dow}>
                          <div style={{textAlign:"right",color:"#64748b",fontWeight:600,paddingRight:6,display:"flex",alignItems:"center",justifyContent:"flex-end",fontSize:10}}>{d}</div>
                          {Array.from({length:24},(_,h)=>{
                            const v=grid[dow][h];
                            const isPeak=dow===peakDow&&h===peakHour;
                            return (
                              <div key={"cell_"+dow+"_"+h}
                                   title={`${d} ${fmtHour(h)} · ${fmtCount(v)} engagements`}
                                   style={{height:18,borderRadius:3,background:cellColor(v),border:isPeak?"1.5px solid #5a52e0":"1px solid transparent",cursor:"default",transition:"transform .12s",position:"relative"}}
                                   onMouseEnter={e=>{e.currentTarget.style.transform="scale(1.4)";e.currentTarget.style.zIndex="2";}}
                                   onMouseLeave={e=>{e.currentTarget.style.transform="";e.currentTarget.style.zIndex="";}}
                              />
                            );
                          })}
                        </React.Fragment>
                      ))}
                    </div>
                    <div style={{display:"inline-flex",alignItems:"center",gap:6,marginTop:12,fontSize:10.5,color:"#94a3b8"}}>
                      <span>Less</span>
                      {[0.1,0.3,0.5,0.7,0.9].map((t,i)=>(
                        <div key={i} style={{width:18,height:10,borderRadius:2,background:`hsl(244, 70%, ${Math.round(96-t*46)}%)`}}/>
                      ))}
                      <span>More</span>
                    </div>
                  </div>
                );
              })()}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ── Recent-posts filters bar ───────────────────────────────────────
// Sits above the grid. Two pieces:
//   • Status chips — All / Drafts / Rendering / Ready / Scheduled /
//     Past due — each with a colored dot + live count. Click to filter.
//   • Search input — filters posts by listing address (case-insensitive
//     contains match). Sits flush right.
// Filter state lives in SocialMarketingPage so URL sharing / persistence
// can land later. v1: in-memory only.
function SocialPostFilters({statusFilter,onStatusChange,query,onQueryChange,counts,onOpenReport}){
  const TABS=[
    {key:"all",      label:"All",       color:"#5a52e0"},
    {key:"draft",    label:"Drafts",    color:"#64748b"},
    {key:"rendering",label:"Creating",  color:"#f59e0b"},
    {key:"created",  label:"Created",   color:"#16a34a"},
    {key:"scheduled",label:"Scheduled", color:"#b45309"},
    {key:"pastdue",  label:"Past due",  color:"#dc2626"},
  ];
  return (
    <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",gap:14,marginBottom:14,flexWrap:"wrap"}}>
      <div style={{display:"flex",gap:6,flexWrap:"wrap"}}>
        {TABS.map(t=>{
          const active=statusFilter===t.key;
          const count=counts[t.key]||0;
          // Hide chips with zero count EXCEPT "all" (always visible) and
          // the currently active chip (otherwise filtering down to a
          // category that then becomes 0 would yank the chip out from
          // under the user's click).
          if(count===0&&t.key!=="all"&&!active)return null;
          return (
            <button key={t.key} onClick={()=>onStatusChange(t.key)} style={{
              padding:"6px 12px",
              background:active?"#fff":"transparent",
              color:active?"#0f1720":"#64748b",
              border:"1px solid "+(active?"#5a52e0":"#e2e8f0"),
              borderRadius:20,
              fontSize:11.5,
              fontWeight:active?700:600,
              cursor:"pointer",
              transition:"all .15s",
              display:"inline-flex",alignItems:"center",gap:6,
              boxShadow:active?"0 2px 8px rgba(90,82,224,.15)":"none",
            }} onMouseEnter={e=>{if(!active)e.currentTarget.style.borderColor="#cbd5e1";}} onMouseLeave={e=>{if(!active)e.currentTarget.style.borderColor="#e2e8f0";}}>
              <span style={{width:7,height:7,borderRadius:"50%",background:t.color}}/>
              <span>{t.label}</span>
              <span style={{fontSize:10,color:active?"#5a52e0":"#94a3b8",fontWeight:700,minWidth:12,textAlign:"center"}}>{count}</span>
            </button>
          );
        })}
      </div>
      {/* Right group: search + the Performance (cross-post report) button,
          kept together on the controls row so they don't each claim a line. */}
      <div style={{display:"flex",alignItems:"center",gap:10,flex:"0 0 auto"}}>
      <div style={{position:"relative",flex:"0 0 auto",minWidth:200,maxWidth:280}}>
        <span style={{position:"absolute",top:"50%",left:10,transform:"translateY(-50%)",display:"flex",pointerEvents:"none",color:"#94a3b8"}}>
          <Ic name="Search" size={13}/>
        </span>
        <input type="text" value={query} onChange={e=>onQueryChange(e.target.value)} placeholder="Search by address…" style={{
          width:"100%",
          padding:"7px 12px 7px 30px",
          background:"#fff",
          border:"1px solid #e2e8f0",
          borderRadius:20,
          fontSize:12,
          color:"#0f1720",
          outline:"none",
          transition:"border-color .15s, box-shadow .15s",
          boxSizing:"border-box",
        }} onFocus={e=>{e.currentTarget.style.borderColor="#5a52e0";e.currentTarget.style.boxShadow="0 0 0 3px rgba(90,82,224,.12)";}} onBlur={e=>{e.currentTarget.style.borderColor="#e2e8f0";e.currentTarget.style.boxShadow="none";}}/>
        {query&&(
          <button onClick={()=>onQueryChange("")} title="Clear search" style={{position:"absolute",top:"50%",right:8,transform:"translateY(-50%)",width:18,height:18,borderRadius:"50%",border:"none",background:"#e2e8f0",color:"#64748b",cursor:"pointer",display:"flex",alignItems:"center",justifyContent:"center",padding:0}}>
            <Ic name="X" size={10}/>
          </button>
        )}
      </div>
        {onOpenReport&&(
          <button onClick={onOpenReport} title="Open the cross-post performance report"
            style={{display:"inline-flex",alignItems:"center",gap:7,padding:"7px 14px",fontSize:12,fontWeight:600,letterSpacing:".02em",border:"1px solid #d6d9e0",borderRadius:20,background:"#fff",color:"#475569",cursor:"pointer",whiteSpace:"nowrap",flex:"0 0 auto",transition:"all .15s"}}
            onMouseEnter={e=>{e.currentTarget.style.borderColor="#5a52e0";e.currentTarget.style.color="#5a52e0";}}
            onMouseLeave={e=>{e.currentTarget.style.borderColor="#d6d9e0";e.currentTarget.style.color="#475569";}}>
            <Ic name="Signal" size={13}/> Performance
          </button>
        )}
      </div>
    </div>
  );
}

// Classify a post into one of the filter chip categories. Mirrors the
// status logic in RecentPostCard / PostDetailPanel so chip counts and
// the badge on each card always agree.
function classifyPostStatus(post){
  const scheduled=post.scheduledAt?new Date(post.scheduledAt):null;
  const isFuture=scheduled&&scheduled.getTime()>Date.now();
  if(scheduled){return isFuture?"scheduled":"pastdue";}
  // Unscheduled video posts: split into "rendering" (in flight, < 5
  // min old, no URL yet) vs "created" (URL present) vs "draft" (older
  // failed/missing render — treat as draft so the agent can re-open
  // and re-render). Non-video posts are always "draft" when not
  // scheduled (they have no render step).
  if(post.postType==="video"){
    if(post.renderedVideoUrl)return"created";
    const ageMs=Date.now()-new Date(post.createdAt||0).getTime();
    if(ageMs<3*60*1000)return"rendering";
  }
  return"draft";
}

function SocialMarketingPage({listings,agent,setToast}){
  // Recent-posts grid is sourced from the API (canonical). We used
  // to seed from localStorage synchronously to avoid an empty-state
  // flash during the first API round-trip — but that meant when an
  // agent deleted all their posts in the DB, the OLD localStorage
  // entries would still flash on every page-load (because the DB
  // delete didn't clear the localStorage seed). API is fast in dev
  // (~50-100ms) and faster in prod, so the brief empty state is a
  // smaller UX cost than ghost posts appearing. The legacy-data
  // migration that loadSocialPostsAsync does on first run still
  // works — it just doesn't paint that data on screen first.
  const[recent,setRecent]=useState([]);
  // Cross-post Performance report (Top performers / listings / hashtags /
  // timing heatmap) — opened from the "Performance" button by the Recent
  // Posts header. Portfolio-wide analytics, distinct from a single post's
  // AnalyticsModal.
  const[reportOpen,setReportOpen]=useState(false);
  // Refresh from API on mount. Failures leave the grid empty
  // briefly; the agent can hit retry / reload if the API is down.
  React.useEffect(()=>{
    let cancelled=false;
    (async()=>{
      const list=await loadSocialPostsAsync();
      if(!cancelled)setRecent(list);
    })();
    return()=>{cancelled=true;};
  },[]);
  // Optimistic "render kicking off" set — populated when the composer
  // fires the velocity:social-render-kickoff event right after the
  // POST persists. Lets RecentPostCard show the rendering spinner
  // from frame 1 instead of briefly flashing the SAVED DRAFT badge
  // while waiting for the first BullMQ poll (2.5s cadence). Entries
  // self-expire after 30s — by then the real BullMQ state ("active"
  // or "completed") has taken over the UI.
  const[kickingOffRender,setKickingOffRender]=React.useState(()=>new Set());
  React.useEffect(()=>{
    const onKickoff=(e)=>{
      const id=e?.detail?.postId;
      if(!id)return;
      setKickingOffRender(prev=>{const next=new Set(prev);next.add(id);return next;});
      setTimeout(()=>{
        setKickingOffRender(prev=>{const next=new Set(prev);next.delete(id);return next;});
      },30000);
    };
    window.addEventListener("velocity:social-render-kickoff",onKickoff);
    return()=>window.removeEventListener("velocity:social-render-kickoff",onKickoff);
  },[]);
  const[pickerOpen,setPickerOpen]=useState(false);
  const[generatorListing,setGeneratorListing]=useState(null);
  const[reopenPost,setReopenPost]=useState(null);
  // Video lightbox state — set to the post object when the agent
  // clicks the play overlay on a rendered card. null = closed.
  const[videoModalPost,setVideoModalPost]=useState(null);
  // Detail-panel state — set to the post object when the agent clicks
  // a Recent post card. The panel replaces the old click-to-edit
  // behavior; the composer only opens from the panel's Edit button.
  // This matches the Buffer / Later / Loomly pattern where a card
  // click previews the post and explicit Edit drops into the editor.
  const[detailPost,setDetailPost]=useState(null);
  // Success overlay state — set to the post object when CREATE fires
  // a flight event. Drives the full-screen "Post created!" celebration
  // with confetti + check animation. Auto-clears after ~1.9s.
  const[successPost,setSuccessPost]=useState(null);
  // Filter chip + search state for the Recent posts grid. In-memory
  // only in v1; URL persistence + saved filters can land later.
  const[statusFilter,setStatusFilter]=useState("all");
  const[searchQuery,setSearchQuery]=useState("");
  // Track post IDs whose render JUST completed (URL just appeared) so
  // we can show a "Video ready ▸ Watch" toast exactly once per post.
  // Without this we'd re-fire the toast on every 6-second poll tick.
  const announcedReadyRef=React.useRef(new Set());
  React.useEffect(()=>{
    recent.forEach(p=>{
      if(p.postType==="video"&&p.renderedVideoUrl&&!announcedReadyRef.current.has(p.id)){
        // Skip seed/legacy posts — only announce renders that completed
        // within the last 2 minutes (otherwise reloading the page would
        // spam toasts for every previously-rendered post). The 2-min
        // window is conservative; the polling effect runs every 6s so
        // any genuine completion gets flagged well within bounds.
        const ageSec=(Date.now()-new Date(p.updatedAt||p.createdAt||0).getTime())/1000;
        if(ageSec<120){
          setToast&&setToast(`Video ready — ${p.listingAddr||"new post"}`,"");
        }
        announcedReadyRef.current.add(p.id);
      }
    });
  },[recent,setToast]);
  // Render polling. After CREATE kicks off a Shotstack render, the
  // post row is saved with renderedVideoUrl=null and the MP4 lands
  // asynchronously via webhook. Without polling, the agent has to
  // refresh the page to see "rendering" cards flip to "created".
  // Polls every 6 seconds while ANY post is in the "waiting for
  // render" state (video post, no URL, created < 5 min ago).
  // Stops polling when nothing is pending — no background traffic
  // when the list is stable.
  useEffect(()=>{
    const pending=recent.some(p=>{
      const created=Date.now()-new Date(p.createdAt||0).getTime();
      const renderPending=p.postType==="video"&&!p.renderedVideoUrl&&created<3*60*1000;
      // Publish in-flight — keep the grid polling so a platform fanned out
      // from the modal (e.g. TikTok) flips the card "Posting" → "Posted" /
      // "Post Failed" on its own after the agent closes the modal. Without
      // this, the grid only watched RENDER-pending posts, so a modal-closed
      // publish would sit on "Posting" until a manual reload. Bounded by
      // updatedAt recency (15 min) so a genuinely stranded row can't poll
      // forever — the worker updates rows reliably, this is just a backstop.
      const updatedRecently=Date.now()-new Date(p.updatedAt||p.createdAt||0).getTime()<15*60*1000;
      const pubInflight=updatedRecently&&Array.isArray(p.publishes)
        &&p.publishes.some(r=>r&&isInflightPublishState(r.status));
      return renderPending||pubInflight;
    });
    if(!pending)return;
    const t=setInterval(async()=>{
      try{
        const list=await loadSocialPostsAsync();
        if(Array.isArray(list))setRecent(list);
      }catch(e){
        console.warn("[social] render-poll failed:",e?.message||e);
      }
    },6000);
    return()=>clearInterval(t);
  },[recent]);
  // Render-complete toast. Detects posts that flipped from "no rendered
  // URL" to "has rendered URL" between renders of this effect. Fires a
  // proactive nudge so the agent doesn't have to be staring at the page
  // to know it's their turn to act. Uses a ref to remember the
  // previous URL set without retriggering the effect.
  const prevRenderedRef=React.useRef(null);
  useEffect(()=>{
    const currentReady=new Set();
    for(const p of recent){
      if(p.postType==="video"&&p.renderedVideoUrl)currentReady.add(p.id);
    }
    // Skip the FIRST render — prevRenderedRef is null, so we'd toast
    // every existing rendered post on page load, which is noise.
    if(prevRenderedRef.current){
      const justFinished=[];
      for(const id of currentReady){
        if(!prevRenderedRef.current.has(id)){
          const p=recent.find(r=>r.id===id);
          if(p)justFinished.push(p);
        }
      }
      // One toast per render completion. If two finish in the same
      // poll tick, show one toast per post (slight stagger via setTimeout).
      justFinished.forEach((p,i)=>{
        setTimeout(()=>{
          const addr=(p.listingAddr||"Your post").split(",")[0];
          setToast&&setToast(`${addr} is ready to publish`,"");
        }, i*400);
      });
    }
    prevRenderedRef.current=currentReady;
  },[recent,setToast]);
  // Snap-to-card flight state. When the post-creator modal fires the
  // `velocity:social-post-flight` event we set { post, sourceRect,
  // primaryPhoto, targetRect, phase } here; a portal-rendered element
  // animates from sourceRect → targetRect, then fades into the new
  // card that just landed in the grid. Phase machine:
  //   "start"  — render flying element at sourceRect (no transition)
  //   "fly"    — kick off transition to targetRect (next animation frame)
  //   "settle" — animation done; fade the flyer out, fire toast
  //   null     — idle, no flyer rendered
  const[flight,setFlight]=React.useState(null);
  // Ref to the freshly-saved post id so we can also briefly pulse the
  // landed card (extra polish — purple glow ring fades over 600ms).
  const[justLandedId,setJustLandedId]=React.useState(null);
  // Post that just transitioned Posting → Posted. Drives the
  // PostedConfettiBurst overlay. Single value, not a set — only one
  // burst at a time (next publish queues behind onClose).
  const[postedConfettiId,setPostedConfettiId]=React.useState(null);
  // Prior post-status snapshot so we can detect 'publishing' →
  // 'published' transitions on each `recent` refresh. Without this we
  // can't tell whether a card landed THIS cycle vs was already posted
  // when the page loaded. Initial null = "first render, snapshot only,
  // don't fire."
  const prevPostStatusRef=React.useRef(null);
  React.useEffect(()=>{
    if(!recent)return;
    const prev=prevPostStatusRef.current;
    // Always update snapshot so the next pass compares against the
    // most recent values — even on first render where we deliberately
    // skip firing.
    const next=new Map(recent.map(p=>[p.id,p.status]));
    if(prev){
      for(const p of recent){
        if(prev.get(p.id)==="publishing"&&p.status==="published"){
          setPostedConfettiId(p.id);
          break;  // one burst at a time — see comment on the state above
        }
      }
    }
    prevPostStatusRef.current=next;
  },[recent]);

  const handlePostSaved=(post)=>{
    // Refresh from API so the grid reflects the canonical server state.
    loadSocialPostsAsync().then(setRecent);
  };

  // velocity:social-render-complete fires from two sources:
  //   1. RecentPostCard's render-progress poll when a BullMQ render
  //      job flips to state="completed" — gives the card a quick
  //      refresh to pull in renderedVideoUrl.
  //   2. PostDetailPanel's publish-status poll when allTerminal hits
  //      (all platforms posted/failed) — gives the card a chance to
  //      flip Created → Posted before the next 6s grid poll.
  //
  // For case 2, the worker updates the publish row to 'posted' FIRST,
  // then updates post.status to 'published' a beat later. A single
  // refresh on the event can land between those two writes — the
  // recent list comes back with status='publishing' still, and the
  // card shows "Posting" instead of "Posted". The follow-up refresh
  // ~1.5s later catches the status flip without burning a constant
  // poll. Cheap retry, eliminates the visible lag.
  React.useEffect(()=>{
    const onComplete=()=>{
      loadSocialPostsAsync().then(setRecent).catch(()=>{});
      setTimeout(()=>{loadSocialPostsAsync().then(setRecent).catch(()=>{});},1500);
    };
    // Dispatched by PostDetailPanel's handlePublishNow immediately
    // after the publish POST returns. Single refresh — the server
    // has already flipped post.status to 'publishing' so the card
    // gets the "Posting" badge on the next render without waiting
    // for the 6s grid poll.
    const onPublishStarted=()=>{
      loadSocialPostsAsync().then(setRecent).catch(()=>{});
    };
    window.addEventListener("velocity:social-render-complete",onComplete);
    window.addEventListener("velocity:social-publish-started",onPublishStarted);
    return()=>{
      window.removeEventListener("velocity:social-render-complete",onComplete);
      window.removeEventListener("velocity:social-publish-started",onPublishStarted);
    };
  },[]);

  // Listen for the flight event fired by SocialPostGenerator on save.
  // We add the post to the grid first (so the destination card exists
  // in the DOM), then on the next frame measure the new card's rect
  // and kick off the animation. Toast fires when the animation ends.
  React.useEffect(()=>{
    const handler=(e)=>{
      const{post,sourceRect,primaryPhoto,skipSuccessOverlay,toastMessage}=e.detail||{};
      if(!post||!sourceRect)return;
      // 0. Pop the success overlay — but ONLY for true CREATE events.
      //    Duplicate uses this same flight event for the snap-to-card
      //    animation but should NOT trigger the confetti success overlay
      //    (that overlay reads as "yes! created!" — wrong vocabulary for
      //    a copy operation). Duplicate dispatches with
      //    skipSuccessOverlay:true so the flight animation runs without
      //    the celebratory overlay; the toast at animation-end is the
      //    confirmation for that flow.
      if(!skipSuccessOverlay)setSuccessPost(post);
      // 1. Land the post in the grid immediately. The card renders
      //    underneath the flying element. We mark it as just-landed
      //    so its initial opacity is 0 — the flyer's settle phase
      //    hands off visually to the card fading in.
      setJustLandedId(post.id);
      loadSocialPostsAsync().then(setRecent);
      setFlight({post,sourceRect,primaryPhoto,targetRect:null,phase:"start"});
      // 2. On the next frame, query the rendered card's rect and start
      //    the transition. requestAnimationFrame×2 ensures the card
      //    has actually painted before we measure.
      requestAnimationFrame(()=>requestAnimationFrame(()=>{
        const cardEl=document.querySelector(`[data-post-card-id="${post.id}"]`);
        let targetRect;
        if(cardEl){
          const r=cardEl.getBoundingClientRect();
          targetRect={top:r.top,left:r.left,width:r.width,height:r.height};
        }else{
          // Fallback: scale down toward grid area approximate position.
          targetRect={top:sourceRect.top+260,left:sourceRect.left+40,width:sourceRect.width*0.4,height:sourceRect.height*0.4};
        }
        setFlight(f=>f?{...f,targetRect,phase:"fly"}:f);
      }));
      // 3. After the transition completes, fade the flyer + fade in
      //    the card + fire the toast in that order.
      const TRANSITION_MS=650;
      setTimeout(()=>{
        setFlight(f=>f?{...f,phase:"settle"}:f);
      },TRANSITION_MS);
      setTimeout(()=>{
        setFlight(null);
        setJustLandedId(null);
        // Toast fires at the END so the perceived order is:
        //   animate → land → "Post created · Saved to your history"
        // The dispatcher can override with a custom toastMessage when
        // the default "Post created" wording isn't right (e.g., the
        // Duplicate flow uses "Post duplicated · ready to publish").
        if(toastMessage){
          setToast&&setToast(toastMessage,"");
        }else{
          const scheduled=post.scheduledAt?new Date(post.scheduledAt):null;
          const isFuture=scheduled&&scheduled.getTime()>Date.now();
          if(isFuture){
            const niceWhen=scheduled.toLocaleDateString("en-US",{month:"short",day:"numeric"})+" at "+scheduled.toLocaleTimeString("en-US",{hour:"numeric",minute:"2-digit"});
            setToast&&setToast(`Scheduled for ${niceWhen}`,"");
          }else{
            setToast&&setToast("Post created · Saved to your history","");
          }
        }
      },TRANSITION_MS+220);
    };
    window.addEventListener("velocity:social-post-flight",handler);
    return()=>window.removeEventListener("velocity:social-post-flight",handler);
  },[setToast]);
  // Card click now routes to the detail PANEL (not the composer).
  // This matches Buffer / Later / Loomly: glance + actions live on
  // the panel, the heavyweight composer only opens from "Edit". Lets
  // the agent watch a rendered video, copy a link, duplicate, or
  // delete without descending into the editor.
  const handleOpenRecent=(post)=>{
    // Routing splits on RENDER state, not server status:
    //   • No rendered video yet → composer (pre-render workspace).
    //     Settings + caption are editable; SAVE DRAFT / CREATE.
    //   • Rendered video present → PostDetailPanel (post-render
    //     workspace). Video is locked; publishing actions live here.
    //
    // A draft with a rendered video is conceptually a Ready post —
    // the render compute already happened. Routing it to the
    // composer would let the agent re-edit settings that wouldn't
    // re-apply without burning a second render (confusing UX).
    if(post&&post.status==="draft"&&!post.renderedVideoUrl){
      const L=(listings||[]).find(l=>l.id===post.listingId);
      if(!L){setToast&&setToast("Listing no longer available","");return;}
      setReopenPost(post);
      setGeneratorListing(L);
      return;
    }
    // Refresh from server before opening — the post the user clicked
    // may have updated (render completed) since the last poll tick.
    setDetailPost(post);
    loadSocialPostsAsync().then(list=>{
      setRecent(list);
      const fresh=list.find(p=>p.id===post.id);
      if(fresh)setDetailPost(fresh);
    }).catch(()=>{});
  };
  // Edit from the detail panel — opens the composer hydrated from the
  // saved post. Reuses the existing reopen-post flow which the
  // composer already handles correctly (in-place update, no dupe).
  const handleEditFromDetail=()=>{
    const post=detailPost;
    if(!post)return;
    const L=(listings||[]).find(l=>l.id===post.listingId);
    if(L){
      setReopenPost(post);
      setGeneratorListing(L);
      setDetailPost(null);
    }else{
      setToast&&setToast("Listing no longer available","");
    }
  };
  // Duplicate — clones the post with a fresh id + createdAt, drops
  // the schedule so the duplicate is a draft, and (for video posts)
  // kicks off a brand new Shotstack render. The clone lands in the
  // grid via the snap-to-card flight animation so the agent sees
  // exactly where it landed. The detail panel closes; the agent can
  // re-open from the new card if they want to edit.
  const handleDuplicate=async()=>{
    const src=detailPost;
    if(!src)return;
    // Capture the detail modal's video rect BEFORE we close it — the
    // flight animation needs a source rectangle to animate FROM, and
    // once the modal is unmounted the element is gone. Falls back to a
    // synthesized centered rect if the video element isn't present
    // (e.g., photo-only posts).
    const detailVideo=document.querySelector('[data-detail-video]');
    let sourceRect;
    if(detailVideo){
      const r=detailVideo.getBoundingClientRect();
      sourceRect={top:r.top,left:r.left,width:r.width,height:r.height};
    }else{
      sourceRect={top:window.innerHeight*0.2,left:window.innerWidth*0.35,width:300,height:533};
    }
    setDetailPost(null);
    // Duplicate KEEPS the rendered MP4 + narration audio — the video
    // is the same content, no reason to re-render and burn another
    // 2-3 minutes plus GPU cycles. The duplicate lands in "Created"
    // state (has video, never been published) so the agent can edit
    // caption / pick different platforms / hit Post immediately.
    // What WE reset:
    //   • id — server assigns a fresh UUID
    //   • status / firstPublishedAt — duplicate is unpublished
    //   • scheduledAt — schedule doesn't carry over (would be confusing
    //     if the agent expected today's auto-fire on a copy)
    //   • renderRetryCount — fresh post starts at 0
    //   • createdAt / updatedAt — duplicate uses now()
    // Per-platform publish rows do NOT get cloned because the new
    // post.id is different from the source's — social_post_publishes
    // is keyed by post_id, so the new post starts with no publish
    // history (the API list endpoint returns publishes: []).
    const newPost={
      ...src,
      id:undefined,
      status:"draft",
      scheduledAt:null,
      firstPublishedAt:null,
      renderRetryCount:0,
      createdAt:new Date().toISOString(),
      updatedAt:new Date().toISOString(),
    };
    try{
      const persisted=await saveSocialPostAsync(newPost);
      const list=await loadSocialPostsAsync();
      setRecent(list);
      // Fire the same flight-animation event the CREATE flow uses.
      // The existing handler measures the new card's rect in the grid
      // and animates a clone FROM the captured sourceRect (the detail
      // modal's video) TO the card's landing slot, then fades the
      // clone out as the card itself fades in. Toast fires at the end
      // of the animation so the perceived order is animate → land →
      // toast. Falls back to the simpler glow + immediate toast if the
      // flight event fails to dispatch for any reason.
      if(persisted&&persisted.id){
        let flightFired=false;
        try{
          window.dispatchEvent(new CustomEvent("velocity:social-post-flight",{
            detail:{
              post:persisted,
              sourceRect,
              primaryPhoto:persisted.primaryPhoto||src.primaryPhoto,
              // Duplicate uses the flight animation for the snap-to-card
              // visual, but it should NOT trigger the CREATE confetti
              // overlay (wrong vocabulary for a copy operation) and
              // should fire a duplicate-specific toast at animation end.
              skipSuccessOverlay:true,
              toastMessage:"Post duplicated · ready to publish",
            },
          }));
          flightFired=true;
        }catch{}
        if(!flightFired){
          setJustLandedId(persisted.id);
          setTimeout(()=>setJustLandedId(id=>id===persisted.id?null:id),900);
          setToast&&setToast("Post duplicated · ready to publish","");
        }
      }else{
        setToast&&setToast("Post duplicated · ready to publish","");
      }
    }catch(e){
      console.warn("[social] duplicate failed:",e?.message||e);
      setToast&&setToast("Couldn't duplicate post","");
    }
  };
  // Reschedule — simplest path: open the composer hydrated from the
  // post. The agent uses the existing Schedule controls there and
  // saves, which UPDATE-in-places the post row. v1: doesn't auto-jump
  // to the schedule section; the composer scrolls naturally and the
  // schedule controls are on screen at default scroll position.
  const handleReschedule=()=>{
    handleEditFromDetail();
  };
  // Two-step delete: first show the styled ConfirmModal (matches
  // every other destructive action in the CRM — Delete Contact,
  // Delete Group, etc.). Confirm fires the actual deletion. Both the
  // RecentPostCard trash icon and the detail panel's Delete button
  // hit `requestDeletePost(post)`; the modal then either confirms or
  // dismisses. Keeps all delete paths behind one consistent UX.
  const[confirmDeletePost,setConfirmDeletePost]=useState(null);
  const requestDeletePost=(post)=>{
    setConfirmDeletePost(post);
  };
  const handleDeletePost=(id)=>{
    // Optimistic UI: remove from local state immediately so the card
    // disappears without waiting for the API round-trip. If the API
    // call fails, the next mount-time refresh will resurrect it (and
    // the helper has its localStorage fallback for the offline case).
    setRecent(prev=>prev.filter(p=>p.id!==id));
    void deleteSocialPostAsync(id);
    setToast&&setToast("Post deleted","");
    // If the detail panel was open on this post, close it — the post
    // it was showing no longer exists.
    setDetailPost(prev=>prev&&prev.id===id?null:prev);
  };

  // Apply status filter + search to the recent posts list. Done at
  // render time (not stored) so the source of truth stays in `recent`
  // and the filter/search are pure derivations.
  const filteredRecent=React.useMemo(()=>{
    let list=recent;
    if(statusFilter!=="all"){
      list=list.filter(p=>classifyPostStatus(p)===statusFilter);
    }
    const q=(searchQuery||"").trim().toLowerCase();
    if(q){
      list=list.filter(p=>{
        const addr=(p.listingAddr||"").toLowerCase();
        const city=(p.listingCity||"").toLowerCase();
        const caption=(p.caption||"").toLowerCase();
        return addr.includes(q)||city.includes(q)||caption.includes(q);
      });
    }
    return list;
  },[recent,statusFilter,searchQuery]);
  // Counts for the filter chips. Computed once per `recent` change so
  // chip badges stay in sync as posts move between buckets (e.g., a
  // rendering post flipping to created).
  const filterCounts=React.useMemo(()=>{
    const c={all:recent.length,draft:0,rendering:0,created:0,scheduled:0,pastdue:0};
    recent.forEach(p=>{const k=classifyPostStatus(p);c[k]=(c[k]||0)+1;});
    return c;
  },[recent]);

  return (
    <div style={{flex:1,padding:"36px 36px 60px",background:"#f8fafc",minHeight:0,overflow:"auto"}}>
      {/* Hero band — product title, headline, action row */}
      <div style={{borderRadius:16,padding:"28px 36px 30px",background:"linear-gradient(135deg, #5a52e0 0%, #8b5cf6 60%, #6366f1 100%)",color:"#fff",position:"relative",overflow:"hidden",boxShadow:"0 12px 40px rgba(90,82,224,.25)"}}>
        <div style={{position:"absolute",inset:0,backgroundImage:"radial-gradient(circle at 80% 20%, rgba(244,189,88,.18), transparent 50%), radial-gradient(circle at 10% 90%, rgba(255,255,255,.12), transparent 40%)",pointerEvents:"none"}}/>
        {/* Product title bar — small mark at the top of the hero so the
            agent always knows where they are. Tracked uppercase with a
            sparkle and a fading divider line; reads as a brandmark
            rather than just a label. Replaces the old "AI-Powered" pill
            (the AI-ness is implied by the studio name + description). */}
        <div style={{position:"relative",display:"flex",alignItems:"center",gap:7,marginBottom:18}}>
          <Ic name="Stars" size={22} style={{color:"#f4bd58"}}/>
          <div style={{fontSize:11.5,fontWeight:800,letterSpacing:"2.5px",color:"rgba(255,255,255,.95)",textTransform:"uppercase",whiteSpace:"nowrap",textShadow:"0 1px 2px rgba(0,0,0,.18)"}}>
            Social Media Studio
          </div>
          <div style={{flex:1,height:1,background:"linear-gradient(90deg, rgba(255,255,255,.32), rgba(255,255,255,0))"}}/>
        </div>
        <div style={{position:"relative",display:"flex",alignItems:"center",gap:32,flexWrap:"wrap"}}>
          <div style={{flex:1,minWidth:280}}>
            {/* Bind "30 seconds." with a non-breaking space so the period
                never strands as a widow on its own line. */}
            <h1 style={{fontSize:30,fontWeight:800,lineHeight:1.15,letterSpacing:"-0.02em",margin:0,marginBottom:12}}>
              Turn any listing into a polished social post in 60&nbsp;seconds.
            </h1>
            {/* Subtitle — text-wrap:balance distributes the lines so
                they're roughly equal width rather than a ragged
                paragraph. maxWidth tuned to land the user's full copy
                on three balanced lines at standard viewport widths. */}
            <p style={{fontSize:14,lineHeight:1.55,margin:0,opacity:.92,maxWidth:720,textWrap:"balance"}}>
              AI powered builder uses existing listing information to automatically create a professional high resolution 60 frame per second video with music and voice narration. AI writes the post and narration from your property description that you can choose to edit and post to Instagram, Facebook and TikTok with the click of a button.
            </p>
          </div>
          {/* Sample mini animated frames — visual hook. Pulls THREE
              photos from the FIRST listing (the Burnt Point / Sotheby's
              showcase set) instead of one photo from each of the first
              three listings. Photos from a single luxury listing read
              as one cohesive hero rather than three random vibes. */}
          <div style={{display:"flex",gap:10,flexShrink:0}}>
            {(()=>{
              const first=(listings||[])[0];
              if(!first||!first.photos||first.photos.length===0)return null;
              return[0,1,2].map(i=>{
                const photo=first.photos[i%first.photos.length];
                return(
                  <div key={i} style={{width:84,aspectRatio:"9 / 16",borderRadius:8,backgroundImage:`url("${photo}")`,backgroundSize:"cover",backgroundPosition:"center",boxShadow:"0 8px 18px rgba(0,0,0,.3)",border:"1px solid rgba(255,255,255,.2)",transform:i===1?"translateY(-12px)":i===2?"translateY(-6px)":"none",transition:"transform .3s"}}/>
                );
              });
            })()}
          </div>
        </div>
        {/* Bottom action row — primary CTA on the left, Connected
            Accounts chips on the right. Chips are wrapped in a
            fixed-width container matching the images strip above
            (84×3 + 10×2 = 272px) and centered within it. Both blocks
            are right-anchored, so identical widths + center-justified
            content = the middle chip (Facebook) lands directly under
            the middle image. */}
        <div style={{position:"relative",marginTop:26,display:"flex",alignItems:"flex-end",justifyContent:"space-between",gap:24,flexWrap:"wrap"}}>
          {/* marginBottom: 7 lifts the button up by 7px from the row's
              flex-end baseline. Chips block is 84px tall (label +
              gap + 56px circles); button is ~42px tall. With both
              bottom-anchored, the button center sits 7px BELOW the
              chip circle center. Lifting 7px puts the button center
              exactly on the chip circle center. */}
          <button onClick={()=>setPickerOpen(true)} style={{background:"#fff",color:"#5a52e0",border:"none",padding:"14px 26px",borderRadius:10,fontSize:14,fontWeight:700,cursor:"pointer",display:"inline-flex",alignItems:"center",justifyContent:"center",gap:8,boxShadow:"0 8px 20px rgba(0,0,0,.18)",transition:"transform .15s, box-shadow .15s",lineHeight:1,marginBottom:7}} onMouseEnter={e=>{e.currentTarget.style.transform="translateY(-2px)";e.currentTarget.style.boxShadow="0 12px 28px rgba(0,0,0,.22)";}} onMouseLeave={e=>{e.currentTarget.style.transform="";e.currentTarget.style.boxShadow="0 8px 20px rgba(0,0,0,.18)";}}>
            {/* Same Send glyph used by the Created badge + the center
                button on created cards. Gold tint to echo the gold
                accents elsewhere in the hero. lineHeight:1 on the
                button keeps the icon optically aligned with the text
                cap-height instead of the (taller) line box. */}
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#f4bd58" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{flexShrink:0,marginLeft:-5}}>
              <line x1="22" y1="2" x2="11" y2="13"/>
              <polygon points="22 2 15 22 11 13 2 9 22 2"/>
            </svg>
            <span>Create New Post</span>
          </button>
          <div style={{width:272,display:"flex",justifyContent:"center"}}>
            <HeroPlatformChips/>
          </div>
        </div>
      </div>
      {/* Recent posts grid */}
      <div style={{marginTop:36}}>
        {/* Title row — just the heading now. The Performance button moved
            down onto the filters/search controls row (see SocialPostFilters)
            so it no longer claims its own line above the grid. */}
        <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",marginBottom:14}}>
          <h2 style={{fontSize:14,fontWeight:700,color:"#0f1720",margin:0,letterSpacing:".2px"}}>
            Recent Posts {recent.length>0&&<span style={{color:"#64748b",fontWeight:500,marginLeft:6}}>· {recent.length}</span>}
          </h2>
        </div>
        {/* Status chip filters + search + Performance — only show once
            there's something to filter through. Below 3 posts the filters
            are noise; above that they earn their pixels. */}
        {recent.length>=3&&(
          <SocialPostFilters
            statusFilter={statusFilter}
            onStatusChange={setStatusFilter}
            query={searchQuery}
            onQueryChange={setSearchQuery}
            counts={filterCounts}
            onOpenReport={()=>setReportOpen(true)}
          />
        )}
        {recent.length===0?(
          <div style={{padding:"50px 20px",textAlign:"center",background:"#fff",borderRadius:12,border:"1px dashed #cbd5e1",color:"#64748b"}}>
            <div style={{width:64,height:64,margin:"0 auto 14px",borderRadius:"50%",background:"linear-gradient(135deg, #ede9fe 0%, #c4b5fd 100%)",display:"flex",alignItems:"center",justifyContent:"center",color:"#5a52e0",boxShadow:"0 4px 12px rgba(90,82,224,.18)"}}>
              <Ic name="Stars" size={28}/>
            </div>
            <div style={{fontSize:14,fontWeight:600,color:"#0f1720",marginBottom:4}}>No posts yet</div>
            <div style={{fontSize:12.5,maxWidth:360,margin:"0 auto"}}>Click <b>Create New Post</b> above to turn any listing into an animated social post in under a minute.</div>
          </div>
        ):filteredRecent.length===0?(
          // Empty STATE for filter — different copy than no-posts at all.
          // Includes a Clear filters button so the agent never gets stuck
          // staring at "no posts" when 50 posts exist behind a chip.
          <div style={{padding:"40px 20px",textAlign:"center",background:"#fff",borderRadius:12,border:"1px dashed #cbd5e1",color:"#64748b"}}>
            <div style={{width:48,height:48,margin:"0 auto 12px",borderRadius:"50%",background:"#f1f5f9",display:"flex",alignItems:"center",justifyContent:"center",color:"#94a3b8"}}>
              <Ic name="Search" size={22}/>
            </div>
            <div style={{fontSize:13,fontWeight:600,color:"#0f1720",marginBottom:4}}>No posts match those filters</div>
            <div style={{fontSize:12,marginBottom:12}}>Try a different status or clear the search.</div>
            <button onClick={()=>{setStatusFilter("all");setSearchQuery("");}} style={{padding:"7px 14px",background:"#fff",border:"1px solid #5a52e0",color:"#5a52e0",borderRadius:6,fontSize:11.5,fontWeight:700,cursor:"pointer"}}>Clear filters</button>
          </div>
        ):(
          <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fill, minmax(180px, 1fr))",gap:14}}>
            {filteredRecent.map(p=>(
              <RecentPostCard key={p.id} post={p} onOpen={()=>handleOpenRecent(p)} onDelete={requestDeletePost} onWatch={(post)=>setVideoModalPost(post)} justLanded={justLandedId===p.id&&flight?.phase!=="settle"} kickingOffRender={kickingOffRender.has(p.id)}/>
            ))}
          </div>
        )}
      </div>
      {/* Modals */}
      {pickerOpen&&(
        <ListingPickerModal listings={listings} onClose={()=>setPickerOpen(false)} onPick={(L)=>{setPickerOpen(false);setGeneratorListing(L);}}/>
      )}
      {generatorListing&&(
        <SocialPostGenerator listing={generatorListing} agent={agent} initialPost={reopenPost} onClose={()=>{setGeneratorListing(null);setReopenPost(null);}} onSave={handlePostSaved} setToast={setToast}/>
      )}
      {/* Video preview lightbox — appears when the agent clicks a
          card's play overlay. Plays the rendered MP4 with native
          controls plus a download link. */}
      {videoModalPost&&(
        <VideoPreviewModal
          videoUrl={videoModalPost.renderedVideoUrl}
          posterUrl={videoModalPost.primaryPhoto}
          addr={videoModalPost.listingAddr}
          aspectRatio={videoModalPost.aspectRatio}
          onClose={()=>setVideoModalPost(null)}
        />
      )}
      {/* Post detail panel — preview + actions. The new card-click
          target (replaces direct-into-composer). Edit button bridges
          back to the existing reopen-post flow when the agent wants
          to actually modify content. Delete routes to the standard
          ConfirmModal at the bottom of this tree (same as the card
          trash icon). */}
      {detailPost&&(
        <PostDetailPanel
          post={detailPost}
          listings={listings}
          onClose={()=>setDetailPost(null)}
          onEdit={handleEditFromDetail}
          onDuplicate={handleDuplicate}
          onDelete={requestDeletePost}
          onReschedule={handleReschedule}
          setToast={setToast}
        />
      )}
      {/* Cross-post Performance report — portfolio-wide analytics opened
          from the "Performance" button by the Recent Posts header. */}
      {reportOpen&&(
        <SocialPerformanceReport onClose={()=>setReportOpen(false)}/>
      )}
      {/* Standard ConfirmModal for post deletion. Matches the pattern
          used by Delete Contact / Delete Group / Delete Lead — red
          header, item name + descriptive sub-text, No / Yes buttons.
          Fires from BOTH the card's trash icon and the detail panel's
          Delete action so there's exactly one confirmation UX. */}
      {confirmDeletePost&&typeof window.ConfirmModal!=="undefined"&&(
        <window.ConfirmModal
          open
          destructive
          icon={<Ic name="Send" size={16} style={{color:"#fff"}}/>}
          title="Delete Post"
          itemName={confirmDeletePost.listingAddr||"Social post"}
          message={(()=>{
            // Tailor the warning by what's actually attached so the
            // agent knows what they're losing. Scheduled posts get an
            // extra line; rendered videos get one too (the MP4 goes
            // with the post row in our DB).
            const bits=[];
            const scheduled=confirmDeletePost.scheduledAt?new Date(confirmDeletePost.scheduledAt):null;
            const isFuture=scheduled&&scheduled.getTime()>Date.now();
            if(isFuture)bits.push("scheduled publish time");
            if(confirmDeletePost.renderedVideoUrl)bits.push("rendered video");
            if(confirmDeletePost.caption)bits.push("caption");
            const extras=bits.length?` Removes its ${bits.join(", ")} from your history.`:"";
            return `Permanently Delete this Social Post?${extras}`;
          })()}
          onClose={()=>setConfirmDeletePost(null)}
          onConfirm={()=>{
            handleDeletePost(confirmDeletePost.id);
            setConfirmDeletePost(null);
          }}
        />
      )}
      {/* Post-created success overlay — full-screen celebration with
          confetti + check animation. Sits on z-index 3000 (above
          everything) and auto-clears after ~1.9s. Fired by the same
          flight event the snap-to-card animation listens to. */}
      {successPost&&(
        <PostCreatedSuccess
          post={successPost}
          onClose={()=>setSuccessPost(null)}
        />
      )}
      {/* Posting → Posted confetti. Anchors to the specific card via
          its data-post-card-id attribute and emits a radial burst from
          the card's center. Pointer-events:none so the card itself
          stays clickable underneath. */}
      {postedConfettiId&&(
        <PostedConfettiBurst
          postId={postedConfettiId}
          onClose={()=>setPostedConfettiId(null)}
        />
      )}
      {/* Snap-to-card flying clone — portal to body so it floats above
          the modal backdrop fade-out and the page itself. Style is
          driven entirely by inline transitions so React state changes
          (sourceRect → targetRect) animate via CSS, no JS RAF needed.
          The clone shows the post's primary photo with a purple ring
          and drop shadow, scaling + translating from preview frame
          to grid card slot in 650ms. */}
      {flight&&typeof ReactDOM!=="undefined"&&ReactDOM.createPortal((()=>{
        const{sourceRect,targetRect,primaryPhoto,phase}=flight;
        // Phase "start" keeps the clone at source dims with no
        // transition; phase "fly" sets target dims with a transition;
        // phase "settle" fades out the clone (card has faded in).
        const rect=(phase==="fly"||phase==="settle")&&targetRect?targetRect:sourceRect;
        const opacity=phase==="settle"?0:1;
        const transitionTiming="650ms cubic-bezier(.55,.05,.25,1)";
        const transition=phase==="start"?"none":`top ${transitionTiming}, left ${transitionTiming}, width ${transitionTiming}, height ${transitionTiming}, opacity 220ms ease-out, box-shadow ${transitionTiming}, border-radius ${transitionTiming}`;
        return (
          <div style={{
            position:"fixed",
            top:rect.top,
            left:rect.left,
            width:rect.width,
            height:rect.height,
            backgroundImage:`url("${primaryPhoto}")`,
            backgroundSize:"cover",
            backgroundPosition:"center",
            backgroundColor:"#0f172a",
            borderRadius:phase==="start"?14:10,
            boxShadow:phase==="start"?"0 25px 60px rgba(0,0,0,.55), 0 0 0 2px rgba(90,82,224,.55)":"0 12px 28px rgba(90,82,224,.45), 0 0 0 2px rgba(90,82,224,.7)",
            opacity,
            transition,
            zIndex:2000,
            pointerEvents:"none",
            overflow:"hidden",
          }}>
            {/* Subtle gradient on the clone so it visually matches the
                grid card's bottom-darkened look during the landing. */}
            <div style={{position:"absolute",inset:0,background:"linear-gradient(to top, rgba(0,0,0,.6), transparent 60%)"}}/>
          </div>
        );
      })(),document.body)}
    </div>
  );
}

// ── ES module exports ─────────────────────────────────────────────
// The new Vite app imports these by name from this file. The original
// js/social-marketing.jsx ran at script-load time and pushed everything
// to module scope; here we just re-emit the same components as named
// exports so the rest of the app can use them.
export {
  SocialPostGenerator,
  ListingPickerModal,
  PostDetailPanel,
  SocialMarketingPage,
};
