export interface IGetAmenities {
    Status:               boolean;
    Message:              null;
    Data:                 Data;
    SerializedProperties: null;
}

export interface Data {
    amenities: AmenitiesList
}

export interface AmenitiesList {
    amenities: AmenityInfo[];
}

export interface AmenityInfo {
    IdAmenities:         number;
    AmenitiesName:       string;
    IdAmenitiesCategory: number;
    IsActive:            boolean;
}

