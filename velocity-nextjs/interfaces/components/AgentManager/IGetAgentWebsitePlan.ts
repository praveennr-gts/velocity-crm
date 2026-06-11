export interface IGetAgentWebsitePlan {
    Status:               boolean;
    Message:              string;
    Data:                 Data;
    SerializedProperties: any[];
}

export interface Data {
    SubscriptionPlanType:       number;
    AddSSLCertificate:          boolean;
    SubscriptionExpirationDate: string;
}
