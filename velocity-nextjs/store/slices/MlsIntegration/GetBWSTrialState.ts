import { TrialInfo } from "@/interfaces/components/MlsIntegration/IGetBWSTrialInfo";

import {
	createSlice, PayloadAction 
} from "@reduxjs/toolkit";

const initialState: TrialInfo | {} = {};

const getBWSTrialSlice = createSlice({
	name: "getBWSTrialData",
	initialState,
	reducers: {
		setTrialData: (state, action: PayloadAction<TrialInfo>) => {
			return {
				...state,
				...action.payload
			};
		},
		clearTrialData: () => initialState
	}
});

export const {
	setTrialData, clearTrialData
} = getBWSTrialSlice.actions;

export default getBWSTrialSlice.reducer;
