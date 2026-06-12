"use client";
// SocialPostComposer — thin wrapper around the verbatim port of the
// original SocialPostGenerator (crm/js/social-marketing.jsx lines
// 2931-5764, 2,833 lines). The original has the full feature surface:
// animated Ken Burns preview, voice synthesis, music playback,
// drag-reorder photos, AI caption + narration, schedule picker, lint.
//
// All of that comes through unchanged via the legacy/ folder import.
// This wrapper exists so call sites (SocialMarketing.tsx) keep using
// the SocialPostComposer name and don't have to know about the legacy
// path.
import { SocialPostGenerator } from '@/components/crm/legacy/social-marketing';
export default SocialPostGenerator;

// Re-export the listing shape any caller might typecheck against. The
// legacy file is // @ts-nocheck'd so we keep the type permissive.
export interface ComposerListing {
  id: string;
  addr: string;
  city?: string;
  price?: number;
  photos?: string[];
  beds?: number;
  baths?: number;
  sqft?: number;
  [key: string]: unknown;
}

export interface SocialPostComposerProps {
  listing: ComposerListing | null;
  agent?: unknown;
  initialPost?: unknown;
  onClose: () => void;
  onSave?: (post: unknown) => void;
  onSaved?: () => void;
  setToast?: (msg: string, sub?: string) => void;
}
