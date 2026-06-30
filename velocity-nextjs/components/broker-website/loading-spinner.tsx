"use client";

import React from "react";
import type { BrokerWebsiteTheme } from "./theme";
import { defaultTheme } from "./theme";

interface LoadingSpinnerProps {
	text?: string;
	theme?: BrokerWebsiteTheme;
}

export default function LoadingSpinner({
	text = "Loading...",
	theme = defaultTheme
}: LoadingSpinnerProps) {
	const t = theme;

	return (
		<div style={{
			display: "flex",
			flexDirection: "column",
			alignItems: "center",
			justifyContent: "center",
			gap: 12,
			flex: 1,
			minHeight: 120
		}}>
			<svg
				width="24"
				height="24"
				viewBox="0 0 24 24"
				fill="none"
				style={{ animation: "bw-spin 1s linear infinite" }}
			>
				<circle
					cx="12"
					cy="12"
					r="10"
					stroke={t.formInputBorder}
					strokeWidth="2.5"
				/>
				<path
					d="M12 2a10 10 0 0 1 10 10"
					stroke={t.accent}
					strokeWidth="2.5"
					strokeLinecap="round"
				/>
			</svg>
			<span style={{
				fontSize: 12,
				fontWeight: 500,
				color: "#94a3b8",
				letterSpacing: ".2px"
			}}>
				{text}
			</span>
			<style>{"@keyframes bw-spin { to { transform: rotate(360deg) } }"}</style>
		</div>
	);
}
