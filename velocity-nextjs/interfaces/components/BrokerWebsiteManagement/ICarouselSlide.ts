export type CarouselSlideType = "listing" | "neighborhood" | "custom";

export type CarouselActiveFlag = "Y" | "N";

export interface ICarouselPhoto {
	Active: boolean;
	Key: number | string;
	Value: string;
}

export interface ICarouselSlide {
	IdSlide: number;
	Type: CarouselSlideType;
	Title: string;
	ImageUrl: string;
	VideoUrl?: string;
	ClickThroughLink?: string;
	Active: CarouselActiveFlag;
	OrderNo?: number;
	Photos?: ICarouselPhoto[];
	Location?: string;
	IdListing?: number | string;
}

export interface ICarouselDisplayOption {
	UseMediaInRandomOrder: boolean;
	AutoActivate: boolean;
	AutoUpdateListings?: boolean;
	ActiveMedia: "all" | "neighborhoods" | "listings" | "custom" | "neighborhood" | "listing";
	Listing: "all" | "active" | "inactive";
	Neighborhood: "all" | "active" | "inactive";
	Custom: "all" | "active" | "inactive";
}

export interface ICarouselData {
	Slides: ICarouselSlide[];
	DisplayOption: ICarouselDisplayOption;
}

export interface IGetCarouselSlidesResponse {
	Status: boolean;
	Message: string;
	Data: {
		carousel: ICarouselData;
	};
}

export interface ISetSlideSettingsResponse {
	Status: boolean;
	Message: string;
	Data: {
		idSlide: number;
	};
}

export interface IGetSlideSettingsResponse {
	Status: boolean;
	Message: string;
	Data: Array<{
		IdListing: number | string;
		[key: string]: unknown;
	}>;
}

export interface ICarouselGenericResponse {
	Status: boolean;
	Message: string;
	Data?: unknown;
}

export interface IVideoLocation {
	IdRegion: number | string;
	RegionName: string;
}

export interface IGetVideoLocationsResponse {
	Status: boolean;
	Message: string;
	Data: IVideoLocation[];
}

export interface IGetVideosByLocationResponse {
	Status: boolean;
	Message: string;
	Data: Array<{
		IdRegion: number | string;
		RegionName: string;
		VideoUrl: string;
		ImageUrl?: string;
		[key: string]: unknown;
	}>;
}

export interface ICarouselSlideToggleParams {
	Listings?: boolean;
	Neighborhoods?: boolean;
	Custom?: boolean;
	All?: boolean;
}
