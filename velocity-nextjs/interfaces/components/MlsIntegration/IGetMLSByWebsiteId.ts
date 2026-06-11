export interface IGetMLSByWebsiteId {
    Data:        IMyMLSList;
}

export interface IMyMLSList {
    map: any;
    mlsData:     myMLSData[];
}

export interface myMLSData {
    length: number;
    IdMls:       number;
    Name:        string;
    DisplayName: string;
    Active:      string;
    IdStatus:    number;
    MLSApproval: string;
    DataStatus:  string;
}

export enum DataStatus {
    _Active = "Active",
    _Inactive = "Inactive",
}

export enum MLSApproval {
    _Approved = "Approved",
    _InProgress = "In Progress",
}
