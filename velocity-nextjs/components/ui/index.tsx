"use client";
// ── Velocity CRM UI Component Library ────────────────────────────────────────
// Built to match the Dashboard/Contacts/Marketing design system exactly.
// All components use our Tailwind design tokens (crm.*) and mirror the
// inline-style patterns established by Mike/Alex in the Vite app.
//
// Usage:
//   import { VButton, VInput, VTable, VCard, VModal, VBadge } from "@/components/ui";

import React, { forwardRef } from "react";

// ── VButton ────────────────────────────────────────────────────────────────
// Matches the .vbtn class from global.css.
type VButtonVariant = "primary" | "ghost" | "danger" | "success";
type VButtonSize    = "sm" | "md" | "lg";

interface VButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
	variant?: VButtonVariant;
	size?: VButtonSize;
	loading?: boolean;
	icon?: React.ReactNode;
}

export function VButton({ variant = "ghost", size = "md", loading, icon, children, className = "", ...props }: VButtonProps) {
	const base = "inline-flex items-center justify-center gap-1.5 font-semibold rounded-md border cursor-pointer transition-all duration-150 disabled:opacity-50 disabled:cursor-not-allowed";
	const variants: Record<VButtonVariant, string> = {
		primary: "bg-crm-primary text-white border-crm-primary hover:bg-crm-primary-h",
		ghost:   "bg-white text-crm-text border-crm-border hover:border-crm-border-h hover:text-crm-primary",
		danger:  "bg-white text-crm-danger border-crm-danger hover:bg-crm-danger hover:text-white",
		success: "bg-white text-crm-success border-crm-success hover:bg-crm-success hover:text-white",
	};
	const sizes: Record<VButtonSize, string> = {
		sm:  "h-7 px-3 text-11",
		md:  "h-8 px-3.5 text-12",
		lg:  "h-10 px-5 text-13",
	};
	return (
		<button className={`${base} ${variants[variant]} ${sizes[size]} ${className}`} disabled={loading || props.disabled} {...props}>
			{loading ? <span className="w-3.5 h-3.5 border-2 border-current border-t-transparent rounded-full animate-spin" /> : icon}
			{children}
		</button>
	);
}

// ── VInput ─────────────────────────────────────────────────────────────────
// Matches our standard input style from ContactForm/modals.
interface VInputProps extends React.InputHTMLAttributes<HTMLInputElement> {
	label?: string;
	error?: string;
	wrapClassName?: string;
}

export const VInput = forwardRef<HTMLInputElement, VInputProps>(
	({ label, error, wrapClassName = "", className = "", ...props }, ref) => (
		<div className={`flex flex-col gap-1 ${wrapClassName}`}>
			{label && <label className="text-10 font-semibold uppercase tracking-wider text-crm-sub">{label}</label>}
			<input
				ref={ref}
				className={`h-9 px-3 text-13 text-crm-text border rounded-md outline-none transition-colors
					bg-white border-crm-border placeholder:text-crm-sub
					focus:border-crm-border-h focus:ring-1 focus:ring-crm-primary/20
					disabled:bg-crm-header disabled:cursor-not-allowed ${error ? "border-crm-danger" : ""} ${className}`}
				{...props}
			/>
			{error && <span className="text-11 text-crm-danger">{error}</span>}
		</div>
	)
);
VInput.displayName = "VInput";

// ── VSelect ────────────────────────────────────────────────────────────────
interface VSelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
	label?: string;
	options: Array<{ value: string | number; label: string }>;
	wrapClassName?: string;
}

