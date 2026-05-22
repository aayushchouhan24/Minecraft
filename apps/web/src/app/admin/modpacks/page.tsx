'use client';

export default function ModpacksPage() {
  return (
    <>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 }}>
        <div>
          <h2 className="pixel-title" style={{ fontSize: 24, marginBottom: 8, textShadow: '2px 2px 0px rgba(0,0,0,0.2)' }}>Modpacks</h2>
          <div style={{ color: 'var(--c-text-muted)', fontWeight: 600 }}>Manage client Modpacks and Server sync</div>
        </div>
        <button className="pixel-btn pixel-btn-blue">
          + New Modpack
        </button>
      </div>

      <div className="pixel-panel" style={{ padding: 40, textAlign: 'center' }}>
        <div style={{ fontSize: 40, marginBottom: 16 }}>📦</div>
        <h3 className="pixel-subtitle">No modpacks found</h3>
        <p style={{ color: 'var(--c-text-muted)', marginTop: 8 }}>The Modpack Distribution API will sync clients when you create one.</p>
      </div>
    </>
  );
}
