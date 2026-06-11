export interface IGetMlsStatusList {
    length: number;
    map: any;
    slice: any;
    Data:        IMlsStatusList[];
}

export interface IMlsStatusList {
    idStatus:   number;
    statusName: string;
}
