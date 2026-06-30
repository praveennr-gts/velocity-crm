"use client";

import React, {
	useState, useEffect, useLayoutEffect, useRef
} from "react";
import ReactDOM from "react-dom";
import { TooltipWrapper } from "@/components/tooltip";

export const DROPDOWN_CLOSE_EVENT = "spe-dropdown-close";

type DropdownVariant = "dark" | "light";

interface DropdownOption {
	value: string;
	label: string;
	indent?: number;
	leading?: React.ReactNode;
	trailing?: React.ReactNode;
	tooltip?: string;
	isHeader?: boolean;
	disabled?: boolean;
}

const VARIANTS: Record<DropdownVariant, {
	wrapBorder: string;
	wrapBg: string;
	triggerBase: string;
	triggerHover: string;
	triggerText: string;
	chevron: string;
	panelBg: string;
	panelBorder: string;
	divider: string;
	rowBase: string;
	rowHover: string;
	rowSelected: string;
	rowText: string;
}> = {
	dark: {
		wrapBorder: "#362f44",
		wrapBg: "#14111a",
		triggerBase: "bg-transparent text-white hover:bg-[#241f2c]",
		triggerHover: "#241f2c",
		triggerText: "text-white",
		chevron: "text-white/70",
		panelBg: "#14111a",
		panelBorder: "#362f44",
		divider: "#362f44",
		rowBase: "text-white hover:bg-[#241f2c]",
		rowHover: "#241f2c",
		rowSelected: "bg-[#362f44]",
		rowText: "text-white"
	},
	light: {
		wrapBorder: "#d4d4e8",
		wrapBg: "#ffffff",
		triggerBase: "bg-white text-[#334155] hover:bg-[#f5f3ff]",
		triggerHover: "#f5f3ff",
		triggerText: "text-[#334155]",
		chevron: "text-[#94a3b8]",
		panelBg: "#ffffff",
		panelBorder: "#d4d4e8",
		divider: "#e8eaef",
		rowBase: "text-[#334155] hover:bg-[#f5f3ff]",
		rowHover: "#f5f3ff",
		rowSelected: "bg-[#e0e7ff]",
		rowText: "text-[#334155]"
	}
};

