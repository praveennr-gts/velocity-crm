export interface IActivateAgentWebsiteSubscription {
    Status:               boolean;
    Message:              string;
    Data:                 Data;
    SerializedProperties: any[];
}

export interface Data {
    stripeKey:                   string;
    subscriptionId:              string;
    paymentIntentClientSecret:   string;
    setupItentClientSecret:      string | null;
    paymentMethod:               string | null;
    isSingleInvoiceSubscription: boolean;
}
