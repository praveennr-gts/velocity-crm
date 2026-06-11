import imageProxyLoader from "@/src/utils/imageLoader";

// Interfaces
import { Data as HomePageActiveTemplate } from "@/interfaces/components/AgentWebsite/IGetHomePageActiveTemplate";
import { Slide } from "@/interfaces/components/AgentWebsite/IGetSlides";
// Settings & Services
import { settings } from "@/components/agentmanager/settings/agentWebsiteWidgets";
import {
	defaultDataGetter, getTilesItemsPerRowBasedOnModuleLayout
} from "@/components/agentmanager/settings/affinityModuleDefaultData";
import { getMediaCarouselSlides } from "@/components/agentmanager/services/agentWebsiteServices";
// Types
import { HeaderProps } from "../types/header";
import { FooterProps } from "../types/footer";
import {
	HPCarouselModule, HPCarouselProps
} from "../types/hpcarousel";
import { 
	TilesModule, TilesProps
} from "../types/tiles";
import {
	PropertyModule, PropertyProps
} from "../types/property";
import {
	AgentModule, AgentProps
} from "../types/agent";
import { 
	AboutusModule, AboutusProps, AboutusStyles 
} from "../types/aboutus";
import {
	CustomHtmlModule, CustomHtmlProps
} from "../types/customhtml";
// Helpers
import {
	createUUID, ensureSixCharHex, currentColors, generateNavigationDataFromStoredData, getFlatSettings, getNumberFields
} from "@/components/agentmanager/helpers/moduleHelpers";

type Module = HPCarouselModule | TilesModule | PropertyModule | AgentModule | AboutusModule | CustomHtmlModule;

export default async function processTemplateData(templateData: HomePageActiveTemplate) {

	let sections = JSON.parse(templateData?.Sections);
	const collection = sections.collection;

	if (undefined === sections.header.vmoduleName) {
		sections.header.vmoduleName = "header";
	}
	if (undefined === sections.footer.vmoduleName) {
		sections.footer.vmoduleName = "footer";
	}
	if (undefined === sections.header.moduleId) {
		sections.header.moduleId = "header";
	}
	if (undefined === sections.footer.moduleId) {
		sections.footer.moduleId = "footer";
	}

	for (let i = 0; i < sections.modules.length; i++) {
		if (undefined === sections.modules[i].vmoduleName) {
			sections.modules[i].vmoduleName = sections.modules[i].moduleName;

			if ((sections.modules[i].moduleName === "propertycarousel" || sections.modules[i].moduleName === "agent") && sections.modules[i].props.properties.layout.indexOf("agent") !== -1) {
				sections.modules[i].vmoduleName = "agent";
				sections.modules[i].moduleName = "propertycarousel";
			}
			if (sections.modules[i].vmoduleName === "propertycarousel") {
				if (undefined === sections.modules[i].props.data) {
					sections.modules[i].props.data = {};
				}
				if (undefined === sections.modules[i].props.data.tabs || sections.modules[i].props.data.tabs === "" || sections.modules[i].props.data.tabs?.length === 0) {
					sections.modules[i].props.data.tabs = [
						{
							title: "Sales",
							SEOChannel: "/sales"
						},
						{
							title: "Rentals",
							SEOChannel: "/rentals"
						}
					];
				}
			}
			if (sections.modules[i].moduleName === "carousel") {
				sections.modules[i].moduleName = "homepageimagecarousel";
				sections.modules[i].vmoduleName = "homepageimagecarousel";
			}
		}
	}

	let newsections = await processSectionsData(templateData, sections);

	if (newsections) {

		const promises = [
			generatePreviewData(newsections.header, collection, false, true),
			generatePreviewData(newsections.footer, collection),
			...newsections.modules.map((module: Module) => generatePreviewData(module, collection))
		];

		const [headerData, footerData, ...modulesData] = await Promise.all(promises);

		const updatedHeader = {
			...headerData,
			...headerData?.props,
			renderAs: "HTML"
		};

		const updatedFooter = {
			...footerData,
			...footerData?.props,
			renderAs: "HTML"
		};

		const updatedModules = modulesData
			.filter((moduleData: Module) => moduleData?.uuid)
			.map((moduleData) => {
				return {
					...moduleData,
					renderAs: "HTML"
				};
			});

		const updatedSections = {
			...newsections,
			header: updatedHeader,
			footer: updatedFooter,
			modules: updatedModules,
			siteSettings: {
				primaryFont: templateData.Fonts.PrimaryFont,
				secondaryFont: templateData.Fonts.SecondaryFont,
				WebsiteColors: templateData.Colors
			}
		};
	
		return updatedSections;
	}
}

