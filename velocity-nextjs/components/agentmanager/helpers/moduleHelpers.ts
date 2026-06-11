import { getNavigation } from "@/components/agentmanager/services/agentWebsiteServices";

import { 
	HeaderSettingsGroup, HomepageimagecarouselSettingsGroup, TilesSettingsGroup, AgentSettingsGroup, 
	CustomhtmlcontainerSettingsGroup, AboutusSettingsGroup, SpacerSettingsGroup, BaseOption, BaseSettingsGroup
} from "../types/settings";

type Pages = {
    label: string;
    Text: string;
    url: string;
    URL: string;
    Title: string;
    RequiresAuthenticatedUser: boolean;
    UseNoFollowRel: boolean;
    Target: null;
    HideOn: null;
    Order: number;
    SubNavigations: any[];
}

type WidgetSettingsMap = {
    header: {
        label: string,
        settingsGroups: HeaderSettingsGroup[]
    },
    homepageimagecarousel: {
        label: string,
        settingsGroups: HomepageimagecarouselSettingsGroup[]
    },
    tiles: {
        label: string,
        settingsGroups: TilesSettingsGroup[]
    },
    propertycarousel: {
        label: string,
        settingsGroups: AgentSettingsGroup[]
    },
    aboutus: {
        label: string,
        settingsGroups: AboutusSettingsGroup[]
    },
    customhtmlcontainer: {
        label: string,
        settingsGroups: CustomhtmlcontainerSettingsGroup[]
    },
    spacer: {
        label: string,
        settingsGroups: SpacerSettingsGroup[]
    },
    divider: {
        label: string,
        settingsGroups: CustomhtmlcontainerSettingsGroup[]
    },
    footer: {
        label: string,
        settingsGroups: AboutusSettingsGroup[]
    }
};

type ModuleName = keyof WidgetSettingsMap;

type Data<T extends ModuleName> = {
    moduleName: T;
};

export const createUUID = (): string => {
	const s: string[] = [];
	const hexDigits = "0123456789abcdef";

	for (let i = 0; i < 36; i++) {
		s[i] = hexDigits.substr(Math.floor(Math.random() * 0x10), 1);
	}

	s[14] = "4";

	const index19 = parseInt(s[19], 16);
	s[19] = hexDigits.substr(((index19 & 0x3) | 0x8), 1);

	s[8] = s[13] = s[18] = s[23] = "-";

	return s.join("");
};

export const ensureSixCharHex = (hex: string) => {
	if (null !== hex && hex.startsWith("#")) {
		if (hex.length === 4) {
			return hex.replaceAll("#([0-9a-fA-F])([0-9a-fA-F])([0-9a-fA-F])", "#$1$1$2$2$3$3");
		}

		if (hex.length > 7) {
			return hex.slice(0, 7);
		}
	}

	return hex;
};

export const currentColors = [
	{
		variable: "--style-color-0",
		id: "primary",
		key: "^^primary^^",
		value: "",
		label: "Primary Color"
	},
	{
		variable: "--style-color-1",
		id: "secondary",
		key: "^^secondary^^",
		type: "^^complimentary^^",
		value: "",
		label: "Secondary Color"
	},
	{
		variable: "--style-color-2",
		id: "tertiary",
		key: "^^tertiary^^",
		type: "^^complimentary^^",
		value: "",
		label: "Tertiary Color"
	},
	{
		variable: "--style-color-3",
		id: "accent",
		key: "^^accent^^",
		type: "^^complimentary^^",
		value: "",
		label: "Accent Color"
	},
	{
		variable: "--style-color-4",
		id: "white",
		key: "^^white^^",
		value: "#ffffff",
		label: "White"
	},
	{
		id: "custom",
		key: "^^custom^^",
		value: "",
		label: "Custom"
	}
];

export const generateNavigationDataFromStoredData = async (includeSubmenus?: boolean) => {
	const data  = await getNavigation();

	if (data.Status && "string" === typeof data.Data.currentPages) {
		const pagesData = JSON.parse(data.Data.currentPages);
		let i = 0;
		const pages: Pages[] = [];

		pagesData.forEach(function (item: { name: string; childs: any[] | null | undefined; }) {
			const itemData: any = {
				label: item.name,
				Text: item.name,
				url: "javascript:void(0)",
				URL: "javascript:void(0)",
				Title: "",
				RequiresAuthenticatedUser: false,
				UseNoFollowRel: false,
				Target: null,
				HideOn: null,
				Order: i,
				SubNavigations: []
			};

			if (includeSubmenus && undefined !== item.childs && null !== item.childs && item.childs.length > 0) {
				item.childs.forEach((subitem) => {
					const subitemData = {
						label: subitem.name,
						Text: subitem.name,
						url: "javascript:void(0)",
						URL: "javascript:void(0)",
						Title: "",
						RequiresAuthenticatedUser: false,
						UseNoFollowRel: false,
						Target: null,
						HideOn: null,
						Order: i,
						SubNavigations: []
					};

					itemData.SubNavigations.push(subitemData);
				});
			}

			pages.push(itemData);
			i++;
		});

		return pages;
	}
	else {
		const pages = [
			{
				Text: "Item 1",
				URL: "#",
				Title: "",
				RequiresAuthenticatedUser: false,
				UseNoFollowRel: false,
				Target: null,
				HideOn: null,
				Order: 0,
				SubNavigations: []
			},
			{
				Text: "Item 2",
				URL: "#",
				Title: "",
				RequiresAuthenticatedUser: false,
				UseNoFollowRel: false,
				Target: null,
				HideOn: null,
				Order: 1,
				SubNavigations: []
			},
			{
				Text: "Item 3",
				URL: "#",
				Title: "",
				RequiresAuthenticatedUser: false,
				UseNoFollowRel: false,
				Target: null,
				HideOn: null,
				Order: 2,
				SubNavigations: []
			},
			{
				Text: "Item 4",
				URL: "#",
				Title: "",
				RequiresAuthenticatedUser: false,
				UseNoFollowRel: false,
				Target: null,
				HideOn: null,
				Order: 3,
				SubNavigations: []
			}
		];

		return pages;
	}

};

export const getFlatSettings = <T extends keyof WidgetSettingsMap>(
	data: Data<T>,
	settings: { widgetSettings: WidgetSettingsMap }
) => {
	const widget = settings.widgetSettings[data.moduleName];

	const groups: BaseSettingsGroup[] =
		widget.settingsGroups;

	return groups
		.filter((g: { category: string; }) => g.category.indexOf("style") !== -1)
		.reduce<BaseOption[]>(
			(acc, g) =>
				acc.concat(
					g.options.filter(
						(item: { type: string; rgba?: boolean;}) =>
							item.type === "colorpicker" &&
							item.rgba
					)
				),
			[]
		);
};

export const getNumberFields = <T extends keyof WidgetSettingsMap>(
	data: Data<T>,
	settings: { widgetSettings: WidgetSettingsMap }
) => {

	const widget = settings.widgetSettings[data.moduleName];

	const groups: BaseSettingsGroup[] =
		widget.settingsGroups;

	return groups
		.filter((g: { category: string; }) => g.category.indexOf("data") === -1)
		.reduce<BaseOption[]>(
			(acc, g) =>
				acc.concat(
					g.options.filter(
						(item: { type: string; }) =>
							item.type === "number"
					)
				),
			[]
		);
};
