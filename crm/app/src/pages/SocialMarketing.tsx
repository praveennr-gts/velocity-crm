// SocialMarketing — Marketing > Social Media. Visual port matching
// crm/js/social-marketing.jsx's main page layout: purple Studio hero
// up top, then a Recent Posts row of phone-shaped cards.
//
// The original page is ~11K lines (composer + AI caption + voice +
// video render + analytics dashboards). This version covers the
// landing surface — hero, filter tabs, search, post cards. The
// composer wizard, video render pipeline, and analytics dashboards
// open via port 8000 (link from the New Post button + card icons).

import { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Ic } from '../components/Ic';
import Toast from '../components/Toast';
import ConfirmModal from '../components/modals/ConfirmModal';
import SocialPostComposer from '../components/modals/SocialPostComposer';
import { TXT, TXTSUB, TXTNAME } from '../lib/constants';
import { vSocialApi } from '../api/client';

interface SocialPost {
  id: string;
  listingId?: string;
  listingAddr?: string;
  listingCity?: string;
  primaryPhoto?: string;
  caption?: string;
  postType?: 'image' | 'video' | string;
  customStatus?: { color?: string; label?: string } | null;
  customPrice?: string;
  status?: 'draft' | 'scheduled' | 'published' | 'created' | 'posted' | 'failed' | string;
  scheduledAt?: string | null;
  firstPublishedAt?: string | null;
  createdAt?: string;
  platforms?: string[];
  renderedVideoUrl?: string | null;
  renderedVideoDurationMs?: number | null;
  photoOrder?: Array<{ idx: number; included: boolean }>;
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

// Tab keys map to the original's filter pills above the grid.
// "All" shows everything. "Drafts" = status==='draft'. "Created" =
// anything that's been at least rendered/created (status not 'draft').
type TabKey = 'all' | 'drafts' | 'created';

export default function SocialMarketing() {
  const { data, isLoading } = useSocialPosts();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<TabKey>('all');
  const [search, setSearch] = useState('');
  const [delTarget, setDelTarget] = useState<SocialPost | null>(null);
  const [toastMsg,  setToastMsg]  = useState<string | null>(null);
  const [composerOpen, setComposerOpen] = useState(false);

  const posts = data || [];

  // Tab counts always reflect total posts (not filtered by search).
  const counts = useMemo(() => ({
    all:     posts.length,
    drafts:  posts.filter((p) => p.status === 'draft').length,
    created: posts.filter((p) => p.status !== 'draft').length,
  }), [posts]);

  const filtered = useMemo(() => {
    let list = posts;
    if (tab === 'drafts')       list = list.filter((p) => p.status === 'draft');
    else if (tab === 'created') list = list.filter((p) => p.status !== 'draft');
    if (search.trim()) {
      const q = search.toLowerCase();
      list = list.filter((p) =>
        (p.listingAddr || '').toLowerCase().includes(q)
        || (p.listingCity || '').toLowerCase().includes(q));
    }
    return list;
  }, [posts, tab, search]);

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

  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0, overflow: 'auto' }}>
      <div style={{ padding: '20px 24px 28px' }}>
        {/* ── Purple Studio hero ─────────────────────────────── */}
        <div style={{
          background: 'linear-gradient(135deg, #6b5fe2 0%, #8b7df0 60%, #a99af5 100%)',
          borderRadius: 14,
          padding: '32px 36px',
          color: '#fff', position: 'relative', overflow: 'hidden',
          marginBottom: 28,
          boxShadow: '0 6px 18px rgba(90,82,224,.18)',
        }}>
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: 32 }}>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{
                display: 'inline-flex', alignItems: 'center', gap: 6,
                fontSize: 11, fontWeight: 700,
                color: 'rgba(255,255,255,.85)',
                letterSpacing: '.4px', textTransform: 'uppercase',
                marginBottom: 18,
              }}>
                <Ic name="Sparkles" size={13} style={{ color: '#fbbf24' }} />
                <span>Social Media Studio</span>
              </div>
              <h1 style={{
                margin: 0, marginBottom: 14,
                fontSize: 26, fontWeight: 700, lineHeight: 1.2,
                color: '#fff', maxWidth: 640,
              }}>
                Turn any listing into a polished social post in 60 seconds.
              </h1>
              <p style={{
                margin: 0, marginBottom: 22, maxWidth: 640,
                fontSize: 13.5, lineHeight: 1.6,
                color: 'rgba(255,255,255,.9)',
              }}>
                AI powered builder uses existing listing information to automatically create a
                professional high resolution 60 frame per second video with music and voice
                narration. AI writes the post and narration from your property description that
                you can choose to edit and post to Instagram, Facebook and TikTok with the click
                of a button.
              </p>
              <button onClick={() => setComposerOpen(true)} style={{
                display: 'inline-flex', alignItems: 'center', gap: 8,
                padding: '11px 22px', borderRadius: 999,
                background: '#fff', color: '#5a52e0',
                fontSize: 13, fontWeight: 700,
                border: 'none', cursor: 'pointer',
                boxShadow: '0 2px 6px rgba(0,0,0,.08)',
              }}>
                <Ic name="Send" size={14} />
                Create New Post
              </button>
            </div>

            {/* Right side: connected accounts cluster */}
            <div style={{ flexShrink: 0, textAlign: 'center' }}>
              <div style={{
                fontSize: 10, fontWeight: 700,
                color: 'rgba(255,255,255,.75)',
                letterSpacing: '.5px', textTransform: 'uppercase',
                marginBottom: 14, marginTop: 8,
              }}>Connected Accounts</div>
              <div style={{ display: 'flex', gap: 14, justifyContent: 'center' }}>
                <PlatformBadge platform="instagram" />
                <PlatformBadge platform="facebook" />
                <PlatformBadge platform="tiktok" />
              </div>
            </div>
          </div>
        </div>

        {/* ── Recent Posts header row ─────────────────────────── */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 16, marginBottom: 14 }}>
          <h2 style={{ margin: 0, fontSize: 17, fontWeight: 700, color: TXTNAME }}>Recent Posts</h2>
          <span style={{ fontSize: 12, color: TXTSUB, fontWeight: 500 }}>· {counts.all}</span>
        </div>

        {/* ── Filter pills + search + Performance ─────────────── */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 18 }}>
          <FilterPill active={tab === 'all'}     dotColor="#5a52e0" onClick={() => setTab('all')}     label="All"     count={counts.all} />
          <FilterPill active={tab === 'drafts'}  dotColor="#94a3b8" onClick={() => setTab('drafts')}  label="Drafts"  count={counts.drafts} />
          <FilterPill active={tab === 'created'} dotColor="#22c55e" onClick={() => setTab('created')} label="Created" count={counts.created} />

          <div style={{ flex: 1 }} />

          <div style={{ position: 'relative', width: 220 }}>
            <Ic name="Search" size={13} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: '#94a3b8', pointerEvents: 'none' }} />
            <input
              value={search} onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by address…"
              style={{
                width: '100%', boxSizing: 'border-box',
                paddingLeft: 30, paddingRight: 10, height: 32,
                borderRadius: 999, border: '1px solid #e2e8f0',
                fontSize: 12, outline: 'none', background: '#fff',
                fontFamily: "'Open Sans',sans-serif", color: TXT,
              }}
            />
          </div>

          <button style={{
            display: 'inline-flex', alignItems: 'center', gap: 6,
            padding: '0 14px', height: 32, borderRadius: 999,
            background: '#fff', color: TXTNAME,
            fontSize: 12, fontWeight: 600,
            border: '1px solid #e2e8f0', cursor: 'pointer',
          }}
                  onClick={() => setToastMsg('Performance dashboard ports next — use port 8000 for full analytics.')}>
            <Ic name="Activity" size={13} />
            Performance
          </button>
        </div>

        {/* ── Horizontal scrolling card row ───────────────────── */}
        {isLoading ? (
          <div style={{ padding: 60, color: TXTSUB, fontSize: 13, textAlign: 'center' }}>Loading posts…</div>
        ) : filtered.length === 0 ? (
          <EmptyState tab={tab} onNewPost={() => setComposerOpen(true)} />
        ) : (
          <div style={{
            display: 'flex', gap: 14, overflowX: 'auto',
            paddingBottom: 12, paddingRight: 4,
          }}>
            {filtered.map((p) => <PostCard key={p.id} post={p} onDelete={() => setDelTarget(p)} onPlay={() => setToastMsg('Video preview ports next — use port 8000.')} />)}
          </div>
        )}
      </div>

      {/* ── Modals ────────────────────────────────────────────── */}
      {composerOpen && (
        <SocialPostComposer
          onClose={() => setComposerOpen(false)}
          onSaved={() => {
            setComposerOpen(false);
            queryClient.invalidateQueries({ queryKey: ['social-posts', 'list'] });
            setToastMsg('Post created');
          }}
        />
      )}

      <ConfirmModal
        open={!!delTarget}
        title="Delete Post"
        iconName="Trash"
        itemName={delTarget?.listingAddr || delTarget?.id}
        message="This will remove the post and its render. Cannot be undone."
        destructive
        onClose={() => setDelTarget(null)}
        onConfirm={confirmDelete}
      />

      {toastMsg && (
        <div style={{ position: 'fixed', bottom: 24, left: '50%', transform: 'translateX(-50%)', zIndex: 1500 }}>
          <Toast msg={toastMsg} onDone={() => setToastMsg(null)} />
        </div>
      )}
    </div>
  );
}

