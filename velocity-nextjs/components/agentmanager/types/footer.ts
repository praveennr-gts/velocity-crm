type FooterProperties = {
    showNavigation: string;
    showSocial: string;
    showDisclaimer: string;
    showCopyright: string;
    showPoweredBy: string;
    showDivider: string;
};

type FooterStyles = {
    containerBackgroundColor: string;
    navigationItemTextColor: string;
    navigationDividerColor: string;
    navigationItemFontFamily: string;
    navigationItemFontSize: string;
    navigationItemFontWeight: string;
	paddingTop: number;
	paddingRight: number;
    paddingBottom: number;
    paddingLeft: number;
    padding: number;
	padding_all: boolean;
};

type FooterData = {
    footerText: string;
    disclaimer: string;
    social: any[];
    menuItems: any[];
};

export type FooterProps = {
    properties: FooterProperties;
    styles: FooterStyles;
    data: FooterData;
};

export type FooterModule = {
    uuid: string;
    moduleName: "footer";
    props: FooterProps;
};
