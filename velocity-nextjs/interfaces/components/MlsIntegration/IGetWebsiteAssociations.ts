export interface IGetWebsiteAssociations {
    totalCount: number;
    mlsResult:  MlsResult[];
}

export interface MlsResult {
    IdWebsite:        number;
    IdMls:            number;
    Name:             string;
    DisplayName:      string;
    Active:           string;
    MLSApproval:      string;
    DataStatus:       string;
    WebsiteName:      string;
    LastUpdatedDate?: Date;
}
