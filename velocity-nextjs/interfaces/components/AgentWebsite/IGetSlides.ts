export interface IGetSlides {
    Status:               boolean;
    Message:              string;
    Data:                 Data;
    SerializedProperties: any[];
}

export interface Data {
    carousel: Carousel;
}

export interface Carousel {
    DisplayOption: DisplayOption;
    Slides:        Slide[];
}

export interface DisplayOption {
    ActiveMedia:           string;
    Listing:               string;
    Neighborhood:          string;
    Custom:                string;
    UseMediaInRandomOrder: boolean;
    AutoUpdateListings:    boolean;
    AutoActivate:          boolean;
}

export interface Slide {
    IdSlide:          number;
    IdListing:        string;
    Title:            string;
    Active:           string;
    ClickThroughLink: string;
    ImageUrl:         string;
    VideoUrl:         string;
    Type:             string;
    OrderNo:          number;
    Location:         string;
}
