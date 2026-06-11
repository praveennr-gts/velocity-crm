type CustomHtmlProperties = {
    layout: string;
};

type CustomHtmlStyles = {
    margin_all: boolean;
    padding_all: boolean;
    containerMargin: string;
    containerMarginTop: string;
    containerMarginRight: string;
    containerMarginLeft: string;
    containerMarginBottom: string;
    containerPadding: string;
    containerPaddingTop: string;
    containerPaddingBottom: string;
    containerPaddingLeft: string;
    containerPaddingRight: string;
};

export type CustomHtmlProps = {
    props: CustomHtmlProperties;
    styles: CustomHtmlStyles;
    data: string;
};

export type CustomHtmlModule = {
    uuid: string;
    moduleName: "customhtmlcontainer";
    props: CustomHtmlProps;
};