const sectionDataProcessor = {
	Header: (templateData: HomePageActiveTemplate, props: HeaderProps): HeaderProps => {
		const defaults = settings.widgetDefaultSettings.header.props;

		if (undefined !== props.data && undefined !== props.data.contact) {
			if (undefined !== props.data.contact_email) {
				props.data.contact.contact_email = props.data.contact_email;
				props.data.contact.email = props.data.contact_email;
			}
			if (undefined !== props.data.contact_phone) {
				props.data.contact.contact_phone = props.data.contact_phone;
				props.data.contact.phone = props.data.contact_phone;
			}
			if (undefined !== props.data.contact_type) {
				props.data.contact.contact_type = props.data.contact_type;
				props.data.contact.type = props.data.contact_type;
			}
		}

		props.properties = {
			...defaults.properties,
			...props.properties
		};
		props.styles = {
			...defaults.styles,
			...props.styles
		};

		const headerStyle = props.properties.background_type === "site" ? props.properties.logo_style : props.properties.hp_logo_style;
		let iconColor = props.properties.background_type === "site" ? props.styles.toolIconsColor : props.styles.hp_toolIconsColor;

		if (undefined === iconColor) {
			iconColor = headerStyle === "dark" ? props.properties.background_type === "site" ? props.styles.navigationItemTopLevelTextColor : props.styles.hp_navigationItemTopLevelTextColor : "#fff";
			if (props.properties.layout.indexOf("menu_bar") !== -1 && templateData.IdCategory.toString() === "3") {
				iconColor = props.properties.background_type === "site" ? props.styles.navigationContainerBackgroundColor : props.styles.hp_navigationContainerBackgroundColor;
			}
		}

		if (props.properties.layout !== "left_logo_menu_bar" && props.properties.layout !== "center_logo_menu_bar") {
			props.styles.navigationContainerBackgroundColor = "transparent";
			props.styles.hp_navigationContainerBackgroundColor = "transparent";
		}
		else {
			let NavigationBarColor = settings.widgetDefaultSettings.header.props.styles.hp_navigationContainerBackgroundColor;

			if (props.properties.layout.indexOf("menu_bar") !== -1) {
				switch (templateData.IdCategory.toString()) {
					case "1":
						NavigationBarColor = "#000000";
						break;
					case "2":
						NavigationBarColor = "var(--style-color-2)";
						break;
					case "3":
						NavigationBarColor = "var(--style-color-0)";
						break;
				}
			}

			if (props.styles.navigationContainerBackgroundColor === "transparent" || templateData.isDemoData === true) {
				props.styles.navigationContainerBackgroundColor = NavigationBarColor;
			}

			if (props.styles.hp_navigationContainerBackgroundColor === "transparent" || templateData.isDemoData === true) {
				props.styles.hp_navigationContainerBackgroundColor = NavigationBarColor;
			}
		}

		props.styles.personalizationContainerBackgroundColor = "transparent";
		props.styles.globalsettingsContainerBackgroundColor = "transparent";
		props.styles.quicksearchContainerBackgroundColor = "transparent";
		props.styles.quicksearchIconColor = iconColor;
		props.styles.personalizationIconColor = iconColor;
		props.styles.globalsettingsIconColor = iconColor;
		props.styles.navigationMobileIconColor = iconColor;

		return props;
	},
	Footer: (props: FooterProps): FooterProps => {
		const defaults = settings.widgetDefaultSettings.footer.props;

		props.properties = {
			...defaults.properties,
			...props.properties || {}
		};
		props.styles = {
			...defaults.styles,
			...props.styles || {}
		};

		if (props.styles.padding_all === true) {
			props.styles.paddingTop = props.styles.padding;
			props.styles.paddingRight = props.styles.padding;
			props.styles.paddingBottom = props.styles.padding;
			props.styles.paddingLeft = props.styles.padding;
		}

		if (undefined === props.data.footerText || props.data.footerText === "") {
			props.data.footerText = "All information is from sources deemed reliable but is subject to errors, omissions, changes in price, prior sale or withdrawal without notice. No representation is made as to the accuracy of any descriptions, measurements, square footages or acreage and should not be relied upon as such. All information herein should be confirmed by the customer. All rights to all content, including but not limited to photographs, videos and other graphics, are reserved to exclusively to the Broker who supplied such listing content. All advertising on this site is subject to the Federal Fair Housing Act.";
		}

		return props;
	},
	Tiles: (props: TilesProps): TilesProps => {
		const defaults = settings.widgetDefaultSettings.tiles.props;

		props.styles = {
			...defaults.styles,
			...props.styles
		};
		props.styles.rowGap = props.styles.columnGap;

		return props;
	},
	AboutUs: (props: AboutusProps): AboutusProps => {
		const defaults = settings.widgetDefaultSettings.aboutus.props;

		props.styles = {
			...defaults.styles,
			...props.styles
		};

		if (props.styles.margin_all === true) {
			props.styles.containerPaddingTop = props.styles.margin;
			props.styles.containerPaddingRight = props.styles.margin;
			props.styles.containerPaddingBottom = props.styles.margin;
			props.styles.containerPaddingLeft = props.styles.margin;
		}

		if (props.styles.padding_all === true) {
			props.styles.aboutUsContentPadding = (props.styles.padding.toString().indexOf("px") === -1) ? props.styles.padding + "px" : props.styles.padding;
		}
		else {
			const keys: (keyof AboutusStyles)[] = [ "paddingTop", "paddingRight", "paddingBottom", "paddingLeft" ];
			const values = [];

			for (let i = 0; i < keys.length; i++) {
				values.push((props.styles[keys[i]].toString().indexOf("px") === -1) ? props.styles[keys[i]] + "px" : props.styles[keys[i]]);
			}

			props.styles.aboutUsContentPadding = values.join(" ");
		}

		return props;
	},
	Agent: (props: AgentProps): AgentProps => {
		props.styles.propertyCarouselArrowColor = props.styles.propertyCarouselTitleColor;
		return props;
	},
	Property: (props: PropertyProps): PropertyProps => {
		props.styles.propertyCarouselArrowColor = props.styles.propertyCarouselTitleColor;

		if (undefined === props.data || props.data.tabs?.length < 2) {
			props.properties.showTabs = "false";
		}
		else {
			props.properties.showTabs = "true";
		}

		if (undefined !== props.styles.propertyCarouselHeaderPaddingTop && undefined !== props.styles.propertyCarouselHeaderPaddingBottom) {
			props.styles.propertyCarouselHeaderPadding = props.styles.propertyCarouselHeaderPaddingTop + (props.styles.propertyCarouselHeaderPaddingTop.indexOf("px") === -1 ? "px" : "") + " 20px " + props.styles.propertyCarouselHeaderPaddingBottom + (props.styles.propertyCarouselHeaderPaddingBottom.indexOf("px") === -1 ? "px" : "") + " 20px";
		}

		return props;
	},
	Carousel: (props: HPCarouselProps): HPCarouselProps => {
		const defaults = settings.widgetDefaultSettings.homepageimagecarousel.props;

		props.styles = {
			...defaults.styles,
			...props.styles
		};
		props.properties = {
			...defaults.properties,
			...props.properties
		};

		if (props.properties.useParallax === "true") {
			delete props.styles.carouselHeight;
		}

		return props;
	},
	CustomHTMLContainer: (props: CustomHtmlProps): CustomHtmlProps => {
		const defaults = settings.widgetDefaultSettings.homepageimagecarousel.props;

		props.styles = {
			...defaults.styles,
			...props.styles
		};

		if (props.styles.margin_all === true) {
			props.styles.containerMarginTop = props.styles.containerMargin;
			props.styles.containerMarginRight = props.styles.containerMargin;
			props.styles.containerMarginBottom = props.styles.containerMargin;
			props.styles.containerMarginLeft = props.styles.containerMargin;
		}

		if (props.styles.padding_all === true) {
			props.styles.containerPaddingTop = props.styles.containerPadding;
			props.styles.containerPaddingRight = props.styles.containerPadding;
			props.styles.containerPaddingBottom = props.styles.containerPadding;
			props.styles.containerPaddingLeft = props.styles.containerPadding;
		}

		return props;
	}
};

