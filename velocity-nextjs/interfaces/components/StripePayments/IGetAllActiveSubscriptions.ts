export interface IGetAllActiveSubscriptions {
    Status:               boolean;
    Message:              string;
    Data:                 Data;
    SerializedProperties: any[];
}

export interface Data {
    Subscriptions:          any[];
    TotalCountByProductType: TotalCountByProductType[];
}

export interface TotalCountByProductType {
    ProductType: string;
    TotalCount:  string;
}
