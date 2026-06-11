export interface IGetBWSTrialInfo {
    Status:               boolean;
    Message:              string;
    Data:                 TrialInfo;
    SerializedProperties: any[];
}

export interface TrialInfo {
    IdAppUser:             number;
    TrialStartDate:        string;
    TrialEndDate:          string;
    IsClientInTrialPeriod: boolean;
    IsPaymentCompleted:    boolean;
}
