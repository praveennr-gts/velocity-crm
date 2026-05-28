// SocialMarketing — focused subset of crm/js/social-marketing.jsx
// (~11K lines in the original; ~250 here).
//
// The original is a massive multi-step composer (photo selection,
// caption AI, voice synthesis, video render via Shotstack, music
// picker, multi-platform posting, performance dashboards, etc.).
// Porting it verbatim is a multi-session effort.
//
// This commit ships the page's PRIMARY surface — the Recent Posts
// grid — so /marketing/social shows real content for testing
// instead of a "ports next" placeholder. The grid hits the same
// /social-posts endpoint the original uses; cards link out to the
// original at port 8000 for the full composer + edit flow.
//
// What's preserved:
//  • The grid layout (responsive auto-fill cards, 280px min)
//  • Per-card visual language: photo cover, status pill in the
//    listing's tier color, post-type badge (video/image), listing
//    address + caption snippet, scheduled-at timestamp
//  • Loading + empty states
//
// What's DEFERRED (multi-session port):
//  • Composer (photo picker, caption generator, voice synthesis,
//    music picker, multi-platform target selection, schedule picker)
//  • Video render pipeline (Shotstack integration, render-progress
//    polling, ready-state preview)
//  • Per-post AnalyticsModal (likes/comments/reach/click-through)
//  • Cross-post Performance report (Top performers / hashtags /
//    timing heatmap)
//  • Calendar view ("Scheduled" tab)

import { useState } from 'react';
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
  scheduledAt?: string;
  createdAt?: string;
  platforms?: string[];
}

function useSocialPosts() {
  return useQuery({
    queryKey: ['social-posts', 'list'],
    queryFn: async () => {
      const res = await vSocialApi.listPosts({ limit: 50 });
      return res.items as SocialPost[];
    },
  });
}

export default function SocialMarketing() {
  const { data, isLoading } = useSocialPosts();
  const queryClient = useQueryClient();
  const [delTarget, setDelTarget] = useState<SocialPost | null>(null);
  const [toastMsg,  setToastMsg]  = useState<string | null>(null);
  const [composerOpen, setComposerOpen] = useState(false);

  const posts = data || [];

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
      {/* Toolbar */}
      <div style={{
        display: 'flex', alignItems: 'center', gap: 12,
        padding: '20px 24px', flexShrink: 0,
      }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 18, fontWeight: 700, color: TXTNAME }}>Recent Posts</h1>
          <div style={{ fontSize: 12, color: TXTSUB, marginTop: 2 }}>
            {isLoading ? 'Loading…' : `${posts.length} ${posts.length === 1 ? 'post' : 'posts'}`}
          </div>
        </div>
        <div style={{ flex: 1 }} />
        <button onClick={() => setComposerOpen(true)}
           style={{
             display: 'inline-flex', alignItems: 'center', gap: 6,
             padding: '8px 14px', borderRadius: 6,
             background: '#5a52e0', color: '#fff',
             fontSize: 12, fontWeight: 600,
             border: 'none', cursor: 'pointer',
             textTransform: 'uppercase', letterSpacing: '.3px',
           }}>
          <Ic name="Plus" size={13} />
          New Post
        </button>
      </div>

      {/* Banner explaining the deferred composer */}
      <div style={{
        margin: '0 24px 16px', padding: '12px 16px',
        background: '#eef0ff', border: '1px solid #c7d2fe',
        borderRadius: 8, color: TXT, fontSize: 12, lineHeight: 1.5,
      }}>
        <strong style={{ color: '#5a52e0' }}>Composer ports next.</strong> Use port 8000 to create or edit posts —
        the new posts will appear in this grid immediately (same /social-posts backend).
      </div>

      {/* Grid */}
      <div style={{ flex: 1, overflow: 'auto', padding: '0 24px 24px' }}>
        {posts.length === 0 && !isLoading ? (
          <div style={{
            padding: 40, textAlign: 'center', color: TXTSUB,
            border: '1px dashed #e2e8f0', borderRadius: 8, fontSize: 13,
          }}>No posts yet. Create your first one in the composer.</div>
        ) : (
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))',
            gap: 16,
          }}>
            {posts.map((p) => <PostCard key={p.id} post={p} onDelete={() => setDelTarget(p)} />)}
          </div>
        )}
      </div>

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

function PostCard({ post, onDelete }: { post: SocialPost; onDelete: () => void }) {
  const [hover, setHover] = useState(false);
  const isVideo = post.postType === 'video';
  const captionSnippet = (post.caption || '').split('\n')[0].slice(0, 80);
  const status = post.customStatus;
  const date = post.scheduledAt || post.createdAt || '';
  return (
    <div
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      style={{
        background: '#fff', borderRadius: 10,
        border: '1px solid #e2e8f0',
        overflow: 'hidden',
        transition: 'transform .15s, box-shadow .15s',
        transform: hover ? 'translateY(-2px)' : 'none',
        boxShadow: hover
          ? '0 8px 24px rgba(0,0,0,.10)'
          : '0 1px 3px rgba(0,0,0,.04)',
      }}>
      {/* Cover photo */}
      <div style={{
        position: 'relative', aspectRatio: '16/10',
        background: '#0f1720',
        overflow: 'hidden',
      }}>
        {post.primaryPhoto && (
          <img src={post.primaryPhoto} alt={post.listingAddr || ''} style={{
            width: '100%', height: '100%', objectFit: 'cover',
            display: 'block',
          }} />
        )}
        {/* Video play badge */}
        {isVideo && (
          <div style={{
            position: 'absolute', bottom: 8, left: 8,
            background: 'rgba(0,0,0,.6)',
            borderRadius: 4, padding: '3px 8px',
            display: 'inline-flex', alignItems: 'center', gap: 4,
            color: '#fff', fontSize: 10, fontWeight: 600,
            textTransform: 'uppercase', letterSpacing: '.3px',
          }}>
            <Ic name="Play" size={10} />
            <span>Video</span>
          </div>
        )}
        {/* Status pill (top-right) */}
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

      {/* Body */}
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
        {/* Footer */}
        <div style={{
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          marginTop: 8, paddingTop: 10, borderTop: '1px solid #f1f5f9',
        }}>
          <span style={{ fontSize: 10, color: TXTSUB }}>
            {date ? new Date(date).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '—'}
          </span>
          <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
            <button
              className="aicon"
              onClick={() => window.open('http://localhost:8000/velocity_crm.html', '_blank', 'noopener,noreferrer')}
              title="Edit in composer (port 8000)"
            ><Ic name="ExternalLink" size={12} /></button>
            <button
              className="aicon aicon-danger"
              onClick={onDelete}
              title="Delete"
            ><Ic name="Trash" size={12} /></button>
          </div>
        </div>
      </div>
    </div>
  );
}
