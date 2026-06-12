// DealsTab — contact-detail Deals tab. Ported from the legacy
// crm/js/tabs/deals-tab.jsx rich layout:
//   • per-deal 4-column block: photo card (title/address overlay, edit +
//     delete) · Listing Details · Transaction · Representation sections,
//     plus an Attachments card under each deal
//   • DealModal — the big New Contact-style modal (indigo header, listing
//     search bar that autofills from LISTING_DATA, 3-column card grid:
//     Address / Listing Details / Property Photo / Transaction / Buyer /
//     Seller, centered Save footer)
// restyled to the app's tab conventions (20/28px toolbar, Events-style
// search, purple add button, full-height scrollable content).
//
// API mapping is the legacy one, unchanged: the deals API stores only
// title/value/stage/closeDate/notes, so the extra form fields are
// JSON-packed into `notes` (dealToApi / dealFromApi). Stage map:
// Active→Active, Pending→Under Contract, Sold→Closed Won,
// Cancelled/Withdrawn→Closed Lost.
//
// Parity-plus vs legacy: the edit pencil on the photo card opens the modal
// PRE-FILLED from the stored notes JSON — legacy defined an editDeal path
// but never wired a trigger for it.
import { useState, useMemo, useRef, useEffect, type CSSProperties } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Ic } from '../Ic';
import { TXTSUB } from '../../lib/constants';
// LISTING_DATA removed — listing search now uses vDotnetApi.getListings()
import { vDotnetApi, type ApiDeal } from '../../api/client';

// ── Form model + API mappers (ported verbatim from deals-tab.jsx) ─────
interface DealForm {
  buildingName: string; address: string; unit: string; city: string; state: string; zip: string; country: string;
  soldPrice: string; listedPrice: string; propertyType: string; beds: string; baths: string; sqft: string;
  soldDate: string; listedDate: string; type: string; status: string; totalCommission: string; myCommission: string;
  buyer: string; buyerBroker: string; buyerAgent: string; seller: string; sellerBroker: string; sellerAgent: string;
  photo: string | null;
}
const EMPTY_FORM: DealForm = {
  buildingName: '', address: '', unit: '', city: '', state: '', zip: '', country: '',
  soldPrice: '', listedPrice: '', propertyType: '', beds: '', baths: '', sqft: '',
  soldDate: '', listedDate: '', type: '', status: '', totalCommission: '', myCommission: '',
  buyer: '', buyerBroker: '', buyerAgent: '', seller: '', sellerBroker: '', sellerAgent: '',
  photo: null,
};

const STAGE_MAP: Record<string, string> = { Active: 'Active', Pending: 'Under Contract', Sold: 'Closed Won', Cancelled: 'Closed Lost', Withdrawn: 'Closed Lost' };

function dealToApi(form: DealForm, contactId: string | null) {
  const parsePrice = (s: string): number | null => parseFloat((s || '').replace(/[^0-9.]/g, '')) || null;
  const title = [form.buildingName, form.address, form.unit].filter(Boolean).join(', ') || 'New Deal';
  let closeDate: string | null = null;
  if (form.soldDate) {
    const m = form.soldDate.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{2,4})$/);
    if (m) { const yr = m[3].length === 2 ? '20' + m[3] : m[3]; closeDate = yr + '-' + m[1].padStart(2, '0') + '-' + m[2].padStart(2, '0'); }
  }
  const notesData: Record<string, unknown> = { ...form };
  delete notesData.photo;
  return { contactId: contactId || null, title, value: parsePrice(form.soldPrice), stage: STAGE_MAP[form.status] || 'Prospect', closeDate, notes: JSON.stringify(notesData) };
}

interface DealRow {
  id: string; title: string; value: number | null; stage: string; closeDate: string | null;
  address: string; img: number; docs: never[];
  form: DealForm; // parsed extra fields — feeds the edit modal prefill
  listing: Array<[string, string]>;
  transaction: Array<[string, string]>;
  representation: Array<[string, string]>;
}

