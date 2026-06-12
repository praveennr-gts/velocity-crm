export interface IUserContext {
	Status:               boolean;
	Message:              null;
	Data:                 Data;
	SerializedProperties: null;
}

export interface Data {
	contextData: ContextData;
}

export interface ContextData {
	CurrentContext: CurrentContext;
	Contexts:       Context[];
}

export interface Context {
	IdAppUserContext: number;
	IdAppUser:        number;
	idAccountGroup:   number;
	idAccount:        number;
	IdAgent:          null;
	Name:             string;
	Permissions:      string[];
	Dashboard:        null;
}

export interface CurrentContext {
	IdAppUserContext:                 number;
	IdAppUser:                        number;
	IdAccount:                        number;
	IdAccountGroup:                   number;
	AccountHierarchy:                 string;
	ContextAccounts:                  ContextAccount[];
	IdAgent:                          null;
	Name:                             string;
	IsDefault:                        boolean;
	IsActive:                         boolean;
	Roles:                            Role[];
	Permissions:                      string[];
	Dashboard:                        null;
	IsTeamLeader:                     boolean;
	IsDataLinkCompleted:              boolean;
	DoNotResendVerificationEmail:     boolean;
	DoNotShowPrimaryServiceAreaModel: boolean;
}

export interface ContextAccount {
	IdAppUserContext: number;
	IdAccountGroup:   number;
	IdAccount:        number;
	AccountHierarchy: string;
}

export interface Role {
	IdRole:      number;
	RoleName:    string;
	Permissions: Permission[];
}

export interface Permission {
	IdPermission:   number;
	Key:            string;
	PermissionName: string;
	Category:       string;
}
