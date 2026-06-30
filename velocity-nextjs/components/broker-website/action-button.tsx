"use client";

import React from "react";
import { LightTooltipWrapper as TooltipWrapper } from "./tooltip-light";

/**
 * .aicon-style action button from the CRM prototype.
 * 28×28, 5px radius, light bg, slate icon. Hover fills indigo (or red when `danger`).
 */
export default function ActionButton({
	icon, title, danger, onClick
}: {
	icon: React.ReactNode;
	title: string;
	danger?: boolean;
	onClick?: () => void;
}) {
	return (
		<TooltipWrapper text={title} placement="top" delay={400}>
			<button
				type="button"
				onClick={onClick}
				className="flex items-center justify-center rounded-[5px] transition-all cursor-pointer"
				style={{
					width: 28,
					height: 28,
					background: "#f8f9fb",
					color: "#a0a8b8",
					border: "1px solid #dde1e8",
					flexShrink: 0
				}}
				onMouseEnter={(e) => {
					if (danger) {
						e.currentTarget.style.background = "#dc2626";
						e.currentTarget.style.borderColor = "#dc2626";
					}
					else {
						e.currentTarget.style.background = "#5a52e0";
						e.currentTarget.style.borderColor = "#5a52e0";
					}
					e.currentTarget.style.color = "#fff";
				}}
				onMouseLeave={(e) => {
					e.currentTarget.style.background = "#f8f9fb";
					e.currentTarget.style.borderColor = "#dde1e8";
					e.currentTarget.style.color = "#a0a8b8";
				}}
			>
				{icon}
			</button>
		</TooltipWrapper>
	);
}
