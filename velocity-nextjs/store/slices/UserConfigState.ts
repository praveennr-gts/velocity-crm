import { IUserConfig } from "@/interfaces/global/IUserConfig";
import {
	createSlice, PayloadAction
} from "@reduxjs/toolkit";

const initialState: IUserConfig | {} = {};

const userConfigSlice = createSlice({
	name: "userConfigSlice",
	initialState,
	reducers: {
		setUserConfig: (state, action: PayloadAction<IUserConfig>) => {
			return {
				...state,
				...action.payload
			};
		},
		clearUserConfig: () => initialState
	}
});

export const {
	setUserConfig, clearUserConfig
} = userConfigSlice.actions;

export default userConfigSlice.reducer;
