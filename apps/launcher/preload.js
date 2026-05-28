const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  // Auth
  login: () => ipcRenderer.send('login'),
  onLoginSuccess: (cb) => ipcRenderer.on('login-success', (_e, data) => cb(data)),

  // Minecraft launch
  launchMinecraft: (data) => ipcRenderer.send('launch-minecraft', data),
  onMinecraftClosed: (cb) => ipcRenderer.on('minecraft-closed', _e => cb()),
  onMcProgress: (cb) => ipcRenderer.on('mc-progress', (_e, data) => cb(data)),
  onMcLog: (cb) => ipcRenderer.on('mc-log', (_e, data) => cb(data)),

  // Folders
  openMcFolder: () => ipcRenderer.send('open-mc-folder'),
  openInstanceFolder: (serverName) => ipcRenderer.send('open-instance-folder', serverName),

  // Java management
  getJavaStatus: (mcVersion) => ipcRenderer.invoke('get-java-status', mcVersion),
  downloadJava: (javaVersion, onProgress) => {
    ipcRenderer.on('java-download-progress', (_e, data) => onProgress(data));
    return ipcRenderer.invoke('download-java', javaVersion);
  },

  // Server / client manifest
  fetchServers: (token) => ipcRenderer.invoke('fetch-servers', token),

  // Window controls
  minimize: () => ipcRenderer.send('window-minimize'),
  close: () => ipcRenderer.send('window-close'),
});
