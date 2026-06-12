"use client";
// PostDetailPanel — thin wrapper around the verbatim port of the
// original PostDetailPanel (crm/js/social-marketing.jsx lines
// 7658-9840, 2,180 lines). The original has the full feature surface:
// state-aware header, 2-column body with video player, per-platform
// fan-out queue, analytics panel, reschedule, duplicate, retry, etc.
//
// This wrapper just re-exports the legacy component so the call site
// (SocialMarketing.tsx) keeps using the PostDetailPanel name.
import { PostDetailPanel as LegacyPostDetailPanel } from '@/components/crm/legacy/social-marketing';
export default LegacyPostDetailPanel;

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
  [key: string]: unknown;
}

export interface PostDetailPanelProps {
  post: DetailPost;
  listings?: unknown[];
  onClose: () => void;
  onEdit?: () => void;
  onDelete?: () => void;
  onDuplicate?: () => void;
  onReschedule?: () => void;
  setToast?: (msg: string, sub?: string) => void;
}
