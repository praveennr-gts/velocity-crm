"use client";

import React, { useEffect } from "react";
import ReactDOM from "react-dom";

type ToastPosition = "top-right" | "top-left" | "bottom-right" | "bottom-left";

interface ToastProps {
	message: string;
	onDone: () => void;
	duration?: number;
	type?: "success" | "error";
	position?: ToastPosition;
}

export default function Toast({
	message,
	onDone,
	duration = 2500,
	type = "success",
	position = "top-right"
}: ToastProps) {
	useEffect(() => {
		const timer = setTimeout(onDone, duration);
		return () => clearTimeout(timer);
	// eslint-disable-next-line react-hooks/exhaustive-deps
	}, []);

	const iconColor = type === "success" ? "#22c55e" : "#ef4444";
	const icon = type === "success"
		? <polyline points="20 6 9 17 4 12" />
		: <><line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" /></>;

	return ReactDOM.createPortal(
		<div style={{
			position: "fixed",
			...(position === "top-right" ? {
				top: 24, right: 24
			} :
				position === "top-left" ? {
					top: 24, left: 24
				} :
					position === "bottom-left" ? {
						bottom: 24, left: 24
					} :
						{
							bottom: 24, right: 24
						}),
			background: "#1e293b",
			color: "#fff",
			padding: "12px 20px",
			borderRadius: 8,
			fontSize: 12,
			fontWeight: 600,
			display: "flex",
			alignItems: "center",
			gap: 8,
			boxShadow: "0 8px 24px rgba(0,0,0,.25)",
			zIndex: 2000,
			animation: `${position.startsWith("top") ? "toastInDown" : "toastInUp"} .3s ease-out`
		}}>
			<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke={iconColor} strokeWidth="2.5" strokeLinecap="round">
				{icon}
			</svg>
			{message}
			<style>{`
				@keyframes toastInUp{from{opacity:0;transform:translateY(12px)}to{opacity:1;transform:translateY(0)}}
				@keyframes toastInDown{from{opacity:0;transform:translateY(-12px)}to{opacity:1;transform:translateY(0)}}
			`}</style>
		</div>,
		document.body
	);
}
