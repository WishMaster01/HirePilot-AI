import { createSlice } from "@reduxjs/toolkit";

const userSlice = createSlice({
  name: "user",
  initialState: {
    userData: null,
    authReady: false,
  },
  reducers: {
    setUserData: (state, action) => {
      state.userData = action.payload;
      state.authReady = true;
    },
  },
});

export const { setUserData } = userSlice.actions;

export default userSlice.reducer;
