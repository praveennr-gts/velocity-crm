"use client";
// SocialMarketing — Marketing > Social Media. Faithful port of
// crm/js/social-marketing.jsx's main page layout (SocialMarketingPage
// at line 10238 of the original).
//
// What matches the original:
//  • Hero band: gradient (purple→magenta→indigo), 16px radius, with
//    "✨ SOCIAL MEDIA STUDIO" tracked uppercase title across the top
//    + a fading divider line, h1 (30px / weight 800 / -.02em letter-
//    spacing), 4-line description paragraph, 3 staggered phone-shaped
//    listing photos on the right, "Create New Post" white pill with
//    gold send icon, connected-accounts cluster bottom-right
//  • Recent Posts heading "Recent Posts · 10" (14px / weight 700)
//  • SocialPostFilters row (only shows when >= 3 posts):
//    - Status pill tabs: All / Drafts / Creating / Created / Scheduled
//      / Past due, with colored dots and count badges (zero-count
//      chips hidden except All and the active one)
//    - Search-by-address rounded input
//    - Performance pill button
//  • Recent posts GRID (not horizontal scroll):
//    repeat(auto-fill, minmax(180px, 1fr)), gap 14
//  • Dark navy cards (#1c2740 bg, #2d3a55 border) with:
//    - 9:12 (3:4) aspect ratio photo
//    - Bottom-up dark gradient (linear-gradient to top, rgba(0,0,0,.85)
//      → transparent at 50%) so the overlay text is readable
//    - Status pill TL (Saved Draft grey, Creating purple, Created gold,
//      Posting purple, Posted green, Scheduled gold, Past due red,
//      Create Failed red, Post Failed red)
//    - Address + date overlay ON the photo (white text bottom-left)
//    - "Video · 32s · 8 Photos" subtitle
//
// What's DEFERRED (composer flow + render polling):
//  • Composer wizard (photo picker / AI caption / voice / music)
//  • Render progress polling via vSocialApi.getRenderProgress
//  • Per-platform publish state strip under the badge
//  • Video lightbox + detail panel modals
//  • Cross-post Performance report

import React, { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Ic } from '@/components/crm/Ic';
import Toast from '@/components/crm/Toast';
import ConfirmModal from '@/components/crm/modals/ConfirmModal';
import SocialPostComposer, { type ComposerListing } from '@/components/crm/modals/SocialPostComposer';
import ListingPickerModal, { type PickerListing } from '@/components/crm/modals/ListingPickerModal';
import PostDetailPanel, { type DetailPost } from '@/components/crm/modals/PostDetailPanel';
import { vSocialApi, vListingsApi } from '@/lib/crm/client';

interface SocialPost {
  id: string;
  listingId?: string;
  listingAddr?: string;
  listingCity?: string;
  primaryPhoto?: string;
  caption?: string;
  postType?: 'image' | 'video' | 'carousel' | 'photo' | string;
  customStatus?: { color?: string; label?: string } | null;
  customPrice?: string;
  status?: 'draft' | 'scheduled' | 'published' | string;
  scheduledAt?: string | null;
  firstPublishedAt?: string | null;
  createdAt?: string;
  updatedAt?: string;
  platforms?: string[];
  renderedVideoUrl?: string | null;
  renderedVideoDurationMs?: number | null;
  photoOrder?: Array<{ idx: number; included: boolean }>;
  tone?: string;
}

function useSocialPosts() {
  return useQuery({
    queryKey: ['social-posts', 'list'],
    queryFn: async () => {
      const res = await vSocialApi.listPosts({ limit: 100 });
      return res.items as SocialPost[];
    },
  });
}

// Listings — full shape returned by GET /listings. The composer reads
// listing.photos (full array, not just primaryPhoto), listing.description
// (used to seed narrationScript), and listing.beds/baths/sqft (used to
// build the default caption + stats overlay). Without this query the
// ListingPickerModal can only fall back to listings derived from the
// posts table, which is why testers were seeing fewer entries with one
// photo each + empty narration.
interface FullListing {
  id: string;
  addr: string;
  city?: string;
  state?: string;
  price?: number;
  beds?: number;
  baths?: number;
  sqft?: number;
  type?: string;
  status?: string;
  description?: string;
  photos?: string[];
}
function useListings() {
  return useQuery({
    queryKey: ['listings', 'list'],
    queryFn: async () => {
      const res = await vListingsApi.list({ limit: 100 });
      return (res.data || []) as FullListing[];
    },
  });
}

// ── classifyPostStatus — ported from crm/js/social-marketing.jsx
// line 10221. Determines which filter-chip bucket a post belongs to.
function classifyPostStatus(post: SocialPost): string {
  const scheduled = post.scheduledAt ? new Date(post.scheduledAt) : null;
  if (scheduled) return scheduled.getTime() > Date.now() ? 'scheduled' : 'pastdue';
  if (post.postType === 'video') {
    if (post.renderedVideoUrl) return 'created';
    const ageMs = Date.now() - new Date(post.createdAt || 0).getTime();
    if (ageMs < 3 * 60 * 1000) return 'rendering';
  }
  return 'draft';
}