// ── PlatformBadge — gold-ringed circle on the hero ──────────
function PlatformBadge({ platform }: { platform: 'instagram' | 'facebook' | 'tiktok' }) {
  const sz = 52;
  const bg = platform === 'instagram' ? 'linear-gradient(135deg, #fbb645 0%, #e1306c 60%, #c13584 100%)'
            : platform === 'facebook'  ? '#1877f2'
            :                            '#000';
  // Simple per-platform glyph — purely visual, no real link semantics
  // (the original is the same: just an indicator of connected state).
  const glyph = platform === 'instagram'
    ? <svg width={22} height={22} viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="2" y="2" width="20" height="20" rx="5" /><circle cx="12" cy="12" r="5" /><circle cx="17.5" cy="6.5" r="1.5" fill="#fff" stroke="none" /></svg>
    : platform === 'facebook'
      ? <svg width={22} height={22} viewBox="0 0 24 24" fill="#fff"><path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z" /></svg>
      : <svg width={22} height={22} viewBox="0 0 24 24" fill="#fff"><path d="M19.59 6.69a4.83 4.83 0 01-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 01-5.2 1.74 2.89 2.89 0 012.31-4.64 2.93 2.93 0 01.88.13V9.4a6.84 6.84 0 00-1-.05A6.33 6.33 0 005.8 20.1a6.34 6.34 0 0010.86-4.43v-7a8.16 8.16 0 004.77 1.52v-3.4a4.85 4.85 0 01-1-.1z" /></svg>;
  return (
    <div style={{
      width: sz, height: sz, borderRadius: '50%',
      background: bg,
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      border: '2px solid #fbbf24',
      boxShadow: '0 2px 6px rgba(0,0,0,.18)',
    }}>{glyph}</div>
  );
}

