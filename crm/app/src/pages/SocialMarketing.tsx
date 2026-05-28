// SocialMarketing — Marketing > Social Media page. Focused subset of
// crm/js/social-marketing.jsx (the original is ~11K lines with a
// full composer studio: photo picker, AI caption, voice synthesis,
// music picker, video render via Shotstack, analytics dashboards).
//
// This version covers the most-used surfaces:
//  • Stats strip (Total / Drafts / Scheduled / Published / Renders)
//  • Tab strip: Recent / Scheduled / Drafts / Performance
//  • Filtered grid per tab
//  • Cards with photo + status pill + caption + footer actions
//  • Minimal Composer modal (SocialPostComposer)
//
// What's DEFERRED (multi-session port — open the original composer
// at port 8000 for these flows):
//  • Photo carousel picker with drag-reorder
//  • AI caption generator
//  • Voice + music + end card customization
//  • Video render pipeline (Shotstack integration, progress polling)
//  • Per-post AnalyticsModal (likes / comments / reach / clicks)
//  • Cross-post Performance report (top performers / hashtags / heatmap)
//  • Calendar view for scheduled posts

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
  aspectRatio?: string;
  customStatus?: { color?: string; label?: string } | null;
  customPrice?: string;
  status?: 'draft' | 'scheduled' | 'published' | string;
  scheduledAt?: string | null;
  firstPublishedAt?: string | null;
  createdAt?: string;
  platforms?: string[];
  renderedVideoUrl?: string | null;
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

type TabKey = 'recent' | 'scheduled' | 'drafts' | 'performance';
const TABS: Array<{ key: TabKey; label: string; icon: string }> = [
  { key: 'recent',      label: 'Recent',      icon: 'List' },
  { key: 'scheduled',   label: 'Scheduled',   icon: 'Calendar' },
  { key: 'drafts',      label: 'Drafts',      icon: 'Edit' },
  { key: 'performance', label: 'Performance', icon: 'Activity' },
];

