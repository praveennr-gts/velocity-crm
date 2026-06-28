"use client";
// Tip — custom tooltip. Ported verbatim from crm/js/ui.jsx (~75 lines).
// Inline styles byte-for-byte identical so the visual matches the
// original: white pill with thin gray border + 5px arrow (border + fill
// stack so the arrow has the same edge treatment as the body).
//
// Features preserved from the original:
//  • `pos="top"|"bottom"` — places tip above or below the trigger
//  • `align="left"|"right"` — left-edge, right-edge, or center anchored
//  • `delay` — enter delay before tip appears (default 550ms)
//  • `persistent` — true = stays until leave (default 2.2s auto-hide)
//  • `disabled` — skips opening entirely (used by OverflowCell when
//    text isn't actually truncated)
//  • `portal` — render via createPortal to escape an overflow:hidden parent
//  • `anchorRef` — measure position from a different element than the
//    wrapper (so the tip can center over a wider region than its trigger)
//  • `tipStyle` / `wrapStyle` / `arrowBg` / `arrowBorder` / `gap` /
//    `arrowOffset` / `rightInset` — style escape hatches matching the
//    original's prop surface.
import { useEffect, useRef, useState, useLayoutEffect, type CSSProperties, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

export interface TipProps {
  text: ReactNode;
  children: ReactNode;
  pos?: 'top' | 'bottom';
  disabled?: boolean;
  align?: 'left' | 'right';
  delay?: number;
  persistent?: boolean;
  wrapStyle?: CSSProperties;
  portal?: boolean;
  tipStyle?: CSSProperties;
  rightInset?: number;
  arrowOffset?: number;
  anchorRef?: React.RefObject<HTMLElement | null>;
  arrowBg?: string;
  arrowBorder?: string;
  gap?: number;
  // Controlled visibility: when provided, the PARENT drives open/closed (e.g. a
  // whole-row hotspot opening a tip anchored at a small child like a radio dot).
  // Internal hover is disabled in this mode. Omit for the default hover behavior.
  open?: boolean;
}

interface PortalPos { top: number; bottom: number; left: number; right: number; centerX: number; }

export default function Tip({
  text, children, pos, disabled, align, delay, persistent,
  wrapStyle, portal = true, tipStyle, rightInset, arrowOffset, anchorRef,
  arrowBg, arrowBorder, gap, open,
}: TipProps) {
  const controlled = open !== undefined;
  const _arrowBg = arrowBg || '#fff';
  const _arrowBorder = arrowBorder || '#d4d4e8';
  const _gap = typeof gap === 'number' ? gap : 8;
  // Consistent tip sizing: a longer (sentence-length) tip reads a hair larger
  // and wraps inside a wider box with BALANCED lines (no widow word alone on the
  // last line); short tips stay compact + single-line. Explicit tipStyle wins.
  const longText = typeof text === 'string' && text.length > 48;
  const [show, setShow] = useState(false);
  const enterT = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hideT  = useRef<ReturnType<typeof setTimeout> | null>(null);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const [portalPos, setPortalPos] = useState<PortalPos | null>(null);
  // Measured width of the rendered tip — used for the edge clamp instead of a
  // hardcoded 240 guess. The guess over-clamped narrow tips near the left edge
  // (e.g. the pipeline first-column day-count tip), shoving them well right of
  // their anchor. Measuring the real width centers them correctly while still
  // keeping wide tips (the multi-line overdue warning) on-screen.
  const tipElRef = useRef<HTMLDivElement | null>(null);
  const [measuredW, setMeasuredW] = useState<number | null>(null);

  useEffect(() => {
    if (disabled) {
      if (enterT.current) clearTimeout(enterT.current);
      if (hideT.current)  clearTimeout(hideT.current);
      setShow(false);
    }
  }, [disabled]);

  // anchorRef: use a different element than the wrapper for position
  // calc. Useful when the trigger is small but the tip should center
  // over a wider surrounding region (e.g. center over the full cell,
  // not the visible message text). Falls back to wrapRef.
  const computePortal = () => {
    if (!portal) return;
    const el = (anchorRef && anchorRef.current) || wrapRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    setPortalPos({ top: r.top, bottom: r.bottom, left: r.left, right: r.right, centerX: r.left + r.width / 2 });
  };

  const onEnter = () => {
    if (disabled || controlled) return;
    if (hideT.current) clearTimeout(hideT.current);
    enterT.current = setTimeout(() => {
      computePortal();
      setShow(true);
      if (!persistent) hideT.current = setTimeout(() => setShow(false), 2200);
    }, delay || 550);
  };
  const onLeave = () => {
    if (controlled) return;
    if (enterT.current) clearTimeout(enterT.current);
    if (hideT.current)  clearTimeout(hideT.current);
    setShow(false);
  };
  // Controlled mode: the parent's `open` drives visibility; position on open.
  useEffect(() => {
    if (!controlled) return;
    if (open && !disabled) { computePortal(); setShow(true); } else setShow(false);
  }, [open, disabled, controlled]);

  // After the portal tip paints, measure its real width so the edge clamp can
  // use it. Runs in a layout effect (pre-paint) so the corrected position is
  // the first thing painted — no flash from the initial 240-guess position.
  useLayoutEffect(() => {
    if (show && portal && portalPos && tipElRef.current) {
      const w = tipElRef.current.getBoundingClientRect().width;
      if (w > 0 && (measuredW == null || Math.abs(w - measuredW) > 0.5)) setMeasuredW(w);
    } else if (!show && measuredW != null) {
      setMeasuredW(null);
    }
  }, [show, portal, portalPos, measuredW, text]);

  const above = pos === 'top';
  const hPos: CSSProperties = align === 'right'
    ? { right: 0 }
    : align === 'left'
      ? { left: 0 }
      : { left: '50%', transform: 'translateX(-50%)' };
  // Arrow position. For center-aligned tips, `arrowDelta` (px) nudges the
  // arrow off the tip's center so the pointer can stay over the anchor even
  // when the tip body is clamped sideways (e.g. first-column day-count tip
  // pushed right to stay on-screen — the arrow stays over the swatch).
  const renderTip = (arrowDelta = 0) => {
    const arrowPos: CSSProperties = align === 'right'
      ? { right: arrowOffset != null ? arrowOffset : 6 }
      : align === 'left'
        ? { left: arrowOffset != null ? arrowOffset : 6 }
        : { left: arrowDelta ? `calc(50% ${arrowDelta < 0 ? '-' : '+'} ${Math.abs(arrowDelta)}px)` : '50%', transform: 'translateX(-50%)' };
    const longStyle: CSSProperties = longText
      ? ({ fontSize: 12, lineHeight: 1.5, maxWidth: 320, whiteSpace: 'normal', textWrap: 'balance', textAlign: 'left' } as CSSProperties)
      : {};
    return (
      <div style={{
        position: 'relative', background: '#fff', border: '1px solid #d4d4e8',
        borderRadius: 4, padding: longText ? '7px 12px' : '5px 10px', fontSize: 11, fontWeight: 400,
        color: '#94a3b8', boxShadow: '0 2px 8px rgba(0,0,0,.08)', lineHeight: 1.3,
        ...longStyle,
        ...(tipStyle || {}),
      }}>
        {text}
        <div style={{
          position: 'absolute', ...arrowPos,
          ...(above
            ? { bottom: -5, borderLeft: '5px solid transparent', borderRight: '5px solid transparent', borderTop: '5px solid ' + _arrowBorder }
            : { top: -5,    borderLeft: '5px solid transparent', borderRight: '5px solid transparent', borderBottom: '5px solid ' + _arrowBorder }),
        }} />
        <div style={{
          position: 'absolute', ...arrowPos,
          ...(above
            ? { bottom: -4, borderLeft: '5px solid transparent', borderRight: '5px solid transparent', borderTop: '5px solid ' + _arrowBg }
            : { top: -4,    borderLeft: '5px solid transparent', borderRight: '5px solid transparent', borderBottom: '5px solid ' + _arrowBg }),
        }} />
      </div>
    );
  };

  return (
    <div ref={wrapRef}
         style={{ position: 'relative', display: 'inline-flex', ...(wrapStyle || {}) }}
         onMouseEnter={onEnter} onMouseLeave={onLeave}>
      {children}
      {show && !portal && (
        <div style={{
          position: 'absolute',
          ...(above ? { bottom: '100%', marginBottom: _gap } : { top: '100%', marginTop: _gap }),
          ...hPos,
          whiteSpace: (tipStyle && tipStyle.whiteSpace) ? tipStyle.whiteSpace : (longText ? 'normal' : 'nowrap'), pointerEvents: 'none', zIndex: 9999,
        }}>{renderTip()}</div>
      )}
      {show && portal && portalPos && (() => {
        // Clamp the centered position so a wide tip near the right/left
        // edge doesn't render off-screen. Assumes tipStyle.maxWidth (or
        // 240 fallback); 8px viewport padding on each side.
        const tipMaxW = measuredW ?? ((tipStyle && (tipStyle.maxWidth as number)) || (longText ? 320 : 240));
        const halfW = (tipMaxW as number) / 2 + 8;
        const clampedX = Math.max(halfW, Math.min(portalPos.centerX, window.innerWidth - halfW));
        const wrapWS = (tipStyle && tipStyle.whiteSpace) ? tipStyle.whiteSpace : (longText ? 'normal' : 'nowrap');
        // If a centered tip got clamped sideways, shift the arrow back toward
        // the real anchor so the pointer stays over it. Keep the arrow inside
        // the tip body (>=12px from each edge so it clears the rounded corner).
        const isCenter = align !== 'left' && align !== 'right';
        const arrowLimit = Math.max(0, (tipMaxW as number) / 2 - 12);
        const arrowDelta = isCenter ? Math.max(-arrowLimit, Math.min(arrowLimit, portalPos.centerX - clampedX)) : 0;
        return createPortal(
          <div ref={tipElRef} style={{
            position: 'fixed',
            ...(above ? { top: portalPos.top - _gap } : { top: portalPos.bottom + _gap }),
            ...(align === 'right'
              ? { right: Math.max(0, window.innerWidth - portalPos.right + (rightInset || 0)), transform: above ? 'translateY(-100%)' : 'none' }
              : align === 'left'
                ? { left: portalPos.left, transform: above ? 'translateY(-100%)' : 'none' }
                : { left: clampedX, transform: above ? 'translate(-50%,-100%)' : 'translateX(-50%)' }),
            whiteSpace: wrapWS, pointerEvents: 'none', zIndex: 99999,
          }}>{renderTip(arrowDelta)}</div>,
          document.body
        );
      })()}
    </div>
  );
}
