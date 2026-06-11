export interface IGetPaymentTypes {
    Status:               boolean;
    Message:              string;
    Data:                 Data;
    SerializedProperties: any[];
}

export interface Data {
    paymentTypes: PaymentType[];
}

export interface PaymentType {
    IdPaymentType: number;
    PackageType:   string;
    DisplayName:   string;
    Cost:          number;
}
