// KUB Mainnet compatibility check (from the Builder Hub privy-kub.md kit, section 5).
// Scans compiled bytecode for opcodes KUB Mainnet rejects, and checks the EIP-170 size limit.
// Usage: npx hardhat run scripts/kub-compat-check.cjs   (run after compiling)
const fs = require("fs");
const path = require("path");

const BANNED = {
  0x5f: "PUSH0",
  0x5c: "TLOAD",
  0x5d: "TSTORE",
  0x5e: "MCOPY",
  0x49: "BLOBHASH",
  0x4a: "BLOBBASEFEE",
  0x48: "BASEFEE",
};
const CONTRACTS = ["SoiToken", "SoiItems", "SoiGame"];

function scan(hex) {
  let b = Buffer.from(hex.replace(/^0x/, ""), "hex");
  if (b.length > 2) {
    // Cut the CBOR metadata tail so data bytes are not read as opcodes.
    const metaLen = b.readUInt16BE(b.length - 2);
    if (metaLen + 2 <= b.length) b = b.subarray(0, b.length - metaLen - 2);
  }
  const found = [];
  for (let i = 0; i < b.length; i++) {
    const op = b[i];
    if (BANNED[op]) found.push(`${BANNED[op]}@${i}`);
    if (op >= 0x60 && op <= 0x7f) i += op - 0x5f; // skip PUSH1..PUSH32 data
  }
  return found;
}

const artifactsRoot = path.join(__dirname, "..", "artifacts", "contracts");
let bad = false;
for (const name of CONTRACTS) {
  const file = path.join(artifactsRoot, `${name}.sol`, `${name}.json`);
  const a = JSON.parse(fs.readFileSync(file, "utf8"));
  const size = (a.deployedBytecode.length - 2) / 2;
  const banned = [...scan(a.deployedBytecode), ...scan(a.bytecode)];
  console.log(name, { size, eip170: size <= 24576, banned: banned.slice(0, 3) });
  if (size > 24576 || banned.length) bad = true;
}
console.log(bad ? "FAIL: incompatible with KUB Mainnet" : "OK: no banned opcodes, within EIP-170");
process.exit(bad ? 1 : 0);
