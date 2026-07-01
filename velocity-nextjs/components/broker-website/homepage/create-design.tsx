"use client";

import React, {
	useEffect, useMemo, useRef, useState
} from "react";
import { useAuth } from "@/store/crm-auth";
import { Palette } from "lucide-react";
import type { IHomePageTemplate } from "@/interfaces/components/BrokerWebsiteManagement/IHomePageTemplate";
import {
	useAppDispatch, useAppSelector
} from "@/store/hooks";
import { brokerWebsiteActions } from "@/store/slices/BrokerWebsite/BrokerWebsiteState";
import { homepageBuilderContentActions } from "@/store/slices/BrokerWebsite/HomepageBuilderContentState";
import { deserializeTemplate } from "@/components/homepage-builder/serializer";
import { bakeTemplateOverridesIntoSections } from "../preview/preview-payload";
import { generateFourColorChain } from "@/utils/color";
import ColorPopover from "../style-guide/color-popover";
import Dropdown from "@/components/dropdown";
import Toast from "../toast";
import LoadingSpinner from "../loading-spinner";
import { LightTooltipWrapper } from "../tooltip-light";
import type { BrokerWebsiteTheme } from "../theme";
import { defaultTheme } from "../theme";
import { vWebsiteStudioApi } from "@/lib/crm/client";

const TEMPLATES_PER_PAGE = 6;

const CHECKER_BG =
	"conic-gradient(#64748b 25%, #e2e8f0 0 50%, #64748b 0 75%, #e2e8f0 0)";

const CHECKER_BG_SIZE = "6px 6px";

function getPageStylePreview(style: "1" | "2" | "3", colors: string[]) {
	const primary = colors[0] ?? "#5a52e0";
	if (style === "1") {
		return {
			headerBg: "transparent", titlesBg: primary, pageBg: "#000000"
		};
	}
	if (style === "2") {
		return {
			headerBg: primary, titlesBg: primary, pageBg: "#ffffff"
		};
	}
	return {
		headerBg: "#ffffff", titlesBg: "#E8E8E8", pageBg: "#ffffff"
	};
}

function PageStyleChip({
	style, colors
}: { style: "1" | "2" | "3"; colors: string[] }) {
	const cfg = getPageStylePreview(style, colors);
	const items: { label: string; color: string; transparent?: boolean }[] = [
		{
			label: "H", color: cfg.headerBg, transparent: cfg.headerBg === "transparent"
		},
		{
			label: "T", color: cfg.titlesBg
		},
		{
			label: "P", color: cfg.pageBg
		}
	];
	return (
		<div className="cd-style-chip">
			{items.map(item => (
				<div
					key={item.label}
					className="cd-style-chip-square"
					style={{
						backgroundColor: item.transparent ? "#fff" : item.color,
						backgroundImage: item.transparent ? CHECKER_BG : undefined,
						backgroundSize: item.transparent ? CHECKER_BG_SIZE : undefined
					}}
				/>
			))}
		</div>
	);
}

const TITLE_PARSE = /Collection\s+(\d+)\s*:\s*Version\s+(\d+)/i;
function templateSortKey(title: string): [number, number, string] {
	const m = TITLE_PARSE.exec(title || "");
	if (!m) {
		return [Number.MAX_SAFE_INTEGER, Number.MAX_SAFE_INTEGER, title || ""];
	}
	return [parseInt(m[1], 10), parseInt(m[2], 10), title];
}

interface CreateDesignProps {
	theme?: BrokerWebsiteTheme;
}

type PageStyleId = "1" | "2" | "3";

const PAGE_STYLE_OPTIONS: { id: PageStyleId; label: string; description: string }[] = [
	{
		id: "1", label: "Progressive", description: "Transparent header, primary-color titles, black page"
	},
	{
		id: "2", label: "Creative", description: "Primary-color header, primary-color titles, white page"
	},
	{
		id: "3", label: "Traditional", description: "White header, light-gray titles, white page"
	}
];

interface TemplateOverrides {
	Colors: string[];
	HeaderStyle: any;
	FooterStyle: any;
	TitlesBgColor: string;
	TitlesTextColor: string;
	PageBackground: string;
	PageTextColor: string;
	IdCategory: number;
	Category: number;
	Fonts?: { PrimaryFont: string; SecondaryFont: string };
}