export default function SocialMarketing() {
  const { data, isLoading } = useSocialPosts();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<TabKey>('recent');
  const [search, setSearch] = useState('');
  const [delTarget, setDelTarget] = useState<SocialPost | null>(null);
  const [toastMsg,  setToastMsg]  = useState<string | null>(null);
  const [composerOpen, setComposerOpen] = useState(false);

  const posts = data || [];

  // Per-tab filter. Performance tab shows published posts since
  // those are the ones with engagement data.
  const filtered = useMemo(() => {
    let list = posts;
    if (tab === 'scheduled')        list = posts.filter((p) => p.status === 'scheduled');
    else if (tab === 'drafts')      list = posts.filter((p) => p.status === 'draft');
    else if (tab === 'performance') list = posts.filter((p) => p.status === 'published');
    if (search.trim()) {
      const q = search.toLowerCase();
      list = list.filter((p) =>
        (p.listingAddr || '').toLowerCase().includes(q)
        || (p.caption || '').toLowerCase().includes(q));
    }
    return list;
  }, [posts, tab, search]);

  // Stats summary (always reflects ALL posts, not filtered).
  const stats = useMemo(() => ({
    total:     posts.length,
    drafts:    posts.filter((p) => p.status === 'draft').length,
    scheduled: posts.filter((p) => p.status === 'scheduled').length,
    published: posts.filter((p) => p.status === 'published').length,
    rendered:  posts.filter((p) => p.renderedVideoUrl).length,
  }), [posts]);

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
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0 }}>
      {/* ── Top: title + search + New Post button ─────────── */}
      <div style={{
        display: 'flex', alignItems: 'center', gap: 16,
        padding: '20px 24px 12px', flexShrink: 0,
      }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 18, fontWeight: 700, color: TXTNAME }}>Social Posts</h1>
          <div style={{ fontSize: 12, color: TXTSUB, marginTop: 2 }}>
            {isLoading ? 'Loading…' : `Manage your social media content across platforms`}
          </div>
        </div>
        <div style={{ flex: 1 }} />
        <div style={{ position: 'relative', width: 240 }}>
          <Ic name="Search" size={13} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: '#94a3b8', pointerEvents: 'none' }} />
          <input
            value={search} onChange={(e) => setSearch(e.target.value)}
            placeholder="Search posts"
            style={{
              width: '100%', boxSizing: 'border-box',
              paddingLeft: 30, paddingRight: 10, height: 34,
              borderRadius: 6, border: '1px solid #d4d4e8',
              fontSize: 12, outline: 'none', background: '#fff',
              fontFamily: "'Open Sans',sans-serif",
            }}
          />
        </div>
        <button onClick={() => setComposerOpen(true)}
           style={{
             display: 'inline-flex', alignItems: 'center', gap: 6,
             padding: '0 16px', height: 34, borderRadius: 6,
             background: '#5a52e0', color: '#fff',
             fontSize: 12, fontWeight: 700,
             border: 'none', cursor: 'pointer',
             textTransform: 'uppercase', letterSpacing: '.3px',
           }}>
          <Ic name="Plus" size={13} />
          New Post
        </button>
      </div>

      {/* ── Stats strip ──────────────────────────────────────── */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(5, 1fr)',
        gap: 12, padding: '0 24px 12px', flexShrink: 0,
      }}>
        <StatTile label="Total Posts"   value={stats.total}     color="#5a52e0" icon="Stars" />
        <StatTile label="Drafts"        value={stats.drafts}    color="#94a3b8" icon="Edit" />
        <StatTile label="Scheduled"     value={stats.scheduled} color="#3b82f6" icon="Calendar" />
        <StatTile label="Published"     value={stats.published} color="#22c55e" icon="CheckCircle" />
        <StatTile label="Video Renders" value={stats.rendered}  color="#f59e0b" icon="Play" />
      </div>

      {/* ── Tab strip ────────────────────────────────────────── */}
      <div style={{
        display: 'flex', gap: 0, padding: '0 24px', flexShrink: 0,
        borderBottom: '1px solid #e2e8f0', background: '#fff',
      }}>
        {TABS.map((t) => {
          const active = tab === t.key;
          const count = t.key === 'scheduled' ? stats.scheduled
                      : t.key === 'drafts'    ? stats.drafts
                      : t.key === 'performance' ? stats.published
                      : stats.total;
          return (
            <div key={t.key} onClick={() => setTab(t.key)} style={{
              display: 'flex', alignItems: 'center', gap: 6,
              padding: '12px 18px', cursor: 'pointer',
              fontSize: 12, fontWeight: 600,
              color: active ? '#5a52e0' : TXTSUB,
              borderBottom: active ? '2px solid #5a52e0' : '2px solid transparent',
              marginBottom: -1, textTransform: 'uppercase', letterSpacing: '.4px',
              transition: 'color .12s',
              whiteSpace: 'nowrap',
            }}
              onMouseEnter={(e) => { if (!active) e.currentTarget.style.color = TXTNAME; }}
              onMouseLeave={(e) => { if (!active) e.currentTarget.style.color = TXTSUB; }}>
              <Ic name={t.icon} size={13} />
              <span>{t.label}</span>
              <span style={{
                marginLeft: 4, padding: '2px 7px', borderRadius: 10,
                background: active ? '#eef0ff' : '#f1f5f9',
                color: active ? '#5a52e0' : TXTSUB,
                fontSize: 10, fontWeight: 700,
              }}>{count}</span>
            </div>
          );
        })}
      </div>

      {/* ── Composer deferred banner (only on Performance tab) ── */}
      {tab === 'performance' && (
        <div style={{
          margin: '12px 24px 0', padding: '10px 14px',
          background: '#eef0ff', border: '1px solid #c7d2fe',
          borderRadius: 6, color: TXT, fontSize: 11, lineHeight: 1.5,
        }}>
          <strong style={{ color: '#5a52e0' }}>Analytics dashboard ports next.</strong> Cross-post
          performance metrics (top performers, hashtag analysis, posting-time heatmap) live at
          port 8000 for now. Individual published posts appear in the grid below.
        </div>
      )}

      {/* ── Grid ─────────────────────────────────────────────── */}
      <div style={{ flex: 1, overflow: 'auto', padding: '16px 24px 24px' }}>
        {filtered.length === 0 && !isLoading ? (
          <EmptyState tab={tab} onNewPost={() => setComposerOpen(true)} />
        ) : isLoading ? (
          <div style={{ padding: 40, color: TXTSUB, fontSize: 13, textAlign: 'center' }}>Loading posts…</div>
        ) : (
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))',
            gap: 16,
          }}>
            {filtered.map((p) => <PostCard key={p.id} post={p} onDelete={() => setDelTarget(p)} />)}
          </div>
        )}
      </div>

      {/* ── Modals ───────────────────────────────────────────── */}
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

