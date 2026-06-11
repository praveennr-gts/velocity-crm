export interface IBrokerageSettings {
    idWebsite:     number;
    name:          string;
    executiveInfo: ExecutiveInfo;
    mainOffice:    MainOffice;
    contact:       Contact;
    idx:           Idx;
    logos:         Logos;
    socialMedia:   SocialMedia;
    aboutUs:       AboutUs;
    meta:          Meta;
}

export interface AboutUs {
    backgroundImage: string;
    title:           string;
    text:            string;
}

export interface Contact {
    phone:   string;
    email:   string;
    emailcc: string;
}

export interface ExecutiveInfo {
    contactName: string;
    title:       string;
    email:       string;
    phones:      Phones;
}

export interface Phones {
    primary:   string;
    secondary: string;
}

export interface Idx {
    leadRecipientInfo: LeadRecipientInfo;
}

export interface LeadRecipientInfo {
    name:    string;
    email:   string;
    ccEmail: string;
}

export interface Logos {
    dark:  string;
    white: string;
}

export interface MainOffice {
    address: string;
    city:    string;
    state:   string;
    zip:     string;
}

export interface Meta {
    updated: Updated;
}

export interface Updated {
    date:  string;
    name:  string;
    email: string;
}

export interface SocialMedia {
    facebook:  string;
    Twitter:   string;
    pinterest: string;
    linkedIn:  string;
    instagram: string;
    youtube:   string;
}
