"use client";
// Ic — ported verbatim from crm/js/icons.jsx. Same SVG path definitions
// byte-for-byte; only changes are TS types + ES export instead of
// global-scope window assignment. Components can `import { Ic } from
// '../components/Ic'` and use it identically to the original.
import type { CSSProperties, ReactElement } from 'react';

export type IcName =
  | 'Users' | 'UsersFilled' | 'Building' | 'DollarSign' | 'CheckSquare'
  | 'Search' | 'Plus' | 'X' | 'Edit' | 'Trash' | 'Sparkles' | 'ShieldCheck'
  | 'Stars' | 'Bolt' | 'Timer' | 'Database' | 'Mail' | 'Mobile' | 'Volume2'
  | 'VolumeX' | 'Calendar' | 'Activity' | 'Kanban' | 'Sort' | 'Import'
  | 'Info' | 'ExternalLink' | 'HelpCircle' | 'Sync' | 'ChevronDown'
  | 'ChevronLeft' | 'ChevronRight' | 'Signal' | 'Tag' | 'UserType' | 'Layers'
  | 'Globe' | 'List' | 'Grid' | 'Video' | 'Home' | 'Compass' | 'Print'
  | 'Send' | 'Phone' | 'ThumbsUp' | 'User' | 'Archive' | 'Handshake'
  | 'AlertTriangle' | 'MoreVertical' | 'LogOut' | 'Settings' | 'Square'
  | 'Eye' | 'Heart' | 'MessageCircle' | 'EyeOff' | 'Upload' | 'RotateCcw'
  | 'MinusCircle' | 'Ban' | 'TwoWay' | 'Link' | 'TabUser' | 'TabList'
  | 'TabSearch' | 'TabHome' | 'TabCalendar' | 'TabCheck' | 'TabGroup' | 'TabTag'
  | 'TabNote' | 'TabCampaign' | 'TabDeals' | 'Funnel' | 'Share2' | 'Copy'
  | 'Download' | 'Play' | 'Bookmark' | 'CheckCircle' | 'Share2Solid' | 'SearchLine'
  | 'Star' | 'Check' | 'PhoneSolid' | 'MessageSquare'
  | 'MapPin' | 'Image';

