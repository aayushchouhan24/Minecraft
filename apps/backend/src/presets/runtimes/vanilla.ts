import { RuntimePreset } from '../types';
import { COMMON_JVM_FLAGS, COMMON_SERVER_PROPERTIES } from '../common';

export const vanillaRuntime: RuntimePreset = {
  id: 'vanilla',
  supportsPlugins: false,
  supportsMods: false,
  flags: [...COMMON_JVM_FLAGS],
  plugins: [],
  mods: [],
  configs: {
    'server.properties': { ...COMMON_SERVER_PROPERTIES }
  }
};