const processSectionsData = async (templateData: HomePageActiveTemplate, sections: any) => {
	// Header processing
	if (undefined === sections.header.props) {
		sections.header.props = {
			styles: {},
			properties: {},
			data: {}
		};
	}

	if (undefined === sections.header.moduleId) {
		sections.header.moduleId = "header";
	}

	sections.header.props = sectionDataProcessor.Header(templateData, sections.header.props);

	// Footer processing
	if (undefined === sections.footer.props) {
		sections.footer.props = {
			styles: {},
			properties: {},
			data: {}
		};
	}

	if (undefined === sections.footer.moduleId) {
		sections.footer.moduleId = "footer";
	}

	sections.footer.props = sectionDataProcessor.Footer(sections.footer.props);

	// Other Sections
	for (let i = 0; i < sections.modules.length; i++) {
		const moduleName = sections.modules[i].vmoduleName;
		if (moduleName === "propertycarousel") {
			sections.modules[i].CarouselType = "listing";
		}
		if (moduleName === "agent") {
			sections.modules[i].CarouselType = "agent";
		}
		sections.modules[i].props = await processSectionDataByModuleName(sections.modules[i]);
	}

	return sections;
};

const processSectionDataByModuleName = async (module: Module) => {
	if (module.moduleName === "tiles") {
		module.props = sectionDataProcessor.Tiles(module.props);
	}
	if (module.moduleName === "aboutus") {
		module.props = sectionDataProcessor.AboutUs(module.props);
	}
	if (module.moduleName === "agent") {
		module.props = sectionDataProcessor.Agent(module.props);
	}
	if (module.moduleName === "propertycarousel") {
		module.props = sectionDataProcessor.Property(module.props);
	}
	if (module.moduleName === "homepageimagecarousel") {
		module.props = sectionDataProcessor.Carousel(module.props);
	}
	if (module.moduleName === "customhtmlcontainer") {
		module.props = sectionDataProcessor.CustomHTMLContainer(module.props);
	}

	return module.props;
};