// ── FilterPill — pill-shaped tab w/ count ──────────────────
function FilterPill({ active, dotColor, label, count, onClick }: {
  active: boolean; dotColor: string; label: string; count: number;
  onClick: () => void;
}) {
  return (
    <button onClick={onClick} style={{
      display: 'inline-flex', alignItems: 'center', gap: 8,
      padding: '5px 14px', height: 32, borderRadius: 999,
      background: active ? '#fff' : 'transparent',
      border: active ? '1px solid #e2e8f0' : '1px solid #e2e8f0',
      color: TXTNAME, fontSize: 12, fontWeight: active ? 600 : 500,
      cursor: 'pointer', boxShadow: active ? '0 1px 2px rgba(0,0,0,.04)' : 'none',
      transition: 'background .12s',
    }}>
      <span style={{ width: 6, height: 6, borderRadius: '50%', background: dotColor }} />
      <span>{label}</span>
      <span style={{ color: TXTSUB, fontWeight: 500 }}>{count}</span>
    </button>
  );
}

// ── EmptyState ─────────────────────────────────────────────
function EmptyState({ tab, onNewPost }: { tab: TabKey; onNewPost: () => void }) {
  const messages: Record<TabKey, { title: string; sub: string }> = {
    all:     { title: 'No posts yet',         sub: 'Create your first social post above to get started.' },
    drafts:  { title: 'No drafts',            sub: 'Save a post as a draft to come back to it later.' },
    created: { title: 'No created posts yet', sub: 'Created posts appear here once you finish the composer.' },
  };
  const { title, sub } = messages[tab];
  return (
    <div style={{
      padding: 40, display: 'flex', alignItems: 'center', justifyContent: 'center',
    }}>
      <div style={{
        maxWidth: 420, textAlign: 'center',
        background: '#fff', border: '1px solid #e2e8f0',
        borderRadius: 12, padding: 36,
      }}>
        <div style={{
          display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
          width: 48, height: 48, borderRadius: '50%',
          background: '#eef0ff', marginBottom: 16, color: '#5a52e0',
        }}>
          <Ic name="Share2" size={22} />
        </div>
        <h2 style={{ margin: '0 0 8px', fontSize: 16, fontWeight: 600, color: TXTNAME }}>{title}</h2>
        <p style={{ margin: '0 0 18px', color: TXTSUB, fontSize: 13, lineHeight: 1.5 }}>{sub}</p>
        <button onClick={onNewPost} style={{
          display: 'inline-flex', alignItems: 'center', gap: 6,
          padding: '8px 18px', borderRadius: 999,
          background: '#5a52e0', color: '#fff',
          fontSize: 12, fontWeight: 700, border: 'none', cursor: 'pointer',
        }}>
          <Ic name="Send" size={13} />
          Create New Post
        </button>
      </div>
    </div>
  );
}

