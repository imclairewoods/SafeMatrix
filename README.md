# SafeMatrix

SafeMatrix is a privacy-first document workspace built on the Zama FHEVM. It anchors encrypted document keys and
ciphertext bodies on-chain so teams can create, share, and update documents without exposing plaintext to the chain.

## Overview

SafeMatrix solves a common problem in on-chain collaboration: how to keep sensitive document content private while still
benefiting from blockchain auditability and shared access controls. The solution combines Fully Homomorphic Encryption
(FHE) for per-document secrets with client-side AES-GCM encryption for document bodies.

Key ideas:
- A per-document 8-digit secret (A) is generated locally and encrypted with Zama FHE before being stored on-chain.
- The document body is encrypted locally with AES-GCM derived from A, then stored as ciphertext on-chain.
- Owners can grant other addresses the right to decrypt A and submit updates.

## Problems Solved

- On-chain documents typically expose content or rely on centralized storage.
- Access control is hard to enforce without revealing data.
- Collaborative updates often require sharing plaintext keys through insecure channels.

SafeMatrix keeps plaintext off-chain, uses FHE to control key access, and still provides immutable, auditable updates.

## Advantages

- End-to-end confidentiality: plaintext never touches the chain.
- Shared editing with fine-grained access control via FHE allow lists.
- Immutable audit trail of creation and updates (timestamps and body hashes).
- Simple operational model: one document, one secret, deterministic client-side encryption.
- No mock data: the app operates on real on-chain state.

## How It Works (End-to-End Flow)

1) Create a document
   - The client generates a random 8-digit secret A locally.
   - A is encrypted with Zama FHE using the relayer SDK.
   - The contract stores:
     - name
     - encryptedKey (FHE ciphertext)
     - cipherBody (empty string initially)
     - owner, timestamps

2) Decrypt the secret
   - The client reads the encryptedKey from the contract.
   - The Zama relayer decrypts it for an authorized user (EIP-712 flow).
   - The secret A stays in memory on the client.

3) Encrypt and save the body
   - The body is encrypted with AES-GCM using SHA-256(A) as the key material.
   - The ciphertext is written on-chain with updateDocument.

4) Share access
   - The owner calls grantAccess to allow another address.
   - The contract authorizes FHE decryption for that editor.
   - Editors can decrypt A and submit updates.

## Core Features

- Create encrypted documents with on-chain metadata.
- Decrypt document secrets only for authorized editors.
- Encrypt and store document bodies on-chain.
- Grant edit and decryption access to other addresses.
- View document lists, owners, and last update times.

## Architecture

1) Smart contract (SafeMatrixDocuments)
   - Stores encrypted keys and ciphertext bodies.
   - Enforces ownership and editor permissions.
   - Emits events for audit and UI updates.

2) Relayer-backed encryption (Zama FHEVM)
   - Encrypts the 8-digit secret (A) before it reaches the chain.
   - Decrypts A for authorized users via the relayer SDK.

3) Frontend dApp (React + Vite)
   - Generates A locally.
   - Encrypts/decrypts document bodies locally with Web Crypto.
   - Reads contract data via viem and writes via ethers.

## Technology Stack

- Smart contracts: Solidity 0.8.24, Hardhat, hardhat-deploy
- Confidential compute: Zama FHEVM, @fhevm/solidity, @zama-fhe/relayer-sdk
- Frontend: React, Vite, RainbowKit, wagmi, viem (read), ethers (write)
- Crypto: Web Crypto API (AES-GCM + SHA-256)
- Tooling: TypeScript, ESLint
- Styling: plain CSS (no Tailwind)

## Repository Structure

```
SafeMatrix/
├── contracts/                 # Solidity smart contracts
├── deploy/                    # Hardhat deploy scripts
├── deployments/               # Deployment artifacts (ABI, addresses)
├── tasks/                     # Hardhat tasks for document ops
├── test/                      # Contract tests
├── frontend/                  # React + Vite dApp
└── docs/                      # Zama relayer and FHE notes
```

## Smart Contract Details

Contract: `SafeMatrixDocuments`

Stored per document:
- owner
- name
- cipherBody (encrypted string)
- encryptedKey (FHE ciphertext of A)
- sharedWith (editors list)
- createdAt, updatedAt

