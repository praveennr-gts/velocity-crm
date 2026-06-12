export interface ISiteSettings {
    Status:               boolean;
    Message:              string;
    Data:                 Data;
    SerializedProperties: any[];
}

export interface Data {
    SiteSettings: SiteSettings;
}

export interface SiteSettings {
    IdWebsite:                              number;
    IdAccount:                              number;
    IdAccountGroup:                         number;
    Name:                                   string;
    Title:                                  string;
    Theme:                                  string;
    LogoUrl:                                string;
    LoginBackgroundImageUrl:                string;
    LoginPageLayout:                        null;
    BrandingHeight:                         number;
    FavIconUrl:                             string;
    GoogleMapKey:                           string;
    Configuration:                          string;
    AgentHelpIconInfo:                      string;
    EmailServiceUrl:                        string;
    AdminV4SSOUrl:                          string;
    UTCOffSetMinutes:                       number;
    WebsiteURL:                             string;
    StripeUrl:                              string;
    StripePublishableApiKeyAgentWebsite:    string;
    StripePublishableApiKeyPropertyWebsite: string;
    StripeSubscriptionFullVelocityPriceId:  string;
    HotjarID:                               number;
}
