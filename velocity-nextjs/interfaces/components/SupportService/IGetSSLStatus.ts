export interface IGetSSLStatus {
    Status:               boolean;
    Message:              string;
    Data:                 ISSLStatusData;
    SerializedProperties: any[];
}

export interface ISSLStatusData {
    sslTicketStatusTypes: SSLTicketStatusType[];
}

export interface SSLTicketStatusType {
    map:                   any;
    IdSSLTicketStatusType: number;
    Name:                  string;
}
