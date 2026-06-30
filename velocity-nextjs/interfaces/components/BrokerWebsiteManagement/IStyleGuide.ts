export interface IGetBrokerWebsiteStyleGuideResponse {
	Status: boolean;
	Message: string;
	Data: {
		StyleSection: string;
	};
	SerializedProperties: any[];
}

export interface ISetBrokerWebsiteStyleGuideResponse {
	Status: boolean;
	Message: string;
	Data: any;
	SerializedProperties: any[];
}

export interface IFontOption {
	Name: string;
	[key: string]: any;
}

export interface IGetFontsResponse {
	Status: boolean;
	Message: string;
	Data: {
		FontOptions: IFontOption[];
	};
	SerializedProperties: any[];
}