// ── PostCard — portrait card matching the original layout ──
// Structure (top→bottom):
//  1. Photo area (3:4 aspect)
//     - Status pill TL (DRAFT / CREATED / POSTED / FAILED variants)
//     - Platform icons row BELOW the status pill (only for non-draft)
//     - Action icons TR (Play / Download / Delete)
//     - Center icon — varies by status:
//         · CREATED   → paper plane (ready to post)
//         · POSTED    → check mark   (success)
//         · POST FAILED → refresh   (retry available)
//         · CREATE FAILED → question (render failed)
//         · DRAFT / SCHEDULED → no center icon
//  2. Footer (white)
//     - Address (bold)
//     - Verb + date ("Created May 27", "Posted May 23", etc.)
//     - Thin divider
//     - "Video · 50s · 8 Photos" metadata
//
// NO platform dots in the footer — those live UNDER the status
// pill on the photo, only when the post has actually been
// configured for posting (status != 'draft').
function PostCard({ post, onDelete, onPlay }: {
  post: SocialPost;
  onDelete: () => void;
  onPlay: () => void;
}) {
  const isVideo = post.postType === 'video';
  const status = (post.status || 'draft').toLowerCase();
  const pill = (() => {
    if (status === 'draft')     return { label: 'DRAFT',         bg: '#94a3b8' };
    if (status === 'created')   return { label: 'CREATED',       bg: '#f4bd58' };
    if (status === 'scheduled') return { label: 'SCHEDULED',     bg: '#3b82f6' };
    if (status === 'published' || status === 'posted')
                                return { label: 'POSTED',        bg: '#22c55e' };
    if (status === 'create_failed' || status === 'render_failed')
                                return { label: 'CREATE FAILED', bg: '#ef4444' };
    if (status === 'post_failed' || status === 'publish_failed' || status === 'failed')
                                return { label: 'POST FAILED',   bg: '#ef4444' };
    return { label: status.toUpperCase().replace(/_/g, ' '), bg: '#5a52e0' };
  })();

  // Center icon — represents the post's lifecycle state. Only shown
  // for non-draft posts (drafts don't have a meaningful action state).
  const centerIcon: React.ReactNode = (() => {
    if (status === 'draft' || status === 'scheduled') return null;
    if (status === 'created') {
      // Paper plane — "created, ready to post"
      return <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="22" y1="2" x2="11" y2="13" /><polygon points="22 2 15 22 11 13 2 9 22 2" /></svg>;
    }
    if (status === 'published' || status === 'posted') {
      // Check — "posted successfully"
      return <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12" /></svg>;
    }
    if (status === 'create_failed' || status === 'render_failed') {
      // Question — "create / render failed"
      return <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3" /><line x1="12" y1="17" x2="12.01" y2="17" /></svg>;
    }
    if (status === 'post_failed' || status === 'publish_failed' || status === 'failed') {
      // Refresh — "retry available"
      return <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><polyline points="1 4 1 10 7 10" /><path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10" /></svg>;
    }
    return null;
  })();

  const photoCount = (post.photoOrder || []).filter((p) => p.included).length || 8;
  const durationSec = post.renderedVideoDurationMs ? Math.round(post.renderedVideoDurationMs / 1000) : (isVideo ? 50 : 0);

  const date = post.firstPublishedAt || post.scheduledAt || post.createdAt || '';
  const dateLabel = (() => {
    if (!date) return '—';
    try {
      const d = new Date(date);
      const ms = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
      const verb = status === 'draft' ? 'Created'
                  : status === 'scheduled' ? 'Scheduled'
                  : (status === 'posted' || status === 'published') ? 'Posted'
                  : status.includes('failed') ? 'Failed'
                  : 'Created';
      return `${verb} ${ms}`;
    } catch { return '—'; }
  })();

  // Platform icons shown only when the post has been configured for
  // posting (not a pure draft). Sits directly under the status pill.
  const showPlatforms = status !== 'draft' && post.platforms && post.platforms.length > 0;

  return (
    <div style={{
      flexShrink: 0, width: 200,
      borderRadius: 10, overflow: 'hidden',
      background: '#0f1720',
      border: '1px solid #e2e8f0',
      boxShadow: '0 1px 3px rgba(0,0,0,.06)',
      display: 'flex', flexDirection: 'column',
    }}>
      <div style={{ position: 'relative', aspectRatio: '3/4', overflow: 'hidden' }}>
        {post.primaryPhoto && (
          <img src={post.primaryPhoto} alt={post.listingAddr || ''} style={{
            width: '100%', height: '100%', objectFit: 'cover', display: 'block',
          }} />
        )}
        {/* Status pill TL + platform icons stacked under it */}
        <div style={{ position: 'absolute', top: 8, left: 8, display: 'flex', flexDirection: 'column', gap: 5 }}>
          <div style={{
            background: pill.bg, color: '#fff',
            fontSize: 9, fontWeight: 700,
            padding: '4px 8px', borderRadius: 4,
            letterSpacing: '.4px', alignSelf: 'flex-start',
          }}>{pill.label}</div>
          {showPlatforms && (
            <div style={{ display: 'flex', gap: 3 }}>
              {post.platforms!.slice(0, 4).map((pl) => <PlatformGlyph key={pl} platform={pl} />)}
            </div>
          )}
        </div>
        {/* Top-right action icons */}
        <div style={{ position: 'absolute', top: 6, right: 6, display: 'flex', gap: 4 }}>
          <IconBtn title="Play" onClick={onPlay}><svg width="10" height="10" viewBox="0 0 24 24" fill="#fff"><polygon points="5 3 19 12 5 21 5 3" /></svg></IconBtn>
          <IconBtn title="Download" onClick={() => { /* future: render-download */ }}><svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><polyline points="7 10 12 15 17 10" /><line x1="12" y1="15" x2="12" y2="3" /></svg></IconBtn>
          <IconBtn title="Delete" onClick={onDelete}><svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="3 6 5 6 21 6" /><path d="M19 6l-2 14a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2L5 6" /></svg></IconBtn>
        </div>
        {/* Center status icon (varies by lifecycle) */}
        {centerIcon && (
          <div style={{
            position: 'absolute', inset: 0,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            pointerEvents: 'none',
          }}>
            <div style={{
              width: 48, height: 48, borderRadius: '50%',
              background: 'rgba(0,0,0,.45)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
            }}>{centerIcon}</div>
          </div>
        )}
      </div>
      {/* Footer */}
      <div style={{ padding: '10px 12px', background: '#fff' }}>
        <div style={{
          fontSize: 12, fontWeight: 700, color: TXTNAME,
          whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
        }}>{post.listingAddr || 'Untitled'}</div>
        <div style={{
          fontSize: 10, color: TXTSUB, marginTop: 2,
          whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
        }}>{dateLabel}</div>
        <div style={{
          marginTop: 8, paddingTop: 8, borderTop: '1px solid #f1f5f9',
          fontSize: 10, color: TXTSUB,
        }}>
          {isVideo ? `Video · ${durationSec}s · ${photoCount} Photos` : `Image · ${photoCount} Photos`}
        </div>
      </div>
    </div>
  );
}

