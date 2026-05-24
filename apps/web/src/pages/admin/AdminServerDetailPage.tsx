import { useEffect, useState, useRef } from 'react';
import { useParams, Link } from 'react-router-dom';
import { io, Socket } from 'socket.io-client';
import { api } from '../../lib/api';
import type { ServerInstance } from '@sherycraft/shared-types';
import { Play, Square, RotateCcw, Copy } from 'lucide-react';
import ServerConsole from '../../components/admin/ServerConsole';
import ServerMetricsChart from '../../components/admin/ServerMetricsChart';
import ServerOverview from '../../components/admin/ServerOverview';
import ServerBackups from '../../components/admin/ServerBackups';
import ServerFileManager from '../../components/admin/ServerFileManager';
import ServerMods from '../../components/admin/ServerMods';
import ServerPlayers from '../../components/admin/ServerPlayers';
import ServerSettings from '../../components/admin/ServerSettings';

// Maps internal status codes to clean user-facing labels
const STATUS_LABELS: Record<string, string> = {
  queued: 'Queued',
  provisioning_ec2: 'Provisioning Server',
  creating_instance: 'Creating Instance',
  instance_booting: 'Booting Instance',
  fetching_manifest: 'Fetching Configuration',
  restoring_backup: 'Restoring World Backup',
  extracting_backup: 'Extracting Backup',
  installing_runtime: 'Installing Minecraft',
  resolving_modules: 'Resolving Modules',
  downloading_mods: 'Downloading Mods',
  downloading_plugins: 'Downloading Plugins',
  writing_server_files: 'Writing Configuration',
  starting_minecraft: 'Launching Minecraft',
  starting_agent: 'Starting Agent',
  connecting_agent: 'Connecting Agent',
  waiting_for_server_ready: 'Waiting for Minecraft...',
  streaming_logs: 'Streaming Logs',
  online: 'Online',
  running: 'Online',
  stopping: 'Stopping...',
  saving_world: 'Saving World',
  creating_backup: 'Creating Backup',
  requesting_upload_url: 'Preparing Upload',
  uploading_backup: 'Uploading Backup',
  backup_uploaded: 'Backup Uploaded',
  terminated: 'Terminated',
  offline: 'Offline',
  failed: 'Failed',
  provision_failed: 'Provisioning Failed',
  error: 'Error',
};

const ACTIVE_STATES = new Set([
  'provisioning_ec2', 'creating_instance', 'instance_booting', 'fetching_manifest',
  'restoring_backup', 'extracting_backup', 'installing_runtime', 'resolving_modules',
  'downloading_mods', 'downloading_plugins', 'writing_server_files', 'starting_minecraft',
  'starting_agent', 'connecting_agent', 'waiting_for_server_ready', 'streaming_logs',
]);

