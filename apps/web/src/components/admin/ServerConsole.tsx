'use client';

import { useEffect, useState, useRef } from 'react';

interface ServerConsoleProps {
  serverId: string;
  apiUrl: string;
  serverStatus?: string;
}

export default function ServerConsole({ serverId, apiUrl }: ServerConsoleProps) {
  const [logs, setLogs] = useState<string[]>([]);
  const [command, setCommand] = useState('');
  const [agentConnected, setAgentConnected] = useState(false);
  const logsEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const token = localStorage.getItem('sc_access_token');
    if (!token) return;
    
    setLogs(['[SYSTEM] Connecting to console stream...']);
    const es = new EventSource(`${apiUrl}/api/servers/${serverId}/stream?token=${token}`);

    es.onopen = () => {
      setLogs(prev => [...prev, '[SYSTEM] Connected to console stream.']);
    };

    es.onerror = () => {
      setLogs(prev => [...prev, '[SYSTEM] Connection error. Retrying...'].slice(-1000));
    };

    es.onmessage = (e) => {
      try {
        const data = JSON.parse(e.data);
        if (data.type === 'logs') {
          setLogs(prev => [...prev, ...data.lines].slice(-1000));
        } else if (data.type === 'live_status') {
          if (typeof data.payload?.agentConnected === 'boolean') {
            setAgentConnected(data.payload.agentConnected);
            setLogs(prev => [...prev, `[SYSTEM] Agent ${data.payload.agentConnected ? 'connected' : 'disconnected'}.`].slice(-1000));
          }
        }
      } catch {
        // Ignore parse errors
      }
    };

    return () => {
      es.close();
      setLogs(prev => [...prev, '[SYSTEM] Disconnected from console stream.']);
    };
  }, [serverId, apiUrl]);

  useEffect(() => {
    logsEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [logs]);

  async function sendCommand(e: React.FormEvent) {
    e.preventDefault();
    if (!command.trim()) return;
    
    setLogs(prev => [...prev, `> ${command}`].slice(-1000));
    const currentCommand = command;
    setCommand('');
    
    try {
      const token = localStorage.getItem('sc_access_token');
      await fetch(`${apiUrl}/api/servers/${serverId}/command`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ command: currentCommand })
      });
    } catch (err) {
      setLogs(prev => [...prev, `[SYSTEM] Failed to send command: ${err}`].slice(-1000));
    }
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
        {logs.map((log, i) => {
          // Clean ANSI escape sequences and leftover bracket color codes (like [32m, [m)
          const cleanLog = log
            .replace(/[\u001b\u009b][[()#;?]*(?:[0-9]{1,4}(?:;[0-9]{0,4})*)?[0-9A-ORZcf-nqry=><]/g, '')
            .replace(/\[\d+m/g, '')
            .replace(/\[m/g, '');
          return (
            <div key={i} style={{ wordBreak: 'break-word', whiteSpace: 'pre-wrap', lineHeight: '1.4' }}>
              {cleanLog}
            </div>
          );
        })}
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