// Small dark pill button used in the top-right of each card.
function IconBtn({ title, onClick, children }: { title: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button title={title} onClick={(e) => { e.stopPropagation(); onClick(); }} style={{
      width: 22, height: 22, borderRadius: 4,
      background: 'rgba(0,0,0,.45)', border: 'none',
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      cursor: 'pointer', padding: 0,
    }}>{children}</button>
  );
}

// Small per-platform glyph that sits under the status pill on each
// card. Matches the original — same dark rounded background, white
// glyph for IG / FB / TT / LI. Indicates which platforms this post
// is configured for (or attempted to post to / failed on).
function PlatformGlyph({ platform }: { platform: string }) {
  const sz = 18;
  const wrap: React.CSSProperties = {
    width: sz, height: sz, borderRadius: 4,
    background: 'rgba(0,0,0,.6)',
    display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
  };
  if (platform === 'instagram') {
    return (
      <div style={wrap} title="Instagram">
        <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <rect x="2" y="2" width="20" height="20" rx="5" />
          <circle cx="12" cy="12" r="5" />
          <circle cx="17.5" cy="6.5" r="1.2" fill="#fff" stroke="none" />
        </svg>
      </div>
    );
  }
  if (platform === 'facebook') {
    return (
      <div style={wrap} title="Facebook">
        <svg width="11" height="11" viewBox="0 0 24 24" fill="#fff">
          <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z" />
        </svg>
      </div>
    );
  }
  if (platform === 'tiktok') {
    return (
      <div style={wrap} title="TikTok">
        <svg width="11" height="11" viewBox="0 0 24 24" fill="#fff">
          <path d="M19.59 6.69a4.83 4.83 0 01-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 01-5.2 1.74 2.89 2.89 0 012.31-4.64 2.93 2.93 0 01.88.13V9.4a6.84 6.84 0 00-1-.05A6.33 6.33 0 005.8 20.1a6.34 6.34 0 0010.86-4.43v-7a8.16 8.16 0 004.77 1.52v-3.4a4.85 4.85 0 01-1-.1z" />
        </svg>
      </div>
    );
  }
  if (platform === 'linkedin') {
    return (
      <div style={wrap} title="LinkedIn">
        <svg width="11" height="11" viewBox="0 0 24 24" fill="#fff">
          <path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433a2.062 2.062 0 01-2.063-2.065 2.064 2.064 0 112.063 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z" />
        </svg>
      </div>
    );
  }
  return null;
}
