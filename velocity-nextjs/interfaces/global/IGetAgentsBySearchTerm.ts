export interface IGetAgentsBySearchTerm {
    Status:               boolean;
    Message:              null;
    Data:                 Data;
    SerializedProperties: null;
}

export interface Data {
    agents: IAgent[];
}

export interface IAgent {
    Key:        string;
    Value:      string;
    Email:      string;
    Phone1:     string;
    Phone2:     string;
    Phone1Type: number;
    Phone2Type: number;
    IdAppUser:  number;
}
