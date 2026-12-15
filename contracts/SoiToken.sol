// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";

/// Game reward token (Builder Hub kit A3b pattern). Only the SoiGame contract, set once, can mint,
/// burn or move balances. The game spends players' SOI directly, so players never need an approve tx.
contract SoiToken is ERC20 {
    address public game; // set once
    address private immutable _deployer;

    constructor() ERC20("Soi Bone Coin", "SOI") {
        _deployer = msg.sender;
    }

    function setGame(address game_) external {
        require(msg.sender == _deployer && game == address(0) && game_ != address(0), "setGame once");
        game = game_;
    }

    modifier onlyGame() {
        require(msg.sender == game, "only game");
        _;
    }

    function mint(address to, uint256 amount) external onlyGame {
        _mint(to, amount);
    }

    function burnFrom(address from, uint256 amount) external onlyGame {
        _burn(from, amount);
    }

    function gameTransfer(address from, address to, uint256 amount) external onlyGame {
        _transfer(from, to, amount);
    }

    /// KAP20-style owner view (informational only; grants no powers).
    function getOwner() external view returns (address) {
        return _deployer;
    }
}