export function Ic({ name, size, style: s2, strokeWidth, className }: { name: IcName | string; size?: number; style?: CSSProperties; strokeWidth?: number; className?: string }): ReactElement | null {
  const sz = size || 15;
  const base: CSSProperties = { width: sz, height: sz, flexShrink: 0, ...s2 };
  const p = { className, style: base, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: String(strokeWidth ?? 2), strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  const ic = 'var(--icon-indigo)';
  const icS: CSSProperties = { ...base, color: ic, ...s2 };
  const I: Record<string, ReactElement> = {
    Users:<svg {...p}><path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 00-3-3.87"/><path d="M16 3.13a4 4 0 010 7.75"/></svg>,
    UsersFilled:<svg style={base} viewBox="0 0 24 24" fill="currentColor" stroke="none"><path d="M16 11c1.66 0 3-1.34 3-3s-1.34-3-3-3-3 1.34-3 3 1.34 3 3 3zm-8 0c1.66 0 3-1.34 3-3S9.66 5 8 5 5 6.34 5 8s1.34 3 3 3zm0 2c-2.33 0-7 1.17-7 3.5V19h14v-2.5c0-2.33-4.67-3.5-7-3.5zm8 0c-.29 0-.62.02-.97.05 1.16.84 1.97 1.97 1.97 3.45V19h6v-2.5c0-2.33-4.67-3.5-7-3.5z"/></svg>,
    Building:<svg {...p}><rect x="4" y="2" width="16" height="20" rx="2"/><path d="M9 22v-4h6v4"/></svg>,
    MapPin:<svg {...p}><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0118 0z"/><circle cx="12" cy="10" r="3"/></svg>,
    Image:<svg {...p}><rect x="3" y="3" width="18" height="18" rx="2" ry="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg>,
    DollarSign:<svg {...p}><line x1="12" y1="1" x2="12" y2="23"/><path d="M17 5H9.5a3.5 3.5 0 000 7h5a3.5 3.5 0 010 7H6"/></svg>,
    CheckSquare:<svg {...p}><polyline points="9 11 12 14 22 4"/><path d="M21 12v7a2 2 0 01-2 2H5a2 2 0 01-2-2V5a2 2 0 012-2h11"/></svg>,
    Search:<svg {...p} style={icS}><circle cx="10.5" cy="10.5" r="7"/><line x1="21" y1="21" x2="15.5" y2="15.5"/></svg>,
    Plus:<svg {...p}><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>,
    X:<svg {...p}><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>,
    Edit:<svg {...p}><path d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7"/><path d="M18.5 2.5a2.12 2.12 0 013 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>,
    Trash:<svg {...p}><path d="M4 7h16M10 11v6M14 11v6M5 7l1 12a2 2 0 002 2h8a2 2 0 002-2l1-12M9 7V4a1 1 0 011-1h4a1 1 0 011 1v3"/></svg>,
    Sparkles:<svg {...p}><path d="M12 3l1.9 5.8a2 2 0 001.3 1.3L21 12l-5.8 1.9a2 2 0 00-1.3 1.3L12 21l-1.9-5.8a2 2 0 00-1.3-1.3L3 12l5.8-1.9a2 2 0 001.3-1.3z"/></svg>,
    ShieldCheck:<svg {...p}><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><polyline points="9 12 11 14 15 10"/></svg>,
    Stars:<svg style={base} viewBox="0 0 24 24" fill="currentColor" stroke="none"><path d="M9 4L11.45 8.55L16 11L11.45 13.45L9 18L6.55 13.45L2 11L6.55 8.55Z"/><path d="M18 3L19.35 5.65L22 7L19.35 8.35L18 11L16.65 8.35L14 7L16.65 5.65Z"/><path d="M18.5 14L19.5 16L21.5 17L19.5 18L18.5 20L17.5 18L15.5 17L17.5 16Z"/></svg>,
    Star:<svg style={base} viewBox="0 0 24 24" fill="currentColor" stroke="none"><path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"/></svg>,
    Check:<svg {...p}><polyline points="20 6 9 17 4 12"/></svg>,
    Bolt:<svg {...p}><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>,
    Timer:<svg {...p}><circle cx="12" cy="13" r="10"/><path d="M12 7v6l3.5 2.2M9 2h6"/></svg>,
    Database:<svg {...p}><ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v6c0 1.66 3.58 3 8 3s8-1.34 8-3V5"/><path d="M4 11v6c0 1.66 3.58 3 8 3s8-1.34 8-3v-6"/></svg>,
    Mail:<svg {...p}><rect x="2" y="4" width="20" height="16" rx="2"/><polyline points="22,6 12,13 2,6"/></svg>,
    Mobile:<svg {...p} strokeWidth="1.8"><rect x="6" y="2" width="12" height="20" rx="2"/><line x1="10" y1="18" x2="14" y2="18"/></svg>,
    Volume2:<svg {...p}><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 010 7.07"/><path d="M19.07 4.93a10 10 0 010 14.14"/></svg>,
    VolumeX:<svg {...p}><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/></svg>,
    Calendar:<svg {...p}><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>,
    Activity:<svg {...p} strokeWidth="1.8"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>,
    Kanban:<svg {...p} strokeWidth="1.8"><rect x="2" y="3" width="6" height="14" rx="1"/><rect x="9" y="3" width="6" height="18" rx="1"/><rect x="16" y="3" width="6" height="10" rx="1"/></svg>,
    Sort:<svg {...p} strokeWidth="1.8"><path d="M3 6h18M3 12h12M3 18h6"/></svg>,
    Import:<svg {...p}><path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>,
    Info:<svg {...p}><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>,
    ExternalLink:<svg {...p}><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg>,
    HelpCircle:<svg {...p} strokeWidth="1.74"><circle cx="12" cy="12" r="11"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/><circle cx="12" cy="17" r="1.2" fill="currentColor" stroke="none"/></svg>,
    Sync:<svg {...p} strokeWidth="1.8"><path d="M21.5 2v6h-6"/><path d="M2.5 22v-6h6"/><path d="M2 11.5a10 10 0 0118.8-4.3L21.5 8"/><path d="M22 12.5a10 10 0 01-18.8 4.2L2.5 16"/></svg>,
    ChevronDown:<svg {...p}><polyline points="6 9 12 15 18 9"/></svg>,
    ChevronLeft:<svg {...p}><polyline points="15 18 9 12 15 6"/></svg>,
    ChevronRight:<svg {...p}><polyline points="9 18 15 12 9 6"/></svg>,
    Signal:<svg {...p} strokeWidth="2.5"><line x1="4" y1="20" x2="4" y2="16"/><line x1="9" y1="20" x2="9" y2="12"/><line x1="14" y1="20" x2="14" y2="8"/><line x1="19" y1="20" x2="19" y2="4"/></svg>,
    Tag:<svg {...p} style={icS}><path d="M20.59 13.41l-7.17 7.17a2 2 0 01-2.83 0L2 12V2h10l8.59 8.59a2 2 0 010 2.82z"/><circle cx="7" cy="7" r="1" fill={ic}/></svg>,
    UserType:<svg {...p} style={icS}><path d="M20 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2z"/><circle cx="12" cy="7" r="4"/></svg>,
    Layers:<svg {...p} style={icS}><polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/></svg>,
    Globe:<svg {...p} style={icS}><circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 014 10 15.3 15.3 0 01-4 10 15.3 15.3 0 01-4-10 15.3 15.3 0 014-10z"/></svg>,
    List:<svg {...p} strokeWidth="2" strokeLinecap="round"><line x1="4" y1="6" x2="20" y2="6"/><line x1="4" y1="12" x2="20" y2="12"/><line x1="4" y1="18" x2="20" y2="18"/></svg>,
    Grid:<svg {...p} strokeWidth="1.8"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/></svg>,
    Video:<svg {...p}><polygon points="23 7 16 12 23 17"/><rect x="1" y="5" width="15" height="14" rx="2"/></svg>,
    Home:<svg {...p}><path d="M3 9l9-7 9 7v11a2 2 0 01-2 2H5a2 2 0 01-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>,
    Compass:<svg {...p}><circle cx="12" cy="12" r="10"/><polygon points="16 8 10 10 8 16 14 14 16 8"/></svg>,
    Print:<svg {...p}><polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 01-2-2v-5a2 2 0 012-2h16a2 2 0 012 2v5a2 2 0 01-2 2h-2"/><rect x="6" y="14" width="12" height="8"/><line x1="18" y1="12" x2="18.01" y2="12"/></svg>,
    Send:<svg {...p}><line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/></svg>,
    Phone:<svg {...p}><path d="M22 16.92v3a2 2 0 01-2.18 2 19.79 19.79 0 01-8.63-3.07A19.5 19.5 0 013.07 9.81 19.79 19.79 0 01.21 1.17 2 2 0 012.18 0h3a2 2 0 012 1.72c.127.96.361 1.903.7 2.81a2 2 0 01-.45 2.11L6.91 7.91a16 16 0 006.12 6.12l1.27-1.27a2 2 0 012.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0122 16.92z"/></svg>,
    ThumbsUp:<svg {...p}><path d="M14 9V5a3 3 0 00-3-3l-4 9v11h11.28a2 2 0 002-1.7l1.38-9a2 2 0 00-2-2.3H14z"/><path d="M7 22H4a2 2 0 01-2-2v-7a2 2 0 012-2h3"/></svg>,
    User:<svg {...p}><path d="M20 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>,
    Archive:<svg {...p}><polyline points="21 8 21 21 3 21 3 8"/><rect x="1" y="3" width="22" height="5"/><line x1="10" y1="12" x2="14" y2="12"/></svg>,
    Handshake:<svg style={base} viewBox="0 0 15 9" fill="currentColor"><path d="M7.57 .49C7.99.16 8.46 0 8.98 0c.44 0 .84.12 1.22.35L11.88 1.45 11.98 1.5H12v4.43L8.74 2.93l.49-.37c.17-.17.2-.35.07-.54-.15-.17-.33-.2-.54-.07L6.45 3.77c-.22.16-.45.21-.68.16-.25-.03-.45-.15-.61-.35-.14-.2-.2-.42-.19-.66.03-.23.15-.43.35-.59L7.57.49zm.54 2.93l3.14 2.88c.23.22.36.48.38.77.01.3-.09.56-.31.8-.19.22-.42.34-.7.37-.27.03-.52-.03-.75-.19-.05.14-.13.27-.24.37-.22.23-.48.36-.77.38-.3.01-.56-.09-.8-.31l-.4-.35c-.05.17-.14.33-.28.47-.22.23-.48.36-.77.38-.3.01-.56-.09-.8-.31L3.66 6.75H3V1.5l1.69-1.12C5.06.13 5.48 0 5.93 0c.3 0 .59.06.87.19L4.83 1.76c-.34.3-.54.66-.59 1.08-.06.42.04.82.31 1.2.3.37.66.59 1.1.66.45.06.87-.05 1.24-.33l1.22-.94zM.38 1.5H2.25v5.25c0 .22-.07.4-.21.54-.14.14-.32.21-.54.21H.75c-.22 0-.4-.07-.54-.21C.07 7.15 0 6.97 0 6.75V1.88c.02-.23.14-.36.38-.38zm.75 4.5c-.23.02-.36.14-.38.38.02.23.14.36.38.37.23-.01.36-.14.38-.37-.02-.23-.14-.36-.38-.38zm12.38-4.5h1.87c.23.02.36.14.38.38v4.87c0 .22-.07.4-.21.54-.14.14-.32.21-.54.21h-.75c-.22 0-.4-.07-.54-.21-.14-.14-.21-.32-.21-.54V1.5zm.75 4.88c.02.23.14.36.38.37.23-.01.36-.14.37-.37-.01-.23-.14-.36-.37-.38-.23.02-.36.14-.38.38z"/></svg>,
    AlertTriangle:<svg {...p}><path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>,
    MoreVertical:<svg {...p}><circle cx="12" cy="12" r="1"/><circle cx="12" cy="5" r="1"/><circle cx="12" cy="19" r="1"/></svg>,
    LogOut:<svg {...p}><path d="M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>,
    Settings:<svg {...p}><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 00.33 1.82l.06.06a2 2 0 010 2.83 2 2 0 01-2.83 0l-.06-.06a1.65 1.65 0 00-1.82-.33 1.65 1.65 0 00-1 1.51V21a2 2 0 01-4 0v-.09A1.65 1.65 0 009 19.4a1.65 1.65 0 00-1.82.33l-.06.06a2 2 0 01-2.83-2.83l.06-.06A1.65 1.65 0 004.68 15a1.65 1.65 0 00-1.51-1H3a2 2 0 010-4h.09A1.65 1.65 0 004.6 9a1.65 1.65 0 00-.33-1.82l-.06-.06a2 2 0 012.83-2.83l.06.06A1.65 1.65 0 009 4.68a1.65 1.65 0 001-1.51V3a2 2 0 014 0v.09a1.65 1.65 0 001 1.51 1.65 1.65 0 001.82-.33l.06-.06a2 2 0 012.83 2.83l-.06.06A1.65 1.65 0 0019.4 9a1.65 1.65 0 001.51 1H21a2 2 0 010 4h-.09a1.65 1.65 0 00-1.51 1z"/></svg>,
    Square:<svg {...p}><rect x="3" y="3" width="18" height="18" rx="2"/></svg>,
    Eye:<svg {...p}><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>,
    Heart:<svg {...p}><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>,
    MessageCircle:<svg {...p}><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/></svg>,
    EyeOff:<svg {...p}><path d="M17.94 17.94A10.07 10.07 0 0112 20c-7 0-11-8-11-8a18.45 18.45 0 015.06-5.94M9.9 4.24A9.12 9.12 0 0112 4c7 0 11 8 11 8a18.5 18.5 0 01-2.16 3.19m-6.72-1.07a3 3 0 11-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/></svg>,
    Upload:<svg {...p}><polyline points="16 16 12 12 8 16"/><line x1="12" y1="12" x2="12" y2="21"/><path d="M20.39 18.39A5 5 0 0018 9h-1.26A8 8 0 103 16.3"/><polyline points="16 16 12 12 8 16"/></svg>,
    RotateCcw:<svg {...p}><polyline points="1 4 1 10 7 10"/><path d="M3.51 15a9 9 0 102.13-9.36L1 10"/></svg>,
    MinusCircle:<svg {...p}><circle cx="12" cy="12" r="10"/><line x1="8" y1="12" x2="16" y2="12"/></svg>,
    Ban:<svg {...p}><circle cx="12" cy="12" r="10"/><line x1="4.93" y1="4.93" x2="19.07" y2="19.07"/></svg>,
    TwoWay:<svg {...p}><polyline points="17 3 21 7 17 11"/><line x1="3" y1="7" x2="21" y2="7"/><polyline points="7 13 3 17 7 21"/><line x1="21" y1="17" x2="3" y2="17"/></svg>,
    Link:<svg {...p}><path d="M10 13a5 5 0 007.54.54l3-3a5 5 0 00-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 00-7.54-.54l-3 3a5 5 0 007.07 7.07l1.71-1.71"/></svg>,
    TabUser:<svg viewBox="0 0 24 24" style={base} fill="currentColor"><path d="M12 12c2.7 0 4.8-2.1 4.8-4.8S14.7 2.4 12 2.4 7.2 4.5 7.2 7.2 9.3 12 12 12zm0 2.4c-3.2 0-9.6 1.6-9.6 4.8v2.4h19.2v-2.4c0-3.2-6.4-4.8-9.6-4.8z"/></svg>,
    TabList:<svg viewBox="0 0 24 24" style={base} fill="currentColor"><path d="M3 5h2v2H3zm4 0h14v2H7zm-4 6h2v2H3zm4 0h14v2H7zm-4 6h2v2H3zm4 0h14v2H7z"/></svg>,
    TabSearch:<svg viewBox="0 0 24 24" style={base} fill="currentColor"><path d="M15.5 14h-.79l-.28-.27A6.47 6.47 0 0016 9.5 6.5 6.5 0 109.5 16c1.61 0 3.09-.59 4.23-1.57l.27.28v.79l5 4.99L20.49 19l-4.99-5zm-6 0C7.01 14 5 11.99 5 9.5S7.01 5 9.5 5 14 7.01 14 9.5 11.99 14 9.5 14z"/></svg>,
    TabHome:<svg viewBox="0 0 24 24" style={base} fill="currentColor"><path d="M10 20v-6h4v6h5v-8h3L12 3 2 12h3v8z"/></svg>,
    TabCalendar:<svg viewBox="0 0 24 24" style={base} fill="currentColor"><path d="M17 12h-5v5h5v-5zM16 1v2H8V1H6v2H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2h-1V1h-2zm3 18H5V8h14v11z"/></svg>,
    TabCheck:<svg viewBox="0 0 24 24" style={base} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="9 11 12 14 22 4"/><path d="M21 12v7a2 2 0 01-2 2H5a2 2 0 01-2-2V5a2 2 0 012-2h11"/></svg>,
    TabTag:<svg viewBox="0 0 24 24" style={base} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M20.59 13.41l-7.17 7.17a2 2 0 01-2.83 0L2 12V2h10l8.59 8.59a2 2 0 010 2.82z"/><circle cx="7" cy="7" r="1" fill="currentColor"/></svg>,
    TabGroup:<svg viewBox="0 0 24 24" style={base} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/></svg>,
    TabNote:<svg viewBox="0 0 24 24" style={base} fill="currentColor"><path d="M14 2H6c-1.1 0-2 .9-2 2v16c0 1.1.89 2 2 2h12c1.1 0 2-.9 2-2V8l-6-6zm2 16H8v-2h8v2zm0-4H8v-2h8v2zm-3-5V3.5L18.5 9H13z"/></svg>,
    TabCampaign:<svg viewBox="0 0 24 24" style={base} fill="currentColor"><path d="M12 15.5A3.5 3.5 0 018.5 12 3.5 3.5 0 0112 8.5a3.5 3.5 0 013.5 3.5 3.5 3.5 0 01-3.5 3.5zm7.43-2.47c.04-.32.07-.65.07-.97s-.03-.66-.07-1l2.16-1.63c.19-.15.24-.42.12-.64l-2.04-3.53c-.12-.22-.39-.3-.61-.22l-2.55 1.03c-.52-.4-1.08-.73-1.69-.98L14.37 3c-.04-.24-.24-.42-.49-.42h-4c-.25 0-.46.18-.49.42L9.1 5.55c-.61.25-1.17.59-1.69.98L4.86 5.5c-.23-.09-.49 0-.61.22L2.21 9.25c-.13.22-.07.49.12.64L4.5 11.5c-.04.34-.07.67-.07 1s.03.65.07.97l-2.16 1.66c-.19.15-.24.42-.12.64l2.04 3.52c.12.22.39.3.61.22l2.55-1.02c.52.4 1.08.73 1.69.98l.38 2.55c.03.24.24.42.49.42h4c.25 0 .46-.18.49-.42l.38-2.55c.61-.25 1.17-.58 1.69-.98l2.55 1.02c.23.08.49 0 .61-.22l2.04-3.52c.12-.22.07-.49-.12-.64l-2.14-1.66z"/></svg>,
    TabDeals:<svg viewBox="0 0 24 24" style={base} fill="currentColor"><path d="M11 5.08V2c-5 .5-9 4.81-9 10s4 9.5 9 10v-3.08c-3-.48-6-3.4-6-6.92s3-6.44 6-6.92zM18.97 11H22c-.47-5-4-8.53-9-9v3.08C16 5.51 18.54 8 18.97 11zM13 18.92V22c5-.47 8.53-4 9-9h-3.03c-.43 3-2.97 5.49-5.97 5.92z"/></svg>,
    Funnel:<svg width={sz} height={sz} viewBox="0 0 24 24" fill="currentColor" stroke="none" style={base}><path d="M3 3h18a1 1 0 01.78 1.62L15 13.2V20a1 1 0 01-1.45.9l-4-2A1 1 0 019 18v-4.8L2.22 4.62A1 1 0 013 3z"/></svg>,
    Share2:<svg {...p}><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><line x1="8.59" y1="13.51" x2="15.42" y2="17.49"/><line x1="15.41" y1="6.51" x2="8.59" y2="10.49"/></svg>,
    Share2Solid:<svg style={base} viewBox="0 0 24 24" fill="currentColor" stroke="currentColor"><circle cx="18" cy="5" r="3" stroke="none"/><circle cx="6" cy="12" r="3" stroke="none"/><circle cx="18" cy="19" r="3" stroke="none"/><line x1="8.59" y1="13.51" x2="15.42" y2="17.49" strokeWidth="2" strokeLinecap="round"/><line x1="15.41" y1="6.51" x2="8.59" y2="10.49" strokeWidth="2" strokeLinecap="round"/></svg>,
    SearchLine:<svg {...p}><circle cx="11" cy="11" r="7"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>,
    Copy:<svg {...p}><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1"/></svg>,
    Download:<svg {...p}><path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>,
    Play:<svg style={base} viewBox="0 0 24 24" fill="currentColor" stroke="none"><path d="M8 5v14l11-7z"/></svg>,
    Bookmark:<svg {...p}><path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/></svg>,
    CheckCircle:<svg {...p}><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>,
    PhoneSolid:<svg style={base} viewBox="0 0 24 24" fill="currentColor" stroke="none"><path d="M6.62 10.79c1.44 2.83 3.76 5.15 6.59 6.59l2.2-2.2c.27-.27.67-.36 1.02-.24 1.12.37 2.33.57 3.57.57.55 0 1 .45 1 1V20c0 .55-.45 1-1 1-9.39 0-17-7.61-17-17 0-.55.45-1 1-1h3.5c.55 0 1 .45 1 1 0 1.25.2 2.45.57 3.57.11.35.03.74-.25 1.02l-2.2 2.2z"/></svg>,
    MessageSquare:<svg {...p}><path d="M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h14a2 2 0 012 2z"/></svg>,
  };
  return I[name] || null;
}

// Activity-type icon set — ported verbatim from icons.jsx's ActIc.
export function ActIc({ type, size, style: s, dark, strokeWidth }: { type: string; size?: number; style?: CSSProperties; dark?: boolean; strokeWidth?: number }): ReactElement | null {
  const sz = size || 15;
  const base: CSSProperties = { width: sz, height: sz, flexShrink: 0, ...s };
  const ln = dark ? '#1a2029' : 'white';
  const sw = type === 'Meeting' ? (strokeWidth || 2.4) : type === 'Text' ? (strokeWidth || 2.6) : type === 'Task' ? (strokeWidth || 2.6) : undefined;
  const I: Record<string, ReactElement> = {
    Email:<svg width={sz} height={sz} viewBox="0 0 24 24" fill="currentColor" style={base}><rect x="2" y="4" width="20" height="16" rx="2"/><path d="M22 8l-10 7L2 8" fill="none" stroke={ln} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/></svg>,
    Call:<svg width={sz} height={sz} viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" strokeWidth="0.7" strokeLinejoin="round" style={{ ...base, transform: 'rotate(15deg)' }}><path d="M6.62 10.79c1.44 2.83 3.76 5.15 6.59 6.59l2.2-2.2c.27-.27.67-.36 1.02-.24 1.12.37 2.33.57 3.57.57.55 0 1 .45 1 1V20c0 .55-.45 1-1 1-9.39 0-17-7.61-17-17 0-.55.45-1 1-1h3.5c.55 0 1 .45 1 1 0 1.25.2 2.45.57 3.57.11.35.03.74-.25 1.02l-2.2 2.2z"/></svg>,
    Tour:<svg width={sz} height={sz} viewBox="0 0 24 24" fill="currentColor" style={base}><path d="M15.5 5L15 3H4v18h3v-7H12l.5 2H20V5z"/></svg>,
    Meeting:<svg width={sz} height={sz} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" style={base}><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>,
    Text:<svg width={sz} height={sz} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" style={base}><rect x="6" y="2" width="12" height="20" rx="2"/><line x1="10" y1="18" x2="14" y2="18"/></svg>,
    Task:<svg width={sz} height={sz} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" style={base}><polyline points="9 11 12 14 22 4"/><path d="M21 12v7a2 2 0 01-2 2H5a2 2 0 01-2-2V5a2 2 0 012-2h11"/></svg>,
    Created:<svg width={sz} height={sz} viewBox="0 0 24 24" fill="currentColor" stroke="none" style={base}><path d="M12 12c2.7 0 4.8-2.1 4.8-4.8S14.7 2.4 12 2.4 7.2 4.5 7.2 7.2 9.3 12 12 12zm0 2.4c-3.2 0-9.6 1.6-9.6 4.8v2.4h19.2v-2.4c0-3.2-6.4-4.8-9.6-4.8z"/></svg>,
    Web:<svg width={sz} height={sz} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={base}><circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg>,
    Chat:<svg width={sz} height={sz} viewBox="0 0 24 24" fill="currentColor" stroke="none" style={base}><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/></svg>,
    // System entry written when duplicate contacts are merged — contact-group glyph.
    merge:<svg width={sz} height={sz} viewBox="0 0 24 24" fill="currentColor" stroke="none" style={base}><path d="M16 11c1.66 0 2.99-1.34 2.99-3S17.66 5 16 5c-1.66 0-3 1.34-3 3s1.34 3 3 3zm-8 0c1.66 0 2.99-1.34 2.99-3S9.66 5 8 5C6.34 5 5 6.34 5 8s1.34 3 3 3zm0 2c-2.33 0-7 1.17-7 3.5V19h14v-2.5c0-2.33-4.67-3.5-7-3.5zm8 0c-.29 0-.62.02-.97.05 1.16.84 1.97 1.97 1.97 3.45V19h6v-2.5c0-2.33-4.67-3.5-7-3.5z"/></svg>,
  };
  return I[type] || null;
}

export const GroupRowIcon = ({ size = 13 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/></svg>
);
export const TagRowIcon = ({ size = 13 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M20.59 13.41l-7.17 7.17a2 2 0 01-2.83 0L2 12V2h10l8.59 8.59a2 2 0 010 2.82z"/><circle cx="7" cy="7" r="1"/></svg>
);

// Mirror the original codebase's window-global pattern so ported components
// that still reference `window.Ic` etc. (instead of importing) keep working.
if (typeof window !== 'undefined') {
  // @ts-expect-error: legacy globals from the original codebase
  window.Ic = Ic;
  // @ts-expect-error
  window.ActIc = ActIc;
  // @ts-expect-error
  window.GroupRowIcon = GroupRowIcon;
  // @ts-expect-error
  window.TagRowIcon = TagRowIcon;
}
