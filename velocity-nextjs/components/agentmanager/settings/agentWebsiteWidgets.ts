import { ISettings } from "../types/settings";

export const settings: ISettings = {
	widgets: [
		{
			moduleName: "footer",
			vmoduleName: "footer",
			label: "Footer",
			category: "hidden",
			fields: {
				styles: [
					"footerContainerTextColor",
					"containerBackgroundColor",
					"navigationItemTextColor",
					"navigationDividerColor",
					"navigationItemFontFamily",
					"navigationItemFontSize",
					"navigationItemFontWeight",
					"padding_all",
					"paddingTop",
					"paddingRight",
					"paddingBottom",
					"paddingLeft",
					"padding"
				],
				properties: [
					"showNavigation",
					"showSocial",
					"showDisclaimer",
					"showCopyright",
					"showPoweredBy",
					"showDivider"
				],
				data: [
					"footerText",
					"footerDisclaimerLinkText",
					"footerDisclaimerText"
				]
			}
		},
		{
			moduleName: "header",
			vmoduleName: "header",
			label: "Header",
			category: "hidden",
			fields: {
				styles: [
					"headerContainerHeight",
					"headerContainerBackgroundColor",
					"headerContainerBorderBottomSize",
					"headerContainerBorderBottomColor",
					"contactBackgroundColor",
					"contactBackgroundColor_alpha",
					"contactTextColor",
					"contactButtonBorderRadius",
					"headerContainerPosition",
					"navigationItemTopLevelTextColor",
					"navigationItemTextFont",
					"navigationItemTextFontSize",
					"navigationItemTopLevelTextFontSize",
					"navigationItemTopLevelTextFontWeight",
					"navigationItemFontWeight",
					"navigationItemBgColor",
					"navigationItemTextColor",
					"navigationItemHoverBgColor",
					"navigationItemHoverTextColor",
					"hp_navigationItemBgColor",
					"hp_navigationItemTextColor",
					"hp_navigationItemHoverBgColor",
					"hp_navigationItemHoverTextColor",
					"navigationItemHoverTopLevelTextColor",
					"hp_navigationItemHoverTopLevelTextColor",
					"navigationItemHoverTopLevelBgColor",
					"hp_navigationItemHoverTopLevelBgColor",
					"hp_navigationItemTopLevelFontWeight",
					"hp_navigationItemTopLevelTextFontSize",
					"hp_navigationItemTextFont",
					"hp_navigationItemTopLevelTextColor",
					"navigationItemTopLevelFontWeight",
					"contactFontSize",
					"contactFontWeight",
					"hp_headerContainerBorderBottomSize",
					"hp_headerContainerBorderBottomColor",
					"hp_contactBackgroundColor",
					"hp_contactBackgroundColor_alpha",
					"hp_contactTextColor",
					"hp_contactButtonBorderRadius",
					"hp_contactFontSize",
					"hp_contactFontWeight",
					"hp_navigationItemTopLevelTextColor",
					"hp_navigationItemTextFont",
					"hp_navigationItemTextFontSize",
					"hp_navigationItemTopLevelTextFontSize",
					"hp_navigationItemTopLevelTextFontWeight",
					"hp_navigationItemFontWeight",
					"hp_headerContainerBackgroundColor_alpha",
					"hp_headerContainerBackgroundColor",
					"navigationContainerBackgroundColor",
					"hp_navigationContainerBackgroundColor",
					"fixed",
					"personalizationContainerBackgroundColor",
					"globalsettingsContainerBackgroundColor",
					"quicksearchContainerBackgroundColor",
					"quicksearchIconColor",
					"personalizationIconColor",
					"globalsettingsIconColor",
					"navigationMobileIconColor",
					"logoWidth",
					"toolIconsColor",
					"hp_toolIconsColor"
				],
				properties: [
					"layout",
					"logo_style",
					"hp_logo_style",
					"logo_image_dark",
					"logo_image_light",
					"background_type",
					"showContactModule",
					"showNavigationModule",
					"showBrandingModule",
					"showQuickSearchModule",
					"showPersonalizationModule",
					"showGlobalSettingsModule"
				],
				data: [
					"contact_type",
					"contact_phone",
					"contact_email"
				]
			}
		},
		{
			moduleName: "homepageimagecarousel",
			vmoduleName: "homepageimagecarousel",
			label: "Carousel",
			category: "hidden",
			fields: {
				properties: [
					"internalLayout",
					"layout",
					"showArrows",
					"showLPSW",
					"showLSPW",
					"showSlideInfo",
					"showPrice",
					"showBedrooms",
					"showBathrooms",
					"showSqft",
					"showAddress",
					"LPSWPlaceholder",
					"spaceBetweenSlides",
					"useParallax",
					"slideinfo_position",
					"customtext_position",
					"lpsw_position"
				],
				styles: [
					"containerBackgroundColor",
					"lpswInputBgColor",
					"lpswInputBorder",
					"carouselHeight",
					"containerHeight",
					"homepageCarouselSlideInfoBackgroundColor",
					"lpswInputTranspBgColor",
					"overlayBg"
				]
			}
		},
		{
			moduleName: "tiles",
			vmoduleName: "tiles",
			label: "Tiles",
			category: "content",
			fields: {
				properties: [ "layout" ],
				styles: [
					"borderColor",
					"borderRadius",
					"borderWidth",
					"rowGap",
					"columnGap",
					"titleColor",
					"titleAlignItems",
					"containerBackgroundColor",
					"containerBackgroundColor_alpha",
					"titleFontSize",
					"titleTextAlign",
					"titleFontFamily",
					"titleWrapperBgColor",
					"titleWrapperBgColor_alpha",
					"rows"
				],
				data: []
			}
		},
		{
			moduleName: "propertycarousel",
			vmoduleName: "propertycarousel",
			label: "Property",
			category: "content",
			fields: {
				properties: [
					"layout",
					"showTabs",
					"carouselTitle",
					"showTitle",
					"selectedTab",
					"propertyCarouselArrowPosition",
					"listingsOpensNewTab"
				],
				styles: [
					"containerBackgroundColor",
					"propertyCarouselListingCardWrapperBorderRadius",
					"propertyCarouselHeaderBackgroundColor",
					"propertyCarouselTitleColor",
					"propertyCarouselTitleFontFamily",
					"propertyCarouselTitleFontSize",
					"propertyCarouselTitleFontWeight",
					"propertyCarouselTitleFontStyle",
					"propertyCarouselTitleTextDecoration",
					"propertyCarouselTabActiveBackgroundColor",
					"propertyCarouselTabsBackgroundColor",
					"propertyCarouselTitleTextAlign",
					"propertyCarouselTabActiveColor",
					"propertyCarouselTabColor",
					"rows",
					"propertyCarouselHeaderPaddingTop",
					"propertyCarouselHeaderPaddingBottom",
					"propertyCarouselHeaderPadding",
					"typography"
				],
				data: [
					"tabs"
				]
			}
		},
		{
			moduleName: "propertycarousel",
			vmoduleName: "agent",
			label: "Agent",
			category: "content",
			fields: {
				properties: [
					"layout",
					"carouselTitle",
					"showTitle",
					"showOfficeName",
					"numberOfRows",
					"showAgentsWithoutPhoto",
					"numberOfColumns",
					"showAgentName",
					"showAgentPhone",
					"showAgentEmail",
					"showAgentPosition",
					"showOfficeAddress",
					"featured"
				],
				styles: [
					"propertyCarouselTitleTextAlign",
					"containerBackgroundColor",
					"propertyCarouselAgentCardBorderRadius",
					"propertyCarouselHeaderBackgroundColor",
					"propertyCarouselTitleColor",
					"propertyCarouselTitleFontFamily",
					"propertyCarouselTitleFontWeight",
					"propertyCarouselTitleFontStyle",
					"propertyCarouselTitleTextDecoration",
					"propertyCarouselTitleFontSize",
					"propertyCarouselHeaderPaddingTop",
					"propertyCarouselHeaderPaddingBottom",
					"propertyCarouselHeaderPadding",
					"typography"
				],
				data: []
			}
		},
		{
			moduleName: "aboutus",
			vmoduleName: "aboutus",
			label: "About",
			category: "content",
			fields: {
				properties: [
					"layout"
				],
				styles: [
					"containerBackgroundColor",
					"aboutUsContentContainerBGColor",
					"padding_all",
					"margin_all",
					"margin",
					"padding",
					"paddingLeft",
					"paddingTop",
					"paddingBottom",
					"paddingRight",
					"aboutUsContentPadding",
					"containerPaddingTop",
					"containerPaddingBottom",
					"containerPaddingLeft",
					"containerPaddingRight",
					"aboutUsTitleColor",
					"aboutUsTitleFontFamily",
					"aboutUsTitleFontSize",
					"aboutUsTitleFontWeight",
					"aboutUsDescriptionColor",
					"aboutUsDescriptionFontFamily",
					"aboutUsDescriptionFontSize",
					"sectionBorderRadius"
				],
				data: [
					"image",
					"title",
					"content"
				]
			}
		},
		{
			moduleName: "customhtmlcontainer",
			vmoduleName: "customhtmlcontainer",
			label: "Custom",
			category: "content",
			fields: {
				styles: [
					"margin_all",
					"containerMargin",
					"containerMarginTop",
					"containerMarginRight",
					"containerMarginBottom",
					"containerMarginLeft",
					"padding_all",
					"containerPadding",
					"containerPaddingTop",
					"containerPaddingRight",
					"containerPaddingBottom",
					"containerPaddingLeft",
					"containerBackgroundColor"
				],
				properties: [
					"layout"
				],
				data: ""
			}
		},
		{
			moduleName: "divider",
			vmoduleName: "divider",
			label: "Divider",
			category: "content",
			fields: {
				styles: [
					"dividerBorderStyle",
					"dividerBorderWidth",
					"dividerBorderColor",
					"dividerBackgroundColor",
					"dividerPaddingTop",
					"dividerPaddingBottom",
					"dividerPaddingLeft",
					"dividerPaddingRight"
				],
				properties: [
				],
				data: []
			}
		},
		{
			moduleName: "spacer",
			vmoduleName: "spacer",
			label: "Spacer",
			category: "content",
			fields: {
				styles: [
					"spacerHeight",
					"spacerBackgroundColor"
				],
				properties: [
				],
				data: []
			}
		}
	],
	widgetSettings: {
		homepageimagecarousel: {
			label: "Carousel",
			settingsGroups: [
				{
					category: "format",
					label: "SETTINGS",
					options: [
						{
							dataKey: "containerHeight",
							dataPath: "properties",
							type: "number", // pxnumber
							propertySuffix: "px",
							label: "Height",
							hideIf: "useParallax",
							cond: "==",
							condvalue: "true"
						}
					]
				}
			]
		},
		customhtmlcontainer: {
			label: "Custom",
			settingsGroups: [
				{
					category: "format",
					label: "SECTION",
					options: [
						{
							dataKey: "containerBackgroundColor",
							propertiesToUpdate: "--m-custom-html-container-background-color",
							type: "colorpicker",
							label: "Background"
						}
					]
				},
				{
					category: "format",
					label: "Padding",
					isSpacingSetting: true,
					isSpacingSettingId: "padding_all",
					options: [
						{
							width: "100px",
							dataKey: "containerPaddingTop",
							type: "number",
							propertySuffix: "px",
							label: "Top",
							labelInside: true,
							hideIf: "padding_all"
						},
						{
							width: "100px",
							dataKey: "containerPaddingBottom",
							type: "number",
							propertySuffix: "px",
							label: "Bottom",
							labelInside: true,
							hideIf: "padding_all"
						},
						{
							width: "100px",
							dataKey: "containerPaddingLeft",
							type: "number",
							propertySuffix: "px",
							label: "Left",
							labelInside: true,
							hideIf: "padding_all"
						},
						{
							width: "100px",
							dataKey: "containerPaddingRight",
							type: "number",
							propertySuffix: "px",
							label: "Right",
							labelInside: true,
							hideIf: "padding_all"
						},
						{
							type: "number",
							propertySuffix: "px",
							dataKey: "containerPadding",
							label: "All",
							labelInside: true,
							showIf: "padding_all"
						}
					]
				},
				{
					category: "format",
					label: "Margin",
					isSpacingSetting: true,
					isSpacingSettingId: "margin_all",
					options: [
						{
							width: "100px",
							dataKey: "containerMarginTop",
							type: "number",
							propertySuffix: "px",
							label: "Top",
							labelInside: true,
							hideIf: "margin_all"
						},
						{
							width: "100px",
							dataKey: "containerMarginBottom",
							type: "number",
							propertySuffix: "px",
							label: "Bottom",
							labelInside: true,
							hideIf: "margin_all"
						},
						{
							width: "100px",
							dataKey: "containerMarginLeft",
							type: "number",
							propertySuffix: "px",
							label: "Left",
							labelInside: true,
							hideIf: "margin_all"
						},
						{
							width: "100px",
							dataKey: "containerMarginRight",
							type: "number",
							propertySuffix: "px",
							label: "Right",
							labelInside: true,
							hideIf: "margin_all"
						},
						{
							type: "number",
							propertySuffix: "px",
							dataKey: "containerMargin",
							label: "All",
							labelInside: true,
							showIf: "margin_all"
						}
					]
				}
			]
		},
		header: {
			label: "Header",
			settingsGroups: [ {
				category: "format",
				label: "SETTINGS",
				options: [
					{
						dataKey: "headerContainerHeight",
						type: "number",
						propertySuffix: "px",
						label: "Height",
						value: 110,
						min: 80,
						step: 1,
						max: 300
					},
					{
						dataKey: "logoWidth",
						type: "number",
						label: "Logo Width",
						propertySuffix: "px",
						value: 150,
						min: 100,
						step: 1,
						max: 500
					}
				]
			},
			{
				category: "site_style",
				label: "SECTION",
				options: [
					{
						dataKey: "headerContainerBackgroundColor",
						dataValidation: "",
						type: "colorpicker",
						label: "Background",
						colorpicker: true
					},
					{
						dataKey: "headerContainerBorderBottomSize",
						type: "number",
						propertySuffix: "px",
						label: "Bottom Border",
						min: 0,
						step: 1,
						max: 25
					},
					{
						dataKey: "headerContainerBorderBottomColor",
						type: "colorpicker",
						label: "Border Color"
					},
					{
						dataKey: "navigationContainerBackgroundColor",
						type: "colorpicker",
						label: "Menu Bar",
						showIf: "layout",
						cond: "==",
						condvalue: "left_logo_menu_bar||center_logo_menu_bar"
					},
					{
						dataKey: "toolIconsColor",
						type: "colorpicker",
						label: "Tool Icons"
					}
				]
			},
			{
				category: "site_style",
				label: "MENU",
				options: [
					{
						dataKey: "navigationItemTopLevelTextColor",
						type: "colorpicker",
						label: "Color",
						colorpicker: true
					},
					{
						dataKey: "navigationItemTopLevelTextFontSize",
						type: "number",
						cssClass: "half-size first",
						propertySuffix: "px",
						label: "Size",
						min: 8,
						step: 1,
						max: 100
					},
					{
						dataKey: "navigationItemHoverTopLevelBgColor",
						type: "colorpicker",
						label: "Hover Backgroud",
						colorpicker: true
					},
					{
						dataKey: "navigationItemHoverTopLevelTextColor",
						type: "colorpicker",
						label: "Hover Text",
						colorpicker: true
					}
				]
			},
			{
				category: "site_style",
				label: "SUBMENU",
				options: [
					{
						dataKey: "navigationItemBgColor",
						type: "colorpicker",
						label: "Background",
						colorpicker: true
					},
					{
						dataKey: "navigationItemTextColor",
						type: "colorpicker",
						label: "Text",
						colorpicker: true
					},
					{
						dataKey: "navigationItemTextFontSize",
						type: "number",
						cssClass: "half-size first",
						propertySuffix: "px",
						label: "Size",
						min: 8,
						step: 1,
						max: 100
					},
					{
						dataKey: "navigationItemHoverBgColor",
						type: "colorpicker",
						label: "Hover Backgroud",
						colorpicker: true
					},
					{
						dataKey: "navigationItemHoverTextColor",
						type: "colorpicker",
						label: "Hover Text",
						colorpicker: true
					}
				]
			},
			{
				category: "site_style",
				label: "CONTACT",
				hideIf: "contact_type",
				cond: "==",
				condvalue: "none",
				options: [
					{
						dataKey: "contactBackgroundColor",
						type: "colorpicker",
						label: "Button Color",
						rgba: true,
						showIf: "contact_type",
						cond: "==",
						condvalue: "button"
					},
					{
						dataKey: "contactButtonBorderRadius",
						type: "number",
						propertySuffix: "px",
						// propertiesToUpdate: "--m-contact-button-border-radius",
						label: "Rounded Corners",
						min: 0,
						step: 1,
						max: 25,
						showIf: "contact_type",
						cond: "==",
						condvalue: "button"
					},
					{
						dataKey: "contactTextColor",
						type: "colorpicker",
						label: "Color",
						hideIf: "contact_type",
						cond: "==",
						condvalue: "none"
					},

					{
						dataKey: "contactFontSize",
						type: "number",
						cssClass: "half-size first",
						propertySuffix: "px",
						label: "Size",
						min: 8,
						step: 1,
						max: 100,
						hideIf: "contact_type",
						cond: "==",
						condvalue: "none"
					}
				]
			},
			{
				category: "homepage_style",
				label: "SECTION",
				options: [
					{
						dataKey: "hp_headerContainerBackgroundColor",
						dataValidation: "",
						type: "colorpicker",
						label: "Background",
						rgba: true,
						colorpicker: true
					},
					{
						dataKey: "hp_headerContainerBorderBottomSize",
						type: "number",
						propertySuffix: "px",
						label: "Bottom Border",
						min: 0,
						step: 1,
						max: 25
					},
					{
						dataKey: "hp_headerContainerBorderBottomColor",
						type: "colorpicker",
						label: "Border Color"
					},
					{
						dataKey: "hp_navigationContainerBackgroundColor",
						type: "colorpicker",
						label: "Menu Bar",
						showIf: "layout",
						cond: "==",
						condvalue: "left_logo_menu_bar||center_logo_menu_bar"
					},
					{
						dataKey: "hp_toolIconsColor",
						type: "colorpicker",
						label: "Tool Icons"
					}
				]
			},
			{
				category: "homepage_style",
				label: "MENU",
				options: [
					{
						dataKey: "hp_navigationItemTopLevelTextColor",
						type: "colorpicker",
						label: "Color",
						colorpicker: true
					},
					{
						dataKey: "hp_navigationItemTopLevelTextFontSize",
						type: "number",
						cssClass: "half-size first",
						propertySuffix: "px",
						label: "Size",
						min: 8,
						step: 1,
						max: 100
					},
					{
						dataKey: "hp_navigationItemHoverTopLevelBgColor",
						type: "colorpicker",
						label: "Hover Backgroud",
						colorpicker: true
					},
					{
						dataKey: "hp_navigationItemHoverTopLevelTextColor",
						type: "colorpicker",
						label: "Hover Text",
						colorpicker: true
					}
				]
			},
			{
				category: "homepage_style",
				label: "SUBMENU",
				options: [
					{
						dataKey: "hp_navigationItemBgColor",
						type: "colorpicker",
						label: "Background",
						colorpicker: true
					},
					{
						dataKey: "hp_navigationItemTextColor",
						type: "colorpicker",
						label: "Text",
						colorpicker: true
					},
					{
						dataKey: "hp_navigationItemTextFontSize",
						type: "number",
						cssClass: "half-size first",
						propertySuffix: "px",
						label: "Size",
						min: 8,
						step: 1,
						max: 100
					},
					{
						dataKey: "hp_navigationItemHoverBgColor",
						type: "colorpicker",
						label: "Hover Backgroud",
						colorpicker: true
					},
					{
						dataKey: "hp_navigationItemHoverTextColor",
						type: "colorpicker",
						label: "Hover Text",
						colorpicker: true
					}
				]
			},
			{
				category: "homepage_style",
				label: "CONTACT",
				hideIf: "contact_type",
				cond: "==",
				condvalue: "none",
				options: [
					{
						dataKey: "hp_contactBackgroundColor",
						type: "colorpicker",
						label: "Button Color",
						rgba: true,
						showIf: "contact_type",
						cond: "==",
						condvalue: "button"
					},
					{
						dataKey: "hp_contactButtonBorderRadius",
						type: "number",
						propertySuffix: "px",
						// propertiesToUpdate: "--m-contact-button-border-radius",
						label: "Rounded Corners",
						min: 0,
						step: 1,
						max: 25,
						showIf: "contact_type",
						cond: "==",
						condvalue: "button"
					},
					{
						dataKey: "hp_contactTextColor",
						type: "colorpicker",
						label: "Color",
						hideIf: "contact_type",
						cond: "==",
						condvalue: "none"
					},

					{
						dataKey: "hp_contactFontSize",
						type: "number",
						cssClass: "half-size first",
						propertySuffix: "px",
						label: "Size",
						min: 8,
						step: 1,
						max: 100,
						hideIf: "contact_type",
						cond: "==",
						condvalue: "none"
					}
				]
			}
			]
		},
		spacer: {
			label: "Spacer",
			settingsGroups: [ {
				category: "format",
				label: "SECTION",
				options: [
					{
						dataKey: "spacerHeight",
						type: "number",
						propertiesToUpdate: "--m-spacer-height",
						propertySuffix: "px",
						label: "Height"
					},
					{
						dataKey: "spacerBackgroundColor",
						type: "colorpicker",
						propertiesToUpdate: "--m-spacer-background-color",
						label: "Background"
					}
				]
			}
			]
		},
		divider: {
			label: "Divider",
			settingsGroups: [
				{
					category: "format",
					label: "SECTION",
					options: [
						{
							dataKey: "dividerBackgroundColor",
							propertiesToUpdate: "--m-divider-background-color",
							type: "colorpicker",
							label: "Background"
						}
					]
				},
				{
					category: "format",
					label: "LINE",
					options: [
						{
							dataKey: "dividerBorderWidth",
							type: "number",
							propertiesToUpdate: "--m-divider-border-width",
							propertySuffix: "px",
							label: "Thickness"
						},
						{
							dataKey: "dividerBorderColor",
							type: "colorpicker",
							propertiesToUpdate: "--m-divider-border-color",
							label: "Color"
						}
					]
				},
				{
					category: "format",
					label: "Padding",
					isSpacingSetting: true,
					isSpacingSettingId: "padding_all",
					options: [
						{
							width: "100px",
							dataKey: "dividerPaddingTop",
							type: "number",
							propertySuffix: "px",
							label: "Top",
							labelInside: true,
							hideIf: "padding_all"
						},
						{
							width: "100px",
							dataKey: "dividerPaddingBottom",
							propertySuffix: "px",
							type: "number",
							label: "Bottom",
							labelInside: true,
							hideIf: "padding_all"
						},
						{
							width: "100px",
							dataKey: "dividerPaddingLeft",
							type: "number",
							propertySuffix: "px",
							label: "Left",
							labelInside: true,
							hideIf: "padding_all"
						},
						{
							width: "100px",
							dataKey: "dividerPaddingRight",
							type: "number",
							propertySuffix: "px",
							label: "Right",
							labelInside: true,
							hideIf: "padding_all"
						},
						{
							propertySuffix: "px",
							type: "number",
							dataKey: "dividerPadding",
							label: "All",
							labelInside: true,
							showIf: "padding_all"
						}
					]
				}
			]
		},
		aboutus: {
			label: "About",
			settingsGroups: [ {
				category: "format",
				label: "Padding",
				isSpacingSetting: true,
				isSpacingSettingId: "padding_all",
				options: [
					{
						width: "100px",
						dataKey: "paddingTop",
						type: "number",
						propertySuffix: "px",
						label: "Top",
						labelInside: true,
						hideIf: "padding_all"
					},
					{
						width: "100px",
						dataKey: "paddingBottom",
						type: "number",
						propertySuffix: "px",
						label: "Bottom",
						labelInside: true,
						hideIf: "padding_all"
					},
					{
						width: "100px",
						dataKey: "paddingLeft",
						type: "number",
						propertySuffix: "px",
						label: "Left",
						labelInside: true,
						hideIf: "padding_all"
					},
					{
						width: "100px",
						dataKey: "paddingRight",
						type: "number",
						propertySuffix: "px",
						label: "Right",
						labelInside: true,
						hideIf: "padding_all"
					},
					{
						type: "number",
						propertySuffix: "px",
						dataKey: "padding",
						label: "All",
						labelInside: true,
						showIf: "padding_all"
					}
				]
			},
			{
				category: "format",
				label: "Margin",
				isSpacingSetting: true,
				isSpacingSettingId: "margin_all",
				options: [
					{
						width: "100px",
						dataKey: "containerPaddingTop",
						type: "number",
						propertySuffix: "px",
						label: "Top",
						labelInside: true,
						hideIf: "margin_all"
					},
					{
						width: "100px",
						dataKey: "containerPaddingBottom",
						type: "number",
						propertySuffix: "px",
						label: "Bottom",
						labelInside: true,
						hideIf: "margin_all"
					},
					{
						width: "100px",
						dataKey: "containerPaddingLeft",
						type: "number",
						propertySuffix: "px",
						label: "Left",
						labelInside: true,
						hideIf: "margin_all"
					},
					{
						width: "100px",
						dataKey: "containerPaddingRight",
						type: "number",
						propertySuffix: "px",
						label: "Right",
						labelInside: true,
						hideIf: "margin_all"
					},
					{
						type: "number",
						dataKey: "margin",
						propertySuffix: "px",
						label: "All",
						labelInside: true,
						showIf: "margin_all"
					}
				]
			},
			{
				category: "style",
				label: "SECTION",
				options: [
					{
						dataKey: "containerBackgroundColor",
						type: "colorpicker",
						label: "Background"
					},
					{
						dataKey: "aboutUsContentContainerBGColor",
						type: "colorpicker",
						label: "Text Area"
					},
					{
						dataKey: "sectionBorderRadius",
						type: "number", // pxnumber
						propertySuffix: "px",
						label: "Rounded Corners",
						min: 0,
						max: 100,
						step: 1,
						value: 0
					}
				]
			},
			{
				category: "style",
				label: "TITLE",
				options: [
					{
						dataKey: "aboutUsTitleColor",
						type: "colorpicker",
						label: "Color"
					},
					{
						dataKey: "aboutUsTitleFontSize",
						type: "number", // pxnumber
						propertySuffix: "px",
						label: "Size",
						min: 16,
						max: 100,
						step: 1
					}
				]
			},
			{
				category: "style",
				label: "TEXT",
				options: [
					{
						dataKey: "aboutUsDescriptionColor",
						type: "colorpicker",
						label: "Color"
					},
					{
						dataKey: "aboutUsDescriptionFontSize",
						type: "number", // pxnumber
						propertySuffix: "px",
						label: "Size",
						min: 6,
						max: 100,
						step: 1
					}
				]
			}
			]
		},
		agent: {
			label: "Agent",
			settingsGroups: [ {
				category: "style",
				label: "SETTINGS",
				options: [
					{
						dataKey: "containerBackgroundColor",
						type: "colorpicker",
						propertiesToUpdate: "--m-propertycarousel-container-background-color",
						label: "Background"
					},
					{
						dataKey: "propertyCarouselAgentCardBorderRadius",
						propertiesToUpdate: "--m-propertycarousel-agent-card-border-radius",
						propertySuffix: "px",
						type: "number", // pxnumber
						min: 0,
						max: 100,
						step: 1,
						label: "Rounded Corners"
					}
				]
			},
			{
				category: "style",
				label: "HEADER",
				options: [
					{
						dataKey: "propertyCarouselHeaderBackgroundColor",
						propertiesToUpdate: "--m-propertycarousel-header-background-color",
						type: "colorpicker",
						label: "Background"
					},
					{
						dataKey: "propertyCarouselTitleColor",
						propertiesToUpdate: "--m-propertycarousel-title-color|--m-propertycarousel-arrow-color",
						type: "colorpicker",
						label: "Text"
					},
					{
						dataKey: "propertyCarouselTitleFontSize",
						type: "number", // pxnumber
						label: "Size",
						cssClass: "half-size first",
						propertiesToUpdate: "--m-propertycarousel-title-font-size",
						propertySuffix: "px",
						min: 6,
						max: 100,
						step: 1
					}
				]
			}
			]

		},
		tiles: {
			label: "Tiles",
			settingsGroups: [
				{
					category: "format",
					label: "SETTINGS",
					options: [
						{
							dataKey: "rows",
							type: "number", // pxnumber
							min: 1,
							max: 4,
							step: 1,
							label: "Rows"
						}
					]
				},
				{
					category: "format",
					label: "MARGIN",
					options: [
						{
							dataKey: "columnGap",
							type: "number",
							propertiesToUpdate: "--m-tiles-grid-column-gap|--m-tiles-grid-row-gap",
							propertySuffix: "px",
							label: "",
							min: 0,
							max: 150,
							step: 5
						}
					]
				},
				{
					category: "style",
					label: "SECTION",
					options: [
						{
							dataKey: "containerBackgroundColor",
							dataValidation: "",
							propertiesToUpdate: "--m-tiles-grid-container-background-color",
							type: "colorpicker",
							label: "Background"
						},
						{
							dataKey: "borderRadius",
							type: "number", // pxnumber
							label: "Rounded Corners",
							propertiesToUpdate: "--m-tiles-grid-item-border-radius",
							propertySuffix: "px",
							min: 0,
							max: 100,
							step: 1,
							value: 0,
							hideIf: "layout",
							cond: "==",
							condvalue: "circles"
						},
						{
							dataKey: "borderWidth",
							propertiesToUpdate: "--m-tiles-grid-item-border-width",
							propertySuffix: "px",
							type: "number", // pxnumber
							label: "Border",
							min: 0,
							max: 10,
							step: 1,
							value: 0
						},
						{
							dataKey: "borderColor",
							propertiesToUpdate: "--m-tiles-grid-item-border-color",
							dataValidation: "",
							type: "colorpicker",
							label: "Border Color"
						}
					]
				},
				{
					category: "style",
					label: "TITLES",
					options: [
						{
							dataKey: "titleWrapperBgColor",
							type: "colorpicker",
							label: "Background",
							rgba: true
						},
						{
							dataKey: "titleColor",
							isTitle: true,
							type: "colorpicker",
							label: "Text"
						},
						{
							dataKey: "titleFontSize",
							type: "number", // pxnumber
							propertySuffix: "px",
							label: "Size",
							min: 6,
							max: 100,
							step: 1
						}
					]
				}
			]
		},
		propertycarousel: {
			label: "Property",
			settingsGroups: [
				{
					category: "style",
					label: "SETTINGS",
					options: [
						{
							dataKey: "containerBackgroundColor",
							type: "colorpicker",
							propertiesToUpdate: "--m-propertycarousel-container-background-color",
							label: "Background"
						},
						{
							dataKey: "propertyCarouselListingCardWrapperBorderRadius",
							type: "number", // pxnumber
							propertiesToUpdate: "--m-propertycarousel-listing-card-wrapper-border-radius",
							propertySuffix: "px",
							min: 0,
							max: 100,
							step: 1,
							label: "Rounded Corners"
						}
					]
				},
				{
					category: "style",
					label: "HEADER",
					options: [
						{
							dataKey: "propertyCarouselHeaderBackgroundColor",
							type: "colorpicker",
							propertiesToUpdate: "--m-propertycarousel-header-background-color",
							label: "Background"
						},
						{
							dataKey: "propertyCarouselTitleColor",
							type: "colorpicker",
							propertiesToUpdate: "--m-propertycarousel-title-color|--m-propertycarousel-arrow-color",
							isTitle: true,
							label: "Text"
						},
						{
							dataKey: "propertyCarouselTitleFontSize",
							type: "number", // pxnumber
							label: "Size",
							cssClass: "half-size first",
							propertiesToUpdate: "--m-propertycarousel-title-font-size",
							propertySuffix: "px",
							min: 6,
							max: 100,
							step: 1
						},
						{
							cssClass: "half-size first",
							dataKey: "propertyCarouselHeaderPaddingTop",
							type: "number",
							propertySuffix: "px",
							label: "Top",
							labelInside: true
						},
						{
							cssClass: "half-size last",
							dataKey: "propertyCarouselHeaderPaddingBottom",
							type: "number",
							propertySuffix: "px",
							label: "Bottom",
							labelInside: true
						}
					]
				},
				{
					category: "style",
					label: "TABS",
					options: [
						{
							dataKey: "propertyCarouselTabsBackgroundColor",
							type: "colorpicker",
							label: "Background"
						},
						{
							dataKey: "propertyCarouselTabColor",
							propertiesToUpdate: "--m-propertycarousel-tab-color",
							type: "colorpicker",
							label: "Text"
						},
						{
							dataKey: "propertyCarouselTabActiveBackgroundColor",
							type: "colorpicker",
							propertiesToUpdate: "--m-propertycarousel-tab-active-background-color",
							label: "Selected Tab Color"
						},
						{
							dataKey: "propertyCarouselTabActiveColor",
							type: "colorpicker",
							propertiesToUpdate: "--m-propertycarousel-tab-active-color",
							label: "Selected Tab Text"
						}
					]
				}
			]
		},
		footer: {
			label: "Footer",
			settingsGroups: [
				{
					category: "format",
					label: "Padding",
					isSpacingSetting: true,
					isSpacingSettingId: "padding_all",
					options: [
						{
							width: "100px",
							dataKey: "paddingTop",
							type: "number",
							propertySuffix: "px",
							label: "Top",
							labelInside: true,
							hideIf: "padding_all"
						},
						{
							width: "100px",
							dataKey: "paddingBottom",
							type: "number",
							propertySuffix: "px",
							label: "Bottom",
							labelInside: true,
							hideIf: "padding_all"
						},
						{
							width: "100px",
							dataKey: "paddingLeft",
							type: "number",
							propertySuffix: "px",
							label: "Left",
							labelInside: true,
							hideIf: "padding_all"
						},
						{
							width: "100px",
							dataKey: "paddingRight",
							type: "number",
							propertySuffix: "px",
							label: "Right",
							labelInside: true,
							hideIf: "padding_all"
						},
						{
							type: "number",
							dataKey: "padding",
							propertySuffix: "px",
							label: "All",
							labelInside: true,
							showIf: "padding_all"
						},
						{
							type: "button",
							dataKey: "editContent",
							ignoreInitialCSS: true,
							buttonCssClass: "js-edit-footer-text-content btn-small small-roundness button btn btn-regular-accent btn-hover-primary btn-full-width mt20",
							buttonText: "EDIT FOOTER TEXT"
						}
					]
				},
				{
					category: "style",
					label: "SECTION",
					options: [
						{
							dataKey: "containerBackgroundColor",
							type: "colorpicker",
							label: "Background"
						}
					]
				},
				{
					category: "style",
					label: "MENU",
					options: [
						{
							dataKey: "navigationItemTextColor",
							type: "colorpicker",
							label: "Text"
						},
						{
							dataKey: "navigationDividerColor",
							type: "colorpicker",
							label: "Divider"
						},
						{
							dataKey: "navigationItemFontSize",
							type: "number", // pxnumber
							propertySuffix: "px",
							label: "Size",
							min: 6,
							max: 100,
							step: 1
						}
					]
				}
			]
		}
	},
	widgetDefaultSettings: {
		header: {
			props: {
				properties: {
					layout: "left_logo_center_menu",
					logoWidth: "",
					logo_style: "dark",
					hp_logo_style: "dark",
					showContactModule: "true",
					showNavigationModule: "true",
					showBrandingModule: "true",
					showQuickSearchModule: "true",
					showPersonalizationModule: "true",
					showGlobalSettingsModule: "true"
				},
				styles: {
					headerContainerBackgroundColor: "var(--style-color-0)",
					hp_headerContainerBackgroundColor: "var(--style-color-0)",
					hp_headerContainerBackgroundColor_alpha: "25",
					headerContainerHeight: "88",
					hp_headerContainerHeight: "88",
					logoWidth: "150",
					contactFontSize: "16",
					contactFontWeight: "bold",
					contactButtonBorderRadius: "5",
					hp_contactButtonBorderRadius: "5",
					headerContainerBorderBottomSize: "1",
					hp_headerContainerBorderBottomSize: "1",
					headerContainerBorderBottomColor: "#cccccc",
					hp_headerContainerBorderBottomColor: "#cccccc",
					navigationItemTextFontSize: "14",
					hp_navigationItemTextFontSize: "14",
					navigationItemTopLevelTextFontSize: "14",
					hp_navigationItemTopLevelTextFontSize: "14",
					navigationItemFontWeight: "bold",
					hp_navigationItemFontWeight: "bold",
					navigationItemTopLevelFontWeight: "bold",
					hp_navigationItemTopLevelFontWeight: "bold",
					personalizationContainerBackgroundColor: "transparent",
					globalsettingsContainerBackgroundColor: "transparent",
					quicksearchContainerBackgroundColor: "transparent",
					quicksearchIconColor: "#fff",
					personalizationIconColor: "#fff",
					globalsettingsIconColor: "#fff",
					navigationContainerBackgroundColor: "#00000088",
					hp_navigationContainerBackgroundColor: "#00000088",
					contactBackgroundColor: "#646464",
					contactBackgroundColor_alpha: "100"
				},
				data: {
					contact: {
						contact_type: "none",
						contact_email: "",
						contact_phone: ""
					},
					contact_type: "none",
					contact_email: "",
					contact_phone: ""
				}
			}
		},
		footer: {
			props: {
				properties: {
					showNavigation: "true",
					showSocial: "true",
					showDisclaimer: "true",
					showCopyright: "true",
					showPoweredBy: "true",
					showDivider: "true"
				},
				styles: {
					containerBackgroundColor: "var(--style-color-0)",
					navigationItemTextColor: "var(--style-color-4)",
					navigationDividerColor: "var(--style-color-4)",
					navigationItemFontFamily: "var(--font-dynamic-title-font)",
					navigationItemFontSize: "14",
					navigationItemFontWeight: "bold"
				},
				data: {
					footerText: "",
					disclaimer: "",
					social: [],
					menuItems: []
				}
			}
		},
		homepageimagecarousel: {
			props: {
				properties: {
					internalLayout: "topsearch-slideinfobottom",
					layout: "top_white_slide_info_bottom",
					LPSWPlaceholder: "Location, Address, Zip, ID or Agent",
					useParallax: "true",
					spaceBetweenSlides: "0",
					showLPSW: "false",
					showLSPW: "false",
					showSlideInfo: "true",
					showPrice: "true",
					showBedrooms: "true",
					showBathrooms: "true",
					showSqft: "true",
					showAddress: "true"
				},
				styles: {
					lpswInputBgColor: "transparent",
					lpswInputBorder: "1px solid #00000088",
					containerHeight: "750"
				}
			}
		},
		agent: {
			CarouselType: "agent",
			props: {
				properties: {
					layout: "agent_showcase",
					showTabs: "true",
					showTitle: "true",
					showAgentName: "true",
					showAgentPhone: "true",
					showAgentEmail: "true",
					showAgentPosition: "true",
					showOfficeAddress: "true",
					showOfficeName: "false",
					numberOfRows: 1,
					numberOfColumns: 3,
					featured: "false"
				},
				styles: {
					containerBackgroundColor: "transparent",
					propertyCarouselTitleFontSize: "16",
					propertyCarouselAgentCardBorderRadius: 0,
					propertyCarouselTitleFontWeight: "bold",
					propertyCarouselTitleFontStyle: "normal",
					propertyCarouselTitleTextDecoration: "none",
					propertyCarouselHeaderPaddingTop: "20",
					propertyCarouselHeaderPaddingBottom: "20",
					propertyCarouselHeaderPadding: "20px"
				}
			}
		},
		aboutus: {
			props: {
				properties: {
					layout: "text_over_image"
				},
				styles: {
					containerBackgroundColor: "transparent",
					aboutUsTitleFontSize: "37",
					aboutUsDescriptionFontSize: "16",
					padding_all: false,
					margin_all: false,
					margin: 25,
					padding: 25,
					paddingLeft: 25,
					paddingTop: 25,
					paddingBottom: 25,
					paddingRight: 25,
					aboutUsContentPadding: 25,
					containerPaddingTop: 25,
					containerPaddingBottom: 25,
					containerPaddingLeft: 25,
					containerPaddingRight: 25
				},
				data: {
					image: "",
					content: "",
					title: ""
				}
			}
		},
		tiles: {
			props: {
				properties: {
					layout: "checkerboard"
				},
				styles: {
					borderRadius: "5",
					columnGap: 20,
					rowGap: 20,
					titleAlignItems: "center",
					containerBackgroundColor: "transparent",
					titleColor: "var(--style-color-4)",
					titleFontFamily: "var(--font-secondary)",
					titleFontSize: "14",
					titleWrapperBgColor: "rgba(0,0,0,0.5)",
					titleWrapperBgColor_alpha: 100,
					rows: 1
				}
			}
		},
		spacer: {
			props: {
				properties: {
					layout: "preview"
				},
				styles: {
					spacerHeight: 50,
					spacerBackgroundColor: "transparent"
				},
				data: {}
			}
		},
		divider: {
			props: {
				properties: {
					layout: "preview"
				},
				styles: {
					dividerBorderStyle: "solid",
					dividerBorderWidth: 4,
					dividerBorderColor: "#ccc",
					dividerBackgroundColor: "transparent",
					dividerPaddingTop: 20,
					dividerPaddingBottom: 20,
					dividerPaddingLeft: 20,
					dividerPaddingRight: 20,
					dividerPadding: 20,
					padding_all: true
				},
				data: {}
			}
		},
		propertycarousel: {
			CarouselType: "listing",
			props: {
				properties: {
					layout: "listing_cards",
					showTabs: "true",
					showTitle: "true",
					rows: 1,
					selectedTab: 1,
					listingsOpensNewTab: "false"
				},
				styles: {
					containerBackgroundColor: "transparent",
					propertyCarouselTitleFontSize: "16",
					propertyCarouselTitleFontWeight: "bold",
					propertyCarouselTitleFontStyle: "normal",
					propertyCarouselTitleTextDecoration: "none",
					propertyCarouselHeaderPaddingTop: "20",
					propertyCarouselHeaderPaddingBottom: "20",
					propertyCarouselHeaderPadding: "20px 20px 20px"
				},
				data: {
					tabs: [],
					result: {
						selectedTab: 1
					}
				}
			}
		},
		customhtmlcontainer: {
			props: {
				properties: {
					layout: "preview"
				},
				styles: {
					margin_all: "true",
					containerMargin: 0,
					containerMarginTop: 0,
					containerMarginRight: 0,
					containerMarginLeft: 0,
					containerMarginBottom: 0,
					containerPadding: 20,
					containerPaddingTop: 20,
					containerPaddingBottom: 20,
					containerPaddingLeft: 20,
					containerPaddingRight: 20
				},
				data: "Insert your content here ... "
			}
		}
	}
};
