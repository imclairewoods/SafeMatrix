import { DeployFunction } from "hardhat-deploy/types";
import { HardhatRuntimeEnvironment } from "hardhat/types";

const func: DeployFunction = async function (hre: HardhatRuntimeEnvironment) {
  const { deployer } = await hre.getNamedAccounts();
  const { deploy } = hre.deployments;

  const deployedSafeMatrixDocuments = await deploy("SafeMatrixDocuments", {
    from: deployer,
    log: true,
  });

  console.log(`SafeMatrixDocuments contract: `, deployedSafeMatrixDocuments.address);
};
export default func;
func.id = "deploy_safeMatrixDocuments"; // id required to prevent reexecution
func.tags = ["SafeMatrixDocuments"];
