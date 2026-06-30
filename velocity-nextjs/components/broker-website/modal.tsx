"use client";

import React, {
	useState, useEffect
} from "react";
import type { BrokerWebsiteTheme } from "./theme";
import { defaultTheme } from "./theme";
import DiscardConfirmation from "./discard-confirmation";

interface ModalProps {
	title: string;
	onClose: () => void;
	children: React.ReactNode;
	footer?: React.ReactNode | ((handleClose: () => void) => React.ReactNode);
	icon?: React.ReactNode;
	subtitle?: React.ReactNode;
	width?: number;
	minHeight?: number;
	theme?: BrokerWebsiteTheme;
	isDirty?: boolean;
	dirtyMessage?: string;
}

export default function Modal({
	title,
	onClose,
	children,
	footer,
	icon,
	subtitle,
	width = 560,
	minHeight,
	theme = defaultTheme,
	isDirty = false,
	dirtyMessage = "You have unsaved changes. Are you sure you want to close?"
}: ModalProps) {
	const t = theme;
	const [showConfirm, setShowConfirm] = useState(false);

	useEffect(() => {
		const prevOverflow = document.body.style.overflow;
		const prevPaddingRight = document.body.style.paddingRight;
		const scrollBarGap = window.innerWidth - document.documentElement.clientWidth;
		document.body.style.overflow = "hidden";
		if (scrollBarGap > 0) {
			document.body.style.paddingRight = `${scrollBarGap}px`;
		}
		return () => {
			document.body.style.overflow = prevOverflow;
			document.body.style.paddingRight = prevPaddingRight;
		};
	}, []);

	const handleClose = () => {
		if (isDirty) {
			setShowConfirm(true);
		}
		else {
			onClose();
		}
	};

	return (
		<div
			className="fixed inset-0 flex items-center justify-center"
			style={{
				background: t.modalOverlay,
				zIndex: 1000,
				padding: 16
			}}
		>
			<div
				style={{
					background: t.modalBg,
					borderRadius: t.modalRadius,
					width: "100%",
					maxWidth: width,
					maxHeight: "90vh",
					minHeight,
					overflow: "hidden",
					boxShadow: t.modalShadow,
					display: "flex",
					flexDirection: "column"
				}}
			>
				{/* Header */}
				<div
					style={{
						background: t.modalHeaderBg,
						padding: "16px 18px",
						display: "flex",
						alignItems: "center",
						position: "relative",
						flexShrink: 0,
						borderRadius: `${t.modalRadius}px ${t.modalRadius}px 0 0`,
						WebkitFontSmoothing: "antialiased"
					}}
				>
					<div style={{
						display: "flex", alignItems: "center", gap: 8, position: "relative", zIndex: 2
					}}>
						{icon && (
							<span style={{
								color: t.modalHeaderTitleColor,
								display: "flex",
								alignItems: "center"
							}}>
								{icon}
							</span>
						)}
						<span style={{
							fontSize: 12,
							fontWeight: 700,
							color: t.modalHeaderTitleColor,
							letterSpacing: ".3px",
							textTransform: "uppercase"
						}}>
							{title}
						</span>
					</div>

					{subtitle && (
						<div style={{
							position: "absolute",
							left: 0,
							right: 0,
							display: "flex",
							alignItems: "center",
							justifyContent: "center",
							gap: 6,
							pointerEvents: "none",
							fontSize: 12,
							fontWeight: 600,
							color: t.modalSubtitleColor
						}}>
							{subtitle}
						</div>
					)}

					<button
						onClick={handleClose}
						aria-label="Close"
						style={{
							marginLeft: "auto",
							background: "transparent",
							border: "none",
							cursor: "pointer",
							color: t.modalCloseColor,
							display: "flex",
							alignItems: "center",
							justifyContent: "center",
							borderRadius: 4,
							padding: 2,
							transition: "color .15s, background .15s",
							position: "relative",
							zIndex: 2
						}}
						onMouseEnter={(e) => {
							e.currentTarget.style.color = t.modalCloseHoverColor;
							e.currentTarget.style.background = t.modalCloseHoverBg;
						}}
						onMouseLeave={(e) => {
							e.currentTarget.style.color = t.modalCloseColor;
							e.currentTarget.style.background = "transparent";
						}}
					>
						<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
							<line x1="18" y1="6" x2="6" y2="18"/>
							<line x1="6" y1="6" x2="18" y2="18"/>
						</svg>
					</button>
				</div>

				{/* Body */}
				<div className="spe-scroll-light" style={{
					padding: 20,
					flex: 1,
					position: "relative",
					overflow: "auto"
				}}>
					{children}

					<DiscardConfirmation
						open={showConfirm}
						message={dirtyMessage}
						theme={t}
						onKeepEditing={() => setShowConfirm(false)}
						onDiscard={onClose}
					/>
				</div>

				{/* Footer */}
				{footer && (
					<div
						style={{
							background: t.modalFooterBg,
							padding: "14px 24px",
							borderTop: `1px solid ${t.modalFooterBorder}`,
							display: "flex",
							justifyContent: "center",
							gap: 8,
							flexShrink: 0,
							borderRadius: `0 0 ${t.modalRadius}px ${t.modalRadius}px`,
							opacity: showConfirm ? 0.3 : 1,
							pointerEvents: showConfirm ? "none" : "auto",
							transition: "opacity .15s"
						}}
					>
						{typeof footer === "function" ? footer(handleClose) : footer}
					</div>
				)}
			</div>
		</div>
	);
}

export function ModalButtonPrimary({
	onClick, disabled, children, theme = defaultTheme
}: {
	onClick: () => void;
	disabled?: boolean;
	children: React.ReactNode;
	theme?: BrokerWebsiteTheme;
}) {
	const t = theme;
	const accent = t.accent;
	return (
		<button
			onClick={onClick}
			disabled={disabled}
			style={{
				height: 32,
				minWidth: 96,
				padding: "0 18px",
				fontSize: 11,
				fontWeight: 600,
				letterSpacing: ".04em",
				textTransform: "uppercase",
				border: `1px solid ${disabled ? "#d4d4e8" : "#b0b8c4"}`,
				borderRadius: 5,
				background: disabled ? "#f0f0f4" : "#f8f9fb",
				color: disabled ? "#c8ccd4" : "#a0a8b8",
				cursor: disabled ? "not-allowed" : "pointer",
				display: "inline-flex",
				alignItems: "center",
				justifyContent: "center",
				transition: "all .15s",
				opacity: disabled ? 0.5 : 1
			}}
			onMouseEnter={(e) => {
				if (disabled) {
					return;
				}
				e.currentTarget.style.background = accent;
				e.currentTarget.style.color = "#fff";
				e.currentTarget.style.borderColor = accent;
			}}
			onMouseLeave={(e) => {
				if (disabled) {
					return;
				}
				e.currentTarget.style.background = "#f8f9fb";
				e.currentTarget.style.color = "#a0a8b8";
				e.currentTarget.style.borderColor = "#b0b8c4";
			}}
		>
			{children}
		</button>
	);
}