export default function Dropdown({
	label, options, value, onChange, squareBottom = false, fontPreview = false, maxHeight, variant = "dark", footer, height = 40, disabled = false, className, panelClassName, hideTriggerLeading = false, panelExpandX = 0, panelBoundsSelector
}: {
	label: string;
	options: DropdownOption[];
	value: string;
	onChange: (v: string) => void;
	squareBottom?: boolean;
	fontPreview?: boolean;
	maxHeight?: number;
	variant?: DropdownVariant;
	footer?: React.ReactNode;
	height?: number;
	disabled?: boolean;
	className?: string;
	panelClassName?: string;
	hideTriggerLeading?: boolean;
	panelExpandX?: number;
	panelBoundsSelector?: string;
}) {
	const v = VARIANTS[variant];
	const [open, setOpen] = useState(false);
	const [panelPos, setPanelPos] = useState<{ top: number; left: number; width: number } | null>(null);
	const [openUpward, setOpenUpward] = useState(false);
	const instanceId = useRef(Math.random().toString(36));
	const wrapperRef = useRef<HTMLDivElement>(null);
	const triggerRef = useRef<HTMLDivElement>(null);
	const panelRef = useRef<HTMLDivElement>(null);
	const scrollRef = useRef<HTMLDivElement>(null);

	useLayoutEffect(() => {
		if (!open || !triggerRef.current) {
			return;
		}
		const update = () => {
			const rect = triggerRef.current!.getBoundingClientRect();
			const boundsEl = panelBoundsSelector ? triggerRef.current!.closest(panelBoundsSelector) : null;
			const boundsRect = boundsEl ? boundsEl.getBoundingClientRect() : rect;
			const measuredHeight = panelRef.current?.getBoundingClientRect().height;
			const estimatedHeight = options.length * Math.max(28, height - 4) + 8;
			const panelHeight = Math.min(maxHeight ?? estimatedHeight, measuredHeight ?? estimatedHeight);
			const spaceBelow = window.innerHeight - rect.bottom;
			const spaceAbove = rect.top;
			const flipUp = spaceBelow < panelHeight && spaceAbove > spaceBelow;
			setOpenUpward(flipUp);
			const roundedLeft = Math.round(boundsRect.left - (boundsEl ? 0 : panelExpandX));
			const roundedRight = Math.round(boundsRect.right + (boundsEl ? 0 : panelExpandX));
			const roundedWidth = roundedRight - roundedLeft;
			if (flipUp) {
				const cappedHeight = Math.min(panelHeight, spaceAbove - 8);
				setPanelPos({
					top: Math.round(rect.top - cappedHeight + 1),
					left: roundedLeft,
					width: roundedWidth
				});
			}
			else {
				setPanelPos({
					top: Math.round(rect.bottom - 1),
					left: roundedLeft,
					width: roundedWidth
				});
			}
		};
		update();
		const raf = requestAnimationFrame(update);
		window.addEventListener("scroll", update, true);
		window.addEventListener("resize", update);
		return () => {
			cancelAnimationFrame(raf);
			window.removeEventListener("scroll", update, true);
			window.removeEventListener("resize", update);
		};
	}, [open, maxHeight, options.length, height, panelExpandX, panelBoundsSelector]);

	useEffect(() => {
		if (!open || !scrollRef.current) {
			return;
		}
		const selectedEl = scrollRef.current.querySelector<HTMLElement>("[data-selected=\"true\"]");
		selectedEl?.scrollIntoView({ block: "nearest" });
	}, [open]);

	useEffect(() => {
		const handler = (e: Event) => {
			if ((e as CustomEvent).detail !== instanceId.current) {
				setOpen(false);
			}
		};
		document.addEventListener(DROPDOWN_CLOSE_EVENT, handler);
		return () => document.removeEventListener(DROPDOWN_CLOSE_EVENT, handler);
	}, []);

	useEffect(() => {
		if (!open) {
			return;
		}
		const handler = (e: MouseEvent) => {
			const t = e.target as Node;
			const insideTrigger = wrapperRef.current?.contains(t);
			const insidePanel = panelRef.current?.contains(t);
			if (!insideTrigger && !insidePanel) {
				setOpen(false);
			}
		};
		document.addEventListener("mousedown", handler);
		return () => document.removeEventListener("mousedown", handler);
	}, [open]);

	const toggle = () => {
		if (disabled) {
			return;
		}
		const next = !open;
		if (next) {
			document.dispatchEvent(new CustomEvent(DROPDOWN_CLOSE_EVENT, { detail: instanceId.current }));
		}
		setOpen(next);
	};

	const selectedFont = fontPreview ? options.find(o => o.value === value)?.value : undefined;
	const selectedLeading = options.find(o => o.value === value)?.leading;
	const selectedTrailing = options.find(o => o.value === value)?.trailing;
	const hasAnyTrailing = options.some(o => o.trailing !== undefined && o.trailing !== null);
	const rowPaddingRight = hasAnyTrailing ? 40 : 12;

	return (
		<div className={`relative ${className ?? ""}`} ref={wrapperRef} aria-disabled={disabled} data-open={open ? "true" : undefined}>
			<div
				ref={triggerRef}
				className="w-full p-0"
				style={{
					height,
					border: `1px solid ${v.wrapBorder}`,
					background: v.wrapBg,
					borderRadius: open
						? (openUpward ? "0 0 6px 6px" : "6px 6px 0 0")
						: (squareBottom ? "6px 6px 0 0" : "6px"),
					opacity: disabled ? 0.5 : 1
				}}
			>
				<button
					type="button"
					disabled={disabled}
					className={`relative flex h-full w-full items-center gap-2 px-3 pr-10 text-[12px] font-normal outline-none ${v.triggerBase} ${open ? (openUpward ? "rounded-b-[5px] rounded-t-none" : "rounded-t-[5px] rounded-b-none") : "rounded-[5px]"} ${disabled ? "cursor-not-allowed" : ""}`}
					onClick={toggle}
					style={selectedFont ? { fontFamily: selectedFont } : undefined}
				>
					{selectedLeading && !hideTriggerLeading && (
						<span className="flex items-center flex-shrink-0">{selectedLeading}</span>
					)}
					<span className="flex-1 text-left truncate">{label}</span>
					{selectedTrailing && (
						<span className="flex items-center flex-shrink-0">{selectedTrailing}</span>
					)}
					<span className={`pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 ${v.chevron}`}>
						<svg width="14" height="14" viewBox="0 0 20 20" fill="none"><path d="M5 7.5L10 12.5L15 7.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
					</span>
				</button>
			</div>
			{open && panelPos && typeof document !== "undefined" && ReactDOM.createPortal(
				<div
					ref={panelRef}
					className={`overflow-hidden shadow-[0_18px_55px_rgba(0,0,0,.12)] ${openUpward ? "rounded-t-md rounded-b-none border-b-0" : "rounded-b-md rounded-t-none border-t-0"} ${panelClassName ?? ""}`}
					style={{
						position: "fixed",
						top: panelPos.top,
						left: panelPos.left,
						width: panelPos.width,
						zIndex: 10000,
						border: `1px solid ${v.panelBorder}`,
						borderTop: openUpward ? `1px solid ${v.panelBorder}` : "none",
						borderBottom: openUpward ? "none" : `1px solid ${v.panelBorder}`,
						background: v.panelBg,
						display: "flex",
						flexDirection: openUpward ? "column-reverse" : "column"
					}}
				>
					<div className="h-px w-full" style={{ background: v.divider }} />
					<div
						ref={scrollRef}
						className={maxHeight ? `${variant === "light" ? "spe-scroll-light" : "spe-scroll"} overflow-y-auto` : ""}
						style={maxHeight ? { maxHeight } : undefined}
					>
						{options.map((opt, idx) => {
							if (opt.isHeader) {
								return (
									<React.Fragment key={`h-${idx}-${opt.value}`}>
										<div
											className="text-[11px] font-semibold uppercase"
											style={{
												color: "#94a3b8",
												background: variant === "light" ? "#eef1f6" : "rgba(255,255,255,.04)",
												letterSpacing: ".5px",
												padding: "8px 12px",
												borderTop: (variant === "light" && idx > 0) ? "1px solid #e8eaef" : "none",
												borderBottom: variant === "light" ? "1px solid #e8eaef" : "none"
											}}
										>
											{opt.label}
										</div>
									</React.Fragment>
								);
							}
							const depth = opt.indent || 0;
							const showLines = variant === "light" && depth > 0;
							const nextOpt = options[idx + 1];
							const showDivider = idx < options.length - 1 && !nextOpt?.isHeader;
							const rowMinHeight = Math.max(28, height - 4);
							const rowButton = (
								<button
									type="button"
									data-selected={value === opt.value ? "true" : undefined}
									disabled={opt.disabled}
									className={`relative flex w-full items-center text-[12px] ${v.rowBase} ${value === opt.value ? v.rowSelected : ""} ${opt.disabled ? "opacity-40 cursor-not-allowed" : ""}`}
									style={{
										minHeight: rowMinHeight,
										paddingLeft: 12 + depth * 14,
										paddingRight: rowPaddingRight,
										...(fontPreview ? { fontFamily: opt.value } : {})
									}}
									onClick={() => {
										if (opt.disabled) {
											return;
										}
										onChange(opt.value); setOpen(false);
									}}>
									{showLines && (
										<span
											style={{
												position: "absolute",
												left: 14,
												top: "50%",
												width: depth * 14 - 4,
												height: 1,
												background: v.divider,
												pointerEvents: "none"
											}}
										/>
									)}
									{opt.leading && (
										<span className="flex items-center flex-shrink-0 mr-2">{opt.leading}</span>
									)}
									<span className="flex-1 text-left truncate">{opt.label}</span>
									{opt.trailing && (
										<span className="flex items-center flex-shrink-0 ml-2">{opt.trailing}</span>
									)}
								</button>
							);
							return (
								<React.Fragment key={`opt-${idx}-${opt.value}`}>
									{opt.tooltip ? (
										<TooltipWrapper text={opt.tooltip} variant={variant} placement="top" autoHideMs={0}>
											{rowButton}
										</TooltipWrapper>
									) : rowButton}
									{showDivider && (
										<div className="h-px w-full" style={{ background: v.divider }} />
									)}
								</React.Fragment>
							);
						})}
					</div>
					{footer && (
						<div style={{ borderTop: `1px solid ${v.divider}` }}>
							{footer}
						</div>
					)}
				</div>,
				document.body
			)}
		</div>
	);
}
