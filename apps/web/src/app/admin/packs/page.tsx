'use client';

import { useEffect, useState } from 'react';
import { Package, Plus, Star } from 'lucide-react';
import { api } from '../lib/api';
import type { Pack } from '@sherycraft/shared-types';

export default function PacksPage() {
  const [packs, setPacks] = useState<Pack[]>([]);
  const [loading, setLoading] = useState(true);

  async function fetchPacks() {
    try {
      const res = await api.get<Pack[]>('/api/packs');
      setPacks(res.data);
    } catch (e) { console.error(e); }
    finally { setLoading(false); }
  }

  useEffect(() => { void fetchPacks(); }, []);

  async function toggleFeatured(id: string, featured: boolean) {
    try {
      await api.put(`/api/packs/${id}`, { featured: !featured });
      await fetchPacks();
    } catch (e) { console.error(e); }
  }

  return (
    <div className="sc-page">
      <div className="sc-page-header">
        <div>
          <div className="sc-page-title">Modpacks</div>
          <div className="sc-page-sub">Manage modpack bundles available to players</div>
        </div>
        <button className="sc-btn sc-btn-primary" disabled title="Upload coming soon">
          <Plus size={14} /> Upload Pack
        </button>
      </div>

      {loading ? (
        <div className="sc-empty"><p>Loading…</p></div>
      ) : packs.length === 0 ? (
        <div className="sc-empty">
          <Package size={40} style={{ margin: '0 auto 12px', opacity: 0.3 }} />
          <h3>No modpacks yet</h3>
          <p>Upload your first modpack bundle to get started</p>
        </div>
      ) : (
        <div className="sc-table-wrap">
          <table className="sc-table">
            <thead>
              <tr>
                <th>Pack</th><th>MC Version</th><th>Loader</th><th>Players</th><th>Version</th><th>Featured</th><th>Download</th>
              </tr>
            </thead>
            <tbody>
              {packs.map(pack => (
                <tr key={pack._id}>
                  <td>
                    <div style={{ fontWeight: 600 }}>{pack.manifest.name}</div>
                    <div className="sc-text-muted" style={{ fontSize: 12 }}>{pack.manifest.description?.slice(0, 60)}</div>
                  </td>
                  <td className="sc-mono">{pack.manifest.minecraft}</td>
                  <td style={{ textTransform: 'capitalize' }}>{pack.manifest.loader}</td>
                  <td>{pack.playerCount}</td>
                  <td className="sc-mono">v{pack.manifest.version}</td>
                  <td>
                    <button
                      className={`sc-btn sc-btn-sm ${pack.featured ? 'sc-btn-primary' : 'sc-btn-secondary'}`}
                      onClick={() => void toggleFeatured(pack._id, pack.featured)}
                      title={pack.featured ? 'Remove from featured' : 'Mark as featured'}
                    >
                      <Star size={11} />
                      {pack.featured ? 'Featured' : 'Feature'}
                    </button>
                  </td>
                  <td>
                    <a href={pack.downloadUrl} target="_blank" rel="noreferrer" className="sc-btn sc-btn-secondary sc-btn-sm">
                      Download
                    </a>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
