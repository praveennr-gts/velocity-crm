export interface IGetLastPublishDate {
    Status:               boolean;
    Message:              string;
    Data:                 Data;
    SerializedProperties: any[];
}

export interface Data {
    LastPublishDate: string | null;
}
