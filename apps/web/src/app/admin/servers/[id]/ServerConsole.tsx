'use client';

import { useEffect, useState, useRef } from 'react';
import { io, Socket } from 'socket.io-client';
import { Play, Square, RotateCcw } from 'lucide-react';

interface ServerConsoleProps {
  serverId: string;
  apiUrl: string;
  serverStatus?: string;
}

export default function ServerConsole({ serverId, apiUrl, serverStatus }: ServerConsoleProps) {
  const [logs, setLogs] = useState<string[]>([]);
  const [socket, setSocket] = useState<Socket | null>(null);
  const [command, setCommand] = useState('');
  const [agentConnected, setAgentConnected] = useState(false);
  const logsEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const token = localStorage.getItem('sc_access_token');
    // Connect to the backend WebSocket
    const newSocket = io(apiUrl, {
      path: '/socket.io/',
      transports: ['websocket'],
      auth: { token },
    });

    newSocket.on('connect', () => {
      setLogs(prev => [...prev, '[SYSTEM] Connected to console websocket.']);
      newSocket.emit('subscribe_console', { serverId });
    });

    newSocket.on('connect_error', (err) => {
      setLogs(prev => [...prev, `[SYSTEM] Connection error: ${err.message}`]);
    });

    newSocket.on('console_log', (data: { serverId: string, log: string }) => {
      if (data.serverId === serverId) {
        setLogs(prev => [...prev, data.log].slice(-1000)); // keep last 1000 lines
      }
    });

    newSocket.on('agent_status', (data: { connected: boolean }) => {
      setAgentConnected(data.connected);
      setLogs(prev => [...prev, `[SYSTEM] Minecraft Server Instance ${data.connected ? 'connected live' : 'disconnected'}.`].slice(-1000));
    });

    newSocket.on('disconnect', () => {
      setLogs(prev => [...prev, '[SYSTEM] Disconnected from console websocket.']);
    });

    setSocket(newSocket);

    return () => {
      newSocket.disconnect();
    };
  }, [serverId, apiUrl]);

  useEffect(() => {
    logsEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [logs]);

  function sendCommand(e: React.FormEvent) {
    e.preventDefault();
    if (!command.trim() || !socket) return;
    
    // Optimistic log
    setLogs(prev => [...prev, `> ${command}`]);
    socket.emit('send_command', { serverId, command });
    setCommand('');
  }

  return (
    <div className="pixel-panel" style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0, padding: 0, overflow: 'hidden' }}>
      <div style={{ padding: '12px 16px', background: 'var(--c-border)', color: 'var(--c-white)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <span style={{ fontWeight: 'bold' }}>Server Console</span>
        <div style={{ display: 'flex', gap: 16, alignItems: 'center' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, textTransform: 'uppercase', fontFamily: 'var(--font-pixel)' }}>
            <div style={{ width: 8, height: 8, borderRadius: '50%', background: agentConnected ? 'var(--c-green)' : 'var(--c-red)', boxShadow: `0 0 8px ${agentConnected ? 'var(--c-green)' : 'var(--c-red)'}` }}></div>
            {agentConnected ? 'Live Connection' : 'Agent Offline'}
          </div>
          <button className="pixel-btn" style={{ padding: '4px 8px', fontSize: 12,color:'#000' }} onClick={() => setLogs([])}>Clear</button>
        </div>
      </div>
      
      <div className="scroll-y-hidden" style={{ flex: 1, background: '#111', color: '#eee', padding: 16, fontFamily: 'monospace', fontSize: 13, display: 'flex', flexDirection: 'column', gap: 2 }}>
        {logs.map((log, i) => (
          <div key={i} style={{ wordBreak: 'break-word', whiteSpace: 'pre-wrap', lineHeight: '1.4' }}>{log}</div>
        ))}
        <div ref={logsEndRef} />
      </div>
      
      <form onSubmit={sendCommand} style={{ display: 'flex', borderTop: '4px solid var(--c-border)' }}>
        <input 
          type="text" 
          value={command}
          onChange={e => setCommand(e.target.value)}
          placeholder="Enter server command (e.g., help, list, say hello)"
          style={{ flex: 1, padding: '12px 16px', border: 'none', background: 'var(--c-white)', color: 'var(--c-text)', fontFamily: 'monospace', outline: 'none', fontSize: 14 }}
        />
        <button type="submit" className="pixel-btn" style={{ border: 'none', borderLeft: '4px solid var(--c-border)',color:'#000'  }}>Send</button>
      </form>
    </div>
  );
}
