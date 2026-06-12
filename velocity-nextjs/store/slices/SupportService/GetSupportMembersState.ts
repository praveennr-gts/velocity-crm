import { ISupportMemberList } from "@/interfaces/components/SupportService/IGetSupportMembers";

import {
	createSlice, PayloadAction 
} from "@reduxjs/toolkit";

const initialState: ISupportMemberList | {} = {};

const getSupportMembersSlice = createSlice({
	name: "getSupportMembers",
	initialState,
	reducers: {
		setSupportMembersData: (state, action: PayloadAction<ISupportMemberList>) => {
			return {
				...state,
				...action.payload
			};
		},
		clearSupportMembersData: () => initialState
	}
});

export const {
	setSupportMembersData, clearSupportMembersData
} = getSupportMembersSlice.actions;

export default getSupportMembersSlice.reducer;
