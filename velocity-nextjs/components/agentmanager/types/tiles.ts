type TilesProperties = {
    layout: string;
};

type TilesStyles = {
    borderRadius: string;
    columnGap: number;
    rowGap: number;
    titleAlignItems: string;
    containerBackgroundColor: string;
    titleColor: string;
    titleFontFamily: string;
    titleFontSize: string;
    titleWrapperBgColor: string;
    titleWrapperBgColor_alpha: number;
    rows: number;
};

export type TilesProps = {
    properties: TilesProperties;
    styles: TilesStyles;
};

export type TilesModule = {
    uuid: string;
    moduleName: "tiles";
    props: TilesProps;
};
