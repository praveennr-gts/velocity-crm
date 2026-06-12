"use client";
// Constants for the Listings tab components.
/* eslint-disable */
import { Ic, ActIc } from "@/components/crm/Ic";

export const PFLIO_CFG: Record<string, { c: string; bg?: string }> = {
	"Interested": { c: "var(--warning)", bg: "#fef3c7" },
	"Go Tour":    { c: "var(--success)", bg: "#dcfce7" },
	"Suggested":  { c: "#f97316", bg: "#ffedd5" },
	"Toured":     { c: "var(--violet)", bg: "#ede9fe" },
	"Contracted": { c: "#3b82f6", bg: "#dbeafe" },
};

export const QUICK_ACTS = [
	{ key: "email",   label: "Email",   icon: () => <ActIc type="Email" size={13} style={{ color: "#94a3b8" }} /> },
	{ key: "call",    label: "Call",    icon: () => <ActIc type="Call" size={13} style={{ color: "#94a3b8" }} /> },
	{ key: "tour",    label: "Tour",    icon: () => <ActIc type="Tour" size={13} style={{ color: "#94a3b8" }} /> },
	{ key: "meeting", label: "Meeting", icon: () => <ActIc type="Meeting" size={13} style={{ color: "#94a3b8" }} /> },
	{ key: "sms",     label: "Text",    icon: () => <ActIc type="Text" size={13} style={{ color: "#94a3b8" }} /> },
	{ key: "task",    label: "Task",    icon: () => <Ic name="CheckSquare" size={13} style={{ color: "#94a3b8" }} /> },
];
