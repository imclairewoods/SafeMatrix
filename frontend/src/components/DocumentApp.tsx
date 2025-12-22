import { useState } from 'react';
import { AppHeader } from './AppHeader';
import { DocumentCreator } from './DocumentCreator';
import { DocumentList } from './DocumentList';
import { DocumentWorkspace } from './DocumentWorkspace';
import '../styles/DocumentApp.css';

export function DocumentApp() {
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  const handleCreated = (id: number) => {
    setSelectedId(id);
    setRefreshKey((key) => key + 1);
  };

  return (
    <div className="sm-page">
      <AppHeader />

      <main className="sm-grid">
        <div className="sm-card sm-stacked">
          <DocumentCreator onCreated={handleCreated} />
        </div>

        <div className="sm-card sm-stacked">
          <DocumentList selectedId={selectedId} onSelect={setSelectedId} refreshKey={refreshKey} />
        </div>

        <div className="sm-card sm-wide">
          <DocumentWorkspace documentId={selectedId} onUpdated={() => setRefreshKey((key) => key + 1)} />
        </div>
      </main>
    </div>
  );
}
