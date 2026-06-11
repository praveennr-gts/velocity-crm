export interface IAgentManager {
    totalCount:   number;
    searchAgents: SearchAgent[];
}

export interface SearchAgent {
    IdAgent:                 string;
    AgentName:               string;
    AgentFirstName:          string;
    AgentLastName:           string;
    AgentEmail:              null | string;
    AgentAddress:            null | string;
    AgentCity:               null | string;
    AgentState:              null | string;
    AgentWebsiteUrl:         null | string;
    AgentZip:                null | string;
    AgentPhonePrimary:       null | string;
    AgentPhonePrimaryType:   null | string;
    AgentPhoneSecondary:     null | string;
    AgentPhoneSecondaryType: null | string;
    PurchaserType:           null | string;
    AgentPhoto:              null | string;
    ISBiography:             boolean;
    ISSocial:                boolean;
    IsTestimonials:          boolean;
    IsPress:                 boolean;
    ISMlsLink:               boolean;
    ISWebsite:               boolean;
    Active:                  boolean;
    Featured:                boolean;
}