export default function SocialMarketing() {
  const { data, isLoading } = useSocialPosts();
  const { data: listingsData } = useListings();
  const queryClient = useQueryClient();
  const [statusFilter, setStatusFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [delTarget, setDelTarget] = useState<SocialPost | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  // Composer flow is now 2-step (matches the original):
  //   1. ListingPickerModal — agent picks which listing to post about
  //   2. SocialPostComposer — fills in caption, post type, platforms
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickedListing, setPickedListing] = useState<ComposerListing | null>(null);
  // Detail panel — opens when an existing card is clicked.
  const [detailPost, setDetailPost] = useState<SocialPost | null>(null);

  const posts = data || [];

  const filtered = useMemo(() => {
    let list = posts;
    if (statusFilter !== 'all') list = list.filter((p) => classifyPostStatus(p) === statusFilter);
    const q = search.trim().toLowerCase();
    if (q) {
      list = list.filter((p) => ((p.listingAddr || '').toLowerCase().includes(q)
        || (p.listingCity || '').toLowerCase().includes(q)
        || (p.caption || '').toLowerCase().includes(q)));
    }
    return list;
  }, [posts, statusFilter, search]);

  // Filter chip counts — recomputed on every recent change so chip
  // badges stay in sync as posts move between buckets.
  const counts = useMemo(() => {
    const c: Record<string, number> = { all: posts.length, draft: 0, rendering: 0, created: 0, scheduled: 0, pastdue: 0 };
    posts.forEach((p) => { const k = classifyPostStatus(p); c[k] = (c[k] || 0) + 1; });
    return c;
  }, [posts]);

  const confirmDelete = async () => {
    if (!delTarget) return;
    const id = delTarget.id;
    setDelTarget(null);
    try {
      await vSocialApi.deletePost(id);
      queryClient.invalidateQueries({ queryKey: ['social-posts', 'list'] });
      setToastMsg('Post deleted');
    } catch (e) {
      setToastMsg('Delete failed: ' + (e instanceof Error ? e.message : ''));
    }
  };

  // Pull 3 photos for the hero from the first post that has a
  // primary photo (closest analog without a real Listings API on
  // 5174 — the original uses listings[0].photos[0..2]).
  const heroPhotos = useMemo(() => {
    const seen = new Set<string>();
    const out: string[] = [];
    for (const p of posts) {
      if (p.primaryPhoto && !seen.has(p.primaryPhoto)) {
        out.push(p.primaryPhoto); seen.add(p.primaryPhoto);
      }
      if (out.length === 3) break;
    }
    return out;
  }, [posts]);

  // Real listings from GET /listings — full photos array + description
  // + beds/baths/sqft. This is what the picker shows and what gets
  // handed off to the composer, so the photo strip, narration script,
  // and stats overlay all have the data they need.
  //
  // Falls back to listings derived from posts if the listings query
  // hasn't responded yet (or if the backend doesn't have the listings
  // table seeded). Falling back means at least SOMETHING shows in the
  // picker during slow loads rather than a flash of "no listings".
  const derivedListings = useMemo<PickerListing[]>(() => {
    if (listingsData && listingsData.length > 0) {
      // Pass listings through verbatim so the composer sees every field
      // it expects (description for narration script, full photos array
      // for the photo strip, type/status for status preset matching, etc.).
      return listingsData.map((L) => ({ ...L, photos: L.photos || [] } as unknown as PickerListing));
    }
    // Fallback: build a thin listing set from the posts table.
    const map = new Map<string, PickerListing>();
    for (const p of posts) {
      if (!p.listingId || !p.listingAddr) continue;
      if (!map.has(p.listingId)) {
        map.set(p.listingId, {
          id: p.listingId,
          addr: p.listingAddr,
          city: p.listingCity,
          photos: p.primaryPhoto ? [p.primaryPhoto] : [],
        });
      }
    }
    return Array.from(map.values());
  }, [listingsData, posts]);

  return (
    <div style={{ flex: 1, padding: '36px 36px 60px', background: '#f8fafc', minHeight: 0, overflow: 'auto' }}>
      {/* ── Hero band ──────────────────────────────────────────── */}
      <div style={{
        borderRadius: 16, padding: '28px 36px 30px',
        background: 'linear-gradient(135deg, var(--primary) 0%, var(--violet) 60%, #6366f1 100%)',
        color: '#fff', position: 'relative', overflow: 'hidden',
        boxShadow: '0 12px 40px rgba(var(--primary-rgb),.25)',
      }}>
        {/* Soft radial gradients for the "shine" — same as original */}
        <div style={{
          position: 'absolute', inset: 0,
          backgroundImage: 'radial-gradient(circle at 80% 20%, rgba(var(--brand-gold-rgb),.18), transparent 50%), radial-gradient(circle at 10% 90%, rgba(255,255,255,.12), transparent 40%)',
          pointerEvents: 'none',
        }} />

        {/* Title bar — "✨ SOCIAL MEDIA STUDIO" tracked uppercase with fading divider */}
        <div style={{ position: 'relative', display: 'flex', alignItems: 'center', gap: 7, marginBottom: 18 }}>
          <Ic name="Stars" size={22} style={{ color: '#f4bd58' }} />
          <div style={{
            fontSize: 11.5, fontWeight: 800, letterSpacing: '2.5px',
            color: 'rgba(255,255,255,.95)', textTransform: 'uppercase',
            whiteSpace: 'nowrap', textShadow: '0 1px 2px rgba(0,0,0,.18)',
          }}>Social Media Studio</div>
          <div style={{ flex: 1, height: 1, background: 'linear-gradient(90deg, rgba(255,255,255,.32), rgba(255,255,255,0))' }} />
        </div>

        {/* Headline + paragraph (left) + 3 phone images (right) */}
        <div style={{ position: 'relative', display: 'flex', alignItems: 'center', gap: 32, flexWrap: 'wrap' }}>
          <div style={{ flex: 1, minWidth: 280 }}>
            <h1 style={{
              fontSize: 30, fontWeight: 800, lineHeight: 1.15,
              letterSpacing: '-0.02em', margin: 0, marginBottom: 12,
            }}>Turn any listing into a polished social post in 60&nbsp;seconds.</h1>
            <p style={{
              fontSize: 14, lineHeight: 1.55, margin: 0, opacity: .92, maxWidth: 720,
              textWrap: 'balance' as React.CSSProperties['textWrap'],
            }}>
              AI powered builder uses existing listing information to automatically create a
              professional high resolution 60 frame per second video with music and voice
              narration. AI writes the post and narration from your property description that
              you can choose to edit and post to Instagram, Facebook and TikTok with the click
              of a button.
            </p>
          </div>
          {/* 3 staggered phone-shaped photos — same as the original.
              translateY makes the middle one pop forward, the right one
              slightly raised — keeps the trio from reading as a flat row. */}
          <div style={{ display: 'flex', gap: 10, flexShrink: 0 }}>
            {heroPhotos.map((url, i) => (
              <div key={i} style={{
                width: 84, aspectRatio: '9 / 16', borderRadius: 8,
                backgroundImage: `url("${url}")`,
                backgroundSize: 'cover', backgroundPosition: 'center',
                boxShadow: '0 8px 18px rgba(0,0,0,.3)',
                border: '1px solid rgba(255,255,255,.2)',
                transform: i === 1 ? 'translateY(-12px)' : i === 2 ? 'translateY(-6px)' : 'none',
                transition: 'transform .3s',
              }} />
            ))}
          </div>
        </div>

        {/* Bottom row: Create New Post (left), Connected Accounts (right) */}
        <div style={{
          position: 'relative', marginTop: 26,
          display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between',
          gap: 24, flexWrap: 'wrap',
        }}>
          <button onClick={() => setPickerOpen(true)} style={{
            background: '#fff', color: 'var(--primary)', border: 'none',
            padding: '14px 26px', borderRadius: 10,
            fontSize: 14, fontWeight: 700, cursor: 'pointer',
            display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 8,
            boxShadow: '0 8px 20px rgba(0,0,0,.18)', lineHeight: 1, marginBottom: 7,
            transition: 'transform .15s, box-shadow .15s',
          }}
            onMouseEnter={(e) => { e.currentTarget.style.transform = 'translateY(-2px)'; e.currentTarget.style.boxShadow = '0 12px 28px rgba(0,0,0,.22)'; }}
            onMouseLeave={(e) => { e.currentTarget.style.transform = ''; e.currentTarget.style.boxShadow = '0 8px 20px rgba(0,0,0,.18)'; }}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#f4bd58" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0, marginLeft: -5 }}>
              <line x1="22" y1="2" x2="11" y2="13" />
              <polygon points="22 2 15 22 11 13 2 9 22 2" />
            </svg>
            <span>Create New Post</span>
          </button>
          <div style={{ width: 272, display: 'flex', justifyContent: 'center' }}>
            <HeroConnectedAccounts />
          </div>
        </div>
      </div>

      {/* ── Recent Posts ────────────────────────────────────────── */}
      <div style={{ marginTop: 36 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
          <h2 style={{ fontSize: 14, fontWeight: 700, color: '#0f1720', margin: 0, letterSpacing: '.2px' }}>
            Recent Posts {posts.length > 0 && <span style={{ color: '#64748b', fontWeight: 500, marginLeft: 6 }}>· {posts.length}</span>}
          </h2>
        </div>

        {/* Filters only when there's enough to filter through */}
        {posts.length >= 3 && (
          <PostFilters
            statusFilter={statusFilter} onStatusChange={setStatusFilter}
            query={search} onQueryChange={setSearch}
            counts={counts}
            onOpenReport={() => setToastMsg('Performance report ports next — use port 8000 for full analytics.')}
          />
        )}

        {isLoading ? (
          <div style={{ padding: 60, color: '#64748b', fontSize: 13, textAlign: 'center' }}>Loading posts…</div>
        ) : posts.length === 0 ? (
          <EmptyState onNewPost={() => setPickerOpen(true)} />
        ) : filtered.length === 0 ? (
          <FilterEmptyState onClear={() => { setStatusFilter('all'); setSearch(''); }} />
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))', gap: 14 }}>
            {filtered.map((p) => <PostCard key={p.id} post={p} onDelete={() => setDelTarget(p)} onOpen={() => setDetailPost(p)} />)}
          </div>
        )}
      </div>

      {/* ── Modals: 2-step composer flow + detail panel ────────── */}
      {pickerOpen && (
        <ListingPickerModal
          listings={derivedListings}
          onClose={() => setPickerOpen(false)}
          onPick={(L) => { setPickerOpen(false); setPickedListing(L as ComposerListing); }}
        />
      )}
      {pickedListing && (
        <SocialPostComposer
          listing={pickedListing}
          agent={null}
          initialPost={null}
          onClose={() => setPickedListing(null)}
          onSave={() => {
            setPickedListing(null);
            queryClient.invalidateQueries({ queryKey: ['social-posts', 'list'] });
            setToastMsg('Post created');
          }}
          setToast={(msg: string) => setToastMsg(msg)}
        />
      )}
      {detailPost && (
        <PostDetailPanel
          post={detailPost as DetailPost}
          listings={derivedListings}
          onClose={() => setDetailPost(null)}
          onEdit={() => { setPickedListing(detailPost as unknown as ComposerListing); setDetailPost(null); }}
          onDelete={() => { setDelTarget(detailPost); setDetailPost(null); }}
          onDuplicate={() => {}}
          onReschedule={() => {}}
          setToast={(msg: string) => setToastMsg(msg)}
        />
      )}
      <ConfirmModal
        open={!!delTarget}
        title="Delete Post" iconName="Trash"
        itemName={delTarget?.listingAddr || delTarget?.id}
        message="This will remove the post and its render. Cannot be undone."
        destructive
        onClose={() => setDelTarget(null)}
        onConfirm={confirmDelete}
      />
      {/* Toast self-positions bottom-right via the `.toast` class. */}
      {toastMsg && <Toast msg={toastMsg} onDone={() => setToastMsg(null)} />}
    </div>
  );
}

