
import { useLauncherStore } from './store/launcherStore';
import LoginScreen from './screens/LoginScreen';
import PacksScreen from './screens/PacksScreen';
import './index.css';

export default function App() {
  const { user } = useLauncherStore();

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100vh', paddingBottom: user ? 40 : 0 }}>
      <div className="titlebar">
        <div style={{ display: 'flex', alignItems: 'center', paddingLeft: 16, gap: 8, fontWeight: 700, fontSize: '0.85rem' }}>
          <span style={{ fontSize: '1.2rem', color: 'var(--c-blue)' }}>&#9686;</span>
          SHERYCRAFT LAUNCHER
        </div>
        <div className="window-controls">
          <button onClick={() => (window as any).electronAPI?.minimize()}>&#8211;</button>
          <button className="close" onClick={() => (window as any).electronAPI?.close()}>&#10005;</button>
        </div>
      </div>

      <div style={{ flex: 1, overflow: 'auto', position: 'relative' }}>
        {!user ? <LoginScreen /> : <PacksScreen />}
      </div>

      {user && (
        <div className="bottom-bar">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ opacity: 0.8 }}>&#10003;</span> AUTHENTICATED
          </div>
        </div>
      )}
    </div>
  );
}
