"use client";

import React from "react";
import {
	useAppDispatch, useAppSelector
} from "@/store/hooks";
import { brokerWebsiteActions } from "@/store/slices/BrokerWebsite/BrokerWebsiteState";
import type { BrokerWebsiteTheme } from "../theme";
import { defaultTheme } from "../theme";
import { PAGE_TYPE_AVAILABLE_KEYS } from "./page-style-config";

export interface PageType {
	id: string;
	label: string;
}

export const PAGE_TYPES: PageType[] = [
	{
		id: "homepage", label: "Homepage"
	},
	{
		id: "listingresults", label: "Property Results"
	},
	{
		id: "listingdetails", label: "Property Details"
	},
	{
		id: "agentresults", label: "Agent Results"
	},
	{
		id: "associatedetails", label: "Agent Profile"
	},
	{
		id: "officeresults", label: "Office Results"
	},
	{
		id: "officedetails", label: "Office Profile"
	},
	{
		id: "aboutus", label: "About Us"
	}
];

export function getPreviewerSlug(pageTypeId: string): string | undefined {
	if (pageTypeId === "homepage") {
		return undefined;
	}
	return pageTypeId;
}

interface PageTypeTabsProps {
	theme?: BrokerWebsiteTheme;
}

export default function PageTypeTabs({ theme = defaultTheme }: PageTypeTabsProps) {
	const t = theme;
	const dispatch = useAppDispatch();
	const active = useAppSelector(s => s.brokerWebsite.activePageType);
	const hoveredStyleKey = useAppSelector(s => s.brokerWebsite.hoveredStyleKey);

	return (
		<div
			style={{
				display: "grid",
				gridTemplateColumns: "repeat(4, 1fr)",
				border: "1px solid #d5d9e2",
				borderRadius: 6,
				overflow: "hidden",
				marginBottom: 16,
				background: "#ffffff"
			}}
		>
			{PAGE_TYPES.map((page, index) => {
				const isActive = active === page.id;
				const isLastInRow = (index + 1) % 4 === 0;
				const isInBottomRow = index >= 4;
				const sharesHoveredKey = hoveredStyleKey
					? (PAGE_TYPE_AVAILABLE_KEYS[page.id] ?? []).includes(hoveredStyleKey)
					: false;
				const isHighlighted = sharesHoveredKey && !isActive;
				const HIGHLIGHT_ORANGE = "#f59e0b";
				const HIGHLIGHT_ORANGE_BG = "#fff7ed";
				const HIGHLIGHT_ORANGE_TEXT = "#b45309";
				return (
					<button
						key={page.id}
						type="button"
						onClick={() => dispatch(brokerWebsiteActions.setActivePageType(page.id))}
						style={{
							padding: "12px 8px",
							fontSize: 11,
							fontWeight: isActive || isHighlighted ? 700 : 600,
							letterSpacing: ".04em",
							textTransform: "uppercase",
							border: "none",
							borderRight: isLastInRow ? "none" : "1px solid #d5d9e2",
							borderTop: isInBottomRow ? "1px solid #d5d9e2" : "none",
							background: isActive ? t.accent : (isHighlighted ? HIGHLIGHT_ORANGE_BG : "#ffffff"),
							color: isActive ? "#ffffff" : (isHighlighted ? HIGHLIGHT_ORANGE_TEXT : "#64748b"),
							boxShadow: isHighlighted ? `inset 0 -3px 0 ${HIGHLIGHT_ORANGE}` : "none",
							cursor: "pointer",
							transition: "background .15s, color .15s, box-shadow .15s"
						}}
						onMouseEnter={(e) => {
							if (!isActive && !isHighlighted) {
								e.currentTarget.style.background = "#f5f3ff";
								e.currentTarget.style.color = t.accent;
							}
						}}
						onMouseLeave={(e) => {
							if (!isActive && !isHighlighted) {
								e.currentTarget.style.background = "#ffffff";
								e.currentTarget.style.color = "#64748b";
							}
						}}
					>
						{page.label}
					</button>
				);
			})}
		</div>
	);
}
