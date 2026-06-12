export interface IGetOfficesByMlsAndWebsite {
    totalCount:      number;
    lastUpdatedInfo: LastUpdatedInfo;
    mlsOffices:      MlsOffice[];
}

export interface LastUpdatedInfo {
    date:  string;
    name:  string;
    email: string;
}

export interface MlsOffice {
    office:  Office;
    contact: Contact;
    about:   About;
    mlsLink: MlsLink[];
}

export interface About {
    description?: string;
    photo?:       string;
}

export interface Contact {
    phone:  string;
    email?: string;
}

export interface MlsLink {
    idMls:    number;
    officeId: string;
}

export interface Office {
    length: any;
    some: any;
    filter: any;
    map: any;
    Id:          string;
    mlsOfficeId: string;
    rawOfficeId: string;
    name:        string;
    address?:    string;
    city?:       string;
    state?:      string;
    zip?:        string;
}
