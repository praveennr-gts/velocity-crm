export interface IPreviewPayload {
    header:       Header;
    modules:      Module[];
    footer:       Footer;
    collection:   number;
    saved:        boolean;
    siteSettings: SiteSettings;
}

export interface Footer {
    uuid:       string;
    moduleName: string;
    moduleId:   string;
    renderAs:   string;
    props:      FooterProps;
    isFooter:   boolean;
    data:       FooterData;
    properties: FooterProperties;
    styles:     FooterStyles;
}

export interface FooterData {
    footerText:               string;
    disclaimer:               string;
    social:                   any[];
    menuItems:                MenuItem[];
    copyright:                string;
    footerDisclaimerLinkText: string;
    footerDisclaimerText:     string;
    poweredBy:                string;
    navigation:               MenuItem[];
}

export interface MenuItem {
    label:                     string;
    Text:                      string;
    url:                       URL;
    URL:                       URL;
    Title:                     string;
    RequiresAuthenticatedUser: boolean;
    UseNoFollowRel:            boolean;
    Target:                    null;
    HideOn:                    null;
    Order:                     number;
    SubNavigations:            MenuItem[];
}

export enum URL {
    _JavascriptVoid0 = "javascript:void(0)",
}

export interface FooterProperties {
    showNavigation: string;
    showSocial:     string;
    showDisclaimer: string;
    showCopyright:  string;
    showPoweredBy:  string;
    showDivider:    string;
}

export interface FooterProps {
    data:       FooterData;
    properties: FooterProperties;
    styles:     FooterStyles;
}

export interface FooterStyles {
    containerBackgroundColor: string;
    navigationItemTextColor:  string;
    navigationDividerColor:   string;
    navigationItemFontFamily: string;
    navigationItemFontSize:   string;
    navigationItemFontWeight: string;
    footerContainerTextColor: string;
}

export interface Header {
    uuid:       string;
    moduleName: string;
    moduleId:   string;
    renderAs:   string;
    props:      HeaderProps;
    isHeader:   boolean;
    properties: HeaderProperties;
    styles:     HeaderStyles;
    data:       HeaderData;
}

export interface HeaderData {
    contact:       Contact;
    contact_type:  string;
    contact_email: string;
    contact_phone: string;
    branding:      Branding;
    navigation:    MenuItem[];
}

export interface Branding {
    textmode:    boolean;
    imageortext: boolean;
    text:        string;
    image:       Image;
}

export interface Image {
    imageurl: string;
    url:      string;
    alt:      string;
}

export interface Contact {
    contact_email: string;
    contact_phone: string;
    contact_type:  string;
    type:          string;
    email:         string;
    phone:         string;
}

export interface HeaderProperties {
    layout:                    string;
    showContactModule:         string;
    showNavigationModule:      string;
    showBrandingModule:        string;
    showQuickSearchModule:     string;
    showPersonalizationModule: string;
    showGlobalSettingsModule:  string;
    logo_style:                string;
    hp_logo_style:             string;
    background_type:           string;
    logo_image_light:          string;
    logo_image_dark:           string;
}

export interface HeaderProps {
    properties: HeaderProperties;
    styles:     HeaderStyles;
    data:       HeaderData;
}

export interface HeaderStyles {
    headerContainerBackgroundColor:          string;
    hp_headerContainerBackgroundColor:       string;
    hp_headerContainerBackgroundColor_alpha: string;
    headerContainerHeight:                   string;
    hp_headerContainerHeight:                string;
    logoWidth:                               string;
    contactFontSize:                         string;
    contactFontWeight:                       string;
    contactButtonBorderRadius:               string;
    hp_contactButtonBorderRadius:            string;
    headerContainerBorderBottomSize:         string;
    hp_headerContainerBorderBottomSize:      string;
    headerContainerBorderBottomColor:        string;
    hp_headerContainerBorderBottomColor:     string;
    navigationItemTextFontSize:              string;
    hp_navigationItemTextFontSize:           string;
    navigationItemTopLevelTextFontSize:      string;
    hp_navigationItemTopLevelTextFontSize:   string;
    navigationItemFontWeight:                string;
    hp_navigationItemFontWeight:             string;
    navigationItemTopLevelFontWeight:        string;
    hp_navigationItemTopLevelFontWeight:     string;
    personalizationContainerBackgroundColor: string;
    globalsettingsContainerBackgroundColor:  string;
    quicksearchContainerBackgroundColor:     string;
    quicksearchIconColor:                    string;
    personalizationIconColor:                string;
    globalsettingsIconColor:                 string;
    navigationContainerBackgroundColor:      string;
    hp_navigationContainerBackgroundColor:   string;
    contactBackgroundColor:                  string;
    contactBackgroundColor_alpha:            string;
    navigationMobileIconColor:               string;
    headerContainerPosition:                 string;
    navigationItemTopLevelTextColor:         string;
    navigationItemTextFont:                  string;
    hp_navigationItemTopLevelTextColor:      string;
    headerContainerBackgroundColor_alpha:    string;
    hp_toolIconsColor:                       string;
    toolIconsColor:                          string;
}

