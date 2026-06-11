export interface IGetOffice {
    office:  Office;
    contact: Contact;
    mlsLink: MlsLink[];
    about:   About;
    meta:    Meta;
}

export interface About {
    description: string;
    photo: string;
}

export interface Contact {
    phone: string;
    email: string;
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
    idMls:    number;
    mlsName:  string;
    officeId: string;
}

export interface Office {
    Id:          string;
    mlsOfficeId: string;
    rawOfficeId: null;
    name:        string;
    address:     string;
    city:        string;
    state:       string;
    zip:         string;
    active:      boolean;
}
