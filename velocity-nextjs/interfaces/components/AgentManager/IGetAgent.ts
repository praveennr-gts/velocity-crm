export interface IGetAgent {
    idAgent:         string;
    idWebsite:       string;
    firstName:       string;
    lastName:        string;
    agentTitle:      string;
    agentProfile:    string;
    profilePhoto:    string;
    contactInfo:     ContactInfo;
    socialMedia:     SocialMedia;
    mlsLink:         MlsLink[];
    testimonials:    Testimonial[];
    pressReleases:   PressRelease[];
    agentWebsite:    AgentWebsite;
    featured:        boolean;
    hasAgentWebsite: boolean;
    active:          boolean;
    meta:            Meta;
}

export interface AgentWebsite {
    status:    boolean;
    purchaser: Purchaser;
}

export interface Purchaser {
    Type:  string;
    Name:  string;
    Email: string;
}

export interface ContactInfo {
    PrimaryEmail:       string;
    SecondaryEmail:     string;
    PrimaryPhone:       string;
    PrimaryPhoneType:   string;
    SecondaryPhone:     string;
    SecondaryPhoneType: string;
}

export interface Meta {
    updated: Updated;
}

export interface Updated {
    date:  string;
    name:  string;
    email: string;
}

export interface MlsLink {
    idWebsite:   number;
    agentId:     string;
    idMls:       number;
    mlsName:     string;
    officeId:    string;
    idMlsOffice: string;
}

export interface PressRelease {
    Name:           string;
    Title:          string;
    ImageThumbnail: string;
    Source:         string;
    DatePublished:  Date;
    ArticleUrl:     string;
    Content:        string;
}

export interface SocialMedia {
    Website:   string;
    Facebook:  string;
    Twitter:   string;
    LinkedIn:  string;
    Instagram: string;
    Youtube:   string;
    Vimeo:     string;
    Pinterest: string;
    Realtor:   string;
}

export interface Testimonial {
    Name:          string;
    DatePublished: Date;
    Content:       string;
}
