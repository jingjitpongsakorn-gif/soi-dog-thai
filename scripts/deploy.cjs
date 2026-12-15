// Deploy SoiToken + SoiItems + SoiGame and wire them together.
// Usage:
//   npx hardhat compile && npx hardhat run scripts/kub-compat-check.cjs
//   npx hardhat run scripts/deploy.cjs                        (in-process hardhat network, dry run)
//   DEPLOYER_KEY=... npx hardhat run scripts/deploy.cjs --network kubTestnet
//   DEPLOYER_KEY=... SIGNER_ADDRESS=0x... npx hardhat run scripts/deploy.cjs --network kubMainnet
// Env: SIGNER_ADDRESS (score signer, default address(0) = signatures skipped),
//      ITEMS_BASE_URI (ERC-1155 metadata, must contain {id}; changeable later via SoiItems.setURI).
// Every tx is legacy (type 0) with gasPrice read from the chain, as KUB requires.
const fs = require("fs");
const path = require("path");
const { ethers, network } = require("hardhat");

const MAINNET = 96n;
const MAINNET_USDT = "0x21CdC3706B8C7B1836Df0E533Dd884069521350B";
const MAINNET_ENTROPY = "0xa32236611eC11980B1F15760eB3432f7e25EFdC8";

async function legacyOverrides() {
  const { gasPrice } = await ethers.provider.getFeeData();
  if (gasPrice == null) throw new Error("provider returned no gasPrice");
  return { type: 0, gasPrice };
}

async function deploy(name, args = []) {
  const c = await ethers.deployContract(name, args, await legacyOverrides());
  const rc = await c.deploymentTransaction().wait();
  const address = await c.getAddress();
  console.log(`${name.padEnd(12)} ${address}  (block ${rc.blockNumber}, tx ${rc.hash})`);
  return { c, address, block: rc.blockNumber };
}

async function send(label, txPromise) {
  const rc = await (await txPromise).wait();
  console.log(`${label.padEnd(12)} tx ${rc.hash}`);
}

async function main() {
  const [deployer] = await ethers.getSigners();
  if (!deployer) throw new Error("no deployer account: set DEPLOYER_KEY");
  const { chainId } = await ethers.provider.getNetwork();
  const isMainnet = chainId === MAINNET;
  const signer = process.env.SIGNER_ADDRESS || ethers.ZeroAddress;
  const baseUri = process.env.ITEMS_BASE_URI || "https://soi-sunset.pages.dev/meta/{id}.json";
  if (!ethers.isAddress(signer)) throw new Error(`bad SIGNER_ADDRESS ${signer}`);

  console.log(`network ${network.name} (chain ${chainId}), deployer ${deployer.address}`);
  console.log(`balance ${ethers.formatEther(await ethers.provider.getBalance(deployer.address))} KUB`);
  console.log(`signer  ${signer}${signer === ethers.ZeroAddress ? " (signatures skipped)" : ""}`);

  let usdt = MAINNET_USDT;
  let entropy = MAINNET_ENTROPY;
  let firstBlock;
  const mocks = {};
  if (!isMainnet) {
    console.log("testnet/local: deploying MockUSDT + MockEntropy (NOT fair randomness; call MockEntropy.reveal/fulfill to settle digs)");
    const u = await deploy("MockUSDT");
    const e = await deploy("MockEntropy");
    usdt = mocks.MockUSDT = u.address;
    entropy = mocks.MockEntropy = e.address;
    firstBlock = u.block;
  }

  const token = await deploy("SoiToken");
  const items = await deploy("SoiItems", [baseUri]);
  const game = await deploy("SoiGame", [token.address, items.address, usdt, entropy, signer]);
  if (firstBlock === undefined) firstBlock = token.block;

  await send("token.setGame", token.c.setGame(game.address, await legacyOverrides()));
  await send("items.setGame", items.c.setGame(game.address, await legacyOverrides()));

  const out = {
    chainId: Number(chainId),
    network: network.name,
    deployer: deployer.address,
    deployBlock: firstBlock,
    SoiToken: token.address,
    SoiItems: items.address,
    SoiGame: game.address,
    USDT: usdt,
    Entropy: entropy,
    signer,
    itemsBaseUri: baseUri,
    mocks: isMainnet ? undefined : mocks,
    deployedAt: new Date().toISOString(),
  };
  const dir = path.join(__dirname, "..", "deployments");
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `${chainId}.json`);
  fs.writeFileSync(file, JSON.stringify(out, null, 2) + "\n");
  console.log(`wrote ${path.relative(process.cwd(), file)}`);
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