// ── HeroConnectedAccounts ──────────────────────────────────
// Cluster shown on the bottom-right of the hero. Matches the
// original's structure: small label + row of 56×56 round chips
// with gold ring + glow (connected style). For 5174 the chips
// always render as connected — real OAuth handshake belongs in
// a follow-up port.
function HeroConnectedAccounts() {
  return (
    <div style={{ position: 'relative', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 14 }}>
      <div style={{
        fontSize: 11, color: 'rgba(255,255,255,.85)', fontWeight: 700,
        letterSpacing: '.6px', textTransform: 'uppercase',
      }}>Connected Accounts</div>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 22 }}>
        <ChipBadge platform="instagram" />
        <ChipBadge platform="facebook" />
        <ChipBadge platform="tiktok" />
      </div>
    </div>
  );
}
function ChipBadge({ platform }: { platform: 'instagram' | 'facebook' | 'tiktok' }) {
  // Connected-accounts circle — solid brand-color background (user
  // prefers this over the gold-ring active style from the original).
  const bg = platform === 'instagram'
    ? 'linear-gradient(135deg, #fbb645 0%, #e1306c 60%, #c13584 100%)'
    : platform === 'facebook'
      ? '#1877f2'
      : '#000';
  return (
    <div style={{
      width: 56, height: 56, borderRadius: '50%',
      background: bg, color: '#fff',
      border: '2px solid #fbbf24',
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      boxShadow: '0 4px 14px rgba(0,0,0,.25)',
    }}><PlatformGlyph platform={platform} size={26} /></div>
  );
}

