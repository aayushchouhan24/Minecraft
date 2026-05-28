import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import { api } from '../../lib/api';

export const fetchClientPacks = createAsyncThunk('clientPacks/fetchPacks', async () => {
  const res = await api.get<any[]>('/api/clientpacks');
  return res.data;
});

export const deleteClientPack = createAsyncThunk(
  'clientPacks/deletePack',
  async (id: string, { dispatch }) => {
    await api.delete(`/api/clientpacks/${id}`);
    dispatch(fetchClientPacks());
  }
);

interface ClientPacksState {
  packs: any[];
  loading: boolean;
  error: string | null;
  actionLoading: string | null;
}

const initialState: ClientPacksState = {
  packs: [],
  loading: true,
  error: null,
  actionLoading: null,
};

const clientPacksSlice = createSlice({
  name: 'clientPacks',
  initialState,
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(fetchClientPacks.pending, (state) => {
        if (state.packs.length === 0) state.loading = true;
      })
      .addCase(fetchClientPacks.fulfilled, (state, action) => {
        state.loading = false;
        state.packs = action.payload;
        state.error = null;
      })
      .addCase(fetchClientPacks.rejected, (state, action) => {
        state.loading = false;
        state.error = action.error.message || 'Failed to fetch client packs';
      })
      .addCase(deleteClientPack.pending, (state, action) => {
        state.actionLoading = `${action.meta.arg}-delete`;
      })
      .addCase(deleteClientPack.fulfilled, (state) => {
        state.actionLoading = null;
      })
      .addCase(deleteClientPack.rejected, (state) => {
        state.actionLoading = null;
      });
  },
});

export default clientPacksSlice.reducer;
