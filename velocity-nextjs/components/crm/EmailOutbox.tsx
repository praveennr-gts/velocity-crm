"use client";
// Email Outbox — lists emails queued/sending/failed on the SERVER-SIDE outbox
// (SendGrid send; see docs/team/mike-email-send-outbox.md) with cancel for
// still-queued rows. Built to the real .NET API contract (vDotnetApi):
// GET /api/email/outbox + DELETE /api/email/outbox/:id.
//
// Retry is AUTOMATIC server-side (worker backoff, max 5) — there is no client
// retry button. A row can only be cancelled while still 'queued'.
//
// "sent" / "cancelled" rows are intentionally NOT shown here (the outbox is for
// in-flight / failed mail); a delivered email shows in the normal sent timeline.
//
// Renders null when nothing is in flight, so it's safe to mount unconditionally.
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { vDotnetApi, type OutboxEmail } from '@/lib/crm/client';
import { Ic } from '@/components/crm/Ic';

const STATUS_STYLE: Record<OutboxEmail['status'], { label: string; color: string; bg: string }> = {
  queued:    { label: 'Queued',   color: '#64748b', bg: '#eef1f6' },
  sending:   { label: 'Sending',  color: '#5a52e0', bg: '#eef0ff' },
  sent:      { label: 'Sent',     color: '#16a34a', bg: '#ecfdf3' },
  bounced:   { label: 'Bounced',  color: '#ef4444', bg: '#fef2f2' },
  failed:    { label: 'Failed',   color: '#ef4444', bg: '#fef2f2' },
  cancelled: { label: 'Cancelled', color: '#94a3b8', bg: '#f1f5f9' },
};

export default function EmailOutbox({ compact = false }: { compact?: boolean }) {
  const qc = useQueryClient();
  // retry:false — if the .NET API isn't reachable yet this errors; treat any
  // error as "empty outbox" rather than surfacing a scary state.
  const { data } = useQuery({
    queryKey: ['email-outbox'],
    queryFn: () => vDotnetApi.getOutbox(),
    retry: false,
    refetchInterval: 60_000,
  });
  // In-flight / failed only — sent & cancelled drop off this list.
  const allRows = ((data as { items?: OutboxEmail[] } | undefined)?.items) ?? [];
  const items = allRows.filter((e) => e.status !== 'sent' && e.status !== 'cancelled');
  if (!items.length) return null; // nothing in flight — render nothing

  const refresh = () => qc.invalidateQueries({ queryKey: ['email-outbox'] });
  const onCancel = (id: string) => { vDotnetApi.cancelOutbox(id).then(refresh).catch(() => {}); };

  return (
    <div style={{ fontFamily: "'Open Sans',sans-serif", border: '1px solid #e2e8f0', borderRadius: 10, overflow: 'hidden', background: '#fff', margin: compact ? 0 : '14px 24px 0' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '10px 14px', borderBottom: '1px solid #eef1f6', background: '#f8fafc' }}>
        <Ic name="Mail" size={15} style={{ color: 'var(--primary)' }} />
        <span style={{ fontSize: 13, fontWeight: 700, color: '#0f172a' }}>Outbox</span>
        <span style={{ fontSize: 12, color: '#94a3b8', fontWeight: 500 }}>{items.length}</span>
      </div>
      <div>
        {items.map((e) => {
          const st = STATUS_STYLE[e.status];
          const failedLike = e.status === 'failed' || e.status === 'bounced';
          return (
            <div key={e.id} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: compact ? '8px 14px' : '11px 14px', borderBottom: '1px solid #f1f5f9' }}>
              <span style={{ flexShrink: 0, fontSize: 10.5, fontWeight: 700, color: st.color, background: st.bg, borderRadius: 20, padding: '2px 9px' }}>{st.label}</span>
              <div style={{ minWidth: 0, flex: 1 }}>
                <div style={{ fontSize: 12.5, fontWeight: 600, color: '#1e293b', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{e.subject || '(no subject)'}</div>
                <div style={{ fontSize: 11.5, color: '#94a3b8', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  To {e.toAddress}{failedLike && e.errorMessage ? ` — ${e.errorMessage}` : ''}
                </div>
              </div>
              {e.status === 'queued' && (
                <button onClick={() => onCancel(e.id)} title="Cancel" style={{ flexShrink: 0, cursor: 'pointer', border: 'none', background: 'transparent', color: '#94a3b8', display: 'flex', padding: 2 }}><Ic name="X" size={15} /></button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