// ── PostFilters ────────────────────────────────────────────
// Status pill row + search + Performance — ported from
// SocialPostFilters in the original (line 10139).
function PostFilters({ statusFilter, onStatusChange, query, onQueryChange, counts, onOpenReport }: {
  statusFilter: string;
  onStatusChange: (v: string) => void;
  query: string;
  onQueryChange: (v: string) => void;
  counts: Record<string, number>;
  onOpenReport: () => void;
}) {
  const TABS: Array<{ key: string; label: string; color: string }> = [
    { key: 'all',       label: 'All',       color: 'var(--primary)' },
    { key: 'draft',     label: 'Drafts',    color: '#64748b' },
    { key: 'rendering', label: 'Creating',  color: 'var(--warning)' },
    { key: 'created',   label: 'Created',   color: '#16a34a' },
    { key: 'scheduled', label: 'Scheduled', color: '#b45309' },
    { key: 'pastdue',   label: 'Past due',  color: '#dc2626' },
  ];
  return (
    <div style={{
      display: 'flex', alignItems: 'center', justifyContent: 'space-between',
      gap: 14, marginBottom: 14, flexWrap: 'wrap',
    }}>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
        {TABS.map((t) => {
          const active = statusFilter === t.key;
          const count = counts[t.key] || 0;
          if (count === 0 && t.key !== 'all' && !active) return null;
          return (
            <button key={t.key} onClick={() => onStatusChange(t.key)} style={{
              padding: '6px 12px',
              background: active ? '#fff' : 'transparent',
              color: active ? '#0f1720' : '#64748b',
              border: '1px solid ' + (active ? 'var(--primary)' : '#e2e8f0'),
              borderRadius: 20,
              fontSize: 11.5, fontWeight: active ? 700 : 600,
              cursor: 'pointer', transition: 'all .15s',
              display: 'inline-flex', alignItems: 'center', gap: 6,
              boxShadow: active ? '0 2px 8px rgba(var(--primary-rgb),.15)' : 'none',
            }}>
              <span style={{ width: 7, height: 7, borderRadius: '50%', background: t.color }} />
              <span>{t.label}</span>
              <span style={{
                fontSize: 10, color: active ? 'var(--primary)' : '#94a3b8',
                fontWeight: 700, minWidth: 12, textAlign: 'center',
              }}>{count}</span>
            </button>
          );
        })}
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flex: '0 0 auto' }}>
        <div style={{ position: 'relative', flex: '0 0 auto', minWidth: 200, maxWidth: 280 }}>
          <span style={{
            position: 'absolute', top: '50%', left: 10, transform: 'translateY(-50%)',
            display: 'flex', pointerEvents: 'none', color: '#94a3b8',
          }}><Ic name="Search" size={13} /></span>
          <input
            type="text" value={query} onChange={(e) => onQueryChange(e.target.value)}
            placeholder="Search by address…"
            style={{
              width: '100%', padding: '7px 12px 7px 30px',
              background: '#fff', border: '1px solid #e2e8f0',
              borderRadius: 20, fontSize: 12, color: '#0f1720',
              outline: 'none', boxSizing: 'border-box',
              transition: 'border-color .15s, box-shadow .15s',
            }}
            onFocus={(e) => { e.currentTarget.style.borderColor = 'var(--primary)'; e.currentTarget.style.boxShadow = '0 0 0 3px rgba(var(--primary-rgb),.12)'; }}
            onBlur={(e) => { e.currentTarget.style.borderColor = '#e2e8f0'; e.currentTarget.style.boxShadow = 'none'; }}
          />
          {query && (
            <button onClick={() => onQueryChange('')} title="Clear search" style={{
              position: 'absolute', top: '50%', right: 8, transform: 'translateY(-50%)',
              width: 18, height: 18, borderRadius: '50%',
              border: 'none', background: '#e2e8f0', color: '#64748b',
              cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 0,
            }}><Ic name="X" size={10} /></button>
          )}
        </div>
        <button onClick={onOpenReport} title="Open the cross-post performance report" style={{
          display: 'inline-flex', alignItems: 'center', gap: 7,
          padding: '7px 14px', fontSize: 12, fontWeight: 600,
          letterSpacing: '.02em', border: '1px solid #d6d9e0',
          borderRadius: 20, background: '#fff', color: '#475569',
          cursor: 'pointer', whiteSpace: 'nowrap', flex: '0 0 auto',
          transition: 'all .15s',
        }}
          onMouseEnter={(e) => { e.currentTarget.style.borderColor = 'var(--primary)'; e.currentTarget.style.color = 'var(--primary)'; }}
          onMouseLeave={(e) => { e.currentTarget.style.borderColor = '#d6d9e0'; e.currentTarget.style.color = '#475569'; }}>
          <Ic name="Signal" size={13} /> Performance
        </button>
      </div>
    </div>
  );
}

