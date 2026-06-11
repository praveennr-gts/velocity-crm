export interface ICreateSetupIntent {
    Status:               boolean;
    Message:              string;
    Data:                 ICreateSetupIntentResponseData;
    SerializedProperties: any[];
}

export interface ICreateSetupIntentResponseData {
    stripeKey:              string;
    setupItentClientSecret: string;
    customerId:             string;
}
