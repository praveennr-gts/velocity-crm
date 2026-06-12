"use client";
import { useState, useEffect, useRef } from 'react';
import { Ic } from '@/components/crm/Ic';
import { LISTING_DATA, LISTING_IMGS_LG, PFLIO_CFG, type Listing } from '@/lib/crm/listingData';
import { vPortfolioApi, type PortfolioUser } from '@/lib/crm/client';
import type { ContactRow } from '@/components/crm/dashboard/ScheduleSection';

// Shape of a listing-message row as returned by the Portfolio API.
interface ApiMsg {
  id: string;
  body: string;
  createdAt: string;
  listingId?: string | null;
  authorAgentId?: string | null;
  authorUserId?: string | null;
}

// Normalized message shape consumed by the render code.
interface ChatMsg {
  id: string;
  from: 'agent' | 'contact';
  text: string;
  date: string;
  time: string;
  ts: number;
}

// One dropdown option in the thread switcher.
interface ThreadOption {
  id: string;
  listing: Listing | null;
  label: string;
  lastAt: string | null;
}

export function ChatBubble({ contact, listing, onExpand, onClose }: { contact: ContactRow; listing: Listing | null; onExpand: () => void; onClose: () => void }): React.JSX.Element {
  const initials = (contact?.name || "").split(" ").map(s => s[0] || "").join("").slice(0, 2).toUpperCase() || "?";
  return <div style={{ position: "fixed", right: 24, bottom: 24, zIndex: 1199, display: "flex", alignItems: "center", gap: 10, fontFamily: "'Open Sans',sans-serif" }}>
    <div title={(contact?.name || "Contact") + (listing?.addr ? " · " + listing.addr : "")}
      onClick={onExpand}
      style={{ display: "flex", alignItems: "center", gap: 10, padding: "8px 14px 8px 8px", background: "#0f1720", color: "#fff", borderRadius: 30, boxShadow: "0 8px 24px rgba(15,23,32,.35)", cursor: "pointer", border: "1px solid #2a3444" }}>
      <div style={{ width: 32, height: 32, borderRadius: "50%", background: "var(--primary)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 11, fontWeight: 700, flexShrink: 0 }}>{initials}</div>
      <div style={{ display: "flex", flexDirection: "column", lineHeight: 1.2 }}>
        <span style={{ fontSize: 12, fontWeight: 700 }}>{contact?.name || "Chat"}</span>
        <span style={{ fontSize: 10, color: "#94a3b8", maxWidth: 160, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{listing?.addr || ""}</span>
      </div>
      <span onClick={e => { e.stopPropagation(); onClose(); }} style={{ color: "#94a3b8", fontSize: 14, padding: "0 4px", cursor: "pointer" }}>×</span>
    </div>
  </div>;
}

export function ListingChatPanel({ listing, contact, account, onClose, onMinimize }: { listing: Listing | null; contact: ContactRow; account: PortfolioUser | null; onClose: () => void; onMinimize?: () => void }): React.JSX.Element {
  // Active thread state. The panel shows ONE conversation at a time
  // but a dropdown at the top lets the agent flip between every
  // conversation they have with this contact (per-listing threads
  // + direct thread). Initial selection comes from the listing prop
  // (null = direct).
  //
  // The dropdown is the user's preferred UX while the broader chat
  // surface design is settled — see thread-switcher commit notes.
  const [activeListing, setActiveListing] = useState<Listing | null>(listing || null);
  // Direct-thread mode: no listing context. Direct mode hides the
  // listing strip in the header and uses listingId=null on send /
  // 'direct' on read.
  const isDirect = !activeListing;
  // Re-sync if the parent re-mounts with a new listing prop
  // (clicking message icon on a different listing while the panel
  // is already open).
  useEffect(() => { setActiveListing(listing || null); }, [listing?.id]);

  // ── Thread switcher options ─────────────────────────────────────
  // Fetch every message for the contact's account once and group by
  // listing_id (NULL → 'direct'). Each group becomes a dropdown
  // option. We also include a synthetic option for the listing the
  // panel was opened with (so the agent can start a brand-new thread
  // by sending the first message — without it the dropdown would be
  // empty for fresh contacts).
  //
  // `threadsRefresh` is a counter we bump after a successful send so
  // the threads list re-fetches and a brand-new thread shows up in
  // the dropdown without remounting the panel. We can't use
  // messages.length here because messages is declared further down
  // (TDZ).
  const [threads, setThreads] = useState<ThreadOption[]>([]);
  const [threadsRefresh, setThreadsRefresh] = useState(0);
  useEffect(() => {
    let cancelled = false;
    if (!account) return;
    (async () => {
      try {
        const r = await vPortfolioApi.listMessages(account.idUser, undefined) as { data?: ApiMsg[] };
        if (cancelled) return;
        const groups = new Map<string, { listingId: string | null | undefined; messages: ApiMsg[] }>();
        for (const m of (r.data || [])) {
          const k = m.listingId || '__direct__';
          if (!groups.has(k)) groups.set(k, { listingId: m.listingId, messages: [] });
          groups.get(k)!.messages.push(m);
        }
        const ts: ThreadOption[] = [];
        // Always include a 'Direct message' option.
        const directGroup = groups.get('__direct__');
        ts.push({
          id: '__direct__',
          listing: null,
          label: '💬 Direct message',
          lastAt: directGroup ? directGroup.messages[directGroup.messages.length - 1].createdAt : null,
        });
        // One option per listing the contact has messages on.
        for (const [k, g] of groups) {
          if (k === '__direct__') continue;
          const detail = (typeof LISTING_DATA !== 'undefined' && Array.isArray(LISTING_DATA))
            ? LISTING_DATA.find(l => l.id === g.listingId)
            : null;
          ts.push({
            id: g.listingId as string,
            listing: detail || null,
            label: detail ? detail.addr : ('Listing ' + String(g.listingId).slice(0, 8)),
            lastAt: g.messages[g.messages.length - 1].createdAt,
          });
        }
        // If the panel was opened on a listing that has NO existing
        // thread, surface it in the dropdown anyway so the agent can
        // start one by sending the first message.
        if (listing && listing.id && !ts.find(t => t.id === listing.id)) {
          ts.push({ id: listing.id, listing: listing, label: listing.addr + ' (new)', lastAt: null });
        }
        // Sort: most recent activity first; direct sits with the rest
        // by recency. Ties stay in insertion order.
        ts.sort((a, b) => (b.lastAt || '').localeCompare(a.lastAt || ''));
        setThreads(ts);
      } catch (e) {
        if (!cancelled) console.warn('[ListingChatPanel] threads fetch failed:', (e as { message?: string })?.message || e);
      }
    })();
    return () => { cancelled = true; };
  }, [account?.idUser, listing?.id, threadsRefresh]);
  const fmtDate = (d: Date) => { const m = String(d.getMonth() + 1).padStart(2, "0"), dd = String(d.getDate()).padStart(2, "0"), y = String(d.getFullYear()).slice(-2); return `${m}-${dd}-${y}`; };
  const fmtTime = (d: Date) => { let h = d.getHours(); const m = String(d.getMinutes()).padStart(2, "0"); const ap = h >= 12 ? "PM" : "AM"; h = h % 12 || 12; return `${h}:${m} ${ap}`; };
  const today = new Date();
  const seedDate = new Date(today.getTime() - 2 * 24 * 60 * 60 * 1000);
  // Normalize an API row into the {from,text,date,time,ts} shape the
  // existing render code already understands. authorAgentId set ⇒ "agent",
  // authorUserId set ⇒ "contact".
  const fromApi = (row: ApiMsg): ChatMsg => {
    const d = new Date(row.createdAt);
    return {
      id: row.id,
      from: row.authorAgentId ? "agent" : "contact",
      text: row.body,
      date: fmtDate(d),
      time: fmtTime(d),
      ts: d.getTime(),
    };
  };
  const [messages, setMessages] = useState<ChatMsg[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  // Load the thread whenever the listing or account changes. We don't
  // poll — agent will reopen if they want fresh state. (Push-style
  // updates are a future Phase 6 concern.)
  useEffect(() => {
    let cancelled = false;
    if (!account || (!isDirect && !activeListing?.id)) { setMessages([]); setLoading(false); return; }
    setLoading(true); setLoadError(null);
    (async () => {
      try {
        // 'direct' is the API sentinel for "rows with NULL listing_id".
        const r = await vPortfolioApi.listMessages(account.idUser, isDirect ? "direct" : activeListing!.id) as { data?: ApiMsg[] };
        if (cancelled) return;
        setMessages((r.data || []).map(fromApi));
      } catch (e) {
        if (!cancelled) setLoadError((e as { message?: string })?.message || String(e));
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [account?.idUser, activeListing?.id, isDirect]);
  // Scroll the conversation to the bottom on:
  //   - first paint after messages load
  //   - new message appended (incoming SSE or sent)
  //   - the panel being reused for a different conversation (account/
  //     listing/direct change), even if the new thread happens to have
  //     the same message count as the old one
  // Done via requestAnimationFrame so the DOM has laid out the new rows
  // before we measure scrollHeight (the old synchronous version measured
  // a stale height and landed mid-thread on long conversations).
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const id = requestAnimationFrame(() => {
      // Double-rAF: first frame the messages mount, second frame they're
      // measured. Important for HTML message bodies (images/iframes).
      requestAnimationFrame(() => {
        if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
      });
    });
    return () => cancelAnimationFrame(id);
  }, [messages.length, account?.idUser, activeListing?.id, isDirect]);
  // NOTE: We intentionally do NOT clear the unread badge on panel
  // open. The Inbox row should persist until the agent actually
  // replies — opening the panel and walking away shouldn't make the
  // ticket disappear. markRead is fired below in send() after a
  // successful POST instead.
  // Register the active chat scope so realtime-toast.js can suppress
  // toasts for the thread the agent is currently viewing. Cleared on
  // unmount (panel closes OR is minimized).
  useEffect(() => {
    if (!account) return;
    // listingId === null in scope means "direct thread" — the
    // toast-suppression check matches null === null for direct
    // messages while the agent has the direct panel open.
    (window as { __velocityActiveChatScope?: unknown }).__velocityActiveChatScope = {
      idUser: account.idUser,
      listingId: isDirect ? null : (activeListing?.id || null),
    };
    return () => { (window as { __velocityActiveChatScope?: unknown }).__velocityActiveChatScope = null; };
  }, [account?.idUser, activeListing?.id, isDirect]);
  // Live-append: subscribe to the CRM's SSE stream and add incoming
  // visitor messages to the open thread without a refresh. The server
  // suppresses echo of the agent's own messages, so we only see visitor
  // posts here.
  //
  // GUARDED: window.vPortfolioApi.onEvent does not exist in the new app.
  // Access it defensively and no-op when absent.
  useEffect(() => {
    const api = vPortfolioApi as unknown as { onEvent?: (cb: (e: { type: string; data: { idUser: number; listingId?: string | null; id: string; body: string; createdAt: string; authorUserId?: string | null; authorAgentId?: string | null } }) => void) => () => void };
    if (!account || !api.onEvent) return;
    const off = api.onEvent(({ type, data }) => {
      if (type !== "listing_message_created") return;
      if (data.idUser !== account.idUser) return;
      // Match per-listing OR direct-thread messages depending on mode.
      const wantId = isDirect ? null : activeListing?.id || null;
      if ((data.listingId || null) !== wantId) return;
      setMessages(prev => prev.some(m => m.id === data.id) ? prev : [...prev, fromApi({
        id: data.id, body: data.body, createdAt: data.createdAt,
        authorUserId: data.authorUserId, authorAgentId: data.authorAgentId,
      })]);
    });
    return () => off();
  }, [account?.idUser, activeListing?.id, isDirect]);
  const canSend = !!account && !!draft.trim() && !sending;
  const send = async () => {
    const t = draft.trim();
    if (!t || !account || sending) return;
    setSending(true);
    try {
      // listingId=null on the wire signals a direct-thread message.
      const created = await vPortfolioApi.sendMessage(account.idUser, isDirect ? null : activeListing!.id, t) as ApiMsg;
      setMessages(m => [...m, fromApi(created)]);
      setDraft("");
      // Re-fetch threads so a freshly-started thread (first message
      // on a listing) joins the dropdown without remounting.
      setThreadsRefresh(n => n + 1);
      // Now that the agent has actually replied, clear the unread
      // badge / Inbox row for this thread. Pass null for direct so
      // markRead removes the right key in vRealtime.
      //
      // GUARDED: window.vRealtime does not exist in the new app.
      const rt = (window as unknown as { vRealtime?: { getUnreadListings: (e: string) => string[]; subscribe: (cb: () => void) => () => void; markRead: (email: string, listingId: string | null) => void } }).vRealtime;
      if (contact?.email && rt) {
        rt.markRead(contact.email, isDirect ? null : activeListing!.id);
      }
    } catch (e) {
      console.warn("[ListingChatPanel] sendMessage failed:", (e as { message?: string })?.message || e);
      alert("Couldn't send message: " + ((e as { message?: string })?.message || e));
    } finally {
      setSending(false);
    }
  };
  // Entry animation — start off-screen right, then transition in on
  // mount so opening the panel feels like a slide-in instead of a hard
  // pop. Mirrors the website-side chat panel behavior for visual
  // consistency.
  const [panelOpen, setPanelOpen] = useState(false);
  useEffect(() => {
    const r = requestAnimationFrame(() => setPanelOpen(true));
    return () => cancelAnimationFrame(r);
  }, []);

  const initials = (contact?.name || "").split(" ").map(s => s[0] || "").join("").slice(0, 2).toUpperCase() || "??";
  // Per-listing chrome — guarded so direct-mode (no listing) doesn't crash.
  const pflio = isDirect ? null : (activeListing?.pflio || "Suggested");
  const pflioColor = isDirect ? null : (PFLIO_CFG[pflio as string] || { c: "#94a3b8", bg: "#f1f5f9" });
  const fmtP = (v: number) => "$" + v.toLocaleString();
  const headerDate = fmtDate(messages[messages.length - 1] ? new Date(messages[messages.length - 1].ts) : today);
  const suggestedDate = fmtDate(new Date(seedDate.getTime() - 80 * 24 * 60 * 60 * 1000));
  const imgIdx = isDirect ? 0 : (Math.abs((activeListing?.id || "").split("").reduce((a, c) => a + c.charCodeAt(0), 0)) % LISTING_IMGS_LG.length);
  // Thread switcher value — match the active selection.
  const switcherValue = isDirect ? '__direct__' : (activeListing?.id || '');
  const onSwitchThread = (e: { target: { value: string } }) => {
    const id = e.target.value;
    if (id === '__direct__') { setActiveListing(null); return; }
    const t = threads.find(x => x.id === id);
    if (t && t.listing) { setActiveListing(t.listing); }
    else if (typeof LISTING_DATA !== 'undefined' && Array.isArray(LISTING_DATA)) {
      const detail = LISTING_DATA.find(l => l.id === id);
      if (detail) setActiveListing(detail);
    }
  };
  // Fallback option list — render even before the threads fetch
  // resolves so the dropdown bar isn't blank on first paint.
  const fallbackOption = isDirect
    ? { id: '__direct__', label: '💬 Direct message' }
    : { id: activeListing?.id || '__direct__', label: activeListing?.addr || '💬 Direct message' };
  const dropdownOptions = threads.length > 0 ? threads : [fallbackOption];
  return <div style={{ position: "fixed", top: 0, right: 0, bottom: 0, width: 400, background: "#fff", borderLeft: "1px solid #e2e8f0", boxShadow: "-12px 0 32px rgba(15,23,32,.10)", zIndex: 1200, display: "flex", flexDirection: "column", fontFamily: "'Open Sans',sans-serif", transform: panelOpen ? "translateX(0)" : "translateX(100%)", transition: "transform .35s cubic-bezier(.2,.85,.3,1.05)" }}>
    {/* Thread switcher — at the very top, ABOVE the black header,
        so the agent can flip between conversations with this contact
        without leaving the panel. The earlier "Thread" label + dropdown
        bar was redundant: the listing strip below already tells the agent
        which conversation they're in, and direct/listing threads are
        switched by clicking inbox rows rather than by changing this
        dropdown. Removed for clarity. */}
    <div style={{ background: "#000", color: "#fff", padding: "12px 16px", display: "flex", alignItems: "center", gap: 10, flexShrink: 0 }}>
      {isDirect
        ? <div style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 11, fontWeight: 600, color: "#a5a0ff" }}><span>💬 Direct</span></div>
        : <div style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 11, fontWeight: 600 }}>
          <div style={{ width: 10, height: 10, borderRadius: 2, background: pflioColor!.c }} />
          <span>{pflio}</span>
        </div>}
      <div style={{ flex: 1, textAlign: "center", fontSize: 13, fontWeight: 600, letterSpacing: ".2px" }}>{contact?.name || "Contact"}</div>
      {/* Date label removed — per-message timestamps below already convey
          when each message was sent; the header date was a static
          "today" string that didn't carry useful context. */}
      {onMinimize && <button onClick={onMinimize} title="Minimize" style={{ marginLeft: 6, background: "transparent", border: "none", color: "rgba(255,255,255,.7)", cursor: "pointer", padding: 4, display: "flex", alignItems: "center", justifyContent: "center", borderRadius: 4 }} onMouseEnter={e => { e.currentTarget.style.color = "#fff"; e.currentTarget.style.background = "rgba(255,255,255,.12)"; }} onMouseLeave={e => { e.currentTarget.style.color = "rgba(255,255,255,.7)"; e.currentTarget.style.background = "transparent"; }}>
        {/* Downward chevron — "collapse this panel down to the dock
            bubble." More directional than a bare line at this contrast,
            while staying bare-bones (matches the X next to it). */}
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="6 9 12 15 18 9" /></svg>
      </button>}
      <button onClick={onClose} style={{ marginLeft: 6, background: "transparent", border: "none", color: "rgba(255,255,255,.7)", cursor: "pointer", padding: 2, display: "flex", alignItems: "center" }} onMouseEnter={e => e.currentTarget.style.color = "#fff"} onMouseLeave={e => e.currentTarget.style.color = "rgba(255,255,255,.7)"}><Ic name="X" size={16} /></button>
    </div>
    {/* Listing tile — clickable when a listing is in scope. Click takes
        the agent to this contact's detail page → Listings tab with the
        listing's detail overlay auto-opened (see velocity:navigate-to-
        listing handler in app.jsx). The hover affordance (subtle bg +
        right-chevron fade) tells the agent it's interactive without
        being noisy. Direct threads have no listing context, so this
        whole strip is replaced by the muted "Direct message" label. */}
    <div onClick={isDirect ? undefined : (() => {
      try {
        window.dispatchEvent(new CustomEvent("velocity:navigate-to-listing", {
          detail: { visitorEmail: contact?.email, listingId: activeListing?.id },
        }));
      } catch { /* no listener — harmless */ }
    })}
      onMouseEnter={isDirect ? undefined : (e => {
        e.currentTarget.style.background = "#f8fafc";
        const ch = e.currentTarget.querySelector(".chat-hdr-chev") as HTMLElement | null;
        if (ch) ch.style.opacity = "1";
      })}
      onMouseLeave={isDirect ? undefined : (e => {
        e.currentTarget.style.background = "#fff";
        const ch = e.currentTarget.querySelector(".chat-hdr-chev") as HTMLElement | null;
        if (ch) ch.style.opacity = "0";
      })}
      style={{ padding: "14px 16px", display: "flex", gap: 12, alignItems: "center", borderBottom: "1px solid #eef1f6", flexShrink: 0, cursor: isDirect ? "default" : "pointer", background: "#fff", transition: "background .15s" }}>
      {isDirect ? null : <>
        <div style={{ width: 74, height: 58, borderRadius: 6, overflow: "hidden", background: "#e2e8f0", flexShrink: 0 }}><img src={LISTING_IMGS_LG[imgIdx]} alt="" style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} /></div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 14, fontWeight: 700, color: "#0f1f75", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{activeListing!.addr}</div>
          <div style={{ fontSize: 12, color: "#64748b", marginTop: 2 }}>{activeListing!.city}</div>
          <div style={{ fontSize: 12, color: "#0f1f75", marginTop: 4, fontWeight: 600 }}>{fmtP(activeListing!.price)} | {activeListing!.beds} BD | {activeListing!.baths} BA</div>
        </div>
        <span className="chat-hdr-chev" title="Open listing details" style={{ display: "inline-flex", alignItems: "center", color: "#94a3b8", opacity: 0, transition: "opacity .15s", flexShrink: 0 }}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="9 18 15 12 9 6" /></svg>
        </span>
      </>}
      {isDirect && <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: 13, fontWeight: 600, color: "#0f1f75" }}>Direct message</div>
        <div style={{ fontSize: 11.5, color: "#64748b", marginTop: 2 }}>Not tied to a specific listing.</div>
      </div>}
    </div>
    {!isDirect && <div style={{ background: "#e8eaf6", padding: "8px 16px", display: "flex", alignItems: "center", gap: 8, flexShrink: 0, borderBottom: "1px solid #d8dbe8" }}>
      <span style={{ display: "inline-flex", color: "#64748b" }}><Ic name="ThumbsUp" size={13} /></span>
      <span style={{ fontSize: 11, fontWeight: 600, color: "#475569", flex: 1 }}>Suggested</span>
      <span style={{ fontSize: 11, color: "#94a3b8" }}>{suggestedDate}</span>
    </div>}
    <div ref={scrollRef} style={{ flex: 1, overflowY: "auto", padding: "16px 16px 8px", background: "#fff", display: "flex", flexDirection: "column", gap: 14 }}>
      {!account ? <div style={{ margin: "auto 0", textAlign: "center", fontSize: 12, color: "#94a3b8", padding: "0 24px" }}>This contact doesn't have a Portfolio account yet — there's no thread to load. Once they register on a Portfolio website, messages will appear here.</div> : null}
      {account && loading ? <div style={{ margin: "auto", fontSize: 12, color: "#94a3b8" }}>Loading messages…</div> : null}
      {account && loadError ? <div style={{ margin: "auto", fontSize: 12, color: "#b91c1c" }}>Couldn't load: {loadError}</div> : null}
      {account && !loading && !loadError && messages.length === 0 ? <div style={{ margin: "auto", fontSize: 12, color: "#94a3b8", textAlign: "center", padding: "0 24px" }}>No messages yet. Send the first one below.</div> : null}
      {account && !loading && !loadError && messages.map((m, i) => m.from === "contact" ?
        <div key={i} style={{ display: "flex", gap: 10, alignItems: "flex-start" }}>
          <div style={{ width: 32, height: 32, borderRadius: "50%", background: "#94a3b8", color: "#fff", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 11, fontWeight: 700, flexShrink: 0 }}>{initials}</div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 10, color: "#94a3b8", marginBottom: 4 }}>{m.date} {m.time}</div>
            <div style={{ background: "#f1f5f9", color: "#334155", padding: "10px 12px", borderRadius: "4px 12px 12px 12px", fontSize: 12.5, lineHeight: 1.5, wordBreak: "break-word" }}>{m.text}</div>
          </div>
        </div>
        :
        <div key={i} style={{ display: "flex", flexDirection: "column", alignItems: "flex-end" }}>
          <div style={{ fontSize: 10, color: "#94a3b8", marginBottom: 4 }}>{m.date} {m.time}</div>
          <div style={{ background: "#dde2f5", color: "#1e293b", padding: "10px 12px", borderRadius: "12px 4px 12px 12px", fontSize: 12.5, lineHeight: 1.5, maxWidth: "82%", wordBreak: "break-word" }}>{m.text}</div>
        </div>
      )}
    </div>
    <div style={{ padding: "12px 14px", borderTop: "1px solid #eef1f6", background: "#f8fafc", flexShrink: 0 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, background: "#fff", border: "1px solid #d4d4e8", borderRadius: 8, padding: "8px 10px" }}>
        <input value={draft} onChange={e => setDraft(e.target.value)} onKeyDown={e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } }} placeholder={account ? (sending ? "Sending…" : "Enter Message") : "Contact has no Portfolio account"} disabled={!account || sending} style={{ flex: 1, border: "none", outline: "none", background: "transparent", fontSize: 13, color: "#334155", fontFamily: "'Open Sans',sans-serif" }} />
        <button onClick={send} disabled={!canSend} style={{ width: 28, height: 28, borderRadius: 6, border: "none", background: canSend ? "var(--primary)" : "#cbd5e1", color: "#fff", cursor: canSend ? "pointer" : "default", display: "inline-flex", alignItems: "center", justifyContent: "center", flexShrink: 0, transition: "background .15s" }}><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><line x1="5" y1="12" x2="19" y2="12" /><polyline points="13 6 19 12 13 18" /></svg></button>
      </div>
    </div>
  </div>;
}

// ── useListingUnreadSet(email) ───────────────────────────────────────────
// Subscribes to vRealtime (in-memory unread tracker). Returns a Set of
// listing ids that have unread visitor messages for this contact's email.
// Powers the small red dot we render on the listing row's message icon
// in the Portfolio tab.
//
// GUARDED: window.vRealtime does not exist in the new app. When absent,
// the hook returns an empty Set and never subscribes.
export function useListingUnreadSet(email: string): Set<string> {
  const rt = (window as unknown as { vRealtime?: { getUnreadListings: (e: string) => string[]; subscribe: (cb: () => void) => () => void; markRead: (email: string, listingId: string | null) => void } }).vRealtime;
  const get = () => new Set<string>((rt && rt.getUnreadListings(email)) || []);
  const [s, setS] = useState<Set<string>>(get);
  useEffect(() => {
    if (!rt) return;
    const update = () => setS(get());
    update();
    return rt.subscribe(update);
  }, [email]);
  return s;
}
