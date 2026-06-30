"use client";

import React, {
	useState, useRef, useEffect, useCallback
} from "react";
import ReactDOM from "react-dom";

export type TooltipVariant = "dark" | "light";

export function TooltipBubble({
	text, anchorEl, placement = "top", variant = "dark"
}: {
	text: string;
	anchorEl: HTMLElement;
	placement?: "top" | "bottom";
	variant?: TooltipVariant;
}) {
	const rect = anchorEl.getBoundingClientRect();
	const centerX = rect.left + rect.width / 2;
	const offset = variant === "light" ? 8 : 10;

	const posStyle: React.CSSProperties =
		placement === "top"
			? {
				bottom: window.innerHeight - rect.top + offset,
				left: centerX,
				transform: "translateX(-50%)"
			}
			: {
				top: rect.bottom + offset,
				left: centerX,
				transform: "translateX(-50%)"
			};

	const isLight = variant === "light";
	const bubbleStyle: React.CSSProperties = isLight
		? {
			background: "#fff",
			border: "1px solid #d1d5db",
			padding: "5px 10px",
			borderRadius: 4,
			fontSize: 11,
			fontWeight: 400,
			color: "#94a3b8",
			boxShadow: "0 2px 8px rgba(0,0,0,.08)",
			lineHeight: 1.3,
			whiteSpace: "nowrap"
		}
		: {
			background: "#1c1822",
			padding: "5px 10px",
			borderRadius: 5,
			fontSize: 11,
			fontWeight: 500,
			color: "#e0dce6",
			letterSpacing: "0.02em",
			boxShadow: "0 2px 10px rgba(0,0,0,.28), 0 0 0 1px rgba(255,255,255,.08), 0 0 12px rgba(255,255,255,.06)",
			lineHeight: 1.2,
			whiteSpace: "nowrap"
		};

	return ReactDOM.createPortal(
		<div style={{
			position: "fixed",
			...posStyle,
			whiteSpace: "nowrap",
			pointerEvents: "none",
			zIndex: 99999
		}}>
			<div style={{ position: "relative" }}>
				<div style={bubbleStyle}>{text}</div>
				{isLight ? (
					<>
						<div style={{
							position: "absolute",
							left: "50%",
							transform: "translateX(-50%)",
							...(placement === "top"
								? {
									bottom: -5,
									borderLeft: "5px solid transparent",
									borderRight: "5px solid transparent",
									borderTop: "5px solid #d1d5db"
								}
								: {
									top: -5,
									borderLeft: "5px solid transparent",
									borderRight: "5px solid transparent",
									borderBottom: "5px solid #d1d5db"
								}
							),
							width: 0,
							height: 0
						}} />
						<div style={{
							position: "absolute",
							left: "50%",
							transform: "translateX(-50%)",
							...(placement === "top"
								? {
									bottom: -4,
									borderLeft: "5px solid transparent",
									borderRight: "5px solid transparent",
									borderTop: "5px solid #fff"
								}
								: {
									top: -4,
									borderLeft: "5px solid transparent",
									borderRight: "5px solid transparent",
									borderBottom: "5px solid #fff"
								}
							),
							width: 0,
							height: 0
						}} />
					</>
				) : (
					<div style={placement === "top"
						? {
							position: "absolute",
							bottom: -4,
							left: "50%",
							marginLeft: -4,
							width: 8,
							height: 8,
							background: "#1c1822",
							transform: "rotate(45deg)",
							boxShadow: "1px 1px 2px rgba(0,0,0,.18)"
						}
						: {
							position: "absolute",
							top: -4,
							left: "50%",
							marginLeft: -4,
							width: 8,
							height: 8,
							background: "#1c1822",
							transform: "rotate(45deg)",
							boxShadow: "-1px -1px 2px rgba(0,0,0,.18)"
						}
					} />
				)}
			</div>
		</div>,
		document.body
	);
}

export function useTooltip(delay = 800, autoHideMs = 2200) {
	const [show, setShow] = useState(false);
	const enterTimer = useRef<ReturnType<typeof setTimeout>>();
	const hideTimer = useRef<ReturnType<typeof setTimeout>>();

	const onEnter = useCallback(() => {
		clearTimeout(hideTimer.current);
		enterTimer.current = setTimeout(() => {
			setShow(true);
			if (autoHideMs > 0) {
				hideTimer.current = setTimeout(() => setShow(false), autoHideMs);
			}
		}, delay);
	}, [delay, autoHideMs]);

	const onLeave = useCallback(() => {
		clearTimeout(enterTimer.current);
		clearTimeout(hideTimer.current);
		setShow(false);
	}, []);

	useEffect(() => () => {
		clearTimeout(enterTimer.current);
		clearTimeout(hideTimer.current);
	}, []);

	return {
		show,
		onEnter,
		onLeave
	};
}

interface TooltipWrapperProps {
	text: string;
	placement?: "top" | "bottom";
	delay?: number;
	autoHideMs?: number;
	variant?: TooltipVariant;
	children: React.ReactElement;
}

export function TooltipWrapper({
	text,
	placement = "top",
	delay,
	autoHideMs = 2200,
	variant = "dark",
	children
}: TooltipWrapperProps) {
	const resolvedDelay = delay ?? (variant === "light" ? 550 : 800);
	const [anchorElement, setAnchorElement] = useState<HTMLElement | null>(null);
	const tooltip = useTooltip(resolvedDelay, autoHideMs);

	const existingRef = (children as any).ref;
	const mergedRef = useCallback((el: HTMLElement | null) => {
		setAnchorElement(el);
		if (typeof existingRef === "function") {
			existingRef(el);
		}
		else if (existingRef && typeof existingRef === "object") {
			(existingRef as React.MutableRefObject<HTMLElement | null>).current = el;
		}
	}, [existingRef]);

	return (
		<>
			{React.cloneElement(children, {
				ref: mergedRef,
				onMouseEnter: (e: React.MouseEvent) => {
					tooltip.onEnter();
					children.props.onMouseEnter?.(e);
				},
				onMouseLeave: (e: React.MouseEvent) => {
					tooltip.onLeave();
					children.props.onMouseLeave?.(e);
				}
			} as any)}
			{tooltip.show && anchorElement && (
				<TooltipBubble text={text} anchorEl={anchorElement} placement={placement} variant={variant} />
			)}
		</>
	);
}