function dealFromApi(d: ApiDeal): Omit<DealRow, 'img'> {
  let extra: Partial<DealForm> = {};
  try { extra = JSON.parse(d.notes || '{}') as Partial<DealForm>; } catch { /* legacy free-text notes */ }
  const x = (k: keyof DealForm): string => (extra[k] as string) || '';
  return {
    id: d.id, title: d.title, value: d.value, stage: d.stage, closeDate: d.closeDate,
    address: x('address'), docs: [],
    form: { ...EMPTY_FORM, ...extra, photo: null },
    listing: [
      ['Sold Price', d.value ? '$' + Number(d.value).toLocaleString() : '—'],
      ['Listed Price', x('listedPrice') || '—'],
      ['Property Type', x('propertyType') || '—'],
      ['Bedrooms', x('beds') || '—'],
      ['Bathrooms', x('baths') || '—'],
      ['Square Feet', x('sqft') || '—'],
    ],
    transaction: [
      ['Sold Date', x('soldDate') || '—'],
      ['Listed Date', x('listedDate') || '—'],
      ['Type', x('type') || '—'],
      ['Status', d.stage],
      ['Total Commission', x('totalCommission') || '—'],
      ['My Commission', x('myCommission') || '—'],
    ],
    representation: [
      ['Buyer', x('buyer') || '—'],
      ['Buyer Broker', x('buyerBroker') || '—'],
      ['Buyer Agent', x('buyerAgent') || '—'],
      ['Seller', x('seller') || '—'],
      ['Seller Broker', x('sellerBroker') || '—'],
      ['Seller Agent', x('sellerAgent') || '—'],
    ],
  };
}

// ── Shared card styles (legacy data.js CARD/CARD_HDR/CARD_TITLE/IBOX) ─
const CARD: CSSProperties = { background: '#fff', borderRadius: 9, border: '1px solid #e2e8f0', overflow: 'hidden' };
const CARD_HDR: CSSProperties = { padding: '9px 14px', background: '#eef1f6', borderBottom: '1px solid #e8eaef', display: 'flex', alignItems: 'center', gap: 7 };
const CARD_TITLE: CSSProperties = { fontSize: 10.5, fontWeight: 700, color: '#475569', textTransform: 'uppercase', letterSpacing: '.6px' };
const IBOX: CSSProperties = { width: 24, height: 24, borderRadius: 5, background: '#eef0ff', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 };

const DEAL_IMGS = [
  'https://images.pexels.com/photos/1396122/pexels-photo-1396122.jpeg?auto=compress&cs=tinysrgb&w=480&h=360&fit=crop',
  'https://images.pexels.com/photos/323780/pexels-photo-323780.jpeg?auto=compress&cs=tinysrgb&w=480&h=360&fit=crop',
  'https://images.pexels.com/photos/1571460/pexels-photo-1571460.jpeg?auto=compress&cs=tinysrgb&w=480&h=360&fit=crop',
];