export interface Module {
    uuid:          string;
    moduleName:    string;
    moduleId:      string;
    renderAs:      string;
    props:         ModuleProps;
    CarouselType?: string;
    vmoduleName?:  string;
}

export interface ModuleProps {
    properties: ModuleProperties;
    styles:     ModuleStyles;
    data:       Datum[] | DataData;
}

export interface Datum {
    type?:      string;
    image?:     string;
    video?:     string;
    idListing?: string;
    link?:      string;
    custom?:    Custom;
    row?:       Row[];
}

export interface Custom {
    title: string;
}

export interface Row {
    title: string;
    image: string;
    link:  string;
    uuid:  string;
}

export interface DataData {
    tabs?:    Tab[];
    result?:  Result;
    agents?:  Agent[];
    image?:   string;
    title?:   string;
    content?: string;
}

export interface Agent {
    image:         string;
    name:          string;
    phone:         string;
    email:         string;
    position:      string;
    link:          string;
    officeName:    string;
    officeAddress: string;
    officeCity:    string;
    officeState:   string;
    officeZip:     string;
    description:   string;
}

export interface Result {
    selectedTab: string;
    listings:    Listing[];
}

export interface Listing {
    image:     string;
    name:      string;
    address:   string;
    price:     string;
    bedrooms:  string;
    bathrooms: string;
    sqft:      string;
    status:    string;
    city:      string;
    state:     string;
    zip:       string;
    link:      string;
    uuid:      string;
}

export interface Tab {
    title:      string;
    SEOChannel: string;
}

export interface ModuleProperties {
    internalLayout?:         string;
    layout:                  string;
    LPSWPlaceholder?:        string;
    useParallax?:            string;
    spaceBetweenSlides?:     string;
    showLPSW?:               string;
    showLSPW?:               string;
    showSlideInfo?:          string;
    showPrice?:              string;
    showBedrooms?:           string;
    showBathrooms?:          string;
    showSqft?:               string;
    showAddress?:            string;
    showArrows?:             string;
    showTabs?:               string;
    showTitle?:              string;
    rows?:                   number;
    selectedTab?:            string;
    carouselTitle?:          string;
    numberOfColumns?:        number;
    showListingStatus?:      string;
    showAgentName?:          string;
    showAgentPhone?:         string;
    showAgentEmail?:         string;
    showAgentPosition?:      string;
    showOfficeAddress?:      string;
    showOfficeName?:         string;
    numberOfRows?:           number;
    featured?:               string;
    showAgentsWithoutPhoto?: string;
}

export interface ModuleStyles {
    lpswInputBgColor?:                               string;
    lpswInputBorder?:                                string;
    containerHeight?:                                string;
    borderRadius?:                                   string;
    columnGap?:                                      string;
    rowGap?:                                         string;
    titleAlignItems?:                                string;
    containerBackgroundColor?:                       string;
    titleColor?:                                     string;
    titleFontFamily?:                                string;
    titleFontSize?:                                  string;
    titleWrapperBgColor?:                            string;
    titleWrapperBgColor_alpha?:                      string;
    rows?:                                           string;
    borderWidth?:                                    string;
    borderColor?:                                    string;
    propertyCarouselTitleFontSize?:                  string;
    propertyCarouselTitleTextAlign?:                 string;
    propertyCarouselListingCardWrapperBorderRadius?: string;
    propertyCarouselHeaderBackgroundColor?:          string;
    propertyCarouselTitleColor?:                     string;
    propertyCarouselTitleFontFamily?:                string;
    propertyCarouselTabActiveBackgroundColor?:       string;
    propertyCarouselTabActiveColor?:                 string;
    propertyCarouselArrowColor?:                     string;
    propertyCarouselTabColor?:                       string;
    propertyCarouselAgentCardBorderRadius?:          string;
    aboutUsTitleFontSize?:                           string;
    aboutUsDescriptionFontSize?:                     string;
    padding_all?:                                    boolean;
    margin_all?:                                     boolean;
    margin?:                                         string;
    padding?:                                        string;
    paddingLeft?:                                    string;
    paddingTop?:                                     string;
    paddingBottom?:                                  string;
    paddingRight?:                                   string;
    aboutUsContentPadding?:                          string;
    containerPaddingTop?:                            string;
    containerPaddingBottom?:                         string;
    containerPaddingLeft?:                           string;
    containerPaddingRight?:                          string;
    aboutUsTitleFontFamily?:                         string;
    aboutUsContentContainerBGColor?:                 string;
    sectionBorderRadius?:                            string;
    aboutUsTitleColor?:                              string;
    aboutUsTitleFontWeight?:                         string;
    aboutUsDescriptionColor?:                        string;
    aboutUsDescriptionFontFamily?:                   string;
}

export interface SiteSettings {
    primaryFont:   string;
    secondaryFont: string;
    WebsiteColors: string[];
}
