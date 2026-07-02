"use client";
// Modal kit (CLM-19695) — the code mirror of the Figma "Modal" design system.
// One source of truth: every CRM modal composes these pieces so a token/component
// change updates them all. Tokens live in styles/globals.css (:root --modal-*).
//
// Pattern (matches the contacts ActivityModal / ContactForm):
//   <AppModal isOpen={open} onOpenChange={setOpen}>
//     <ModalContent>
//       {(onClose) => (<>
//         <ModalHeaderBar icon={<Ic/>} title="Edit Agent" onClose={onClose} />
//         <ModalTabs .../>                         {/* optional */}
//         <ModalBody className={MODAL_BODY}>...<Field label="…">…</Field>...</ModalBody>
//         <ModalSaveFooter formId="agentForm" />   {/* or onSave */}
//       </>)}
//     </ModalContent>
//   </AppModal>
//
// IMPORTANT: keep ModalHeaderBar / ModalBody / footer as DIRECT children of
// ModalContent (do NOT wrap them in a <form>) so scrollBehavior="inside" pins the
// header/footer and scrolls only the body. For forms, put <form id> inside
// ModalBody and point the footer button at it via `formId`.

import {
	Modal, ModalHeader, ModalBody, ModalFooter, Button,
	type ModalProps
} from "@nextui-org/react";
import type { ReactNode } from "react";

/* ── Shared class tokens (Tailwind, reading the :root CSS vars) ─────────────── */
export const MODAL_BODY =
	"bg-[var(--modal-body)] px-[var(--modal-body-pad)] py-[var(--modal-body-pad)] gap-[var(--modal-field-gap)]";
export const MODAL_LABEL =
	"block text-[11px] font-semibold uppercase tracking-[.5px] text-[var(--text-label)] mb-[var(--modal-gap-sm)]";
export const MODAL_INPUT =
	"w-full rounded-[var(--radius-control)] border border-[var(--border)] bg-white text-[13px] text-[var(--text-input)] " +
	"placeholder:text-[var(--placeholder)] px-3 py-[9px] outline-none transition-colors focus:border-[var(--primary)]";
export const MODAL_TEXTAREA = MODAL_INPUT + " resize-none min-h-[90px] leading-6";

/** Plain-string trigger for a non-NextUI (hand-rolled) select button. Mirrors
 *  the contacts `.ftrig` look: rounded, white, #d4d4e8 border, indigo chevron. */
export const MODAL_SELECT_TRIGGER =
	"flex w-full items-center justify-between gap-2 rounded-[var(--radius-control)] border border-[var(--border)] " +
	"bg-white px-3 min-h-[36px] py-[7px] text-[13px] text-[var(--text-input)] outline-none transition-colors " +
	"hover:border-[var(--border)] focus:border-[var(--primary)] data-[open=true]:border-[var(--primary)]";

/** classNames slots for a NextUI <Select> matching the modal input look. */
export const MODAL_SELECT = {
	trigger:
		"rounded-[var(--radius-control)] border border-[var(--border)] bg-white min-h-[36px] px-3 py-[7px] " +
		"data-[hover=true]:border-[var(--border)] data-[hover=true]:bg-white data-[focus=true]:border-[var(--primary)] data-[open=true]:border-[var(--primary)]",
	innerWrapper: "bg-transparent",
	value: "text-[13px] text-[var(--text-input)] group-data-[has-value=true]:text-[var(--text-input)]",
	selectorIcon: "text-[var(--icon-indigo)]",
	popoverContent: "rounded-[var(--radius-control)] p-0",
	listboxWrapper: "border border-[var(--border)]",
	listbox: "p-0"
} as const;

/* ── AppModal — NextUI <Modal> with the CLM-19695 layout defaults ──────────── */
export interface AppModalProps extends Omit<ModalProps, "classNames"> {
	/** Extra classes merged onto the modal panel (base slot) — e.g. widths. */
	baseClassName?: string;
}