Access control:
- Only the owner can grant access.
- Only editors can update the document.
- FHE allow lists control who can decrypt A.

Key methods:
- `createDocument(name, encryptedKey, proof)` -> documentId
- `updateDocument(documentId, cipherBody)`
- `grantAccess(documentId, editor)`
- `getDocument(documentId)` -> name, cipherBody, encryptedKey, owner, createdAt, updatedAt
- `getEditors(documentId)` -> editor addresses
- `isEditor(documentId, address)` -> bool
- `listDocuments()` -> ids, names, owners, updatedAt
- `totalDocuments()` -> count

Events:
- `DocumentCreated`
- `DocumentUpdated` (includes body hash)
- `AccessGranted`

## Frontend Details

Encryption model:
- Secret A is generated locally and encrypted with Zama FHE (no plaintext on-chain).
- Document bodies are encrypted locally with AES-GCM using SHA-256(A).
- The ciphertext payload format is `base64(iv):base64(cipher)`.

Data access:
- Reads: viem (wagmi hooks).
- Writes: ethers (Contract + signer).

Configuration:
- Update `frontend/src/config/contracts.ts` with:
  - `CONTRACT_ADDRESS` after deployment.
  - `CONTRACT_ABI` copied from `deployments/sepolia/SafeMatrixDocuments.json`.
- Frontend configuration uses code constants, not environment variables.

## Local Development

Prerequisites:
- Node.js 20+
- npm

Install dependencies:
```bash
npm install
cd frontend
npm install
```

Compile and test contracts:
```bash
npm run compile
npm run test
```

Optional: run Hardhat node for local contract testing (frontend still targets Sepolia):
```bash
npx hardhat node
```

## Deployment

1) Create `.env` in the repo root with a private key (no mnemonic):
```
PRIVATE_KEY=<sepolia_private_key_without_0x>
INFURA_API_KEY=<infura_project_id>
ETHERSCAN_API_KEY=<optional_for_verification>
```

2) Deploy:
```bash
npx hardhat deploy --network sepolia
```

3) Update frontend config:
- Copy ABI from `deployments/sepolia/SafeMatrixDocuments.json`
- Paste into `frontend/src/config/contracts.ts`
- Set `CONTRACT_ADDRESS` to the deployed address

## Frontend Usage

Run the dApp:
```bash
cd frontend
npm run dev
```

User flow:
1) Connect wallet (Sepolia).
2) Create a document and save the generated secret A.
3) Decrypt A via the relayer and edit the document.
4) Share access by adding editor addresses.

## Hardhat Tasks (CLI)

- Get deployed address:
  `npx hardhat task:address --network sepolia`
- List documents:
  `npx hardhat task:list-docs --network sepolia`
- Create document:
  `npx hardhat task:create-doc --name "Specs" --secret 12345678 --network sepolia`
- Update document:
  `npx hardhat task:update-doc --id 1 --body "<ciphertext>" --network sepolia`
- Grant access:
  `npx hardhat task:grant-access --id 1 --editor 0x... --network sepolia`
- Decrypt key:
  `npx hardhat task:decrypt-key --id 1 --network sepolia`

## Security and Privacy Notes

- The chain never receives plaintext, only encrypted key material and ciphertext bodies.
- If the secret A is lost, the document body cannot be decrypted.
- Anyone can read ciphertext on-chain; only authorized editors can decrypt A.
- Large document bodies incur on-chain storage costs; consider size constraints.
- Wallet signatures authorize decryption requests via EIP-712.

## Limitations and Non-Goals

- This project does not store plaintext or use mock data.
- Frontend configuration avoids local storage and environment variables.
- The dApp targets Sepolia; local networks are for contract testing only.

## Future Roadmap

- Document version history with diff snapshots.
- Key rotation and re-encryption workflows.
- Richer sharing controls (revocation, expiration, roles).
- File attachments and off-chain encrypted blobs with on-chain integrity proofs.
- Indexing service for faster search and filtering.
- UI polish for editor lists, activity feeds, and notifications.

## Documentation

- Zama FHE notes: `docs/zama_llm.md`
- Zama relayer flow: `docs/zama_doc_relayer.md`

## License

BSD-3-Clause-Clear. See `LICENSE`.
