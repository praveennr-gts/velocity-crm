// PostDetailPanel — structural port of crm/js/social-marketing.jsx's
// PostDetailPanel (lines 7646-9840, 2,195 lines in the original).
//
// Opens when an agent clicks a post card. The original is a
// 2-column modal: post preview (left, black-bg) + meta/actions
// (right). This shell ports the visible layout + the most-used
// fields; live edits + analytics + per-platform fan-out queue
// are deferred (each is hundreds of lines).
//
// What's preserved structurally:
//  • Dark #0f172a modal, 1200px max width, 14px border radius
//  • State-colored header banner (Saved Draft grey, Created gold,
//    Scheduled gold, Posted green, Post Failed red — matches card)
//  • 2-column body:
//    - LEFT: Post preview (the actual rendered photo / video poster)
//    - RIGHT: Caption, platforms, schedule, action buttons
//
// What's DEFERRED:
//  • Inline caption editor (toggleable, with character count per platform)
//  • Per-platform tile selection with publish-state badges
//  • Analytics panel (likes / comments / reach / clicks per platform)
//  • Fan-out post queue (select platforms → Post button → queue)
//  • Reschedule flow (date+time picker with future-only validation)
//  • Duplicate / Edit / Render-retry actions
//  • Video player with play-once + replay overlay

import { useEffect, useState } from 'react';
import { Ic } from '../Ic';
import { TXT, TXTSUB, TXTNAME } from '../../lib/constants';

export interface DetailPost {
  id: string;
  listingId?: string;
  listingAddr?: string;
  listingCity?: string;
  primaryPhoto?: string;
  caption?: string;
  postType?: string;
  customStatus?: { color?: string; label?: string } | null;
  customPrice?: string;
  customHeadline?: string;
  customSubhead?: string;
  status?: string;
  scheduledAt?: string | null;
  firstPublishedAt?: string | null;
  createdAt?: string;
  platforms?: string[];
  renderedVideoUrl?: string | null;
}

export interface PostDetailPanelProps {
  post: DetailPost;
  onClose: () => void;
  onDelete: () => void;
  onEdit?: () => void;
}

const STATUS_TOKENS: Record<string, { bg: string; color: string; border: string; label: string }> = {
  draft:          { bg: '#f1f5f9',                color: '#334155', border: '#cbd5e1', label: 'Draft' },
  created:        { bg: 'rgba(244,189,88,.20)',   color: '#92400e', border: '#f4bd58', label: 'Created' },
  scheduled:      { bg: '#fef3c7',                color: '#92400e', border: '#fcd34d', label: 'Scheduled' },
  pastdue:        { bg: '#fee2e2',                color: '#991b1b', border: '#fca5a5', label: 'Past due' },
  publishing:     { bg: '#ede9fe',                color: '#5b21b6', border: '#c4b5fd', label: 'Posting' },
  published:      { bg: '#dcfce7',                color: '#166534', border: '#86efac', label: 'Posted' },
  publish_failed: { bg: '#fee2e2',                color: '#991b1b', border: '#fca5a5', label: 'Post Failed' },
};

