// SocialPostComposer — structural port of crm/js/social-marketing.jsx's
// SocialPostGenerator (lines 2919-5764, 2,845 lines in the original).
//
// What's preserved structurally:
//  • Dark #0f172a modal, 1500px max width, 14px border radius
//  • Purple #5a52e0 header with Send icon + "SOCIAL MEDIA POST" title,
//    centered platform glyphs (clickable add/remove toggles), X close
//  • 3-column body (equal share via flex:1):
//    - LEFT: Preview panel (black bg, centered post preview)
//    - MIDDLE: Tools panel (photo picker, post type, status, voice, etc.)
//    - RIGHT: Caption editor + Save/Schedule buttons
//
// What's DEFERRED (each piece is hundreds of lines in the original):
//  • Animated post preview (Ken Burns photo pans, end-card render,
//    voice + music audio playback, multiple aspect ratios)
//  • Photo carousel picker with drag-reorder + included/excluded toggles
//  • AI caption generator (POST /social-marketing/generate-caption)
//  • Voice synthesis dropdown (TTS preview, narration script editor)
//  • Music picker with track previews + volume + ducking
//  • End-card customization (headline/subhead/price/status pill)
//  • Schedule picker (date+time, validation, future-only)
//  • Lint panel (caption length per platform, narration budget warnings)
//  • Mock-vs-API selector
//  • Tone / Speed dropdown (luxury / cinematic / energetic — affects
//    slot duration + crossfade timing)
// The "minimum viable" fields below produce a valid /social-posts body
// so saves work; the rich-media stuff opens at port 8000 for now.

import { useState, useEffect } from 'react';
import { Ic } from '../Ic';
import { vSocialApi } from '../../api/client';

export interface ComposerListing {
  id: string;
  addr: string;
  city?: string;
  price?: number;
  photos?: string[];
}

export interface SocialPostComposerProps {
  listing: ComposerListing | null;     // null → no listing chosen yet (rare)
  onClose: () => void;
  onSaved: () => void;
}

const PLATFORM_KEYS = ['instagram', 'facebook', 'tiktok'] as const;
type Platform = typeof PLATFORM_KEYS[number];

const POST_TYPES = [
  { key: 'video',    label: 'Video',    desc: 'Animated 60fps video with music + narration' },
  { key: 'carousel', label: 'Carousel', desc: 'Multi-photo slideshow (no video render)' },
  { key: 'photo',    label: 'Single Photo', desc: 'One static image' },
] as const;
type PostType = typeof POST_TYPES[number]['key'];

const TONES = [
  { key: 'luxury',     label: 'Slow',   desc: 'Cinematic luxury pacing — 9s per photo' },
  { key: 'cinematic',  label: 'Medium', desc: 'Default — 7.5s per photo' },
  { key: 'energetic',  label: 'Fast',   desc: 'Punchy fast cuts — 6s per photo' },
] as const;