export function AppModal({
	baseClassName = "", children, ...rest 
}: AppModalProps) {
	return (
		<Modal
			placement="center"
			scrollBehavior="inside"
			// NextUI's auto-injected close button lands out-of-slot (dark, mis-placed)
			// when the modal content is wrapped in a <form>. We render an explicit
			// white × inside ModalHeaderBar instead (CLM-19695).
			hideCloseButton
			classNames={{
				// Sit above the app nav header (.top-nav is z-index:500).
				wrapper: "z-[1001]",
				backdrop: "z-[1000]",
				// overflow-hidden so the colored header/footer clip to the rounded corners
				base: `rounded-[var(--radius-modal)] overflow-hidden ${baseClassName}`
			}}
			{...rest}
		>
			{children}
		</Modal>
	);
}

/* ── ModalHeaderBar — colored header: icon + ALL-CAPS title (+ centered subtitle) ── */
export interface ModalHeaderBarProps {
	icon?: ReactNode;
	title: string;
	/** Optional centered sub-label (e.g. the contact/agent name). */
	subtitle?: string;
	tone?: "default" | "destructive";
	/** Closes the modal — wire this from ModalContent's render-prop onClose. */
	onClose?: () => void;
	className?: string;
}

export function ModalHeaderBar({
	icon, title, subtitle, tone = "default", onClose, className = "" 
}: ModalHeaderBarProps) {
	const bg = tone === "destructive" ? "bg-[var(--danger)]" : "bg-[var(--primary)]";
	return (
		<ModalHeader
			className={`${bg} relative flex items-center px-[18px] py-4 ${className}`}
		>
			<div className="flex items-center gap-2">
				{icon ? <span className="flex items-center text-white">{icon}</span> : null}
				<span className="text-[12px] font-bold uppercase tracking-[.3px] text-white">{title}</span>
			</div>
			{subtitle ? (
				<span className="pointer-events-none absolute left-0 right-0 text-center text-[12px] font-semibold text-white/85">
					{subtitle}
				</span>
			) : null}
			{onClose ? (
				<button
					type="button"
					onClick={onClose}
					aria-label="Close"
					className="relative z-10 ml-auto flex items-center rounded p-1 -my-1 text-white/85 transition-colors hover:bg-white/15 hover:text-white"
				>
					<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
						<line x1="18" y1="6" x2="6" y2="18" />
						<line x1="6" y1="6" x2="18" y2="18" />
					</svg>
				</button>
			) : null}
		</ModalHeader>
	);
}

/* ── ModalSaveFooter — light footer bar + centered outlined SAVE ───────────── */
export interface ModalSaveFooterProps {
	label?: string;
	/** Submit a form by id (preferred for forms inside ModalBody). */
	formId?: string;
	/** Or a click handler when not using a form. */
	onSave?: () => void;
	isLoading?: boolean;
	isDisabled?: boolean;
	/** Fill the active button with the primary colour (purple); muted while disabled. */
	accent?: boolean;
}

const SAVE_BTN =
	"h-[34px] min-w-[96px] px-7 rounded-[var(--radius-button)] border border-[var(--modal-btn-border)] " +
	"bg-[var(--modal-btn-bg)] text-[var(--modal-btn-text)] text-[11px] font-semibold uppercase tracking-[.04em] transition-colors " +
	"hover:!bg-[var(--primary)] hover:!text-white hover:!border-[var(--primary)] " +
	"data-[hover=true]:!bg-[var(--primary)] data-[hover=true]:!text-white data-[hover=true]:!border-[var(--primary)] " +
	"disabled:cursor-not-allowed disabled:!bg-[#f0f0f4] disabled:!border-[var(--border)] disabled:!text-[#c8ccd4] " +
	"data-[disabled=true]:cursor-not-allowed data-[disabled=true]:!bg-[#f0f0f4] data-[disabled=true]:!border-[var(--border)] data-[disabled=true]:!text-[#c8ccd4]";

