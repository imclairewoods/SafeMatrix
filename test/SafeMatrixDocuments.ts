import { HardhatEthersSigner } from "@nomicfoundation/hardhat-ethers/signers";
import { FhevmType } from "@fhevm/hardhat-plugin";
import { expect } from "chai";
import { ethers, fhevm } from "hardhat";
import { SafeMatrixDocuments, SafeMatrixDocuments__factory } from "../types";

type Signers = {
  owner: HardhatEthersSigner;
  editor: HardhatEthersSigner;
  outsider: HardhatEthersSigner;
};

async function deployFixture() {
  const factory = (await ethers.getContractFactory("SafeMatrixDocuments")) as SafeMatrixDocuments__factory;
  const contract = (await factory.deploy()) as SafeMatrixDocuments;
  const address = await contract.getAddress();

  return { contract, address };
}

describe("SafeMatrixDocuments", function () {
  let signers: Signers;
  let contract: SafeMatrixDocuments;
  let contractAddress: string;

  before(async function () {
    const availableSigners = await ethers.getSigners();
    signers = {
      owner: availableSigners[0],
      editor: availableSigners[1],
      outsider: availableSigners[2],
    };
  });

  beforeEach(async function () {
    if (!fhevm.isMock) {
      console.warn(`This hardhat test suite cannot run on Sepolia Testnet`);
      this.skip();
    }

    const deployed = await deployFixture();
    contract = deployed.contract;
    contractAddress = deployed.address;
  });

  async function encryptSecret(secret: number, author: HardhatEthersSigner) {
    return fhevm.createEncryptedInput(contractAddress, author.address).add64(secret).encrypt();
  }

  it("stores encrypted keys and metadata for a new document", async function () {
    const secret = 12345678;
    const encryptedSecret = await encryptSecret(secret, signers.owner);

    const tx = await contract
      .connect(signers.owner)
      .createDocument("Product plan", encryptedSecret.handles[0], encryptedSecret.inputProof);
    await tx.wait();

    const [name, cipherBody, encryptedKey, owner, createdAt, updatedAt] = await contract.getDocument(1);
    expect(name).to.eq("Product plan");
    expect(cipherBody).to.eq("");
    expect(owner).to.eq(signers.owner.address);
    expect(createdAt).to.be.greaterThan(0);
    expect(updatedAt).to.be.eq(createdAt);

    const clearKey = await fhevm.userDecryptEuint(FhevmType.euint64, encryptedKey, contractAddress, signers.owner);
    expect(clearKey).to.eq(secret);

    const total = await contract.totalDocuments();
    expect(total).to.eq(1);
  });

  it("allows editors to update content and rejects outsiders", async function () {
    const secret = 87654321;
    const encryptedSecret = await encryptSecret(secret, signers.owner);

    const createTx = await contract
      .connect(signers.owner)
      .createDocument("Specs", encryptedSecret.handles[0], encryptedSecret.inputProof);
    await createTx.wait();

    await expect(
      contract.connect(signers.outsider).updateDocument(1, "cipher-text"),
    ).to.be.revertedWithCustomError(contract, "NotAuthorized");

    const updateTx = await contract.connect(signers.owner).updateDocument(1, "cipher-updated");
    await updateTx.wait();

    const [, cipherBody] = await contract.getDocument(1);
    expect(cipherBody).to.eq("cipher-updated");
  });

  it("grants edit permission to another user and keeps the key decryptable for them", async function () {
    const secret = 22223333;
    const encryptedSecret = await encryptSecret(secret, signers.owner);

    const createTx = await contract
      .connect(signers.owner)
      .createDocument("Shared doc", encryptedSecret.handles[0], encryptedSecret.inputProof);
    await createTx.wait();

    const grantTx = await contract.connect(signers.owner).grantAccess(1, signers.editor.address);
    await grantTx.wait();

    const isOwnerEditor = await contract.isEditor(1, signers.owner.address);
    const isEditorEditor = await contract.isEditor(1, signers.editor.address);
    const isOutsiderEditor = await contract.isEditor(1, signers.outsider.address);

    expect(isOwnerEditor).to.eq(true);
    expect(isEditorEditor).to.eq(true);
    expect(isOutsiderEditor).to.eq(false);

    const [, , encryptedKey] = await contract.getDocument(1);
    const decryptedKeyByEditor = await fhevm.userDecryptEuint(
      FhevmType.euint64,
      encryptedKey,
      contractAddress,
      signers.editor,
    );
    expect(decryptedKeyByEditor).to.eq(secret);

    const updateTx = await contract.connect(signers.editor).updateDocument(1, "editor-cipher");
    await updateTx.wait();

    const [, cipherBody] = await contract.getDocument(1);
    expect(cipherBody).to.eq("editor-cipher");
  });
});
