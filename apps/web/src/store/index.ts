import { configureStore } from '@reduxjs/toolkit';
import authReducer from './slices/authSlice';
import serversReducer from './slices/serversSlice';
import clientPacksReducer from './slices/clientPacksSlice';

export const store = configureStore({
  reducer: {
    auth: authReducer,
    servers: serversReducer,
    clientPacks: clientPacksReducer,
  },
});

export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;