const generatePreviewData = async (data: any, collection: number, ignoreDataCreation?: boolean, useHomepageOverrides?: boolean) => {
	const useHomepagePropertiesOverrides = false;
	const darkLogo = "https://s3.us-east-1.amazonaws.com/gabriels-velocity.xcelerate-us/page-builder/logo-dark.svg";
	const whiteLogo = "https://s3.us-east-1.amazonaws.com/gabriels-velocity.xcelerate-us/page-builder/logo-white.svg";
	const noListingImage = "https://s3.amazonaws.com/gabriels-velocity.xcelerate-us/assets/templatestudio/no-image.png";

	if (undefined === data.props) {
		data.props = settings.widgetDefaultSettings[data.moduleName as keyof typeof settings.widgetDefaultSettings].props;
	}

	let newObject = {
			uuid: undefined !== data.uuid ? data.uuid : createUUID(),
			moduleName: data.moduleName,
			moduleId: undefined !== data.moduleId ? data.moduleId : (undefined !== data.uuid ? data.moduleName + "_" + data.uuid.replaceAll("-", "_") : data.moduleName),
			renderAs: "JSON",
			props: data.props,
			...(data.CarouselType !== undefined && { CarouselType: data.CarouselType }),
			...(data.vmoduleName === "header" && { isHeader: true }),
			...(data.vmoduleName === "footer" && { isFooter: true })
		},
		currentModuleSettings = settings.widgets.find((item: { moduleName: string; }) => item.moduleName === data.moduleName);

	if ("undefined" !== typeof currentModuleSettings && "undefined" !== typeof currentModuleSettings.fields) {
		if ("undefined" !== typeof currentModuleSettings.fields.styles && null !== currentModuleSettings.fields.styles && currentModuleSettings.fields.styles?.length > 0) {
			if (undefined === newObject.props.styles) {
				newObject.props.styles = {};
			}

			let flatSettings: any[] = [];
			let numberFields: any[] = [];

			flatSettings = getFlatSettings(data, settings);
			numberFields = getNumberFields(data, settings);

			numberFields.push({
				dataKey: "rowGap",
				type: "number"
			});

			for (let i = 0; i < currentModuleSettings.fields.styles?.length; i++) {
				const propertyKey = currentModuleSettings.fields.styles[i];
				const foundRGBAProperty = flatSettings.find(item => item.dataKey === propertyKey);

				if ("undefined" !== typeof foundRGBAProperty && "undefined" !== typeof data.props.styles[propertyKey + "_alpha"]) {
					const currentWidgetSetting = data.props.styles[propertyKey];
					// if variable is used, replace with hexa value
					if ("undefined" !== typeof currentWidgetSetting && currentWidgetSetting.indexOf("var") !== -1) {
						const colorIndex = currentWidgetSetting.replace("var(--style-color-", "").replace(")", "")
							.trim();
						if (colorIndex > -1 && colorIndex < 5 && "undefined" !== typeof currentColors[colorIndex]) {
							const colorValue = ensureSixCharHex(currentColors[colorIndex].value) + ("0" + Math.round(data.props.styles[propertyKey + "_alpha"] / 100 * 255).toString(16)).slice(-2);
							data.props.styles[propertyKey] = colorValue;
						}
					}
					// If key of main website colors is used, replace this
					if ("undefined" !== typeof currentWidgetSetting && currentWidgetSetting.startsWith("^^")) {
						const currentWebsiteColor = currentColors.find(color => color.key === currentWidgetSetting);
						if ("undefined" !== typeof currentWebsiteColor) {
							const colorValue = ensureSixCharHex(currentWebsiteColor.value) + ("0" + Math.round(data.props.styles[propertyKey + "_alpha"] / 100 * 255).toString(16)).slice(-2);
							data.props.styles[propertyKey] = colorValue;
						}
					}
					// if custom color (hex) is used, replace with hexa
					if ("undefined" !== typeof currentWidgetSetting && currentWidgetSetting.indexOf("#") !== -1) {
						const colorValue = ensureSixCharHex(currentWidgetSetting) + ("0" + Math.round(data.props.styles[propertyKey + "_alpha"] / 100 * 255).toString(16)).slice(-2);
						data.props.styles[propertyKey] = colorValue;
					}
					const tempValues1 = "undefined" !== typeof data.props.styles[propertyKey] ? data.props.styles[propertyKey] : "";
					if (tempValues1 !== "") {
						newObject.props.styles[propertyKey] = tempValues1;
					}
				}
				else {
					const tempValues2 = "undefined" !== typeof data.props.styles[propertyKey] ? data.props.styles[propertyKey] : "";
					if (tempValues2 !== "") {
						newObject.props.styles[propertyKey] = tempValues2;
						const isNumber = numberFields.find(item => item.dataKey === propertyKey);
						if ("undefined" !== typeof isNumber && propertyKey !== "rows" && newObject.props.styles[propertyKey] !== "" && newObject.props.styles[propertyKey] !== 0 && newObject.props.styles[propertyKey].toString().indexOf("px") === -1) {
							newObject.props.styles[propertyKey] += "px";
						}
					}
				}
			}
		}

		if ("undefined" !== typeof currentModuleSettings.fields.properties) {
			if (undefined === newObject.props.properties) {
				newObject.props.properties = {};
			}

			for (let i = 0; i < currentModuleSettings.fields.properties?.length; i++) {
				const tempValuep = "undefined" !== typeof data.props.properties[currentModuleSettings.fields.properties[i]] ? data.props.properties[currentModuleSettings.fields.properties[i]] : "";

				if (tempValuep !== "") {
					newObject.props.properties[currentModuleSettings.fields.properties[i]] = tempValuep;
				}
			}
		}

		if ("undefined" !== typeof currentModuleSettings.fields.data && currentModuleSettings.moduleName !== "customhtmlcontainer") {
			if (undefined === newObject.props.data) {
				newObject.props.data = {};
			}

			for (let i = 0; i < currentModuleSettings.fields.data?.length; i++) {
				newObject.props.data[currentModuleSettings.fields.data[i]] = "undefined" !== typeof data.props.data[currentModuleSettings.fields.data[i]] ? data.props.data[currentModuleSettings.fields.data[i]] : "";
			}
		}
	}

	if (data.vmoduleName === "header") {
		if (newObject.props.data === undefined) {
			newObject.props.data = {};
		}

		if (newObject.props.data.contact === undefined) {
			newObject.props.data.contact = {
				contact_email: "",
				contact_phone: "",
				contact_type: "none"
			};
		}

		if (newObject.props.properties.background_type === "transparent" && useHomepagePropertiesOverrides) {
			const styleProperties = Object.keys(newObject.props.styles);

			for (let i = 0; i < styleProperties.length; i++) {
				if (styleProperties[i].startsWith("hp_") && styleProperties[i].indexOf("headerContainerHeight") === -1 && useHomepageOverrides === true) {
					newObject.props.styles[styleProperties[i].replace("hp_", "")] = newObject.props.styles[styleProperties[i]];
				}
			}
		}

		let logoImage = "";
		const logoStyleKey = "undefined" !== typeof data.props.properties.background_type && data.props.properties.background_type === "transparent" ? "hp_logo_style" : "logo_style",
			logoWidth = "undefined" !== typeof data.props.properties.logoWidth ? data.props.properties.logoWidth : settings.widgetDefaultSettings.header.props.properties?.logoWidth;

		logoImage = "undefined" !== typeof data.props.properties[logoStyleKey] && data.props.properties[logoStyleKey] === "dark" ? undefined === darkLogo ? data.props.properties.logo_image_dark : darkLogo : undefined === whiteLogo ? data.props.properties.logo_image_light : whiteLogo;

		newObject.props.data.branding = {
			textmode: false,
			imageortext: false,
			text: "YOUR LOGO HERE",
			image: {
				imageurl: imageProxyLoader({
					src: logoImage,
					permitphotoenlargement: true,
					bestFit: false,
					width: logoWidth
				}),
				url: logoImage,
				width: logoWidth,
				alt: ""
			}
		};

		newObject.props.properties = Object.assign({
			layout: "center_logo_menu_bar",
			showContactModule: data?.props?.data?.contact?.contact_type !== "none" ? "true" : "false",
			showNavigationModule: "true",
			showBrandingModule: "true",
			showQuickSearchModule: "true",
			showPersonalizationModule: "true",
			showGlobalSettingsModule: "true"
		}, newObject.props.properties);

		if (true === ignoreDataCreation) {
			return newObject;
		}
		else {
			const navigationData = await generateNavigationDataFromStoredData(true);
			newObject.props.data.navigation = navigationData;
			return newObject;
		}
	}

	if (data.vmoduleName === "footer") {
		if (newObject.props.data === undefined) {
			newObject.props.data = {};
		}

		if ("undefined" !== typeof currentModuleSettings?.fields.properties) {
			for (let i = 0; i < currentModuleSettings.fields.properties?.length; i++) {
				if (currentModuleSettings.fields.properties[i].indexOf("show") !== -1 && newObject.props.properties[currentModuleSettings.fields.properties[i]] === "") {
					newObject.props.properties[currentModuleSettings.fields.properties[i]] = "false";
				}
			}
		}

		newObject.props.data.footerText = newObject.props.data.footerText?.length > 0 ? newObject.props.data.footerText : "All information is from sources deemed reliable but is subject to errors, omissions, changes in price, prior sale or withdrawal without notice. No representation is made as to the accuracy of any descriptions, measurements, square footages or acreage and should not be relied upon as such. All information herein should be confirmed by the customer. All rights to all content, including but not limited to photographs, videos and other graphics, are reserved to exclusively to the Broker who supplied such listing content. All advertising on this site is subject to the Federal Fair Housing Act.";
		newObject.props.data.copyright = "Affinity";
		newObject.props.data.poweredBy = "Powered by <a href='https://www.gabrielstechnology.com/'>Gabriels Technology Solutions</a>";

		if (undefined !== newObject.props.properties.layout) {
			delete newObject.props.properties.layout;
		}
		if (true === ignoreDataCreation) {
			return newObject;
		}
		else {
			const navigationData = await generateNavigationDataFromStoredData();
			newObject.props.data.menuItems = navigationData;
			newObject.props.data.navigation = navigationData;

			return newObject;
		}
	}

	if (data.vmoduleName === "tiles") {
		if ("undefined" !== typeof data) {
			let moduleData = data;
			if ("object" === typeof data.props.data) {
				data.props.data = Object.values(data.props.data);
			}

			const hasData = "undefined" !== typeof data.props.data && data.props.data?.length > 0;
			newObject.props.data = hasData ? data.props.data : defaultDataGetter.tiles(data, collection);

			if (!hasData) {
				moduleData.props.data = newObject.props.data;
			}
			else {
				const itemsPerRow = getTilesItemsPerRowBasedOnModuleLayout(data.props.properties.layout);
				const rows = data.props.styles.rows;

				if (newObject.props.data?.length > rows) {
					newObject.props.data = newObject.props.data.slice(0, rows);
				}
				else if (newObject.props.data?.length < rows) {
					for (let i = newObject.props.data.length; i < rows; i++) {
						newObject.props.data.push({
							row: []
						});
					}
				}

				for (let j = 0; j < newObject.props.data?.length; j++) {
					if (newObject.props.data[j].row?.length > itemsPerRow) {
						newObject.props.data[j].row = newObject.props.data[j].row.slice(0, itemsPerRow);
					}
					else if (newObject.props.data[j].row?.length < itemsPerRow) {
						const indexToStart = newObject.props.data[j].row.length;
						for (let i = indexToStart; i < itemsPerRow; i++) {
							newObject.props.data[j].row.push({
								title: "Untitled",
								image: noListingImage,
								link: "#",
								uuid: "132333555656"
							});
						}
					}
				}
				moduleData.props.data = newObject.props.data;
			}

			if (newObject.props.properties.layout === "circles") {
				delete newObject.props.styles.borderRadius;
			}

			return newObject;
		}
	}

	if (data.vmoduleName === "agent") {
		let itemsCountPerRow = 3;

		if (data.props.properties?.layout === "agent_profile") {
			itemsCountPerRow = 1;
			newObject.props.properties.numberOfColumns = 1;
		}
		else if (data.props.properties?.layout === "agent_gallery") {
			itemsCountPerRow = 6;
			newObject.props.properties.numberOfColumns = 6;
		}
		else if (data.props.properties?.layout === "agent_showcase") {
			itemsCountPerRow = 6;
			newObject.props.properties.numberOfColumns = 6;
		}

		if ("undefined" !== typeof data.props.properties.numberOfRows && data.props.properties.numberOfRows > 1 && data.props.properties?.layout !== "agent_profile" && data.props.properties?.layout !== "agent_shuffle") {
			itemsCountPerRow *= data.props.properties.numberOfRows;
		}
		if (newObject.props.properties.carouselTitle === "") {
			newObject.props.properties.showTitle = "false";
		}
		if (!ignoreDataCreation) {
			newObject.props.data = defaultDataGetter.agentsCarousel(itemsCountPerRow, collection);
		}

		return newObject;
	}

	if (data.vmoduleName === "aboutus") {
		const aboutusData = data?.props?.data;
		const defaultDataForCurrentLayout = defaultDataGetter.aboutUs(collection);

		newObject.props.data = {
			image: aboutusData?.image || defaultDataForCurrentLayout.image,
			title: aboutusData?.title || defaultDataForCurrentLayout.title,
			content: aboutusData?.content || defaultDataForCurrentLayout.content
		};

		return newObject;
	}

	if (data.vmoduleName === "customhtmlcontainer") {
		if (typeof newObject.props.data !== "string") {
			newObject.props.data = "undefined" !== typeof newObject.props.data.content ? newObject.props.data.content : "";
		}

		return newObject;
	}

	if (data.vmoduleName === "propertycarousel") {
		let itemsCountPerRow = 3;

		switch (data.props.properties?.layout) {
			case "listing_cards":
			case "filmstrip":
				itemsCountPerRow = 4;
				break;
			case "property_presentation":
				itemsCountPerRow = 2;
				break;
		}

		newObject.props.properties.numberOfColumns = itemsCountPerRow;

		if ("undefined" !== typeof data.props.styles.rows && data.props.styles.rows > 1 && data.props.properties?.layout !== "filmstrip" && data.props.properties?.layout !== "shuffle") {
			itemsCountPerRow *= data.props.styles.rows;
		}

		if (!ignoreDataCreation) {
			const defaultData = defaultDataGetter.listingsCarousel(data.props.properties?.selectedTab, itemsCountPerRow, collection);
			newObject.props.data.result = defaultData.result;
			newObject.props.properties.showListingStatus = "false";
		}
		else {
			newObject.props.data.result = {
				tabs: [],
				result: {
					selectedTab: 1,
					listings: []
				}
			};
		}

		return newObject;
	}

	if (data.vmoduleName === "homepageimagecarousel") {
		newObject.moduleName = "homepageimagecarousel";
		newObject.props.properties.showArrows = "true";

		if ("undefined" === typeof newObject.props.properties.showLPSW) {
			newObject.props.properties.showLPSW = "true";
			newObject.props.properties.showLSPW = "true";
		}
		if ("undefined" === typeof newObject.props.properties.showSlideInfo) {
			newObject.props.properties.showSlideInfo = "true";
		}
		newObject.props.properties.showPrice = "true";
		newObject.props.properties.showBedrooms = "true";
		newObject.props.properties.showBathrooms = "true";
		newObject.props.properties.showSqft = "true";
		newObject.props.properties.showAddress = "true";

		if (true === ignoreDataCreation) {
			return newObject;
		}
		else {
			const data = await getMediaCarouselSlides();
			if (data.Status) {
				let currentSlide = data.Data.carousel.Slides?.length > 0 ? data.Data.carousel.Slides.find((item: Slide) => item.Active === "Y") : {
					custom: {
						title: ""
					},
					Title: "",
					IdListing: "",
					ImageUrl: imageProxyLoader({
						bestfit: true,
						height: 800,
						fallback: noListingImage,
						permitphotoenlargement: true,
						src: "https://s3.us-east-1.amazonaws.com/gabriels-velocity.xcelerate-us/page-builder/door..jpg",
						width: 1600
					}),
					ClickThroughLink: "",
					rawimage: "https://s3.us-east-1.amazonaws.com/gabriels-velocity.xcelerate-us/page-builder/door..jpg",
					Type: "custom",
					VideoUrl: ""
				};
				if (typeof currentSlide !== "object") {
					currentSlide = {
						custom: {
							title: ""
						},
						Title: "",
						IdListing: "",
						ImageUrl: imageProxyLoader({
							bestfit: true,
							height: 800,
							fallback: noListingImage,
							permitphotoenlargement: true,
							src: "https://s3.us-east-1.amazonaws.com/gabriels-velocity.xcelerate-us/page-builder/door..jpg",
							width: 1600
						}),
						ClickThroughLink: "",
						rawimage: "https://s3.us-east-1.amazonaws.com/gabriels-velocity.xcelerate-us/page-builder/door..jpg",
						Type: "custom",
						VideoUrl: ""
					};
				}
				else if (currentSlide.ImageUrl.indexOf("imagereader.aspx") === -1) {
					currentSlide.rawimage = currentSlide.ImageUrl + "";
					currentSlide.ImageUrl = imageProxyLoader({
						bestfit: true,
						height: 800,
						fallback: noListingImage,
						permitphotoenlargement: true,
						src: currentSlide.ImageUrl,
						width: 1600
					});
				}

				newObject.props.data = [
					{
						type: currentSlide.Type || "custom",
						image: currentSlide.ImageUrl,
						video: currentSlide.VideoUrl,
						idListing: currentSlide.IdListing || "",
						link: currentSlide.ClickThroughLink
					} ];

				if (currentSlide.Type === "neighborhood") {
					newObject.props.data[0].location = {
						address: "",
						zip: "",
						country: "",
						name: currentSlide.Title
					};
					newObject.props.data[0].slideType = newObject.props.data[0].type;
				}
				else if (currentSlide.Type === "listing") {
					newObject.props.data[0].listingDetails = {
						price: "$0,000,000",
						bedrooms: 0,
						bathrooms: 0,
						sqft: "00000",
						address: currentSlide.Title
					};
				}
				else if (currentSlide.Type === "custom") {
					newObject.props.data[0].custom = { title: currentSlide.Title };
				}

				if ("undefined" !== typeof newObject.props.data[0].image && newObject.props.data[0].image.indexOf("imagereader.aspx") === -1) {
					newObject.props.data[0].rawimage = newObject.props.data[0].image;
					newObject.props.data[0].image = imageProxyLoader({
						fallback: noListingImage,
						src: newObject.props.data[0].image,
						permitphotoenlargement: true,
						bestFit: false
					});
				}
			}
			else {
				newObject.props.data = [
					{
						type: "image",
						image: noListingImage,
						link: "/sales/int",
						listingDetails: {
							price: "$1,000,000",
							bedrooms: 4,
							bathrooms: 3,
							sqft: 2000,
							address: "123 Main St, New York, NY 10001"
						}
					} ];
			}

			return newObject;
		}
	}
};
