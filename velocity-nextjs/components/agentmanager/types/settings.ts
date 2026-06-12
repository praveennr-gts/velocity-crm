export interface ISettings {
    widgets:               Widget[];
    widgetSettings:        WidgetSettings;
    widgetDefaultSettings: WidgetDefaultSettings;
}

export interface WidgetDefaultSettings {
    header:                WidgetDefaultSettingsHeader;
    footer:                Footer;
    homepageimagecarousel: WidgetDefaultSettingsHomepageimagecarousel;
    agent:                 WidgetDefaultSettingsAgent;
    aboutus:               WidgetDefaultSettingsAboutus;
    tiles:                 WidgetDefaultSettingsTiles;
    spacer:                WidgetDefaultSettingsSpacer;
    divider:               Divider;
    propertycarousel:      Propertycarousel;
    customhtmlcontainer:   WidgetDefaultSettingsCustomhtmlcontainer;
}

export interface WidgetDefaultSettingsAboutus {
    props: AboutusProps;
}

export interface AboutusProps {
    properties: PurpleProperties;
    styles:     PurpleStyles;
    data:       PurpleData;
}

export interface PurpleData {
    image:   string;
    content: string;
    title:   string;
}

export interface PurpleProperties {
    layout: string;
}

export interface PurpleStyles {
    containerBackgroundColor:   string;
    aboutUsTitleFontSize:       string;
    aboutUsDescriptionFontSize: string;
    padding_all:                boolean;
    margin_all:                 boolean;
    margin:                     number;
    padding:                    number;
    paddingLeft:                number;
    paddingTop:                 number;
    paddingBottom:              number;
    paddingRight:               number;
    aboutUsContentPadding:      number;
    containerPaddingTop:        number;
    containerPaddingBottom:     number;
    containerPaddingLeft:       number;
    containerPaddingRight:      number;
}

export interface WidgetDefaultSettingsAgent {
    CarouselType: string;
    props:        AgentProps;
}

export interface AgentProps {
    properties: FluffyProperties;
    styles:     FluffyStyles;
}

export interface FluffyProperties {
    layout:            string;
    showTabs:          string;
    showTitle:         string;
    showAgentName:     string;
    showAgentPhone:    string;
    showAgentEmail:    string;
    showAgentPosition: string;
    showOfficeAddress: string;
    showOfficeName:    string;
    numberOfRows:      number;
    numberOfColumns:   number;
    featured:          string;
}

export interface FluffyStyles {
    containerBackgroundColor:               string;
    propertyCarouselTitleFontSize:          string;
    propertyCarouselAgentCardBorderRadius?: number;
    propertyCarouselTitleFontWeight:        string;
    propertyCarouselTitleFontStyle:         string;
    propertyCarouselTitleTextDecoration:    string;
    propertyCarouselHeaderPaddingTop:       string;
    propertyCarouselHeaderPaddingBottom:    string;
    propertyCarouselHeaderPadding:          string;
}

export interface WidgetDefaultSettingsCustomhtmlcontainer {
    props: CustomhtmlcontainerProps;
}

export interface CustomhtmlcontainerProps {
    properties: PurpleProperties;
    styles:     TentacledStyles;
    data:       string;
}

export interface TentacledStyles {
    margin_all:             string;
    containerMargin:        number;
    containerMarginTop:     number;
    containerMarginRight:   number;
    containerMarginLeft:    number;
    containerMarginBottom:  number;
    containerPadding:       number;
    containerPaddingTop:    number;
    containerPaddingBottom: number;
    containerPaddingLeft:   number;
    containerPaddingRight:  number;
}

export interface Divider {
    props: DividerProps;
}

export interface DividerProps {
    properties: PurpleProperties;
    styles:     StickyStyles;
    data:       FluffyData;
}

export interface FluffyData {
}

export interface StickyStyles {
    dividerBorderStyle:     string;
    dividerBorderWidth:     number;
    dividerBorderColor:     string;
    dividerBackgroundColor: string;
    dividerPaddingTop:      number;
    dividerPaddingBottom:   number;
    dividerPaddingLeft:     number;
    dividerPaddingRight:    number;
    dividerPadding:         number;
    padding_all:            boolean;
}

export interface Footer {
    props: FooterProps;
}

