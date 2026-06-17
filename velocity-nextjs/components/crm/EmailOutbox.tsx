"use client";
// Email Outbox — lists emails queued/sending/failed on the SERVER-SIDE outbox
// (SendGrid send; see docs/EMAIL_SEND_OUTBOX.md) with retry / cancel. Built to
// the documented vApi contract. The backend (`GET /email/outbox`, retry/cancel)
// isn't live yet, so this renders empty until Jeya's endpoints land — at which
// point it lights up with no further wiring. Drop it into the Inbox area (or a
// header badge) when the backend is ready.
//
// "sent" rows are intentionally NOT shown here (the outbox is for in-flight /
// failed mail); a delivered email shows in the normal sent timeline.
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { vApi, type OutboxEmail } from '@/lib/crm/client';
import { Ic } from '@/components/crm/Ic';

const STATUS_STYLE: Record<OutboxEmail['status'], { label: string; color: string; bg: string }> = {
  queued:  { label: 'Queued',  color: '#64748b', bg: '#eef1f6' },
  sending: { label: 'Sending', color: '#5a52e0', bg: '#eef0ff' },
  sent:    { label: 'Sent',    color: '#16a34a', bg: '#ecfdf3' },
  failed:  { label: 'Failed',  color: '#ef4444', bg: '#fef2f2' },
};

export default function EmailOutbox({ compact = false }: { compact?: boolean }) {
  const qc = useQueryClient();
  // retry:false — until the backend route exists this 404s; treat any error as
  // "empty outbox" rather than surfacing a scary state.
  const { data } = useQuery<{ data: OutboxEmail[] }>({
    queryKey: ['email-outbox'],
    queryFn: () => vApi.getOutbox(),
    retry: false,
    refetchInterval: 60_000,
  });
  const items = ((data?.data ?? []) as OutboxEmail[]).filter((e) => e.status !== 'sent');
  if (!items.length) return null; // nothing in flight — render nothing

  const refresh = () => qc.invalidateQueries({ queryKey: ['email-outbox'] });
  const onRetry = (id: string) => { vApi.retryOutbox(id).then(refresh).catch(() => {}); };
  const onCancel = (id: string) => { vApi.cancelOutbox(id).then(refresh).catch(() => {}); };

  return (
    <div style={{ fontFamily: "'Open Sans',sans-serif", border: '1px solid #e2e8f0', borderRadius: 10, overflow: 'hidden', background: '#fff' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '10px 14px', borderBottom: '1px solid #eef1f6', background: '#f8fafc' }}>
        <Ic name="Mail" size={15} style={{ color: 'var(--primary)' }} />
        <span style={{ fontSize: 13, fontWeight: 700, color: '#0f172a' }}>Outbox</span>
        <span style={{ fontSize: 12, color: '#94a3b8', fontWeight: 500 }}>{items.length}</span>
      </div>
      <div>
        {items.map((e) => {
          const st = STATUS_STYLE[e.status];
          return (
            <div key={e.id} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: compact ? '8px 14px' : '11px 14px', borderBottom: '1px solid #f1f5f9' }}>
              <span style={{ flexShrink: 0, fontSize: 10.5, fontWeight: 700, color: st.color, background: st.bg, borderRadius: 20, padding: '2px 9px' }}>{st.label}</span>
              <div style={{ minWidth: 0, flex: 1 }}>
                <div style={{ fontSize: 12.5, fontWeight: 600, color: '#1e293b', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{e.subject || '(no subject)'}</div>
                <div style={{ fontSize: 11.5, color: '#94a3b8', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  To {e.to}{e.status === 'failed' && e.lastError ? ` — ${e.lastError}` : ''}
                </div>
              </div>
              {e.status === 'failed' && (
                <button onClick={() => onRetry(e.id)} title="Retry" style={{ flexShrink: 0, cursor: 'pointer', border: '1px solid #d4d4e8', background: '#fff', borderRadius: 6, padding: '4px 8px', fontSize: 11, fontWeight: 600, color: 'var(--primary)' }}>Retry</button>
              )}
              {(e.status === 'failed' || e.status === 'queued') && (
                <button onClick={() => onCancel(e.id)} title="Cancel" style={{ flexShrink: 0, cursor: 'pointer', border: 'none', background: 'transparent', color: '#94a3b8', display: 'flex', padding: 2 }}><Ic name="X" size={15} /></button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
