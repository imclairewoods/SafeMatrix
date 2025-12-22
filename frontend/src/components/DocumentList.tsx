import { useEffect, useMemo, useState } from 'react';
import { useAccount, usePublicClient, useReadContract } from 'wagmi';
import { CONTRACT_ABI, CONTRACT_ADDRESS } from '../config/contracts';
import { formatAddress } from '../utils/crypto';
import '../styles/DocumentApp.css';

type DocumentListProps = {
  selectedId: number | null;
  onSelect: (id: number) => void;
  refreshKey: number;
};

type DocumentRow = {
  id: number;
  name: string;
  owner: string;
  updatedAt: number;
};

const ZERO_ADDRESS = '0x0000000000000000000000000000000000000000';

export function DocumentList({ selectedId, onSelect, refreshKey }: DocumentListProps) {
  const { address } = useAccount();
  const publicClient = usePublicClient();
  const [accessMap, setAccessMap] = useState<Record<number, boolean>>({});

  const contractAddress = CONTRACT_ADDRESS as `0x${string}`;

  const { data, refetch, isLoading } = useReadContract({
    address: contractAddress,
    abi: CONTRACT_ABI,
    functionName: 'listDocuments',
    query: {
      enabled: CONTRACT_ADDRESS !== ZERO_ADDRESS,
    },
  });

  useEffect(() => {
    refetch();
  }, [refreshKey, refetch]);

  const documents: DocumentRow[] = useMemo(() => {
    if (!data) return [];
    const ids = (data[0] as bigint[]).map((item) => Number(item));
    const names = data[1] as string[];
    const owners = data[2] as string[];
    const updates = (data[3] as bigint[]).map((item) => Number(item));
    return ids.map((id, index) => ({
      id,
      name: names[index] || `Document ${id}`,
      owner: owners[index],
      updatedAt: updates[index],
    }));
  }, [data]);

  useEffect(() => {
    let cancelled = false;
    const checkEditors = async () => {
      if (!documents.length || !address || !publicClient || CONTRACT_ADDRESS === ZERO_ADDRESS) {
        setAccessMap({});
        return;
      }

      const results = await Promise.all(
        documents.map((doc) =>
          publicClient.readContract({
            address: contractAddress,
            abi: CONTRACT_ABI,
            functionName: 'isEditor',
            args: [BigInt(doc.id), address],
          }),
        ),
      );

      if (!cancelled) {
        const nextMap: Record<number, boolean> = {};
        documents.forEach((doc, index) => {
          nextMap[doc.id] = Boolean(results[index]);
        });
        setAccessMap(nextMap);
      }
    };

    checkEditors();
    return () => {
      cancelled = true;
    };
  }, [address, documents, publicClient, contractAddress]);

  return (
    <section className="sm-section">
      <div className="sm-section-header">
        <div>
          <p className="sm-eyebrow">Step 2</p>
          <h2 className="sm-section-title">Documents on-chain</h2>
          <p className="sm-muted">Pick a document to decrypt its secret A and edit its encrypted body.</p>
        </div>
        <button className="sm-ghost" type="button" onClick={() => refetch()} disabled={isLoading}>
          Refresh
        </button>
      </div>

      {CONTRACT_ADDRESS === ZERO_ADDRESS && (
        <div className="sm-callout">
          <p className="sm-eyebrow">Contract address missing</p>
          <p className="sm-muted">Deploy to Sepolia and update the address in frontend/src/config/contracts.ts.</p>
        </div>
      )}

      {isLoading && <p className="sm-muted">Loading documents...</p>}

      {!isLoading && documents.length === 0 && (
        <p className="sm-muted">No documents yet. Create one to mint the first encrypted entry.</p>
      )}

      <div className="sm-list">
        {documents.map((doc) => {
          const isOwner = address?.toLowerCase() === doc.owner.toLowerCase();
          const canEdit = accessMap[doc.id];
          const badge = isOwner ? 'Owner' : canEdit ? 'Editor' : 'Read only';
          return (
            <button
              key={doc.id}
              className={`sm-list-item ${selectedId === doc.id ? 'active' : ''}`}
              onClick={() => onSelect(doc.id)}
            >
              <div>
                <p className="sm-strong">{doc.name}</p>
                <p className="sm-muted">
                  #{doc.id} • {badge} • {formatAddress(doc.owner)}
                </p>
              </div>
              <span className="sm-pill">{badge}</span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
