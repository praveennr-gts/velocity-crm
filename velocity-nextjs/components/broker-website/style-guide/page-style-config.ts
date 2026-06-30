// Mirror of legacy `stylePageTypes` × `styleCategories` from
// F:\Work\Bitbucket\crm.resources\js\settings\broker-website.js (lines 691-1010).
// Frozen contract — keys must round-trip with `SetBrokerWebsiteStyleGuide`.

export interface SelectOption {
	value: string;
	label: string;
}

export interface StyleCategoryItem {
	dataKey: string;
	label: string;
	kind: "color" | "font" | "select" | "simple";
	options?: SelectOption[];
}

export interface StyleCategory {
	label: string;
	items: StyleCategoryItem[];
}

const PAGE_FORMAT_ITEMS: StyleCategoryItem[] = [
	{
		dataKey: "listingcard", label: "Card Layout", kind: "select",
		options: [
			{
				value: "listing_cards", label: "Listing Cards"
			},
			{
				value: "gallery_showcase", label: "Gallery Showcase"
			},
			{
				value: "property_presentation", label: "Property Presentation"
			},
			{
				value: "filmstrip", label: "Filmstrip"
			},
			{
				value: "card_details", label: "Listing Cards Details"
			}
		]
	},
	{
		dataKey: "agentcard", label: "Card Layout", kind: "select",
		options: [
			{
				value: "agent_cards", label: "Agent Cards"
			},
			{
				value: "agent_showcase", label: "Agent Showcase"
			},
			{
				value: "agent_gallery", label: "Agent Gallery"
			},
			{
				value: "agent_landscape", label: "Agent Landscape"
			}
		]
	},
	{
		dataKey: "pageView", label: "Default View", kind: "select",
		options: [
			{
				value: "cards", label: "Cards"
			},
			{
				value: "hybrid", label: "Hybrid"
			},
			{
				value: "map", label: "Map"
			}
		]
	},
	{
		dataKey: "agentlayout", label: "Agent Layout", kind: "select",
		options: [
			{
				value: "balanced_photo", label: "Balanced Photo"
			},
			{
				value: "large_photo", label: "Large Photo"
			}
		]
	},
	{
		dataKey: "agentphoto", label: "Agent Photo", kind: "select",
		options: [
			{
				value: "portrait", label: "Portrait"
			},
			{
				value: "landscape", label: "Landscape"
			}
		]
	},
	{
		dataKey: "showofficename", label: "Office Name", kind: "select",
		options: [
			{
				value: "true", label: "Display"
			},
			{
				value: "false", label: "Hide"
			}
		]
	},
	{
		dataKey: "mediacarouseltype", label: "Media Carousel", kind: "select",
		options: [
			{
				value: "full_width", label: "Full Width"
			},
			{
				value: "contact", label: "Contact Form"
			},
			{
				value: "wings", label: "Wings"
			}
		]
	}
];

export const STYLE_CATEGORIES: StyleCategory[] = [
	{
		label: "Homepage Designer",
		items: [
			{
				dataKey: "homepageEditor", label: "Edit Homepage", kind: "simple"
			}
		]
	},
	{
		label: "Page Format",
		items: PAGE_FORMAT_ITEMS
	},
	{
		label: "Section Headers",
		items: [
			{
				dataKey: "sectionHeadersBackground", label: "Background", kind: "color"
			},
			{
				dataKey: "sectionHeaderColor", label: "Text", kind: "color"
			},
			{
				dataKey: "sectionHeaderFont", label: "Font", kind: "font"
			}
		]
	},
	{
		label: "Active Tab",
		items: [
			{
				dataKey: "tabActiveBackground", label: "Background", kind: "color"
			},
			{
				dataKey: "tabActiveColor", label: "Text", kind: "color"
			},
			{
				dataKey: "tabActiveFont", label: "Font", kind: "font"
			}
		]
	},
	{
		label: "Text",
		items: [
			{
				dataKey: "textPageTitlesColor", label: "Page Titles", kind: "color"
			},
			{
				dataKey: "textPageTitlesFont", label: "Page Titles Font", kind: "font"
			},
			{
				dataKey: "textTitlesColor", label: "Titles", kind: "color"
			},
			{
				dataKey: "textTitlesFont", label: "Titles Font", kind: "font"
			},
			{
				dataKey: "textSubtitlesColor", label: "Subtitles", kind: "color"
			},
			{
				dataKey: "textSubtitlesFont", label: "Subtitles Font", kind: "font"
			},
			{
				dataKey: "emphasisColor", label: "Emphasis", kind: "color"
			},
			{
				dataKey: "emphasisFont", label: "Emphasis Font", kind: "font"
			}
		]
	},
	{
		label: "Page Elements",
		items: [
			{
				dataKey: "pageElementsBackgroundAccent", label: "Background Accent", kind: "color"
			},
			{
				dataKey: "pageElementsContactForms", label: "Contact Forms", kind: "color"
			},
			{
				dataKey: "pageElementsButtons", label: "Buttons", kind: "color"
			}
		]
	}
];