export interface FooterProps {
    properties: TentacledProperties;
    styles:     IndigoStyles;
    data:       TentacledData;
}

export interface TentacledData {
    footerText: string;
    disclaimer: string;
    social:     any[];
    menuItems:  any[];
}

export interface TentacledProperties {
    showNavigation: string;
    showSocial:     string;
    showDisclaimer: string;
    showCopyright:  string;
    showPoweredBy:  string;
    showDivider:    string;
}

export interface IndigoStyles {
    containerBackgroundColor: string;
    navigationItemTextColor:  string;
    navigationDividerColor:   string;
    navigationItemFontFamily: string;
    navigationItemFontSize:   string;
    navigationItemFontWeight: string;
}

export interface WidgetDefaultSettingsHeader {
    props: HeaderProps;
}

export interface HeaderProps {
    properties: StickyProperties;
    styles:     IndecentStyles;
    data:       ContactClass;
}

export interface ContactClass {
    contact?:      ContactClass;
    contact_type:  string;
    contact_email: string;
    contact_phone: string;
}

export interface StickyProperties {
    layout:                    string;
    logoWidth:                 string;
    logo_style:                string;
    hp_logo_style:             string;
    showContactModule:         string;
    showNavigationModule:      string;
    showBrandingModule:        string;
    showQuickSearchModule:     string;
    showPersonalizationModule: string;
    showGlobalSettingsModule:  string;
}

export interface IndecentStyles {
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
}

export interface WidgetDefaultSettingsHomepageimagecarousel {
    props: HomepageimagecarouselProps;
}

export interface HomepageimagecarouselProps {
    properties: IndigoProperties;
    styles:     HilariousStyles;
}

export interface IndigoProperties {
    internalLayout:     string;
    layout:             string;
    LPSWPlaceholder:    string;
    useParallax:        string;
    spaceBetweenSlides: string;
    showLPSW:           string;
    showLSPW:           string;
    showSlideInfo:      string;
    showPrice:          string;
    showBedrooms:       string;
    showBathrooms:      string;
    showSqft:           string;
    showAddress:        string;
}

export interface HilariousStyles {
    lpswInputBgColor: string;
    lpswInputBorder:  string;
    containerHeight:  string;
}

export interface Propertycarousel {
    CarouselType: string;
    props:        PropertycarouselProps;
}

export interface PropertycarouselProps {
    properties: IndecentProperties;
    styles:     FluffyStyles;
    data:       StickyData;
}

export interface StickyData {
    tabs:   any[];
    result: Result;
}

export interface Result {
    selectedTab: number;
}

export interface IndecentProperties {
    layout:              string;
    showTabs:            string;
    showTitle:           string;
    rows:                number;
    selectedTab:         number;
    listingsOpensNewTab: string;
}

export interface WidgetDefaultSettingsSpacer {
    props: SpacerProps;
}

export interface SpacerProps {
    properties: PurpleProperties;
    styles:     AmbitiousStyles;
    data:       FluffyData;
}

export interface AmbitiousStyles {
    spacerHeight:          number;
    spacerBackgroundColor: string;
}

export interface WidgetDefaultSettingsTiles {
    props: TilesProps;
}

export interface TilesProps {
    properties: PurpleProperties;
    styles:     CunningStyles;
}

export interface CunningStyles {
    borderRadius:              string;
    columnGap:                 number;
    rowGap:                    number;
    titleAlignItems:           string;
    containerBackgroundColor:  string;
    titleColor:                string;
    titleFontFamily:           string;
    titleFontSize:             string;
    titleWrapperBgColor:       string;
    titleWrapperBgColor_alpha: number;
    rows:                      number;
}

export interface BaseOption {
	type: string;
	rgba?: boolean;
}

export interface BaseSettingsGroup {
	category: string;
	options: BaseOption[];
}

export interface WidgetSettings {
    homepageimagecarousel: WidgetSettingsHomepageimagecarousel;
    customhtmlcontainer:   DividerClass;
    header:                WidgetSettingsHeader;
    spacer:                WidgetSettingsSpacer;
    divider:               DividerClass;
    aboutus:               FooterClass;
    agent:                 PropertycarouselClass;
    tiles:                 WidgetSettingsTiles;
    propertycarousel:      PropertycarouselClass;
    footer:                FooterClass;
}

