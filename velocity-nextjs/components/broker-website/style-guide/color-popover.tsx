"use client";

import React, {
	useCallback, useEffect, useRef, useState
} from "react";
import ReactDOM from "react-dom";
import {
	hexToRgb, rgbToHex, rgbToHsb, hsbToRgb, lighten, brighten
} from "@/utils/color";

interface ColorPopoverProps {
	anchorEl: HTMLElement;
	initialColor: string;
	onChange: (hex: string) => void;
	onClose: () => void;
	accent?: string;
	swatchLightness?: number;
}

function transformSwatch(hex: string, lightness?: number): string {
	if (lightness === undefined || lightness <= 0) {
		return hex;
	}
	if (lightness > 75) {
		return brighten(hex, 2, 98, true);
	}
	return lighten(hex, lightness);
}

const SWATCHES = [
	"#000000", "#1E293B", "#5A52E0", "#3B82F6", "#10B981", "#F59E0B", "#EF4444", "#8B5CF6",
	"#FFFFFF", "#94A3B8", "#A78BFA", "#60A5FA", "#34D399", "#FBBF24", "#F87171", "#C084FC"
];

let _recentColors: string[] = [];

function normalizeHex(value: string): string | null {
	let h = value.trim().replace(/^#/, "");
	if (h.length === 3) {
		h = h.split("").map(c => c + c).join("");
	}
	if (!/^[0-9A-Fa-f]{6}$/.test(h)) {
		return null;
	}
	return "#" + h.toUpperCase();
}

function drawSVCanvas(canvas: HTMLCanvasElement, hue: number) {
	const ctx = canvas.getContext("2d");
	if (!ctx) {
		return;
	}
	const w = canvas.width;
	const h = canvas.height;
	ctx.clearRect(0, 0, w, h);
	ctx.fillStyle = `hsl(${hue}, 100%, 50%)`;
	ctx.fillRect(0, 0, w, h);
	const horizontal = ctx.createLinearGradient(0, 0, w, 0);
	horizontal.addColorStop(0, "rgba(255,255,255,1)");
	horizontal.addColorStop(1, "rgba(255,255,255,0)");
	ctx.fillStyle = horizontal;
	ctx.fillRect(0, 0, w, h);
	const vertical = ctx.createLinearGradient(0, 0, 0, h);
	vertical.addColorStop(0, "rgba(0,0,0,0)");
	vertical.addColorStop(1, "rgba(0,0,0,1)");
	ctx.fillStyle = vertical;
	ctx.fillRect(0, 0, w, h);
}

export default function ColorPopover({
	anchorEl, initialColor, onChange, onClose, accent = "#5a52e0", swatchLightness
}: ColorPopoverProps) {
	const seed = normalizeHex(initialColor) ?? "#FFFFFF";
	const [tab, setTab] = useState<"swatches" | "custom">("swatches");
	const [draft, setDraft] = useState<string>(seed);
	const [hexInput, setHexInput] = useState<string>(seed);
	const [recents] = useState<string[]>(_recentColors);

	const initialHsv = (() => {
		const rgb = hexToRgb(seed);
		const [h, s, v] = rgbToHsb(rgb[0], rgb[1], rgb[2]);
		return {
			h, s, v
		};
	})();
	const [hue, setHue] = useState(initialHsv.h);
	const [sv, setSv] = useState({
		s: initialHsv.s, v: initialHsv.v
	});

	const popoverRef = useRef<HTMLDivElement | null>(null);
	const canvasRef = useRef<HTMLCanvasElement | null>(null);
	const draggingSvRef = useRef(false);
	const draftRef = useRef(draft);
	draftRef.current = draft;

	const [pos, setPos] = useState<{ top: number; left: number; width: number; maxHeight: number } | null>(null);

	useEffect(() => {
		const reposition = () => {
			const rect = anchorEl.getBoundingClientRect();
			const margin = 8;
			const viewportW = document.documentElement.clientWidth;
			const viewportH = document.documentElement.clientHeight;
			const width = Math.min(Math.max(rect.width, 240), 280);
			const idealLeft = rect.left + (rect.width - width) / 2;
			const clampedLeft = Math.max(margin, Math.min(idealLeft, viewportW - width - margin));
			const spaceBelow = viewportH - rect.bottom - 8 - margin;
			const spaceAbove = rect.top - 8 - margin;
			const minBelow = 150;
			const flipUp = spaceBelow < minBelow && spaceAbove > spaceBelow;
			const maxHeight = Math.max(180, flipUp ? spaceAbove : spaceBelow);
			const top = flipUp
				? Math.max(margin, rect.top - 8 - maxHeight)
				: rect.bottom + 8;
			setPos({
				top,
				left: clampedLeft,
				width,
				maxHeight
			});
		};
		reposition();
		const raf = requestAnimationFrame(reposition);
		window.addEventListener("resize", reposition);
		document.addEventListener("scroll", reposition, true);
		return () => {
			cancelAnimationFrame(raf);
			window.removeEventListener("resize", reposition);
			document.removeEventListener("scroll", reposition, true);
		};
	}, [anchorEl, tab]);

	useEffect(() => {
		if (canvasRef.current && tab === "custom") {
			drawSVCanvas(canvasRef.current, hue);
		}
	}, [hue, tab]);

	useEffect(() => {
		const handler = (event: MouseEvent) => {
			if (popoverRef.current?.contains(event.target as Node)) {
				return;
			}
			if (anchorEl.contains(event.target as Node)) {
				return;
			}
			const hex = normalizeHex(draftRef.current);
			if (hex) {
				_recentColors = [hex, ..._recentColors.filter(c => c !== hex)].slice(0, 7);
			}
			onClose();
		};
		const timer = window.setTimeout(() => document.addEventListener("mousedown", handler, true), 0);
		return () => {
			window.clearTimeout(timer);
			document.removeEventListener("mousedown", handler, true);
		};
	}, [anchorEl, onClose]);

	const apply = useCallback((hex: string) => {
		const norm = normalizeHex(hex);
		if (!norm) {
			return;
		}
		setDraft(norm);
		setHexInput(norm);
		onChange(norm);
	}, [onChange]);

	const syncHsvFromHex = useCallback((hex: string) => {
		const norm = normalizeHex(hex);
		if (!norm) {
			return;
		}
		const rgb = hexToRgb(norm);
		const [h, s, v] = rgbToHsb(rgb[0], rgb[1], rgb[2]);
		setHue(h);
		setSv({
			s, v
		});
	}, []);

	const handleSvMove = useCallback((event: React.MouseEvent<HTMLCanvasElement>) => {
		const canvas = canvasRef.current;
		if (!canvas) {
			return;
		}
		const rect = canvas.getBoundingClientRect();
		const x = Math.max(0, Math.min(rect.width, event.clientX - rect.left));
		const y = Math.max(0, Math.min(rect.height, event.clientY - rect.top));
		const s = (x / rect.width) * 100;
		const v = (1 - y / rect.height) * 100;
		setSv({
			s, v
		});
		const [r, g, b] = hsbToRgb(hue, s, v);
		const hex = "#" + rgbToHex(Math.round(r), Math.round(g), Math.round(b));
		setDraft(hex);
		setHexInput(hex);
		onChange(hex);
	}, [hue, onChange]);

	if (!pos) {
		return null;
	}

	const tabButton = (key: "swatches" | "custom", label: string) => {
		const active = tab === key;
		return (
			<button
				type="button"
				onClick={() => {
					if (key === "custom") {
						syncHsvFromHex(draft);
					}
					setTab(key);
				}}
				style={{
					flex: 1,
					height: 32,
					fontSize: 11,
					fontWeight: active ? 700 : 600,
					textTransform: "uppercase",
					letterSpacing: ".06em",
					border: "none",
					background: active ? accent : "transparent",
					color: active ? "#ffffff" : "#64748b",
					cursor: "pointer",
					transition: "background .15s, color .15s"
				}}
			>
				{label}
			</button>
		);
	};

	return ReactDOM.createPortal(
		<div
			ref={popoverRef}
			onMouseDown={e => e.stopPropagation()}
			style={{
				position: "fixed",
				top: pos.top,
				left: pos.left,
				width: pos.width,
				maxHeight: pos.maxHeight,
				background: "#ffffff",
				border: "1px solid #d4d4e8",
				borderRadius: 8,
				boxShadow: "0 12px 32px rgba(15,23,42,.12)",
				zIndex: 9999,
				overflow: "hidden",
				display: "flex",
				flexDirection: "column"
			}}
		>
			<div
				className="sg-picker-header"
				style={{
					display: "flex",
					justifyContent: "flex-end",
					alignItems: "center",
					padding: "5px 5px",
					background: "#eef1f6",
					borderBottom: "1px solid #d4d4e8",
					flexShrink: 0
				}}
			>
				<button
					type="button"
					onClick={onClose}
					aria-label="Close color picker"
					style={{
						width: 22,
						height: 22,
						display: "flex",
						alignItems: "center",
						justifyContent: "center",
						background: "transparent",
						border: "none",
						borderRadius: 4,
						color: "#94a3b8",
						cursor: "pointer",
						padding: 0,
						transition: "background .15s, color .15s"
					}}
					onMouseEnter={(e) => {
						e.currentTarget.style.background = "rgba(15,23,42,.06)";
						e.currentTarget.style.color = "#475569";
					}}
					onMouseLeave={(e) => {
						e.currentTarget.style.background = "transparent";
						e.currentTarget.style.color = "#94a3b8";
					}}
				>
					<svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
						<path d="M2.5 2.5l7 7M9.5 2.5l-7 7" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
					</svg>
				</button>
			</div>
			<div style={{
				display: "flex", borderBottom: "1px solid #d4d4e8", flexShrink: 0
			}}>
				{tabButton("swatches", "Swatches")}
				<div style={{
					width: 1, background: "#d4d4e8"
				}} />
				{tabButton("custom", "Custom")}
			</div>

			<div className="spe-scroll-light" style={{
				padding: 12, flex: 1, overflowY: "auto", minHeight: 0
			}}>
				{tab === "swatches" ? (() => {
					const isAccent = swatchLightness !== undefined && swatchLightness > 75;
					const swatchesToShow = isAccent ? SWATCHES.slice(0, 7) : SWATCHES;
					const columns = isAccent ? 7 : 8;
					return (
						<div style={{
							display: "grid", gridTemplateColumns: `repeat(${columns}, 1fr)`, gap: 6
						}}>
							{swatchesToShow.map((swatch) => {
								const display = transformSwatch(swatch, swatchLightness);
								const isSelected = draft.toUpperCase() === display.toUpperCase();
								return (
									<button
										key={swatch}
										type="button"
										className={isAccent ? "sg-picker-accent-swatch" : "sg-picker-regular-swatch"}
										onClick={() => {
											apply(display);
											syncHsvFromHex(display);
										}}
										onMouseEnter={(e) => {
											e.currentTarget.style.transform = "scale(1.12)";
											e.currentTarget.style.boxShadow = "0 2px 6px rgba(15,23,42,.22)";
											e.currentTarget.style.zIndex = "1";
										}}
										onMouseLeave={(e) => {
											e.currentTarget.style.transform = "";
											e.currentTarget.style.boxShadow = "";
											e.currentTarget.style.zIndex = "";
										}}
										style={{
											width: "100%",
											aspectRatio: isAccent ? "0.35" : "1",
											borderRadius: 4,
											background: display,
											border: isSelected ? `2px solid ${accent}` : `1px solid ${isAccent ? swatch : "#d4d4e8"}`,
											cursor: "pointer",
											padding: 0,
											position: "relative",
											transition: "transform .12s ease, box-shadow .12s ease"
										}}
									/>
								);
							})}
						</div>
					);
				})() : (
					<div style={{
						display: "flex", flexDirection: "column", gap: 10
					}}>
						<div style={{
							height: 28, borderRadius: 4, background: draft, border: "1px solid #d4d4e8"
						}} />
						<div style={{ position: "relative" }}>
							<canvas
								ref={canvasRef}
								className="sg-picker-canvas"
								width={224}
								height={140}
								style={{
									width: "100%",
									height: 140,
									borderRadius: 4,
									border: "1px solid #d4d4e8",
									cursor: "crosshair",
									display: "block"
								}}
								onMouseDown={(e) => {
									e.preventDefault();
									draggingSvRef.current = true;
									handleSvMove(e);
								}}
								onMouseMove={(e) => {
									if (draggingSvRef.current) {
										handleSvMove(e);
									}
								}}
								onMouseUp={() => {
									draggingSvRef.current = false;
								}}
								onMouseLeave={() => {
									draggingSvRef.current = false;
								}}
							/>
							<div
								style={{
									position: "absolute",
									pointerEvents: "none",
									width: 12,
									height: 12,
									borderRadius: "50%",
									border: "2px solid #ffffff",
									boxShadow: "0 0 0 1px rgba(15,23,42,.4)",
									left: `calc(${(sv.s).toFixed(2)}% - 6px)`,
									top: `calc(${(100 - sv.v).toFixed(2)}% - 6px)`
								}}
							/>
						</div>
						<input
							type="range"
							min={0}
							max={360}
							value={Math.round(hue)}
							onChange={(e) => {
								const next = parseInt(e.target.value, 10) || 0;
								setHue(next);
								const [r, g, b] = hsbToRgb(next, sv.s, sv.v);
								const hex = "#" + rgbToHex(Math.round(r), Math.round(g), Math.round(b));
								setDraft(hex);
								setHexInput(hex);
								onChange(hex);
							}}
							style={{
								width: "100%",
								height: 12,
								appearance: "none",
								borderRadius: 4,
								border: "1px solid #d4d4e8",
								cursor: "pointer",
								background: "linear-gradient(to right, #ff0000 0%, #ffff00 17%, #00ff00 33%, #00ffff 50%, #0000ff 67%, #ff00ff 83%, #ff0000 100%)"
							}}
						/>
					</div>
				)}
			</div>

			<div style={{
				padding: "0 12px 12px", flexShrink: 0
			}}>
				<input
					type="text"
					value={hexInput}
					onChange={(e) => {
						const next = e.target.value.toUpperCase();
						setHexInput(next);
						const norm = normalizeHex(next);
						if (norm) {
							setDraft(norm);
							onChange(norm);
							syncHsvFromHex(norm);
						}
					}}
					onBlur={() => {
						const norm = normalizeHex(hexInput);
						if (norm) {
							setHexInput(norm);
							setDraft(norm);
							onChange(norm);
							syncHsvFromHex(norm);
						}
						else {
							setHexInput(draft);
						}
					}}
					maxLength={7}
					placeholder="#000000"
					style={{
						width: "100%",
						height: 32,
						borderRadius: 6,
						border: "1px solid #d4d4e8",
						fontSize: 12,
						fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
						textAlign: "center",
						color: "#334155",
						background: "#ffffff",
						outline: "none",
						padding: "0 8px"
					}}
				/>
			</div>

			{recents.length > 0 && (
				<div className="sg-picker-recents" style={{
					padding: "0 12px 12px", flexShrink: 0
				}}>
					<div style={{
						fontSize: 9, fontWeight: 600, letterSpacing: ".06em", textTransform: "uppercase", color: "#94a3b8", marginBottom: 6
					}}>
						Recent
					</div>
					<div style={{
						display: "flex", gap: 6
					}}>
						{recents.slice(0, 7).map((color) => {
							const isSelected = draft.toUpperCase() === color.toUpperCase();
							return (
								<button
									key={color}
									type="button"
									title={color}
									onClick={() => {
										apply(color);
										syncHsvFromHex(color);
									}}
									style={{
										width: 24,
										height: 24,
										borderRadius: 4,
										background: color,
										border: isSelected ? `2px solid ${accent}` : "1px solid #d4d4e8",
										cursor: "pointer",
										padding: 0
									}}
								/>
							);
						})}
					</div>
				</div>
			)}
		</div>,
		document.body
	);
}