// ── Stat tile ──────────────────────────────────────────────
function StatTile({ label, value, color, icon }: { label: string; value: number; color: string; icon: string }) {
  return (
    <div style={{
      background: '#fff', border: '1px solid #e2e8f0',
      borderRadius: 8, padding: '12px 14px',
      display: 'flex', alignItems: 'center', gap: 12,
      boxShadow: '0 1px 2px rgba(15,23,32,.04)',
    }}>
      <div style={{
        width: 36, height: 36, borderRadius: 8,
        background: color + '18', color,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        flexShrink: 0,
      }}>
        <Ic name={icon} size={16} />
      </div>
      <div style={{ minWidth: 0 }}>
        <div style={{ fontSize: 18, fontWeight: 700, color: TXTNAME, lineHeight: 1, fontVariantNumeric: 'tabular-nums' }}>{value}</div>
        <div style={{ fontSize: 10, color: TXTSUB, marginTop: 4, textTransform: 'uppercase', letterSpacing: '.3px', fontWeight: 600 }}>{label}</div>
      </div>
    </div>
  );
}

// ── Empty state ────────────────────────────────────────────
function EmptyState({ tab, onNewPost }: { tab: TabKey; onNewPost: () => void }) {
  const messages: Record<TabKey, { title: string; sub: string }> = {
    recent:      { title: 'No posts yet',           sub: 'Create your first social post to get started.' },
    scheduled:   { title: 'Nothing scheduled',      sub: 'Schedule a post to publish at a specific time.' },
    drafts:      { title: 'No drafts',              sub: 'Save a post as a draft to come back to it later.' },
    performance: { title: 'No published posts yet', sub: 'Performance data appears once you publish your first post.' },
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
        boxShadow: '0 1px 3px rgba(0,0,0,.04)',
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
        {tab !== 'performance' && (
          <button onClick={onNewPost} style={{
            display: 'inline-flex', alignItems: 'center', gap: 6,
            padding: '8px 16px', borderRadius: 6,
            background: '#5a52e0', color: '#fff',
            fontSize: 12, fontWeight: 700, border: 'none', cursor: 'pointer',
            textTransform: 'uppercase', letterSpacing: '.3px',
          }}>
            <Ic name="Plus" size={13} />
            New Post
          </button>
        )}
      </div>
    </div>
  );
}

