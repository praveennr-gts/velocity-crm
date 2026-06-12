export interface IGetTicket {
    Status:               boolean;
    Message:              string;
    Data:                 Data;
    SerializedProperties: any[];
}

export interface Data {
    Ticket:   Ticket[];
    Users:    User[];
    Comments: Comment[];
}

export interface Comment {
    IdAppUser:    number;
    IdTicket:     number;
    IdComment:    number;
    Text:         null;
    AttachedName: null;
    AttachedUrl:  null;
    DateCreated:  string;
    DateUpdated:  null;
}

export interface Ticket {
    IdTicket:                 number;
    Title:                    null;
    IdAppUser:                number;
    UserName:                 string;
    Token:                    string;
    DateCreated:              string;
    DateCreatedFormatted:     string;
    DateApproved:             null;
    DateApprovedFormatted:    string;
    DateCompleted:            null;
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
    LastComment:              null;
    LastCommentAuthor:        null;
    LastCommentAuthorLogo:    null;
    OrderNo:                  number;
}

export interface User {
    IdAppUser:     number;
    UserName:      string;
    UserLogo:      string;
    IsStaffMember: boolean;
}
