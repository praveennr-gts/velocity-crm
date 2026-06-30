"use client";

import React, { useState } from "react";
import { vWebsiteStudioApi } from "@/lib/crm/client";
import { WebsitePublishState } from "./hooks/useWebsitePublishState";
import Toast from "./toast";
import type { ToastState } from "./page-manager/types";

function parseNetDate(raw: string | null): Date | null {
	if (!raw) {
		return null;
	}
	const match = raw.match(/\/Date\((\d+)\)\//);
	if (match) {
		return new Date(parseInt(match[1], 10));
	}
	const parsed = new Date(raw);
	return isNaN(parsed.getTime()) ? null : parsed;
}

function formatUpdated(raw: string | null): string | null {
	const d = parseNetDate(raw);
	if (!d) {
		return null;
	}
	return d.toLocaleDateString("en-US");
}

interface PillProps {
	text: string;
	disabled?: boolean;
	onClick?: () => void;
}

function Pill({
	text, disabled = false, onClick
}: PillProps) {
	const baseBg = disabled ? "#94a3b8" : "#F4BD58";
	const hoverBg = disabled ? "#94a3b8" : "#e8af3e";
	const baseColor = disabled ? "#fff" : "#1e293b";
	const baseBorder = disabled ? "rgba(148,163,184,.4)" : "rgba(244,189,88,.4)";
	return (
		<button
			type="button"
			disabled={disabled}
			onClick={onClick}
			className="text-[10px] font-semibold uppercase tracking-[.06em] px-4 py-1.5 rounded transition-all"
			style={{
				background: baseBg,
				color: baseColor,
				border: `1px solid ${baseBorder}`,
				cursor: disabled ? "default" : "pointer"
			}}
			onMouseEnter={(e) => {
				if (!disabled) {
					e.currentTarget.style.background = hoverBg;
				}
			}}
			onMouseLeave={(e) => {
				if (!disabled) {
					e.currentTarget.style.background = baseBg;
				}
			}}
		>
			{text}
		</button>
	);
}

interface WebsitePublishBadgeProps {
	state: WebsitePublishState;
	onRefresh?: () => void;
}

export default function WebsitePublishBadge({
	state, onRefresh
}: WebsitePublishBadgeProps) {
	const [busy, setBusy] = useState(false);
	const [toast, setToast] = useState<ToastState | null>(null);

	const handlePublish = async () => {
		if (busy) {
			return;
		}
		setBusy(true);
		try {
			await vWebsiteStudioApi.recordBrokerPublish();
			setToast({
				message: "Updates published",
				type: "success"
			});
			onRefresh?.();
		}
		catch {
			setToast({
				message: "Failed to publish website", type: "error"
			});
		}
		finally {
			setBusy(false);
		}
	};

	const handlePurchase = () => {
		setToast({
			message: "Purchase flow (Stripe) is not wired in this build yet.",
			type: "success"
		});
	};

	const handleLaunch = () => {
		setToast({
			message: "Launch flow is not wired in this build yet.",
			type: "success"
		});
	};

	if (!state.loaded) {
		return null;
	}

	const updated = formatUpdated(state.lastPublishDate);
	const showPublished = state.publishEnabled === false && state.purchaseEnabled === false;

	let pill: React.ReactNode = null;
	if (showPublished) {
		pill = <Pill text="Published" disabled />;
	}
	else if (state.purchaseEnabled) {
		pill = <Pill text="Purchase" onClick={handlePurchase} />;
	}
	else if (state.launchEnabled) {
		pill = <Pill text="Launch" onClick={handleLaunch} />;
	}
	else if (state.publishEnabled) {
		pill = <Pill text={busy ? "Publishing…" : "Publish"} onClick={handlePublish} disabled={busy} />;
	}
	else {
		pill = <Pill text="Purchase" disabled />;
	}

	return (
		<>
			<div className="flex items-center gap-3">
				{updated && (
					<span className="text-[10px] font-semibold uppercase tracking-[.06em]" style={{ color: "rgba(255,255,255,.55)" }}>
						Updated <span style={{
							color: "rgba(255,255,255,.85)", fontWeight: 600
						}}>{updated}</span>
					</span>
				)}
				{pill}
			</div>
			{toast && (
				<Toast
					message={toast.message}
					type={toast.type === "error" ? "error" : "success"}
					onDone={() => setToast(null)}
				/>
			)}
		</>
	);
}
