import React from 'react';
import type { ServerInstance } from '@sherycraft/shared-types';

export default function ServerFileManager({
  server,
}: {
  server: ServerInstance;
}) {
  return (
    <div className="pixel-panel">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16, flexWrap: 'wrap', gap: 12 }}>
        <h3 className="pixel-subtitle" style={{ fontSize: 16, margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
          <img src="https://minecraft.wiki/images/Lectern_with_Book_%28S%29.png?0e413" alt="" style={{ width: 20, height: 20, objectFit: 'contain', imageRendering: 'pixelated' }} />
          File Manager
        </h3>
        <button className="pixel-btn pixel-btn-blue" disabled style={{ padding: '4px 8px', fontSize: 10, flexShrink: 0 }}>+ Upload File (Coming Soon)</button>
      </div>
      
      <div style={{ background: 'var(--c-white)', border: '2px solid var(--c-border)', minHeight: 300, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <div style={{ textAlign: 'center', color: 'var(--c-text-muted)' }}>
          <div style={{ fontSize: 32, marginBottom: 8 }}>≡ƒÜº</div>
          <div style={{ fontWeight: 600 }}>File Manager API under construction</div>
          <div style={{ fontSize: 11, marginTop: 4 }}>Live EC2 file browsing will be available here soon.</div>
        </div>
      </div>
    </div>
  );
}
