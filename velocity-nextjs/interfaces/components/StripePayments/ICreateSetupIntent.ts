export interface ICreateSetupIntent {
    Status:               boolean;
    Message:              string;
    Data:                 Data;
    SerializedProperties: any[];
}

export interface Data {
    stripeKey:              string;
    setupItentClientSecret: string;
    customerId:             string;
}
