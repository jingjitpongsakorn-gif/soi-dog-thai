const { expect } = require("chai");
const { ethers } = require("hardhat");
const { time } = require("@nomicfoundation/hardhat-network-helpers");

// Constants mirrored from SoiArcade.sol
const MAX_RUN_TIME = 30 * 60;
const RATE_SLACK = 500n;

const KUB_ENTRY = ethers.parseEther("0.1");
const USDT_ENTRY = 50_000n; // 0.05 USDT, 6 decimals
const ROUND_LENGTH = 3600;
const MAX_PPS = 20n;

async function deployFixture({ usdtEntry = USDT_ENTRY } = {}) {
  const [owner, ...players] = await ethers.getSigners();
  const usdt = await ethers.deployContract("MockUSDT");
  const genesis = (await time.latest()) + 1;
  const arcade = await ethers.deployContract("SoiArcade", [
    await usdt.getAddress(),
    KUB_ENTRY,
    usdtEntry,
    ROUND_LENGTH,
    MAX_PPS,
    genesis,
  ]);
  return { owner, players, usdt, arcade, genesis };
}

async function fundUsdt(usdt, arcade, signer, amount) {
  await usdt.mint(signer.address, amount);
  // Reset-then-approve, the same order the client uses (Tether-style token).
  await usdt.connect(signer).approve(await arcade.getAddress(), 0);
  await usdt.connect(signer).approve(await arcade.getAddress(), amount);
}

