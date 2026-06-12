"use client";
// PhI — phone-type icon. mobile = outline cellphone, office (default) = filled
// tilted handset. The glyphs now live in Ic (Mobile / PhoneSolid) so there's a
// single icon source; this stays as a thin typed wrapper so existing call-sites
// keep using <PhI type={...} /> unchanged. Both render the muted #b0b8c4 used
// for utility icons.
import { Ic } from './Ic';

export default function PhI({ type }: { type?: string }) {
  return type === 'mobile'
    ? <Ic name="Mobile" size={13} style={{ color: '#b0b8c4' }} />
    : <Ic name="PhoneSolid" size={13} style={{ color: '#b0b8c4', transform: 'rotate(15deg)' }} />;
}
