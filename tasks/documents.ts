import { FhevmType } from "@fhevm/hardhat-plugin";
import { task } from "hardhat/config";
import type { TaskArguments } from "hardhat/types";

async function getDeployment(hre: any, address?: string) {
  if (address) {
    return { address };
  }
  return hre.deployments.get("SafeMatrixDocuments");
}

task("task:address", "Prints the SafeMatrixDocuments address").setAction(async function (_taskArguments: TaskArguments, hre) {
  const deployment = await hre.deployments.get("SafeMatrixDocuments");
  console.log("SafeMatrixDocuments address is " + deployment.address);
});

task("task:list-docs", "Lists all documents stored in the SafeMatrixDocuments contract").setAction(
  async function (_taskArguments: TaskArguments, hre) {
    const { ethers } = hre;
    const deployment = await hre.deployments.get("SafeMatrixDocuments");
    const contract = await ethers.getContractAt("SafeMatrixDocuments", deployment.address);
    const [ids, names, owners, updatedAt] = await contract.listDocuments();

    console.log("Documents:");
    ids.forEach((id: bigint, index: number) => {
      const humanId = Number(id);
      const owner = owners[index];
      const name = names[index];
      const lastUpdate = Number(updatedAt[index]);
      console.log(`- #${humanId} ${name} owner=${owner} updatedAt=${lastUpdate}`);
    });
  },
);

task("task:create-doc", "Creates a new document with an encrypted 8 digit secret")
  .addParam("name", "Document name")
  .addParam("secret", "Clear secret A (8 digit number)")
  .addOptionalParam("address", "Override SafeMatrixDocuments address")
  .setAction(async function (taskArguments: TaskArguments, hre) {
    const { ethers, fhevm } = hre;
    const secret = parseInt(taskArguments.secret, 10);

    if (!Number.isInteger(secret)) {
      throw new Error("Secret must be an integer");
    }

    await fhevm.initializeCLIApi();

    const deployment = await getDeployment(hre, taskArguments.address);
    const signer = (await ethers.getSigners())[0];
    const contract = await ethers.getContractAt("SafeMatrixDocuments", deployment.address);

    const encryptedInput = await fhevm.createEncryptedInput(deployment.address, signer.address).add64(secret).encrypt();

    const tx = await contract
      .connect(signer)
      .createDocument(taskArguments.name, encryptedInput.handles[0], encryptedInput.inputProof);
    console.log(`Wait for tx ${tx.hash}...`);
    await tx.wait();
    console.log("Document created");
  });

task("task:update-doc", "Updates an existing document body")
  .addParam("id", "Document id")
  .addParam("body", "Encrypted document body to store on chain")
  .addOptionalParam("address", "Override SafeMatrixDocuments address")
  .setAction(async function (taskArguments: TaskArguments, hre) {
    const { ethers } = hre;
    const documentId = parseInt(taskArguments.id, 10);

    if (!Number.isInteger(documentId)) {
      throw new Error("Invalid arguments");
    }

    const deployment = await getDeployment(hre, taskArguments.address);
    const signer = (await ethers.getSigners())[0];
    const contract = await ethers.getContractAt("SafeMatrixDocuments", deployment.address);

    const tx = await contract.connect(signer).updateDocument(documentId, taskArguments.body);
    console.log(`Wait for tx ${tx.hash}...`);
    await tx.wait();
    console.log(`Document ${documentId} updated`);
  });

task("task:grant-access", "Grants edit + decryption permissions to another account")
  .addParam("id", "Document id")
  .addParam("editor", "Editor address")
  .addOptionalParam("address", "Override SafeMatrixDocuments address")
  .setAction(async function (taskArguments: TaskArguments, hre) {
    const { ethers } = hre;
    const documentId = parseInt(taskArguments.id, 10);
    const deployment = await getDeployment(hre, taskArguments.address);
    const signer = (await ethers.getSigners())[0];
    const contract = await ethers.getContractAt("SafeMatrixDocuments", deployment.address);

    const tx = await contract.connect(signer).grantAccess(documentId, taskArguments.editor);
    console.log(`Wait for tx ${tx.hash}...`);
    await tx.wait();
    console.log(`Granted access to ${taskArguments.editor} for doc ${documentId}`);
  });

task("task:decrypt-key", "Decrypts the stored encrypted key for a document")
  .addParam("id", "Document id")
  .addOptionalParam("address", "Override SafeMatrixDocuments address")
  .setAction(async function (taskArguments: TaskArguments, hre) {
    const { ethers, fhevm } = hre;
    await fhevm.initializeCLIApi();

    const deployment = await getDeployment(hre, taskArguments.address);
    const signer = (await ethers.getSigners())[0];
    const contract = await ethers.getContractAt("SafeMatrixDocuments", deployment.address);

    const [, , encryptedKey] = await contract.getDocument(parseInt(taskArguments.id, 10));
    const clearKey = await fhevm.userDecryptEuint(
      FhevmType.euint64,
      encryptedKey,
      deployment.address,
      signer,
    );
    console.log(`Decrypted key for doc ${taskArguments.id}: ${clearKey}`);
  });