// ── Empty states ───────────────────────────────────────────
function EmptyState({ onNewPost }: { onNewPost: () => void }) {
  return (
    <div style={{ padding: '50px 20px', textAlign: 'center', background: '#fff', borderRadius: 12, border: '1px dashed #cbd5e1', color: '#64748b' }}>
      <div style={{
        width: 64, height: 64, margin: '0 auto 14px', borderRadius: '50%',
        background: 'linear-gradient(135deg, #ede9fe 0%, #c4b5fd 100%)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        color: 'var(--primary)', boxShadow: '0 4px 12px rgba(var(--primary-rgb),.18)',
      }}><Ic name="Stars" size={28} /></div>
      <div style={{ fontSize: 14, fontWeight: 600, color: '#0f1720', marginBottom: 4 }}>No posts yet</div>
      <div style={{ fontSize: 12.5, maxWidth: 360, margin: '0 auto 14px' }}>
        Click <b>Create New Post</b> above to turn any listing into an animated social post in under a minute.
      </div>
      <button onClick={onNewPost} style={{
        padding: '7px 14px', background: 'var(--primary)', border: 'none', color: '#fff',
        borderRadius: 6, fontSize: 11.5, fontWeight: 700, cursor: 'pointer',
      }}>Create New Post</button>
    </div>
  );
}
function FilterEmptyState({ onClear }: { onClear: () => void }) {
  return (
    <div style={{ padding: '40px 20px', textAlign: 'center', background: '#fff', borderRadius: 12, border: '1px dashed #cbd5e1', color: '#64748b' }}>
      <div style={{
        width: 48, height: 48, margin: '0 auto 12px', borderRadius: '50%',
        background: '#f1f5f9', display: 'flex', alignItems: 'center', justifyContent: 'center',
        color: '#94a3b8',
      }}><Ic name="Search" size={22} /></div>
      <div style={{ fontSize: 13, fontWeight: 600, color: '#0f1720', marginBottom: 4 }}>No posts match those filters</div>
      <div style={{ fontSize: 12, marginBottom: 12 }}>Try a different status or clear the search.</div>
      <button onClick={onClear} style={{
        padding: '7px 14px', background: '#fff',
        border: '1px solid var(--primary)', color: 'var(--primary)',
        borderRadius: 6, fontSize: 11.5, fontWeight: 700, cursor: 'pointer',
      }}>Clear filters</button>
    </div>
  );
}

