export interface IGetTicketsConfiguration {
    Status:               boolean;
    Message:              null;
    Data:                 Data;
    SerializedProperties: null;
}

export interface Data {
    TicketsConfiguration: TicketConfiguration;
}

export interface TicketConfiguration {
    Start: number
    PerPage: number
    SortColumn: string
    SortMode: string
    TicketsTotal: number
    TicketsOpened: number
    TotalTicketsFiltered: number
    TicketTypes: TicketType[]
    ProductTypes: ProductType[]
    StatusTypes: StatusType[]
    CostTypes: CostType[]
    IdAppUser: number
}

export interface TicketType {
    Key: any
    Value: any
}
  
export interface ProductType {
    Key: any
    Value: any
}

export interface StatusType {
    Key: any
    Value: any
}

export interface CostType {
    Key: any
    Value: any
}
