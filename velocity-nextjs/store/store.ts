import { configureStore } from "@reduxjs/toolkit";

// =================================
// SLICES
import notificationsModuleReducer from "./slices/NotificationsModule";
import userReducer from "./slices/UserState";
import userContextReducer from "./slices/UserContextState";
import userDetailReducer from "./slices/UserDetailState";
import siteSettingsReducer from "./slices/SiteSettingsState";
import userConfigReducer from "./slices/UserConfigState";
import activeSubscriptionReducer from "./slices/StripePayments/GetAllActiveSubscriptionState";
import ticketConfigurationReducer from "./slices/SupportService/TicketsConfigutationState";
import getTicketsReducer from "./slices/SupportService/GetTicketsState";
import getTicketReducer from "./slices/SupportService/GetTicketState";
import getSupportMembersReducer from "./slices/SupportService/GetSupportMembersState";
import getSSLStatusReducer from "./slices/SupportService/GetSSLStatusState";
import inActiveListingsReducer from "./slices/Listings/InActiveListingsState";
import activeListingsReducer from "./slices/Listings/ActiveListingsState";
import enterlistingOptionsReducer from "./slices/EnterListingsOptionsState";
import amenitiesListReducer from "./slices/AmenitiesListState";
import getBWSTrialReducer from "./slices/MlsIntegration/GetBWSTrialState";
import getLastPublishReducer from "./slices/BrokerWebsite/GetLastPublishDateState";
import getPaymentTypesReducer from "./slices/StripePayments/GetPaymentTypesState";
import brokerWebsiteReducer from "./slices/BrokerWebsite/BrokerWebsiteState";
import homepageBuilderContentReducer from "./slices/BrokerWebsite/HomepageBuilderContentState";
import adminContextReducer from "./slices/adminContext/AdminContextState";
// =================================

export const makeStore = () => configureStore({
	reducer: {
		notificationsModule: notificationsModuleReducer,
		user: userReducer,
		userContext: userContextReducer,
		userDetail: userDetailReducer,
		siteSettings: siteSettingsReducer,
		userConfig: userConfigReducer,
		activeSubscription: activeSubscriptionReducer,
		ticketConfiguration: ticketConfigurationReducer,
		getTickets: getTicketsReducer,
		getTicketData: getTicketReducer,
		getSupportMembersData: getSupportMembersReducer,
		getSSLStatusData: getSSLStatusReducer,
		inactivelistings: inActiveListingsReducer,
		activelistings: activeListingsReducer,
		enterlistingsOptions: enterlistingOptionsReducer,
		amenitiesList: amenitiesListReducer,
		getBWSTrialData: getBWSTrialReducer,
		getLastPublishDate: getLastPublishReducer,
		getPaymentTypes: getPaymentTypesReducer,
		brokerWebsite: brokerWebsiteReducer,
		homepageBuilderContent: homepageBuilderContentReducer,
		adminContext: adminContextReducer
	}
});

// Infer the type of makeStore
export type AppStore = ReturnType<typeof makeStore>
// Infer the `RootState` and `AppDispatch` types from the store itself
export type RootState = ReturnType<AppStore["getState"]>
export type AppDispatch = AppStore["dispatch"]