// ── PostCard — dark navy with overlay text (matches original) ─
function PostCard({ post, onDelete, onOpen }: {
  post: SocialPost;
  onDelete: () => void;
  onOpen: () => void;
}) {
  const status = classifyPostStatus(post);
  const isVideo = post.postType === 'video';
  const isPhoto = post.postType === 'photo';
  const isCarousel = post.postType === 'carousel';

  // Status token map — same colors + labels as the original
  // (STATUS_TOKENS at line 6204 of the source).
  const STATUS_TOKENS: Record<string, { bg: string; color: string; label: string }> = {
    draft:          { bg: 'rgba(15,23,32,.78)',  color: '#fff',    label: 'Saved Draft' },
    rendering:      { bg: 'rgba(var(--primary-rgb),.95)', color: '#fff',    label: 'Creating' },
    failed:         { bg: 'rgba(220,38,38,.92)', color: '#fff',    label: 'Create Failed' },
    created:        { bg: 'rgba(var(--brand-gold-rgb),.97)', color: '#1a2029', label: 'Created' },
    publishing:     { bg: 'rgba(var(--primary-rgb),.95)', color: '#fff',    label: 'Posting' },
    publish_failed: { bg: 'rgba(220,38,38,.92)', color: '#fff',    label: 'Post Failed' },
    published:      { bg: '#16a34a',             color: '#fff',    label: 'Posted' },
    scheduled:      { bg: 'rgba(var(--brand-gold-rgb),.97)', color: '#1a2029', label: 'Scheduled' },
    pastdue:        { bg: 'rgba(220,38,38,.92)', color: '#fff',    label: 'Past due' },
  };
  // Map post.status from the API (some posts have status="published" /
  // "posted" / "publish_failed" etc.) to the classifyPostStatus output.
  const tok = STATUS_TOKENS[
    post.status === 'published' || post.status === 'posted' ? 'published'
    : post.status === 'publish_failed' || post.status === 'post_failed' || post.status === 'failed' ? 'publish_failed'
    : status
  ] || STATUS_TOKENS.draft;

  // Photo count + duration computation — ports the original's logic
  // (line 6259 of the source). Slot is per-tone; crossfade is 20%.
  const photoCount = (post.photoOrder || []).filter((p) => p && p.included).length
                  || (post.photoOrder || []).length || 8;
  const slot = post.tone === 'energetic' ? 6000 : post.tone === 'luxury' ? 9000 : 7500;
  const crossfade = slot * 0.20;
  const videoSec = Math.max(1, Math.round((photoCount * slot - Math.max(0, photoCount - 1) * crossfade) / 1000));
  const carouselSec = Math.round(slot * photoCount / 1000);
  const subtitle = isPhoto
    ? 'Single Photo'
    : isCarousel
      ? `Carousel · ${carouselSec}s · ${photoCount} ${photoCount === 1 ? 'Photo' : 'Photos'}`
      : `Video · ${videoSec}s · ${photoCount} ${photoCount === 1 ? 'Photo' : 'Photos'}`;

  // Date label — verb adapts to lifecycle
  const date = (() => {
    if (status === 'scheduled' && post.scheduledAt) return { label: 'Scheduled', ts: post.scheduledAt };
    if ((post.status === 'published' || post.status === 'posted') && post.firstPublishedAt) return { label: 'Posted', ts: post.firstPublishedAt };
    if (post.status === 'publish_failed' || post.status === 'post_failed') return { label: 'Failed', ts: post.updatedAt || post.createdAt || '' };
    return { label: 'Created', ts: post.createdAt || '' };
  })();
  const dateStr = (() => {
    if (!date.ts) return '';
    try { return new Date(date.ts).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }); }
    catch { return ''; }
  })();

  // Center icon — varies by lifecycle (matches the original's
  // center-button glyph map: Edit/Send/CheckSquare/RotateCcw).
  const centerIcon = (() => {
    if (status === 'draft')     return <Ic name="Edit" size={18} style={{ color: '#fff' }} />;
    if (status === 'rendering') return <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2" style={{ animation: 'spin 1.2s linear infinite' }}><path d="M21 12a9 9 0 11-6.219-8.56" /></svg>;
    if (post.status === 'published' || post.status === 'posted') return <Ic name="CheckSquare" size={20} style={{ color: '#fff' }} />;
    if (post.status === 'publish_failed' || post.status === 'post_failed' || status === 'pastdue') return <Ic name="RotateCcw" size={18} style={{ color: '#fff' }} />;
    // Created / Scheduled — Send icon (ready to post)
    return <Ic name="Send" size={18} style={{ color: '#fff' }} />;
  })();

  const [hover, setHover] = useState(false);
  const isPosted   = post.status === 'published' || post.status === 'posted';
  const isFailed   = post.status === 'publish_failed' || post.status === 'post_failed' || post.status === 'failed';
  const hasVideo   = !!post.renderedVideoUrl;
  // Center-button hover background — gold for "Created" lifecycle,
  // green for "Posted", red for failed, brand purple otherwise.
  const centerHoverBg = status === 'created' || status === 'scheduled'
    ? '#f4bd58'
    : isPosted
      ? '#16a34a'
      : isFailed
        ? '#dc2626'
        : 'var(--primary)';

  return (
    <div
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      style={{
        background: '#1c2740',
        border: '1px solid ' + (hover ? 'var(--primary)' : '#2d3a55'),
        borderRadius: 10, overflow: 'hidden',
        position: 'relative', cursor: 'default',
        transition: 'border-color .35s, box-shadow .35s',
      }}>
      {/* ── Photo area (9:12 aspect) with bottom-up dark gradient ── */}
      <div style={{
        aspectRatio: '9 / 12',
        backgroundImage: post.primaryPhoto ? `url("${post.primaryPhoto}")` : 'none',
        backgroundColor: '#0f1720',
        backgroundSize: 'cover', backgroundPosition: 'center',
        position: 'relative',
      }}>
        <div style={{
          position: 'absolute', inset: 0,
          background: 'linear-gradient(to top, rgba(0,0,0,.85), transparent 50%)',
          pointerEvents: 'none',
        }} />

        {/* Status pill — exact specs from original (line 6633):
            minWidth 78, padding 3px 8px, fontSize 9, fontWeight 700,
            borderRadius 4, letterSpacing .5px, boxShadow + textShadow,
            backdropFilter blur(4px) for draft state only. */}
        <div style={{ position: 'absolute', top: 10, left: 10, display: 'inline-flex', flexDirection: 'column', alignItems: 'center', gap: 5 }}>
          <div style={{
            minWidth: 78,
            padding: '3px 8px',
            background: tok.bg, color: tok.color,
            borderRadius: 4,
            fontSize: 9, fontWeight: 700,
            letterSpacing: '.5px', textTransform: 'uppercase',
            display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 5,
            boxShadow: '0 2px 8px rgba(0,0,0,.4)',
            textShadow: tok.color === '#fff' ? '0 1px 2px rgba(0,0,0,.2)' : 'none',
            backdropFilter: status === 'draft' ? 'blur(4px)' : 'none',
            boxSizing: 'border-box',
            whiteSpace: 'nowrap',
          }}>{tok.label}</div>
          {/* Platform glyph strip below the pill, when failed (matches original) */}
          {isFailed && post.platforms && post.platforms.length > 0 && (
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: '#fff', filter: 'drop-shadow(0 2px 5px rgba(0,0,0,.85))' }}>
              {post.platforms.map((pl, i) => (
                <React.Fragment key={pl}>
                  {i > 0 && <span style={{ fontSize: 10, lineHeight: 1, opacity: .7, fontWeight: 700 }}>·</span>}
                  <PlatformGlyph platform={pl} size={11} />
                </React.Fragment>
              ))}
            </div>
          )}
        </div>

        {/* TR action icons: [Play] [Download] [Trash] — round 24×24,
            bg rgba(0,0,0,.55), spaced at right:8/38/68 like the original. */}
        {hasVideo && (
          <div onClick={(e) => { e.stopPropagation(); onOpen(); }} title="Play" style={{
            position: 'absolute', top: 8, right: 68, zIndex: 5,
            width: 24, height: 24, borderRadius: 12,
            background: 'rgba(0,0,0,.55)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            cursor: 'pointer', color: 'rgba(255,255,255,.8)',
            transition: 'background .15s',
          }}
            onMouseEnter={(e) => { e.currentTarget.style.background = 'var(--primary)'; e.currentTarget.style.color = '#fff'; }}
            onMouseLeave={(e) => { e.currentTarget.style.background = 'rgba(0,0,0,.55)'; e.currentTarget.style.color = 'rgba(255,255,255,.8)'; }}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5l11 7-11 7V5z" /></svg>
          </div>
        )}
        {hasVideo && (
          <a
            href={post.renderedVideoUrl || '#'}
            download={(post.listingAddr || 'social-post').replace(/[^a-z0-9]+/gi, '-').toLowerCase() + '.mp4'}
            onClick={(e) => e.stopPropagation()}
            title="Download"
            style={{
              position: 'absolute', top: 8, right: 38, zIndex: 5,
              width: 24, height: 24, borderRadius: 12,
              background: 'rgba(0,0,0,.55)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              cursor: 'pointer', color: 'rgba(255,255,255,.8)',
              transition: 'background .15s',
              textDecoration: 'none',
            }}
            onMouseEnter={(e) => { e.currentTarget.style.background = 'var(--primary)'; e.currentTarget.style.color = '#fff'; }}
            onMouseLeave={(e) => { e.currentTarget.style.background = 'rgba(0,0,0,.55)'; e.currentTarget.style.color = 'rgba(255,255,255,.8)'; }}>
            <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
              <polyline points="7 10 12 15 17 10" />
              <line x1="12" y1="15" x2="12" y2="3" />
            </svg>
          </a>
        )}
        <div onClick={(e) => { e.stopPropagation(); onDelete(); }} title="Delete" style={{
          position: 'absolute', top: 8, right: 8, zIndex: 5,
          width: 24, height: 24, borderRadius: 12,
          background: 'rgba(0,0,0,.55)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          cursor: 'pointer', color: 'rgba(255,255,255,.8)',
          transition: 'background .15s',
        }}
          onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(220,38,38,.85)'; e.currentTarget.style.color = '#fff'; }}
          onMouseLeave={(e) => { e.currentTarget.style.background = 'rgba(0,0,0,.55)'; e.currentTarget.style.color = 'rgba(255,255,255,.8)'; }}>
          <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <polyline points="3 6 5 6 21 6" />
            <path d="M19 6l-2 14a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2L5 6" />
          </svg>
        </div>

        {/* Center button — 62×62 round with bg rgba(0,0,0,.35), no
            border. Hover bg = state-specific (gold/green/red/purple). */}
        <div onClick={(e) => { e.stopPropagation(); onOpen(); }} style={{
          position: 'absolute', top: '50%', left: '50%', transform: 'translate(-50%,-50%)',
          width: 62, height: 62, borderRadius: '50%',
          background: 'rgba(0,0,0,.35)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          cursor: 'pointer', color: '#fff', zIndex: 4,
          transition: 'background .15s',
        }}
          onMouseEnter={(e) => { e.currentTarget.style.background = centerHoverBg; }}
          onMouseLeave={(e) => { e.currentTarget.style.background = 'rgba(0,0,0,.35)'; }}>
          {centerIcon}
        </div>

        {/* Address + date overlay (bottom-left of photo). Original line 6742. */}
        <div style={{ position: 'absolute', bottom: 10, left: 12, right: 12, color: '#fff' }}>
          <div style={{
            fontSize: 11.5, fontWeight: 700, lineHeight: 1.25,
            textShadow: '0 2px 6px rgba(0,0,0,.6)',
            display: '-webkit-box',
            WebkitLineClamp: 2 as unknown as number,
            WebkitBoxOrient: 'vertical' as unknown as 'vertical',
            overflow: 'hidden',
          }}>{post.listingAddr || 'Untitled'}</div>
          <div style={{
            fontSize: 10, color: 'rgba(255,255,255,.85)',
            marginTop: 4, textShadow: '0 1px 3px rgba(0,0,0,.6)',
            display: 'flex', alignItems: 'center', gap: 5, flexWrap: 'wrap',
          }}>
            <span>{date.label}{dateStr ? ' ' + dateStr : ''}</span>
            {isPosted && (post.platforms || []).slice(0, 3).map((pl) => (
              <span key={pl} style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <span style={{ opacity: .55 }}>·</span>
                <PlatformGlyph platform={pl} size={11} outlined />
              </span>
            ))}
          </div>
        </div>
      </div>

      {/* ── Footer below the photo (original line 6839) ──
          Centered, padding 8px 12px, fontSize 10.5. Contains the
          post-type subtitle "Video · 50s · 8 Photos". Lives in the
          card's dark navy chrome BELOW the photo. */}
      <div style={{
        padding: '8px 12px', fontSize: 10.5, textAlign: 'center',
        color: 'rgba(255,255,255,.7)',
      }}>{subtitle}</div>
    </div>
  );
}

