export interface IGetHomePageActiveTemplate {
    Status:               boolean;
    Message:              string;
    Data:                 Data;
    SerializedProperties: any[];
}

export interface Data {
	isDemoData:        boolean;
    TemplateId:        number;
    Colors:            string[];
    Fonts:             Fonts;
    IdCategory:        number;
    Title:             string;
    UserTheme:         boolean;
    IsCurrentTemplate: boolean;
    Sections:          string;
    Updated:           number | null;
    Created:           number | null;
    Activated:         number | null;
    PreviewImage:      string;
}

export interface Fonts {
    PrimaryFont:   string;
    SecondaryFont: string;
}
