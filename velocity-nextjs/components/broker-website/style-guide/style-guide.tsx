"use client";

import React, {
	useCallback, useEffect, useMemo, useRef, useState
} from "react";
import {
	useAppDispatch, useAppSelector
} from "@/store/hooks";
import { brokerWebsiteActions } from "@/store/slices/BrokerWebsite/BrokerWebsiteState";
import {
	generateFourColorChain, hexToComplimentary, hexToRgb
} from "@/utils/color";
import { getFontOptions } from "@/utils/broker-website-fonts";
import Dropdown from "@/components/dropdown";
import type { BrokerWebsiteTheme } from "../theme";
import { defaultTheme } from "../theme";
import Toast from "../toast";
import { LightTooltipWrapper } from "../tooltip-light";
import { vWebsiteStudioApi } from "@/lib/crm/client";
import ColorPopover from "./color-popover";
import PageTypeTabs from "./page-type-tabs";

interface StyleGuideProps {
	theme?: BrokerWebsiteTheme;
}

type SlotMode = "mono" | "comp" | "custom";

const SLOT_LABELS = ["Primary", "Secondary", "Tertiary", "Accent"];
// Legacy `settings.styleGuideColors[*].percent` — used in the chip tooltips so the value is informational.
const SLOT_PERCENTS = [100, 25, 50, 95];
const NON_PRIMARY_MODES: { value: SlotMode; label: string }[] = [
	{
		value: "mono", label: "Mono"
	},
	{
		value: "comp", label: "Comp"
	},
	{
		value: "custom", label: "Custom"
	}
];
const FALLBACK_COLORS = ["#5a52e0", "#9b95ec", "#cdc9f5", "#f5f3ff"];

function eqHex(a?: string, b?: string): boolean {
	return (a ?? "").toLowerCase() === (b ?? "").toLowerCase();
}

function isDarkColor(hex: string): boolean {
	const [r, g, b] = hexToRgb(hex);
	// YIQ luminance threshold
	return (r * 299 + g * 587 + b * 114) / 1000 < 140;
}

function deriveModesFromColors(colors: string[]): SlotMode[] {
	if (!colors[0]) {
		return ["custom", "custom", "custom", "custom"];
	}
	const monoChain = generateFourColorChain(colors[0]);
	return colors.slice(0, 4).map((value, slot) => {
		if (slot === 0) {
			return "custom";
		}
		const mono = monoChain[slot];
		const comp = hexToComplimentary(mono);
		if (eqHex(value, mono)) {
			return "mono";
		}
		if (eqHex(value, comp)) {
			return "comp";
		}
		return "custom";
	});
}

function recomputeSlotForMode(slot: number, mode: SlotMode, primary: string, fallback: string): string {
	if (mode === "custom") {
		return fallback;
	}
	const monoChain = generateFourColorChain(primary);
	const mono = monoChain[slot];
	return mode === "mono" ? mono : hexToComplimentary(mono);
}

