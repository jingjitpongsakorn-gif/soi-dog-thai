// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

/// Soi Rush ranked rounds on KUB Chain.
///
/// Flow: enterWithKub / enterWithUsdt (paid entry, opens one run)
///       -> the game is played off-chain
///       -> submitScore(score) (the on-chain game transaction; enforces a per-second rate cap)
///       -> after a round ends, its best scorer calls claim(roundId) and takes both pots.
///
/// No admin keys. Round ids are derived from block time, so there is nothing to operate.
/// Limits (say these in the pitch): the score is client-reported. The rate cap, the paid entry and
/// one open run per player make cheating expensive, but this is not proof-grade.
contract SoiArcade is ReentrancyGuard {
    using SafeERC20 for IERC20;

    uint8 public constant TOP_N = 10;
    uint256 public constant MAX_RUN_TIME = 30 minutes;
    /// Slack on top of maxPointsPerSecond * elapsed, to absorb rounding and the first frame.
    uint256 public constant RATE_SLACK = 500;

    struct Run {
        uint64 startTime;
        uint64 roundId;
        bool active;
    }

    struct Entry {
        address player;
        uint256 score;
    }

    struct Round {
        uint256 kubPot;
        uint256 usdtPot;
        bool claimed;
        Entry[] top; // sorted by score desc, at most TOP_N, one entry per player
    }

    IERC20 public immutable usdt;
    uint256 public immutable kubEntry;
    uint256 public immutable usdtEntry;
    uint256 public immutable roundLength;
    uint256 public immutable maxPointsPerSecond;
    uint256 public immutable genesis;

    mapping(uint256 => Round) private rounds;
    mapping(address => Run) public runOf;

    event RunStarted(address indexed player, uint256 indexed roundId, bool paidInUsdt, uint256 startTime);
    event ScoreSubmitted(address indexed player, uint256 indexed roundId, uint256 score, uint256 rank);
    event Claimed(address indexed winner, uint256 indexed roundId, uint256 kubAmount, uint256 usdtAmount);

    error WrongKubAmount(uint256 sent, uint256 expected);
    error UsdtEntryDisabled();
    error RunAlreadyOpen(uint256 startTime);
    error NoOpenRun();
    error RunExpired();
    error ScoreTooHigh(uint256 score, uint256 maxAllowed);
    error RoundNotEnded(uint256 roundId);
    error NotRoundWinner();
    error AlreadyClaimed();
    error NothingToClaim();

    constructor(
        IERC20 usdt_,
        uint256 kubEntry_,
        uint256 usdtEntry_,
        uint256 roundLength_,
        uint256 maxPointsPerSecond_,
        uint256 genesis_
    ) {
        require(roundLength_ > 0, "roundLength");
        require(maxPointsPerSecond_ > 0, "rate");
        usdt = usdt_;
        kubEntry = kubEntry_;
        usdtEntry = usdtEntry_;
        roundLength = roundLength_;
        maxPointsPerSecond = maxPointsPerSecond_;
        genesis = genesis_;
    }

    // ---------- views ----------

    function currentRoundId() public view returns (uint256) {
        if (block.timestamp <= genesis) return 0;
        return (block.timestamp - genesis) / roundLength;
    }

    function roundEnd(uint256 roundId) public view returns (uint256) {
        return genesis + (roundId + 1) * roundLength;
    }

    function potOf(uint256 roundId) external view returns (uint256 kub, uint256 usdtAmount) {
        Round storage r = rounds[roundId];
        return (r.kubPot, r.usdtPot);
    }

    function topOf(uint256 roundId) external view returns (Entry[] memory) {
        return rounds[roundId].top;
    }

    function isClaimed(uint256 roundId) external view returns (bool) {
        return rounds[roundId].claimed;
    }

    // ---------- entry ----------

    function enterWithKub() external payable nonReentrant returns (uint256 roundId) {
        if (msg.value != kubEntry) revert WrongKubAmount(msg.value, kubEntry);
        roundId = _openRun(msg.sender);
        rounds[roundId].kubPot += msg.value;
        emit RunStarted(msg.sender, roundId, false, block.timestamp);
    }

    function enterWithUsdt() external nonReentrant returns (uint256 roundId) {
        if (usdtEntry == 0) revert UsdtEntryDisabled();
        roundId = _openRun(msg.sender);
        // USDT (Tether-style) returns no bool: SafeERC20 handles both shapes.
        usdt.safeTransferFrom(msg.sender, address(this), usdtEntry);
        rounds[roundId].usdtPot += usdtEntry;
        emit RunStarted(msg.sender, roundId, true, block.timestamp);
    }

    function _openRun(address player) private returns (uint256 roundId) {
        Run storage run = runOf[player];
        // A run left open past MAX_RUN_TIME is abandoned. Its fee stays in the pot.
        if (run.active && block.timestamp <= uint256(run.startTime) + MAX_RUN_TIME) {
            revert RunAlreadyOpen(run.startTime);
        }
        roundId = currentRoundId();
        run.startTime = uint64(block.timestamp);
        run.roundId = uint64(roundId);
        run.active = true;
    }

    // ---------- score ----------

    function submitScore(uint256 score) external nonReentrant returns (uint256 rank) {
        Run storage run = runOf[msg.sender];
        if (!run.active) revert NoOpenRun();

        uint256 elapsed = block.timestamp - uint256(run.startTime);
        if (elapsed > MAX_RUN_TIME) revert RunExpired();

        uint256 maxAllowed = maxPointsPerSecond * elapsed + RATE_SLACK;
        if (score > maxAllowed) revert ScoreTooHigh(score, maxAllowed);

        uint256 roundId = run.roundId;
        run.active = false;

        rank = _insertTop(rounds[roundId].top, msg.sender, score);
        emit ScoreSubmitted(msg.sender, roundId, score, rank);
    }

    /// Keep one best entry per player, sorted desc, max TOP_N. Returns 1-based rank, 0 if not placed.
    function _insertTop(Entry[] storage top, address player, uint256 score) private returns (uint256 rank) {
        uint256 existing = type(uint256).max;
        for (uint256 i = 0; i < top.length; i++) {
            if (top[i].player == player) {
                existing = i;
                break;
            }
        }

        if (existing != type(uint256).max) {
            if (score <= top[existing].score) {
                return _rankOf(top, player);
            }
            // Remove the old entry, then re-insert the improved one below.
            for (uint256 j = existing; j + 1 < top.length; j++) {
                top[j] = top[j + 1];
            }
            top.pop();
        } else if (top.length == TOP_N) {
            if (score <= top[TOP_N - 1].score) return 0;
            top.pop();
        }

        top.push(Entry(player, score));
        // Insertion sort into place: stable, so earlier scorers keep ties.
        uint256 k = top.length - 1;
        while (k > 0 && top[k].score > top[k - 1].score) {
            Entry memory tmp = top[k - 1];
            top[k - 1] = top[k];
            top[k] = tmp;
            k--;
        }
        return k + 1;
    }

    function _rankOf(Entry[] storage top, address player) private view returns (uint256) {
        for (uint256 i = 0; i < top.length; i++) {
            if (top[i].player == player) return i + 1;
        }
        return 0;
    }

    // ---------- payout ----------

    /// Winner-takes-both-pots. Pull pattern: the winner calls this after the round has ended.
    function claim(uint256 roundId) external nonReentrant {
        if (block.timestamp < roundEnd(roundId)) revert RoundNotEnded(roundId);
        Round storage r = rounds[roundId];
        if (r.claimed) revert AlreadyClaimed();
        if (r.top.length == 0 || r.top[0].player != msg.sender) revert NotRoundWinner();

        uint256 kubAmount = r.kubPot;
        uint256 usdtAmount = r.usdtPot;
        if (kubAmount == 0 && usdtAmount == 0) revert NothingToClaim();

        // Effects before interactions.
        r.claimed = true;
        r.kubPot = 0;
        r.usdtPot = 0;

        if (usdtAmount > 0) usdt.safeTransfer(msg.sender, usdtAmount);
        if (kubAmount > 0) {
            (bool ok, ) = payable(msg.sender).call{value: kubAmount}("");
            require(ok, "KUB transfer failed");
        }
        emit Claimed(msg.sender, roundId, kubAmount, usdtAmount);
    }
}