// ── Post card ──────────────────────────────────────────────
function PostCard({ post, onDelete }: { post: SocialPost; onDelete: () => void }) {
  const [hover, setHover] = useState(false);
  const isVideo = post.postType === 'video';
  const captionSnippet = (post.caption || '').split('\n')[0].slice(0, 80);
  const status = post.customStatus;
  const date = post.firstPublishedAt || post.scheduledAt || post.createdAt || '';
  return (
    <div
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      style={{
        background: '#fff', borderRadius: 10,
        border: '1px solid #e2e8f0', overflow: 'hidden',
        transition: 'transform .15s, box-shadow .15s',
        transform: hover ? 'translateY(-2px)' : 'none',
        boxShadow: hover
          ? '0 8px 24px rgba(0,0,0,.10)'
          : '0 1px 3px rgba(0,0,0,.04)',
      }}>
      <div style={{
        position: 'relative', aspectRatio: '16/10',
        background: '#0f1720', overflow: 'hidden',
      }}>
        {post.primaryPhoto && (
          <img src={post.primaryPhoto} alt={post.listingAddr || ''} style={{
            width: '100%', height: '100%', objectFit: 'cover', display: 'block',
          }} />
        )}
        {isVideo && (
          <div style={{
            position: 'absolute', bottom: 8, left: 8,
            background: 'rgba(0,0,0,.6)', borderRadius: 4, padding: '3px 8px',
            display: 'inline-flex', alignItems: 'center', gap: 4,
            color: '#fff', fontSize: 10, fontWeight: 600,
            textTransform: 'uppercase', letterSpacing: '.3px',
          }}>
            <Ic name="Play" size={10} />
            <span>Video</span>
          </div>
        )}
        {/* Lifecycle status pill (draft/scheduled/published) bottom-right */}
        {post.status && (
          <div style={{
            position: 'absolute', bottom: 8, right: 8,
            background: post.status === 'published' ? '#22c55e'
                     : post.status === 'scheduled' ? '#3b82f6'
                     : '#94a3b8',
            color: '#fff', fontSize: 9, fontWeight: 700,
            padding: '3px 8px', borderRadius: 4,
            textTransform: 'uppercase', letterSpacing: '.3px',
          }}>{post.status}</div>
        )}
        {status?.label && (
          <div style={{
            position: 'absolute', top: 8, right: 8,
            background: status.color || '#5a52e0',
            color: '#fff', fontSize: 10, fontWeight: 700,
            padding: '4px 8px', borderRadius: 4,
            textTransform: 'uppercase', letterSpacing: '.3px',
          }}>{status.label}</div>
        )}
      </div>

      <div style={{ padding: 14 }}>
        <div style={{
          fontSize: 13, fontWeight: 600, color: TXTNAME,
          whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
          marginBottom: 2,
        }}>{post.listingAddr || 'Untitled'}</div>
        <div style={{
          fontSize: 11, color: TXTSUB,
          whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
          marginBottom: 10,
        }}>{post.listingCity}</div>
        {captionSnippet && (
          <div style={{
            fontSize: 11, color: TXT, lineHeight: 1.5,
            display: '-webkit-box',
            WebkitLineClamp: 2 as unknown as number,
            WebkitBoxOrient: 'vertical' as unknown as 'vertical',
            overflow: 'hidden',
            marginBottom: 10,
          }}>{captionSnippet}</div>
        )}
        {/* Platforms pills */}
        {post.platforms && post.platforms.length > 0 && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginBottom: 10 }}>
            {post.platforms.map((p) => (
              <span key={p} style={{
                fontSize: 9, padding: '2px 7px', borderRadius: 3,
                background: '#f1f5f9', color: TXTSUB,
                textTransform: 'capitalize', fontWeight: 600,
              }}>{p}</span>
            ))}
          </div>
        )}
        <div style={{
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          marginTop: 4, paddingTop: 10, borderTop: '1px solid #f1f5f9',
        }}>
          <span style={{ fontSize: 10, color: TXTSUB }}>
            {date ? new Date(date).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '—'}
          </span>
          <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
            <button className="aicon"
                    onClick={() => window.open('http://localhost:8000/velocity_crm.html', '_blank', 'noopener,noreferrer')}
                    title="Edit in full composer (port 8000)"
            ><Ic name="ExternalLink" size={12} /></button>
            <button className="aicon aicon-danger" onClick={onDelete} title="Delete"
            ><Ic name="Trash" size={12} /></button>
          </div>
        </div>
      </div>
    </div>
  );
}
