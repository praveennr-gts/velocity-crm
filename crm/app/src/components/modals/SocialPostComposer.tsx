// SocialPostComposer — minimal post creator. The original
// crm/js/social-marketing.jsx composer is ~5000 lines (photo
// picker carousel, caption AI generator, voice synthesis, music
// picker, multi-platform target selection, schedule picker, video
// render preview, etc.). That's a dedicated multi-session port.
//
// This version is a FUNCTIONAL minimum: agent supplies a listing
// address + photo URL + caption + post type + which platforms.
// POSTs to /social-posts with the same body shape the original
// uses. The grid refreshes and the new card appears.
//
// What's DEFERRED (each lands in its own commit later):
//  • Listing autocomplete (pulls from /listings) — for now the
//    agent types the address manually
//  • Multi-photo carousel with drag-and-drop reorder
//  • AI caption generator (POST /social-marketing/generate-caption)
//  • Voice + music pickers, end card customization
//  • Video render pipeline (Shotstack) — only image posts here
//  • Schedule picker — saves as immediate-publish for now
//  • Per-platform preview (Instagram vs Facebook vs LinkedIn)

import { useState, useEffect } from 'react';
import { Ic } from '../Ic';
import { TXT, TXTSUB } from '../../lib/constants';
import { vSocialApi } from '../../api/client';

export interface SocialPostComposerProps {
  onClose: () => void;
  onSaved: () => void;
}

const PLATFORMS = ['instagram', 'facebook', 'linkedin', 'twitter'] as const;
type Platform = typeof PLATFORMS[number];

