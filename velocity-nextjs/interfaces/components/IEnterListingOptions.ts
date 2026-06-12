export interface IGetEnterListingOptions {
	Status:               boolean;
	Message:              null;
	Data:                 Data;
	SerializedProperties: null;
}

export interface Data {
	enterListingOptions: EnterListingOptions;
}

export interface EnterListingOptions {
    ListingTypes:            ListingType[];
    ListingStatuses:         ListingStatus[];
    ListingPropertyTypes:    ListingPropertyType[];
    FinancialTimePeriods:    FinancialTimePeriod[];
    OpenhouseTimes:          OpenhouseTime[];
    OpenhouseTypes:          OpenhouseType[];
    PhoneTypes:              PhoneType[];
    Languages:               Language[];
    Countries:               Country[];
    AmenitiesCategories:     AmenitiesCategory[];
    Representations:         Representation[];
    RecentlyEnteredLocation: RecentlyEnteredLocation;
    
}

export interface AmenitiesCategory {
    IdAmenitiesCategory:    number;
    AmenitiesCategoryName:  string;
}

export interface Country {
    Id:    number;
    Name:  string;
}

export interface FinancialTimePeriod {
    IdTimePeriod:   number;
    Name:           string;
}

export interface Language {
    IdLanguage:         number;
    LanguageName:       string;
    LanguageLocalName:  string;
}

export interface ListingPropertyType {
    IdPropertyType: number;
    Name:           string;
}

export interface ListingStatus {
    IdListingStatus:    number;
    Name:               string;
}

export interface ListingType {
    IdListingType:  number;
    Name:           string;
}

export interface OpenhouseTime {
    IdTime: number;
    Name:   string;
}

export interface OpenhouseType {
    IdOpenhouseType:    number;
    Name:               string;
}

export interface PhoneType {
    IdPhoneType:    number;
    Name:           string;
}

export interface Representation {
    IdRepresentation:   number;
    Name:               string;
}

export interface RecentlyEnteredLocation {
    AddrCountry:    string;
    AddrCity:       string;
    AddrState:      string;
}

// CheckMLSIdExists
export interface ICheckMLSIdExists {
    Status:               boolean;
    Message:              null;
    Data:                 null;
    SerializedProperties: null;
}
