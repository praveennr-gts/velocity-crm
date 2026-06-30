import { createSlice, PayloadAction } from "@reduxjs/toolkit";

// Phase 5 stub — Homepage Builder state. Actions are defined so that Phase 2-4
// components that import this slice compile and render correctly. The full
// builder UI ships in Phase 5.
interface HomepageBuilderContentState {
	open: boolean;
}

const initialState: HomepageBuilderContentState = { open: false };

const homepageBuilderContentSlice = createSlice({
	name: "homepageBuilderContent",
	initialState,
	reducers: {
		loadFromTemplate(state, _action: PayloadAction<any>) {
			state.open = true;
		},
		closeBuilder(state) {
			state.open = false;
		},
		setEditingModule(_state, _action: PayloadAction<string>) {},
	},
});

export const homepageBuilderContentActions = homepageBuilderContentSlice.actions;
export default homepageBuilderContentSlice.reducer;
