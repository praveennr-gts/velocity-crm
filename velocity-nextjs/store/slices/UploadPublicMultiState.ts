import { IFileListData } from "@/interfaces/components/IUploadPublicMulti";

import {
	createSlice, PayloadAction 
} from "@reduxjs/toolkit";

const initialState: IFileListData | {} = {};

const uploadPublicMultiSlice = createSlice({
	name: "fileUploadPublicMulti",
	initialState,
	reducers: {
		setUploadPublicMulti: (state, action: PayloadAction<IFileListData>) => {
			return {
				...state,
				...action.payload
			};
		},
		clearUploadPublicMulti: () => initialState
	}
});

export const {
	setUploadPublicMulti, clearUploadPublicMulti
} = uploadPublicMultiSlice.actions;
export default uploadPublicMultiSlice.reducer;