export default function SocialPostComposer({ onClose, onSaved }: SocialPostComposerProps) {
  const [listingAddr, setListingAddr] = useState('');
  const [listingCity, setListingCity] = useState('');
  const [primaryPhoto, setPrimaryPhoto] = useState('');
  const [caption, setCaption] = useState('');
  const [postType, setPostType] = useState<'image' | 'video'>('image');
  const [platforms, setPlatforms] = useState<Set<Platform>>(new Set(['instagram', 'facebook']));
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    const h = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', h);
    return () => document.removeEventListener('keydown', h);
  }, [onClose]);

  const togglePlatform = (p: Platform) => {
    setPlatforms((prev) => {
      const n = new Set(prev);
      if (n.has(p)) n.delete(p); else n.add(p);
      return n;
    });
  };

  const submit = async () => {
    setErr(null);
    if (!listingAddr.trim()) { setErr('Listing address is required'); return; }
    if (!caption.trim())     { setErr('Caption is required'); return; }
    setSaving(true);
    try {
      await vSocialApi.createPost({
        listingAddr: listingAddr.trim(),
        listingCity: listingCity.trim(),
        primaryPhoto: primaryPhoto.trim(),
        caption: caption.trim(),
        postType,
        platforms: Array.from(platforms),
        aspectRatio: postType === 'video' ? '9:16' : '1:1',
      });
      setSaving(false);
      onSaved();
    } catch (e) {
      setSaving(false);
      setErr(e instanceof Error ? e.message : 'Failed to create post');
    }
  };

  const I: React.CSSProperties = {
    width: '100%', padding: '9px 12px', borderRadius: 6,
    border: '1px solid #d4d4e8', fontSize: 13, outline: 'none',
    color: '#555', background: '#fff', fontFamily: "'Open Sans',sans-serif",
  };
  const L: React.CSSProperties = {
    fontSize: 10, fontWeight: 600, color: '#94a3b8',
    marginBottom: 6, display: 'block', letterSpacing: '.4px', textTransform: 'uppercase',
  };

  return (
    <div style={{
      position: 'fixed', inset: 0, background: 'rgba(0,0,0,.4)',
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      zIndex: 1000, padding: 16,
    }} onClick={onClose}>
      <div style={{
        background: '#fff', borderRadius: 12, width: '100%', maxWidth: 640,
        boxShadow: '0 20px 60px rgba(0,0,0,.2)',
        overflow: 'hidden', display: 'flex', flexDirection: 'column',
        maxHeight: 'calc(100vh - 32px)',
      }} onClick={(e) => e.stopPropagation()}>
        {/* Header */}
        <div style={{
          background: '#5a52e0', padding: '16px 18px',
          display: 'flex', alignItems: 'center', flexShrink: 0,
          WebkitFontSmoothing: 'antialiased',
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Ic name="Share2" size={16} style={{ color: '#fff' }} />
            <span style={{ fontSize: 12, fontWeight: 700, color: '#fff', letterSpacing: '.3px', textTransform: 'uppercase' }}>
              New Social Post
            </span>
          </div>
          <div style={{
            marginLeft: 'auto', cursor: 'pointer', color: 'rgba(255,255,255,.85)',
            display: 'flex', borderRadius: 4, padding: 2, transition: 'all .15s',
          }}
            onMouseEnter={(e) => { e.currentTarget.style.color = '#fff'; e.currentTarget.style.background = 'rgba(255,255,255,.15)'; }}
            onMouseLeave={(e) => { e.currentTarget.style.color = 'rgba(255,255,255,.85)'; e.currentTarget.style.background = 'transparent'; }}
            onClick={onClose}>
            <Ic name="X" size={15} />
          </div>
        </div>

        {/* Body */}
        <div style={{ padding: 20, overflowY: 'auto' }}>
          <div style={{
            background: '#eef0ff', border: '1px solid #c7d2fe',
            borderRadius: 6, padding: '10px 12px', marginBottom: 16,
            fontSize: 11, color: TXT, lineHeight: 1.5,
          }}>
            <strong style={{ color: '#5a52e0' }}>Minimal composer.</strong> Photo picker, caption AI,
            video render, scheduling, and per-platform preview port in dedicated sessions.
            Use the full composer at <span style={{ color: '#5a52e0', fontWeight: 600 }}>port 8000</span> for those.
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: 14, marginBottom: 14 }}>
            <div>
              <label style={L}>Listing Address</label>
              <input value={listingAddr} onChange={(e) => setListingAddr(e.target.value)} placeholder="e.g. 240 Maple Ave" style={I} />
            </div>
            <div>
              <label style={L}>City</label>
              <input value={listingCity} onChange={(e) => setListingCity(e.target.value)} placeholder="Boston, MA" style={I} />
            </div>
          </div>

          <div style={{ marginBottom: 14 }}>
            <label style={L}>Primary Photo URL</label>
            <input value={primaryPhoto} onChange={(e) => setPrimaryPhoto(e.target.value)} placeholder="https://…/photo.jpg" style={I} />
          </div>

          <div style={{ marginBottom: 14 }}>
            <label style={L}>Caption</label>
            <textarea value={caption} onChange={(e) => setCaption(e.target.value)} rows={5}
              placeholder="Just listed! 3BR/2BA in Boston…"
              style={{ ...I, resize: 'vertical', fontFamily: "'Open Sans',sans-serif" }} />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 2fr', gap: 14 }}>
            <div>
              <label style={L}>Post Type</label>
              <div style={{ display: 'flex', gap: 6 }}>
                {(['image', 'video'] as const).map((t) => (
                  <button key={t} type="button" onClick={() => setPostType(t)}
                          style={{
                            flex: 1, padding: '8px 12px', borderRadius: 6,
                            border: '1px solid ' + (postType === t ? '#5a52e0' : '#d4d4e8'),
                            background: postType === t ? '#eef0ff' : '#fff',
                            color: postType === t ? '#5a52e0' : TXT,
                            fontSize: 12, fontWeight: 600,
                            cursor: 'pointer', textTransform: 'capitalize',
                          }}>{t}</button>
                ))}
              </div>
            </div>
            <div>
              <label style={L}>Platforms</label>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {PLATFORMS.map((p) => {
                  const on = platforms.has(p);
                  return (
                    <button key={p} type="button" onClick={() => togglePlatform(p)}
                            style={{
                              padding: '8px 12px', borderRadius: 6,
                              border: '1px solid ' + (on ? '#5a52e0' : '#d4d4e8'),
                              background: on ? '#eef0ff' : '#fff',
                              color: on ? '#5a52e0' : TXT,
                              fontSize: 11, fontWeight: 600,
                              cursor: 'pointer', textTransform: 'capitalize',
                            }}>{p}</button>
                  );
                })}
              </div>
            </div>
          </div>

          {err && (
            <div style={{
              marginTop: 14, padding: '8px 12px',
              background: '#fef2f2', border: '1px solid #fecaca',
              borderRadius: 6, color: '#ef4444', fontSize: 12,
            }}>{err}</div>
          )}
        </div>

        {/* Footer */}
        <div style={{
          borderTop: '1px solid #e2e8f0', background: '#eef1f6',
          padding: '12px 20px', display: 'flex', justifyContent: 'flex-end',
          gap: 8, flexShrink: 0,
        }}>
          <button onClick={onClose} style={{
            height: 34, padding: '0 18px', borderRadius: 6,
            border: '1px solid #d5d9e2', background: '#fff',
            fontSize: 12, fontWeight: 600, color: TXT,
            cursor: 'pointer', transition: 'all .15s',
          }}>Cancel</button>
          <button onClick={submit} disabled={saving} style={{
            height: 34, padding: '0 22px', borderRadius: 6,
            border: '1px solid #5a52e0', background: saving ? '#a5b4fc' : '#5a52e0',
            fontSize: 12, fontWeight: 700, color: '#fff',
            cursor: saving ? 'default' : 'pointer',
            letterSpacing: '.4px', textTransform: 'uppercase',
            opacity: saving ? 0.7 : 1,
          }}>{saving ? 'Posting…' : 'Save Post'}</button>
        </div>
      </div>
    </div>
  );
}

// Silence TXTSUB unused-import warning if a future tweak doesn't need it.
void TXTSUB;
