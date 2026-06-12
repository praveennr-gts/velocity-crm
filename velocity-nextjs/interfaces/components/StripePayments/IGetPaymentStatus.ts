export interface IGetPaymentStatus {
    Status:               boolean;
    Message:              string;
    Data:                 Data;
    SerializedProperties: any[];
}

export interface Data {
    id:            string;
    modalTitle:    string;
    buttonText:    string;
    link:          string;
    subscription:  boolean;
    idPaymentType: number;
}
