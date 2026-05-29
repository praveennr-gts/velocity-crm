// ContactForm — shape-correct port of crm/js/contact-form.jsx
// (~667 lines in the original; ~330 here).
//
// The original uses inline click-to-edit cells (CfTextField,
// CfDropField, CfMultiField) that mirror the detail page's visual
// language. Those are a separate ~300-line port. For now this form
// uses standard HTML inputs with consistent styling — same modal
// frame, same purple header, same field grid layout, same Save
// action shape.
//
// Save payload (matches the original's doSave):
//   {action: "create", person, status, types, source, displayAs}
//   {action: "update", contactId, personId, person, status, types, source, displayAs}
//
// Used by:
//  • Active Clients row Edit button (Dashboard)
//  • Contacts row Edit button + Add Contact button (Contacts page)
//  • Contact Detail hero Edit button
//  • New Leads "Create Contact" button
//
// What's DEFERRED:
//  • Click-to-edit inline cells (CfTextField with autoWidth, etc.)
//  • Multi-person editing (people[] sub-list, link-to-existing flow,
//    role picker, primary swap)
//  • Social URL detection (linkedin/instagram/facebook toggle)
//  • Manage Types/Tags/Sources footer dropdowns
//  • Discard-confirmation modal when closing with unsaved changes
//  • The "Move to Contact" / "Make Standalone" / "Delete Person"
//    advanced flows on the secondary-person edit path

import { useEffect, useState } from 'react';
import { Ic } from '../Ic';
import { StatusCell, MultiCell, SourceCell } from '../cells';
import { TXT, TXTSUB, STATUSES, TYPES } from '../../lib/constants';
import type { ContactRow } from '../dashboard/ScheduleSection';

export interface PersonData {
  name: string;
  email?: string;
  phone1?: string;
  phone1Type?: string;
  phone2?: string;
  phone2Type?: string;
  company?: string;
  title?: string;
  birthday?: string;
  address?: string;
  city?: string;
  state?: string;
  zip?: string;
  country?: string;
}

export type ContactFormResult =
  | { action: 'create'; person: PersonData; status: string; types: string[]; source: string; displayAs: string }
  | { action: 'update'; contactId: string; personId: string | null; person: PersonData; status: string; types: string[]; source: string; displayAs: string };

export interface ContactFormProps {
  contact?: ContactRow | null;
  prefillName?: string;
  prefillEmail?: string;
  prefillPhone?: string;
  prefillSource?: string;
  onSave: (r: ContactFormResult) => void;
  onClose: () => void;
}

const SOURCE_OPTIONS = [
  'Zillow', 'Referral', 'Website', 'LinkedIn',
  'Open House', 'Realtor.com', 'Social Media', 'Cold Call',
];

