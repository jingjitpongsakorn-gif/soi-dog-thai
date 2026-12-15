const { expect } = require("chai");
const { ethers } = require("hardhat");
const { time } = require("@nomicfoundation/hardhat-network-helpers");

const E = (n) => ethers.parseEther(String(n));
const DIG_FEE = E("0.01");
const coder = ethers.AbiCoder.defaultAbiCoder();

async function deployFixture({ withSigner = true } = {}) {
  const [owner, alice, bob, carol] = await ethers.getSigners();
  const scoreSigner = ethers.Wallet.createRandom();
  const usdt = await ethers.deployContract("MockUSDT");
  const entropy = await ethers.deployContract("MockEntropy");
  const token = await ethers.deployContract("SoiToken");
  const items = await ethers.deployContract("SoiItems", ["https://example.test/meta/{id}.json"]);
  const game = await ethers.deployContract("SoiGame", [
    await token.getAddress(),
    await items.getAddress(),
    await usdt.getAddress(),
    await entropy.getAddress(),
    withSigner ? scoreSigner.address : ethers.ZeroAddress,
  ]);
  await token.setGame(await game.getAddress());
  await items.setGame(await game.getAddress());
  return { owner, alice, bob, carol, scoreSigner, usdt, entropy, token, items, game };
}

// The exact digest SoiGame verifies. The Worker (W3) must reproduce this byte-for-byte.
async function signScore(signerWallet, game, player, { score, breed = 0, power = 0, nonce, kind }) {
  const { chainId } = await ethers.provider.getNetwork();
  const hash = ethers.keccak256(
    coder.encode(
      ["uint256", "address", "address", "uint256", "uint8", "uint8", "uint256", "uint8"],
      [chainId, await game.getAddress(), player, score, breed, power, nonce, kind]
    )
  );
  expect(hash).to.equal(await game.scoreHash(player, score, breed, power, nonce, kind));
  return signerWallet.signMessage(ethers.getBytes(hash));
}

// Mirror of EntropyLib.pick so tests can find an rng that lands in a given bucket.
function pick(r, salt, max) {
  const h = ethers.keccak256(
    coder.encode(["bytes32", "uint256", "uint256"], [ethers.encodeBytes32String("DurianEntropy.pick"), r, salt])
  );
  return BigInt(h) % BigInt(max);
}
function findRng(pred) {
  for (let r = 1n; r < 100000n; r++) if (pred(r)) return r;
  throw new Error("no rng found");
}

async function giveSoi(game, scoreSigner, player, amount) {
  // Mint SOI through the real path: claimRun 200 at a time.
  let nonce = 1000;
  let left = amount;
  while (left > 0n) {
    const sig = await signScore(scoreSigner, game, player.address, { score: 2000, nonce, kind: 0 });
    await game.connect(player).claimRun(2000, nonce, sig);
    left -= E(200);
    nonce++;
  }
}

