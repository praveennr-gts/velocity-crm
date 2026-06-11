import { IGetPaymentTypes } from "@/interfaces/components/StripePayments/IGetPaymentTypes";
import {
	createSlice, PayloadAction
} from "@reduxjs/toolkit";

const initialState: IGetPaymentTypes | {} = {};

const paymentTypesSlice = createSlice({
	name: "paymentTypesSlice",
	initialState,
	reducers: {
		setPaymentTypes: (state, action: PayloadAction<IGetPaymentTypes>) => {
			return {
				...state,
				...action.payload
			};
		},
		clearPaymentTypes: () => initialState
	}
});

export const {
	setPaymentTypes, clearPaymentTypes
} = paymentTypesSlice.actions;

export default paymentTypesSlice.reducer;

