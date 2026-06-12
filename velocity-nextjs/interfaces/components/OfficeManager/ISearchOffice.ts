export interface ISearchOffice {
    office: Office;
}

export interface Office {
    Id:          string | null;
    mlsOfficeId: string | null;
    rawOfficeId: string | null;
    name:        string | null;
    address?:    string;
    city?:       string;
    state?:       string;
    zip?:        string;
}
