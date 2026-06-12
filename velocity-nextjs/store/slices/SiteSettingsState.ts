import { ISiteSettings } from "@/interfaces/global/ISiteSettings";
import {
	createSlice, PayloadAction
} from "@reduxjs/toolkit";

const initialState: ISiteSettings | {} = {};

const siteSettingsSlice = createSlice({
	name: "siteSettingsSlice",
	initialState,
	reducers: {
		setSiteSettings: (state, action: PayloadAction<ISiteSettings>) => {
			return {
				...state,
				...action.payload
			};
		},
		clearSiteSettings: () => initialState
	}
});

export const {
	setSiteSettings, clearSiteSettings
} = siteSettingsSlice.actions;

export default siteSettingsSlice.reducer;
