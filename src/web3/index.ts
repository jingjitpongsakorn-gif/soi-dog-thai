// Public surface of the web3 layer (Track W).
export { useInventory, type Inventory } from './useInventory';
export { claimRewards, submitRanked, enterRanked, hasRankedTicket, buyWithToken, expectedReward, type GameOverPayload } from './runs';
export { buyBones, swapKubToUsdt, quoteKubToUsdt, ensureUsdtAllowance } from './usdt';
export { dig, type DigOutcome } from './dig';
export { listItem, buyListing, cancelListing, getListings } from './market';
export { fetchLeaderboard } from './leaderboard';
export { postScoreToSolana, SOLANA_ENABLED } from './solana';
export { writeLegacy, friendlyError } from './tx';
export { GAME_LIVE, DEPLOYMENT, DEPLOYMENTS } from './contracts';
export { ACTIVE_CHAIN, IS_TESTNET } from './chains';
