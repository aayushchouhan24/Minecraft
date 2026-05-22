import React, { useState } from 'react';
import { Package, Settings, LogOut } from 'lucide-react';
import { useLauncherStore } from './store/launcherStore';
import LoginScreen from './screens/LoginScreen';
import PacksScreen from './screens/PacksScreen';
import SettingsScreen from './screens/SettingsScreen';
import './index.css';

type Tab = 'packs' | 'settings';

function Titlebar() {
  return (
    <div className="titlebar">
      <div className="titlebar-title">SHERYCRAFT LAUNCHER</div>
      <div className="titlebar-actions">
        <button className="titlebar-btn titlebar-btn-close" title="Close" />
        <button className="titlebar-btn titlebar-btn-min" title="Minimize" />
        <button className="titlebar-btn titlebar-btn-max" title="Maximize" />
      </div>
    </div>
  );
}

function MainApp() {
  const { user, logout } = useLauncherStore();
  const [tab, setTab] = useState<Tab>('packs');

  function handleLogout() {
    logout();
  }

  return (
    <div className="launcher-screen">
      {/* Sidebar */}
      <div className="launcher-sidebar">
        <div className="sidebar-user">
          <div style={{ fontSize: 20, marginBottom: 8 }}>👤</div>
          <div className="sidebar-username">{user?.username}</div>
          <div className="sidebar-role">
            {user?.permissions.includes('admin') ? '⚡ Admin' : user?.permissions.includes('vip') ? '⭐ VIP' : '🎮 Player'}
          </div>
        </div>

        <button
          className={`sidebar-nav-item ${tab === 'packs' ? 'active' : ''}`}
          onClick={() => setTab('packs')}
        >
          <Package size={14} />
          Packs
        </button>
        <button
          className={`sidebar-nav-item ${tab === 'settings' ? 'active' : ''}`}
          onClick={() => setTab('settings')}
        >
          <Settings size={14} />
          Settings
        </button>

        <div className="sidebar-footer">
          <button className="sidebar-nav-item" onClick={handleLogout} style={{ width: '100%' }}>
            <LogOut size={14} />
            Sign Out
          </button>
        </div>
      </div>

      {/* Main content */}
      {tab === 'packs' && <PacksScreen />}
      {tab === 'settings' && <SettingsScreen />}
    </div>
  );
}

export default function App() {
  const { isLoggedIn } = useLauncherStore();

  return (
    <div className="app">
      <Titlebar />
      <div className="content">
        {isLoggedIn ? <MainApp /> : <LoginScreen />}
      </div>
    </div>
  );
}
