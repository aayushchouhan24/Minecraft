'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Editor from '@monaco-editor/react';
import { api } from '../../lib/api';
import { File, Folder, FolderOpen, Save, RefreshCw, Trash2, ArrowLeft } from 'lucide-react';
import type { ServerInstance } from '@sherycraft/shared-types';

interface FileNode {
  name: string;
  isDirectory: boolean;
  size: number;
}

export default function ServerFileManager({ server, displayStatus }: { server: ServerInstance, displayStatus?: string }) {
  const [currentPath, setCurrentPath] = useState('/');
  const [files, setFiles] = useState<FileNode[]>([]);
  const [loadingList, setLoadingList] = useState(false);
  
  const [selectedFile, setSelectedFile] = useState<string | null>(null);
  const [fileContent, setFileContent] = useState('');
  const [loadingFile, setLoadingFile] = useState(false);
  const [savingFile, setSavingFile] = useState(false);
  const [error, setError] = useState('');

  const loadDirectory = useCallback(async (path: string) => {
    setLoadingList(true);
    setError('');
    try {
      const queryPath = path === '/' ? '' : path;
      const res: any = await api.get(`/api/servers/${server._id}/files/list?path=${encodeURIComponent(queryPath)}`);
      if (res.data.success) {
        setFiles(res.data.files || []);
        setCurrentPath(path);
      } else {
        setError(res.data.error || 'Failed to load directory');
      }
    } catch (err: any) {
      setError(err.response?.data?.error || err.message);
    } finally {
      setLoadingList(false);
    }
  }, [server._id]);

  const loadFile = async (filePath: string) => {
    setLoadingFile(true);
    setError('');
    try {
      const queryPath = filePath.replace(/^\/+/, '');
      const res: any = await api.get(`/api/servers/${server._id}/files/content?path=${encodeURIComponent(queryPath)}`);
      if (res.data.success) {
        setFileContent(res.data.content || '');
        setSelectedFile(filePath);
      } else {
        setError(res.data.error || 'Failed to load file');
      }
    } catch (err: any) {
      setError(err.response?.data?.error || err.message);
    } finally {
      setLoadingFile(false);
    }
  };

  const saveFile = async () => {
    if (!selectedFile) return;
    setSavingFile(true);
    setError('');
    try {
      const queryPath = selectedFile.replace(/^\/+/, '');
      const res: any = await api.put(`/api/servers/${server._id}/files/content`, {
        path: queryPath,
        content: fileContent,
      });
      if (!res.data.success) {
        setError(res.data.error || 'Failed to save file');
      }
    } catch (err: any) {
      setError(err.response?.data?.error || err.message);
    } finally {
      setSavingFile(false);
    }
  };

  const deleteFile = async (filePath: string) => {
    if (!confirm(`Are you sure you want to delete ${filePath}?`)) return;
    try {
      const queryPath = filePath.replace(/^\/+/, '');
      await api.delete(`/api/servers/${server._id}/files`, { data: { path: queryPath } });
      if (selectedFile === filePath) {
        setSelectedFile(null);
        setFileContent('');
      }
      await loadDirectory(currentPath);
    } catch (err: any) {
      setError(err.response?.data?.error || err.message);
    }
  };

  useEffect(() => {
    const isOnline = displayStatus === 'running' || displayStatus === 'online' || displayStatus === 'server_online';
    if (isOnline) {
      loadDirectory('/');
    }
  }, [displayStatus, server._id, loadDirectory]);

  const isOnline = displayStatus === 'running' || displayStatus === 'online' || displayStatus === 'server_online';
  if (!isOnline) {
    return (
      <div className="pixel-panel" style={{ padding: 40, textAlign: 'center' }}>
        <h3>Server must be running to access live files.</h3>
        <p style={{ color: 'var(--c-text-muted)', marginTop: 8 }}>Start the server to use the File Manager.</p>
      </div>
    );
  }

  const navigateUp = () => {
    if (currentPath === '/') return;
    const parts = currentPath.split('/').filter(Boolean);
    parts.pop();
    loadDirectory('/' + parts.join('/'));
  };

  const handleEntryClick = (file: FileNode) => {
    const fullPath = currentPath === '/' ? `/${file.name}` : `${currentPath}/${file.name}`;
    if (file.isDirectory) {
      loadDirectory(fullPath);
    } else {
      loadFile(fullPath);
    }
  };

  const getLanguage = (filename: string) => {
    if (filename.endsWith('.json')) return 'json';
    if (filename.endsWith('.yml') || filename.endsWith('.yaml')) return 'yaml';
    if (filename.endsWith('.toml')) return 'toml';
    if (filename.endsWith('.properties')) return 'ini';
    if (filename.endsWith('.log')) return 'plaintext';
    return 'plaintext';
  };

  return (
    <div style={{ display: 'grid', gridTemplateColumns: '250px 1fr', gap: 24, height: 'calc(100vh - 200px)', minHeight: 500 }}>
      {/* Sidebar: File Tree */}
      <div className="pixel-panel" style={{ display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
        <div style={{ padding: 16, borderBottom: '2px solid var(--c-border)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <h3 className="pixel-title" style={{ fontSize: 14 }}>Files</h3>
          <button onClick={() => loadDirectory(currentPath)} disabled={loadingList} className="pixel-btn pixel-btn-white" style={{ padding: '4px 8px' }}>
            <RefreshCw size={14} className={loadingList ? 'spin' : ''} />
          </button>
        </div>
        
        <div style={{ padding: '8px 16px', background: 'rgba(0,0,0,0.2)', fontSize: 12, fontFamily: 'var(--font-mono)', display: 'flex', alignItems: 'center', gap: 8 }}>
          {currentPath !== '/' && (
            <button onClick={navigateUp} style={{ background: 'none', border: 'none', color: 'var(--c-blue)', cursor: 'pointer', padding: 0 }}>
              <ArrowLeft size={14} />
            </button>
          )}
          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{currentPath}</span>
        </div>

        <div style={{ flex: 1, overflowY: 'auto', padding: 8 }}>
          {files.map(f => (
            <div 
              key={f.name} 
              style={{ 
                display: 'flex', 
                alignItems: 'center', 
                gap: 8, 
                padding: '6px 8px', 
                cursor: 'pointer',
                borderRadius: 4,
                background: selectedFile === (currentPath === '/' ? `/${f.name}` : `${currentPath}/${f.name}`) ? 'rgba(255,255,255,0.1)' : 'transparent',
              }}
              className="hover-bg"
            >
              <div onClick={() => handleEntryClick(f)} style={{ display: 'flex', alignItems: 'center', gap: 8, flex: 1, overflow: 'hidden' }}>
                {f.isDirectory ? <Folder size={14} color="var(--c-yellow)" /> : <File size={14} color="var(--c-text-muted)" />}
                <span style={{ fontSize: 13, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{f.name}</span>
              </div>
              {!f.isDirectory && (
                <button 
                  onClick={(e) => { e.stopPropagation(); deleteFile(currentPath === '/' ? `/${f.name}` : `${currentPath}/${f.name}`); }}
                  style={{ background: 'none', border: 'none', color: 'var(--c-red)', cursor: 'pointer', padding: 4 }}
                >
                  <Trash2 size={12} />
                </button>
              )}
            </div>
          ))}
          {files.length === 0 && !loadingList && (
            <div style={{ padding: 16, textAlign: 'center', color: 'var(--c-text-muted)', fontSize: 12 }}>Empty directory</div>
          )}
        </div>
      </div>

      {/* Main Area: Editor */}
      <div className="pixel-panel" style={{ display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
        {selectedFile ? (
          <>
            <div style={{ padding: 16, borderBottom: '2px solid var(--c-border)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <File size={16} />
                <span style={{ fontSize: 14, fontFamily: 'var(--font-mono)' }}>{selectedFile.split('/').pop()}</span>
                {savingFile && <span style={{ fontSize: 12, color: 'var(--c-yellow)' }}>Saving...</span>}
              </div>
              <button 
                onClick={saveFile} 
                disabled={savingFile || loadingFile} 
                className="pixel-btn pixel-btn-green"
                style={{ padding: '6px 12px', display: 'flex', alignItems: 'center', gap: 6 }}
              >
                <Save size={14} />
                Save
              </button>
            </div>
            {error && (
              <div style={{ padding: '8px 16px', background: 'var(--c-red)', color: 'white', fontSize: 12 }}>
                {error}
              </div>
            )}
            <div style={{ flex: 1, position: 'relative' }}>
              {loadingFile ? (
                <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(0,0,0,0.5)', zIndex: 10 }}>
                  Loading...
                </div>
              ) : null}
              <Editor
                height="100%"
                theme="vs-dark"
                path={selectedFile}
                language={getLanguage(selectedFile)}
                value={fileContent}
                onChange={(val) => setFileContent(val || '')}
                options={{
                  minimap: { enabled: false },
                  fontSize: 14,
                  wordWrap: 'on',
                  fontFamily: 'var(--font-mono)',
                  padding: { top: 16 },
                }}
              />
            </div>
          </>
        ) : (
          <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--c-text-muted)', flexDirection: 'column', gap: 16 }}>
            <FolderOpen size={48} opacity={0.5} />
            <p>Select a file to edit</p>
          </div>
        )}
      </div>

      <style>{`
        .hover-bg:hover {
          background: rgba(255,255,255,0.05) !important;
        }
        .spin {
          animation: spin 1s linear infinite;
        }
        @keyframes spin {
          100% { transform: rotate(360deg); }
        }
      `}</style>
    </div>
  );
}
