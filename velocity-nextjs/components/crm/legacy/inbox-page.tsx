"use client";
// Verbatim port of crm/js/inbox-page.jsx. In the original, React hooks
// and Ic/ActIc/PhI/TXT* came from inline Babel scripts that shared
// top-level scope in velocity_crm.html; here they're explicit imports.
// window.EmailComposer / ActivityModalShared / ConfirmModal are wired
// in src/main.tsx (EmailReader isn't ported yet — its typeof guard
// makes the message-body popup a no-op, matching InboxSection).
import React, { useState, useEffect, useMemo, useRef } from 'react';
import { Ic, ActIc } from '@/components/crm/Ic';
import PhI from '@/components/crm/PhI';
import { TXT, TXTSUB, TXTNAME } from '@/lib/crm/constants';

// ─── Types ────────────────────────────────────────────────────────────
interface Contact {
  id: string;
  name: string;
  displayAs?: string;
  company?: string;
  email?: string;
  phone1?: string;
  phone1Type?: string;
}

interface ActivityRow {
  id: string;
  t: string;
  sub?: string;
  m?: string;
  message?: string;
  d?: string;
  dt?: string;
  direction?: string;
  subject?: string;
  msgId?: string | null;
  listingId?: string | null;
  synced?: boolean;
}

interface InboxItem {
  id: string;
  contactId?: string;
  email?: string;
  contactEmail?: string;
  subtype?: string;
  source?: string;
  msgId?: string | null;
  dt?: string;
  subject?: string;
  snippet?: string;
  listing?: string;
}

interface MessageRow {
  id: string;
  activityId: string | null;
  msgId: string | null;
  contact: Contact;
  cid: string;
  contactName: string;
  contactEmail: string;
  phone: string;
  phoneType: string;
  channel: string;
  dt: string;
  d: string;
  subject: string;
  snippet: string;
  source: string;
  unread: boolean;
  subtype: string;
  listing?: string;
  listingId?: string | null;
}

interface ActModal {
  contact: Contact;
  itemId: string;
  action: string;
  origItem?: Partial<MessageRow & { origBody?: string; origIsHtml?: boolean; origFrom?: string; origDate?: string }>;
  defaultTab?: string;
}

interface DelConfirm {
  id: string;
  contactName: string;
  subject: string;
}

interface InboxPageProps {
  contacts: Contact[];
  activities: Record<string, ActivityRow[]>;
  inbox: InboxItem[];
  setInbox: React.Dispatch<React.SetStateAction<InboxItem[]>>;
  onViewContact?: (contact: Contact, extra: null, tab: string) => void;
  setActivities: React.Dispatch<React.SetStateAction<Record<string, ActivityRow[]>>>;
  onLogActivity?: (r: unknown) => void;
  emailUser?: unknown;
}

interface InboxBulkBarProps {
  count: number;
  onClear: () => void;
  onMarkRead: () => void;
  onMarkUnread: () => void;
  onDelete: () => void;
  onRestore: () => void;
  viewMode: string;
}

declare global {
  interface Window {
    __inboxDelMigrated?: boolean;
    __velocityChat?: { open: (opts: Record<string, unknown>) => void };
    LISTING_DATA?: Array<{ id: string }>;
    vPortfolioApi?: Record<string, unknown>;
    EmailReader?: React.ComponentType<Record<string, unknown>>;
    emailProvider?: { providerLabel?: () => string };
    EmailComposer?: React.ComponentType<Record<string, unknown>>;
    ActivityModalShared?: React.ComponentType<Record<string, unknown>>;
    ConfirmModal?: React.ComponentType<Record<string, unknown>>;
    InboxPage?: typeof InboxPage;
  }
}