export default function SocialPostComposer({ listing, onClose, onSaved }: SocialPostComposerProps) {
  const [mounted, setMounted] = useState(false);
  const [selectedPlatforms, setSelectedPlatforms] = useState<Set<Platform>>(() => new Set(['instagram', 'facebook']));
  const [postType, setPostType] = useState<PostType>('video');
  const [tone, setTone] = useState<typeof TONES[number]['key']>('cinematic');
  const [customHeadline, setCustomHeadline] = useState(listing?.addr || '');
  const [customSubhead, setCustomSubhead] = useState(listing?.city || '');
  const [customStatus, setCustomStatus] = useState('New Listing');
  const [customStatusColor, setCustomStatusColor] = useState('#22c55e');
  const [customPrice, setCustomPrice] = useState(listing?.price ? '$' + listing.price.toLocaleString() : '');
  const [caption, setCaption] = useState('');
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    const t = setTimeout(() => setMounted(true), 60);
    return () => clearTimeout(t);
  }, []);
  useEffect(() => {
    const h = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [onClose]);

  const togglePlatform = (k: Platform) => {
    setSelectedPlatforms((prev) => {
      const n = new Set(prev);
      if (n.has(k)) n.delete(k); else n.add(k);
      return n;
    });
  };

  const submit = async () => {
    setErr(null);
    if (!listing) { setErr('No listing selected'); return; }
    if (!caption.trim()) { setErr('Caption is required'); return; }
    if (selectedPlatforms.size === 0) { setErr('Pick at least one platform'); return; }
    setSaving(true);
    try {
      await vSocialApi.createPost({
        listingId: listing.id,
        listingAddr: listing.addr,
        listingCity: listing.city,
        primaryPhoto: (listing.photos || [])[0] || '',
        caption: caption.trim(),
        postType,
        aspectRatio: postType === 'video' ? '9:16' : '1:1',
        tone,
        customHeadline: customHeadline.trim(),
        customSubhead: customSubhead.trim(),
        customStatus: { color: customStatusColor, label: customStatus.trim() },
        customPrice: customPrice.trim(),
        platforms: Array.from(selectedPlatforms),
        status: 'draft',
      });
      setSaving(false);
      onSaved();
    } catch (e) {
      setSaving(false);
      setErr(e instanceof Error ? e.message : 'Failed to create post');
    }
  };

  return (
    <div style={{
      position: 'fixed', inset: 0, background: 'rgba(0,0,0,.35)',
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      zIndex: 1500, padding: 24,
      opacity: mounted ? 1 : 0, transition: 'opacity .35s ease-out',
    }}>
      <div style={{
        background: '#0f172a', borderRadius: 14,
        width: '100%', maxWidth: 1500, maxHeight: 'calc(100vh - 48px)',
        display: 'flex', flexDirection: 'column',
        boxShadow: '0 30px 80px rgba(0,0,0,.45)',
        overflow: 'hidden',
        transform: mounted ? 'scale(1) translateY(0)' : 'scale(.96) translateY(-12px)',
        transition: 'transform .45s cubic-bezier(.2,.9,.3,1.05)',
      }}>
        {/* Header */}
        <div style={{
          background: '#5a52e0', padding: '14px 20px',
          display: 'flex', alignItems: 'center', flexShrink: 0,
          borderBottom: '1px solid rgba(255,255,255,.1)',
          position: 'relative',
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <Ic name="Send" size={18} style={{ color: '#fff' }} />
            <span style={{
              fontSize: 12, fontWeight: 700, color: '#fff',
              letterSpacing: '.4px', textTransform: 'uppercase',
            }}>Social Media Post</span>
          </div>
          {/* Centered platform toggles */}
          <div style={{
            position: 'absolute', left: '50%', top: '50%', transform: 'translate(-50%,-50%)',
            display: 'flex', alignItems: 'center', gap: 24,
            color: 'rgba(255,255,255,.95)',
          }}>
            {PLATFORM_KEYS.map((k) => {
              const on = selectedPlatforms.has(k);
              return (
                <button key={k} onClick={() => togglePlatform(k)} style={{
                  background: 'transparent', border: 'none', padding: 0,
                  cursor: 'pointer',
                  color: on ? 'rgba(255,255,255,.98)' : 'rgba(255,255,255,.45)',
                  display: 'flex', alignItems: 'center',
                  transition: 'color .15s, transform .12s',
                  lineHeight: 0,
                }}
                  onMouseEnter={(e) => { e.currentTarget.style.transform = 'scale(1.15)'; if (!on) e.currentTarget.style.color = 'rgba(255,255,255,.75)'; }}
                  onMouseLeave={(e) => { e.currentTarget.style.transform = ''; e.currentTarget.style.color = on ? 'rgba(255,255,255,.98)' : 'rgba(255,255,255,.45)'; }}
                  title={(on ? 'Remove ' : 'Add ') + k.charAt(0).toUpperCase() + k.slice(1)}>
                  <PlatformIcon platform={k} size={k === 'instagram' ? 30 : 26} />
                </button>
              );
            })}
          </div>
          <div style={{
            marginLeft: 'auto', cursor: 'pointer', color: 'rgba(255,255,255,.85)',
            display: 'flex', borderRadius: 4, padding: 4,
            transition: 'all .15s',
          }}
            onMouseEnter={(e) => { e.currentTarget.style.color = '#fff'; e.currentTarget.style.background = 'rgba(255,255,255,.15)'; }}
            onMouseLeave={(e) => { e.currentTarget.style.color = 'rgba(255,255,255,.85)'; e.currentTarget.style.background = 'transparent'; }}
            onClick={onClose}>
            <Ic name="X" size={16} />
          </div>
        </div>

        {/* 3-column body */}
        <div style={{ flex: 1, minHeight: 0, display: 'flex', overflowX: 'hidden', overflowY: 'hidden' }}>

          {/* ── LEFT: Preview ── */}
          <div style={{
            flex: 1, minWidth: 0, padding: 24,
            borderRight: '1px solid #2d2640',
            display: 'flex', flexDirection: 'column',
            alignItems: 'center', justifyContent: 'center',
            background: '#000',
          }}>
            <div style={{
              width: '100%', maxWidth: 320, aspectRatio: '9 / 16',
              borderRadius: 12, overflow: 'hidden',
              background: '#1c2740',
              backgroundImage: listing?.photos && listing.photos[0] ? `url("${listing.photos[0]}")` : 'none',
              backgroundSize: 'cover', backgroundPosition: 'center',
              position: 'relative',
              boxShadow: '0 20px 60px rgba(0,0,0,.45)',
            }}>
              {/* Status pill */}
              {customStatus && (
                <div style={{
                  position: 'absolute', top: 14, left: 14,
                  background: customStatusColor, color: '#fff',
                  fontSize: 10, fontWeight: 800, padding: '5px 10px',
                  borderRadius: 4, textTransform: 'uppercase', letterSpacing: '.4px',
                }}>{customStatus}</div>
              )}
              {/* Bottom overlay */}
              <div style={{
                position: 'absolute', inset: 0,
                background: 'linear-gradient(to top, rgba(0,0,0,.9), transparent 50%)',
                pointerEvents: 'none',
              }} />
              <div style={{
                position: 'absolute', bottom: 18, left: 16, right: 16, color: '#fff',
              }}>
                {customPrice && (
                  <div style={{ fontSize: 18, fontWeight: 700, marginBottom: 4 }}>{customPrice}</div>
                )}
                <div style={{ fontSize: 14, fontWeight: 700, lineHeight: 1.2 }}>{customHeadline || listing?.addr}</div>
                {customSubhead && (
                  <div style={{ fontSize: 11, color: 'rgba(255,255,255,.85)', marginTop: 3 }}>{customSubhead}</div>
                )}
              </div>
            </div>
            <div style={{
              marginTop: 16, fontSize: 10, color: 'rgba(255,255,255,.55)',
              textTransform: 'uppercase', letterSpacing: '.5px', textAlign: 'center',
              maxWidth: 320,
            }}>
              Live animated preview (Ken Burns + voice/music) ports later. Use port 8000 for the full composer.
            </div>
          </div>

          {/* ── MIDDLE: Tools ── */}
          <div style={{
            flex: 1, minWidth: 0, padding: 24,
            borderRight: '1px solid #2d2640',
            overflowY: 'auto', background: '#0f172a',
            color: '#fff',
          }}>
            <ToolGroup title="Post Type">
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {POST_TYPES.map((t) => (
                  <RadioRow key={t.key} active={postType === t.key} onClick={() => setPostType(t.key as PostType)} label={t.label} desc={t.desc} />
                ))}
              </div>
            </ToolGroup>

            {postType === 'video' && (
              <ToolGroup title="Pacing">
                <div style={{ display: 'flex', gap: 6 }}>
                  {TONES.map((t) => (
                    <button key={t.key} onClick={() => setTone(t.key)} style={{
                      flex: 1, padding: '8px 6px',
                      background: tone === t.key ? '#5a52e0' : 'rgba(255,255,255,.06)',
                      color: tone === t.key ? '#fff' : 'rgba(255,255,255,.75)',
                      border: '1px solid ' + (tone === t.key ? '#5a52e0' : 'rgba(255,255,255,.12)'),
                      borderRadius: 6,
                      fontSize: 11, fontWeight: 600,
                      cursor: 'pointer',
                    }}>{t.label}</button>
                  ))}
                </div>
              </ToolGroup>
            )}

            <ToolGroup title="Status Pill (top-left badge)">
              <input value={customStatus} onChange={(e) => setCustomStatus(e.target.value)}
                     style={darkInput} placeholder="e.g. New Listing, Sold, Featured" />
              <div style={{ display: 'flex', gap: 6, marginTop: 6 }}>
                {['#22c55e', '#ef4444', '#f4bd58', '#5a52e0', '#94a3b8'].map((c) => (
                  <button key={c} onClick={() => setCustomStatusColor(c)} style={{
                    width: 24, height: 24, borderRadius: 4,
                    background: c, border: customStatusColor === c ? '2px solid #fff' : '2px solid transparent',
                    cursor: 'pointer',
                  }} />
                ))}
              </div>
            </ToolGroup>

            <ToolGroup title="Headline">
              <input value={customHeadline} onChange={(e) => setCustomHeadline(e.target.value)}
                     style={darkInput} placeholder="Address or custom headline" />
            </ToolGroup>

            <ToolGroup title="Sub-headline">
              <input value={customSubhead} onChange={(e) => setCustomSubhead(e.target.value)}
                     style={darkInput} placeholder="City, neighborhood, or tagline" />
            </ToolGroup>

            <ToolGroup title="Price">
              <input value={customPrice} onChange={(e) => setCustomPrice(e.target.value)}
                     style={darkInput} placeholder="$1,250,000 or 'Price Upon Request'" />
            </ToolGroup>

            <div style={{
              marginTop: 18, padding: '10px 12px',
              background: 'rgba(244,189,88,.10)',
              border: '1px solid rgba(244,189,88,.3)',
              borderRadius: 6,
              fontSize: 11, color: 'rgba(255,255,255,.75)', lineHeight: 1.5,
            }}>
              <strong style={{ color: '#f4bd58' }}>Deferred:</strong> Photo carousel reorder · AI caption · Voice synthesis · Music picker · End-card editor · Schedule picker · Render preview. Use port 8000 for the full composer.
            </div>
          </div>

          {/* ── RIGHT: Caption + Save ── */}
          <div style={{
            flex: 1, minWidth: 0, padding: 24,
            display: 'flex', flexDirection: 'column',
            background: '#0f172a', color: '#fff',
          }}>
            <ToolGroup title="Caption">
              <textarea value={caption} onChange={(e) => setCaption(e.target.value)}
                        placeholder="Just listed! 3BR/2BA in Boston…"
                        rows={12}
                        style={{ ...darkInput, resize: 'vertical', fontFamily: "'Open Sans',sans-serif", minHeight: 240 }} />
              <div style={{
                marginTop: 6, fontSize: 10, color: 'rgba(255,255,255,.55)',
                display: 'flex', justifyContent: 'space-between',
              }}>
                <span>{caption.length} chars</span>
                <span>AI generator ports later</span>
              </div>
            </ToolGroup>

            <div style={{ flex: 1 }} />

            {err && (
              <div style={{
                marginBottom: 10, padding: '8px 12px',
                background: 'rgba(220,38,38,.15)', border: '1px solid rgba(220,38,38,.4)',
                borderRadius: 6, color: '#fca5a5', fontSize: 12,
              }}>{err}</div>
            )}

            <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
              <button onClick={onClose} style={{
                flex: 1, height: 38, padding: '0 16px', borderRadius: 8,
                background: 'transparent', border: '1px solid rgba(255,255,255,.2)',
                color: 'rgba(255,255,255,.8)', fontSize: 12, fontWeight: 600,
                cursor: 'pointer', letterSpacing: '.3px', textTransform: 'uppercase',
              }}>Cancel</button>
              <button onClick={submit} disabled={saving} style={{
                flex: 2, height: 38, padding: '0 20px', borderRadius: 8,
                background: saving ? '#a5b4fc' : '#5a52e0',
                border: 'none', color: '#fff', fontSize: 12, fontWeight: 700,
                cursor: saving ? 'default' : 'pointer',
                letterSpacing: '.4px', textTransform: 'uppercase',
                opacity: saving ? 0.7 : 1,
                display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 8,
              }}>
                <Ic name="Send" size={13} />
                {saving ? 'Saving…' : 'Save Draft'}
              </button>
            </div>
            <div style={{
              marginTop: 8, fontSize: 10, color: 'rgba(255,255,255,.55)', textAlign: 'center',
            }}>
              Schedule + Publish actions port later — saves as draft for now.
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// ── Tool group section ─────────────────────────────────────
function ToolGroup({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div style={{ marginBottom: 18 }}>
      <div style={{
        fontSize: 10, fontWeight: 700, letterSpacing: '.5px',
        textTransform: 'uppercase', color: 'rgba(255,255,255,.55)',
        marginBottom: 6,
      }}>{title}</div>
      {children}
    </div>
  );
}

// Radio-style selection row used in the Post Type group.
function RadioRow({ active, onClick, label, desc }: { active: boolean; onClick: () => void; label: string; desc: string }) {
  return (
    <button onClick={onClick} style={{
      display: 'flex', alignItems: 'flex-start', gap: 10,
      padding: '10px 12px', borderRadius: 8,
      background: active ? 'rgba(90,82,224,.18)' : 'rgba(255,255,255,.04)',
      border: '1px solid ' + (active ? '#5a52e0' : 'rgba(255,255,255,.1)'),
      cursor: 'pointer', textAlign: 'left', width: '100%',
      transition: 'background .15s, border-color .15s',
    }}>
      <div style={{
        width: 16, height: 16, borderRadius: '50%', flexShrink: 0, marginTop: 2,
        border: '2px solid ' + (active ? '#5a52e0' : 'rgba(255,255,255,.3)'),
        background: active ? '#5a52e0' : 'transparent',
        boxShadow: active ? 'inset 0 0 0 3px #0f172a' : 'none',
      }} />
      <div>
        <div style={{ fontSize: 12, fontWeight: 700, color: '#fff' }}>{label}</div>
        <div style={{ fontSize: 10, color: 'rgba(255,255,255,.6)', marginTop: 2, lineHeight: 1.4 }}>{desc}</div>
      </div>
    </button>
  );
}

const darkInput: React.CSSProperties = {
  width: '100%', boxSizing: 'border-box',
  padding: '9px 12px', borderRadius: 6,
  background: 'rgba(255,255,255,.06)',
  border: '1px solid rgba(255,255,255,.12)',
  color: '#fff', fontSize: 13, outline: 'none',
  fontFamily: "'Open Sans',sans-serif",
};

// ── Per-platform SVG glyph (matches PlatformGlyph in main page) ──
function PlatformIcon({ platform, size = 24 }: { platform: Platform; size?: number }) {
  if (platform === 'instagram') {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <rect x="2" y="2" width="20" height="20" rx="5" />
        <path d="M16 11.37A4 4 0 1112.63 8 4 4 0 0116 11.37z" />
        <line x1="17.5" y1="6.5" x2="17.51" y2="6.5" />
      </svg>
    );
  }
  if (platform === 'facebook') {
    return <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor"><path d="M24 12.07C24 5.45 18.63.07 12 .07S0 5.45 0 12.07c0 5.99 4.39 10.95 10.13 11.85v-8.38H7.08v-3.47h3.05V9.43c0-3.01 1.79-4.67 4.53-4.67 1.31 0 2.69.23 2.69.23v2.95h-1.51c-1.49 0-1.96.93-1.96 1.87v2.25h3.33l-.53 3.47h-2.8v8.38C19.61 23.03 24 18.06 24 12.07z" /></svg>;
  }
  // TikTok
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor"><path d="M19.59 6.69a4.83 4.83 0 01-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 01-5.2 1.74 2.89 2.89 0 012.31-4.64 2.93 2.93 0 01.88.13V9.4a6.84 6.84 0 00-1-.05A6.33 6.33 0 005.8 20.1a6.34 6.34 0 0010.86-4.43v-7a8.16 8.16 0 004.77 1.52v-3.4a4.85 4.85 0 01-1-.1z" /></svg>;
}