// Filled-primary variant: the active button is purple; muted/disabled until enabled.
const SAVE_BTN_ACCENT =
	"h-[34px] min-w-[96px] px-7 rounded-[var(--radius-button)] border border-[var(--primary)] " +
	"bg-[var(--primary)] text-white text-[11px] font-semibold uppercase tracking-[.04em] transition-colors " +
	"hover:!bg-[var(--primary-hover)] hover:!border-[var(--primary-hover)] " +
	"data-[hover=true]:!bg-[var(--primary-hover)] data-[hover=true]:!border-[var(--primary-hover)] " +
	"disabled:cursor-not-allowed disabled:!bg-[#f0f0f4] disabled:!border-[var(--border)] disabled:!text-[#c8ccd4] " +
	"data-[disabled=true]:cursor-not-allowed data-[disabled=true]:!opacity-100 data-[disabled=true]:!bg-[#f0f0f4] data-[disabled=true]:!border-[var(--border)] data-[disabled=true]:!text-[#c8ccd4]";

export function ModalSaveFooter({
	label = "Save", formId, onSave, isLoading, isDisabled, accent
}: ModalSaveFooterProps) {
	return (
		<ModalFooter className="bg-[var(--modal-footer)] border-t border-[var(--border)] justify-center px-6 py-[14px]">
			<Button
				disableRipple
				type={formId ? "submit" : "button"}
				form={formId}
				onPress={formId ? undefined : onSave}
				isDisabled={isDisabled}
				className={accent ? SAVE_BTN_ACCENT : SAVE_BTN}
			>
				{label}
			</Button>
		</ModalFooter>
	);
}

/* ── ConfirmFooter — destructive No / Yes (matches ConfirmModal/DeleteContactModal) ── */
export interface ConfirmFooterProps {
	noLabel?: string;
	yesLabel?: string;
	onNo: () => void;
	onYes: () => void;
	yesDisabled?: boolean;
}

const CONFIRM_BTN =
	"h-8 w-[72px] rounded-[var(--radius-control)] border border-[var(--border)] bg-white text-[12px] font-semibold " +
	"text-[var(--modal-btn-text)] transition-colors";

export function ConfirmFooter({
	noLabel = "No", yesLabel = "Yes", onNo, onYes, yesDisabled 
}: ConfirmFooterProps) {
	return (
		<ModalFooter className="bg-[var(--modal-footer-confirm)] border-t border-[var(--divider-soft)] h-[60px] items-center justify-center gap-[10px] py-0 px-5">
			<Button disableRipple type="button" onPress={onNo}
				className={`${CONFIRM_BTN} hover:!bg-[var(--primary)] hover:!text-white hover:!border-[var(--primary)]`}>
				{noLabel}
			</Button>
			<Button disableRipple type="button" onPress={onYes} isDisabled={yesDisabled}
				className={`${CONFIRM_BTN} hover:!bg-[var(--danger)] hover:!text-white hover:!border-[var(--danger)] disabled:opacity-50`}>
				{yesLabel}
			</Button>
		</ModalFooter>
	);
}

/* ── ConfirmBody — centered message body for confirm/destructive dialogs ───── */
export interface ConfirmBodyProps {
	/** Bold accent line (e.g. the item being deleted). */
	itemName?: string;
	message?: string;
	tone?: "default" | "destructive";
	children?: ReactNode;
}

export function ConfirmBody({
	itemName, message, tone = "destructive", children
}: ConfirmBodyProps) {
	const accent = tone === "destructive" ? "text-[var(--danger)]" : "text-[var(--primary)]";
	return (
		<ModalBody className="bg-white px-5 py-7 text-center">
			{itemName ? (
				<div className={`mb-3 text-[12px] font-bold tracking-[.3px] ${accent}`}>{itemName}</div>
			) : null}
			{message ? (
				<div className="text-[12px] font-normal leading-relaxed text-[var(--text-message)]">{message}</div>
			) : null}
			{children}
		</ModalBody>
	);
}

/* ── Field / SectionLabel ──────────────────────────────────────────────────── */
export function SectionLabel({ children }: { children: ReactNode }) {
	return <div className={MODAL_LABEL}>{children}</div>;
}

export interface FieldProps {
	label: string;
	children: ReactNode;
	className?: string;
}

export function Field({
	label, children, className = "" 
}: FieldProps) {
	return (
		<div className={`flex flex-col gap-[var(--modal-gap-sm)] ${className}`}>
			<label className={MODAL_LABEL}>{label}</label>
			{children}
		</div>
	);
}

// Re-export the segmented tab styling (the code mirror of the Figma Tab Bar).
export { modalTabStyles } from "@/components/primitives";
