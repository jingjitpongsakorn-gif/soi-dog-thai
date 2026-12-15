// Hardhat 2 config (CommonJS because package.json is "type": "module").
// KUB Mainnet rejects PUSH0 / MCOPY / TSTORE / BASEFEE, so compile with evmVersion "istanbul".
require("dotenv").config(); // DEPLOYER_KEY / SIGNER_ADDRESS from .env (gitignored)
require("@nomicfoundation/hardhat-toolbox");

const accounts = process.env.DEPLOYER_KEY ? [process.env.DEPLOYER_KEY] : []; // env only, never commit

/** @type import('hardhat/config').HardhatUserConfig */
module.exports = {
  solidity: {
    version: "0.8.24",
    settings: {
      optimizer: { enabled: true, runs: 200 },
      evmVersion: "istanbul",
    },
  },
  networks: {
    hardhat: {
      hardfork: "istanbul", // local tests reject PUSH0 like mainnet does
      chains: { 96: { hardforkHistory: { merge: 0 } } },
    },
    kubMainnet: { url: "https://rpc.bitkubchain.io", chainId: 96, accounts },
    kubTestnet: { url: "https://rpc-testnet.bitkubchain.io", chainId: 25925, accounts },
  },
  etherscan: {
    apiKey: { kubMainnet: "no-api-key", kubTestnet: "no-api-key" },
    customChains: [
      { network: "kubMainnet", chainId: 96,
        urls: { apiURL: "https://www.kubscan.com/api", browserURL: "https://www.kubscan.com" } },
      { network: "kubTestnet", chainId: 25925,
        urls: { apiURL: "https://testnet.kubscan.com/api", browserURL: "https://testnet.kubscan.com" } },
    ],
  },
  paths: { sources: "./contracts", tests: "./test" },
};
