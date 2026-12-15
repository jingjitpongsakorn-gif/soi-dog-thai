// Testnet only: mint MockUSDT to a player and send them a little tKUB for gas.
// PLAYER=0x... USDT=100 KUB=0.3 npx hardhat run scripts/fund-player.cjs --network kubTestnet
const fs = require("fs");
const path = require("path");
const { ethers, network } = require("hardhat");

async function main() {
  const player = process.env.PLAYER;
  if (!player || !ethers.isAddress(player)) throw new Error("set PLAYER=0x...");
  const { chainId } = await ethers.provider.getNetwork();
  if (chainId === 96n) throw new Error("refusing to run on KUB mainnet");
  const dep = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "deployments", `${chainId}.json`), "utf8"));
  const [me] = await ethers.getSigners();
  const { gasPrice } = await ethers.provider.getFeeData();
  const tx = { type: 0, gasPrice };

  const usdt = await ethers.getContractAt(["function mint(address,uint256)"], dep.USDT, me);
  const amount = ethers.parseUnits(process.env.USDT || "100", 6);
  const r1 = await (await usdt.mint(player, amount, tx)).wait();
  console.log(`minted ${process.env.USDT || "100"} test USDT -> ${player}  tx ${r1.hash}`);

  const kub = process.env.KUB;
  if (kub && Number(kub) > 0) {
    const r2 = await (await me.sendTransaction({ to: player, value: ethers.parseEther(kub), ...tx })).wait();
    console.log(`sent ${kub} tKUB -> ${player}  tx ${r2.hash}`);
  }
  console.log(`network ${network.name}`);
}

main().catch((e) => {
  console.error(e.message || e);
  process.exit(1);
});
