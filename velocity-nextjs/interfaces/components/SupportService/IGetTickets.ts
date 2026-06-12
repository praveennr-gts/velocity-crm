export interface IGetTickets {
    Status:               boolean;
    Message:              null;
    Data:                 Data;
    SerializedProperties: null;
}

export interface Data {
    Tickets:              TicketInfo[];
    TotalTicketsFiltered: number;
    TicketsOpened:        number;
    TicketsTotal:         number;
}

export interface IMyTicketsData {
	slice: any;
    find: any;
    Tickets:              TicketInfo[];
    TicketsOpened:        number;
    TicketsTotal:         number;
    TotalTicketsFiltered: number;
}

export interface TicketInfo {
    IdTicket:                 number;
    Title:                    string;
    IdAppUser:                number;
    UserName:                 string;
    Token:                    string;
    DateCreated:              string;
    DateCreatedFormatted:     string;
    DateApproved:             string;
    DateApprovedFormatted:    string;
    DateCompleted:            string;
    DateCompletedFormatted:   string;
    Amount:                   number;
    GTSAssignee:              number;
    IdProductType:            number;
    IdCostType:               number;
    IdStatus:                 number;
    IdType:                   number;
    IdSSLTicketStatus:        number;
    LastCommentDate:          string;
    LastCommentDateFormatted: string;
    LastComment:              string;
    LastCommentAuthor:        string;
    LastCommentAuthorLogo:    null;
    OrderNo:                  number;
}
