import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import { api } from '../../lib/api';
import type { ServerInstance } from '@sherycraft/shared-types';

export const fetchServers = createAsyncThunk('servers/fetchServers', async () => {
  const res = await api.get<ServerInstance[]>('/api/servers');
  return res.data;
});

export const performServerAction = createAsyncThunk(
  'servers/performAction',
  async ({ id, action }: { id: string; action: 'start' | 'stop' | 'restart' }, { dispatch }) => {
    await api.post(`/api/servers/${id}/${action}`);
    dispatch(fetchServers());
  }
);

export const deleteServer = createAsyncThunk(
  'servers/deleteServer',
  async (id: string, { dispatch }) => {
    await api.delete(`/api/servers/${id}`);
    dispatch(fetchServers());
  }
);

interface ServersState {
  servers: ServerInstance[];
  loading: boolean;
  error: string | null;
  actionLoading: string | null;
}

const initialState: ServersState = {
  servers: [],
  loading: true,
  error: null,
  actionLoading: null,
};

const serversSlice = createSlice({
  name: 'servers',
  initialState,
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(fetchServers.pending, (state) => {
        if (state.servers.length === 0) state.loading = true;
      })
      .addCase(fetchServers.fulfilled, (state, action) => {
        state.loading = false;
        state.servers = action.payload;
        state.error = null;
      })
      .addCase(fetchServers.rejected, (state, action) => {
        state.loading = false;
        state.error = action.error.message || 'Failed to fetch servers';
      })
      .addCase(performServerAction.pending, (state, action) => {
        state.actionLoading = `${action.meta.arg.id}-${action.meta.arg.action}`;
      })
      .addCase(performServerAction.fulfilled, (state) => {
        state.actionLoading = null;
      })
      .addCase(performServerAction.rejected, (state) => {
        state.actionLoading = null;
      })
      .addCase(deleteServer.pending, (state, action) => {
        state.actionLoading = `${action.meta.arg}-delete`;
      })
      .addCase(deleteServer.fulfilled, (state) => {
        state.actionLoading = null;
      })
      .addCase(deleteServer.rejected, (state) => {
        state.actionLoading = null;
      });
  },
});

export default serversSlice.reducer;
