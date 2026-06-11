export interface IUploadPublicMulti  {
    type:         number;
    IdParentFile: number;
    title:        string;
    text:         string;
    refresh:      boolean;
    status:       boolean;
    data:         IFileListData[];
}

export interface IFileListData {
    IdFile:       number;
    IdFileType:   number;
    IdParentFile: number;
    FileName:     string;
    Url:          string;
    DateCreated:  Date;
    Tag:          string;
    IdListing:    null;
    Uploader:     string;
}