export default function ServerMetricsPage() {
  const params = useParams<{ id: string }>();
  
  const [server, setServer] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  
  // Live status state — overrides DB status while server is booting
  const [liveStatus, setLiveStatus] = useState<string | null>(null);
  const [liveStatusMessage, setLiveStatusMessage] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<'overview' | 'console' | 'file-manager' | 'mods' | 'players' | 'backups' | 'settings'>('overview');

  useEffect(() => {
    const hash = window.location.hash.replace('#', '');
    if (['overview', 'console', 'file-manager', 'mods', 'players', 'backups', 'settings'].includes(hash)) {
      setActiveTab(hash as any);
    }
  }, []);
  const [pack, setPack] = useState<any>(null);
  const [currentMetrics, setCurrentMetrics] = useState<any>(null);
  const socketRef = useRef<Socket | null>(null);

  const handleCopyIP = () => {
    const host = server?.manifest.domain || server?.manifest.ip;
    if (host) {
      navigator.clipboard.writeText(host);
    }
  };


  const [actionLoading, setActionLoading] = useState<boolean>(false);
  async function serverAction(action: 'start' | 'stop' | 'restart' | 'force-stop') {
    if (!server) {return;}
    setActionLoading(true);
    try {
      await api.post(`/api/servers/${server.manifest.id}/${action}`);
      if (action === 'start') {
        setLiveStatus('provisioning_ec2');
      } else if (action === 'stop') {
        setLiveStatus('stopping');
      } else if (action === 'restart') {
        setLiveStatus('starting_minecraft');
      } else if (action === 'force-stop') {
        setLiveStatus('stopped');
      }
    } catch (e) {
      console.error(e);
      alert(`Failed to ${action} server`);
    } finally {
      setActionLoading(false);
    }
  }

  // Initial data fetch (once)
  useEffect(() => {
    async function fetchServer() {
      try {
        const res: any = await api.get(`/api/servers/${params.id}`);
        setServer(res.data);
        if (res.data?.telemetry?.current) {
          setCurrentMetrics(res.data.telemetry.current);
        }
      } catch (err: any) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    }
    
    async function fetchPack() {
      try {
        const res: any = await api.get(`/api/packs/${params.id}`);
        if (res.data) {setPack(res.data);}
      } catch (e) {
        console.log('No pack found or error', e);
      }
    }

    void fetchServer();
    void fetchPack();
  }, [params.id]);

  // Live status via Socket.IO — no more polling!
  useEffect(() => {
    if (!params.id) {return;}
    const apiUrl = import.meta.env.VITE_API_URL || 'http://localhost:4000';
    const token = localStorage.getItem('sc_access_token');

    const socket = io(apiUrl, {
      path: '/socket.io/',
      transports: ['websocket'],
      auth: { token },
    });

    socket.on('connect', () => {
      // Subscribe to this server's room for live updates
      socket.emit('subscribe:server', params.id);
    });

    socket.on('live_status', (data: { serverId: string; status?: string; statusMessage?: string }) => {
      if (data.serverId !== params.id) {return;}
      setServer((prev: any) => {
        if (!prev) {return prev;}
        const updates: any = {};
        if (data.status) {
          setLiveStatus(data.status);
          if (data.status === 'online' || data.status === 'running') {updates.status = 'running';}
          else if (data.status === 'terminated' || data.status === 'offline') {updates.status = 'offline';}
          else {updates.status = data.status;}
        }
        if (data.statusMessage) {
          updates.statusMessage = data.statusMessage;
        }
        return Object.keys(updates).length > 0 ? { ...prev, ...updates } : prev;
      });
    });

    // Also listen to legacy status events
    socket.on('status', (data: { serverId: string; status: string }) => {
      if (data.serverId !== params.id) {return;}
      setLiveStatus(data.status);
      setServer((prev: any) => prev ? { ...prev, status: data.status } : prev);
    });

    // Listen to telemetry updates
    socket.on('telemetry', (metrics: any) => {
      setCurrentMetrics(metrics);
    });

    socketRef.current = socket;
    return () => { socket.disconnect(); };
  }, [params.id]);

  if (loading) {return <div style={{ padding: 40, textAlign: 'center' }}>Loading server metrics...</div>;}
  if (error || !server) {return <div style={{ padding: 40, color: 'var(--c-red)' }}>Error: {error || 'Server not found'}</div>;}

  const displayMetrics = currentMetrics || {
    cpuPercent: 0, ramUsedGb: 0, ramTotalGb: server.manifest.ram ? parseFloat(server.manifest.ram) : 0, tps: 20.0, playerCount: 0,
    diskUsedGb: 0, diskTotalGb: 0,
    networkRxKbps: 0, networkTxKbps: 0,
    onlinePlayers: []
  };

  // Resolve display status: prefer live status over DB status
  const displayStatus = liveStatus || server.status;
  const isOnline = displayStatus === 'online' || displayStatus === 'running';
  const isProvisioning = ACTIVE_STATES.has(displayStatus);
  const displayLabel = STATUS_LABELS[displayStatus] || displayStatus.replace(/_/g, ' ').replace(/\b\w/g, (c: string) => c.toUpperCase());
  const badgeClass = isOnline ? 'green' : isProvisioning ? 'blue' : 'white';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0, minWidth: 0, overflow: 'hidden' }}>
      <div style={{ marginBottom: 24 }}>
        <Link to="/admin" className="pixel-btn pixel-btn-white" style={{ display: 'inline-block', marginBottom: 16 }}>
          ← Back to Servers
        </Link>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 16 }}>
          <div style={{ flex: '1 1 min-content' }}>
            <h2 className="pixel-title" style={{ fontSize: 32, marginBottom: 8, display: 'flex', alignItems: 'center', gap: 12 }}>
              {server.manifest.name}
            </h2>
            <div style={{ display: 'flex', gap: 16, alignItems: 'center', flexWrap: 'wrap' }}>
              <span className={`pixel-badge ${badgeClass}`} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                {isProvisioning && (
                  <span style={{
                    width: 8, height: 8, borderRadius: '50%',
                    background: 'var(--c-blue)',
                    boxShadow: '0 0 8px var(--c-blue)',
                    animation: 'pulse 1s ease-in-out infinite alternate',
                    flexShrink: 0,
                    display: 'inline-block'
                  }} />
                )}
                {displayLabel.toUpperCase()}
              </span>
              <div style={{ fontFamily: 'var(--font-mono)', fontSize: 14, color: 'var(--c-text-muted)', display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', wordBreak: 'break-all' }}>
                {server.manifest.domain || server.manifest.ip || 'Waiting for IP...'}
                <button onClick={handleCopyIP} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--c-blue)', flexShrink: 0 }} title="Copy IP">
                  <Copy size={14} />
                </button>
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {['stopped', 'terminated', 'error', 'failed', 'provision_failed'].includes(displayStatus) && (
              <button 
                className="pixel-btn pixel-btn-green"
                onClick={() => serverAction('start')}
                disabled={actionLoading}
              >
                <Play size={16} /> Start
              </button>
            )}
            {isProvisioning && (
              <>
                <button className="pixel-btn pixel-btn-green" disabled>
                  Starting...
                </button>
                <button 
                  className="pixel-btn pixel-btn-red" 
                  onClick={() => {
                    if (confirm("Force stopping now will terminate the server before it finishes loading. Are you sure?")) {
                      serverAction('force-stop');
                    }
                  }}
                  disabled={actionLoading}
                >
                  <Square size={16} /> Force Stop
                </button>
              </>
            )}
            {['stopping', 'saving_world', 'creating_backup', 'uploading_backup', 'backup_uploaded'].includes(displayStatus) && (
              <button className="pixel-btn pixel-btn-white" disabled>
                Stopping...
              </button>
            )}
            {isOnline && (
              <>
                <button 
                  className="pixel-btn pixel-btn-blue" 
                  onClick={() => serverAction('restart')}
                  disabled={actionLoading}
                >
                  <RotateCcw size={16} /> Restart
                </button>
                <button 
                  className="pixel-btn pixel-btn-white" 
                  onClick={() => serverAction('stop')}
                  disabled={actionLoading}
                >
                  <Square size={16} /> Stop
                </button>
              </>
            )}
          </div>
        </div>
      </div>

      {/* TABS + CONTENT wrapper */}
      <div style={{ width: '100%', display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0 }}>
        {/* TABS */}
        <div className="tabs-scroll-container" style={{ marginBottom: 24, borderBottom: '4px solid var(--c-border)', width: '100%' }}>
          <div style={{ display: 'flex', gap: 4, flexWrap: 'nowrap' }}>
            {[
              { id: 'overview', label: 'Overview', icon: 'https://minecraft.wiki/images/Grass_Block_JE4.png' },
              { id: 'console', label: 'Console', icon: 'https://minecraft.wiki/images/Impulse_Command_Block.gif?fb024' },
              { id: 'file-manager', label: 'File Manager', icon: 'https://minecraft.wiki/images/Lectern_with_Book_%28S%29.png?0e413' },
              { id: 'mods', label: 'Mods/Plugins', icon: 'https://minecraft.wiki/images/Enchanting_Table.gif?904a7' },
              { id: 'players', label: 'Players', icon: 'https://minecraft.wiki/images/Jack_o%27Lantern_%28S%29_BE2.png?e1981' },
              { id: 'backups', label: 'Backups', icon: 'https://minecraft.wiki/images/Ender_Chest_JE2_BE2.gif?90e80' },
              { id: 'settings', label: 'Settings', icon: 'https://minecraft.wiki/images/Invicon_Gear.gif?87d57' }
            ].map(tab => (
              <button
                key={tab.id}
                onClick={() => {
                  setActiveTab(tab.id as any);
                  window.history.replaceState(null, '', `#${tab.id}`);
                }}
                className={`pixel-btn ${activeTab === tab.id ? 'pixel-btn-blue' : 'pixel-btn-white'}`}
                style={{ 
                  padding: '8px 16px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  opacity: activeTab === tab.id ? 1 : 0.8,
                  fontSize: 11,
                  transform: activeTab === tab.id ? 'translateY(4px)' : 'none',
                  zIndex: activeTab === tab.id ? 10 : 1,
                  whiteSpace: 'nowrap',
                  flexShrink: 0,
                }}
              >
                {tab.icon && (
                  <img 
                    src={tab.icon} 
                    alt="" 
                    style={{ 
                      width: 16, 
                      height: 16, 
                      objectFit: 'contain',
                      imageRendering: 'pixelated'
                    }} 
                  />
                )}
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* TAB CONTENT */}
        <div style={{ width: 0, minWidth: '100%', flex: 1, minHeight: 0, overflow: 'hidden', display: activeTab === 'console' ? 'flex' : 'block', flexDirection: 'column' }}>
          {activeTab === 'overview' && <ServerOverview server={server} currentMetrics={displayMetrics} />}
          {activeTab === 'console' && <ServerConsole serverId={server.manifest.id} apiUrl={import.meta.env.VITE_API_URL || 'http://localhost:4000'} serverStatus={displayStatus} />}
          {activeTab === 'file-manager' && <ServerFileManager server={server} />}
          {activeTab === 'mods' && <ServerMods server={server} />}
          {activeTab === 'players' && <ServerPlayers server={server} currentMetrics={displayMetrics} />}
          {activeTab === 'backups' && <ServerBackups server={server} />}
          {activeTab === 'settings' && <ServerSettings server={server} />}
        </div>
      </div>
    </div>
  );
}