export function VSelect({ label, options, wrapClassName = "", className = "", ...props }: VSelectProps) {
	return (
		<div className={`flex flex-col gap-1 ${wrapClassName}`}>
			{label && <label className="text-10 font-semibold uppercase tracking-wider text-crm-sub">{label}</label>}
			<select
				className={`h-9 px-3 text-13 text-crm-text border border-crm-border rounded-md bg-white
					outline-none focus:border-crm-border-h transition-colors cursor-pointer ${className}`}
				{...props}
			>
				{options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
			</select>
		</div>
	);
}

// ── VCard ──────────────────────────────────────────────────────────────────
// Standard white card with border — used throughout the CRM.
interface VCardProps { children: React.ReactNode; className?: string; style?: React.CSSProperties; }

export function VCard({ children, className = "", style }: VCardProps) {
	return (
		<div className={`bg-white border border-crm-border rounded-xl shadow-crm-card ${className}`} style={style}>
			{children}
		</div>
	);
}

// ── VCardHeader ────────────────────────────────────────────────────────────
interface VCardHeaderProps { title: string; actions?: React.ReactNode; className?: string; }

export function VCardHeader({ title, actions, className = "" }: VCardHeaderProps) {
	return (
		<div className={`flex items-center justify-between px-4 py-2.5 border-b border-crm-border bg-crm-header rounded-t-xl ${className}`}>
			<span className="text-11 font-semibold uppercase tracking-wider text-crm-sub">{title}</span>
			{actions && <div className="flex items-center gap-2">{actions}</div>}
		</div>
	);
}

// ── VBadge ─────────────────────────────────────────────────────────────────
type VBadgeVariant = "default" | "primary" | "success" | "danger" | "warning" | "violet";

interface VBadgeProps { children: React.ReactNode; variant?: VBadgeVariant; className?: string; }

export function VBadge({ children, variant = "default", className = "" }: VBadgeProps) {
	const variants: Record<VBadgeVariant, string> = {
		default:  "bg-crm-header text-crm-sub border-crm-border",
		primary:  "bg-indigo-50 text-crm-primary border-indigo-200",
		success:  "bg-green-50 text-crm-success border-green-200",
		danger:   "bg-red-50 text-crm-danger border-red-200",
		warning:  "bg-yellow-50 text-crm-warning border-yellow-200",
		violet:   "bg-violet-50 text-crm-violet border-violet-200",
	};
	return (
		<span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-11 font-semibold border ${variants[variant]} ${className}`}>
			{children}
		</span>
	);
}

// ── VSpinner ───────────────────────────────────────────────────────────────
export function VSpinner({ size = 16, className = "" }: { size?: number; className?: string }) {
	return (
		<span
			className={`inline-block rounded-full border-2 border-crm-border border-t-crm-primary animate-spin ${className}`}
			style={{ width: size, height: size }}
		/>
	);
}

// ── VTable ─────────────────────────────────────────────────────────────────
// Matches our .tbl-scroll + table patterns from Contacts/Dashboard.
interface VTableProps {
	headers: string[];
	children: React.ReactNode;  // <VTableRow> elements
	className?: string;
}

export function VTable({ headers, children, className = "" }: VTableProps) {
	return (
		<div className={`overflow-auto ${className}`} style={{ scrollbarGutter: "stable" }}>
			<table className="w-full border-collapse" style={{ minWidth: 600 }}>
				<thead>
					<tr>
						{headers.map((h, i) => (
							<th key={i} className="px-3.5 py-3 text-left text-11 font-semibold uppercase tracking-wider text-crm-sub bg-crm-header sticky top-0 z-10"
								style={{ boxShadow: "inset 0 -1px 0 #d5d9e2" }}>
								{h}
							</th>
						))}
					</tr>
				</thead>
				<tbody>{children}</tbody>
			</table>
		</div>
	);
}

// ── VTableRow ──────────────────────────────────────────────────────────────
interface VTableRowProps { cells: React.ReactNode[]; onClick?: () => void; index: number; }

export function VTableRow({ cells, onClick, index }: VTableRowProps) {
	return (
		<tr
			className={`${index % 2 ? "bg-crm-row" : "bg-white"} ${onClick ? "cursor-pointer hover:bg-indigo-50/40 transition-colors" : ""}`}
			onClick={onClick}
		>
			{cells.map((cell, i) => (
				<td key={i} className="px-3.5 py-2.5 text-13 text-crm-text" style={{ boxShadow: "inset 0 -1px 0 #e5e7eb" }}>
					{cell}
				</td>
			))}
		</tr>
	);
}

// ── VModal ─────────────────────────────────────────────────────────────────
// Matches our ConfirmModal/TwoColModal pattern.
interface VModalProps {
	open: boolean;
	onClose: () => void;
	title: string;
	children: React.ReactNode;
	footer?: React.ReactNode;
	maxWidth?: number;
}

export function VModal({ open, onClose, title, children, footer, maxWidth = 560 }: VModalProps) {
	if (!open) return null;
	return (
		<div className="fixed inset-0 z-50 flex items-center justify-center p-6" style={{ background: "rgba(0,0,0,.4)" }} onClick={onClose}>
			<div className="bg-white rounded-xl w-full shadow-crm-modal overflow-hidden" style={{ maxWidth }} onClick={(e) => e.stopPropagation()}>
				<div className="flex items-center justify-between px-5 py-3.5 border-b border-crm-border bg-crm-header">
					<span className="text-13 font-semibold text-crm-name">{title}</span>
					<button className="text-crm-sub hover:text-crm-text transition-colors" onClick={onClose}>
						<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
					</button>
				</div>
				<div className="p-5">{children}</div>
				{footer && <div className="flex items-center justify-end gap-2 px-5 py-3.5 border-t border-crm-border bg-crm-header">{footer}</div>}
			</div>
		</div>
	);
}

// ── VSearchInput ───────────────────────────────────────────────────────────
// Matches the .sb search box pattern.
interface VSearchProps extends React.InputHTMLAttributes<HTMLInputElement> {
	wrapClassName?: string;
}

export function VSearchInput({ wrapClassName = "", className = "", ...props }: VSearchProps) {
	return (
		<div className={`flex items-center gap-2 h-8 px-3 border border-crm-border rounded-md bg-white ${wrapClassName}`}>
			<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#94a3b8" strokeWidth="2" strokeLinecap="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
			<input
				className={`flex-1 border-none outline-none text-12 text-crm-text bg-transparent placeholder:text-crm-sub ${className}`}
				{...props}
			/>
		</div>
	);
}

// ── VPageHeader ────────────────────────────────────────────────────────────
// Standard page title bar — matches PageToolbar from Vite app.
interface VPageHeaderProps { title: string; actions?: React.ReactNode; }

export function VPageHeader({ title, actions }: VPageHeaderProps) {
	return (
		<div className="flex items-center justify-between px-6 py-3 border-b border-crm-border bg-white shrink-0">
			<h1 className="text-14 font-semibold text-crm-name">{title}</h1>
			{actions && <div className="flex items-center gap-2">{actions}</div>}
		</div>
	);
}

// ── VEmpty ─────────────────────────────────────────────────────────────────
// Empty state placeholder — matches existing placeholder pattern.
interface VEmptyProps { message?: string; icon?: React.ReactNode; }

export function VEmpty({ message = "No data yet.", icon }: VEmptyProps) {
	return (
		<div className="flex flex-col items-center justify-center py-16 text-crm-sub gap-3">
			{icon || <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><dot cx="12" cy="16"/></svg>}
			<p className="text-13">{message}</p>
		</div>
	);
}

// ── VPagination ────────────────────────────────────────────────────────────
interface VPaginationProps { page: number; totalPages: number; onPage: (p: number) => void; }

export function VPagination({ page, totalPages, onPage }: VPaginationProps) {
	if (totalPages <= 1) return null;
	const pages = Array.from({ length: Math.min(7, totalPages) }, (_, i) => Math.max(1, page - 3) + i).filter(p => p <= totalPages);
	return (
		<div className="flex items-center justify-center gap-1.5 py-3 border-t border-crm-border shrink-0">
			<button className="vbtn" disabled={page === 1} onClick={() => onPage(page - 1)}>‹</button>
			{pages.map(p => (
				<button key={p} className={`vbtn${p === page ? " on" : ""}`} onClick={() => onPage(p)}>{p}</button>
			))}
			<button className="vbtn" disabled={page === totalPages} onClick={() => onPage(page + 1)}>›</button>
		</div>
	);
}
