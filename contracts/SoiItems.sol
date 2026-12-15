// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {ERC1155} from "@openzeppelin/contracts/token/ERC1155/ERC1155.sol";

/// Breeds (1-3), items (10-14) and bones (20) as ERC-1155. Players trade freely with safeTransferFrom.
/// Game mints / moves go through `_update` directly (no onERC1155Received hook), so smart-account
/// wallets such as KUB Wallet always receive, and a missing hook can never break a dig callback.
contract SoiItems is ERC1155 {
    address public game; // set once
    address private immutable _deployer;

    constructor(string memory uri_) ERC1155(uri_) {
        _deployer = msg.sender;
    }

    function setGame(address game_) external {
        require(msg.sender == _deployer && game == address(0) && game_ != address(0), "setGame once");
        game = game_;
    }

    /// Metadata host is not known at deploy time; the deployer may point it at the final site.
    function setURI(string calldata uri_) external {
        require(msg.sender == _deployer, "only deployer");
        _setURI(uri_);
    }

    modifier onlyGame() {
        require(msg.sender == game, "only game");
        _;
    }

    function mint(address to, uint256 id, uint256 amount) external onlyGame {
        require(to != address(0), "zero to");
        _move(address(0), to, id, amount);
    }

    function burn(address from, uint256 id, uint256 amount) external onlyGame {
        require(from != address(0), "zero from");
        _move(from, address(0), id, amount);
    }

    function gameTransfer(address from, address to, uint256 id, uint256 amount) external onlyGame {
        require(from != address(0) && to != address(0), "zero address");
        _move(from, to, id, amount);
    }

    function getOwner() external view returns (address) {
        return _deployer;
    }

    function _move(address from, address to, uint256 id, uint256 amount) private {
        uint256[] memory ids = new uint256[](1);
        uint256[] memory values = new uint256[](1);
        ids[0] = id;
        values[0] = amount;
        _update(from, to, ids, values);
    }
}
