// ContactDetail — shape-correct port of crm/js/detail-page.jsx
// (~832 lines in the original; ~350 here). Same hero header, same
// tab strip, same dark-navy theme. Only the Contact and Activity
// tabs render full content this commit; the other 8 tabs show a
// polished placeholder so they're navigable and don't 404.
//
// Route: /contacts/:id
//
// What's preserved verbatim:
//  • Dark navy hero (#1a2029) with avatar, name, status pill,
//    source pill, types multi-pill — same byte-for-byte styles
//  • DTABS strip (Contact/Activity/Listings/Portfolio/Events/Tasks/
//    Tags/Notes/Campaigns/Deals) with the .dp-tab CSS classes
//    already present in global.css
//  • Contact tab field rows (.dp-frow / .dp-flbl / .dp-fval) —
//    rendered as READ-ONLY for now (the original's inline editors
//    span hundreds of lines; the full port lands later)
//  • Activity tab — table styled the same as the original, lists
//    the contact's activities sorted desc by dt|d
//
// What's DEFERRED (per-tab):
//  • Listings tab → "ports next"
//  • Portfolio tab → "ports next"
//  • Events / Tasks / Tags / Notes / Campaigns / Deals → same
//  • Inline editing on Contact tab fields → uses readonly text
//  • Hero status / type / source dropdowns → display only
//  • Multi-person sub-people switcher in hero → display only
//
// IMPORTANT: clicking a contact's name anywhere in the app should
// route here. The shell (TopNav + PageToolbar) stays around the
// page so the user can navigate back.

import { useEffect, useState } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Ic, ActIc } from '../components/Ic';
import AV from '../components/AV';
import PhI from '../components/PhI';
import Toast from '../components/Toast';
import ActivityModal from '../components/modals/ActivityModal';
import ConfirmModal from '../components/modals/ConfirmModal';
import ContactForm, { type ContactFormResult } from '../components/modals/ContactForm';
import EmailComposer, { type EmailActivityRecord } from '../components/modals/EmailComposer';
import TagIconBtn from '../components/TagIconBtn';
import QuickActions from '../components/QuickActions';
import { TXT, TXTSUB, TXTNAME } from '../lib/constants';
import { fmtD, sColor } from '../lib/helpers';
import { vApi } from '../api/client';
import { SEED_CONTACTS, SEED_ACTIVITIES } from '../lib/seedData';
import type { ContactRow, ActivityRow } from '../components/dashboard/ScheduleSection';

// Tab definitions — mirrors DTABS in crm/js/data.js
const DTABS: Array<{ key: string; label: string; icon: string }> = [
  { key: 'contact',    label: 'Contact',    icon: 'TabUser' },
  { key: 'activity',   label: 'Activity',   icon: 'TabList' },
  { key: 'listings',   label: 'Listings',   icon: 'TabSearch' },
  { key: 'portfolio',  label: 'Portfolio',  icon: 'TabHome' },
  { key: 'events',     label: 'Events',     icon: 'TabCalendar' },
  { key: 'tasks',      label: 'Tasks',      icon: 'TabCheck' },
  { key: 'tags',       label: 'Tags',       icon: 'Tag' },
  { key: 'notes',      label: 'Notes',      icon: 'TabNote' },
  { key: 'campaigns',  label: 'Campaigns',  icon: 'TabCampaign' },
  { key: 'deals',      label: 'Deals',      icon: 'TabDeals' },
];

type ActionKey = 'call' | 'tour' | 'meeting' | 'sms' | 'task';

function useContactById(id?: string) {
  return useQuery({
    enabled: !!id,
    queryKey: ['contact', id],
    queryFn: async (): Promise<{ contact: ContactRow | null; activities: ActivityRow[] }> => {
      if (!id) return { contact: null, activities: [] };
      // Try the real backend first. Fall back to seed when 404s or
      // empty — same pattern as Dashboard.
      try {
        const c = await vApi.getContact(id) as ContactRow | null;
        const acts = await vApi.getActivities({ contactId: id, limit: 200 });
        const data = (acts as { data?: ActivityRow[] }).data ?? [];
        if (c) return { contact: c, activities: data };
      } catch {
        // fall through
      }
      // Seed lookup
      const sc = SEED_CONTACTS.find((x) => x.id === id);
      const sa = SEED_ACTIVITIES[id] || [];
      return { contact: sc || null, activities: sa };
    },
  });
}

