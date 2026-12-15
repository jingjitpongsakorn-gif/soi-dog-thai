// Prints the deployer address and balance for the selected network. Never prints the key.
// npx hardhat run scripts/whoami.cjs --network kubTestnet
const { ethers, network } = require("hardhat");

async function main() {
  const signers = await ethers.getSigners();
  if (!signers.length) {
    console.log("No DEPLOYER_KEY found. Put DEPLOYER_KEY=0x... in .env at the project root.");
    process.exit(1);
  }
  const me = signers[0];
  const bal = await ethers.provider.getBalance(me.address);
  const { gasPrice } = await ethers.provider.getFeeData();
  console.log(`network  ${network.name} (chain ${(await ethers.provider.getNetwork()).chainId})`);
  console.log(`address  ${me.address}`);
  console.log(`balance  ${ethers.formatEther(bal)} KUB`);
  console.log(`gasPrice ${ethers.formatUnits(gasPrice ?? 0n, "gwei")} gwei`);
}

main().catch((e) => {
  console.error(e.message || e);
  process.exit(1);
});