describe("SoiGame", function () {
  describe("shop", function () {
    it("buy breed burns 300 SOI and mints the breed", async function () {
      const { game, token, items, alice, scoreSigner } = await deployFixture();
      await giveSoi(game, scoreSigner, alice, E(400));
      await expect(game.connect(alice).buyWithToken(1)).to.emit(game, "Bought").withArgs(alice.address, 1, E(300));
      expect(await token.balanceOf(alice.address)).to.equal(E(100));
      expect(await items.balanceOf(alice.address, 1)).to.equal(1n);
    });

    it("items cost 120 SOI; firedog and bones are not for sale", async function () {
      const { game, alice, scoreSigner, items } = await deployFixture();
      await giveSoi(game, scoreSigner, alice, E(200));
      await game.connect(alice).buyWithToken(11);
      expect(await items.balanceOf(alice.address, 11)).to.equal(1n);
      await expect(game.connect(alice).buyWithToken(3)).to.be.revertedWithCustomError(game, "NotForSale");
      await expect(game.connect(alice).buyWithToken(20)).to.be.revertedWithCustomError(game, "NotForSale");
    });

    it("buying without enough SOI reverts", async function () {
      const { game, token, alice } = await deployFixture();
      await expect(game.connect(alice).buyWithToken(1)).to.be.revertedWithCustomError(token, "ERC20InsufficientBalance");
    });

    it("setPrice is owner only", async function () {
      const { game, alice } = await deployFixture();
      await game.setPrice(3, E(999));
      expect(await game.prices(3)).to.equal(E(999));
      await expect(game.connect(alice).setPrice(3, 1)).to.be.revertedWithCustomError(game, "OwnableUnauthorizedAccount");
    });
  });

  describe("bones (USDT)", function () {
    it("buyBones pulls 1 USDT for 2 bones; owner withdraws", async function () {
      const { game, usdt, items, alice, owner } = await deployFixture();
      await usdt.mint(alice.address, 1_000_000n);
      await usdt.connect(alice).approve(await game.getAddress(), 0);
      await usdt.connect(alice).approve(await game.getAddress(), 1_000_000n);
      await expect(game.connect(alice).buyBones(2)).to.emit(game, "BonesBought").withArgs(alice.address, 2, 1_000_000n);
      expect(await items.balanceOf(alice.address, 20)).to.equal(2n);
      expect(await usdt.balanceOf(alice.address)).to.equal(0n);
      await game.withdrawUsdt(owner.address);
      expect(await usdt.balanceOf(owner.address)).to.equal(1_000_000n);
    });

    it("MockUSDT is Tether-like: non-zero to non-zero approve reverts", async function () {
      const { game, usdt, alice } = await deployFixture();
      await usdt.connect(alice).approve(await game.getAddress(), 5);
      await expect(usdt.connect(alice).approve(await game.getAddress(), 6)).to.be.revertedWith("reset allowance first");
    });

    it("buyBones(0) and buyBones without allowance revert", async function () {
      const { game, alice, usdt } = await deployFixture();
      await expect(game.connect(alice).buyBones(0)).to.be.revertedWithCustomError(game, "ZeroAmount");
      await usdt.mint(alice.address, 1_000_000n);
      await expect(game.connect(alice).buyBones(1)).to.be.reverted;
    });
  });

  describe("claimRun", function () {
    it("pays min(score/10, 200) SOI per run", async function () {
      const { game, token, alice, scoreSigner } = await deployFixture();
      let sig = await signScore(scoreSigner, game, alice.address, { score: 555, nonce: 1, kind: 0 });
      await expect(game.connect(alice).claimRun(555, 1, sig)).to.emit(game, "RunClaimed").withArgs(alice.address, 555, E(55));
      sig = await signScore(scoreSigner, game, alice.address, { score: 99999, nonce: 2, kind: 0 });
      await game.connect(alice).claimRun(99999, 2, sig);
      expect(await token.balanceOf(alice.address)).to.equal(E(255));
    });

    it("caps at 1000 SOI per day (last claim clamped, then reverts), resets next day", async function () {
      const { game, token, alice, scoreSigner } = await deployFixture();
      let sig = await signScore(scoreSigner, game, alice.address, { score: 500, nonce: 1, kind: 0 });
      await game.connect(alice).claimRun(500, 1, sig); // 50
      for (let n = 2; n <= 5; n++) {
        sig = await signScore(scoreSigner, game, alice.address, { score: 5000, nonce: n, kind: 0 });
        await game.connect(alice).claimRun(5000, n, sig); // 4 x 200 = 800 -> 850
      }
      sig = await signScore(scoreSigner, game, alice.address, { score: 5000, nonce: 6, kind: 0 });
      await expect(game.connect(alice).claimRun(5000, 6, sig)).to.emit(game, "RunClaimed").withArgs(alice.address, 5000, E(150));
      expect(await token.balanceOf(alice.address)).to.equal(E(1000));
      sig = await signScore(scoreSigner, game, alice.address, { score: 5000, nonce: 7, kind: 0 });
      await expect(game.connect(alice).claimRun(5000, 7, sig)).to.be.revertedWithCustomError(game, "DailyCapReached");

      await time.increase(24 * 3600);
      await game.connect(alice).claimRun(5000, 7, sig);
      expect(await token.balanceOf(alice.address)).to.equal(E(1200));
    });

    it("replayed nonce reverts", async function () {
      const { game, alice, scoreSigner } = await deployFixture();
      const sig = await signScore(scoreSigner, game, alice.address, { score: 100, nonce: 7, kind: 0 });
      await game.connect(alice).claimRun(100, 7, sig);
      await expect(game.connect(alice).claimRun(100, 7, sig)).to.be.revertedWithCustomError(game, "NonceUsed");
    });

    it("bad signature reverts (wrong signer, tampered score, other player's sig, garbage)", async function () {
      const { game, alice, bob, scoreSigner } = await deployFixture();
      const imposter = ethers.Wallet.createRandom();
      let sig = await signScore(imposter, game, alice.address, { score: 100, nonce: 1, kind: 0 });
      await expect(game.connect(alice).claimRun(100, 1, sig)).to.be.revertedWithCustomError(game, "BadSignature");
      sig = await signScore(scoreSigner, game, alice.address, { score: 100, nonce: 2, kind: 0 });
      await expect(game.connect(alice).claimRun(1000, 2, sig)).to.be.revertedWithCustomError(game, "BadSignature");
      await expect(game.connect(bob).claimRun(100, 2, sig)).to.be.revertedWithCustomError(game, "BadSignature");
      await expect(game.connect(alice).claimRun(100, 3, "0x1234")).to.be.revertedWithCustomError(game, "BadSignature");
      // a ranked-kind signature cannot be used as a run claim
      sig = await signScore(scoreSigner, game, alice.address, { score: 100, nonce: 4, kind: 1 });
      await expect(game.connect(alice).claimRun(100, 4, sig)).to.be.revertedWithCustomError(game, "BadSignature");
    });

    it("with signer == address(0) signatures are skipped (demo mode); setSigner is owner only", async function () {
      const { game, token, alice, scoreSigner } = await deployFixture({ withSigner: false });
      await game.connect(alice).claimRun(300, 1, "0x");
      expect(await token.balanceOf(alice.address)).to.equal(E(30));
      await expect(game.connect(alice).setSigner(alice.address)).to.be.revertedWithCustomError(game, "OwnableUnauthorizedAccount");
      await game.setSigner(scoreSigner.address);
      await expect(game.connect(alice).claimRun(300, 2, "0x")).to.be.revertedWithCustomError(game, "BadSignature");
    });
  });

  describe("ranked", function () {
    async function withBone(f, player) {
      await f.usdt.mint(player.address, 500_000n);
      await f.usdt.connect(player).approve(await f.game.getAddress(), 500_000n);
      await f.game.connect(player).buyBones(1);
    }

    it("enterRanked without a bone reverts", async function () {
      const { game, alice } = await deployFixture();
      await expect(game.connect(alice).enterRanked()).to.be.revertedWithCustomError(game, "NoBone");
    });

    it("enterRanked burns a bone; submitRanked emits RankedScore and clears the ticket", async function () {
      const f = await deployFixture();
      const { game, items, alice, scoreSigner } = f;
      await withBone(f, alice);
      await expect(game.connect(alice).enterRanked()).to.emit(game, "RankedEntered").withArgs(alice.address);
      expect(await items.balanceOf(alice.address, 20)).to.equal(0n);
      expect(await game.rankedTicket(alice.address)).to.equal(true);
      await expect(game.connect(alice).enterRanked()).to.be.revertedWithCustomError(game, "AlreadyHasTicket");

      const sig = await signScore(scoreSigner, game, alice.address, { score: 4321, breed: 0, power: 8, nonce: 9, kind: 1 });
      const day = BigInt(await time.latest() + 1) / 86400n;
      await expect(game.connect(alice).submitRanked(4321, 0, 8, 9, sig))
        .to.emit(game, "RankedScore")
        .withArgs(alice.address, 4321, 0, 8, day);
      expect(await game.rankedTicket(alice.address)).to.equal(false);
      await expect(game.connect(alice).submitRanked(4321, 0, 8, 10, sig)).to.be.revertedWithCustomError(game, "NoTicket");
    });

    it("submitRanked with power 9 reverts PowerTooHigh", async function () {
      const f = await deployFixture();
      await withBone(f, f.alice);
      await f.game.connect(f.alice).enterRanked();
      const sig = await signScore(f.scoreSigner, f.game, f.alice.address, { score: 1, power: 9, nonce: 1, kind: 1 });
      await expect(f.game.connect(f.alice).submitRanked(1, 0, 9, 1, sig)).to.be.revertedWithCustomError(f.game, "PowerTooHigh");
    });

    it("submitRanked without a ticket reverts", async function () {
      const { game, alice, scoreSigner } = await deployFixture();
      const sig = await signScore(scoreSigner, game, alice.address, { score: 1, nonce: 1, kind: 1 });
      await expect(game.connect(alice).submitRanked(1, 0, 0, 1, sig)).to.be.revertedWithCustomError(game, "NoTicket");
    });

    it("submitRanked with a breed the player does not own reverts", async function () {
      const f = await deployFixture();
      await withBone(f, f.alice);
      await f.game.connect(f.alice).enterRanked();
      const sig = await signScore(f.scoreSigner, f.game, f.alice.address, { score: 1, breed: 2, power: 3, nonce: 1, kind: 1 });
      await expect(f.game.connect(f.alice).submitRanked(1, 2, 3, 1, sig)).to.be.revertedWithCustomError(f.game, "BreedNotOwned");
    });

    it("nonces are shared between claimRun and submitRanked", async function () {
      const f = await deployFixture();
      const { game, alice, scoreSigner } = f;
      let sig = await signScore(scoreSigner, game, alice.address, { score: 10, nonce: 5, kind: 0 });
      await game.connect(alice).claimRun(10, 5, sig);
      await withBone(f, alice);
      await game.connect(alice).enterRanked();
      sig = await signScore(scoreSigner, game, alice.address, { score: 10, nonce: 5, kind: 1 });
      await expect(game.connect(alice).submitRanked(10, 0, 0, 5, sig)).to.be.revertedWithCustomError(game, "NonceUsed");
    });
  });

  describe("dig (Durian Entropy)", function () {
    async function digOnce(f, player, value = DIG_FEE) {
      const tx = await f.game.connect(player).dig({ value });
      const rc = await tx.wait();
      const ev = rc.logs.map((l) => { try { return f.game.interface.parseLog(l); } catch { return null; } })
        .find((e) => e && e.name === "DigRequested");
      return ev.args.id;
    }

    it("rng with pick < 10 mints breed 3 (firedog)", async function () {
      const f = await deployFixture();
      const rng = findRng((r) => pick(r, 0, 1000) === 5n);
      const id = await digOnce(f, f.alice);
      expect(await f.game.digger(id)).to.equal(f.alice.address);
      await expect(f.entropy.fulfill(id, rng)).to.emit(f.game, "DigResult").withArgs(id, f.alice.address, 0, 3, 1);
      expect(await f.items.balanceOf(f.alice.address, 3)).to.equal(1n);
      const res = await f.game.digResults(id);
      expect(res.done).to.equal(true);
      expect(res.kind).to.equal(0n);
    });

    it("rng in [10,70) mints a bone", async function () {
      const f = await deployFixture();
      const rng = findRng((r) => { const p = pick(r, 0, 1000); return p >= 10n && p < 70n; });
      const id = await digOnce(f, f.alice);
      await expect(f.entropy.fulfill(id, rng)).to.emit(f.game, "DigResult").withArgs(id, f.alice.address, 1, 20, 1);
      expect(await f.items.balanceOf(f.alice.address, 20)).to.equal(1n);
    });

    it("rng in [70,170) mints item 10 + pick(1,5)", async function () {
      const f = await deployFixture();
      const rng = findRng((r) => { const p = pick(r, 0, 1000); return p >= 70n && p < 170n; });
      const itemId = 10n + pick(rng, 1, 5);
      const id = await digOnce(f, f.alice);
      await expect(f.entropy.fulfill(id, rng)).to.emit(f.game, "DigResult").withArgs(id, f.alice.address, 2, itemId, 1);
      expect(await f.items.balanceOf(f.alice.address, itemId)).to.equal(1n);
    });

    it("otherwise pays 5 SOI", async function () {
      const f = await deployFixture();
      const rng = findRng((r) => pick(r, 0, 1000) >= 170n);
      const id = await digOnce(f, f.alice);
      await expect(f.entropy.fulfill(id, rng)).to.emit(f.game, "DigResult").withArgs(id, f.alice.address, 3, 0, E(5));
      expect(await f.token.balanceOf(f.alice.address)).to.equal(E(5));
    });

    it("a dig result cannot be delivered twice (callback then settle)", async function () {
      const f = await deployFixture();
      const rng = findRng((r) => pick(r, 0, 1000) === 5n);
      const id = await digOnce(f, f.alice);
      await f.entropy.fulfill(id, rng);
      await expect(f.entropy.fulfill(id, rng)).to.be.revertedWith("fulfilled");
      await expect(f.game.settle(id)).to.be.revertedWith("already delivered");
    });

    it("underpaid fee reverts; overpay is refunded", async function () {
      const f = await deployFixture();
      await expect(f.game.connect(f.alice).dig({ value: DIG_FEE - 1n })).to.be.revertedWithCustomError(f.game, "FeeTooLow");
      const before = await ethers.provider.getBalance(f.alice.address);
      const rc = await (await f.game.connect(f.alice).dig({ value: E(1) })).wait();
      const txr = await ethers.provider.getTransaction(rc.hash);
      const gasCost = rc.gasUsed * txr.gasPrice; // istanbul receipts carry no effectiveGasPrice
      const after = await ethers.provider.getBalance(f.alice.address);
      expect(before - after - gasCost).to.equal(DIG_FEE);
      expect(await ethers.provider.getBalance(await f.entropy.getAddress())).to.equal(DIG_FEE);
      expect(await ethers.provider.getBalance(await f.game.getAddress())).to.equal(0n);
    });

    it("only the entropy contract can deliver randomness", async function () {
      const f = await deployFixture();
      const id = await digOnce(f, f.alice);
      await expect(f.game.connect(f.alice).onRandomness(id, 1)).to.be.revertedWith("only entropy");
    });

    it("mock reveal path (SDK fallback) resolves the dig", async function () {
      const f = await deployFixture();
      const id = await digOnce(f, f.alice);
      await ethers.provider.send("hardhat_mine", ["0x2"]);
      await expect(f.entropy.reveal(id)).to.emit(f.game, "DigResult");
      expect((await f.game.digResults(id)).done).to.equal(true);
    });
  });

  describe("market", function () {
    async function setupSeller(f) {
      // seller gets 2 bones via dig-free path: buy bones with USDT
      await f.usdt.mint(f.alice.address, 1_000_000n);
      await f.usdt.connect(f.alice).approve(await f.game.getAddress(), 1_000_000n);
      await f.game.connect(f.alice).buyBones(2);
      await giveSoi(f.game, f.scoreSigner, f.bob, E(200));
    }

    it("list -> buy moves item and SOI with no approve", async function () {
      const f = await deployFixture();
      await setupSeller(f);
      await expect(f.game.connect(f.alice).list(20, 2, E(50)))
        .to.emit(f.game, "Listed").withArgs(1, f.alice.address, 20, 2, E(50));
      expect(await f.items.balanceOf(await f.game.getAddress(), 20)).to.equal(2n);
      const l = await f.game.listings(1);
      expect([l.seller, l.id, l.amount, l.price, l.active]).to.deep.equal([f.alice.address, 20n, 2n, E(50), true]);

      await expect(f.game.connect(f.bob).buyListing(1))
        .to.emit(f.game, "Sold").withArgs(1, f.bob.address, f.alice.address, 20, 2, E(50));
      expect(await f.items.balanceOf(f.bob.address, 20)).to.equal(2n);
      expect(await f.token.balanceOf(f.alice.address)).to.equal(E(50));
      expect(await f.token.balanceOf(f.bob.address)).to.equal(E(150));
      expect((await f.game.listings(1)).active).to.equal(false);
      await expect(f.game.connect(f.bob).buyListing(1)).to.be.revertedWithCustomError(f.game, "ListingInactive");
    });

    it("cancel returns the item; non-seller cancel reverts", async function () {
      const f = await deployFixture();
      await setupSeller(f);
      await f.game.connect(f.alice).list(20, 1, E(10));
      await expect(f.game.connect(f.bob).cancel(1)).to.be.revertedWithCustomError(f.game, "NotSeller");
      await expect(f.game.connect(f.alice).cancel(1)).to.emit(f.game, "Cancelled").withArgs(1, f.alice.address);
      expect(await f.items.balanceOf(f.alice.address, 20)).to.equal(2n);
      await expect(f.game.connect(f.alice).cancel(1)).to.be.revertedWithCustomError(f.game, "ListingInactive");
    });

    it("listing more than owned, or buying without SOI, reverts", async function () {
      const f = await deployFixture();
      await setupSeller(f);
      await expect(f.game.connect(f.alice).list(20, 3, E(1))).to.be.revertedWithCustomError(f.items, "ERC1155InsufficientBalance");
      await expect(f.game.connect(f.alice).list(20, 0, E(1))).to.be.revertedWithCustomError(f.game, "ZeroAmount");
      await f.game.connect(f.alice).list(20, 1, E(500));
      await expect(f.game.connect(f.bob).buyListing(1)).to.be.revertedWithCustomError(f.token, "ERC20InsufficientBalance");
    });
  });
});
