import { useEffect, useMemo, useState } from 'react';
import { useAccount } from 'wagmi';
import { Contract } from 'ethers';
import { useZamaInstance } from '../hooks/useZamaInstance';
import { useEthersSigner } from '../hooks/useEthersSigner';
import { CONTRACT_ABI, CONTRACT_ADDRESS } from '../config/contracts';
import '../styles/DocumentApp.css';

type DocumentCreatorProps = {
  onCreated?: (id: number) => void;
};

const ZERO_ADDRESS = '0x0000000000000000000000000000000000000000';

function randomSecret() {
  return Math.floor(10000000 + Math.random() * 90000000);
}

export function DocumentCreator({ onCreated }: DocumentCreatorProps) {
  const { address, isConnected } = useAccount();
  const signerPromise = useEthersSigner();
  const { instance, isLoading: zamaLoading, error: zamaError } = useZamaInstance();

  const [secret, setSecret] = useState<number>(randomSecret());
  const [name, setName] = useState('');
  const [status, setStatus] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [lastSecret, setLastSecret] = useState<string | null>(null);
  const [txHash, setTxHash] = useState<string | null>(null);

  useEffect(() => {
    if (!isConnected) {
      setLastSecret(null);
      setTxHash(null);
    }
  }, [isConnected]);

  const isContractReady = useMemo(() => CONTRACT_ADDRESS !== ZERO_ADDRESS, []);

  const handleCreate = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!isContractReady) {
      setStatus('Deploy the contract to Sepolia and update CONTRACT_ADDRESS.');
      return;
    }

    if (!address || !instance || !signerPromise) {
      setStatus('Connect your wallet and wait for the encryption service to load.');
      return;
    }

    if (!name.trim()) {
      setStatus('Give the document a name.');
      return;
    }

    try {
      setIsSubmitting(true);
      setStatus('Encrypting your 8 digit secret with Zama...');
      const input = instance.createEncryptedInput(CONTRACT_ADDRESS, address);
      input.add64(secret);
      const encrypted = await input.encrypt();

      setStatus('Sending createDocument transaction...');
      const signer = await signerPromise;
      if (!signer) {
        throw new Error('Signer not available');
      }
      const contract = new Contract(CONTRACT_ADDRESS, CONTRACT_ABI, signer);
      const tx = await contract.createDocument(name.trim(), encrypted.handles[0], encrypted.inputProof);
      setTxHash(tx.hash);
      const receipt = await tx.wait();

      setStatus('Confirming document id...');
      const totalDocuments = await contract.totalDocuments();

      setLastSecret(secret.toString());
      setStatus('Document sealed. Save the secret below before navigating away.');
      setSecret(randomSecret());
      setName('');
      if (receipt?.status === 1) {
        onCreated?.(Number(totalDocuments));
      }
    } catch (error) {
      console.error(error);
      setStatus(error instanceof Error ? error.message : 'Failed to create the document');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <section className="sm-section">
      <div className="sm-section-header">
        <div>
          <p className="sm-eyebrow">Step 1</p>
          <h2 className="sm-section-title">Create a document</h2>
          <p className="sm-muted">
            Generate an 8 digit secret locally, encrypt it with Zama, and anchor the document shell on-chain.
          </p>
        </div>
        <button className="sm-ghost" type="button" onClick={() => setSecret(randomSecret())} disabled={isSubmitting}>
          Refresh secret
        </button>
      </div>

      <form className="sm-form" onSubmit={handleCreate}>
        <label className="sm-label">Document name</label>
        <input
          className="sm-input"
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder="Quarterly plan, draft, agreement..."
        />

        <label className="sm-label">Secret A (8 digits, keep it safe)</label>
        <div className="sm-secret-row">
          <div className="sm-secret">{secret}</div>
          <button
            type="button"
            className="sm-ghost"
            onClick={() => navigator.clipboard.writeText(secret.toString())}
            disabled={!secret}
          >
            Copy
          </button>
        </div>

        <button
          type="submit"
          className="sm-primary"
          disabled={isSubmitting || zamaLoading || !isConnected || !isContractReady}
        >
          {zamaLoading ? 'Booting Zama relayer...' : isSubmitting ? 'Creating...' : 'Create document'}
        </button>
      </form>

      {status && <p className="sm-status">{status}</p>}
      {zamaError && <p className="sm-error">{zamaError}</p>}

      {lastSecret && (
        <div className="sm-callout">
          <div>
            <p className="sm-eyebrow">Save this secret</p>
            <p className="sm-strong">A = {lastSecret}</p>
            <p className="sm-muted">
              You need this number to decrypt and re-encrypt the document body. Share it only with trusted editors.
            </p>
            {txHash && (
              <p className="sm-muted">
                Tx: <code className="sm-code">{txHash}</code>
              </p>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
