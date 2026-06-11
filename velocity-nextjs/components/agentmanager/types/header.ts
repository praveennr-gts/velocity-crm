type HeaderProperties = {
	layout: string;
	logo_style: string;
	hp_logo_style: string;
	showContactModule: string;
	showNavigationModule: string;
	showBrandingModule: string;
	showQuickSearchModule: string;
	showPersonalizationModule: string;
	showGlobalSettingsModule: string;
	background_type: string;
};

type HeaderStyles = {
	headerContainerBackgroundColor: string;
	hp_headerContainerBackgroundColor: string;
	hp_headerContainerBackgroundColor_alpha: string;
	headerContainerHeight: string;
	hp_headerContainerHeight: string;
	logoWidth: string;
	contactFontSize: string;
	contactFontWeight: string;
	contactButtonBorderRadius: string;
	hp_contactButtonBorderRadius: string;
	headerContainerBorderBottomSize: string;
	hp_headerContainerBorderBottomSize: string;
	headerContainerBorderBottomColor: string;
	hp_headerContainerBorderBottomColor: string;
	navigationItemTextFontSize: string;
	hp_navigationItemTextFontSize: string;
	navigationItemTopLevelTextFontSize: string;
	hp_navigationItemTopLevelTextFontSize: string;
	navigationItemFontWeight: string;
	hp_navigationItemFontWeight: string;
	navigationItemTopLevelFontWeight: string;
	hp_navigationItemTopLevelFontWeight: string;
	personalizationContainerBackgroundColor: string;
	globalsettingsContainerBackgroundColor: string;
	quicksearchContainerBackgroundColor: string;
	quicksearchIconColor: string;
	personalizationIconColor: string;
	globalsettingsIconColor: string;
	navigationContainerBackgroundColor: string;
	hp_navigationContainerBackgroundColor: string;
	contactBackgroundColor: string;
	contactBackgroundColor_alpha: string;
	toolIconsColor: string;
	hp_toolIconsColor: string;
	navigationItemTopLevelTextColor: string;
	hp_navigationItemTopLevelTextColor: string;
	navigationMobileIconColor: string;
};

type HeaderData = {
	contact: {
		type: string;
		phone: string;
		email: string;
		contact_type: string;
		contact_email: string;
		contact_phone: string;
	};
	contact_type: string;
	contact_email: string;
	contact_phone: string;
};

export type HeaderProps = {
	properties: HeaderProperties;
	styles: HeaderStyles;
	data: HeaderData;
};

export type HeaderModule = {
	uuid: string;
	moduleName: "header";
	props: HeaderProps;
};
