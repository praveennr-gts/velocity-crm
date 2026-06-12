export interface IGetRoundRobinUsers {
    Status:               boolean;
    Message:              string;
    Data:                 Data;
    SerializedProperties: any[];
}

export interface Data {
    RoundRobinUsers: RoundRobinUser[];
}

export interface RoundRobinUser {
    splice:            any;
    filter:            any;
    push:              any;
    forEach:           any;
    length:            number;
    find:              any;
    map:               any;
    OrderNo:           number;
    IdAppUser:         number;
    Username:          string;
    IsAvailable:       boolean;
    AwayFrom:          null | string;
    AwayFromFormatted: string;
    AwayTo:            null | string;
    AwayToFormatted:   string;
    TicketsCount:      number;
}
