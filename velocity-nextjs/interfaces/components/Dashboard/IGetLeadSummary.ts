export interface IGetLeadSummary {
    Status:               boolean;
    Message:              string;
    Data:                 Data;
    SerializedProperties: any[];
}

export interface Data {
    leadCount: LeadCount[];
}

export interface LeadCount {
    Key:   Date;
    Value: number;
}
