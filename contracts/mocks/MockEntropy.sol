// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {IEntropyConsumer} from "../entropy/IEntropyConsumer.sol";

/// TEST / TESTNET ONLY stand-in for DurianEntropyV21. Same selectors that EntropyConsumerV21 and the
/// frontend SDK use (fee, requestCallback, status, results, seal, reveal, withdraw), but NOT fair:
/// anyone can call `fulfill(id, rng)` with any value. Never deploy to mainnet.
contract MockEntropy {
    uint256 public constant FEE = 0.01 ether;

    struct Req {
        address consumer;
        uint64 atBlock;
        uint32 cbGas;
        bool fulfilled;
    }

    uint256 public lastId;
    mapping(uint256 => Req) public reqs;
    mapping(uint256 => uint256) public results;

    event Requested(uint256 indexed id, address indexed requester, uint64 revealBlock, bytes32 seed, address consumer);
    event Revealed(uint256 indexed id, address indexed requester, uint256 randomness);

    function fee(uint32) external pure returns (uint256) {
        return FEE;
    }

    function requestCallback(bytes32 seed, address consumer, uint32 cbGas) external payable returns (uint256 id) {
        require(msg.value >= FEE, "fee");
        id = ++lastId;
        reqs[id] = Req(consumer, uint64(block.number), cbGas, false);
        emit Requested(id, msg.sender, uint64(block.number + 1), seed, consumer);
    }

    /// Mirrors DurianEntropyV21.Status: 0 NONE, 1 WAITING, 2 READY, 3 EXPIRED, 4 FULFILLED.
    function status(uint256 id) external view returns (uint8) {
        Req memory r = reqs[id];
        if (r.consumer == address(0)) return 0;
        if (r.fulfilled) return 4;
        if (block.number <= r.atBlock + 1) return 1;
        return 2;
    }

    /// Test hook: deliver a chosen rng to the consumer, as the entropy contract, forwarding exactly
    /// the requested cbGas (like the real contract) so tests catch callbacks that are too expensive.
    /// Unlike the real contract, a failing callback reverts here so tests see it.
    function fulfill(uint256 id, uint256 rng) public {
        Req storage r = reqs[id];
        require(r.consumer != address(0), "no request");
        require(!r.fulfilled, "fulfilled");
        r.fulfilled = true;
        results[id] = rng;
        emit Revealed(id, msg.sender, rng);
        IEntropyConsumer(r.consumer).onRandomness{gas: r.cbGas}(id, rng);
    }

    function seal(uint256) external {}

    /// Testnet convenience so the SDK's user fallback (seal + reveal) also works against the mock.
    function reveal(uint256 id) external returns (uint256 rng) {
        Req memory r = reqs[id];
        require(block.number > r.atBlock + 1, "too early");
        rng = uint256(keccak256(abi.encodePacked(blockhash(block.number - 1), id, r.consumer)));
        fulfill(id, rng);
    }

    function withdraw() external {}
}
