"use client";

import React, {
	useEffect, useMemo, useRef, useState
} from "react";
import { useAuth } from "@/store/crm-auth";
import {
	ChevronLeft, ChevronRight, Palette
} from "lucide-react";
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

const TEMPLATES_PER_PAGE = 3;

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

	const collections = useMemo(() => {
		const map = new Map<number, IHomePageTemplate[]>();
		for (const tpl of defaultTemplates) {
			const m = TITLE_PARSE.exec(tpl.Title || "");
			if (!m) {
				continue;
			}
			const collNum = parseInt(m[1], 10);
			const arr = map.get(collNum) ?? [];
			arr.push(tpl);
			map.set(collNum, arr);
		}
		return Array.from(map.entries())
			.map(([num, variants]) => {
				return {
					collectionNumber: num,
					variants: variants.slice().sort((a, b) => {
						const am = TITLE_PARSE.exec(a.Title || "");
						const bm = TITLE_PARSE.exec(b.Title || "");
						const av = am ? parseInt(am[2], 10) : 0;
						const bv = bm ? parseInt(bm[2], 10) : 0;
						return av - bv;
					})
				};
			})
			.sort((a, b) => a.collectionNumber - b.collectionNumber);
	}, [defaultTemplates]);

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
	const [selectedCollectionNumber, setSelectedCollectionNumber] = useState<number | null>(null);
	const [variantByCollection, setVariantByCollection] = useState<Record<number, number>>({});
	const [pickerOpen, setPickerOpen] = useState(false);
	const colorSwatchRef = useRef<HTMLDivElement | null>(null);
	const [saving, setSaving] = useState(false);
	const [toast, setToast] = useState<{ message: string; type: "success" | "error" } | null>(null);

	const fetchedTemplatesRef = useRef<Map<number, IHomePageTemplate>>(new Map());

	const derivedColors = useMemo(() => generateFourColorChain(primaryColor), [primaryColor]);
	const selectedCollection = collections.find(c => c.collectionNumber === selectedCollectionNumber) ?? null;
	const selectedVariantIdx = selectedCollection
		? (variantByCollection[selectedCollection.collectionNumber] ?? 0)
		: 0;
	const selectedTemplate = selectedCollection
		? (selectedCollection.variants[selectedVariantIdx] ?? selectedCollection.variants[0] ?? null)
		: null;
	const selectedTemplateId = selectedTemplate?.TemplateId ?? null;
	const selectedCollectionIdx = selectedCollection
		? collections.findIndex(c => c.collectionNumber === selectedCollection.collectionNumber)
		: -1;
	const pageCount = Math.max(1, Math.ceil(collections.length / TEMPLATES_PER_PAGE));
	const currentPage = selectedCollectionIdx >= 0 ? Math.floor(selectedCollectionIdx / TEMPLATES_PER_PAGE) : 0;
	const pagedCollections = collections.slice(
		currentPage * TEMPLATES_PER_PAGE,
		currentPage * TEMPLATES_PER_PAGE + TEMPLATES_PER_PAGE
	);

	useEffect(() => {
		if (selectedCollectionNumber === null && collections.length > 0) {
			setSelectedCollectionNumber(collections[0].collectionNumber);
		}
	}, [collections, selectedCollectionNumber]);

	useEffect(() => () => {
		dispatch(brokerWebsiteActions.setPreviewOverrideTemplate(null));
		dispatch(brokerWebsiteActions.clearLivePreviewCSS());
	}, [dispatch]);

	useEffect(() => {
		dispatch(brokerWebsiteActions.setLivePreviewCSS({ colors: derivedColors }));
	}, [derivedColors, dispatch]);

	const derivedColorsRef = useRef(derivedColors);
	derivedColorsRef.current = derivedColors;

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

	const canMovePrev = selectedCollectionIdx > 0;
	const canMoveNext = selectedCollectionIdx >= 0 && selectedCollectionIdx < collections.length - 1;

	const handlePrev = () => {
		if (!canMovePrev) {
			return;
		}
		setSelectedCollectionNumber(collections[selectedCollectionIdx - 1].collectionNumber);
	};
	const handleNext = () => {
		if (!canMoveNext) {
			return;
		}
		setSelectedCollectionNumber(collections[selectedCollectionIdx + 1].collectionNumber);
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
			<div style={{
				padding: 32, color: "#64748b", fontSize: 13
			}}>
				No default templates available to start from.
			</div>
		);
	}

	const labelStyle: React.CSSProperties = {
		fontWeight: 700,
		textTransform: "uppercase",
		color: t.contentLabelText
	};

	const actionBtnBase: React.CSSProperties = {
		fontWeight: 700,
		textTransform: "uppercase",
		borderRadius: 6,
		whiteSpace: "nowrap",
		cursor: saving || !selectedTemplate ? "default" : "pointer"
	};

	return (
		<div style={{
			padding: 12, display: "flex", flexDirection: "column", gap: 16, flex: 1, minHeight: 0
		}}>
			{/* Compact toolbar — color, style, actions in one row */}
			<div
				style={{
					display: "flex",
					alignItems: "center",
					gap: 12,
					padding: "10px 14px",
					background: "#fff",
					border: `1px solid ${t.contentPanelBorder}`,
					borderRadius: 10,
					flexWrap: "wrap",
					rowGap: 10
				}}
			>
				{/* Color group */}
				<div style={{
					display: "flex", alignItems: "center", gap: 8
				}}>
					<span className="cd-label" style={labelStyle}>Colors</span>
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
							<div
								style={{
									display: "flex",
									alignItems: "center"
								}}
							>
								{derivedColors.map((c, i) => (
									<div
										key={i}
										className="cd-color-circle"
										style={{ background: c }}
									/>
								))}
							</div>
							<Palette size={13} style={{
								color: "#64748b", marginLeft: 3
							}} />
						</div>
					</LightTooltipWrapper>
				</div>

				{/* Style group */}
				<div style={{
					display: "flex", alignItems: "center", gap: 8
				}}>
					<span className="cd-label" style={labelStyle}>Page Style</span>
					<div className="cd-style-dropdown">
						<Dropdown
							label={PAGE_STYLE_OPTIONS.find(o => o.id === pageStyle)?.label ?? "Style"}
							value={pageStyle}
							onChange={v => setPageStyle(v as PageStyleId)}
							options={PAGE_STYLE_OPTIONS.map((opt) => {
								return {
									value: opt.id,
									label: opt.label,
									trailing: <PageStyleChip style={opt.id} colors={derivedColors} />,
									tooltip: opt.description
								};
							})}
							variant="light"
							height={32}
							className="cd-dropdown-compact"
							panelClassName="cd-dropdown-compact"
						/>
					</div>
				</div>

				{/* Actions */}
				<div style={{
					display: "flex", gap: 6, marginLeft: "auto"
				}}>
					<button
						type="button"
						className="cd-action-btn"
						onClick={handleEdit}
						disabled={saving || !selectedTemplate}
						style={{
							...actionBtnBase,
							border: `1px solid ${t.btnPrimaryBg}33`,
							background: `${t.btnPrimaryBg}1A`,
							color: t.btnPrimaryBg,
							opacity: saving || !selectedTemplate ? 0.5 : 1
						}}
					>
						Edit
					</button>
					<button
						type="button"
						className="cd-action-btn"
						onClick={() => doSave(false)}
						disabled={saving || !selectedTemplate}
						style={{
							...actionBtnBase,
							border: `1px solid ${t.btnPrimaryBg}`,
							background: "transparent",
							color: t.btnPrimaryBg,
							opacity: saving || !selectedTemplate ? 0.5 : 1
						}}
					>
						{saving ? "Saving…" : "Save"}
					</button>
					<button
						type="button"
						className="cd-action-btn"
						onClick={() => doSave(true)}
						disabled={saving || !selectedTemplate}
						style={{
							...actionBtnBase,
							border: `1px solid ${t.btnPrimaryBg}`,
							background: t.btnPrimaryBg,
							color: t.btnPrimaryColor,
							opacity: saving || !selectedTemplate ? 0.6 : 1
						}}
					>
						{saving ? "Publishing…" : "Publish"}
					</button>
				</div>
			</div>

			{/* Gallery */}
			<div style={{
				display: "flex", flexDirection: "column", flex: 1, minHeight: 0
			}}>
				<div style={{
					display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 10
				}}>
					<div className="cd-label" style={labelStyle}>Design Layouts</div>
					<div style={{
						display: "flex", alignItems: "center", gap: 10
					}}>
						<span style={{
							fontSize: 11, color: "#64748b", fontWeight: 600
						}}>
							{currentPage + 1} / {pageCount}
						</span>
						<div style={{
							display: "flex", gap: 6
						}}>
							<LightTooltipWrapper text="Previous layout" placement="bottom">
								<button
									type="button"
									onClick={handlePrev}
									disabled={!canMovePrev}
									aria-label="Previous"
									style={{
										width: 28,
										height: 28,
										display: "grid",
										placeItems: "center",
										border: `1px solid ${t.contentPanelBorder}`,
										background: "#fff",
										borderRadius: 6,
										color: canMovePrev ? "#334155" : "#cbd5e1",
										cursor: canMovePrev ? "pointer" : "default"
									}}
								>
									<ChevronLeft size={16} />
								</button>
							</LightTooltipWrapper>
							<LightTooltipWrapper text="Next layout" placement="bottom">
								<button
									type="button"
									onClick={handleNext}
									disabled={!canMoveNext}
									aria-label="Next"
									style={{
										width: 28,
										height: 28,
										display: "grid",
										placeItems: "center",
										border: `1px solid ${t.contentPanelBorder}`,
										background: "#fff",
										borderRadius: 6,
										color: canMoveNext ? "#334155" : "#cbd5e1",
										cursor: canMoveNext ? "pointer" : "default"
									}}
								>
									<ChevronRight size={16} />
								</button>
							</LightTooltipWrapper>
						</div>
					</div>
				</div>
				<div style={{
					display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gridTemplateRows: "1fr", gap: 12, flex: 1, minHeight: 0
				}}>
					{pagedCollections.map((coll) => {
						const isSelected = coll.collectionNumber === selectedCollectionNumber;
						const variantIdx = variantByCollection[coll.collectionNumber] ?? 0;
						const activeVariant = coll.variants[variantIdx] ?? coll.variants[0];
						return (
							<div
								key={coll.collectionNumber}
								role="button"
								tabIndex={0}
								onClick={() => setSelectedCollectionNumber(coll.collectionNumber)}
								style={{
									position: "relative",
									padding: 10,
									background: "#fff",
									border: `2px solid ${isSelected ? t.btnPrimaryBg : t.contentPanelBorder}`,
									borderRadius: 8,
									textAlign: "left",
									boxShadow: isSelected ? `0 4px 12px ${t.btnPrimaryBg}40` : "none",
									transition: "border-color .15s, box-shadow .15s, transform .15s",
									transform: isSelected ? "translateY(-2px)" : "translateY(0)",
									display: "flex",
									flexDirection: "column",
									gap: 8,
									minHeight: 0,
									overflow: "hidden",
									cursor: "pointer"
								}}
							>
								{isSelected && (
									<div
										style={{
											position: "absolute",
											top: 10,
											right: 10,
											padding: "3px 8px",
											fontSize: 9,
											fontWeight: 700,
											textTransform: "uppercase",
											letterSpacing: ".06em",
											background: t.btnPrimaryBg,
											color: t.btnPrimaryColor,
											borderRadius: 4,
											zIndex: 1
										}}
									>
										Selected
									</div>
								)}
								<div style={{
									fontSize: 12,
									fontWeight: 700,
									color: "#334155"
								}}>
									{`Collection ${coll.collectionNumber}`}
								</div>
								{coll.variants.length > 1 && (
									<div style={{
										display: "flex",
										alignItems: "center",
										gap: 6
									}}>
										<span style={{
											fontSize: 10,
											fontWeight: 600,
											color: "#94a3b8",
											textTransform: "uppercase",
											letterSpacing: ".04em"
										}}>
												Variant
										</span>
										<div style={{
											display: "flex",
											gap: 4
										}}>
											{coll.variants.map((_, idx) => {
												const isCurrentVariant = idx === variantIdx;
												return (
													<button
														key={idx}
														type="button"
														onClick={() => {
															setSelectedCollectionNumber(coll.collectionNumber);
															setVariantByCollection((prev) => {
																return {
																	...prev,
																	[coll.collectionNumber]: idx
																};
															});
														}}
														style={{
															minWidth: 22,
															height: 20,
															padding: "0 6px",
															fontSize: 10,
															fontWeight: 700,
															borderRadius: 4,
															border: `1px solid ${isCurrentVariant ? t.btnPrimaryBg : t.contentPanelBorder}`,
															background: isCurrentVariant ? t.btnPrimaryBg : "#fff",
															color: isCurrentVariant ? t.btnPrimaryColor : "#334155",
															cursor: "pointer"
														}}
													>
														{idx + 1}
													</button>
												);
											})}
										</div>
									</div>
								)}
								<button
									type="button"
									onClick={() => setSelectedCollectionNumber(coll.collectionNumber)}
									style={{
										width: "100%",
										flex: 1,
										minHeight: 0,
										position: "relative",
										overflow: "hidden",
										borderRadius: 4,
										background: "#f1f5f9",
										padding: 0,
										border: "none",
										cursor: "pointer"
									}}
								>
									{activeVariant?.PreviewImage && (
										// eslint-disable-next-line @next/next/no-img-element
										<img
											src={activeVariant.PreviewImage}
											alt={`Collection ${coll.collectionNumber}`}
											style={{
												position: "absolute",
												inset: 0,
												width: "100%",
												height: "100%",
												objectFit: "cover",
												objectPosition: "top left"
											}}
										/>
									)}
								</button>
							</div>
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
