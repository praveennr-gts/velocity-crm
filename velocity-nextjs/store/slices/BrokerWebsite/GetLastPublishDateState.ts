import { IGetLastPublishDate } from "@/interfaces/components/BrokerWebsiteManagement/IGetLastPublishDate";
import {
	createSlice, PayloadAction
} from "@reduxjs/toolkit";

const initialState: IGetLastPublishDate | {} = {};

const getLastPublishSlice = createSlice({
	name: "getLastPublishSlice",
	initialState,
	reducers: {
		setLastPublishDate: (state, action: PayloadAction<IGetLastPublishDate>) => {
			return {
				...state,
				...action.payload
			};
		},
		clearLastPublishDate: () => initialState
	}
});

export const {
	setLastPublishDate, clearLastPublishDate
} = getLastPublishSlice.actions;

export default getLastPublishSlice.reducer;
