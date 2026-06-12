// Typed accessor for the window.emailProvider abstraction
// (public/oauth/email-provider.js). Single place for the window cast so
// feature components don't each repeat it (store/provider.tsx keeps its
// own narrow connect/disconnect surface for connection state).
//
// All methods are optional on the interface because the oauth scripts
// load afterInteractive — callers must guard (providerConnected()) and
// treat provider calls as best-effort.

export interface ProviderEmailSendOpts {
  to: string;
  cc?: string;
  subject: string;
  body: string;
  isHtml?: boolean;
}

// Shape returned by gmailFetchEmails / outlookFetchEmails (per item).
export interface ProviderEmailItem {
  id: string;            // provider-prefixed ("gm_r_…" / "ol_s_…")
  msgId: string;         // provider message id (for readEmail/markRead)
  t: 'Email';
  sub?: string;          // 'Sent' | 'Received'
  subject?: string;
  from?: string;
  fromName?: string;
  to?: string;
  cc?: string;
  preview?: string;
  m?: string;
  dt?: string;           // ISO datetime
  hasAttachments?: boolean;
}

// Shape returned by gmailFetchRecentInbox (CRM inbox row shape).
export interface ProviderInboxItem {
  id: string;            // "in_gm_…"
  msgId: string;
  source: string;        // 'gmail'
  channel: string;       // 'email'
  contactName?: string;
  contactEmail?: string;
  subject?: string;
  snippet?: string;
  dt?: string;
}

// CRM-activity shape produced by the calendar mapping helpers
// (mapEventToActivity / _graphEventToActivity).
export interface ProviderCalActivity {
  id: string;
  cid: string | null;
  t: string;
  sub: string;
  status: string;
  d: string;
  dt: string;
  duration?: number;
  subject?: string;
  m?: string;
  location?: string;
  googleEventId?: string;
  googleEventEtag?: string;
  outlookEventId?: string;
  outlookEtag?: string;
  invitees?: Array<{ email?: string; name?: string; source?: string }>;
}

export interface ProviderCalPull {
  matched: ProviderCalActivity[];
  orphaned: ProviderCalActivity[];
  range: { from: Date | string; to: Date | string };
}

export interface EmailProviderFull {
  isConnected?: () => boolean;
  getProviderName?: () => string | null;
  providerLabel?: () => string | null;
  // Email
  sendEmail?: (opts: ProviderEmailSendOpts) => Promise<{ id?: string } | unknown>;
  fetchEmails?: (contactEmail: string, maxResults?: number) => Promise<{ sent: ProviderEmailItem[]; received: ProviderEmailItem[] }>;
  readEmail?: (messageId: string) => Promise<unknown>;
  // Inbox
  fetchRecentInbox?: (maxResults?: number, opts?: Record<string, unknown>) => Promise<ProviderInboxItem[]>;
  markRead?: (messageId: string) => Promise<unknown>;
  // Calendar
  pullCalendarEvents?: (contacts: unknown[], opts?: Record<string, unknown>) => Promise<ProviderCalPull>;
  createCalendarEvent?: (activity: unknown, contact?: unknown) => Promise<{ id?: string; etag?: string } & Record<string, unknown>>;
  updateCalendarEvent?: (eventId: string, activity: unknown, contact?: unknown) => Promise<Record<string, unknown>>;
  deleteCalendarEvent?: (eventId: string, sendUpdates?: string) => Promise<unknown>;
  eventIdField?: () => 'googleEventId' | 'outlookEventId' | null;
}

export const getEmailProvider = (): EmailProviderFull | undefined =>
  typeof window === 'undefined'
    ? undefined
    : (window as unknown as { emailProvider?: EmailProviderFull }).emailProvider;

export const providerConnected = (): boolean => {
  try { return !!getEmailProvider()?.isConnected?.(); } catch { return false; }
};

// 'gmail' | 'outlook' | null — normalized to the activities.source enum
// (the provider layer's name for Outlook is "microsoft365").
export const providerSource = (): 'gmail' | 'outlook' | null => {
  try {
    const n = getEmailProvider()?.getProviderName?.();
    if (n === 'gmail') return 'gmail';
    if (n === 'microsoft365') return 'outlook';
  } catch { /* noop */ }
  return null;
};
