import { IGetTicket } from "@/interfaces/components/SupportService/IGetTicket";

import {
	createSlice, PayloadAction 
} from "@reduxjs/toolkit";

const initialState: IGetTicket | {} = {};

const getTicketSlice = createSlice({
	name: "getTicket",
	initialState,
	reducers: {
		setTicketData: (state, action: PayloadAction<IGetTicket>) => {
			return {
				...state,
				...action.payload
			};
		},
		clearTicketData: () => initialState
	}
});

export const {
	setTicketData, clearTicketData
} = getTicketSlice.actions;

export default getTicketSlice.reducer;
