export interface IGetWebsiteLeads {
    Status:               boolean;
    Message:              string;
    Data:                 Data;
    SerializedProperties: any[];
}

export interface Data {
    leadMessage: LeadMessage[];
    eof:         boolean;
}

export interface LeadMessage {
    Name:                  string;
    IdLead:                number;
    IdContact:             number;
    Message:               string | null;
    RecordType:            number;
    Title:                 string;
    IdRecord:              string;
    SEOUrl:                string;
    LeadAggregationSource: string;
    DateCreated:           string;
    PropertyAddress:       string;
    ListingDetails:        string;
    IsFollowUpEmailSent:   boolean;
    ContactEmail:          string | null;
    ContactPhone:          string | null;
    AgentName:             string | null;
}