// ─────────────────────────────────────────────────────────────────
// InboxPage — flat list of all inbound messages (email + text + chat)
// across every CRM contact. Header pattern matches the Contacts page
// (search left, count centered, filter right). Row layout mirrors the
// Dashboard's "UNREAD INBOX" section so the visual language stays
// consistent between the two surfaces.
//
// Unlike the Dashboard module, which is a triage queue (items get
// removed when actioned), this page shows ALL messages — read and
// unread — and visually marks the unread ones with a bold name + a
// small purple dot. Source data comes from the `activities` state
// (the same store Gmail/Outlook syncs into); read state is tracked
// in localStorage under `velocity:inbox-last-opened`.
//
// Click on a row's Message column opens the right surface for the
// channel: EmailReader for emails/leads, the chat panel for chat
// threads, the Text activity modal (Received tab) for SMS — same
// model the agent already learned on the Dashboard.
// ─────────────────────────────────────────────────────────────────
function InboxPage({contacts,activities,inbox,setInbox,onViewContact,setActivities,onLogActivity,emailUser}: InboxPageProps){

  // ── Read state ───────────────────────────────────────────────────
  // Two-layer model so we get both bulk + per-message control:
  //   1. velocity:inbox-last-opened — per-CONTACT last-opened timestamp.
  //      Used as the BASELINE: any message with `dt > _c` is unread by
  //      default. Set when the agent opens a contact-detail page or
  //      chat thread (mass-read).
  //   2. velocity:inbox-msg-state — explicit per-MESSAGE overrides
  //      ({ [messageId]: 'read'|'unread' }). The agent's mark-read /
  //      mark-unread clicks on a single row write here so only THAT
  //      row flips state; the rest of the contact's messages stay as
  //      they were.
  // Unread check (per message):
  //   - If msg.id has an override → use it
  //   - Else → derive from (msg.dt > readMap[cid]._c)
  const READ_KEY="velocity:inbox-last-opened";
  const MSG_KEY="velocity:inbox-msg-state";
  const readReducer=(): Record<string, Record<string, string>>=>{
    try{
      const raw=JSON.parse(localStorage.getItem(READ_KEY)||'null')||{};
      const out: Record<string, Record<string, string>>={};
      for(const cid in raw){
        const v=raw[cid];
        out[cid]=typeof v==="string"?{_c:v}:(v||{});
      }
      return out;
    }catch(e){return{};}
  };
  const msgReducer=(): Record<string, string>=>{try{return JSON.parse(localStorage.getItem(MSG_KEY)||'null')||{};}catch(e){return{};}};
  const[readMap,setReadMap]=useState<Record<string,Record<string,string>>>(readReducer);
  const[msgState,setMsgState]=useState<Record<string,string>>(msgReducer);
  const lastOpenedFor=(cid: string): string|null=>{const e=readMap[cid];return e?(e._c||null):null;};
  // Existing contact-overall mass-read — kept for the "click row name"
  // path that opens the contact-detail (marks everything reviewed).
  const markRead=(cid: string)=>{
    setReadMap(prev=>{
      const cur=prev[cid]||{};
      const now=new Date().toISOString();
      const next={...prev,[cid]:{...cur,_c:now}};
      try{localStorage.setItem(READ_KEY,JSON.stringify(next));}catch(e){}
      return next;
    });
  };
  // Per-message overrides — fired by the row's Mark Read / Mark Unread
  // toggle button. Only this single row flips state.
  const setMsgRead=(msgId: string)=>setMsgState(prev=>{const next={...prev,[msgId]:"read"};try{localStorage.setItem(MSG_KEY,JSON.stringify(next));}catch(e){}return next;});
  const setMsgUnread=(msgId: string)=>setMsgState(prev=>{const next={...prev,[msgId]:"unread"};try{localStorage.setItem(MSG_KEY,JSON.stringify(next));}catch(e){}return next;});

  // ── Inbox-row deletion ───────────────────────────────────────────
  // Soft-delete a single message row. The underlying activity stays
  // on the contact's Activity tab (only the inbox visibility flips).
  // PER-MESSAGE not per-contact — earlier the model hid every message
  // from the contact, which surprised agents who only meant to delete
  // one chat from a busy thread. Persisted as a Set of message ids.
  const DEL_KEY="velocity:inbox-deleted-msgs";
  // Legacy migration: the previous schema stored deleted contact ids
  // under `velocity:inbox-deleted-convos`. We drop that key on first
  // load so old bulk-deletes don't continue hiding every message from
  // a contact under the new per-message model.
  if(typeof window!=="undefined"&&!window.__inboxDelMigrated){
    try{localStorage.removeItem("velocity:inbox-deleted-convos");}catch(e){}
    window.__inboxDelMigrated=true;
  }
  const delReducer=(): Set<string>=>{try{return new Set(JSON.parse(localStorage.getItem(DEL_KEY)||'null')||[]);}catch(e){return new Set();}};
  const[deletedMsgs,setDeletedMsgs]=useState<Set<string>>(delReducer);
  const[delConfirm,setDelConfirm]=useState<DelConfirm|null>(null);
  const deleteMsg=(id: string)=>{
    setDeletedMsgs(prev=>{
      const next=new Set(prev);next.add(id);
      try{localStorage.setItem(DEL_KEY,JSON.stringify([...next]));}catch(e){}
      return next;
    });
    setSel(prev=>{const n=new Set(prev);n.delete(id);return n;});
  };
  const restoreMsg=(id: string)=>{
    setDeletedMsgs(prev=>{
      if(!prev.has(id))return prev;
      const next=new Set(prev);next.delete(id);
      try{localStorage.setItem(DEL_KEY,JSON.stringify([...next]));}catch(e){}
      return next;
    });
  };

  // ── Bulk operations on selected rows ─────────────────────────────
  // Mark Read / Mark Unread write per-message overrides (same path
  // the single-row toggle uses) so the bulk action collapses to N
  // small writes. Delete batches by contact: rows from the same
  // single deletedMsgs entry per selected row. The bulk-delete
  // routes through the same ConfirmModal as the single-row delete.
  const[bulkDelConfirm,setBulkDelConfirm]=useState<boolean|null>(null);
  const bulkMarkRead=()=>{
    setMsgState(prev=>{
      const next={...prev};
      sel.forEach(id=>{next[id]="read";});
      try{localStorage.setItem(MSG_KEY,JSON.stringify(next));}catch(e){}
      return next;
    });
    clearSel();
  };
  const bulkMarkUnread=()=>{
    setMsgState(prev=>{
      const next={...prev};
      sel.forEach(id=>{next[id]="unread";});
      try{localStorage.setItem(MSG_KEY,JSON.stringify(next));}catch(e){}
      return next;
    });
    clearSel();
  };
  const bulkDelete=()=>{
    setDeletedMsgs(prev=>{
      const next=new Set(prev);sel.forEach(id=>next.add(id));
      try{localStorage.setItem(DEL_KEY,JSON.stringify([...next]));}catch(e){}
      return next;
    });
    clearSel();
  };
  const bulkRestore=()=>{
    setDeletedMsgs(prev=>{
      const next=new Set(prev);sel.forEach(id=>next.delete(id));
      try{localStorage.setItem(DEL_KEY,JSON.stringify([...next]));}catch(e){}
      return next;
    });
    clearSel();
  };

  // ── Filter state ──────────────────────────────────────────────────
  const[search,setSearch]=useState<string>("");
  const[channelFilter,setChannelFilter]=useState<string>("all"); // all|unread|email|text|chat
  const[filterOpen,setFilterOpen]=useState<boolean>(false);
  const filterRef=useRef<HTMLDivElement>(null);
  useEffect(()=>{const h=(e: MouseEvent)=>{if(filterRef.current&&!filterRef.current.contains(e.target as Node))setFilterOpen(false);};document.addEventListener("mousedown",h);return()=>document.removeEventListener("mousedown",h);},[]);

  // ── Open-row state — drives the reader/chat/activity-modal popups ──
  const[readEmail,setReadEmail]=useState<MessageRow|null>(null);
  const[actModal,setActModal]=useState<ActModal|null>(null);

  // ── Selection (checkbox column) — bulk-action scaffolding ─────────
  const[sel,setSel]=useState<Set<string>>(()=>new Set());
  const togSel=(id: string)=>setSel(p=>{const n=new Set(p);if(n.has(id))n.delete(id);else n.add(id);return n;});
  const clearSel=()=>setSel(new Set());

  // ── Pagination ────────────────────────────────────────────────────
  const PAGE_SIZE=20;
  const[page,setPage]=useState<number>(1);

  // ── Sort state ────────────────────────────────────────────────────
  // Same pattern as the contacts page: click a header to toggle the
  // direction, or to switch keys (defaults to desc for date/recency,
  // asc for everything else). Sort happens AFTER filtering so a Type
  // sort respects the active channel filter.
  const[sortKey,setSortKey]=useState<string>("date");
  const[sortDir,setSortDir]=useState<string>("desc");
  const togSort=(k: string)=>{
    if(sortKey===k){setSortDir(d=>d==="asc"?"desc":"asc");}
    else{setSortKey(k);setSortDir(k==="date"?"desc":"asc");}
  };

  // ── Flatten messages from activities + lead items from props.inbox ─
  // Sources:
  //   - Email / Text / Chat activities (inbound only) per contact
  //   - "Lead" items already merged into props.inbox by app.jsx
  //     (partitionLeadsByMatch converts matched SEED_LEADS into inbox
  //     rows tagged subtype:"Lead"); we treat those as a fourth channel.
  // Email items already in props.inbox from the Gmail-bridge are NOT
  // re-imported here because their underlying activity is included via
  // the activities loop above — pulling both would double-count.
  // An activity counts as inbound if any of these signals match:
  //   - Standard email/text: sub === "Received"
  //   - Chat (newer SSE-bridged rows): direction === "inbound"
  //   - Chat (legacy + some bridge rows): sub === "inbound" (the
  //     server stores the direction in the `subtype` column for some
  //     paths, so we accept both spellings)
  const isInbound=(m: ActivityRow): boolean=>{
    if(m.sub==="Received")return true;
    if(m.t==="Chat"){
      if(m.direction==="inbound")return true;
      if(m.sub==="inbound")return true;
    }
    return false;
  };
  const messages=useMemo(()=>{
    const out: MessageRow[]=[];
    contacts.forEach(c=>{
      // Deletion filter is applied later (in `filtered` below) so the
      // "Deleted" view can opt-IN to seeing these rows. Don't drop them
      // here.
      const acts=(activities&&activities[c.id])||[];
      acts.forEach(a=>{
        if(a.t!=="Email"&&a.t!=="Text"&&a.t!=="Chat")return;
        if(!isInbound(a))return;
        const dt=a.dt||a.d||"";
        const lastOpened=lastOpenedFor(c.id);
        // Per-message override beats the per-contact baseline.
        const ov=msgState[a.id];
        const unread=ov?ov==="unread":!!(dt&&(!lastOpened||dt>lastOpened));
        out.push({
          id:a.id,
          activityId:a.id,
          msgId:a.msgId||null,
          contact:c,
          cid:c.id,
          contactName:c.displayAs==="company"&&c.company?c.company:c.name,
          contactEmail:c.email||"",
          phone:c.phone1||"",
          phoneType:c.phone1Type||"mobile",
          channel:a.t.toLowerCase(),  // "email" | "text" | "chat"
          dt,
          d:a.d||(dt?dt.slice(0,10):""),
          subject:a.subject||"",
          snippet:a.m||a.message||"",
          source:a.synced?"gmail":"local",
          unread,
          subtype:a.sub||"",
          listingId:a.listingId||null,
        });
      });
    });
    // Items from the in-memory inbox state:
    //   - Lead rows (subtype:"Lead") — matched leads merged by
    //     partitionLeadsByMatch.
    //   - Gmail rows (source:"gmail") — fresh unread inbox messages
    //     written by the Gmail→inbox bridge in app.jsx. These don't
    //     hit `activities` until the agent replies (or the next
    //     persisted sync runs), so without pulling them here the
    //     InboxPage would lag the Dashboard's UNREAD INBOX section
    //     by hours.
    // We dedupe against activities-sourced rows by msgId so the same
    // Gmail message doesn't appear twice once it lands in activities.
    const seenMsgIds=new Set(out.map(o=>o.msgId).filter(Boolean));
    (inbox||[]).forEach(it=>{
      const isLead=it.subtype==="Lead";
      const isGmail=it.source==="gmail";
      if(!isLead&&!isGmail)return;
      if(isGmail&&it.msgId&&seenMsgIds.has(it.msgId))return;
      const c=contacts.find(x=>x.id===it.contactId
        ||(x.email&&it.email&&x.email.toLowerCase()===it.email.toLowerCase())
        ||(x.email&&it.contactEmail&&x.email.toLowerCase()===it.contactEmail.toLowerCase()));
      if(!c)return;
      // Deletion filter applied later (filtered) — see comment above.
      const dt=it.dt||"";
      const lastOpened=lastOpenedFor(c.id);
      const ov=msgState[it.id];
      const unread=ov?ov==="unread":!!(dt&&(!lastOpened||dt>lastOpened));
      out.push({
        id:it.id,
        activityId:null,
        msgId:it.msgId||null,
        contact:c,
        cid:c.id,
        contactName:c.displayAs==="company"&&c.company?c.company:c.name,
        contactEmail:c.email||it.email||it.contactEmail||"",
        phone:c.phone1||"",
        phoneType:c.phone1Type||"mobile",
        channel:isLead?"lead":"email",
        dt,
        d:dt?dt.slice(0,10):"",
        subject:it.subject||(it.listing?"Lead — "+it.listing:(isLead?"Lead":"")),
        snippet:it.snippet||"",
        source:isLead?"lead":(isGmail?"gmail":"inbox"),
        unread,
        subtype:isLead?"Lead":(it.subtype||""),
        listing:it.listing||"",
        listingId:null,
      });
    });
    return out;
  },[contacts,activities,inbox,readMap,msgState,deletedMsgs]);

  // ── Apply search + channel filter, sort by dt desc ────────────────
  const filtered=useMemo(()=>{
    const q=search.trim().toLowerCase();
    const inDeletedView=channelFilter==="deleted";
    const out=messages.filter(m=>{
      // Deleted view inverts the visibility rule: when active, show
      // ONLY soft-deleted rows; otherwise hide them entirely. Every
      // other filter still applies within the view.
      const isDel=deletedMsgs.has(m.id);
      if(inDeletedView?!isDel:isDel)return false;
      if(channelFilter==="email"&&m.channel!=="email")return false;
      if(channelFilter==="text"&&m.channel!=="text")return false;
      if(channelFilter==="chat"&&m.channel!=="chat")return false;
      if(channelFilter==="lead"&&m.channel!=="lead")return false;
      if(channelFilter==="unread"&&!m.unread)return false;
      if(q){
        if(!m.contactName.toLowerCase().includes(q)
          && !(m.subject||"").toLowerCase().includes(q)
          && !(m.snippet||"").toLowerCase().includes(q))return false;
      }
      return true;
    });
    // Sort. String comparisons use localeCompare for stability; date
    // sorts on the ISO `dt` (lexical sort works for ISO 8601). Null/
    // empty values fall to the end regardless of direction so blank
    // cells don't randomly jump on toggle.
    const dir=sortDir==="asc"?1:-1;
    const cmp=(a: MessageRow, b: MessageRow, getter: (m: MessageRow)=>string)=>{
      const av=getter(a)||"";
      const bv=getter(b)||"";
      if(av&&!bv)return -1;
      if(!av&&bv)return 1;
      return dir*av.localeCompare(bv);
    };
    const getters: Record<string, (m: MessageRow)=>string>={
      name:m=>(m.contactName||"").toLowerCase(),
      phone:m=>m.phone||"",
      type:m=>m.channel||"",
      date:m=>m.dt||m.d||"",
      subject:m=>(m.subject||"").toLowerCase(),
      message:m=>(m.snippet||"").toLowerCase(),
    };
    const get=getters[sortKey]??getters.date;
    // Unread messages float to the top regardless of the active column
    // sort; within the unread and read groups the column sort applies.
    return out.sort((a,b)=>{
      if((!!a.unread)!==(!!b.unread))return a.unread?-1:1;
      return cmp(a,b,get);
    });
  },[messages,search,channelFilter,sortKey,sortDir,deletedMsgs]);

  const unreadCount=messages.filter(m=>m.unread).length;
  const pgs=Math.max(1,Math.ceil(filtered.length/PAGE_SIZE));
  // Reset to page 1 whenever the underlying set changes (search/filter), and
  // clamp if the current page falls off (e.g. items dismissed and the last
  // page no longer exists). Matches the contacts-page pattern.
  useEffect(()=>{setPage(1);},[search,channelFilter]);
  useEffect(()=>{if(page>pgs)setPage(pgs);},[pgs]);
  const pg=filtered.slice((page-1)*PAGE_SIZE,page*PAGE_SIZE);

  // ── Click handlers ────────────────────────────────────────────────
  const openMessage=(m: MessageRow)=>{
    markRead(m.cid);
    if(m.channel==="chat"){
      // Chat panel — needs vPortfolioApi account lookup like the Dashboard
      // version. Falls back to onViewContact (open contact detail) when
      // the chat infrastructure isn't available.
      if(window.__velocityChat&&window.vPortfolioApi){
        (async()=>{
          try{
            const acctRes=await (window.vPortfolioApi as { listAccountsForAgent: () => Promise<{ data?: Array<{ id: string }> }> })!.listAccountsForAgent();
            const target=(m.contactEmail||"").toLowerCase().trim();
            let matchedAccount: { id: string }|null=null;
            for(const acct of (acctRes.data||[])){
              const mm=await (window.vPortfolioApi as { getAccountMembers: (id: string) => Promise<{ data?: Array<{ email?: string }> }> })!.getAccountMembers(acct.id);
              if((mm.data||[]).some((x: { email?: string })=>(x.email||"").trim().toLowerCase()===target)){matchedAccount=acct;break;}
            }
            if(!matchedAccount)return;
            let listing: { id: string }|null=null;
            if(m.listingId&&window.LISTING_DATA){
              listing=window.LISTING_DATA.find(l=>l.id===m.listingId)||null;
            }
            window.__velocityChat!.open({contact:m.contact,listing,account:matchedAccount});
          }catch(e){console.warn("[InboxPage chat open] failed:",(e as Error)?.message||e);}
        })();
      } else if(onViewContact){
        onViewContact(m.contact,null,"activity");
      }
    } else if(m.channel==="text"){
      setActModal({contact:m.contact,itemId:m.id,action:"sms",origItem:m,defaultTab:"Received"});
    } else {
      // email + lead — open the reply composer (with the original message
      // quoted), same as clicking a message on the dashboard Unread Inbox.
      // (The original opened a read-only EmailReader; that component isn't
      // ported, so we go straight to the composer like the dashboard does.)
      setActModal({contact:m.contact,itemId:m.id,action:"email",origItem:m});
    }
  };

  // Reply icon click — sets up the same actModal payload the Dashboard
  // uses, so EmailComposer / Activity-text composer receive the same
  // origItem shape (subject, snippet, etc.).
  const replyTo=(m: MessageRow)=>{
    markRead(m.cid);
    if(m.channel==="email"||m.channel==="lead"){
      setActModal({contact:m.contact,itemId:m.id,action:"email",origItem:m});
    } else if(m.channel==="text"){
      setActModal({contact:m.contact,itemId:m.id,action:"sms",origItem:m,defaultTab:"Sent"});
    } else if(m.channel==="chat"){
      openMessage(m);
    }
  };
  const callContact=(m: MessageRow)=>{setActModal({contact:m.contact,itemId:m.id,action:"call",origItem:m});};

  // ── Table styling — mirrors the contacts page (BC border, TH header
  //    bar, TD cell padding, rounded corners on first+last cells of the
  //    header and last row). Kept inline here so the file doesn't need
  //    to depend on contacts-page.jsx internals.
  const BC="#d5d9e2";
  const TH={textAlign:"left" as const,padding:`12px 14px`,fontSize:11,fontWeight:600,color:TXTSUB,textTransform:"uppercase" as const,letterSpacing:.5,background:"#eef1f6",position:"sticky" as const,top:0,zIndex:10,boxShadow:`inset 0 1px 0 ${BC}, inset 0 -1px 0 ${BC}`};
  const TD={padding:`12.5px 14px`,fontSize:13,color:TXT,boxShadow:`inset 0 -1px 0 #e5e7eb`};
  // "All selected" spans the full filtered set (every page), not just the
  // current page — the header checkbox selects/clears all messages.
  const allSel=filtered.length>0&&filtered.every(m=>sel.has(m.id));
  // Type-column icon — uses the same `ActIc` filled icons the Dashboard
  // InboxSection renders so the two surfaces feel like one system.
  // Chat is the one channel without an ActIc entry, so we draw the
  // inline outline bubble svg the dashboard uses there too.
  const channelIc=(ch: string)=>{
    if(ch==="email")return<ActIc type="Email" size={14} style={{color:"currentColor"}}/>;
    if(ch==="text")return<ActIc type="Text" size={14} style={{color:"currentColor"}}/>;
    if(ch==="lead")return<ActIc type="Web" size={14} style={{color:"currentColor"}}/>;
    if(ch==="chat")return<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>;
    return null;
  };
  const channelLabel=(ch: string)=>ch==="email"?"Email":ch==="text"?"Text":ch==="chat"?"Chat":ch==="lead"?"Lead":ch;
  const fmtRowDate=(dt: string,d: string)=>{
    if(!dt&&!d)return"";
    const date=new Date(dt||d);
    if(isNaN(date.getTime()))return d||"";
    const now=new Date();
    const sameDay=date.getFullYear()===now.getFullYear()&&date.getMonth()===now.getMonth()&&date.getDate()===now.getDate();
    const yest=new Date(now);yest.setDate(now.getDate()-1);
    const isYesterday=date.getFullYear()===yest.getFullYear()&&date.getMonth()===yest.getMonth()&&date.getDate()===yest.getDate();
    const time=date.toLocaleTimeString("en-US",{hour:"numeric",minute:"2-digit"});
    if(sameDay)return{date:"Today",time};
    if(isYesterday)return{date:"Yesterday",time};
    const sameYear=date.getFullYear()===now.getFullYear();
    const md=date.toLocaleDateString("en-US",{month:"short",day:"numeric"});
    return sameYear?{date:md,time}:{date:date.toLocaleDateString("en-US",{year:"numeric",month:"short",day:"numeric"}),time};
  };

  // Suppress unused-var warnings for props that are passed through to
  // legacy window globals but not used directly in this component.
  void setInbox; void setActivities; void unreadCount;

  return<div style={{display:"flex",flexDirection:"column",height:"100%",paddingBottom:sel.size>0?72:0,transition:"padding-bottom .15s"}}>

    {/* ── Toolbar: search left, count centered, filter right ───────── */}
    <div style={{padding:"20px 24px",display:"flex",alignItems:"center",flexShrink:0,gap:12}}>
      <div style={{width:280,position:"relative"}}>
        <Ic name="Search" size={14} style={{position:"absolute",left:10,top:"50%",transform:"translateY(-50%)",color:"#94a3b8",pointerEvents:"none"}}/>
        <input
          value={search}
          onChange={e=>setSearch(e.target.value)}
          placeholder="Search by name, subject, or message…"
          style={{width:"100%",padding:"8px 12px 8px 32px",fontSize:12.5,border:"1px solid #d4d4e8",borderRadius:6,outline:"none",background:"#fff",fontFamily:"'Open Sans',sans-serif",color:TXT}}
          onFocus={e=>e.currentTarget.style.borderColor="#5a52e0"}
          onBlur={e=>e.currentTarget.style.borderColor="#d4d4e8"}
        />
      </div>
      <div style={{flex:1,textAlign:"center"}}>
        <span style={{fontSize:13,fontWeight:600,color:"#94a3b8"}}>
          {filtered.length} Message{filtered.length===1?"":"s"}
        </span>
      </div>
      <div style={{width:280,display:"flex",justifyContent:"flex-end"}}>
        <div ref={filterRef} style={{position:"relative"}}>
          <div onClick={()=>setFilterOpen(o=>!o)} style={{display:"flex",alignItems:"center",gap:8,padding:"8px 12px",border:"1px solid #d4d4e8",borderRadius:6,background:"#fff",cursor:"pointer",fontSize:12.5,color:TXT,minWidth:180,userSelect:"none"}}>
            <Ic name="Filter" size={13} style={{color:"#64748b"}}/>
            <span style={{flex:1}}>{({all:"All Messages",unread:"Unread",email:"Email",text:"Text",chat:"Chat",lead:"Lead",deleted:"Deleted"} as Record<string,string>)[channelFilter]}</span>
            <Ic name="ChevronDown" size={11} style={{color:"#94a3b8",transform:filterOpen?"rotate(180deg)":"none",transition:"transform .15s"}}/>
          </div>
          {filterOpen&&<div style={{position:"absolute",top:"calc(100% + 4px)",right:0,minWidth:180,background:"#fff",border:"1px solid #d4d4e8",borderRadius:6,boxShadow:"0 10px 24px rgba(0,0,0,.12)",zIndex:50,overflow:"hidden"}}>
            {["all","unread","email","text","chat","lead","deleted"].map(opt=>{
              const lbl=({all:"All Messages",unread:"Unread",email:"Email",text:"Text",chat:"Chat",lead:"Lead",deleted:"Deleted"} as Record<string,string>)[opt];
              const isSel=channelFilter===opt;
              return<div key={opt} onClick={()=>{setChannelFilter(opt);setFilterOpen(false);}} style={{padding:"9px 14px",cursor:"pointer",fontSize:12.5,color:isSel?"#5a52e0":TXT,fontWeight:isSel?600:400,background:isSel?"#f5f3ff":"#fff",display:"flex",alignItems:"center",justifyContent:"space-between"}} onMouseEnter={e=>{if(!isSel)e.currentTarget.style.background="#f8f7fc";}} onMouseLeave={e=>{if(!isSel)e.currentTarget.style.background="#fff";}}>
                <span>{lbl}</span>
                {isSel&&<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="#5a52e0" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12"/></svg>}
              </div>;
            })}
          </div>}
        </div>
      </div>
    </div>

    {/* ── Table ────────────────────────────────────────────────────────
        Scroll container has NO top padding so the sticky <thead> sits
        flush with the top — without that, rows would scroll up through
        the padding-top gap and become visible above the header. The
        horizontal page margin is moved into an inner div (matches the
        contacts page pattern). */}
    <div className="tbl-scroll" style={{flex:1,minHeight:0}}>
    <div style={{marginLeft:24,paddingRight:16}}>
      <table style={{width:"100%",borderCollapse:"separate",borderSpacing:0,tableLayout:"fixed"}}>
        {/* Column widths: 4 action buttons (reply/call/mark/delete) now
            sit in the rightmost cell at 14% to fit cleanly. Name gets
            a small bump (18%) so longer names like "Alexandru Solomon"
            don't truncate too aggressively — the extra 2% comes from
            Message, which is still the widest column. */}
        <colgroup>
          <col style={{width:40}}/>
          <col style={{width:"18%"}}/>
          <col style={{width:"11%"}}/>
          <col style={{width:"9%"}}/>
          <col style={{width:"12%"}}/>
          <col style={{width:"17%"}}/>
          <col style={{width:"19%"}}/>
          <col style={{width:"14%"}}/>
        </colgroup>
        <thead>
          <tr>
            <th className="th-first" style={{...TH,width:40,padding:"12px 0",textAlign:"center",cursor:"pointer",borderRadius:"8px 0 0 0",boxShadow:`inset 0 1px 0 ${BC}, inset 0 -1px 0 ${BC}, inset 1px 0 0 ${BC}`}} onClick={()=>{if(allSel){clearSel();}else{setSel(new Set(filtered.map(m=>m.id)));}}}>
              <div className={"tbl-chk"+(allSel?" checked":"")}>{allSel?<svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3"><polyline points="20 6 9 17 4 12"/></svg>:<svg className="chk-ghost" width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="#94a3b8" strokeWidth="3"><polyline points="20 6 9 17 4 12"/></svg>}</div>
            </th>
            {/* Only Date and Type are sortable — Name/Phone/Subject/
                Message don't carry meaningful ordering semantics for
                an inbox queue (the agent thinks chronologically and by
                channel). Non-sortable headers render as plain TH. */}
            {(()=>{const SH=({l,k}:{l:string;k:string})=>{const a=sortKey===k;return<th style={{...TH,cursor:"pointer",userSelect:"none"}} onClick={()=>togSort(k)}><div style={{display:"flex",alignItems:"center",gap:4}}>{l}<span className="th-arrow" style={{display:"inline-flex",color:a?"#5a52e0":"#cbd5e1",transform:a&&sortDir==="desc"?"rotate(180deg)":"",opacity:a?1:0,transition:"opacity .15s, transform .15s"}}><Ic name="ChevronDown" size={11}/></span></div></th>;};return<>
              <th style={TH}>Name</th>
              <th style={TH}>Phone</th>
              <SH l="Type" k="type"/>
              <SH l="Date" k="date"/>
              <th style={TH}>Subject</th>
              <th style={TH}>Message</th>
            </>;})()}
            <th className="th-last" style={{...TH,borderRadius:"0 8px 0 0",boxShadow:`inset 0 1px 0 ${BC}, inset 0 -1px 0 ${BC}, inset -1px 0 0 ${BC}`}}/>
          </tr>
        </thead>
        <tbody>
          {pg.length===0&&<tr><td colSpan={8} style={{...TD,padding:48,textAlign:"center",color:"#94a3b8",boxShadow:`inset 1px 0 0 ${BC}, inset -1px 0 0 ${BC}, inset 0 -1px 0 ${BC}`,borderRadius:"0 0 8px 8px"}}>No messages match the current filter.</td></tr>}
          {pg.map((m,i)=>{
            const isLast=i===pg.length-1;
            const tdFirst={boxShadow:`inset 1px 0 0 ${BC}, inset 0 -1px 0 #e5e7eb`};
            const tdLast={boxShadow:`inset -1px 0 0 ${BC}, inset 0 -1px 0 #e5e7eb`};
            const tdFirstL={boxShadow:`inset 1px 0 0 ${BC}, inset 0 -1px 0 ${BC}`,borderRadius:"0 0 0 8px"};
            const tdLastL={boxShadow:`inset -1px 0 0 ${BC}, inset 0 -1px 0 ${BC}`,borderRadius:"0 0 8px 0"};
            const tdMidL={boxShadow:`inset 0 -1px 0 ${BC}`};
            const date=fmtRowDate(m.dt,m.d);
            return<tr key={m.id+"-"+i} className={"trow"+(i%2?" trow-even":"")} style={m.unread?{background:"#fbfaff"}:{}}>
              {/* Checkbox */}
              <td style={{...TD,padding:"12.5px 0",textAlign:"center",width:40,...(isLast?tdFirstL:tdFirst)}} onClick={e=>{e.stopPropagation();togSel(m.id);}} className="chk-cell">
                <div className={"tbl-chk"+(sel.has(m.id)?" checked":"")}>{sel.has(m.id)?<svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3"><polyline points="20 6 9 17 4 12"/></svg>:<svg className="chk-ghost" width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="#94a3b8" strokeWidth="3"><polyline points="20 6 9 17 4 12"/></svg>}</div>
              </td>
              {/* Name + email. Unread is indicated by tinting the avatar
                  border purple (and bolder name) — no inline dot, so
                  column alignment stays consistent across read/unread
                  rows. Inline avatar instead of <AV/> so we can swap
                  the border color conditionally. */}
              <td style={{...TD,...(isLast?tdMidL:{}),padding:`12.5px 14px 12.5px 4px`}}>
                <div style={{display:"flex",alignItems:"center",gap:10,cursor:"pointer"}} onClick={()=>{if(onViewContact){markRead(m.cid);onViewContact(m.contact,null,"activity");}}}>
                  <div className="nav" title={m.unread?"Unread":""} style={{width:34,height:34,borderRadius:"50%",display:"flex",alignItems:"center",justifyContent:"center",fontSize:12,fontWeight:600,color:m.unread?"#5a52e0":"#c0c8d4",flexShrink:0,border:m.unread?"1.5px solid #5a52e0":"1.5px solid #e2e8f0",lineHeight:1,transition:"border-color .15s,color .15s"}}>{m.contactName?m.contactName.split(" ").map(w=>w[0]).join("").slice(0,2).toUpperCase():"?"}</div>
                  <div style={{minWidth:0,flex:1}}>
                    <div className="cname" style={{fontWeight:m.unread?700:600,color:m.unread?"#1f1f1f":TXTNAME,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>{m.contactName}</div>
                    <div style={{fontSize:11,color:TXTSUB,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>{m.contactEmail||""}</div>
                  </div>
                </div>
              </td>
              {/* Phone */}
              <td style={{...TD,...(isLast?tdMidL:{})}}>
                {m.phone?<span style={{display:"flex",alignItems:"center",gap:5,fontSize:12,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>{typeof PhI==="function"?<PhI type={m.phoneType}/>:null}{m.phone}</span>:""}
              </td>
              {/* Type — matches the Dashboard InboxSection: filled
                  ActIc at .5 opacity in a fixed 14x14 slot + label. */}
              <td style={{...TD,...(isLast?tdMidL:{})}}>
                <span style={{display:"flex",alignItems:"center",gap:6,color:TXT}}>
                  <span style={{opacity:.5,display:"inline-flex",alignItems:"center",flexShrink:0,width:14,height:14}}>{channelIc(m.channel)}</span>
                  <span style={{fontSize:12}}>{channelLabel(m.channel)}</span>
                </span>
              </td>
              {/* Date */}
              <td style={{...TD,...(isLast?tdMidL:{}),whiteSpace:"nowrap"}}>
                {date?<span style={{fontSize:12}}>{(date as {date:string;time:string}).date}<span style={{color:"#94a3b8",marginLeft:6}}>{(date as {date:string;time:string}).time}</span></span>:""}
              </td>
              {/* Subject */}
              <td style={{...TD,...(isLast?tdMidL:{}),whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>
                <span style={{fontSize:12,color:m.unread?"#1f1f1f":TXT,fontWeight:m.unread?600:400}} title={m.subject}>{m.subject||""}</span>
              </td>
              {/* Message */}
              <td style={{...TD,...(isLast?tdMidL:{}),cursor:m.snippet?"pointer":"default",whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}
                  onClick={e=>{if(!m.snippet)return;if((e.target as Element).closest("a,button,[data-row-action]"))return;openMessage(m);}}
                  title={m.snippet}>
                <span style={{fontSize:12,color:m.unread?"#334155":"#64748b"}}>{m.snippet||""}</span>
              </td>
              {/* Actions — match the Dashboard InboxSection buttons:
                  Reply uses the channel-specific ActIc (Email/Text/Web)
                  so a Lead row shows the globe, an SMS row shows the
                  filled text icon, etc.; Chat shows the bubble svg.
                  Call uses ActIc Call (filled phone). Mark Read uses
                  the inline rect+check we already had. */}
              <td style={{...TD,...(isLast?tdLastL:tdLast),padding:"12.5px 14px"}}>
                <div style={{display:"flex",gap:6,justifyContent:"flex-end"}}>
                  <button className="aicon" title={m.channel==="text"?"Reply Text":m.channel==="chat"?"Open Chat":"Reply"} data-row-action onClick={()=>replyTo(m)}>
                    {m.channel==="chat"
                      ?<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>
                      :m.channel==="text"
                          ?<ActIc type="Text" size={13}/>
                          :m.channel==="lead"
                              ?<ActIc type="Web" size={13}/>
                              // Material-style filled envelope where the
                              // flap is a self-contained cut-out path —
                              // renders correctly on hover (no
                              // white-on-white issue the ActIc Email had,
                              // where the flap line was drawn in white
                              // stroke and disappeared on the hover state).
                              :<svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor"><path d="M20 4H4c-1.1 0-1.99.9-1.99 2L2 18c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2zm0 4l-8 5-8-5V6l8 5 8-5v2z"/></svg>}
                  </button>
                  <button className="aicon" title="Call" data-row-action onClick={()=>callContact(m)}>
                    <ActIc type="Call" size={13}/>
                  </button>
                  {/* Mark Handled — the same CheckSquare button the
                      dashboard's Unread Inbox uses. Marks the message read
                      (unread → read); clicking an already-read row marks it
                      unread again so the toggle still works. */}
                  <button className="aicon" title={m.unread?"Mark Handled":"Mark Unread"} data-row-action onClick={()=>{if(m.unread){setMsgRead(m.id);}else{setMsgUnread(m.id);}}}>
                    <Ic name="CheckSquare" size={14}/>
                  </button>
                  {/* Per-message Delete / Restore. The Deleted view flips
                      the icon to a counter-clockwise Restore arrow so
                      the agent can un-hide a single row. No confirm on
                      restore — it's safe and reversible. */}
                  {channelFilter==="deleted"
                    ?<button className="aicon" title="Restore Message" data-row-action onClick={()=>restoreMsg(m.id)}>
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="1 4 1 10 7 10"/><path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10"/></svg>
                    </button>
                    :<button className="aicon" title="Delete Message" data-row-action onClick={()=>setDelConfirm({id:m.id,contactName:m.contactName,subject:m.subject||m.snippet})}>
                      <Ic name="Trash" size={14}/>
                    </button>}
                </div>
              </td>
            </tr>;
          })}
        </tbody>
      </table>
    </div>
    {/* Pager — only when there's more than one page. Matches the
        contacts-page pager: previous/next chevrons plus up to 5 numbered
        page buttons centered around the current page. */}
    {pgs>1&&<div style={{display:"flex",justifyContent:"center",padding:"24px 0",gap:4}}>
      <button className="pbtn" disabled={page===1} onClick={()=>setPage(page-1)}><Ic name="ChevronLeft" size={15}/></button>
      {Array.from({length:Math.min(pgs,5)},(_,i)=>i+Math.max(1,Math.min(page-2,pgs-4))).map(p2=>
        <button key={p2} className={"pbtn"+(p2===page?" on":"")} onClick={()=>setPage(p2)}>{p2}</button>
      )}
      <button className="pbtn" disabled={page===pgs} onClick={()=>setPage(page+1)}><Ic name="ChevronRight" size={15}/></button>
    </div>}
    </div>

    {/* ── Modals ───────────────────────────────────────────────────── */}
    {readEmail&&typeof window.EmailReader==="function"&&React.createElement(window.EmailReader as React.ComponentType<Record<string,unknown>>,{email:readEmail,contact:readEmail.contact,emailUser:emailUser?(window.emailProvider&&(window.emailProvider as {providerLabel?:()=>string}).providerLabel?.()):null,onClose:()=>setReadEmail(null),onReply:({to,subject,origBody,origIsHtml,origFrom,origDate}:{to?:string;subject?:string;origBody?:string;origIsHtml?:boolean;origFrom?:string;origDate?:string})=>{setReadEmail(null);setActModal({contact:readEmail.contact,itemId:readEmail.id,action:"email",origItem:{...readEmail,subject,origBody,origIsHtml,origFrom,origDate}});}})}
    {actModal&&actModal.action==="email"&&typeof window.EmailComposer==="function"&&React.createElement(window.EmailComposer as React.ComponentType<Record<string,unknown>>,{contact:actModal.contact,replyTo:actModal.contact.email||"",replySubject:actModal.origItem?.subject?(actModal.origItem.subject.startsWith("Re:")?actModal.origItem.subject:"Re: "+actModal.origItem.subject):"",origBody:actModal.origItem?.origBody||actModal.origItem?.snippet||"",origIsHtml:actModal.origItem?.origIsHtml||false,origFrom:actModal.origItem?.origFrom||actModal.origItem?.contactName||"",origDate:actModal.origItem?.origDate||actModal.origItem?.dt||"",emailUser,onClose:()=>setActModal(null),onLog:(r: unknown)=>{if(onLogActivity)onLogActivity(r);setActModal(null);}})}
    {actModal&&actModal.action!=="email"&&typeof window.ActivityModalShared==="function"&&React.createElement(window.ActivityModalShared as React.ComponentType<Record<string,unknown>>,{contact:actModal.contact,action:actModal.action,defaultTab:actModal.defaultTab,prefillSubject:actModal.origItem?.subject,prefillMessage:actModal.origItem?.snippet||"",onClose:()=>setActModal(null),onLog:(r: unknown)=>{if(onLogActivity)onLogActivity(r);setActModal(null);}})}
    {/* Per-row delete confirmation. */}
    {delConfirm&&typeof window.ConfirmModal==="function"&&React.createElement(window.ConfirmModal as React.ComponentType<Record<string,unknown>>,{open:true,onClose:()=>setDelConfirm(null),onConfirm:()=>{deleteMsg(delConfirm.id);setDelConfirm(null);},iconName:"Trash",title:"Delete Message",itemName:delConfirm.contactName+(delConfirm.subject?" — "+delConfirm.subject:""),message:"Remove this message from your inbox? The underlying activity stays on the contact's Activity tab.",destructive:true})}
    {/* Bulk-delete confirmation. Counts rows. */}
    {bulkDelConfirm&&typeof window.ConfirmModal==="function"&&React.createElement(window.ConfirmModal as React.ComponentType<Record<string,unknown>>,{open:true,onClose:()=>setBulkDelConfirm(null),onConfirm:()=>{bulkDelete();setBulkDelConfirm(null);},iconName:"Trash",title:"Delete Messages",itemName:sel.size+(sel.size===1?" Message":" Messages"),message:"Remove from your inbox? Underlying activity stays on each contact's Activity tab.",destructive:true})}
    {/* Bulk bar — fires on any selection. Mirrors the contacts page
        styling (dark bg, purple top border, yellow count chip) but
        with just the 3 actions the inbox cares about. */}
    {sel.size>0&&<InboxBulkBar count={sel.size} onClear={clearSel} onMarkRead={bulkMarkRead} onMarkUnread={bulkMarkUnread} onDelete={()=>setBulkDelConfirm(true)} onRestore={bulkRestore} viewMode={channelFilter==="deleted"?"deleted":"active"}/>}
  </div>;
}

// ── Inbox bulk action bar ─────────────────────────────────────────
// Fixed-position bottom bar that fades in when ≥1 row is selected.
// Visual treatment matches `ContactsBulkBar` in contacts-page.jsx —
// dark surface, purple top border, yellow count chip — so the two
// surfaces feel like one system. Just 3 actions here (no Status /
// Type / Tag dropdowns), since inbox rows don't carry that metadata.
function InboxBulkBar({count,onClear,onMarkRead,onMarkUnread,onDelete,onRestore,viewMode}: InboxBulkBarProps){
  // In the Deleted view we swap the Delete action for Restore. Mark
  // Read / Mark Unread stay available so the agent can clean up state
  // before restoring (e.g. mark everything read, then put it back).
  interface BulkAction { key: string; label: string; sz: number; onClick: () => void; icon: React.ReactNode; }
  const lastAction: BulkAction=viewMode==="deleted"
    ?{key:"restore",label:"Restore",sz:16,onClick:onRestore,icon:(<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="1 4 1 10 7 10"/><path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10"/></svg>)}
    :{key:"delete",label:"Delete",sz:16,onClick:onDelete,icon:(<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-2 14a2 2 0 01-2 2H9a2 2 0 01-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4a2 2 0 012-2h2a2 2 0 012 2v2"/></svg>)};
  const actions: BulkAction[]=[
    {key:"read",label:"Mark Read",sz:16,onClick:onMarkRead,icon:(<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M20 4H4c-1.1 0-1.99.9-1.99 2L2 18c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2zm0 4l-8 5-8-5V6l8 5 8-5v2z"/></svg>)},
    {key:"unread",label:"Mark Unread",sz:16,onClick:onMarkUnread,icon:(<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 8h13c1.1 0 2 .9 2 2v9c0 1.1-.9 2-2 2H3c-1.1 0-2-.9-2-2v-9c0-1.1.9-2 2-2z"/><polyline points="18,10 9.5,15 1,10"/><circle cx="20" cy="4" r="3" fill="currentColor" stroke="none"/></svg>)},
    lastAction,
  ];
  return<div style={{position:"fixed",left:0,right:0,bottom:0,zIndex:1100,padding:"18px 34px",background:"#1A1A1A",borderTop:"2px solid #5a52e0",display:"flex",alignItems:"center",gap:16}}>
    <div style={{display:"flex",alignItems:"center",gap:8,minWidth:0}}>
      <div style={{minWidth:24,height:24,borderRadius:999,background:"#F4BD58",display:"flex",alignItems:"center",justifyContent:"center",padding:"0 7px",fontSize:11,fontWeight:700,color:"#1A1A1A",lineHeight:1}}>{count}</div>
      <span style={{fontSize:11,fontWeight:700,color:"#fff",letterSpacing:".04em",textTransform:"uppercase"}}>{count===1?"Message":"Messages"}</span>
    </div>
    <div style={{flex:1,display:"flex",justifyContent:"center",gap:16,flexWrap:"wrap"}}>
      {actions.map(a=>
        <button key={a.key} type="button" onClick={a.onClick} style={{height:36,minWidth:152,padding:"0 14px",borderRadius:5,border:"1px solid #414141",background:"#1A1A1A",color:"#fff",display:"flex",alignItems:"center",justifyContent:"center",gap:8,fontSize:11,fontWeight:700,letterSpacing:".04em",textTransform:"uppercase",cursor:"pointer",transition:"all .15s"}} onMouseEnter={e=>{e.currentTarget.style.background="#000";e.currentTarget.style.color="#F4BD58";const svg=e.currentTarget.querySelector<HTMLElement>('.bulk-ic svg');if(svg)svg.style.color="#F4BD58";}} onMouseLeave={e=>{e.currentTarget.style.background="#1A1A1A";e.currentTarget.style.color="#fff";const svg=e.currentTarget.querySelector<HTMLElement>('.bulk-ic svg');if(svg)svg.style.color="#818cf8";}}>
          <span className="bulk-ic" style={{display:"flex",alignItems:"center",color:"#818cf8"}}>{a.icon}</span>
          <span>{a.label}</span>
        </button>
      )}
    </div>
    <button type="button" onClick={onClear} title="Clear selection" style={{width:36,height:36,borderRadius:5,border:"1px solid #414141",background:"#1A1A1A",display:"flex",alignItems:"center",justifyContent:"center",cursor:"pointer",flexShrink:0,transition:"all .15s"}} onMouseEnter={e=>{e.currentTarget.style.background="#000";const svg=e.currentTarget.querySelector<HTMLElement>('svg');if(svg)svg.style.color="#F4BD58";}} onMouseLeave={e=>{e.currentTarget.style.background="#1A1A1A";const svg=e.currentTarget.querySelector<HTMLElement>('svg');if(svg)svg.style.color="#fff";}}>
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{color:"#fff"}}><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
    </button>
  </div>;
}

Object.assign(window,{InboxPage});
export { InboxPage };
export type { Contact, ActivityRow, InboxItem };
