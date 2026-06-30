"use client";

import React from "react";
import {
	TooltipBubble,
	TooltipWrapper
} from "@/components/tooltip";

export function LightTooltipBubble(props: {
	text: string;
	anchorEl: HTMLElement;
	placement?: "top" | "bottom";
}) {
	return <TooltipBubble {...props} variant="light" />;
}

interface LightTooltipWrapperProps {
	text: string;
	placement?: "top" | "bottom";
	delay?: number;
	autoHideMs?: number;
	children: React.ReactElement;
}

export function LightTooltipWrapper(props: LightTooltipWrapperProps) {
	return <TooltipWrapper {...props} variant="light" />;
}