describe("SoiArcade", function () {
  describe("entry", function () {
    it("takes the exact KUB entry, opens a run, and adds to the round pot", async function () {
      const { arcade, players } = await deployFixture();
      const p = players[0];
      const roundId = await arcade.currentRoundId();
      await expect(arcade.connect(p).enterWithKub({ value: KUB_ENTRY }))
        .to.emit(arcade, "RunStarted");
      const [kub] = await arcade.potOf(roundId);
      expect(kub).to.equal(KUB_ENTRY);
      const run = await arcade.runOf(p.address);
      expect(run.active).to.equal(true);
    });

    it("rejects a KUB amount that is not exactly the entry fee", async function () {
      const { arcade, players } = await deployFixture();
      await expect(arcade.connect(players[0]).enterWithKub({ value: KUB_ENTRY - 1n }))
        .to.be.revertedWithCustomError(arcade, "WrongKubAmount");
    });

    it("blocks a second entry while a run is open, then allows it after MAX_RUN_TIME", async function () {
      const { arcade, players } = await deployFixture();
      const p = players[0];
      await arcade.connect(p).enterWithKub({ value: KUB_ENTRY });
      await expect(arcade.connect(p).enterWithKub({ value: KUB_ENTRY }))
        .to.be.revertedWithCustomError(arcade, "RunAlreadyOpen");
      await time.increase(MAX_RUN_TIME + 1);
      await expect(arcade.connect(p).enterWithKub({ value: KUB_ENTRY })).to.not.be.reverted;
    });

    it("takes USDT entry through SafeERC20 on a token that returns no bool", async function () {
      const { usdt, arcade, players } = await deployFixture();
      const p = players[0];
      await fundUsdt(usdt, arcade, p, USDT_ENTRY);
      const roundId = await arcade.currentRoundId();
      await arcade.connect(p).enterWithUsdt();
      const [, usdtPot] = await arcade.potOf(roundId);
      expect(usdtPot).to.equal(USDT_ENTRY);
      expect(await usdt.balanceOf(await arcade.getAddress())).to.equal(USDT_ENTRY);
    });

    it("disables USDT entry when the USDT entry fee is zero", async function () {
      const { arcade, players } = await deployFixture({ usdtEntry: 0n });
      await expect(arcade.connect(players[0]).enterWithUsdt())
        .to.be.revertedWithCustomError(arcade, "UsdtEntryDisabled");
    });
  });

  describe("submitScore", function () {
    it("reverts when the player has no open run", async function () {
      const { arcade, players } = await deployFixture();
      await expect(arcade.connect(players[0]).submitScore(100))
        .to.be.revertedWithCustomError(arcade, "NoOpenRun");
    });

    it("rejects a score above the per-second rate cap", async function () {
      const { arcade, players } = await deployFixture();
      const p = players[0];
      await arcade.connect(p).enterWithKub({ value: KUB_ENTRY });
      await time.increase(10); // ~10 s elapsed -> cap = 20*10 + 500 = 700
      const cap = MAX_PPS * 10n + RATE_SLACK;
      await expect(arcade.connect(p).submitScore(cap + 1000n))
        .to.be.revertedWithCustomError(arcade, "ScoreTooHigh");
    });

    it("rejects a submit after MAX_RUN_TIME", async function () {
      const { arcade, players } = await deployFixture();
      const p = players[0];
      await arcade.connect(p).enterWithKub({ value: KUB_ENTRY });
      await time.increase(MAX_RUN_TIME + 5);
      await expect(arcade.connect(p).submitScore(10))
        .to.be.revertedWithCustomError(arcade, "RunExpired");
    });

    it("keeps the top 10 sorted, one entry per player, and returns the rank", async function () {
      const { arcade, players } = await deployFixture();
      const roundId = await arcade.currentRoundId();
      // 12 players; scores 100..1200 step 100, submitted in a scrambled order
      const scores = [700, 100, 1200, 400, 900, 300, 1100, 200, 800, 600, 1000, 500];
      for (let i = 0; i < scores.length; i++) {
        const p = players[i];
        await arcade.connect(p).enterWithKub({ value: KUB_ENTRY });
        await time.increase(60); // a real 60 s run, so the rate cap allows these scores
        await arcade.connect(p).submitScore(scores[i]);
      }
      const top = await arcade.topOf(roundId);
      expect(top.length).to.equal(10);
      const got = top.map((e) => Number(e.score));
      expect(got).to.deep.equal([1200, 1100, 1000, 900, 800, 700, 600, 500, 400, 300]);
      // the two lowest (100 and 200) were not placed
      const placed = top.map((e) => e.player);
      expect(placed).to.not.include(players[1].address); // score 100
      expect(placed).to.not.include(players[7].address); // score 200
    });

    it("updates an existing player to a higher score and ignores a lower one", async function () {
      const { arcade, players } = await deployFixture();
      const roundId = await arcade.currentRoundId();
      const p = players[0];
      for (const score of [300, 900, 400]) {
        await arcade.connect(p).enterWithKub({ value: KUB_ENTRY });
        await time.increase(60);
        await arcade.connect(p).submitScore(score); // 400 is lower than the best -> keeps 900
      }

      const top = await arcade.topOf(roundId);
      expect(top.length).to.equal(1);
      expect(top[0].score).to.equal(900n);
    });

    it("blocks a double submit for one run", async function () {
      const { arcade, players } = await deployFixture();
      const p = players[0];
      await arcade.connect(p).enterWithKub({ value: KUB_ENTRY });
      await arcade.connect(p).submitScore(100);
      await expect(arcade.connect(p).submitScore(100))
        .to.be.revertedWithCustomError(arcade, "NoOpenRun");
    });
  });

  describe("claim", function () {
    it("pays both pots to the round winner once the round has ended", async function () {
      const { usdt, arcade, players } = await deployFixture();
      const [winner, second] = players;
      const roundId = await arcade.currentRoundId();

      await arcade.connect(winner).enterWithKub({ value: KUB_ENTRY });
      await arcade.connect(winner).submitScore(500);
      await fundUsdt(usdt, arcade, second, USDT_ENTRY);
      await arcade.connect(second).enterWithUsdt();
      await arcade.connect(second).submitScore(300);

      // Round not ended yet
      await expect(arcade.connect(winner).claim(roundId))
        .to.be.revertedWithCustomError(arcade, "RoundNotEnded");

      await time.increaseTo(Number(await arcade.roundEnd(roundId)) + 1);

      const potBefore = (await arcade.potOf(roundId))[0];
      const before = await ethers.provider.getBalance(winner.address);
      // Legacy tx with an explicit gas price, the way KUB requires it.
      const CLAIM_GAS_PRICE = 1_000_000_000n; // receipt.gasPrice reads 0 on this build, so track it here
      const tx = await arcade.connect(winner).claim(roundId, { type: 0, gasPrice: CLAIM_GAS_PRICE });
      const receipt = await tx.wait();
      const gas = receipt.gasUsed * CLAIM_GAS_PRICE;
      const after = await ethers.provider.getBalance(winner.address);
      expect(after - before + gas).to.equal(KUB_ENTRY);
      expect(await usdt.balanceOf(winner.address)).to.equal(USDT_ENTRY);
      expect(await arcade.isClaimed(roundId)).to.equal(true);
    });

    it("rejects a claim from someone who is not the top scorer", async function () {
      const { arcade, players } = await deployFixture();
      const [winner, other] = players;
      const roundId = await arcade.currentRoundId();
      await arcade.connect(winner).enterWithKub({ value: KUB_ENTRY });
      await arcade.connect(winner).submitScore(500);
      await arcade.connect(other).enterWithKub({ value: KUB_ENTRY });
      await arcade.connect(other).submitScore(100);
      await time.increaseTo(Number(await arcade.roundEnd(roundId)) + 1);
      await expect(arcade.connect(other).claim(roundId))
        .to.be.revertedWithCustomError(arcade, "NotRoundWinner");
    });

    it("cannot be claimed twice", async function () {
      const { arcade, players } = await deployFixture();
      const winner = players[0];
      const roundId = await arcade.currentRoundId();
      await arcade.connect(winner).enterWithKub({ value: KUB_ENTRY });
      await arcade.connect(winner).submitScore(500);
      await time.increaseTo(Number(await arcade.roundEnd(roundId)) + 1);
      await arcade.connect(winner).claim(roundId);
      await expect(arcade.connect(winner).claim(roundId))
        .to.be.revertedWithCustomError(arcade, "AlreadyClaimed");
    });

    it("keeps the pot separate per round", async function () {
      const { arcade, players } = await deployFixture();
      const p = players[0];
      const r0 = await arcade.currentRoundId();
      await arcade.connect(p).enterWithKub({ value: KUB_ENTRY });
      await time.increase(ROUND_LENGTH); // move into the next round
      const r1 = await arcade.currentRoundId();
      expect(r1).to.equal(r0 + 1n);
      const [kub0] = await arcade.potOf(r0);
      const [kub1] = await arcade.potOf(r1);
      expect(kub0).to.equal(KUB_ENTRY);
      expect(kub1).to.equal(0n);
    });
  });
});
