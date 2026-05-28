import { createSlice, PayloadAction } from '@reduxjs/toolkit';

interface AuthState {
  user: { _id: string; username: string; role: string; avatarUrl?: string } | null;
  token: string | null;
}

const initialState: AuthState = {
  user: localStorage.getItem('sc_user') ? JSON.parse(localStorage.getItem('sc_user') as string) : null,
  token: localStorage.getItem('sc_access_token') || null,
};

const authSlice = createSlice({
  name: 'auth',
  initialState,
  reducers: {
    setCredentials: (
      state,
      action: PayloadAction<{ user: AuthState['user']; token: string }>
    ) => {
      state.user = action.payload.user;
      state.token = action.payload.token;
      localStorage.setItem('sc_user', JSON.stringify(action.payload.user));
      localStorage.setItem('sc_access_token', action.payload.token);
    },
    logout: (state) => {
      state.user = null;
      state.token = null;
      localStorage.removeItem('sc_user');
      localStorage.removeItem('sc_access_token');
    },
  },
});

export const { setCredentials, logout } = authSlice.actions;
export default authSlice.reducer;
