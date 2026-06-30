"use client";

import React from "react";
import type { BrokerWebsiteTheme } from "./theme";
import { defaultTheme } from "./theme";

interface DiscardConfirmationProps {
	open: boolean;
	onKeepEditing: () => void;
	onDiscard: () => void;
	message?: string;
	variant?: "light" | "dark";
	theme?: BrokerWebsiteTheme;
}

const DARK_TOKENS = {
	overlayBg: "rgba(28,24,34,.92)",
	textColor: "rgba(255,255,255,.95)",
	ghostBg: "#14111a",
	ghostBorder: "#362f44",
	ghostColor: "rgba(255,255,255,.85)",
	ghostHoverBg: "#241f2c",
	ghostHoverColor: "#fff"
};

export default function DiscardConfirmation({
	open,
	onKeepEditing,
	onDiscard,
	message = "You have unsaved changes. Are you sure you want to close?",
	variant = "light",
	theme = defaultTheme
}: DiscardConfirmationProps) {
	if (!open) {
		return null;
	}
	const t = theme;
	const dark = variant === "dark";
	const ghostBg = dark ? DARK_TOKENS.ghostBg : t.btnGhostBg;
	const ghostBorder = dark ? DARK_TOKENS.ghostBorder : t.btnGhostBorder;
	const ghostColor = dark ? DARK_TOKENS.ghostColor : t.btnGhostColor;
	const ghostHoverBg = dark ? DARK_TOKENS.ghostHoverBg : t.btnGhostHoverBg;
	const ghostHoverBorder = dark ? DARK_TOKENS.ghostBorder : t.btnGhostHoverBorder;
	const ghostHoverColor = dark ? DARK_TOKENS.ghostHoverColor : t.btnGhostHoverColor;
	return (
		<div
			style={{
				position: "absolute",
				inset: 0,
				background: dark ? DARK_TOKENS.overlayBg : "rgba(255,255,255,.92)",
				backdropFilter: "blur(2px)",
				display: "flex",
				flexDirection: "column",
				alignItems: "center",
				justifyContent: "center",
				gap: 16,
				zIndex: 3
			}}
		>
			<p
				style={{
					fontSize: 13,
					fontWeight: 600,
					color: dark ? DARK_TOKENS.textColor : "#1e293b",
					textAlign: "center",
					maxWidth: 320,
					lineHeight: 1.5
				}}
			>
				{message}
			</p>
			<div style={{
				display: "flex", gap: 8
			}}>
				<button
					type="button"
					onClick={onKeepEditing}
					style={{
						padding: "7px 16px",
						borderRadius: 6,
						border: `1px solid ${ghostBorder}`,
						background: ghostBg,
						color: ghostColor,
						fontSize: 12,
						fontWeight: 600,
						cursor: "pointer"
					}}
					onMouseEnter={(e) => {
						e.currentTarget.style.background = ghostHoverBg;
						e.currentTarget.style.borderColor = ghostHoverBorder;
						e.currentTarget.style.color = ghostHoverColor;
					}}
					onMouseLeave={(e) => {
						e.currentTarget.style.background = ghostBg;
						e.currentTarget.style.borderColor = ghostBorder;
						e.currentTarget.style.color = ghostColor;
					}}
				>
					Keep Editing
				</button>
				<button
					type="button"
					onClick={onDiscard}
					style={{
						padding: "7px 16px",
						borderRadius: 6,
						border: "none",
						background: "#dc2626",
						color: "#fff",
						fontSize: 12,
						fontWeight: 600,
						cursor: "pointer"
					}}
					onMouseEnter={(e) => {
						e.currentTarget.style.background = "#b91c1c";
					}}
					onMouseLeave={(e) => {
						e.currentTarget.style.background = "#dc2626";
					}}
				>
					Discard Changes
				</button>
			</div>
		</div>
	);
}
