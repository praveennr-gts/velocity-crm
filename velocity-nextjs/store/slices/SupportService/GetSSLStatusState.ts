import { ISSLStatusData } from "@/interfaces/components/SupportService/IGetSSLStatus";

import {
	createSlice, PayloadAction 
} from "@reduxjs/toolkit";

const initialState: ISSLStatusData | {} = {};

const getSSLStatusSlice = createSlice({
	name: "getSSLStatusData",
	initialState,
	reducers: {
		setSSLStatusData: (state, action: PayloadAction<ISSLStatusData>) => {
			return {
				...state,
				...action.payload
			};
		},
		clearSSLStatusData: () => initialState
	}
});

export const {
	setSSLStatusData, clearSSLStatusData
} = getSSLStatusSlice.actions;

export default getSSLStatusSlice.reducer;
