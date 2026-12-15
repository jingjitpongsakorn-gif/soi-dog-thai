const { expect } = require("chai");
const { ethers } = require("hardhat");

async function deployFixture() {
  const [deployer, game, alice, bob] = await ethers.getSigners();
  const token = await ethers.deployContract("SoiToken");
  const items = await ethers.deployContract("SoiItems", ["https://example.test/meta/{id}.json"]);
  return { deployer, game, alice, bob, token, items };
}

describe("SoiToken + SoiItems", function () {
  it("setGame twice reverts with 'setGame once'", async function () {
    const { token, items, game, alice } = await deployFixture();
    await token.setGame(game.address);
    await items.setGame(game.address);
    await expect(token.setGame(alice.address)).to.be.revertedWith("setGame once");
    await expect(items.setGame(alice.address)).to.be.revertedWith("setGame once");
  });

  it("only the deployer can set the game", async function () {
    const { token, items, game, alice } = await deployFixture();
    await expect(token.connect(alice).setGame(game.address)).to.be.revertedWith("setGame once");
    await expect(items.connect(alice).setGame(game.address)).to.be.revertedWith("setGame once");
  });

  it("non-game mint / burn / gameTransfer revert with 'only game'", async function () {
    const { token, items, game, alice, bob } = await deployFixture();
    await token.setGame(game.address);
    await items.setGame(game.address);
    await expect(token.connect(alice).mint(alice.address, 1n)).to.be.revertedWith("only game");
    await expect(token.connect(alice).burnFrom(alice.address, 1n)).to.be.revertedWith("only game");
    await expect(token.connect(alice).gameTransfer(alice.address, bob.address, 1n)).to.be.revertedWith("only game");
    await expect(items.connect(alice).mint(alice.address, 10, 1)).to.be.revertedWith("only game");
    await expect(items.connect(alice).burn(alice.address, 10, 1)).to.be.revertedWith("only game");
    await expect(items.connect(alice).gameTransfer(alice.address, bob.address, 10, 1)).to.be.revertedWith("only game");
  });

  it("game mints, burns and moves tokens and items", async function () {
    const { token, items, game, alice, bob } = await deployFixture();
    await token.setGame(game.address);
    await items.setGame(game.address);

    await token.connect(game).mint(alice.address, ethers.parseEther("10"));
    await token.connect(game).burnFrom(alice.address, ethers.parseEther("3"));
    await token.connect(game).gameTransfer(alice.address, bob.address, ethers.parseEther("2"));
    expect(await token.balanceOf(alice.address)).to.equal(ethers.parseEther("5"));
    expect(await token.balanceOf(bob.address)).to.equal(ethers.parseEther("2"));

    await expect(items.connect(game).mint(alice.address, 10, 3)).to.emit(items, "TransferSingle");
    await items.connect(game).burn(alice.address, 10, 1);
    await items.connect(game).gameTransfer(alice.address, bob.address, 10, 1);
    expect(await items.balanceOf(alice.address, 10)).to.equal(1n);
    expect(await items.balanceOf(bob.address, 10)).to.equal(1n);
  });

  it("game can mint an item to a contract with no ERC1155 receiver (smart-account safe)", async function () {
    const { items, game } = await deployFixture();
    await items.setGame(game.address);
    const noReceiver = await ethers.deployContract("MockUSDT");
    await items.connect(game).mint(await noReceiver.getAddress(), 20, 2);
    expect(await items.balanceOf(await noReceiver.getAddress(), 20)).to.equal(2n);
  });

  it("player can safeTransferFrom an item to another EOA", async function () {
    const { items, game, alice, bob } = await deployFixture();
    await items.setGame(game.address);
    await items.connect(game).mint(alice.address, 11, 1);
    await items.connect(alice).safeTransferFrom(alice.address, bob.address, 11, 1, "0x");
    expect(await items.balanceOf(bob.address, 11)).to.equal(1n);
  });

  it("token metadata and KAP20-style getOwner", async function () {
    const { token, deployer, items } = await deployFixture();
    expect(await token.name()).to.equal("Soi Bone Coin");
    expect(await token.symbol()).to.equal("SOI");
    expect(await token.getOwner()).to.equal(deployer.address);
    expect(await items.uri(10)).to.equal("https://example.test/meta/{id}.json");
    await items.setURI("https://new.test/meta/{id}.json");
    expect(await items.uri(10)).to.equal("https://new.test/meta/{id}.json");
  });
});