function buildOverrides(colors: string[], pageStyle: PageStyleId, fonts?: { PrimaryFont: string; SecondaryFont: string }): TemplateOverrides {
	const base = {
		Colors: colors,
		...(fonts ? { Fonts: fonts } : {})
	};
	if (pageStyle === "2") {
		return {
			...base,
			HeaderStyle: {
				props: {
					properties: {
						logo_style: "white", hp_logo_style: "white", background_type: "site"
					},
					styles: {
						hp_headerContainerBackgroundColor_alpha: 100,
						headerContainerBackgroundColor: "var(--style-color-0)",
						headerContainerPosition: "fixed",
						navigationItemTopLevelTextColor: "var(--style-color-4)",
						hp_navigationItemTopLevelTextColor: "var(--style-color-4)"
					}
				}
			},
			FooterStyle: {
				props: {
					styles: {
						containerBackgroundColor: "var(--style-color-0)",
						footerContainerBackgroundColor: "var(--style-color-0)"
					}
				}
			},
			TitlesBgColor: "var(--style-color-0)",
			TitlesTextColor: "var(--style-color-4)",
			PageBackground: "#ffffff",
			PageTextColor: "#58585A",
			IdCategory: 2,
			Category: 2
		};
	}
	if (pageStyle === "3") {
		return {
			...base,
			HeaderStyle: {
				props: {
					properties: {
						logo_style: "dark", hp_logo_style: "dark", background_type: "site"
					},
					styles: {
						hp_headerContainerBackgroundColor_alpha: 100,
						hp_headerContainerBackgroundColor: "var(--style-color-4)",
						headerContainerBackgroundColor: "var(--style-color-4)",
						headerContainerPosition: "relative",
						navigationContainerBackgroundColor: "var(--style-color-0)",
						hp_navigationContainerBackgroundColor: "var(--style-color-0)"
					}
				}
			},
			FooterStyle: {
				props: {
					styles: {
						containerBackgroundColor: "#58585A",
						footerContainerBackgroundColor: "#58585A"
					}
				}
			},
			TitlesBgColor: "#E8E8E8",
			TitlesTextColor: "var(--style-color-0)",
			PageBackground: "#FFFFFF",
			PageTextColor: "#58585A",
			IdCategory: 3,
			Category: 3
		};
	}
	return {
		...base,
		HeaderStyle: {
			props: {
				properties: {
					logo_style: "white", hp_logo_style: "white", background_type: "transparent"
				},
				styles: {
					hp_headerContainerBackgroundColor_alpha: 25,
					headerContainerBackgroundColor_alpha: 25,
					hp_headerContainerBackgroundColor: "var(--style-color-0)",
					headerContainerBackgroundColor: "var(--style-color-0)",
					headerContainerPosition: "relative",
					navigationItemTopLevelTextColor: "var(--style-color-4)",
					hp_navigationItemTopLevelTextColor: "var(--style-color-4)"
				}
			}
		},
		FooterStyle: {
			props: {
				styles: {
					containerBackgroundColor: "#000000",
					footerContainerBackgroundColor: "#000000",
					footerContainerTextColor: "var(--style-color-4)"
				}
			}
		},
		TitlesBgColor: "var(--style-color-0)",
		TitlesTextColor: "var(--style-color-4)",
		PageBackground: "#000000",
		PageTextColor: "#ffffff",
		IdCategory: 1,
		Category: 1
	};
}

function applyOverridesToTemplate(template: IHomePageTemplate, overrides: TemplateOverrides): IHomePageTemplate {
	return {
		...template, ...overrides
	} as IHomePageTemplate;
}