// ── PlatformGlyph ──────────────────────────────────────────
// Filled / outlined per-platform SVG icons. The original supports
// both via an `outlined` prop (line 6945 of source). We do the same.
function PlatformGlyph({ platform, size = 14, outlined = false }: { platform: string; size?: number; outlined?: boolean }) {
  if (outlined) {
    if (platform === 'instagram') return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="2" y="2" width="20" height="20" rx="5" /><path d="M16 11.37A4 4 0 1112.63 8 4 4 0 0116 11.37z" /><line x1="17.5" y1="6.5" x2="17.51" y2="6.5" /></svg>;
    if (platform === 'facebook')  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z" /></svg>;
    return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M9 12a4 4 0 1 0 4 4V4a5 5 0 0 0 5 5" /></svg>;
  }
  if (platform === 'instagram') {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor">
        <path d="M12 2.2c3.2 0 3.6 0 4.85.07 1.17.05 1.8.25 2.23.42a3.7 3.7 0 011.36.88 3.7 3.7 0 01.88 1.36c.17.43.37 1.06.42 2.23.07 1.25.07 1.65.07 4.85s0 3.6-.07 4.85c-.05 1.17-.25 1.8-.42 2.23a3.7 3.7 0 01-.88 1.36 3.7 3.7 0 01-1.36.88c-.43.17-1.06.37-2.23.42-1.25.07-1.65.07-4.85.07s-3.6 0-4.85-.07c-1.17-.05-1.8-.25-2.23-.42a3.7 3.7 0 01-1.36-.88 3.7 3.7 0 01-.88-1.36c-.17-.43-.37-1.06-.42-2.23C2.2 15.6 2.2 15.2 2.2 12s0-3.6.07-4.85c.05-1.17.25-1.8.42-2.23a3.7 3.7 0 01.88-1.36 3.7 3.7 0 011.36-.88c.43-.17 1.06-.37 2.23-.42C8.4 2.2 8.8 2.2 12 2.2zm0 2.7c-2.86 0-3.2 0-4.34.06-.95.04-1.46.2-1.8.34-.45.18-.78.4-1.12.74-.34.34-.56.67-.74 1.12-.14.34-.3.85-.34 1.8C5.6 8.8 5.6 9.14 5.6 12s0 3.2.06 4.34c.04.95.2 1.46.34 1.8.18.45.4.78.74 1.12.34.34.67.56 1.12.74.34.14.85.3 1.8.34 1.14.06 1.48.06 4.34.06s3.2 0 4.34-.06c.95-.04 1.46-.2 1.8-.34.45-.18.78-.4 1.12-.74.34-.34.56-.67.74-1.12.14-.34.3-.85.34-1.8.06-1.14.06-1.48.06-4.34s0-3.2-.06-4.34c-.04-.95-.2-1.46-.34-1.8a3 3 0 00-.74-1.12 3 3 0 00-1.12-.74c-.34-.14-.85-.3-1.8-.34C15.2 4.9 14.86 4.9 12 4.9zm0 1.6a5.5 5.5 0 110 11 5.5 5.5 0 010-11zm0 2.7a2.8 2.8 0 100 5.6 2.8 2.8 0 000-5.6zm5.7-3a1.3 1.3 0 110 2.6 1.3 1.3 0 010-2.6z" />
      </svg>
    );
  }
  if (platform === 'facebook') {
    return <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor"><path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z" /></svg>;
  }
  if (platform === 'tiktok') {
    return <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor"><path d="M19.59 6.69a4.83 4.83 0 01-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 01-5.2 1.74 2.89 2.89 0 012.31-4.64 2.93 2.93 0 01.88.13V9.4a6.84 6.84 0 00-1-.05A6.33 6.33 0 005.8 20.1a6.34 6.34 0 0010.86-4.43v-7a8.16 8.16 0 004.77 1.52v-3.4a4.85 4.85 0 01-1-.1z" /></svg>;
  }
  return null;
}
