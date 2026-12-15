// Hand-written minimal ABIs from the plan's C1–C3 interfaces.
// Used until the contracts track generates src/web3/abis.ts (see contracts.ts for the one-line swap).
import { parseAbi } from 'viem';

export const soiTokenAbi = parseAbi([
  'function balanceOf(address) view returns (uint256)',
  'function decimals() view returns (uint8)',
  'function totalSupply() view returns (uint256)',
  'event Transfer(address indexed from, address indexed to, uint256 value)',
]);

export const soiItemsAbi = parseAbi([
  'function balanceOf(address account, uint256 id) view returns (uint256)',
  'function balanceOfBatch(address[] accounts, uint256[] ids) view returns (uint256[])',
  'function safeTransferFrom(address from, address to, uint256 id, uint256 value, bytes data)',
  'function uri(uint256 id) view returns (string)',
]);

export const soiGameAbi = parseAbi([
  'function buyWithToken(uint256 id)',
  'function buyBones(uint256 n)',
  'function claimRun(uint256 score, uint256 nonce, bytes sig)',
  'function enterRanked()',
  'function rankedTicket(address) view returns (bool)',
  'function submitRanked(uint256 score, uint8 breed, uint8 power, uint256 nonce, bytes sig)',
  'function prices(uint256 id) view returns (uint256)',
  'function signer() view returns (address)',
  'function dig() payable returns (uint256 id)',
  'function list(uint256 id, uint256 amount, uint256 price) returns (uint256 listingId)',
  'function buyListing(uint256 listingId)',
  'function cancel(uint256 listingId)',
  'function listings(uint256 listingId) view returns (address seller, uint256 id, uint256 amount, uint256 price, bool active)',
  'event RunClaimed(address indexed player, uint256 score, uint256 reward)',
  'event RankedEntered(address indexed player)',
  'event RankedScore(address indexed player, uint256 score, uint8 breed, uint8 power, uint256 day)',
  'event DigRequested(uint256 indexed id, address indexed player)',
  'event DigResult(uint256 indexed id, address indexed player, uint8 kind, uint256 itemId, uint256 amount)',
  'event Listed(uint256 indexed listingId, address indexed seller, uint256 id, uint256 amount, uint256 price)',
  'event Sold(uint256 indexed listingId, address indexed buyer, address indexed seller, uint256 id, uint256 amount, uint256 price)',
  'event Cancelled(uint256 indexed listingId, address indexed seller)',
  'event Bought(address indexed player, uint256 indexed id, uint256 price)',
  'event BonesBought(address indexed player, uint256 n, uint256 usdtPaid)',
  'function nextListingId() view returns (uint256)',
  'function usedNonce(address, uint256) view returns (bool)',
  'function dailyClaimed(address, uint256) view returns (uint256)',
  'function digger(uint256) view returns (address)',
  'function digResults(uint256) view returns (uint8 kind, bool done, uint32 itemId, uint96 amount)',
  'function scoreHash(address player, uint256 score, uint8 breed, uint8 power, uint256 nonce, uint8 kind) view returns (bytes32)',
  'error NotForSale()',
  'error ZeroAmount()',
  'error NonceUsed()',
  'error BadSignature()',
  'error DailyCapReached()',
  'error NoBone()',
  'error AlreadyHasTicket()',
  'error NoTicket()',
  'error PowerTooHigh()',
  'error BreedNotOwned()',
  'error FeeTooLow()',
  'error RefundFailed()',
  'error ListingInactive()',
  'error NotSeller()',
]);

// Old-Tether-style USDT on KUB: approve/transfer return nothing (defi-master §7B).
export const usdtAbi = parseAbi([
  'function balanceOf(address) view returns (uint256)',
  'function allowance(address owner, address spender) view returns (uint256)',
  'function approve(address spender, uint256 value)',
]);
