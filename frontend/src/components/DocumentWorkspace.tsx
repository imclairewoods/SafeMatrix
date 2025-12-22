import { useEffect, useMemo, useState } from 'react';
import { Contract } from 'ethers';
import { useAccount, useReadContract } from 'wagmi';
import { CONTRACT_ABI, CONTRACT_ADDRESS } from '../config/contracts';
import { useEthersSigner } from '../hooks/useEthersSigner';
import { useZamaInstance } from '../hooks/useZamaInstance';
import { decryptBody, encryptBody, formatAddress } from '../utils/crypto';
import '../styles/DocumentApp.css';

type DocumentWorkspaceProps = {
  documentId: number | null;
  onUpdated?: () => void;
};

const ZERO_ADDRESS = '0x0000000000000000000000000000000000000000';

export function DocumentWorkspace({ documentId, onUpdated }: DocumentWorkspaceProps) {
  const { address } = useAccount();
  const signerPromise = useEthersSigner();
  const { instance, isLoading: zamaLoading } = useZamaInstance();

  const [secretInput, setSecretInput] = useState('');
  const [editorBody, setEditorBody] = useState('');
  const [decryptedBody, setDecryptedBody] = useState('');
  const [status, setStatus] = useState('');
  const [shareAddress, setShareAddress] = useState('');
  const [isDecrypting, setIsDecrypting] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isGranting, setIsGranting] = useState(false);

  const contractAddress = CONTRACT_ADDRESS as `0x${string}`;

  useEffect(() => {
    setSecretInput('');
    setEditorBody('');
    setDecryptedBody('');
    setStatus('');
    setShareAddress('');
  }, [documentId]);

  const { data: documentData, refetch: refetchDoc } = useReadContract({
    address: contractAddress,
    abi: CONTRACT_ABI,
    functionName: 'getDocument',
    args: documentId ? [BigInt(documentId)] : undefined,
    query: {
      enabled: Boolean(documentId) && CONTRACT_ADDRESS !== ZERO_ADDRESS,
    },
  });

  const { data: editorsData, refetch: refetchEditors } = useReadContract({
    address: contractAddress,
    abi: CONTRACT_ABI,
    functionName: 'getEditors',
    args: documentId ? [BigInt(documentId)] : undefined,
    query: {
      enabled: Boolean(documentId) && CONTRACT_ADDRESS !== ZERO_ADDRESS,
    },
  });

  const { data: editorAccess } = useReadContract({
    address: contractAddress,
    abi: CONTRACT_ABI,
    functionName: 'isEditor',
    args: documentId && address ? [BigInt(documentId), address] : undefined,
    query: {
      enabled: Boolean(documentId && address) && CONTRACT_ADDRESS !== ZERO_ADDRESS,
    },
  });

  const isEditor = Boolean(editorAccess);
  const editorList = (editorsData as string[]) || [];

  const docMeta = useMemo(() => {
    if (!documentData) return null;
    return {
      name: documentData[0] as string,
      cipherBody: documentData[1] as string,
      encryptedKey: documentData[2] as string,
      owner: documentData[3] as string,
      createdAt: Number(documentData[4]),
      updatedAt: Number(documentData[5]),
    };
  }, [documentData]);

  const decryptSecret = async () => {
    if (!docMeta?.encryptedKey || !address || !instance || !signerPromise) {
      setStatus('Missing signer or encryption instance.');
      return;
    }

    try {
      setIsDecrypting(true);
      setStatus('Requesting decryption from Zama relayer...');
      const keypair = instance.generateKeypair();
      const handleContractPairs = [
        {
          handle: docMeta.encryptedKey,
          contractAddress: CONTRACT_ADDRESS,
        },
      ];
      const startTimeStamp = Math.floor(Date.now() / 1000).toString();
      const durationDays = '10';
      const eip712 = instance.createEIP712(keypair.publicKey, [CONTRACT_ADDRESS], startTimeStamp, durationDays);

      const signer = await signerPromise;
      if (!signer) {
        throw new Error('Signer not available');
      }

      const signature = await signer.signTypedData(
        eip712.domain,
        { UserDecryptRequestVerification: eip712.types.UserDecryptRequestVerification },
        eip712.message,
      );

      const result = await instance.userDecrypt(
        handleContractPairs,
        keypair.privateKey,
        keypair.publicKey,
        signature.replace('0x', ''),
        [CONTRACT_ADDRESS],
        address,
        startTimeStamp,
        durationDays,
      );

      const clearSecret = result[docMeta.encryptedKey] || '';
      setSecretInput(clearSecret.toString());
      setStatus('Secret decrypted locally. Keep it safe.');
    } catch (error) {
      console.error(error);
      setStatus(error instanceof Error ? error.message : 'Failed to decrypt the secret');
    } finally {
      setIsDecrypting(false);
    }
  };

  const decryptBodyLocally = async () => {
    if (!secretInput || !docMeta?.cipherBody) {
      setStatus('Provide the secret and ensure an encrypted body is present.');
      return;
    }

    try {
      setStatus('Decrypting body locally...');
      const plain = await decryptBody(secretInput, docMeta.cipherBody);
      setDecryptedBody(plain);
      setStatus('Decrypted with your secret.');
    } catch (error) {
      console.error(error);
      setStatus('Failed to decrypt with the provided secret.');
    }
  };

  const saveBody = async () => {
    if (!documentId || !secretInput) {
      setStatus('Secret is required to encrypt the body.');
      return;
    }
    if (!editorBody.trim()) {
      setStatus('Write something to save.');
      return;
    }
    if (!isEditor) {
      setStatus('You need edit permissions from the owner.');
      return;
    }

    try {
      setIsSaving(true);
      setStatus('Encrypting body with AES-GCM derived from A...');
      const cipher = await encryptBody(secretInput, editorBody);

      const signer = await signerPromise;
      if (!signer) {
        throw new Error('Signer not available');
      }
      const contract = new Contract(CONTRACT_ADDRESS, CONTRACT_ABI, signer);
      const tx = await contract.updateDocument(BigInt(documentId), cipher);
      await tx.wait();

      setStatus('Encrypted body saved on-chain.');
      setDecryptedBody(editorBody);
      onUpdated?.();
      refetchDoc();
    } catch (error) {
      console.error(error);
      setStatus(error instanceof Error ? error.message : 'Failed to save the document');
    } finally {
      setIsSaving(false);
    }
  };

  const grantAccess = async () => {
    if (!documentId || !shareAddress || shareAddress.length !== 42) {
      setStatus('Enter a valid address to share.');
      return;
    }
    try {
      setIsGranting(true);
      setStatus('Granting decrypt permission...');
      const signer = await signerPromise;
      if (!signer) {
        throw new Error('Signer not available');
      }
      const contract = new Contract(CONTRACT_ADDRESS, CONTRACT_ABI, signer);
      const tx = await contract.grantAccess(BigInt(documentId), shareAddress);
      await tx.wait();
      setStatus('Editor added. They can decrypt A and submit updates.');
      setShareAddress('');
      refetchEditors();
    } catch (error) {
      console.error(error);
      setStatus(error instanceof Error ? error.message : 'Failed to grant access');
    } finally {
      setIsGranting(false);
    }
  };

  if (CONTRACT_ADDRESS === ZERO_ADDRESS) {
    return (
      <section className="sm-section">
        <h2 className="sm-section-title">Workspace</h2>
        <p className="sm-muted">Deploy the SafeMatrixDocuments contract to Sepolia and update the address to start.</p>
      </section>
    );
  }

  if (!documentId) {
    return (
      <section className="sm-section">
        <h2 className="sm-section-title">Workspace</h2>
        <p className="sm-muted">Select a document to decrypt its secret, view editors, and update the body.</p>
      </section>
    );
  }

  if (!docMeta) {
    return (
      <section className="sm-section">
        <h2 className="sm-section-title">Workspace</h2>
        <p className="sm-muted">Loading document #{documentId}...</p>
      </section>
    );
  }

  return (
    <section className="sm-section">
      <div className="sm-section-header">
        <div>
          <p className="sm-eyebrow">Step 3</p>
          <h2 className="sm-section-title">{docMeta.name}</h2>
          <p className="sm-muted">
            Owner {formatAddress(docMeta.owner)} • Updated {docMeta.updatedAt ? new Date(docMeta.updatedAt * 1000).toLocaleString() : 'n/a'}
          </p>
        </div>
        <span className={`sm-pill ${isEditor ? 'ok' : 'warn'}`}>{isEditor ? 'Editor' : 'View only'}</span>
      </div>

      <div className="sm-grid-two">
        <div className="sm-block">
          <p className="sm-label">Encrypted secret (handle)</p>
          <code className="sm-code">{docMeta.encryptedKey}</code>
          <div className="sm-row">
            <button className="sm-secondary" type="button" onClick={decryptSecret} disabled={isDecrypting || zamaLoading}>
              {isDecrypting || zamaLoading ? 'Decrypting...' : 'Decrypt secret A'}
            </button>
            <input
              className="sm-input"
              placeholder="Paste secret A or decrypt it"
              value={secretInput}
              onChange={(event) => setSecretInput(event.target.value)}
            />
          </div>
        </div>

        <div className="sm-block">
          <p className="sm-label">Editors</p>
          <div className="sm-chips">
            {editorList.map((editor) => (
              <span key={editor} className="sm-chip">
                {formatAddress(editor)}
              </span>
            ))}
            {editorList.length === 0 && <span className="sm-muted">Only the owner can edit.</span>}
          </div>
          <div className="sm-row">
            <input
              className="sm-input"
              placeholder="0x editor address"
              value={shareAddress}
              onChange={(event) => setShareAddress(event.target.value)}
            />
            <button className="sm-secondary" type="button" onClick={grantAccess} disabled={isGranting}>
              {isGranting ? 'Granting...' : 'Share access'}
            </button>
          </div>
        </div>
      </div>

      <div className="sm-block">
        <p className="sm-label">Encrypted body on-chain</p>
        {docMeta.cipherBody ? (
          <code className="sm-code">{docMeta.cipherBody.slice(0, 90)}{docMeta.cipherBody.length > 90 ? '…' : ''}</code>
        ) : (
          <p className="sm-muted">No body yet. Save a draft below.</p>
        )}
        <button className="sm-ghost" type="button" onClick={decryptBodyLocally} disabled={!secretInput || !docMeta.cipherBody}>
          Decrypt body with secret A
        </button>
        {decryptedBody && (
          <div className="sm-preview">
            <p className="sm-label">Decrypted preview</p>
            <p className="sm-muted">{decryptedBody}</p>
          </div>
        )}
      </div>

      <div className="sm-block">
        <p className="sm-label">Edit body (will be encrypted client-side)</p>
        <textarea
          className="sm-textarea"
          placeholder="Write plaintext here. It will be encrypted with AES-GCM keyed by secret A before leaving your device."
          value={editorBody}
          onChange={(event) => setEditorBody(event.target.value)}
          rows={6}
        />
        <button className="sm-primary" type="button" onClick={saveBody} disabled={isSaving || zamaLoading || !isEditor}>
          {isSaving ? 'Saving...' : 'Encrypt & Save'}
        </button>
      </div>

      {status && <p className="sm-status">{status}</p>}
    </section>
  );
}