export default function StyleGuide({ theme = defaultTheme }: StyleGuideProps) {
	const t = theme;
	const dispatch = useAppDispatch();

	const templates = useAppSelector(s => s.brokerWebsite.templates);
	const activeTemplate = useMemo(
		() => templates.find(tpl => tpl.IsCurrentTemplate && tpl.UserTheme) ?? null,
		[templates]
	);

	const [colors, setColors] = useState<string[]>([]);
	const [modes, setModes] = useState<SlotMode[]>(["custom", "custom", "custom", "custom"]);
	// Remembered "Custom" color per slot — persists when the user toggles to Mono/Comp and back.
	const [customColors, setCustomColors] = useState<string[]>([]);
	const [customColorSet, setCustomColorSet] = useState<boolean[]>([false, false, false, false]);
	const [primaryFont, setPrimaryFont] = useState<string>("");
	const [secondaryFont, setSecondaryFont] = useState<string>("");
	const [pickerSlot, setPickerSlot] = useState<number | null>(null);
	const [pendingCustomRevert, setPendingCustomRevert] = useState<{ slot: number; prevMode: SlotMode } | null>(null);
	const [isNarrow, setIsNarrow] = useState(false);

	useEffect(() => {
		const mq = window.matchMedia("(max-width: 1599px)");
		setIsNarrow(mq.matches);
		const handler = (e: MediaQueryListEvent) => setIsNarrow(e.matches);
		mq.addEventListener("change", handler);
		return () => mq.removeEventListener("change", handler);
	}, []);
	const [saving, setSaving] = useState(false);
	const [toast, setToast] = useState<{ message: string; type: "success" | "error" } | null>(null);

	const swatchRefs = useRef<Array<HTMLButtonElement | null>>([]);
	const fontOptions = useMemo(() => getFontOptions(), []);

	useEffect(() => {
		if (!activeTemplate) {
			return;
		}
		const initialColors = activeTemplate.Colors?.length === 4
			? [...activeTemplate.Colors]
			: [...FALLBACK_COLORS];
		setColors(initialColors);
		setModes(deriveModesFromColors(initialColors));
		setCustomColors([...initialColors]);
		setCustomColorSet([false, false, false, false]);
		setPrimaryFont(activeTemplate.Fonts?.PrimaryFont || "Arial");
		setSecondaryFont(activeTemplate.Fonts?.SecondaryFont || "Arial");
	}, [activeTemplate?.TemplateId]);

	useEffect(() => {
		if (colors.length !== 4) {
			return;
		}
		dispatch(brokerWebsiteActions.setLivePreviewCSS({
			colors,
			primaryFont,
			secondaryFont
		}));
	}, [colors, primaryFont, secondaryFont, dispatch]);

	useEffect(() => () => {
		dispatch(brokerWebsiteActions.clearLivePreviewCSS());
	}, [dispatch]);

	const isDirty = useMemo(() => {
		if (!activeTemplate || colors.length !== 4) {
			return false;
		}
		const colorsChanged = (activeTemplate.Colors || []).join("|").toLowerCase() !== colors.join("|").toLowerCase();
		const primaryChanged = (activeTemplate.Fonts?.PrimaryFont || "") !== primaryFont;
		const secondaryChanged = (activeTemplate.Fonts?.SecondaryFont || "") !== secondaryFont;
		return colorsChanged || primaryChanged || secondaryChanged;
	}, [activeTemplate, colors, primaryFont, secondaryFont]);

	const handlePrimaryColorChange = useCallback((hex: string) => {
		setColors((prev) => {
			const next = [hex, prev[1] ?? FALLBACK_COLORS[1], prev[2] ?? FALLBACK_COLORS[2], prev[3] ?? FALLBACK_COLORS[3]];
			for (let slot = 1; slot < 4; slot++) {
				const mode = modes[slot];
				if (mode !== "custom") {
					next[slot] = recomputeSlotForMode(slot, mode, hex, next[slot]);
				}
			}
			return next;
		});
	}, [modes]);

	const handleSlotColorChange = useCallback((slot: number, hex: string) => {
		if (slot === 0) {
			handlePrimaryColorChange(hex);
			return;
		}
		setColors(prev => prev.map((c, i) => (i === slot ? hex : c)));
		setModes(prev => prev.map((m, i) => (i === slot ? "custom" : m)));
		setCustomColors(prev => prev.map((c, i) => (i === slot ? hex : c)));
		setCustomColorSet(prev => prev.map((flag, i) => (i === slot ? true : flag)));
		setPendingCustomRevert(null);
	}, [handlePrimaryColorChange]);

	const handleModeChange = useCallback((slot: number, mode: SlotMode) => {
		setModes(prev => prev.map((m, i) => (i === slot ? mode : m)));
		setColors((prev) => {
			const next = [...prev];
			if (mode === "custom") {
				next[slot] = customColors[slot] || prev[slot];
			}
			else {
				next[slot] = recomputeSlotForMode(slot, mode, prev[0], prev[slot]);
			}
			return next;
		});
	}, [customColors]);

	const handleSave = async () => {
		if (!activeTemplate || !isDirty) {
			return;
		}
		setSaving(true);
		try {
			const updated = {
				...activeTemplate,
				Colors: colors,
				Fonts: {
					PrimaryFont: primaryFont, SecondaryFont: secondaryFont
				}
			};
			const payload = {
				title: activeTemplate.Title,
				primaryColor: colors[0],
				secondaryColor: colors[1],
				tertiaryColor: colors[2],
				accentColor: colors[3],
				primaryFont,
				secondaryFont,
				sections: activeTemplate.Sections,
				previewImage: activeTemplate.PreviewImage,
				userTheme: activeTemplate.UserTheme
			};
			const data = await vWebsiteStudioApi.saveBrokerHomepageTemplate(payload, activeTemplate.TemplateId) as any;
			if (data?.status) {
				dispatch(brokerWebsiteActions.upsertTemplate(updated));
				dispatch(brokerWebsiteActions.clearLivePreviewCSS());
				dispatch(brokerWebsiteActions.bumpPreviewVersion());
				setToast({
					message: "Style saved", type: "success"
				});
				return;
			}
			setToast({
				message: "Failed to save style", type: "error"
			});
		}
		catch {
			setToast({
				message: "Failed to save style", type: "error"
			});
		}
		finally {
			setSaving(false);
		}
	};

	const handleReset = () => {
		if (!activeTemplate) {
			return;
		}
		const initialColors = activeTemplate.Colors?.length === 4
			? [...activeTemplate.Colors]
			: [...FALLBACK_COLORS];
		setColors(initialColors);
		setModes(deriveModesFromColors(initialColors));
		setCustomColors([...initialColors]);
		setCustomColorSet([false, false, false, false]);
		setPrimaryFont(activeTemplate.Fonts?.PrimaryFont || "Arial");
		setSecondaryFont(activeTemplate.Fonts?.SecondaryFont || "Arial");
		dispatch(brokerWebsiteActions.clearLivePreviewCSS());
	};

	if (!activeTemplate) {
		return (
			<div
				className="rounded-lg p-6 text-center text-[13px]"
				style={{
					border: "1px solid #d5d9e2",
					background: "#fff",
					color: "#64748b"
				}}
			>
				No active template — activate one from Saved Designs first.
			</div>
		);
	}

	return (
		<>
			<div className="flex flex-col gap-6 sg-root">
				<PageTypeTabs theme={t} />

				{/* Colors section */}
				<div>
					<p className="uppercase text-[10px] font-semibold tracking-[.08em] mb-3" style={{ color: t.contentLabelText }}>
						Website Colors
					</p>
					<div style={{
						display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: 12
					}}>
						{SLOT_LABELS.map((label, slot) => {
							const value = colors[slot] || FALLBACK_COLORS[slot];
							const mode = modes[slot];
							const isPrimary = slot === 0;
							const labelColor = isDarkColor(value) ? "rgba(255,255,255,.85)" : "rgba(15,23,42,.75)";
							return (
								<div
									key={label}
									className="rounded-lg overflow-hidden sg-color-card"
									style={{
										border: "1px solid #d5d9e2", background: "#ffffff", display: "flex", flexDirection: "column"
									}}
								>
									<button
										ref={(el) => {
											swatchRefs.current[slot] = el;
										}}
										type="button"
										onClick={() => setPickerSlot(slot)}
										style={{
											width: "100%",
											height: 170,
											background: value,
											border: "none",
											boxShadow: "inset 0 0 0 1px rgba(15,23,42,0.10), inset 0 -1px 0 rgba(15,23,42,0.04)",
											cursor: "pointer",
											padding: "14px 14px",
											display: "flex",
											alignItems: "flex-start",
											justifyContent: "flex-start",
											textAlign: "left"
										}}
										aria-label={`Pick ${label.toLowerCase()} color`}
									>
										<span
											className="sg-swatch-label"
											style={{
												color: labelColor,
												fontWeight: 700,
												textTransform: "uppercase",
												letterSpacing: ".08em",
												whiteSpace: "nowrap"
											}}
										>
											{label} Color
										</span>
									</button>
									<div
										style={{
											padding: 0,
											display: "flex",
											flexDirection: "column"
										}}
									>
										{isPrimary ? (
											<LightTooltipWrapper text="This color anchors the palette — Secondary, Tertiary and Accent are derived from it">
												<div
													className="sg-base-row"
													style={{
														display: "flex",
														alignItems: "center",
														justifyContent: "center",
														height: 32
													}}
												>
													<span
														className="sg-hex"
														style={{
															fontSize: 12, fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace", color: "#475569", letterSpacing: ".04em"
														}}
													>
														{value.toUpperCase()}
													</span>
												</div>
											</LightTooltipWrapper>
										) : (() => {
											const slotPercent = SLOT_PERCENTS[slot];
											const monoChain = generateFourColorChain(colors[0] || FALLBACK_COLORS[0]);
											const monoPreview = monoChain[slot];
											const compPreview = hexToComplimentary(monoPreview);
											const hasCustom = customColorSet[slot];
											const customPreview = hasCustom ? customColors[slot] : null;
											const monoFullLabel = isNarrow ? `Mono ${slotPercent}%` : `Monochromatic (${slotPercent}%)`;
											const compFullLabel = isNarrow ? `Comp ${slotPercent}%` : `Complimentary (${slotPercent}%)`;
											const modeLabel = mode === "custom"
												? value.toUpperCase()
												: mode === "mono"
													? monoFullLabel
													: compFullLabel;
											const swatchSquare = (color: string | null) => (
												<span
													style={{
														display: "block",
														width: 14,
														height: 14,
														borderRadius: 3,
														background: color ?? "transparent",
														border: "1px solid rgba(0,0,0,0.18)",
														backgroundImage: color ? "none" : "linear-gradient(135deg, transparent calc(50% - 1px), rgba(0,0,0,0.25) calc(50% - 1px), rgba(0,0,0,0.25) calc(50% + 1px), transparent calc(50% + 1px))"
													}}
												/>
											);
											return (
												<Dropdown
													className="sg-mode-select"
													panelClassName="sg-mode-panel"
													variant="light"
													label={modeLabel}
													hideTriggerLeading
													panelBoundsSelector=".sg-color-card"
													options={NON_PRIMARY_MODES.map((opt) => {
														return {
															value: opt.value,
															label: opt.value === "mono"
																? monoFullLabel
																: opt.value === "comp"
																	? compFullLabel
																	: "Custom",
															leading: opt.value === "mono"
																? swatchSquare(monoPreview)
																: opt.value === "comp"
																	? swatchSquare(compPreview)
																	: swatchSquare(customPreview)
														};
													})}
													value={mode}
													onChange={(v) => {
														const newMode = v as SlotMode;
														if (newMode === "custom" && !customColorSet[slot]) {
															setPendingCustomRevert({
																slot, prevMode: mode
															});
															setModes(prev => prev.map((m, i) => (i === slot ? "custom" : m)));
															setPickerSlot(slot);
														}
														else {
															handleModeChange(slot, newMode);
														}
													}}
													height={32}
												/>
											);
										})()}
									</div>
								</div>
							);
						})}
					</div>
				</div>

				{/* Fonts section */}
				<div>
					<p className="uppercase text-[10px] font-semibold tracking-[.08em] mb-3" style={{ color: t.contentLabelText }}>
						Fonts
					</p>
					<div className="rounded-lg" style={{
						border: "1px solid #d5d9e2", background: "#fff", padding: 16
					}}>
						<div className="grid gap-4" style={{ gridTemplateColumns: "1fr 1fr" }}>
							<div>
								<label className="block text-[11px] font-semibold uppercase tracking-[.04em] mb-2" style={{ color: "#64748b" }}>
									Primary Font
								</label>
								<Dropdown
									label={fontOptions.find(o => o.label === primaryFont)?.label || primaryFont || "Arial"}
									options={fontOptions.map((o) => {
										return {
											value: o.label, label: o.label
										};
									})}
									value={primaryFont}
									onChange={setPrimaryFont}
									variant="light"
									fontPreview
									maxHeight={240}
								/>
							</div>
							<div>
								<label className="block text-[11px] font-semibold uppercase tracking-[.04em] mb-2" style={{ color: "#64748b" }}>
									Secondary Font
								</label>
								<Dropdown
									label={fontOptions.find(o => o.label === secondaryFont)?.label || secondaryFont || "Arial"}
									options={fontOptions.map((o) => {
										return {
											value: o.label, label: o.label
										};
									})}
									value={secondaryFont}
									onChange={setSecondaryFont}
									variant="light"
									fontPreview
									maxHeight={240}
								/>
							</div>
						</div>
					</div>
				</div>

				{/* Footer actions */}
				<div className="flex items-center justify-end gap-2">
					<button
						type="button"
						onClick={handleReset}
						disabled={!isDirty || saving}
						style={{
							padding: "8px 16px",
							fontSize: 11,
							fontWeight: 600,
							textTransform: "uppercase",
							letterSpacing: ".04em",
							border: "1px solid #d4d4e8",
							background: "#ffffff",
							color: "#64748b",
							borderRadius: 6,
							cursor: !isDirty || saving ? "default" : "pointer",
							opacity: !isDirty || saving ? 0.5 : 1
						}}
					>
						Reset
					</button>
					<button
						type="button"
						onClick={handleSave}
						disabled={!isDirty || saving}
						style={{
							padding: "8px 24px",
							fontSize: 11,
							fontWeight: 600,
							textTransform: "uppercase",
							letterSpacing: ".04em",
							border: `1px solid ${t.accent}`,
							background: t.accent,
							color: "#ffffff",
							borderRadius: 6,
							cursor: !isDirty || saving ? "default" : "pointer",
							opacity: !isDirty || saving ? 0.6 : 1
						}}
					>
						{saving ? "Saving..." : "Save"}
					</button>
				</div>
			</div>

			{pickerSlot !== null && swatchRefs.current[pickerSlot] && (
				<ColorPopover
					anchorEl={swatchRefs.current[pickerSlot]!}
					initialColor={colors[pickerSlot] || FALLBACK_COLORS[pickerSlot]}
					swatchLightness={pickerSlot === 0 ? undefined : SLOT_PERCENTS[pickerSlot]}
					onChange={hex => handleSlotColorChange(pickerSlot, hex)}
					onClose={() => {
						setPickerSlot(null);
						if (pendingCustomRevert && !customColorSet[pendingCustomRevert.slot]) {
							handleModeChange(pendingCustomRevert.slot, pendingCustomRevert.prevMode);
						}
						setPendingCustomRevert(null);
					}}
					accent={t.accent}
				/>
			)}

			{toast && (
				<Toast
					message={toast.message}
					type={toast.type}
					onDone={() => setToast(null)}
				/>
			)}
		</>
	);
}
