import { IGetAllActiveSubscriptions } from "@/interfaces/components/StripePayments/IGetAllActiveSubscriptions";
import {
	createSlice, PayloadAction
} from "@reduxjs/toolkit";

const initialState: IGetAllActiveSubscriptions | {} = {};

const activeSubscriptionSlice = createSlice({
	name: "activeSubscriptionSlice",
	initialState,
	reducers: {
		setActiveSubscription: (state, action: PayloadAction<IGetAllActiveSubscriptions>) => {
			return {
				...state,
				...action.payload
			};
		},
		clearActiveSubscription: () => initialState
	}
});

export const {
	setActiveSubscription, clearActiveSubscription
} = activeSubscriptionSlice.actions;

export default activeSubscriptionSlice.reducer;