export const STYLE_KEY_DEFAULTS: Record<string, string> = {
	textPageTitlesColor: "var(--style-color-0)",
	textPageTitlesFont: "var(--font-dynamic-primary-font)",
	textTitlesColor: "var(--style-color-0)",
	textTitlesFont: "var(--font-dynamic-primary-font)",
	textSubtitlesColor: "var(--style-color-1)",
	textSubtitlesFont: "var(--font-dynamic-primary-font)",
	emphasisColor: "var(--style-color-0)",
	emphasisFont: "var(--font-dynamic-primary-font)",
	sectionHeadersBackground: "var(--style-color-0)",
	sectionHeaderColor: "#ffffff",
	sectionHeaderFont: "var(--font-dynamic-primary-font)",
	tabActiveBackground: "var(--style-color-1)",
	tabActiveColor: "#ffffff",
	tabActiveFont: "var(--font-dynamic-primary-font)",
	pageElementsBackgroundAccent: "var(--style-color-3)",
	pageElementsButtons: "var(--style-color-0)",
	pageElementsContactForms: "var(--style-color-3)"
};

export const STYLE_KEY_LEGACY_ALIASES: Record<string, string> = {
	textPageTitlesColor: "pageTitlesColor",
	textPageTitlesFont: "pageTitlesFont",
	textTitlesColor: "titlesColor",
	textTitlesFont: "titlesFont",
	textSubtitlesColor: "subtitlesColor",
	textSubtitlesFont: "subtitlesFont",
	sectionHeadersBackground: "sectionHeaderBackground",
	pageElementsBackgroundAccent: "elementBackgroundAccent",
	pageElementsContactForms: "elementContactFormBackground",
	pageElementsButtons: "elementButtonBackground"
};

export function migrateLegacyStyleKeys(input: Record<string, string> | null | undefined): Record<string, string> {
	if (!input) {
		return {};
	}
	const out: Record<string, string> = { ...input };
	for (const newKey of Object.keys(STYLE_KEY_LEGACY_ALIASES)) {
		const oldKey = STYLE_KEY_LEGACY_ALIASES[newKey];
		if (out[oldKey] && !out[newKey]) {
			out[newKey] = out[oldKey];
		}
	}
	return out;
}

export const PAGE_TYPE_AVAILABLE_KEYS: Record<string, string[]> = {
	homepage: ["homepageEditor"],
	listingresults: [
		"listingcard", "pageView",
		"textPageTitlesColor", "textPageTitlesFont",
		"textSubtitlesColor", "textSubtitlesFont",
		"emphasisColor", "emphasisFont",
		"pageElementsBackgroundAccent", "pageElementsButtons"
	],
	listingdetails: [
		"mediacarouseltype",
		"sectionHeadersBackground", "sectionHeaderColor", "sectionHeaderFont",
		"textSubtitlesColor", "textSubtitlesFont",
		"emphasisColor", "emphasisFont",
		"pageElementsBackgroundAccent", "pageElementsContactForms", "pageElementsButtons"
	],
	agentresults: [
		"agentcard", "agentphoto", "showofficename",
		"textPageTitlesColor", "textPageTitlesFont",
		"textTitlesColor", "textTitlesFont",
		"textSubtitlesColor", "textSubtitlesFont",
		"emphasisColor", "emphasisFont",
		"pageElementsContactForms", "pageElementsButtons"
	],
	associatedetails: [
		"agentlayout",
		"tabActiveBackground", "tabActiveColor", "tabActiveFont",
		"sectionHeadersBackground", "sectionHeaderColor", "sectionHeaderFont",
		"textTitlesColor", "textTitlesFont",
		"textSubtitlesColor", "textSubtitlesFont",
		"emphasisColor", "emphasisFont",
		"pageElementsBackgroundAccent", "pageElementsContactForms", "pageElementsButtons"
	],
	officeresults: [
		"textPageTitlesColor", "textPageTitlesFont",
		"textTitlesColor", "textTitlesFont",
		"textSubtitlesColor", "textSubtitlesFont",
		"emphasisColor", "emphasisFont",
		"pageElementsContactForms", "pageElementsButtons"
	],
	officedetails: [
		"tabActiveBackground", "tabActiveColor", "tabActiveFont",
		"sectionHeadersBackground", "sectionHeaderColor", "sectionHeaderFont",
		"textTitlesColor", "textTitlesFont",
		"textSubtitlesColor", "textSubtitlesFont",
		"emphasisColor", "emphasisFont",
		"pageElementsContactForms", "pageElementsButtons"
	],
	aboutus: ["textTitlesColor", "textTitlesFont", "pageElementsButtons"]
};

export const PAGE_FORMAT_KEYS: string[] = PAGE_FORMAT_ITEMS.map(item => item.dataKey);

export const PAGE_TYPE_LAYOUT_MAPPING: Record<string, Record<string, string>> = {
	listingresults: {
		page: "pageView", listingcard: "listingcard"
	},
	listingdetails: { page: "mediacarouseltype" },
	agentresults: { agentcard: "agentcard" },
	associatedetails: { page: "agentlayout" }
};

export function getDefaultValueForKey(dataKey: string): string | undefined {
	for (const category of STYLE_CATEGORIES) {
		const match = category.items.find(item => item.dataKey === dataKey);
		if (match?.kind === "select" && match.options?.length) {
			return match.options[0].value;
		}
	}
	return undefined;
}
