import { IMyTicketsData } from "@/interfaces/components/SupportService/IGetTickets";

import {
	createSlice, PayloadAction 
} from "@reduxjs/toolkit";

const initialState: IMyTicketsData | {} = {
	Tickets: []
};

const getTicketSlice = createSlice({
	name: "getTickets",
	initialState,
	reducers: {
		setTickets: (state, action: PayloadAction<IMyTicketsData>) => {
			return {
				...state,
				...action.payload
			};
		},
		clearTickets: () => initialState
	}
});

export const {
	setTickets, clearTickets
} = getTicketSlice.actions;

export default getTicketSlice.reducer;
