type AgentProperties = {
    layout: string;
    showTabs: string;
    showTitle: string;
    showAgentName: string;
    showAgentPhone: string;
    showAgentEmail: string;
    showAgentPosition: string;
    showOfficeAddress: string;
    showOfficeName: string;
    numberOfRows: number;
    numberOfColumns: number;
    featured: string;
};

type AgentStyles = {
    containerBackgroundColor: string;
    propertyCarouselTitleFontSize: string;
    propertyCarouselAgentCardBorderRadius: string;
    propertyCarouselTitleFontWeight: string;
    propertyCarouselTitleFontStyle: string;
    propertyCarouselTitleTextDecoration: string;
    propertyCarouselHeaderPaddingTop: string;
    propertyCarouselHeaderPaddingBottom: string;
    propertyCarouselHeaderPadding: string;
    propertyCarouselTitleColor: string;
    propertyCarouselArrowColor: string;
};

export type AgentProps = {
    properties: AgentProperties;
    styles: AgentStyles;
};

export type AgentModule = {
    uuid: string;
    moduleName: "agent";
    CarouselType: "listing";
    props: AgentProps;
};
