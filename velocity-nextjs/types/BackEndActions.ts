export const UserHandle = {
	login: "Login",
	detail: "Detail",
	contextData: "GetContextData",
	GetAgentsBySearchTerm: "GetAgentsBySearchTerm",
	userConfig: "GetUserConfig",
	siteSettings: "GetSiteSettings",
	logout: "Logout"
};

export const SupportServiceHandle = {
	GetTicketsConfiguration: "getTicketsConfiguration",
	CreateTicket: "createTicket",
	GetTickets: "getTickets",
	GetSupportMembers: "getSupportMembers",
	GetTicket: "getTicket",
	GetSSLStatus: "GetSSLTicketStatusTypes",
	UpdateTicket: "updateTicket",
	AddComment: "addComment",
	DeleteComment: "deleteComment",
	GetRoundRobinUsers: "getRoundRobinUsers",
	SaveRoundRobinUsers: "saveRoundRobinUsers",
	ConfirmServiceCost: "confirmService"
};

export const EnterListingsHandle = {
	GetEnterListingOptions: "GetEnterListingOptions",
	GetAmenities: "GetAmenities",
	GetEnterListingById: "GetEnterListingById",
	CheckMLSIdExists: "CheckMLSIdExists",
	SaveEnterListing: "SaveEnterListing",
	GetEnterListingsByStatus: "GetEnterListingsByStatus",
	DeleteInactiveListing: "DeleteInactiveListing"
};

export const ListingsHandle = {
	ViewMyListings: "ViewMyListings"
};

export const StripePaymentsHandle = {
	GetPaymentTypes: "GetPaymentTypes",
	ProductCheckout: "ProductCheckout",
	CheckPromocodeAvailability: "CheckPromocodeAvailability",
	SaveUserDefaultPaymentMethod: "SaveUserDefaultPaymentMethod",
	CreateSetupIntent: "CreateSetupIntent",
	ActivateAgentWebsiteSubscription: "ActivateAgentWebsiteSubscription",
	DeactivateAgentWebsiteSubscription: "DeactivateAgentWebsiteSubscription",
	PaymentIntentStatusUpdate: "PaymentIntentStatusUpdate",
	GetAllActiveSubscriptions: "GetAllActiveSubscriptions"
};

export const AwsService = {
	UploadPubliMulti: "uploadpublicmulti"
};

export const MlsIntegrationHandle = {
	GetBWSTrialInfo: "getBrokerWebsiteTrialPeriod",
	SaveMLSToDB: "AddMLS",
	DeleteMLSFromDB: "DeleteMLS",
	SetMLSActiveStatus: "SetMLSActiveStatus",
	SetMlsAsApproved: "SetMlsAsApproved",
	GetBrokerWebsites: "GetBrokerWebsites",
	AddOfficeToDB: "AddOffice",
	DeleteOfficeFromDB: "DeleteOffice"
};

export const BrokerageHandle = {
	SaveBrokerageAddressToDB: "saveAddress",
	MarkSetupCompleted: "markSetupCompleted",
	LoginAsAgent: "LoginAsAgent"
};

export const AgentWebsiteManagementHandle = {
	GetPurchaseButtonStatus: "isPurchaseButtonEnabled",
	GetHomePageActiveTemplate: "GetHomePageActiveTemplate",
	GetAgentWebsitePlan: "GetAgentWebsitePlan",
	GetNavigation: "getNavigation",
	GetSlides: "getSlides"
};

export const BrokerWebsiteManagementHandle = {
	GetLastPublishDate: "getLastPublishDate"
};

export const DashboardHandle = {
	GetLeadMessage: "GetLeadMessage",
	GetLeadCount: "GetLeadCount"
};