// ── Add / Edit Deal modal (legacy DealModal, + edit prefill) ──────────
function DealModal({ existing, onClose, onSave }: { existing?: DealForm | null; onClose: () => void; onSave: (form: DealForm) => void }) {
  const BC = '#5a52e0';
  const HC = '#94a3b8';
  const W = '#fff', A = '#f9fafb';
  const CARD_WRAP_M: CSSProperties = { background: '#fff', borderRadius: 10, border: '1px solid #d5d9e2', overflow: 'visible', boxShadow: '0 1px 3px rgba(0,0,0,.04)' };
  const HDR_BAR_M: CSSProperties = { display: 'flex', alignItems: 'center', padding: '6px 16px', background: '#eef1f6', minHeight: 42, boxSizing: 'border-box', borderBottom: '1px solid #d5d9e2', borderRadius: '9px 9px 0 0', gap: 6 };
  const HDR_LBL_M: CSSProperties = { fontSize: 11, fontWeight: 600, color: HC, textTransform: 'uppercase', letterSpacing: '.5px' };
  const RW_M = (bg: string, last?: boolean): CSSProperties => ({ background: bg, padding: '0 16px', display: 'flex', alignItems: 'center', minHeight: 42, borderBottom: last ? 'none' : '1px solid #e5e7eb', borderRadius: last ? '0 0 9px 9px' : '0', position: 'relative' });
  const LBL_M: CSSProperties = { fontSize: 10, fontWeight: 600, color: HC, textTransform: 'uppercase', letterSpacing: '.4px', width: 110, flexShrink: 0 };
  const fieldInput: CSSProperties = { flex: 1, minWidth: 0, border: 'none', outline: 'none', background: 'transparent', fontSize: 13, color: '#64748b', fontFamily: "'Open Sans',sans-serif", padding: 0 };

  const [form, setForm] = useState<DealForm>(existing ? { ...existing } : { ...EMPTY_FORM });
  const onF = (k: keyof DealForm) => (v: string) => setForm((p) => ({ ...p, [k]: v }));
  const fileRef = useRef<HTMLInputElement | null>(null);
  const onFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files && e.target.files[0];
    if (!f) return;
    const r = new FileReader();
    r.onload = () => setForm((p) => ({ ...p, photo: r.result as string }));
    r.readAsDataURL(f);
    e.target.value = '';
  };

  const Row = ({ label, value, onChange, placeholder, bg, last, children }: { label: string; value?: string; onChange?: (v: string) => void; placeholder?: string; bg: string; last?: boolean; children?: React.ReactNode }) => (
    <div style={RW_M(bg, last)}>
      <span style={LBL_M}>{label}</span>
      {children ? children : <input value={value} onChange={(e) => onChange && onChange(e.target.value)} placeholder={placeholder || ''} style={fieldInput} />}
    </div>
  );

  // Inline row-style select — looks like an input row, reveals a dropdown on click.
  const RowSelect = ({ value, onPick, opts, placeholder }: { value: string; onPick: (v: string) => void; opts: string[]; placeholder?: string }) => {
    const [open, setOpen] = useState(false);
    const ref = useRef<HTMLDivElement | null>(null);
    useEffect(() => { const h = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); }; document.addEventListener('mousedown', h); return () => document.removeEventListener('mousedown', h); }, []);
    return (
      <div ref={ref} style={{ flex: 1, minWidth: 0, position: 'relative' }}>
        <div onClick={() => setOpen((v) => !v)} style={{ display: 'flex', alignItems: 'center', cursor: 'pointer', fontSize: 13, color: value ? '#64748b' : '#b0b8c4' }}>
          <span style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{value || placeholder || 'Select'}</span>
          <Ic name="ChevronDown" size={11} style={{ color: '#94a3b8', flexShrink: 0, marginLeft: 4, transform: open ? 'rotate(180deg)' : 'none', transition: 'transform .15s' }} />
        </div>
        {open && (
          <div style={{ position: 'absolute', top: 'calc(100% + 6px)', left: -12, right: -12, background: '#fff', border: '1px solid #d4d4e8', borderRadius: 6, boxShadow: '0 8px 24px rgba(0,0,0,.12)', zIndex: 15, overflow: 'hidden' }}>
            {opts.map((o) => <div key={o} onClick={() => { onPick(o); setOpen(false); }} style={{ padding: '9px 12px', fontSize: 12.5, color: '#64748b', cursor: 'pointer', borderBottom: '1px solid #f1f5f9' }} onMouseEnter={(e) => { e.currentTarget.style.background = '#f5f3ff'; }} onMouseLeave={(e) => { e.currentTarget.style.background = '#fff'; }}>{o}</div>)}
          </div>
        )}
      </div>
    );
  };

  // ── Listing search — uses vDotnetApi.getListings() (real ES data) ──
  const [lq, setLq] = useState('');
  const [lqFoc, setLqFoc] = useState(false);
  const [lqSuggestions, setLqSuggestions] = useState<any[]>([]);
  const lqRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => { const h = (e: MouseEvent) => { if (lqRef.current && !lqRef.current.contains(e.target as Node)) setLqFoc(false); }; document.addEventListener('mousedown', h); return () => document.removeEventListener('mousedown', h); }, []);

  // Debounced fetch from real listings API
  useEffect(() => {
    const q = lq.trim();
    if (!q) { setLqSuggestions([]); return; }
    const t = setTimeout(async () => {
      try {
        const res = await vDotnetApi.getListings({ keyword: q, from: 0, to: 6 }) as any;
        setLqSuggestions(res?.data?.listings ?? []);
      } catch { setLqSuggestions([]); }
    }, 300);
    return () => clearTimeout(t);
  }, [lq]);

  const pickListing = (l: any) => {
    setForm((p) => ({
      ...p,
      address: l.address || l.addressDisplay || p.address,
      city: l.addrCity || p.city,
      state: l.addrStateAbbr || p.state,
      zip: l.addrZip || l.zipCode || p.zip,
      listedPrice: l.price || p.listedPrice,
      propertyType: l.decodePropertyType || p.propertyType,
      beds: l.bedroom != null ? String(l.bedroom) : p.beds,
      baths: l.bathsFull != null ? String(l.bathsFull) : p.baths,
      sqft: l.sqFeetInteriorDisplay || p.sqft,
    }));
    setLq(''); setLqFoc(false); setLqSuggestions([]);
  };
  // Alias for template compatibility
  const suggestions = lqSuggestions;

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,.4)', display: 'flex', alignItems: 'flex-start', justifyContent: 'center', zIndex: 1000, padding: 24, paddingTop: 'max(24px, calc(50vh - 360px))' }} onClick={onClose}>
      <div style={{ background: '#fff', borderRadius: 12, width: '100%', maxWidth: 1120, boxShadow: '0 20px 60px rgba(0,0,0,.2)', overflow: 'hidden', display: 'flex', flexDirection: 'column', maxHeight: 'calc(100vh - 32px)' }} onClick={(e) => e.stopPropagation()}>

        {/* Header */}
        <div style={{ background: BC, padding: '16px 18px', display: 'flex', alignItems: 'center', flexShrink: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Ic name="Handshake" size={16} style={{ color: '#fff' }} />
            <span style={{ fontSize: 12, fontWeight: 700, color: '#fff', letterSpacing: '.3px', textTransform: 'uppercase' }}>{existing ? 'Edit Deal' : 'New Deal'}</span>
          </div>
          <div style={{ marginLeft: 'auto', cursor: 'pointer', color: 'rgba(255,255,255,.85)', display: 'flex', borderRadius: 4, padding: 2, transition: 'all .15s' }} onClick={onClose}
            onMouseEnter={(e) => { e.currentTarget.style.color = '#fff'; e.currentTarget.style.background = 'rgba(255,255,255,.15)'; }}
            onMouseLeave={(e) => { e.currentTarget.style.color = 'rgba(255,255,255,.85)'; e.currentTarget.style.background = ''; }}>
            <Ic name="X" size={15} />
          </div>
        </div>

        {/* Classification bar — listing search */}
        <div style={{ background: '#eef1f6', borderBottom: '1px solid #dde1e8', padding: '12px 24px', flexShrink: 0 }}>
          <div ref={lqRef} style={{ position: 'relative', flex: 1, minWidth: 0 }}>
            <Ic name="Search" size={13} style={{ position: 'absolute', left: 11, top: '50%', transform: 'translateY(-50%)', color: '#94a3b8', pointerEvents: 'none' }} />
            <input value={lq} onChange={(e) => setLq(e.target.value)} onFocus={() => setLqFoc(true)} placeholder="Add Listing to Deal"
              style={{ width: '100%', height: 34, boxSizing: 'border-box', padding: '0 12px 0 32px', borderRadius: 6, border: '1px solid #d5d9e2', fontSize: 12, fontWeight: 500, outline: 'none', color: '#475569', background: '#fff', fontFamily: "'Open Sans',sans-serif" }} />
            {lqFoc && suggestions.length > 0 && (
              <div style={{ position: 'absolute', top: 'calc(100% + 4px)', left: 0, right: 0, background: '#fff', border: '1px solid #d4d4e8', borderRadius: 6, boxShadow: '0 8px 24px rgba(0,0,0,.12)', zIndex: 20, maxHeight: 280, overflow: 'auto' }}>
                {suggestions.map((l, idx) => (
                  <div key={l.id} onClick={() => pickListing(l)} style={{ padding: '10px 14px', cursor: 'pointer', borderTop: idx ? '1px solid #f1f5f9' : 'none' }} onMouseEnter={(e) => { e.currentTarget.style.background = '#f5f3ff'; }} onMouseLeave={(e) => { e.currentTarget.style.background = '#fff'; }}>
                    <div style={{ fontSize: 13, fontWeight: 600, color: '#334155' }}>{l.address || l.addressDisplay}</div>
                    <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 2 }}>{[l.addrCity, l.addrStateAbbr].filter(Boolean).join(', ')} · {l.price} · {l.bedroom != null ? l.bedroom + ' bd' : ''} · {l.bathsFull != null ? l.bathsFull + ' ba' : ''}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Body — 3-column card grid */}
        <div style={{ padding: '24px 24px 0', overflowY: 'auto', flex: 1, minHeight: 0, background: '#fff' }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 24, paddingBottom: 24 }}>

            {/* Address */}
            <div style={CARD_WRAP_M}>
              <div style={HDR_BAR_M}><Ic name="MapPin" size={13} style={{ color: HC }} /><span style={HDR_LBL_M}>Address</span></div>
              <Row label="Building Name" value={form.buildingName} onChange={onF('buildingName')} placeholder="Building Name" bg={W} />
              <Row label="* Address" value={form.address} onChange={onF('address')} placeholder="Street" bg={A} />
              <Row label="Unit" value={form.unit} onChange={onF('unit')} placeholder="Unit" bg={W} />
              <Row label="* City" value={form.city} onChange={onF('city')} placeholder="City" bg={A} />
              <Row label="* State" value={form.state} onChange={onF('state')} placeholder="State" bg={W} />
              <Row label="* Zip Code" value={form.zip} onChange={onF('zip')} placeholder="Zip Code" bg={A} last />
            </div>

            {/* Listing Details */}
            <div style={CARD_WRAP_M}>
              <div style={HDR_BAR_M}><Ic name="Home" size={13} style={{ color: HC }} /><span style={HDR_LBL_M}>Listing Details</span></div>
              <Row label="Sold Price" value={form.soldPrice} onChange={onF('soldPrice')} placeholder="$0" bg={W} />
              <Row label="Listed Price" value={form.listedPrice} onChange={onF('listedPrice')} placeholder="$0" bg={A} />
              <Row label="Property" bg={W}>
                <RowSelect value={form.propertyType} onPick={onF('propertyType')} opts={['Single Family', 'Condominium', 'Townhouse', 'Multi-Family', 'Land', 'Commercial']} placeholder="Select" />
              </Row>
              <Row label="Bedrooms" value={form.beds} onChange={onF('beds')} placeholder="0" bg={A} />
              <Row label="Bathrooms" value={form.baths} onChange={onF('baths')} placeholder="0" bg={W} />
              <Row label="Square Feet" value={form.sqft} onChange={onF('sqft')} placeholder="0" bg={A} last />
            </div>

            {/* Property Photo */}
            <div style={{ ...CARD_WRAP_M, display: 'flex', flexDirection: 'column' }}>
              <div style={HDR_BAR_M}><Ic name="Image" size={13} style={{ color: HC }} /><span style={HDR_LBL_M}>Property Photo</span></div>
              <input ref={fileRef} type="file" accept="image/*" style={{ display: 'none' }} onChange={onFile} />
              <div onClick={() => fileRef.current && fileRef.current.click()} style={{ borderRadius: '0 0 9px 9px', flex: 1, minHeight: 120, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', background: form.photo ? 'transparent' : '#f9fafb', overflow: 'hidden', position: 'relative' }}>
                {form.photo
                  ? <img src={form.photo} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover', position: 'absolute', inset: 0 }} />
                  : <>
                      <span style={{ fontSize: 11.5, color: '#94a3b8', marginBottom: 14, textAlign: 'center', padding: '0 16px' }}>Drag &amp; Drop or Click + to Load Image</span>
                      <div style={{ width: 36, height: 36, borderRadius: '50%', background: '#cbd5e1', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff' }}>
                        <Ic name="Plus" size={20} />
                      </div>
                    </>
                }
              </div>
            </div>

            {/* Transaction */}
            <div style={CARD_WRAP_M}>
              <div style={HDR_BAR_M}><Ic name="DollarSign" size={13} style={{ color: HC }} /><span style={HDR_LBL_M}>Transaction</span></div>
              <Row label="Sold Date" value={form.soldDate} onChange={onF('soldDate')} placeholder="MM/DD/YY" bg={W} />
              <Row label="Listed Date" value={form.listedDate} onChange={onF('listedDate')} placeholder="MM/DD/YY" bg={A} />
              <Row label="Type" bg={W}>
                <RowSelect value={form.type} onPick={onF('type')} opts={['Sale', 'Rental', 'Lease']} placeholder="Select" />
              </Row>
              <Row label="Status" bg={A}>
                <RowSelect value={form.status} onPick={onF('status')} opts={['Active', 'Pending', 'Sold', 'Cancelled', 'Withdrawn']} placeholder="Select" />
              </Row>
              <Row label="Total Comm." value={form.totalCommission} onChange={onF('totalCommission')} placeholder="$0" bg={W} />
              <Row label="My Comm." value={form.myCommission} onChange={onF('myCommission')} placeholder="$0" bg={A} last />
            </div>

            {/* Buyer */}
            <div style={CARD_WRAP_M}>
              <div style={HDR_BAR_M}><Ic name="User" size={13} style={{ color: HC }} /><span style={HDR_LBL_M}>Buyer</span></div>
              <Row label="Buyer" value={form.buyer} onChange={onF('buyer')} placeholder="Name" bg={W} />
              <Row label="Broker" value={form.buyerBroker} onChange={onF('buyerBroker')} placeholder="Brokerage" bg={A} />
              <Row label="Agent" value={form.buyerAgent} onChange={onF('buyerAgent')} placeholder="Agent" bg={W} last />
            </div>

            {/* Seller */}
            <div style={CARD_WRAP_M}>
              <div style={HDR_BAR_M}><Ic name="Users" size={13} style={{ color: HC }} /><span style={HDR_LBL_M}>Seller</span></div>
              <Row label="Seller" value={form.seller} onChange={onF('seller')} placeholder="Name" bg={W} />
              <Row label="Broker" value={form.sellerBroker} onChange={onF('sellerBroker')} placeholder="Brokerage" bg={A} />
              <Row label="Agent" value={form.sellerAgent} onChange={onF('sellerAgent')} placeholder="Agent" bg={W} last />
            </div>

          </div>
        </div>

        {/* Footer */}
        <div style={{ borderTop: '1px solid #d4d4e8', padding: '14px 24px', display: 'flex', justifyContent: 'center', background: '#e6e9f0', flexShrink: 0, borderRadius: '0 0 12px 12px' }}>
          <button onClick={() => { onSave(form); onClose(); }}
            style={{ height: 34, padding: '0 28px', fontSize: 11, fontWeight: 600, letterSpacing: '.04em', border: '1px solid #b0b8c4', borderRadius: 5, background: '#f8f9fb', color: '#a0a8b8', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', transition: 'all .15s', textTransform: 'uppercase' }}
            onMouseEnter={(e) => { e.currentTarget.style.background = BC; e.currentTarget.style.color = '#fff'; e.currentTarget.style.borderColor = BC; }}
            onMouseLeave={(e) => { e.currentTarget.style.background = '#f8f9fb'; e.currentTarget.style.color = '#a0a8b8'; e.currentTarget.style.borderColor = '#b0b8c4'; }}>
            Save
          </button>
        </div>
      </div>
    </div>
  );
}

// ── Deals tab ─────────────────────────────────────────────────────────
export default function DealsTab({ contactId, onToast }: { contactId: string; onToast: (msg: string) => void }) {
  const qc = useQueryClient();
  const { data: apiDeals = [], isLoading } = useQuery<ApiDeal[]>({
    queryKey: ['deals', contactId],
    queryFn: () => vDotnetApi.getDeals({ contactId, limit: 200 }),
    enabled: !!contactId,
  });
  const deals: DealRow[] = useMemo(() => apiDeals.map((d, i) => ({ ...dealFromApi(d), img: i % DEAL_IMGS.length })), [apiDeals]);

  const [search, setSearch] = useState('');
  const [showAdd, setShowAdd] = useState(false);
  const [editDeal, setEditDeal] = useState<DealRow | null>(null);

  const saveDeal = async (form: DealForm) => {
    try {
      if (editDeal) {
        await vDotnetApi.updateDeal(editDeal.id, dealToApi(form, contactId));
        onToast('Deal updated');
      } else {
        await vDotnetApi.createDeal(dealToApi(form, contactId));
        onToast('Deal added');
      }
      qc.invalidateQueries({ queryKey: ['deals', contactId] });
    } catch (e) { onToast('Save failed: ' + (e instanceof Error ? e.message : '')); }
    setEditDeal(null);
  };

  const delDeal = async (id: string) => {
    try {
      await vDotnetApi.deleteDeal(id);
      qc.invalidateQueries({ queryKey: ['deals', contactId] });
      onToast('Deal deleted');
    } catch (e) { onToast('Delete failed: ' + (e instanceof Error ? e.message : '')); }
  };

  const filtered = deals.filter((d) => !search || d.title.toLowerCase().includes(search.toLowerCase()) || (d.address || '').toLowerCase().includes(search.toLowerCase()));

  // Per-deal info sections (legacy Section component)
  const ROW: CSSProperties = { display: 'flex', alignItems: 'center', justifyContent: 'space-between', height: 44, padding: '0 16px 0 20px', borderBottom: '1px solid #f1f5f9' };
  const LBL: CSSProperties = { fontSize: 10, fontWeight: 600, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '.4px', whiteSpace: 'nowrap', flexShrink: 0, marginRight: 12 };
  const VAL: CSSProperties = { fontSize: 12.5, color: '#64748b', fontWeight: 600, textAlign: 'right', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' };
  const Section = ({ title, icon, rows }: { title: string; icon: string; rows: Array<[string, string]> }) => (
    <div style={{ ...CARD, display: 'flex', flexDirection: 'column' }}>
      <div style={CARD_HDR}>
        <div style={IBOX}><Ic name={icon} size={14} style={{ color: '#818cf8' }} /></div>
        <span style={CARD_TITLE}>{title}</span>
      </div>
      <div style={{ flex: 1, background: '#fff' }}>
        {rows.map(([label, value], i) => (
          <div key={i} style={{ ...ROW, borderBottom: i < rows.length - 1 ? (ROW.borderBottom as string) : 'none' }}>
            <span style={LBL}>{label}</span>
            <span style={VAL}>{value}</span>
          </div>
        ))}
      </div>
    </div>
  );

  const inputWrap: CSSProperties = { display: 'flex', alignItems: 'center', gap: 6, padding: '0 10px', borderRadius: 6, border: '1px solid #d4d4e8', background: '#fff', height: 30, boxSizing: 'border-box', width: 220 };

  return (
    <div style={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
      {/* Toolbar — matches the Tasks/Tags/Events tabs (20px/28px, 30px controls) */}
      <div style={{ padding: '20px 28px', display: 'flex', gap: 8, alignItems: 'center', flexShrink: 0 }}>
        <div style={inputWrap}>
          <Ic name="Search" size={13} style={{ color: '#94a3b8', flexShrink: 0 }} />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Deal Address"
            style={{ border: 'none', outline: 'none', background: 'transparent', fontSize: 12, color: '#1f2937', flex: 1, minWidth: 0, fontFamily: 'inherit' }} />
          {search && (
            <div onClick={() => setSearch('')} style={{ cursor: 'pointer', color: '#94a3b8', display: 'flex', alignItems: 'center', padding: 2 }}>
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" /></svg>
            </div>
          )}
        </div>
        <div style={{ flex: 1 }} />
        {/* New Deal — purple, consistent with the Add Task / Add Note buttons */}
        <button className="vbtn on vbtn-add" title="New Deal" onClick={() => { setEditDeal(null); setShowAdd(true); }} style={{ width: 30, height: 30 }}>
          <Ic name="Handshake" size={14} />
        </button>
      </div>

      {/* Content */}
      <div style={{ flex: 1, overflow: 'auto', minHeight: 0, padding: '0 28px 28px' }}>
        {isLoading && <div style={{ textAlign: 'center', padding: 60, color: TXTSUB, fontSize: 12 }}>Loading…</div>}

        {!isLoading && filtered.map((deal, di) => (
          <div key={deal.id} style={{ marginTop: di === 0 ? 0 : 16 }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4,minmax(0,1fr))', gap: 16, alignItems: 'stretch' }}>
              {/* Photo card */}
              <div style={{ ...CARD, position: 'relative', background: '#1e293b', minHeight: 200, overflow: 'hidden' }}>
                <img src={DEAL_IMGS[deal.img % DEAL_IMGS.length]} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover', position: 'absolute', inset: 0, display: 'block' }} />
                <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(180deg,rgba(0,0,0,.55) 0%,rgba(0,0,0,.08) 40%,rgba(0,0,0,.08) 60%,rgba(0,0,0,.55) 100%)' }} />
                <div style={{ position: 'absolute', top: 14, left: 14, right: 80 }}><span style={{ fontSize: 12, fontWeight: 700, color: '#fff', letterSpacing: '.5px', textTransform: 'uppercase' }}>{deal.title}</span></div>
                <div style={{ position: 'absolute', bottom: 14, left: 14, right: 14 }}><span style={{ fontSize: 11, color: 'rgba(255,255,255,.85)' }}>{deal.address}</span></div>
                <div style={{ position: 'absolute', top: 10, right: 10, display: 'flex', gap: 4 }}>
                  <div onClick={() => { setEditDeal(deal); setShowAdd(true); }} title="Edit"
                    style={{ width: 28, height: 28, borderRadius: 4, background: 'rgba(0,0,0,.4)', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', color: 'rgba(255,255,255,.7)', transition: 'all .15s' }}
                    onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(90,82,224,.85)'; e.currentTarget.style.color = '#fff'; }}
                    onMouseLeave={(e) => { e.currentTarget.style.background = 'rgba(0,0,0,.4)'; e.currentTarget.style.color = 'rgba(255,255,255,.7)'; }}>
                    <Ic name="Edit" size={12} />
                  </div>
                  <div onClick={() => delDeal(deal.id)} title="Delete"
                    style={{ width: 28, height: 28, borderRadius: 4, background: 'rgba(0,0,0,.4)', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', color: 'rgba(255,255,255,.7)', transition: 'all .15s' }}
                    onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(239,68,68,.8)'; e.currentTarget.style.color = '#fff'; }}
                    onMouseLeave={(e) => { e.currentTarget.style.background = 'rgba(0,0,0,.4)'; e.currentTarget.style.color = 'rgba(255,255,255,.7)'; }}>
                    <Ic name="Trash" size={12} />
                  </div>
                </div>
              </div>
              <Section title="Listing Details" icon="Home" rows={deal.listing} />
              <Section title="Transaction" icon="DollarSign" rows={deal.transaction} />
              <Section title="Representation" icon="Users" rows={deal.representation} />
            </div>
            {/* Attachments (legacy parity — upload affordance, docs land later) */}
            <div style={{ ...CARD, marginTop: 16 }}>
              <div style={{ padding: '14px 16px' }}>
                <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between' }}>
                  <label style={{ fontSize: 10, fontWeight: 700, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '.5px' }}>Attachments</label>
                  <span style={{ fontSize: 11, fontWeight: 500, color: '#94a3b8', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 4 }}
                    onMouseEnter={(e) => { e.currentTarget.style.color = '#5a52e0'; }} onMouseLeave={(e) => { e.currentTarget.style.color = '#94a3b8'; }}>
                    <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4" /><polyline points="17 8 12 3 7 8" /><line x1="12" y1="3" x2="12" y2="15" /></svg>
                    Upload
                  </span>
                </div>
              </div>
            </div>
          </div>
        ))}

        {!isLoading && filtered.length === 0 && <div style={{ textAlign: 'center', padding: 60, color: TXTSUB }}>No deals found</div>}
      </div>

      {(showAdd || editDeal) && (
        <DealModal
          existing={editDeal ? editDeal.form : null}
          onClose={() => { setShowAdd(false); setEditDeal(null); }}
          onSave={(form) => { saveDeal(form); setShowAdd(false); }}
        />
      )}
    </div>
  );
}
