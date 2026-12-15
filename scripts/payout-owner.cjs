// Owner housekeeping on the deployed network: withdraw SoiGame's USDT and send spare KUB to TO.
// TO=0x... KUB=0.30 npx hardhat run scripts/payout-owner.cjs --network kubMainnet
const fs = require("fs");
const path = require("path");
const { ethers } = require("hardhat");
async function main() {
  const to = process.env.TO;
  if (!to || !ethers.isAddress(to)) throw new Error("set TO=0x...");
  const { chainId } = await ethers.provider.getNetwork();
  const dep = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "deployments", `${chainId}.json`), "utf8"));
  const [me] = await ethers.getSigners();
  const { gasPrice } = await ethers.provider.getFeeData();
  const tx = { type: 0, gasPrice };
  const game = await ethers.getContractAt(["function withdrawUsdt(address)"], dep.SoiGame, me);
  const r1 = await (await game.withdrawUsdt(to, tx)).wait();
  console.log(`withdrawUsdt -> ${to}  tx ${r1.hash}`);
  if (process.env.KUB) {
    const r2 = await (await me.sendTransaction({ to, value: ethers.parseEther(process.env.KUB), ...tx })).wait();
    console.log(`sent ${process.env.KUB} KUB -> ${to}  tx ${r2.hash}`);
  }
  console.log(`deployer left ${ethers.formatEther(await ethers.provider.getBalance(me.address))} KUB`);
}
main().catch((e) => { console.error(e.shortMessage || e.message || e); process.exit(1); });
