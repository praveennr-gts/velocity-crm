type AboutusProperties = {
    layout: string;
};

export type AboutusStyles = {
    containerBackgroundColor: string;
    aboutUsTitleFontSize: string;
    aboutUsDescriptionFontSize: string;
    padding_all: boolean;
    margin_all: boolean;
    margin: string;
    padding: string;
    paddingLeft: string;
    paddingTop: string;
    paddingBottom: string;
    paddingRight: string;
    aboutUsContentPadding: string;
    containerPaddingTop: string;
    containerPaddingBottom: string;
    containerPaddingLeft: string;
    containerPaddingRight: string;
};

type AboutusData = {
    image:  string;
    content:  string;
    title:  string;
};

export type AboutusProps = {
    properties: AboutusProperties;
    styles: AboutusStyles;
    data: AboutusData;
};

export type AboutusModule = {
    uuid: string;
    moduleName: "aboutus";
    props: AboutusProps;
};
