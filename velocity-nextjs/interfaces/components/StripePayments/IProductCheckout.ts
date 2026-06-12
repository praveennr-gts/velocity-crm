export interface IProductCheckout {
    Status:               boolean;
    Message:              string;
    Data:                 Data;
    SerializedProperties: any[];
}

export interface Data {
    stripeKey:              string;
    setupItentClientSecret: string;
    displayItems:           DisplayItem[];
    total:                  number;
}

export interface DisplayItem {
    Key:   string;
    Value: number;
}