export interface FooterClass {
    label:          string;
    settingsGroups: AboutusSettingsGroup[];
}

export interface AboutusSettingsGroup  extends BaseSettingsGroup {
    category:            string;
    label:               string;
    isSpacingSetting?:   boolean;
    isSpacingSettingId?: string;
    options:             PurpleOption[];
}

export interface PurpleOption {
    width?:            string;
    dataKey:           string;
    type:              string;
    propertySuffix?:   string;
    label?:            string;
    labelInside?:      boolean;
    hideIf?:           string;
    showIf?:           string;
    min?:              number;
    max?:              number;
    step?:             number;
    value?:            number;
    ignoreInitialCSS?: boolean;
    buttonCssClass?:   string;
    buttonText?:       string;
}

export interface PropertycarouselClass {
    label:          string;
    settingsGroups: AgentSettingsGroup[];
}

export interface AgentSettingsGroup  extends BaseSettingsGroup {
    category: string;
    label:    string;
    options:  FluffyOption[];
}

export interface FluffyOption {
    dataKey:             string;
    type:                string;
    propertiesToUpdate?: string;
    label:               string;
    propertySuffix?:     string;
    min?:                number;
    max?:                number;
    step?:               number;
    cssClass?:           string;
    isTitle?:            boolean;
    labelInside?:        boolean;
}

export interface DividerClass {
    label:          string;
    settingsGroups: CustomhtmlcontainerSettingsGroup[];
}

export interface CustomhtmlcontainerSettingsGroup  extends BaseSettingsGroup {
    category:            string;
    label:               string;
    options:             TentacledOption[];
    isSpacingSetting?:   boolean;
    isSpacingSettingId?: string;
}

export interface TentacledOption {
    dataKey:             string;
    propertiesToUpdate?: string;
    type:                string;
    label:               string;
    width?:              string;
    propertySuffix?:     string;
    labelInside?:        boolean;
    hideIf?:             string;
    showIf?:             string;
}

export interface WidgetSettingsHeader {
    label:          string;
    settingsGroups: HeaderSettingsGroup[];
}

export interface HeaderSettingsGroup extends BaseSettingsGroup {
    category:   string;
    label:      string;
    options:    StickyOption[];
    hideIf?:    string;
    cond?:      string;
    condvalue?: string;
}

export interface StickyOption {
    dataKey:             string;
    type:                string;
    propertySuffix?:     string;
    label:               string;
    value?:              number;
    min?:                number;
    step?:               number;
    max?:                number;
    dataValidation?:     string;
    colorpicker?:        boolean;
    showIf?:             string;
    cond?:               string;
    condvalue?:          string;
    cssClass?:           string;
    rgba?:               boolean;
    hideIf?:             string;
    propertiesToUpdate?: string;
    isTitle?:            boolean;
}

export interface WidgetSettingsHomepageimagecarousel {
    label:          string;
    settingsGroups: HomepageimagecarouselSettingsGroup[];
}

export interface HomepageimagecarouselSettingsGroup  extends BaseSettingsGroup {
    category: string;
    label:    string;
    options:  IndigoOption[];
}

export interface IndigoOption {
    dataKey:        string;
    dataPath:       string;
    type:           string;
    propertySuffix: string;
    label:          string;
    hideIf:         string;
    cond:           string;
    condvalue:      string;
}

export interface WidgetSettingsSpacer {
    label:          string;
    settingsGroups: SpacerSettingsGroup[];
}

export interface SpacerSettingsGroup  extends BaseSettingsGroup {
    category: string;
    label:    string;
    options:  IndecentOption[];
}

export interface IndecentOption {
    dataKey:            string;
    type:               string;
    propertiesToUpdate: string;
    propertySuffix?:    string;
    label:              string;
}

export interface WidgetSettingsTiles {
    label:          string;
    settingsGroups: TilesSettingsGroup[];
}

export interface TilesSettingsGroup  extends BaseSettingsGroup {
    category: string;
    label:    string;
    options:  StickyOption[];
}

export interface Widget {
    moduleName:    string;
    vmoduleName:   string;
    label:         string;
    category:      string;
    fields:        Fields;
    previewImage?: string;
}

export interface Fields {
    styles:     string[];
    properties: string[];
    data?:      string[] | string;
}
