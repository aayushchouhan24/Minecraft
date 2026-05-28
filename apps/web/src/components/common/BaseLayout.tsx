import { Outlet } from 'react-router-dom';
import Navbar from './Navbar';

export default function BaseLayout() {
  return (
    <div style={{ height: '100vh', display: 'flex', flexDirection: 'column', background: 'var(--c-sky)', overflow: 'hidden', position: 'relative' }}>
      
      {/* Pixel Clouds Background Globally */}
      <div style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, zIndex: 0, pointerEvents: 'none' }}>
        <div className="cloud" style={{ top: '10%', left: '5%', width: 120, height: 40 }} />
        <div className="cloud" style={{ top: '15%', left: '8%', width: 80, height: 30, marginTop: -20, marginLeft: 20 }} />
        <div className="cloud" style={{ top: '25%', right: '10%', width: 150, height: 50 }} />
        <div className="cloud" style={{ top: '30%', right: '15%', width: 100, height: 40, marginTop: -20, marginLeft: 20 }} />
      </div>

      {/* Content container must be relative and have z-index to sit above clouds */}
      <div style={{ position: 'relative', zIndex: 10, display: 'flex', flexDirection: 'column', height: '100%' }}>
        <Navbar />
        
        <main className="pixel-container" style={{ flex: 1, overflowY: 'auto', overflowX: 'hidden', paddingTop: 24, paddingBottom: 40, display: 'flex', flexDirection: 'column' }}>
          <Outlet />
        </main>
      </div>
    </div>
  );
}
