export interface ICreateTicket {
    Status:               boolean;
    Message:              string;
    Data:                 Data;
    SerializedProperties: null;
}

export interface Data {
    Ticket:   ITicket[];
    Users:    IUser[];
    Comments: IComment[];
}

export interface IComment {
    IdAppUser:    number;
    IdTicket:     number;
    IdComment:    number;
    Text:         string;
    AttachedName: null;
    AttachedUrl:  null;
    DateCreated:  string;
    DateUpdated:  null;
}

export interface ITicket {
    IdTicket:                 number;
    Title:                    string;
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

export interface IUser {
    IdAppUser:     number;
    UserName:      string;
    UserLogo:      null;
    IsStaffMember: boolean;
}
