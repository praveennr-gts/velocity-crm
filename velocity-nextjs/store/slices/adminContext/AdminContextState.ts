import { createSlice } from "@reduxjs/toolkit";

// Admin-only slice — no adminV4 accounts exist in Velocity.
// Stub so render.tsx compiles; selected is always null.
const adminContextSlice = createSlice({
	name: "adminContext",
	initialState: { selected: null as string | null },
	reducers: {},
});

export default adminContextSlice.reducer;
