import { TicketConfiguration } from "@/interfaces/components/SupportService/IGetTicketsConfiguration";

import {
	createSlice, PayloadAction 
} from "@reduxjs/toolkit";

const initialState: TicketConfiguration | {} = {};

const ticketConfigurationSlice = createSlice({
	name: "ticketConfiguration",
	initialState,
	reducers: {
		setTicketConfiguration: (state, action: PayloadAction<TicketConfiguration>) => {
			return {
				...state,
				...action.payload
			};
		},
		clearTicketConfiguration: () => initialState
	}
});

export const {
	setTicketConfiguration, clearTicketConfiguration
} = ticketConfigurationSlice.actions;

export default ticketConfigurationSlice.reducer;