export default function PostDetailPanel({ post, onClose, onDelete, onEdit }: PostDetailPanelProps) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    requestAnimationFrame(() => setMounted(true));
  }, []);
  useEffect(() => {
    const h = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [onClose]);

  const status = (() => {
    if (post.status === 'published' || post.status === 'posted') return 'published';
    if (post.status === 'publish_failed' || post.status === 'post_failed') return 'publish_failed';
    if (post.status === 'publishing') return 'publishing';
    const scheduled = post.scheduledAt ? new Date(post.scheduledAt) : null;
    if (scheduled) return scheduled.getTime() > Date.now() ? 'scheduled' : 'pastdue';
    if (post.renderedVideoUrl) return 'created';
    return 'draft';
  })();
  const tok = STATUS_TOKENS[status] || STATUS_TOKENS.draft;
  const isVideo = post.postType === 'video';
  const isPublished = status === 'published';

  return (
    <div onClick={onClose} style={{
      position: 'fixed', inset: 0, background: 'rgba(0,0,0,.45)',
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      zIndex: 1500, padding: 24,
      opacity: mounted ? 1 : 0, transition: 'opacity .3s ease-out',
    }}>
      <div onClick={(e) => e.stopPropagation()} style={{
        background: '#0f172a', borderRadius: 14,
        width: '100%', maxWidth: 1200, maxHeight: 'calc(100vh - 48px)',
        display: 'flex', flexDirection: 'column',
        boxShadow: '0 30px 80px rgba(0,0,0,.45)',
        overflow: 'hidden',
        transform: mounted ? 'scale(1) translateY(0)' : 'scale(.96) translateY(-12px)',
        transition: 'transform .4s cubic-bezier(.2,.9,.3,1.05)',
      }}>
        {/* State-colored header banner */}
        <div style={{
          background: tok.bg, color: tok.color,
          padding: '14px 20px',
          display: 'flex', alignItems: 'center', gap: 12,
          flexShrink: 0, borderBottom: '1px solid ' + tok.border,
        }}>
          <div style={{
            display: 'inline-flex', alignItems: 'center', gap: 8,
            padding: '5px 12px', borderRadius: 14,
            background: 'rgba(255,255,255,.5)',
            fontSize: 11, fontWeight: 800, letterSpacing: '.4px',
            textTransform: 'uppercase',
          }}>
            <span style={{ width: 7, height: 7, borderRadius: '50%', background: tok.color }} />
            {tok.label}
          </div>
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            <div style={{ fontSize: 14, fontWeight: 700 }}>{post.listingAddr || 'Untitled Post'}</div>
            <div style={{ fontSize: 11, opacity: .7 }}>{post.listingCity}</div>
          </div>
          <div style={{ flex: 1 }} />
          <div style={{
            cursor: 'pointer', color: tok.color, opacity: .7,
            display: 'flex', borderRadius: 4, padding: 6,
            transition: 'opacity .15s',
          }}
            onMouseEnter={(e) => { e.currentTarget.style.opacity = '1'; }}
            onMouseLeave={(e) => { e.currentTarget.style.opacity = '.7'; }}
            onClick={onClose}>
            <Ic name="X" size={18} />
          </div>
        </div>

        {/* 2-column body */}
        <div style={{ flex: 1, minHeight: 0, display: 'flex', overflowX: 'hidden' }}>
          {/* LEFT: Preview */}
          <div style={{
            flex: 1, minWidth: 0, padding: 24,
            background: '#000',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            borderRight: '1px solid #2d2640',
          }}>
            <div style={{
              width: '100%', maxWidth: 360,
              aspectRatio: '9 / 16',
              borderRadius: 12, overflow: 'hidden',
              position: 'relative',
              background: '#1c2740',
              backgroundImage: post.primaryPhoto ? `url("${post.primaryPhoto}")` : 'none',
              backgroundSize: 'cover', backgroundPosition: 'center',
              boxShadow: '0 20px 60px rgba(0,0,0,.45)',
            }}>
              {/* Status pill overlay */}
              {post.customStatus?.label && (
                <div style={{
                  position: 'absolute', top: 14, left: 14,
                  background: post.customStatus.color || '#5a52e0', color: '#fff',
                  fontSize: 10, fontWeight: 800, padding: '5px 10px',
                  borderRadius: 4, textTransform: 'uppercase', letterSpacing: '.4px',
                }}>{post.customStatus.label}</div>
              )}
              {/* Bottom gradient + text overlay */}
              <div style={{
                position: 'absolute', inset: 0,
                background: 'linear-gradient(to top, rgba(0,0,0,.9), transparent 50%)',
                pointerEvents: 'none',
              }} />
              <div style={{
                position: 'absolute', bottom: 18, left: 18, right: 18, color: '#fff',
              }}>
                {post.customPrice && (
                  <div style={{ fontSize: 18, fontWeight: 700, marginBottom: 4 }}>{post.customPrice}</div>
                )}
                <div style={{ fontSize: 14, fontWeight: 700, lineHeight: 1.2 }}>
                  {post.customHeadline || post.listingAddr}
                </div>
                {post.customSubhead && (
                  <div style={{ fontSize: 11, color: 'rgba(255,255,255,.85)', marginTop: 3 }}>{post.customSubhead}</div>
                )}
              </div>
              {/* Play button overlay for video */}
              {isVideo && post.renderedVideoUrl && (
                <div style={{
                  position: 'absolute', inset: 0,
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  pointerEvents: 'none',
                }}>
                  <div style={{
                    width: 64, height: 64, borderRadius: '50%',
                    background: 'rgba(0,0,0,.55)',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    backdropFilter: 'blur(6px)',
                  }}>
                    <svg width="24" height="24" viewBox="0 0 24 24" fill="#fff">
                      <polygon points="6 4 20 12 6 20 6 4" />
                    </svg>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* RIGHT: Meta + actions */}
          <div style={{
            flex: 1, minWidth: 0,
            display: 'flex', flexDirection: 'column',
            background: '#fff', overflow: 'hidden',
          }}>
            <div style={{ flex: 1, overflowY: 'auto', padding: 24 }}>
              {/* Platforms row */}
              <SectionTitle>Platforms</SectionTitle>
              <div style={{ display: 'flex', gap: 10, marginBottom: 18 }}>
                {(post.platforms || []).length === 0 ? (
                  <div style={{ fontSize: 12, color: TXTSUB }}>No platforms selected</div>
                ) : (post.platforms || []).map((pl) => (
                  <PlatformTile key={pl} platform={pl} status={status} />
                ))}
              </div>

              {/* Caption */}
              <SectionTitle>Caption</SectionTitle>
              <div style={{
                padding: 12, borderRadius: 8,
                background: '#f8fafc', border: '1px solid #e2e8f0',
                fontSize: 12.5, lineHeight: 1.6, color: TXT,
                whiteSpace: 'pre-wrap', marginBottom: 18,
                maxHeight: 220, overflowY: 'auto',
              }}>
                {post.caption || <span style={{ color: TXTSUB, fontStyle: 'italic' }}>No caption yet.</span>}
              </div>

              {/* Meta grid */}
              <SectionTitle>Details</SectionTitle>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 18 }}>
                <MetaRow label="Post Type" value={post.postType || 'video'} />
                <MetaRow label="Status" value={tok.label} />
                {post.scheduledAt && (
                  <MetaRow label={isPublished ? 'Published' : 'Scheduled'}
                           value={new Date(post.firstPublishedAt || post.scheduledAt).toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' })} />
                )}
                {!post.scheduledAt && post.createdAt && (
                  <MetaRow label="Created" value={new Date(post.createdAt).toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })} />
                )}
                <MetaRow label="Headline" value={post.customHeadline || '—'} />
                <MetaRow label="Sub-headline" value={post.customSubhead || '—'} />
                <MetaRow label="Price" value={post.customPrice || '—'} />
              </div>

              <div style={{
                padding: '10px 12px',
                background: '#eef0ff', border: '1px solid #c7d2fe',
                borderRadius: 6, fontSize: 11, color: TXT, lineHeight: 1.5,
              }}>
                <strong style={{ color: '#5a52e0' }}>Deferred:</strong> Inline caption editor · per-platform tile selection · analytics · publish-queue fan-out · reschedule. Use port 8000 for those flows.
              </div>
            </div>

            {/* Footer actions */}
            <div style={{
              borderTop: '1px solid #e2e8f0',
              padding: '14px 24px',
              display: 'flex', gap: 8, alignItems: 'center',
              flexShrink: 0, background: '#f8fafc',
            }}>
              <button onClick={onDelete} style={{
                display: 'inline-flex', alignItems: 'center', gap: 6,
                padding: '8px 14px', borderRadius: 6,
                background: 'transparent', border: '1px solid #fca5a5',
                color: '#dc2626', fontSize: 12, fontWeight: 600,
                cursor: 'pointer',
              }}
                onMouseEnter={(e) => { e.currentTarget.style.background = '#fee2e2'; }}
                onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; }}>
                <Ic name="Trash" size={12} /> Delete
              </button>
              <div style={{ flex: 1 }} />
              {!isPublished && onEdit && (
                <button onClick={onEdit} style={{
                  height: 36, padding: '0 18px', borderRadius: 6,
                  background: '#fff', border: '1px solid #d4d4e8',
                  color: TXTNAME, fontSize: 12, fontWeight: 600,
                  cursor: 'pointer',
                }}>Edit</button>
              )}
              <button onClick={() => window.open('http://localhost:8000/velocity_crm.html', '_blank', 'noopener,noreferrer')} style={{
                height: 36, padding: '0 18px', borderRadius: 6,
                background: '#5a52e0', border: 'none',
                color: '#fff', fontSize: 12, fontWeight: 700,
                cursor: 'pointer', letterSpacing: '.3px', textTransform: 'uppercase',
                display: 'inline-flex', alignItems: 'center', gap: 6,
              }}>
                <Ic name="ExternalLink" size={12} />
                Open in Full Composer
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// ── Section title (RIGHT column) ───────────────────────────
function SectionTitle({ children }: { children: React.ReactNode }) {
  return (
    <div style={{
      fontSize: 10, fontWeight: 700, color: TXTSUB,
      textTransform: 'uppercase', letterSpacing: '.4px',
      marginBottom: 8,
    }}>{children}</div>
  );
}
function MetaRow({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div style={{ fontSize: 9, fontWeight: 700, color: TXTSUB, textTransform: 'uppercase', letterSpacing: '.4px', marginBottom: 3 }}>{label}</div>
      <div style={{ fontSize: 12, color: TXT, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{value}</div>
    </div>
  );
}

// ── Platform tile in the detail panel ──────────────────────
function PlatformTile({ platform, status }: { platform: string; status: string }) {
  const bg = platform === 'instagram' ? 'linear-gradient(135deg, #fbb645 0%, #e1306c 60%, #c13584 100%)'
           : platform === 'facebook'  ? '#1877f2'
           : platform === 'tiktok'    ? '#000'
           :                            '#94a3b8';
  // Per-platform state badge — green dot for posted, purple dot for
  // posting, red dot for failed, grey for draft/scheduled.
  const dotColor = status === 'published' ? '#22c55e'
                 : status === 'publishing' ? '#5a52e0'
                 : status === 'publish_failed' ? '#ef4444'
                 :                              '#94a3b8';
  return (
    <div style={{
      position: 'relative',
      width: 48, height: 48, borderRadius: 8,
      background: bg, color: '#fff',
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      boxShadow: '0 2px 6px rgba(0,0,0,.18)',
    }} title={platform.charAt(0).toUpperCase() + platform.slice(1)}>
      <PlatformIconMini platform={platform} size={24} />
      <span style={{
        position: 'absolute', bottom: -2, right: -2,
        width: 12, height: 12, borderRadius: '50%',
        background: dotColor, border: '2px solid #fff',
      }} />
    </div>
  );
}
function PlatformIconMini({ platform, size }: { platform: string; size: number }) {
  if (platform === 'instagram') {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <rect x="2" y="2" width="20" height="20" rx="5" />
        <path d="M16 11.37A4 4 0 1112.63 8 4 4 0 0116 11.37z" />
        <line x1="17.5" y1="6.5" x2="17.51" y2="6.5" />
      </svg>
    );
  }
  if (platform === 'facebook') {
    return <svg width={size} height={size} viewBox="0 0 24 24" fill="#fff"><path d="M24 12.07C24 5.45 18.63.07 12 .07S0 5.45 0 12.07c0 5.99 4.39 10.95 10.13 11.85v-8.38H7.08v-3.47h3.05V9.43c0-3.01 1.79-4.67 4.53-4.67 1.31 0 2.69.23 2.69.23v2.95h-1.51c-1.49 0-1.96.93-1.96 1.87v2.25h3.33l-.53 3.47h-2.8v8.38C19.61 23.03 24 18.06 24 12.07z" /></svg>;
  }
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="#fff"><path d="M19.59 6.69a4.83 4.83 0 01-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 01-5.2 1.74 2.89 2.89 0 012.31-4.64 2.93 2.93 0 01.88.13V9.4a6.84 6.84 0 00-1-.05A6.33 6.33 0 005.8 20.1a6.34 6.34 0 0010.86-4.43v-7a8.16 8.16 0 004.77 1.52v-3.4a4.85 4.85 0 01-1-.1z" /></svg>;
}