export default function ContactDetail() {
  const { id } = useParams<{ id: string }>();
  const nav = useNavigate();
  const queryClient = useQueryClient();
  const refresh = () => queryClient.invalidateQueries({ queryKey: ['contact', id] });
  const { data, isLoading } = useContactById(id);
  const [tab, setTab] = useState<string>('contact');
  const [actModal, setActModal] = useState<{ action: ActionKey } | null>(null);
  const [delOpen, setDelOpen] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [extraActs, setExtraActs] = useState<ActivityRow[]>([]);
  const [editOpen, setEditOpen] = useState(false);
  const [emailOpen, setEmailOpen] = useState(false);
  const [overlay, setOverlay] = useState<Partial<ContactRow>>({});
  // Merge the local overlay so edits show up immediately.
  const baseC = data?.contact;
  const c = baseC ? ({ ...baseC, ...overlay } as ContactRow) : null;
  const allActs = data?.activities ?? [];

  if (isLoading) {
    return <div style={{ padding: 40, color: TXTSUB, fontSize: 13 }}>Loading…</div>;
  }
  if (!c) {
    return (
      <div style={{ padding: 40, color: TXTSUB, fontSize: 13 }}>
        <h2 style={{ marginBottom: 8, color: TXTNAME }}>Contact not found</h2>
        <p><Link to="/contacts" style={{ color: '#5a52e0' }}>← Back to Contacts</Link></p>
      </div>
    );
  }

  const dispName = c.displayAs === 'company' && c.company ? c.company : c.name;
  const cStatus = (c as { status?: string }).status || '';
  const cTypes = ((c as { types?: string[] }).types) || [];
  const cSource = (c as { source?: string }).source || '';
  const cEmail = (c as { email?: string }).email || '';
  const cPhone1 = (c as { phone1?: string }).phone1 || '';
  const cPhone1Type = (c as { phone1Type?: string }).phone1Type || 'mobile';
  const cPhone2 = (c as { phone2?: string }).phone2 || '';
  const cPhone2Type = (c as { phone2Type?: string }).phone2Type || 'office';
  const cAddress = (c as { address?: string }).address || '';
  const cCity = (c as { city?: string }).city || '';
  const cState = (c as { state?: string }).state || '';
  const cZip = (c as { zip?: string }).zip || '';
  const cCountry = (c as { country?: string }).country || '';
  const cCompany = (c as { company?: string }).company || '';
  const cTitle = (c as { title?: string }).title || '';
  const cBirthday = (c as { birthday?: string }).birthday || '';

  const onQuickAction = (_c: ContactRow, action: 'email' | 'call' | 'tour' | 'meeting' | 'sms' | 'task') => {
    if (action === 'email') { setEmailOpen(true); return; }
    setActModal({ action });
  };
  // Persist a single field edit. Optimistic update via the local
  // overlay; PATCH /contacts/:id on the wire; refresh on success.
  const saveField = async (field: string, next: string) => {
    if (!c) return;
    setOverlay((p) => ({ ...p, [field]: next } as Partial<ContactRow>));
    setToastMsg('Saved');
    try { await vApi.updateContact(c.id, { [field]: next }); refresh(); }
    catch (e) { setToastMsg('Save failed: ' + (e instanceof Error ? e.message : '')); }
  };
  const handleActivitySaved = async (rec: ActivityRow & { cid: string }) => {
    setExtraActs((p) => [rec, ...p]);
    setToastMsg(`${rec.t} ${(rec.sub || '').toLowerCase()} — logged`);
    try {
      await vApi.createActivity(rec);
      setExtraActs((p) => p.filter((a) => a.id !== rec.id));
      refresh();
    } catch (e) { setToastMsg('Save failed: ' + (e instanceof Error ? e.message : '')); }
  };
  const confirmDelete = async () => {
    if (!c) return;
    setDelOpen(false);
    setToastMsg('Contact deleted');
    try {
      await vApi.deleteContact(c.id);
      // Also invalidate the dashboard + contacts list queries so the
      // deletion shows up everywhere on next navigation.
      queryClient.invalidateQueries({ queryKey: ['dashboard', 'data'] });
      queryClient.invalidateQueries({ queryKey: ['contacts', 'list'] });
      setTimeout(() => nav('/contacts', { replace: true }), 600);
    } catch (e) { setToastMsg('Delete failed: ' + (e instanceof Error ? e.message : '')); }
  };

  const acts = [...extraActs, ...allActs].sort((a, b) => {
    const ad = a.dt || a.d || '';
    const bd = b.dt || b.d || '';
    return bd.localeCompare(ad);
  });

  return (
    <div style={{ display: 'flex', flexDirection: 'column', minHeight: 0, flex: 1 }}>
      {/* Hero — dark navy header with avatar + name + status pill */}
      <div style={{
        background: '#1a2029', padding: '28px 32px',
        borderBottom: '1px solid #354560',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 18, marginBottom: 24 }}>
          <Link to="/contacts" style={{
            color: 'rgba(255,255,255,.7)', textDecoration: 'none',
            display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12,
          }}>
            <Ic name="ChevronLeft" size={14} /> Contacts
          </Link>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 20 }}>
          <AV name={dispName} size={64} />
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 22, fontWeight: 600, color: '#fff', marginBottom: 4 }}>{dispName}</div>
            <div style={{ fontSize: 12, color: 'rgba(255,255,255,.6)' }}>{cEmail}</div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <QuickActions contact={c} onAction={onQuickAction} />
            {/* Edit + Delete on the hero too — common detail-page pattern */}
            <button className="aicon" style={{ background: 'rgba(255,255,255,.10)', color: 'rgba(255,255,255,.85)' }}
                    onClick={() => setEditOpen(true)}>
              <Ic name="Edit" size={13} />
            </button>
            <button className="aicon aicon-danger" style={{ background: 'rgba(255,255,255,.10)' }}
                    onClick={() => setDelOpen(true)}>
              <Ic name="Trash" size={13} />
            </button>
          </div>
        </div>
        {/* Hero pill row — Status / Types / Source */}
        <div style={{ display: 'flex', gap: 12, marginTop: 20, flexWrap: 'wrap' }}>
          <HeroPill label="Status" dot={sColor(cStatus)} value={cStatus || '—'} />
          <HeroPill label="Types"  value={cTypes.length ? cTypes.join(', ') : '—'} />
          <HeroPill label="Source" value={cSource || '—'} />
        </div>
      </div>

      {/* Tab strip */}
      <div style={{
        display: 'flex', background: '#fff', borderBottom: '1px solid #e2e8f0',
        flexShrink: 0, overflowX: 'auto',
      }}>
        {DTABS.map((t) => {
          const active = tab === t.key;
          return (
            <div key={t.key} onClick={() => setTab(t.key)} style={{
              display: 'flex', alignItems: 'center', gap: 6,
              padding: '14px 18px', cursor: 'pointer',
              fontSize: 12, fontWeight: 600,
              color: active ? '#5a52e0' : TXTSUB,
              borderBottom: active ? '2px solid #5a52e0' : '2px solid transparent',
              marginBottom: -1,
              textTransform: 'uppercase', letterSpacing: '.4px',
              transition: 'color .12s, border-color .12s',
              whiteSpace: 'nowrap',
            }}
              onMouseEnter={(e) => { if (!active) e.currentTarget.style.color = TXTNAME; }}
              onMouseLeave={(e) => { if (!active) e.currentTarget.style.color = TXTSUB; }}>
              <Ic name={t.icon} size={14} />
              <span>{t.label}</span>
            </div>
          );
        })}
      </div>

      {/* Tab body */}
      <div style={{ flex: 1, overflow: 'auto', padding: 24 }}>
        {tab === 'contact' && (
          <div style={{ maxWidth: 720, display: 'flex', flexDirection: 'column', gap: 6 }}>
            <EditableField label="NAME"     value={c.name}     onSave={(v) => saveField('name', v)} />
            <EditableField label="EMAIL"    value={cEmail}     onSave={(v) => saveField('email', v)} />
            <EditableField label="PHONE 1"  value={cPhone1}    onSave={(v) => saveField('phone1', v)} adornment={cPhone1 ? <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}><PhI type={cPhone1Type} /></span> : null} />
            <EditableField label="PHONE 2"  value={cPhone2}    onSave={(v) => saveField('phone2', v)} adornment={cPhone2 ? <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}><PhI type={cPhone2Type} /></span> : null} />
            <EditableField label="COMPANY"  value={cCompany}   onSave={(v) => saveField('company', v)} />
            <EditableField label="TITLE"    value={cTitle}     onSave={(v) => saveField('title', v)} />
            <EditableField label="BIRTHDAY" value={cBirthday}  onSave={(v) => saveField('birthday', v)} />
            <EditableField label="ADDRESS"  value={cAddress}   onSave={(v) => saveField('address', v)} />
            <EditableField label="CITY"     value={cCity}      onSave={(v) => saveField('city', v)} />
            <EditableField label="STATE"    value={cState}     onSave={(v) => saveField('state', v)} />
            <EditableField label="ZIP"      value={cZip}       onSave={(v) => saveField('zip', v)} />
            <EditableField label="COUNTRY"  value={cCountry}   onSave={(v) => saveField('country', v)} />
          </div>
        )}

        {tab === 'activity' && (
          <div>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
              <span style={{ fontSize: 13, fontWeight: 600, color: TXTNAME }}>{acts.length} {acts.length === 1 ? 'activity' : 'activities'}</span>
              <QuickActions contact={c} onAction={onQuickAction} />
            </div>
            {acts.length === 0
              ? <div style={{ padding: 24, color: TXTSUB, fontSize: 12, textAlign: 'center', border: '1px dashed #e2e8f0', borderRadius: 8 }}>No activity yet. Use the lightning button to log the first one.</div>
              : (
                <div style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: 8, overflow: 'hidden' }}>
                  {acts.map((a, i) => (
                    <div key={a.id} style={{
                      display: 'flex', alignItems: 'flex-start', gap: 12,
                      padding: '12px 16px',
                      borderTop: i > 0 ? '1px solid #e8eaef' : 'none',
                    }}>
                      <div style={{
                        width: 32, height: 32, borderRadius: '50%',
                        background: '#eef0ff', color: '#5a52e0',
                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                        flexShrink: 0,
                      }}>
                        <ActIc type={a.t} size={15} />
                      </div>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontSize: 12, color: TXTNAME, fontWeight: 600, marginBottom: 2 }}>
                          {a.t}{a.sub ? <span style={{ color: TXTSUB, fontWeight: 400, marginLeft: 6 }}>· {a.sub}</span> : null}
                          {a.subject ? <span style={{ color: TXT, fontWeight: 400, marginLeft: 8 }}>— {a.subject}</span> : null}
                        </div>
                        {a.m && <div style={{ fontSize: 12, color: TXTSUB, marginBottom: 4 }}>{a.m}</div>}
                        {a.l && <div style={{ fontSize: 11, color: TXTSUB, marginBottom: 4 }}>📍 {a.l}</div>}
                        <div style={{ fontSize: 10, color: TXTSUB }}>{fmtD(a.d)}</div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
          </div>
        )}

        {tab === 'notes' && (
          <NotesTab
            value={(c as { notes?: string }).notes || ''}
            onSave={(v) => saveField('notes', v)}
          />
        )}

        {tab === 'tasks' && (
          <TasksTab
            tasks={acts.filter((a) => a.t === 'Task')}
            onComplete={async (a) => {
              try { await vApi.updateActivity(a.id, { sub: 'Completed', status: 'completed' }); refresh(); setToastMsg('Task completed'); }
              catch (e) { setToastMsg('Update failed: ' + (e instanceof Error ? e.message : '')); }
            }}
          />
        )}

        {tab === 'tags' && (
          <TagsTab
            tags={(c as { tags?: string[] }).tags || []}
            allTags={Array.from(new Set([
              ...(((c as { tags?: string[] }).tags) || []),
            ])).sort()}
            contactId={c.id}
            onUpdate={async (id, t) => {
              setOverlay((p) => ({ ...p, tags: t } as Partial<ContactRow>));
              setToastMsg('Tags saved');
              try { await vApi.updateContact(id, { tags: t }); refresh(); }
              catch (e) { setToastMsg('Tags save failed: ' + (e instanceof Error ? e.message : '')); }
            }}
          />
        )}

        {tab !== 'contact' && tab !== 'activity' && tab !== 'notes' && tab !== 'tags' && tab !== 'tasks' && (
          <div style={{
            padding: 40, textAlign: 'center', color: TXTSUB,
            border: '1px dashed #e2e8f0', borderRadius: 8, fontSize: 13,
          }}>
            <div style={{ marginBottom: 6, color: TXTNAME, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '.5px' }}>
              {DTABS.find((t) => t.key === tab)?.label}
            </div>
            <div>This tab ports next. For full functionality use the original app at port 8000.</div>
          </div>
        )}
      </div>

      {/* Modals */}
      {actModal && (
        <ActivityModal
          contact={c as { id: string; name: string }}
          action={actModal.action}
          onClose={() => setActModal(null)}
          onLog={handleActivitySaved}
        />
      )}
      {emailOpen && (
        <EmailComposer
          contact={c as { id: string; name: string; email?: string }}
          onClose={() => setEmailOpen(false)}
          onLog={async (rec: EmailActivityRecord) => {
            setExtraActs((p) => [rec as unknown as ActivityRow, ...p]);
            setToastMsg('Email sent — logged');
            try {
              await vApi.createActivity(rec as unknown as ActivityRow);
              setExtraActs((p) => p.filter((a) => a.id !== rec.id));
              refresh();
            } catch (e) { setToastMsg('Email save failed: ' + (e instanceof Error ? e.message : '')); }
          }}
        />
      )}
      {editOpen && (
        <ContactForm
          contact={c}
          onClose={() => setEditOpen(false)}
          onSave={async (r: ContactFormResult) => {
            if (r.action === 'update' && c) {
              setOverlay((p) => ({ ...p, ...r.person, status: r.status, types: r.types, source: r.source } as Partial<ContactRow>));
              setToastMsg('Contact saved');
              setEditOpen(false);
              try {
                await vApi.updateContact(c.id, {
                  ...r.person, status: r.status, types: r.types, source: r.source, displayAs: r.displayAs,
                });
                refresh();
              } catch (e) { setToastMsg('Save failed: ' + (e instanceof Error ? e.message : '')); }
            } else {
              setEditOpen(false);
            }
          }}
        />
      )}
      <ConfirmModal
        open={delOpen}
        title="Delete Contact"
        iconName="Users"
        itemName={dispName}
        message="This will remove the contact and all their activity history."
        destructive
        onClose={() => setDelOpen(false)}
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

// ── Hero pill — small label-above + value row used in the hero ─
function HeroPill({ label, dot, value }: { label: string; dot?: string; value: string }) {
  return (
    <div style={{ position: 'relative' }}>
      <div style={{
        fontSize: 9, fontWeight: 600, color: 'rgba(255,255,255,.45)',
        textTransform: 'uppercase', letterSpacing: '.4px',
        marginBottom: 4, paddingLeft: 10,
      }}>{label}</div>
      <div style={{
        display: 'flex', alignItems: 'center', gap: 6,
        background: '#1a2029', border: '1px solid #354560',
        borderRadius: 6, padding: '8px 12px', minWidth: 140,
      }}>
        {dot && <span style={{ width: 9, height: 9, borderRadius: 1, background: dot, flexShrink: 0 }} />}
        <span style={{ fontSize: 11, fontWeight: 600, color: '#fff' }}>{value}</span>
      </div>
    </div>
  );
}

// ── Tasks tab ──────────────────────────────────────────────
// Filters the contact's activities to type=Task and shows each as
// a row with the subject + due date + a checkmark button to mark
// complete. Completed tasks render greyed out with a strikethrough.
function TasksTab({ tasks, onComplete }: {
  tasks: ActivityRow[];
  onComplete: (a: ActivityRow) => void;
}) {
  const pending  = tasks.filter((t) => t.status !== 'completed' && t.status !== 'cancelled');
  const finished = tasks.filter((t) => t.status === 'completed' || t.status === 'cancelled');
  return (
    <div style={{ maxWidth: 720 }}>
      <div style={{
        fontSize: 11, fontWeight: 600, color: TXTSUB,
        textTransform: 'uppercase', letterSpacing: '.4px', marginBottom: 12,
      }}>{pending.length} Pending · {finished.length} Done</div>
      {tasks.length === 0 ? (
        <div style={{
          padding: 24, color: TXTSUB, fontSize: 12, textAlign: 'center',
          border: '1px dashed #e2e8f0', borderRadius: 8,
        }}>No tasks for this contact yet. Use the lightning button to log one.</div>
      ) : (
        <div style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: 8, overflow: 'hidden' }}>
          {[...pending, ...finished].map((a, i) => {
            const done = a.status === 'completed' || a.status === 'cancelled';
            return (
              <div key={a.id} style={{
                display: 'flex', alignItems: 'flex-start', gap: 12,
                padding: '12px 16px',
                borderTop: i > 0 ? '1px solid #e8eaef' : 'none',
                background: done ? '#fafbfc' : '#fff',
              }}>
                {/* Check-circle button */}
                <span
                  onClick={() => { if (!done) onComplete(a); }}
                  style={{
                    width: 18, height: 18, borderRadius: '50%',
                    border: '2px solid ' + (done ? '#22c55e' : '#cbd5e1'),
                    background: done ? '#22c55e' : '#fff',
                    display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
                    flexShrink: 0, marginTop: 2,
                    cursor: done ? 'default' : 'pointer',
                    transition: 'all .15s',
                  }}>
                  {done && (
                    <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                      <polyline points="20 6 9 17 4 12" />
                    </svg>
                  )}
                </span>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{
                    fontSize: 13, color: done ? TXTSUB : TXT, fontWeight: 600,
                    textDecoration: done ? 'line-through' : 'none',
                    marginBottom: 2,
                  }}>{a.subject || 'Untitled task'}</div>
                  {a.m && (
                    <div style={{ fontSize: 12, color: TXTSUB, marginBottom: 4, textDecoration: done ? 'line-through' : 'none' }}>{a.m}</div>
                  )}
                  <div style={{ fontSize: 10, color: TXTSUB }}>{fmtD(a.d)}</div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ── Notes tab ──────────────────────────────────────────────
// Single textarea bound to the contact's notes field. Saves on
// blur. Auto-resizes. Mirrors the minimal Notes editor from the
// original — full per-note threading + author timestamps + the
// rich-text editor are deferred.
function NotesTab({ value, onSave }: { value: string; onSave: (v: string) => void }) {
  const [draft, setDraft] = useState(value || '');
  useEffect(() => { setDraft(value || ''); }, [value]);
  return (
    <div style={{ maxWidth: 720 }}>
      <div style={{
        fontSize: 11, fontWeight: 600, color: TXTSUB,
        textTransform: 'uppercase', letterSpacing: '.4px', marginBottom: 8,
      }}>Contact Notes</div>
      <textarea
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={() => { if (draft !== value) onSave(draft); }}
        placeholder="Add notes about this contact…"
        style={{
          width: '100%', minHeight: 240,
          padding: '12px 14px', borderRadius: 6,
          border: '1px solid #d4d4e8', outline: 'none',
          fontSize: 13, lineHeight: 1.6, color: TXT,
          fontFamily: "'Open Sans',sans-serif", resize: 'vertical',
          background: '#fff',
        }}
      />
      <div style={{ fontSize: 11, color: TXTSUB, marginTop: 8, fontStyle: 'italic' }}>
        Saves automatically when you click away. Threaded notes with author + timestamps port next.
      </div>
    </div>
  );
}

// ── Tags tab ───────────────────────────────────────────────
// Lists the contact's currently-assigned tags as removable chips
// plus a TagIconBtn to add new ones. Identical persist path to
// the row-level TagIconBtn elsewhere.
function TagsTab({ tags, allTags, contactId, onUpdate }: {
  tags: string[]; allTags: string[]; contactId: string;
  onUpdate: (id: string, next: string[]) => void;
}) {
  const remove = (t: string) => onUpdate(contactId, tags.filter((x) => x !== t));
  return (
    <div style={{ maxWidth: 720 }}>
      <div style={{
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        marginBottom: 12,
      }}>
        <div style={{
          fontSize: 11, fontWeight: 600, color: TXTSUB,
          textTransform: 'uppercase', letterSpacing: '.4px',
        }}>{tags.length} {tags.length === 1 ? 'Tag' : 'Tags'}</div>
        <TagIconBtn
          contact={{ id: contactId, tags }}
          allTags={allTags}
          onUpdate={onUpdate}
        />
      </div>
      {tags.length === 0 ? (
        <div style={{
          padding: 24, color: TXTSUB, fontSize: 12, textAlign: 'center',
          border: '1px dashed #e2e8f0', borderRadius: 8,
        }}>No tags yet. Use the tag button on the right to add some.</div>
      ) : (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          {tags.map((t) => (
            <span key={t} style={{
              display: 'inline-flex', alignItems: 'center', gap: 6,
              padding: '6px 12px', background: '#eef0ff', color: '#5a52e0',
              borderRadius: 14, fontSize: 12, fontWeight: 600,
              border: '1px solid #c7d2fe',
            }}>
              {t}
              <span
                onClick={() => remove(t)}
                style={{
                  display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
                  width: 16, height: 16, borderRadius: '50%',
                  background: 'transparent', cursor: 'pointer',
                  color: '#5a52e0', transition: 'background .15s',
                }}
                onMouseEnter={(e) => { e.currentTarget.style.background = '#5a52e0'; e.currentTarget.style.color = '#fff'; }}
                onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = '#5a52e0'; }}
              >
                <svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round">
                  <line x1="18" y1="6" x2="6" y2="18" />
                  <line x1="6" y1="6" x2="18" y2="18" />
                </svg>
              </span>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

// ── Inline-editable field row ──────────────────────────────
// Click the value to start editing, commit on Enter or blur,
// Escape cancels. Mirrors the original detail-page's DpTextField
// but simpler (no autoWidth / no commitRef bridge). Same .dp-frow
// / .dp-flbl / .dp-fval CSS classes from global.css so the visual
// is identical to the read-only port.
function EditableField({ label, value, adornment, onSave }: {
  label: string;
  value?: string;
  adornment?: React.ReactNode;
  onSave: (next: string) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value || '');
  // Keep draft synced when value changes externally (e.g. after a refresh).
  useEffect(() => { if (!editing) setDraft(value || ''); }, [value, editing]);
  const commit = () => {
    if (draft !== (value || '')) onSave(draft);
    setEditing(false);
  };
  const cancel = () => { setDraft(value || ''); setEditing(false); };
  return (
    <div className="dp-frow" style={{ display: 'flex', alignItems: 'center', borderBottom: '1px solid #e8eaef', padding: '10px 0' }}>
      <div className="dp-flbl" style={{ width: 120, fontSize: 10, fontWeight: 600, color: TXTSUB, textTransform: 'uppercase', letterSpacing: '.4px', flexShrink: 0 }}>{label}</div>
      <div className="dp-fval" style={{ flex: 1, fontSize: 13, color: value ? TXT : '#cbd5e1', display: 'flex', alignItems: 'center', gap: 8, cursor: 'text' }}
           onClick={() => { if (!editing) setEditing(true); }}>
        {adornment}
        {editing ? (
          <input
            value={draft}
            autoFocus
            onChange={(e) => setDraft(e.target.value)}
            onBlur={commit}
            onKeyDown={(e) => {
              if (e.key === 'Enter') commit();
              else if (e.key === 'Escape') cancel();
            }}
            style={{
              flex: 1, border: 'none', outline: 'none',
              background: 'transparent', fontSize: 13, color: TXT,
              padding: 0, fontFamily: "'Open Sans',sans-serif",
            }}
          />
        ) : (
          <span style={{ flex: 1 }}>{value || '—'}</span>
        )}
      </div>
    </div>
  );
}
