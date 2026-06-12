export interface IGetSupportMembers {
    unshift:              any;
    Status:               boolean;
    Message:              string;
    Data:                 ISupportMemberList;
    SerializedProperties: any[];
}

export interface ISupportMemberList {
    filter:     any;
    Members:    SupportMembers[];
}

export interface SupportMembers {
	map:        any;
	some:       any;
	length:     number;
	filter:     any;
    IdAppUser:  number;
    Username:   string;
}