export default function ContactForm({
  contact, prefillName, prefillEmail, prefillPhone, prefillSource, onSave, onClose,
}: ContactFormProps) {
  const isEdit = !!contact;

  // Read initial values off the contact (when editing) or seed from
  // prefill props (when creating from a lead).
  const [name,       setName]       = useState((contact?.name) || prefillName  || '');
  const [email,      setEmail]      = useState((contact as { email?: string })?.email      || prefillEmail || '');
  const [phone1,     setPhone1]     = useState((contact as { phone1?: string })?.phone1     || prefillPhone || '');
  const [phone1Type, setPhone1Type] = useState((contact as { phone1Type?: string })?.phone1Type || 'mobile');
  const [phone2,     setPhone2]     = useState((contact as { phone2?: string })?.phone2     || '');
  const [phone2Type, setPhone2Type] = useState((contact as { phone2Type?: string })?.phone2Type || 'office');
  const [company,    setCompany]    = useState((contact as { company?: string })?.company    || '');
  const [title,      setTitle]      = useState((contact as { title?: string })?.title      || '');
  const [birthday,   setBirthday]   = useState((contact as { birthday?: string })?.birthday   || '');
  const [address,    setAddress]    = useState((contact as { address?: string })?.address    || '');
  const [city,       setCity]       = useState((contact as { city?: string })?.city       || '');
  const [stateVal,   setStateVal]   = useState((contact as { state?: string })?.state     || '');
  const [zip,        setZip]        = useState((contact as { zip?: string })?.zip        || '');
  const [country,    setCountry]    = useState((contact as { country?: string })?.country    || 'United States');
  const [status,     setStatus]     = useState((contact as { status?: string })?.status     || 'New');
  const [types,      setTypes]      = useState<string[]>(((contact as { types?: string[] })?.types) || []);
  const [source,     setSource]     = useState((contact as { source?: string })?.source     || prefillSource || '');
  const [nameErr,    setNameErr]    = useState(false);

  // ESC closes.
  useEffect(() => {
    const h = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } };
    document.addEventListener('keydown', h);
    return () => document.removeEventListener('keydown', h);
  }, [onClose]);

  const doSave = () => {
    if (!name.trim()) { setNameErr(true); setTimeout(() => setNameErr(false), 2500); return; }
    const person: PersonData = {
      name: name.trim(),
      email: email.trim(),
      phone1: phone1.trim(),
      phone1Type, phone2: phone2.trim(), phone2Type,
      company: company.trim(), title: title.trim(), birthday: birthday.trim(),
      address: address.trim(), city: city.trim(), state: stateVal.trim(), zip: zip.trim(), country: country.trim(),
    };
    if (isEdit && contact) {
      onSave({ action: 'update', contactId: contact.id, personId: null, person, status, types, source, displayAs: 'individual' });
    } else {
      onSave({ action: 'create', person, status, types, source, displayAs: 'individual' });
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
  const Section = ({ children }: { children: React.ReactNode }) => (
    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 14, marginBottom: 14 }}>{children}</div>
  );
  const Field = ({ label, children }: { label: string; children: React.ReactNode }) => (
    <div>
      <label style={L}>{label}</label>
      {children}
    </div>
  );

  const togglePhoneType = (which: 1 | 2) => {
    if (which === 1) setPhone1Type((t) => (t === 'mobile' ? 'office' : 'mobile'));
    else setPhone2Type((t) => (t === 'mobile' ? 'office' : 'mobile'));
  };

  return (
    <div style={{
      position: 'fixed', inset: 0, background: 'rgba(0,0,0,.4)',
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      zIndex: 1000, padding: 16,
    }} onClick={onClose}>
      <div style={{
        background: '#fff', borderRadius: 12, width: '100%', maxWidth: 920,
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
            <Ic name="Users" size={16} style={{ color: '#fff' }} />
            <span style={{ fontSize: 12, fontWeight: 700, color: '#fff', letterSpacing: '.3px', textTransform: 'uppercase' }}>
              {isEdit ? 'Edit Contact' : 'New Contact'}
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

        {/* Classification bar — Status / Type / Source */}
        <div style={{
          padding: '14px 20px', background: '#f9fafb',
          borderBottom: '1px solid #e8eaef',
          display: 'flex', gap: 14, alignItems: 'flex-end',
        }}>
          <div style={{ flex: 1 }}>
            <label style={L}>Status</label>
            <StatusCell value={status} options={STATUSES} onUpdate={setStatus} />
          </div>
          <div style={{ flex: 1 }}>
            <label style={L}>Type</label>
            <MultiCell values={types} options={[...TYPES]} onUpdate={setTypes} />
          </div>
          <div style={{ flex: 1 }}>
            <label style={L}>Source</label>
            <SourceCell value={source} options={SOURCE_OPTIONS} onUpdate={setSource} />
          </div>
        </div>

        {/* Body */}
        <div style={{ padding: 20, overflowY: 'auto' }}>
          <Section>
            <Field label="Name">
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Full name"
                style={{ ...I, borderColor: nameErr ? '#ef4444' : '#d4d4e8' }}
              />
            </Field>
            <Field label="Email">
              <input value={email} onChange={(e) => setEmail(e.target.value)} placeholder="email@example.com" type="email" style={I} />
            </Field>
            <Field label="Birthday">
              <input value={birthday} onChange={(e) => setBirthday(e.target.value)} placeholder="YYYY-MM-DD" type="date" style={I} />
            </Field>
          </Section>

          <Section>
            <Field label={'Phone 1 · ' + (phone1Type === 'mobile' ? 'Mobile' : 'Office')}>
              <div style={{ display: 'flex', gap: 6 }}>
                <input value={phone1} onChange={(e) => setPhone1(e.target.value)} placeholder="(555) 123-4567" style={{ ...I, flex: 1 }} />
                <button type="button" onClick={() => togglePhoneType(1)} style={{
                  padding: '0 10px', borderRadius: 6, border: '1px solid #d4d4e8',
                  background: '#fff', cursor: 'pointer', fontSize: 11, color: TXTSUB,
                  textTransform: 'uppercase', letterSpacing: '.3px',
                }}>{phone1Type === 'mobile' ? 'Mob' : 'Off'}</button>
              </div>
            </Field>
            <Field label={'Phone 2 · ' + (phone2Type === 'mobile' ? 'Mobile' : 'Office')}>
              <div style={{ display: 'flex', gap: 6 }}>
                <input value={phone2} onChange={(e) => setPhone2(e.target.value)} placeholder="(555) 987-6543" style={{ ...I, flex: 1 }} />
                <button type="button" onClick={() => togglePhoneType(2)} style={{
                  padding: '0 10px', borderRadius: 6, border: '1px solid #d4d4e8',
                  background: '#fff', cursor: 'pointer', fontSize: 11, color: TXTSUB,
                  textTransform: 'uppercase', letterSpacing: '.3px',
                }}>{phone2Type === 'mobile' ? 'Mob' : 'Off'}</button>
              </div>
            </Field>
            <Field label="Company / Title">
              <div style={{ display: 'flex', gap: 6 }}>
                <input value={company} onChange={(e) => setCompany(e.target.value)} placeholder="Company" style={{ ...I, flex: 1 }} />
                <input value={title}   onChange={(e) => setTitle(e.target.value)}   placeholder="Title"   style={{ ...I, flex: 1 }} />
              </div>
            </Field>
          </Section>

          <Section>
            <Field label="Address">
              <input value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Street address" style={I} />
            </Field>
            <Field label="City / State">
              <div style={{ display: 'flex', gap: 6 }}>
                <input value={city}     onChange={(e) => setCity(e.target.value)}     placeholder="City"  style={{ ...I, flex: 2 }} />
                <input value={stateVal} onChange={(e) => setStateVal(e.target.value)} placeholder="State" style={{ ...I, flex: 1 }} />
              </div>
            </Field>
            <Field label="ZIP / Country">
              <div style={{ display: 'flex', gap: 6 }}>
                <input value={zip}     onChange={(e) => setZip(e.target.value)}     placeholder="ZIP"     style={{ ...I, flex: 1 }} />
                <input value={country} onChange={(e) => setCountry(e.target.value)} placeholder="Country" style={{ ...I, flex: 2 }} />
              </div>
            </Field>
          </Section>

          {nameErr && (
            <div style={{ color: '#ef4444', fontSize: 12, marginTop: 4 }}>Name is required.</div>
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
          }}
            onMouseEnter={(e) => { e.currentTarget.style.background = '#5a52e0'; e.currentTarget.style.color = '#fff'; e.currentTarget.style.borderColor = '#5a52e0'; }}
            onMouseLeave={(e) => { e.currentTarget.style.background = '#fff'; e.currentTarget.style.color = TXT; e.currentTarget.style.borderColor = '#d5d9e2'; }}
          >Cancel</button>
          <button onClick={doSave} style={{
            height: 34, padding: '0 22px', borderRadius: 6,
            border: '1px solid #5a52e0', background: '#5a52e0',
            fontSize: 12, fontWeight: 700, color: '#fff',
            cursor: 'pointer', letterSpacing: '.4px', textTransform: 'uppercase', transition: 'all .15s',
          }}
            onMouseEnter={(e) => { e.currentTarget.style.background = '#4940c8'; e.currentTarget.style.borderColor = '#4940c8'; }}
            onMouseLeave={(e) => { e.currentTarget.style.background = '#5a52e0'; e.currentTarget.style.borderColor = '#5a52e0'; }}
          >{isEdit ? 'Save' : 'Create'}</button>
        </div>
      </div>
    </div>
  );
}