export default function CreateDesign({ theme = defaultTheme }: CreateDesignProps) {
	const t = theme;
	const user = useAuth(s => s.user);
	const dispatch = useAppDispatch();

	const templates = useAppSelector(s => s.brokerWebsite.templates);
	const templatesLoaded = useAppSelector(s => s.brokerWebsite.templatesLoaded);
	const loading = !templatesLoaded;

	const defaultTemplates = useMemo(() => {
		const filtered = templates.filter(tpl => tpl.UserTheme === false);
		return filtered.slice().sort((a, b) => {
			const ka = templateSortKey(a.Title);
			const kb = templateSortKey(b.Title);
			if (ka[0] !== kb[0]) {
				return ka[0] - kb[0];
			}
			if (ka[1] !== kb[1]) {
				return ka[1] - kb[1];
			}
			return ka[2].localeCompare(kb[2]);
		});
	}, [templates]);

	const activeUserTemplate = useMemo(
		() => templates.find(tpl => tpl.IsCurrentTemplate && tpl.UserTheme) ?? null,
		[templates]
	);

	const initialPrimary = activeUserTemplate?.Colors?.[0] ?? "#00004B";
	const initialPageStyle = (() => {
		const cat = activeUserTemplate?.IdCategory;
		if (cat === 2 || cat === 3) {
			return String(cat) as PageStyleId;
		}
		return "1" as PageStyleId;
	})();

	const [primaryColor, setPrimaryColor] = useState<string>(initialPrimary);
	const [pageStyle, setPageStyle] = useState<PageStyleId>(initialPageStyle);
	const [syncedFromActive, setSyncedFromActive] = useState(false);
	const [selectedTemplateId, setSelectedTemplateId] = useState<number | null>(null);
	const [pickerOpen, setPickerOpen] = useState(false);
	const colorSwatchRef = useRef<HTMLDivElement | null>(null);
	const [saving, setSaving] = useState(false);
	const [toast, setToast] = useState<{ message: string; type: "success" | "error" } | null>(null);
	const fetchedTemplatesRef = useRef<Map<number, IHomePageTemplate>>(new Map());

	useEffect(() => {
		if (syncedFromActive || !activeUserTemplate) {
			return;
		}
		if (activeUserTemplate.Colors?.[0]) {
			setPrimaryColor(activeUserTemplate.Colors[0]);
		}
		const cat = activeUserTemplate.IdCategory;
		if (cat === 1 || cat === 2 || cat === 3) {
			setPageStyle(String(cat) as PageStyleId);
		}
		setSyncedFromActive(true);
	}, [activeUserTemplate, syncedFromActive]);

	useEffect(() => {
		if (selectedTemplateId === null && defaultTemplates.length > 0) {
			setSelectedTemplateId(defaultTemplates[0].TemplateId);
		}
	}, [defaultTemplates, selectedTemplateId]);

	useEffect(() => () => {
		dispatch(brokerWebsiteActions.setPreviewOverrideTemplate(null));
		dispatch(brokerWebsiteActions.clearLivePreviewCSS());
	}, [dispatch]);

	const derivedColors = useMemo(() => generateFourColorChain(primaryColor), [primaryColor]);

	useEffect(() => {
		dispatch(brokerWebsiteActions.setLivePreviewCSS({ colors: derivedColors }));
	}, [derivedColors, dispatch]);

	const derivedColorsRef = useRef(derivedColors);
	derivedColorsRef.current = derivedColors;

	const selectedTemplate = useMemo(
		() => defaultTemplates.find(t => t.TemplateId === selectedTemplateId) ?? null,
		[defaultTemplates, selectedTemplateId]
	);

	const selectedIdx = selectedTemplate
		? defaultTemplates.findIndex(t => t.TemplateId === selectedTemplate.TemplateId)
		: -1;
	const pageCount = Math.max(1, Math.ceil(defaultTemplates.length / TEMPLATES_PER_PAGE));
	const currentPage = selectedIdx >= 0 ? Math.floor(selectedIdx / TEMPLATES_PER_PAGE) : 0;
	const pagedTemplates = defaultTemplates.slice(
		currentPage * TEMPLATES_PER_PAGE,
		(currentPage + 1) * TEMPLATES_PER_PAGE
	);
	const canMovePrev = currentPage > 0;
	const canMoveNext = currentPage < pageCount - 1;

	useEffect(() => {
		if (!user || !selectedTemplateId) {
			return;
		}
		let cancelled = false;
		const cached = fetchedTemplatesRef.current.get(selectedTemplateId);
		const applyOverride = (full: IHomePageTemplate) => {
			if (cancelled) {
				return;
			}
			const overrides = buildOverrides(derivedColorsRef.current, pageStyle);
			dispatch(brokerWebsiteActions.setPreviewOverrideTemplate({
				...applyOverridesToTemplate(full, overrides),
				IsCurrentTemplate: true,
				UserTheme: true
			}));
		};
		if (cached) {
			applyOverride(cached);
			return () => {
				cancelled = true;
			};
		}
		vWebsiteStudioApi.getBrokerHomepageTemplateById(selectedTemplateId)
			.then((data: any) => {
				if (cancelled || !data?.status || !data?.data) {
					return;
				}
				fetchedTemplatesRef.current.set(selectedTemplateId, data.data);
				applyOverride(data.data);
			})
			.catch(() => {});
		return () => {
			cancelled = true;
		};
	}, [user, selectedTemplateId, pageStyle, dispatch]);

	const handlePrev = () => {
		if (!canMovePrev) {
			return;
		}
		const idx = (currentPage - 1) * TEMPLATES_PER_PAGE;
		setSelectedTemplateId(defaultTemplates[idx]?.TemplateId ?? null);
	};

	const handleNext = () => {
		if (!canMoveNext) {
			return;
		}
		const idx = (currentPage + 1) * TEMPLATES_PER_PAGE;
		setSelectedTemplateId(defaultTemplates[idx]?.TemplateId ?? null);
	};

	const handleEdit = async () => {
		if (!user || !selectedTemplate) {
			return;
		}
		try {
			const data = await vWebsiteStudioApi.getBrokerHomepageTemplateById(selectedTemplate.TemplateId) as any;
			if (!data?.status || !data?.data) {
				setToast({
					message: "Failed to load template", type: "error"
				});
				return;
			}
			const overrides = buildOverrides(derivedColors, pageStyle);
			const withOverrides = applyOverridesToTemplate(data.data, overrides);
			const baked = bakeTemplateOverridesIntoSections(withOverrides);
			const draft: IHomePageTemplate = {
				...baked,
				TemplateId: 0,
				IsCurrentTemplate: false,
				UserTheme: true,
				Title: `${data.data.Title ?? "New Design"} - Copy`
			};
			const deserialized = deserializeTemplate(draft);
			if (!deserialized) {
				setToast({
					message: "Template Sections JSON is invalid", type: "error"
				});
				return;
			}
			dispatch(homepageBuilderContentActions.loadFromTemplate(deserialized));
		}
		catch {
			setToast({
				message: "Failed to load template", type: "error"
			});
		}
	};

	const doSave = async (publish: boolean) => {
		if (!user || !selectedTemplate) {
			return;
		}
		setSaving(true);
		try {
			const fetchData = await vWebsiteStudioApi.getBrokerHomepageTemplateById(selectedTemplate.TemplateId) as any;
			if (!fetchData?.status || !fetchData?.data) {
				setToast({
					message: "Failed to load template", type: "error"
				});
				return;
			}
			const overrides = buildOverrides(derivedColors, pageStyle);
			const withOverrides = applyOverridesToTemplate(fetchData.data, overrides);
			const baked = bakeTemplateOverridesIntoSections(withOverrides);

			const payload = {
				title: selectedTemplate.Title ?? "New Design",
				primaryColor: baked.Colors[0] ?? "",
				secondaryColor: baked.Colors[1] ?? "",
				tertiaryColor: baked.Colors[2] ?? "",
				accentColor: baked.Colors[3] ?? "",
				primaryFont: baked.Fonts?.PrimaryFont ?? "",
				secondaryFont: baked.Fonts?.SecondaryFont ?? "",
				sections: baked.Sections,
				previewImage: baked.PreviewImage,
				idCategory: baked.IdCategory ?? 1,
				userTheme: true,
			};
			const saveData = await vWebsiteStudioApi.createBrokerHomepageTemplate(payload) as any;
			if (!saveData?.status) {
				setToast({
					message: "Save failed", type: "error"
				});
				return;
			}
			const savedTemplate = saveData.data ?? {};
			const nowMs = Date.now();
			const saved: IHomePageTemplate = {
				...baked,
				TemplateId: savedTemplate.templateId ?? 0,
				IsCurrentTemplate: false,
				UserTheme: true,
				Updated: new Date(nowMs).toISOString(),
				Created: new Date(nowMs).toISOString(),
			};
			dispatch(brokerWebsiteActions.upsertTemplate(saved));

			if (publish && saved.TemplateId) {
				try {
					await vWebsiteStudioApi.activateBrokerHomepageTemplate(saved.TemplateId);
					dispatch(brokerWebsiteActions.setActiveTemplate(saved.TemplateId));
				}
				catch {
					// activation failure doesn't block save success
				}
			}
			dispatch(brokerWebsiteActions.bumpPreviewVersion());
			setToast({
				message: publish ? "Design published" : "Design saved", type: "success"
			});
		}
		catch {
			setToast({
				message: "Save failed", type: "error"
			});
		}
		finally {
			setSaving(false);
		}
	};

	if (loading) {
		return (
			<div style={{ padding: 24 }}>
				<LoadingSpinner text="Loading templates..." />
			</div>
		);
	}

	if (defaultTemplates.length === 0) {
		return (
			<div style={{ padding: 32, color: "#64748b", fontSize: 13 }}>
				No default templates available to start from.
			</div>
		);
	}

	const sectionLabelStyle: React.CSSProperties = {
		fontSize: 12,
		fontWeight: 600,
		color: "#64748b",
		whiteSpace: "nowrap"
	};

	const greyBtnStyle: React.CSSProperties = {
		padding: "6px 18px",
		border: "1px solid #94a3b8",
		background: "#f8fafc",
		color: "#475569",
		fontSize: 12,
		fontWeight: 600,
		borderRadius: 4,
		cursor: saving || !selectedTemplate ? "default" : "pointer",
		whiteSpace: "nowrap",
		opacity: saving || !selectedTemplate ? 0.5 : 1
	};

	return (
		<div style={{ padding: 12, display: "flex", flexDirection: "column", gap: 10, flex: 1, minHeight: 0 }}>

			{/* Toolbar — numbered sections + actions (matches legacy layout) */}
			<div style={{
				display: "flex",
				alignItems: "center",
				gap: 16,
				padding: "10px 14px",
				background: "#fff",
				border: `1px solid ${t.contentPanelBorder}`,
				borderRadius: 8,
				flexWrap: "wrap",
				rowGap: 10
			}}>
				{/* (1) Website Colors */}
				<div style={{ display: "flex", alignItems: "center", gap: 8 }}>
					<span style={sectionLabelStyle}>(1) Website Colors</span>
					<LightTooltipWrapper text="Change primary color" placement="bottom">
						<div
							ref={colorSwatchRef}
							role="button"
							onClick={() => setPickerOpen(true)}
							style={{
								display: "flex",
								alignItems: "center",
								gap: 4,
								padding: "3px 6px 3px 3px",
								background: "#f8fafc",
								border: `1px solid ${t.contentPanelBorder}`,
								borderRadius: 999,
								cursor: "pointer"
							}}
						>
							<div style={{ display: "flex", alignItems: "center" }}>
								{derivedColors.map((c, i) => (
									<div
										key={i}
										className="cd-color-circle"
										style={{ background: c }}
									/>
								))}
							</div>
							<Palette size={13} style={{ color: "#64748b", marginLeft: 3 }} />
						</div>
					</LightTooltipWrapper>
				</div>

				{/* (2) Page Style */}
				<div style={{ display: "flex", alignItems: "center", gap: 8 }}>
					<span style={sectionLabelStyle}>(2) Page Style</span>
					<div className="cd-style-dropdown">
						<Dropdown
							label={PAGE_STYLE_OPTIONS.find(o => o.id === pageStyle)?.label ?? "Style"}
							value={pageStyle}
							onChange={v => setPageStyle(v as PageStyleId)}
							options={PAGE_STYLE_OPTIONS.map(opt => ({
								value: opt.id,
								label: opt.label,
								trailing: <PageStyleChip style={opt.id} colors={derivedColors} />,
								tooltip: opt.description
							}))}
							variant="light"
							height={32}
							className="cd-dropdown-compact"
							panelClassName="cd-dropdown-compact"
						/>
					</div>
				</div>

				{/* (3) Design Layouts */}
				<div style={{ display: "flex", alignItems: "center", gap: 8 }}>
					<span style={sectionLabelStyle}>(3) Design Layouts</span>
					<div style={{ minWidth: 190 }}>
						<Dropdown
							label={selectedTemplate?.Title ?? "Select design"}
							value={String(selectedTemplate?.TemplateId ?? "")}
							onChange={v => setSelectedTemplateId(Number(v))}
							options={defaultTemplates.map(tpl => ({
								value: String(tpl.TemplateId),
								label: tpl.Title
							}))}
							variant="light"
							height={32}
							className="cd-dropdown-compact"
							panelClassName="cd-dropdown-compact"
						/>
					</div>
				</div>

				{/* Actions */}
				<div style={{ display: "flex", gap: 6, marginLeft: "auto" }}>
					<button
						type="button"
						onClick={handleEdit}
						disabled={saving || !selectedTemplate}
						style={greyBtnStyle}
					>
						Edit
					</button>
					<button
						type="button"
						onClick={() => doSave(false)}
						disabled={saving || !selectedTemplate}
						style={greyBtnStyle}
					>
						{saving ? "Saving…" : "Save"}
					</button>
					<button
						type="button"
						onClick={() => doSave(true)}
						disabled={saving || !selectedTemplate}
						style={{ ...greyBtnStyle, opacity: saving || !selectedTemplate ? 0.6 : 1 }}
					>
						{saving ? "Publishing…" : "Publish"}
					</button>
				</div>
			</div>

			{/* Design Layouts section */}
			<div style={{ display: "flex", flexDirection: "column", flex: 1, minHeight: 0 }}>
				{/* Dark header bar with embedded navigation */}
				<div style={{
					display: "flex",
					alignItems: "center",
					justifyContent: "space-between",
					background: "#3a3f4b",
					color: "#fff",
					padding: "8px 14px",
					borderRadius: "6px 6px 0 0",
					flexShrink: 0
				}}>
					<span style={{ fontSize: 11, fontWeight: 700, letterSpacing: ".08em", textTransform: "uppercase" }}>
						Design Layouts
					</span>
					<div style={{ display: "flex", alignItems: "center", gap: 10 }}>
						<span style={{ fontSize: 11, color: "#94a3b8", fontWeight: 600 }}>
							{currentPage + 1} / {pageCount}
						</span>
						<div style={{ display: "flex", gap: 4 }}>
							<button
								type="button"
								onClick={handlePrev}
								disabled={!canMovePrev}
								aria-label="Previous page"
								style={{
									width: 24,
									height: 24,
									display: "grid",
									placeItems: "center",
									background: canMovePrev ? "#555b6e" : "transparent",
									border: "none",
									borderRadius: 4,
									color: canMovePrev ? "#fff" : "#555b6e",
									cursor: canMovePrev ? "pointer" : "default",
									fontSize: 11,
									lineHeight: 1
								}}
							>
								◄
							</button>
							<button
								type="button"
								onClick={handleNext}
								disabled={!canMoveNext}
								aria-label="Next page"
								style={{
									width: 24,
									height: 24,
									display: "grid",
									placeItems: "center",
									background: canMoveNext ? "#555b6e" : "transparent",
									border: "none",
									borderRadius: 4,
									color: canMoveNext ? "#fff" : "#555b6e",
									cursor: canMoveNext ? "pointer" : "default",
									fontSize: 11,
									lineHeight: 1
								}}
							>
								►
							</button>
						</div>
					</div>
				</div>

				{/* Thumbnail grid — plain images, no labels or variant tabs */}
				<div style={{
					display: "grid",
					gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
					gridAutoRows: "1fr",
					gap: 8,
					padding: 10,
					background: "#fff",
					border: `1px solid ${t.contentPanelBorder}`,
					borderTop: "none",
					borderRadius: "0 0 6px 6px",
					flex: 1,
					minHeight: 0
				}}>
					{pagedTemplates.map(tpl => {
						const isSelected = tpl.TemplateId === selectedTemplateId;
						return (
							<button
								key={tpl.TemplateId}
								type="button"
								onClick={() => setSelectedTemplateId(tpl.TemplateId)}
								title={tpl.Title}
								style={{
									position: "relative",
									padding: 0,
									overflow: "hidden",
									borderRadius: 4,
									border: `2px solid ${isSelected ? t.btnPrimaryBg : "#d1d5db"}`,
									background: "#f1f5f9",
									cursor: "pointer",
									boxShadow: isSelected ? `0 0 0 2px ${t.btnPrimaryBg}40` : "none",
									transition: "border-color .12s, box-shadow .12s",
									minHeight: 80
								}}
							>
								{tpl.PreviewImage && (
									// eslint-disable-next-line @next/next/no-img-element
									<img
										src={tpl.PreviewImage}
										alt={tpl.Title}
										style={{
											position: "absolute",
											inset: 0,
											width: "100%",
											height: "100%",
											objectFit: "cover",
											objectPosition: "top left",
											display: "block"
										}}
									/>
								)}
							</button>
						);
					})}
				</div>
			</div>

			{pickerOpen && colorSwatchRef.current && (
				<ColorPopover
					anchorEl={colorSwatchRef.current}
					initialColor={primaryColor}
					onChange={hex => setPrimaryColor(hex)}
					onClose={() => setPickerOpen(false)}
					accent={t.btnPrimaryBg}
				/>
			)}

			{toast && (
				<Toast message={toast.message} type={toast.type} onDone={() => setToast(null)} />
			)}
		</div>
	);
}
