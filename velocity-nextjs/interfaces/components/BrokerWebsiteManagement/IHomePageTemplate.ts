export interface IHomePageTemplateFonts {
	PrimaryFont: string;
	SecondaryFont: string;
}

export interface IHomePageTemplate {
	TemplateId: number;
	Title: string;
	Colors: string[];
	Fonts: IHomePageTemplateFonts;
	IsCurrentTemplate: boolean;
	UserTheme: boolean;
	PreviewImage: string;
	Sections: string;
	Created: string;
	Updated: string;
	Activated: string;
	IdCategory?: number;
	Category?: number;
	HeaderStyle?: any;
	TitlesBgColor?: string;
	TitlesTextColor?: string;
	PageBackground?: string;
	PageTextColor?: string;
	isDemoData?: boolean;
}

export interface IGetHomePageTemplatesResponse {
	Status: boolean;
	Message: string;
	Data: IHomePageTemplate[];
	SerializedProperties: any[];
}

export interface IGetHomePageTemplateByIdResponse {
	Status: boolean;
	Message: string;
	Data: IHomePageTemplate;
	SerializedProperties: any[];
}

export interface ISaveHomePageTemplateResponse {
	Status: boolean;
	Message: string;
	Data: IHomePageTemplate;
	SerializedProperties: any[];
}
