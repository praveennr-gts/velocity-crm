type PropertyProperties = {
    layout: string;
    showTabs: string;
    showTitle: string;
    rows: number;
    selectedTab:number;
};

type PropertyStyles = {
    containerBackgroundColor: string;
    propertyCarouselTitleFontSize: string;
    propertyCarouselTitleFontWeight: string;
    propertyCarouselTitleFontStyle: string;
    propertyCarouselTitleTextDecoration: string;
    propertyCarouselHeaderPaddingTop: string;
    propertyCarouselHeaderPaddingBottom: string;
    propertyCarouselHeaderPadding: string;
    propertyCarouselArrowColor: string;
    propertyCarouselTitleColor: string;
};

type PropertyData = {
    tabs: any[];
    result: {
        selectedTab: number;
    }
};

export type PropertyProps = {
    properties: PropertyProperties;
    styles: PropertyStyles;
    data: PropertyData;
};

export type PropertyModule = {
    uuid: string;
    moduleName: "propertycarousel";
    CarouselType: "listing";
    props: PropertyProps;
};
