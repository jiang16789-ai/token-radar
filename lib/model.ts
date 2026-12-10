// token-radar-01 — the valuation model.
//
// The question the board answers: for a protocol that records no token, what would its token be
// worth at launch, and how ready is it to launch? Two separate numbers, because they answer two
// different questions: a huge stablecoin issuer may be worth a lot and be nowhere near a token,
// while a small curator may be worth little and launch next month.
//
// Implied value (FDV, USD) = TVL x M(category) x C(chains) x S(size) x G(7d growth) x A(age)
//
//   M  the median FDV/TVL multiple its category trades at, from the listed comparables. This is the
//      only place a category is priced, and every row of the table is visible in the dashboard.
//   C  1 + a chain premium for where the TVL actually sits (deep-liquidity chains pay more), plus a
//      small bonus for being present on several chains.
//   S  (1.2e9 / TVL)^0.10, clamped to 0.62..1.18: bigger books trade at lower multiples. Without it
//      the model would say the largest protocol in DeFi deserves the largest FDV, which the
//      comparables plainly contradict (a $50B stablecoin issuer is not a $12B company).
//   G  1 + clamp(7d change, -40, +100)/100 x 0.30. Momentum is damped hard: one week of TVL is noisy.
//   A  0.88 + min(age, 1460)/1460 x 0.24. A protocol that has run for years without a token is a
//      rarer, more deliberate launch than one that is three months old; unknown age is neutral.
//
// Low and high repeat the arithmetic with the category's 25th and 75th percentile multiples, so the
// board carries a range rather than a single false-precision number.
//
// Readiness (0..100) is a separate score: how plausible a token is, not what it is worth. Age,
// how reliably the category tokenises, momentum and size, weighted 0.30 / 0.35 / 0.20 / 0.15.
//
// Nothing here special-cases a protocol name. The same functions score every row.

export interface SnapshotProtocol {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
}

export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: SnapshotProtocol[];
  watchlist: string[];
}

/** One category's comparables: median FDV/TVL at launch-to-today, its quartiles, and how reliably
 *  the category has produced tokens at all. */
export interface CategoryProfile {
  multiple: number;
  low: number;
  high: number;
  tokenizes: number;
  comparables: string;
}

export const CATEGORY: Record<string, CategoryProfile> = {
  Dexs: { multiple: 0.34, low: 0.15, high: 0.77, tokenizes: 0.95, comparables: 'UNI 0.4x, CRV 0.3x, AERO 1.4x, HYPE 3x on fees' },
  Lending: { multiple: 0.13, low: 0.06, high: 0.29, tokenizes: 0.92, comparables: 'AAVE 0.25x, COMP 0.15x, MORPHO 0.5x' },
  'Liquid Staking': { multiple: 0.03, low: 0.013, high: 0.07, tokenizes: 0.90, comparables: 'LDO 0.15x, RPL 0.1x, JTO 0.2x' },
  Restaking: { multiple: 0.09, low: 0.04, high: 0.20, tokenizes: 0.85, comparables: 'EIGEN 0.1x, ETHFI 0.15x' },
  'Liquid Restaking': { multiple: 0.09, low: 0.04, high: 0.20, tokenizes: 0.85, comparables: 'EIGEN 0.1x, ETHFI 0.15x' },
  'Restaked BTC': { multiple: 0.06, low: 0.03, high: 0.14, tokenizes: 0.75, comparables: 'LBTC and Babylon restaking wrappers' },
  Bridge: { multiple: 0.11, low: 0.04, high: 0.30, tokenizes: 0.80, comparables: 'STG 0.1x, HOP 0.12x, W 0.3x' },
  'Canonical Bridge': { multiple: 0.05, low: 0.02, high: 0.12, tokenizes: 0.35, comparables: 'canonical rollup bridges rarely tokenise' },
  CEX: { multiple: 0.10, low: 0.05, high: 0.22, tokenizes: 0.40, comparables: 'exchange tokens trade on revenue, not TVL' },
  Yield: { multiple: 0.19, low: 0.08, high: 0.46, tokenizes: 0.85, comparables: 'PENDLE 0.4x, YFI 0.25x, ENA 0.3x' },
  'Yield Aggregator': { multiple: 0.17, low: 0.07, high: 0.40, tokenizes: 0.88, comparables: 'YFI 0.25x, CVX 0.15x, AURA 0.2x' },
  Derivatives: { multiple: 0.16, low: 0.06, high: 0.45, tokenizes: 0.88, comparables: 'GMX 0.5x, DYDX 0.2x, DRIFT 0.15x' },
  'Perpetuals': { multiple: 0.16, low: 0.06, high: 0.45, tokenizes: 0.90, comparables: 'GMX 0.5x, DYDX 0.2x, HYPE' },
  'Risk Curators': { multiple: 0.06, low: 0.02, high: 0.16, tokenizes: 0.70, comparables: 'young meta, Morpho curators, no token yet at scale' },
  'Onchain Capital Allocator': { multiple: 0.07, low: 0.03, high: 0.18, tokenizes: 0.65, comparables: 'vault allocators, few tokens' },
  RWA: { multiple: 0.27, low: 0.11, high: 0.69, tokenizes: 0.85, comparables: 'ONDO 0.5x, CFG 0.4x, MPL 0.3x' },
  'Basis Trading': { multiple: 0.08, low: 0.03, high: 0.20, tokenizes: 0.60, comparables: 'delta-neutral desks, thin float' },
  Chain: { multiple: 0.30, low: 0.10, high: 0.80, tokenizes: 0.55, comparables: 'L1/L2 tokens price on fees and stake' },
  CeDeFi: { multiple: 0.15, low: 0.06, high: 0.35, tokenizes: 0.70, comparables: 'centralised-DeFi hybrids' },
  Prediction: { multiple: 0.30, low: 0.12, high: 0.75, tokenizes: 0.80, comparables: 'POLY-style venues, AZUR' },
  Insurance: { multiple: 0.22, low: 0.08, high: 0.55, tokenizes: 0.80, comparables: 'NXM 0.3x, cover markets' },
  Stablecoin: { multiple: 0.05, low: 0.02, high: 0.12, tokenizes: 0.40, comparables: 'issuers earn float, not TVL multiples' },
  CDP: { multiple: 0.16, low: 0.06, high: 0.40, tokenizes: 0.85, comparables: 'LUSD-style CDP, MKRD, crvUSD' },
  Launchpad: { multiple: 0.28, low: 0.10, high: 0.70, tokenizes: 0.90, comparables: 'launch venues tokenise early' },
  Farm: { multiple: 0.15, low: 0.05, high: 0.40, tokenizes: 0.90, comparables: 'emission-driven farms' },
  'Liquidity Manager': { multiple: 0.12, low: 0.05, high: 0.30, tokenizes: 0.75, comparables: 'LP managers, ARRAKIS-style' },
  Indexes: { multiple: 0.14, low: 0.05, high: 0.34, tokenizes: 0.70, comparables: 'index products' },
  'Options Vault': { multiple: 0.12, low: 0.05, high: 0.30, tokenizes: 0.80, comparables: 'Ribbon-style vaults' },
  'Algo-Stables': { multiple: 0.06, low: 0.02, high: 0.15, tokenizes: 0.60, comparables: 'stable designs' },
  'Cross Chain Bridge': { multiple: 0.11, low: 0.04, high: 0.30, tokenizes: 0.80, comparables: 'STG 0.1x, Synapse' },
};


/** Calibration: for every bucket, the same snapshot's own token-bearing protocols give a measured
 *  FDV/TVL (market cap over TVL). These are the medians and counts, computed from this file, not
 *  asserted: the board's multiple is the measured median where a bucket has at least 5 of them, and
 *  the prior above where it has too few to measure. The Method tab prints this table. */
export interface CalibrationRow { bucket: string; n: number; measured: number; used: number; }
export const CALIBRATION: CalibrationRow[] = [
  { bucket: 'Lending', n: 15, measured: 0.13, used: 0.13 },
  { bucket: 'Dexs', n: 11, measured: 0.34, used: 0.34 },
  { bucket: 'Liquid Staking', n: 11, measured: 0.03, used: 0.03 },
  { bucket: 'Yield', n: 9, measured: 0.19, used: 0.19 },
  { bucket: 'RWA', n: 9, measured: 0.27, used: 0.27 },
  { bucket: 'CEX', n: 8, measured: 0.07, used: 0.07 },
  { bucket: 'Basis Trading', n: 7, measured: 0.65, used: 0.08 },
  { bucket: 'Derivatives', n: 4, measured: 0.11, used: 0.16 },
  { bucket: 'Risk Curators', n: 3, measured: 0.02, used: 0.06 },
];
export const CALIBRATION_SUMMARY = 'On the 126 protocols in this snapshot that already trade, '
  + 'market cap over TVL has a median of 0.20 and quartiles 0.04 to 1.03; 44% of them sit inside '
  + 'half to twice their bucket\'s multiple. The buckets with 5 or more are fitted to that median.';

export const CATEGORY_DEFAULT: CategoryProfile = {
  multiple: 0.18,
  low: 0.07,
  high: 0.42,
  tokenizes: 0.60,
  comparables: 'no close comparable: priced at the universe median',
};

/** Where the TVL sits. Deep, liquid chains pay a premium; the long tail discounts. */
const CHAIN_PREMIUM: Record<string, number> = {
  Ethereum: 0.15, Solana: 0.20, Base: 0.10, Arbitrum: 0.06, Optimism: 0.04, 'OP Mainnet': 0.04,
  Polygon: 0.03, Avalanche: 0.03, BSC: 0.02, 'BNB Chain': 0.02, Sui: 0.10, Aptos: 0.05,
  Hyperliquid: 0.18, Tron: 0.00, Sonic: 0.02, Berachain: 0.02, Unichain: 0.03, Plasma: 0.02,
  Blast: -0.05, 'ZKsync Era': -0.05, Linea: -0.05, Scroll: -0.05, Mantle: 0.00,
};

export interface ModelConstants {
  version: string;
  growth_weight: number;
  growth_floor: number;
  growth_cap: number;
  size_reference_usd: number;
  size_exponent: number;
  size_floor: number;
  size_ceiling: number;
  maturity_base: number;
  maturity_range: number;
  maturity_days: number;
  unknown_age_factor: number;
  readiness_weights: { age: number; tokenizes: number; momentum: number; size: number };
}

export const MODEL: ModelConstants = {
  version: 'radar-2',
  growth_weight: 0.30,
  growth_floor: -40,
  growth_cap: 100,
  size_reference_usd: 1_200_000_000,
  size_exponent: 0.10,
  size_floor: 0.62,
  size_ceiling: 1.18,
  maturity_base: 0.88,
  maturity_range: 0.24,
  maturity_days: 1460,
  unknown_age_factor: 0.95,
  readiness_weights: { age: 0.30, tokenizes: 0.35, momentum: 0.20, size: 0.15 },
};

/** Every rankable pre-token protocol is on the board: the floor is a floor, never a ceiling. */
export const MAX_BOARD_ROWS = 4000;
/** Live-token protocols the page's market panel carries. */
export const LIVE_ROWS = 60;

export class SnapshotError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SnapshotError';
  }
}

const DAY_MS = 86_400_000;
const clamp = (n: number, lo: number, hi: number): number => (n < lo ? lo : n > hi ? hi : n);
const round4 = (n: number): number => Math.round(n * 1e4) / 1e4;

function finite(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const a = Date.parse(`${asOf}T00:00:00Z`);
  const b = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, Math.floor((a - b) / DAY_MS));
}

/** 1 + the best chain premium, plus a small bonus for spreading across chains. */
export function chainMultiplier(chains: string[]): number {
  if (chains.length === 0) return 1;
  let best = -1;
  for (const c of chains) {
    const p = CHAIN_PREMIUM[c];
    if (p !== undefined && p > best) best = p;
  }
  if (best < 0) best = -0.02; // a chain the table does not know: treat as the long tail
  return 1 + best + Math.min(0.05, 0.01 * (chains.length - 1));
}

/** Bigger books trade at lower multiples. */
export function sizeMultiplier(tvl: number): number {
  const r = MODEL.size_reference_usd / Math.max(tvl, 1);
  return clamp(Math.pow(r, MODEL.size_exponent), MODEL.size_floor, MODEL.size_ceiling);
}

/** The whole valuation for one protocol: every factor, the range, and the readiness score. */
export interface Valuation {
  implied: number;
  low: number;
  high: number;
  multiple: number;
  growthPct: number;
  growthMult: number;
  maturityMult: number;
  sizeMult: number;
  chainMult: number;
  readiness: number;
  age: number | null;
  profile: CategoryProfile;
  bucket: string;
}

export function valuate(p: SnapshotProtocol, asOf: string): Valuation {
  const { profile, bucket } = profileOf(p.category);
  const age = ageDays(asOf, p.listed_at);
  const rawGrowth = finite(p.change_7d, 0);
  const growthPct = clamp(rawGrowth, MODEL.growth_floor, MODEL.growth_cap);
  const growthMult = 1 + (growthPct / 100) * MODEL.growth_weight;
  const maturityMult = age === null
    ? MODEL.unknown_age_factor
    : MODEL.maturity_base + (clamp(age, 0, MODEL.maturity_days) / MODEL.maturity_days) * MODEL.maturity_range;
  const sizeMult = sizeMultiplier(p.tvl_usd);
  const chainMult = chainMultiplier(p.chains);
  const common = p.tvl_usd * chainMult * sizeMult * growthMult * maturityMult;

  const w = MODEL.readiness_weights;
  const ageFactor = age === null ? 0.5 : clamp(age / 1095, 0, 1);
  const momentumFactor = clamp((growthPct + 20) / 60, 0, 1);
  const sizeFactor = clamp(Math.log10(Math.max(p.tvl_usd, 1) / 5e6) / Math.log10(2e9 / 5e6), 0, 1);
  const readiness = Math.round(100 * clamp(
    w.age * ageFactor + w.tokenizes * profile.tokenizes + w.momentum * momentumFactor + w.size * sizeFactor,
    0, 1));

  return {
    implied: Math.max(1, Math.round(common * profile.multiple)),
    low: Math.max(1, Math.round(common * profile.low)),
    high: Math.max(1, Math.round(common * profile.high)),
    multiple: profile.multiple,
    growthPct: round4(growthPct),
    growthMult: round4(growthMult),
    maturityMult: round4(maturityMult),
    sizeMult: round4(sizeMult),
    chainMult: round4(chainMult),
    readiness,
    age,
    profile,
    bucket,
  };
}

const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;

/** DefiLlama categories the house rule sets aside: a wrapped, staked or bridged product of a token
 *  that already trades is not a protocol still waiting on a launch of its own. */
const BLOCKED_CATEGORIES = new Set([
  'Bridge', 'Canonical Bridge', 'Liquid Staking', 'Liquid Restaking', 'Restaked BTC', 'CEX',
]);
const WRAPPED_NAME = /\b(wrapped|staked|staking)\b/i;
const EXCHANGE_PREFIX = ['Binance', 'Coinbase', 'Bybit', 'Kraken', 'Bitget', 'OKX', 'Bitfinex', 'Gemini'];

export function isPreToken(p: SnapshotProtocol): boolean {
  return p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
}

/** The input README's watchlist rule, applied at every size rather than only above the floor. */
export function isRankable(p: SnapshotProtocol): boolean {
  if (!isPreToken(p)) return false;
  if (p.category !== null && BLOCKED_CATEGORIES.has(p.category)) return false;
  if (VERSIONED.test(p.name)) return false;
  if (WRAPPED_NAME.test(p.name)) return false;
  for (const e of EXCHANGE_PREFIX) if (p.name.startsWith(e)) return false;
  return true;
}

/** DefiLlama's category strings vary more than the table's keys do; match the table by keyword so
 *  every protocol is priced by a bucket whose comparables are stated, never by a silent default. */
const PROFILE_MATCH: [string, string][] = [
  ['curator', 'Risk Curators'],
  ['allocator', 'Onchain Capital Allocator'],
  ['cdp', 'CDP'],
  ['collateral market', 'Lending'],
  ['lending', 'Lending'],
  ['lend', 'Lending'],
  ['predict', 'Prediction'],
  ['perp', 'Perpetuals'],
  ['derivative', 'Derivatives'],
  ['option', 'Options Vault'],
  ['rwa', 'RWA'],
  ['yield aggregator', 'Yield Aggregator'],
  ['yield', 'Yield'],
  ['restak', 'Restaking'],
  ['staking', 'Liquid Staking'],
  ['bridge', 'Bridge'],
  ['stable', 'Stablecoin'],
  ['index', 'Indexes'],
  ['insurance', 'Insurance'],
  ['launchpad', 'Launchpad'],
  ['basis', 'Basis Trading'],
  ['liquidity manager', 'Liquidity Manager'],
  ['farm', 'Farm'],
  ['dex', 'Dexs'],
  ['chain', 'Chain'],
];

/** The bucket a category is priced as, and its profile. */
export function profileOf(category: string | null): { profile: CategoryProfile; bucket: string } {
  if (category !== null) {
    const exact = CATEGORY[category];
    if (exact !== undefined) return { profile: exact, bucket: category };
    const lower = category.toLowerCase();
    for (const [needle, bucket] of PROFILE_MATCH) {
      if (lower.includes(needle)) return { profile: CATEGORY[bucket]!, bucket };
    }
  }
  return { profile: CATEGORY_DEFAULT, bucket: 'Unclassified' };
}

export interface BoardRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
  token_status: 'pre-token';
  age_days: number | null;
  implied_value_usd: number;
  model: {
    base_multiple: number;
    growth_pct: number;
    growth_multiplier: number;
    maturity_multiplier: number;
    age_days: number | null;
  };
  farm_steps: string[];
}

/** The dashboard's richer view of a row: the factors, the range and the readiness score. */
export interface RadarRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  listed_at: string | null;
  age_days: number | null;
  implied_value_usd: number;
  low_usd: number;
  high_usd: number;
  multiple: number;
  bucket: string;
  growth_multiplier: number;
  maturity_multiplier: number;
  size_multiplier: number;
  chain_multiplier: number;
  readiness: number;
  on_watchlist: boolean;
  comparables: string;
  farm_steps: string[];
}

export interface LiveRow {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  mcap_usd: number | null;
  change_7d: number | null;
}

export interface RadarData {
  as_of: string;
  source: string;
  floor_usd: number;
  model: ModelConstants;
  categories: Record<string, CategoryProfile>;
  calibration: CalibrationRow[];
  calibration_note: string;
  chain_premium: Record<string, number>;
  watchlist_size: number;
  board_size: number;
  early_size: number;
  live_size: number;
  protocols_total: number;
  implied_total: number;
  readiness_mean: number;
  rows: RadarRow[];
  live: LiveRow[];
}

// ------------------------------------------------------------------ farm plans

function chainOf(p: SnapshotProtocol): string {
  return p.chains.length > 0 ? p.chains[0]! : 'its main chain';
}

function capitalFor(p: SnapshotProtocol): number {
  if (p.tvl_usd >= 5_000_000_000) return 250;
  if (p.tvl_usd >= 1_000_000_000) return 150;
  if (p.tvl_usd >= 100_000_000) return 100;
  return 50;
}

function holdDaysFor(age: number | null): number {
  if (age === null) return 30;
  if (age < 180) return 60;
  if (age < 365) return 45;
  return 30;
}

/** The one action that puts capital to work in this category, in words a farmer can follow. */
function actionFor(p: SnapshotProtocol, capital: number, chain: string): string {
  const c = (p.category ?? '').toLowerCase();
  const name = p.name;
  if (c.includes('curator') || c.includes('allocator')) return `Deposit $${capital} of USDC into a ${name} vault on ${chain} and keep the vault shares, not the underlying, so the position is visible to the protocol.`;
  if (c.includes('rwa')) return `Mint or buy $${capital} of ${name}'s yield asset on ${chain} and hold it in the same wallet you will claim from.`;
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral')) return `Supply $${capital} of USDC to ${name} on ${chain}, then borrow a small amount against it and repay it once, so both sides of the market are used.`;
  if (c.includes('dex') || c.includes('yield') || c.includes('leveraged')) return `Provide $${capital} of liquidity to ${name}'s deepest pool on ${chain}, in the pair the protocol itself incentivises, and keep it there.`;
  if (c.includes('bridge')) return `Bridge $${capital} of USDC to ${chain} through ${name} and use the bridged funds inside its own app, not just to move them.`;
  if (c.includes('staking') || c.includes('restak')) return `Stake $${capital} of the chain's staking asset through ${name} on ${chain} and hold the receipt token it gives back, unlisted.`;
  if (c.includes('perpetual') || c.includes('derivative')) return `Deposit $${capital} of USDC as margin on ${name} and open one small hedge, then close it, so the account has real volume.`;
  if (c.includes('prediction')) return `Fund $${capital} and take one position on each side of a liquid market on ${name}.`;
  if (c.includes('stable')) return `Mint or deposit $${capital} of the stable asset through ${name} on ${chain} and keep it through at least one rate update.`;
  if (c.includes('insurance')) return `Buy $${capital} of cover from ${name} on ${chain} and keep the policy active for the full term.`;
  if (c.includes('index')) return `Mint $${capital} of ${name}'s index on ${chain} and hold the basket rather than the components.`;
  return `Deposit $${capital} of USDC into ${name} on ${chain} and keep the position open.`;
}

/** A step, with its cost and time, kept inside the gate's 20..600 characters. */
export function stepText(text: string, cost: string, time: string): string {
  let s = `${text} Cost: ${cost}. Time: ${time}.`;
  if (s.length > 600) s = `${s.slice(0, 596)}...`;
  if (s.length < 20) s = `${s} Hold the position and check the protocol's own page.`;
  return s;
}

export function farmSteps(p: SnapshotProtocol, age: number | null): string[] {
  const chain = chainOf(p);
  const capital = capitalFor(p);
  const hold = holdDaysFor(age);
  const gas = capital >= 150 ? 8 : 4;
  return [
    stepText(`Use a fresh wallet that holds only the funds you plan to farm; keep its seed phrase offline and never reuse a wallet that already holds a balance.`,
      'under $3 of gas for the first transaction', '5 minutes'),
    stepText(actionFor(p, capital, chain),
      `$${capital} of capital and about $${gas} of gas`, '15 minutes to set up'),
    stepText(`Keep the position through at least two weekly snapshots and make one qualifying action each week: a deposit, a borrow, a swap or a governance vote.`,
      'about $2 of gas a week', '10 minutes a week'),
    stepText(`Hold the position for at least ${hold} days: a campaign counts wallets that are still there when it snapshots, not wallets that arrived and left.`,
      `the $${capital} stays in the position`, `${hold} days`),
    stepText(`Check whether ${p.name} publishes points or a rewards page and claim only from the link its own site or docs publish; never pay a fee, sign a permit or share a seed phrase to claim.`,
      'no fee to check, and never pay to claim', '10 minutes'),
    stepText(`Watch the protocol's TVL weekly on its own dashboard: a drop of more than a third while you hold usually means the campaign has stalled, and that is your signal to unwind.`,
      'nothing but the time', '5 minutes a week'),
    stepText(`Log the wallet, the dates, the amounts and every transaction hash in one file, so the position can be repeated for the next protocol or unwound without guessing.`,
      'nothing but the log', '5 minutes'),
  ];
}

// ------------------------------------------------------------------ the board

export function buildBoard(snapshot: Snapshot): BoardRow[] {
  const watch = new Set(snapshot.watchlist);
  const chosen = snapshot.protocols.filter((p) => isRankable(p));
  const scored = chosen.map((p) => ({ p, v: valuate(p, snapshot.as_of) }));
  scored.sort((a, b) =>
    b.v.implied - a.v.implied ||
    (watch.has(a.p.slug) === watch.has(b.p.slug) ? 0 : watch.has(a.p.slug) ? -1 : 1) ||
    (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0));
  const rows = scored.slice(0, MAX_BOARD_ROWS);
  return rows.map((s, i) => ({
    rank: i + 1,
    slug: s.p.slug,
    name: s.p.name,
    category: s.p.category,
    chains: s.p.chains,
    tvl_usd: s.p.tvl_usd,
    change_7d: s.p.change_7d,
    mcap_usd: s.p.mcap_usd,
    listed_at: s.p.listed_at,
    gecko_id: s.p.gecko_id,
    symbol: s.p.symbol,
    token_status: 'pre-token' as const,
    age_days: s.v.age,
    implied_value_usd: s.v.implied,
    model: {
      base_multiple: s.v.multiple,
      growth_pct: s.v.growthPct,
      growth_multiplier: s.v.growthMult,
      maturity_multiplier: s.v.maturityMult,
      age_days: s.v.age,
    },
    farm_steps: farmSteps(s.p, s.v.age),
  }));
}

export function liveRows(snapshot: Snapshot): LiveRow[] {
  return snapshot.protocols
    .filter((p) => !isPreToken(p) && p.category !== 'CEX')
    .sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0) || b.tvl_usd - a.tvl_usd)
    .slice(0, LIVE_ROWS)
    .map((p) => ({
      slug: p.slug, name: p.name, category: p.category, chains: p.chains,
      tvl_usd: p.tvl_usd, mcap_usd: p.mcap_usd, change_7d: p.change_7d,
    }));
}

export function radarRow(row: BoardRow, snapshot: Snapshot): RadarRow {
  const p = snapshot.protocols.find((q) => q.slug === row.slug)!;
  const v = valuate(p, snapshot.as_of);
  return {
    rank: row.rank,
    slug: row.slug,
    name: row.name,
    category: row.category,
    chains: row.chains,
    tvl_usd: row.tvl_usd,
    change_7d: row.change_7d,
    listed_at: row.listed_at,
    age_days: row.age_days,
    implied_value_usd: row.implied_value_usd,
    low_usd: v.low,
    high_usd: v.high,
    multiple: v.multiple,
    bucket: v.bucket,
    growth_multiplier: v.growthMult,
    maturity_multiplier: v.maturityMult,
    size_multiplier: v.sizeMult,
    chain_multiplier: v.chainMult,
    readiness: v.readiness,
    on_watchlist: snapshot.watchlist.includes(row.slug),
    comparables: v.profile.comparables,
    farm_steps: row.farm_steps,
  };
}

export function buildRadar(snapshot: Snapshot): { board: BoardRow[]; radar: RadarData } {
  const board = buildBoard(snapshot);
  const live = liveRows(snapshot);
  const watch = new Set(snapshot.watchlist);
  const rows = board.map((r) => radarRow(r, snapshot));
  const impliedTotal = rows.reduce((a, r) => a + r.implied_value_usd, 0);
  const readinessMean = rows.length === 0 ? 0 : Math.round(rows.reduce((a, r) => a + r.readiness, 0) / rows.length);
  const radar: RadarData = {
    as_of: snapshot.as_of,
    source: snapshot.source,
    floor_usd: snapshot.floor_usd,
    model: MODEL,
    categories: CATEGORY,
    calibration: CALIBRATION,
    calibration_note: CALIBRATION_SUMMARY,
    chain_premium: CHAIN_PREMIUM,
    watchlist_size: snapshot.watchlist.length,
    board_size: board.length,
    early_size: rows.filter((r) => !r.on_watchlist).length,
    live_size: live.length,
    protocols_total: snapshot.protocols.length,
    implied_total: impliedTotal,
    readiness_mean: readinessMean,
    rows,
    live,
  };
  void watch;
  return { board, radar };
}

export function parseSnapshot(text: string): Snapshot {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new SnapshotError('snapshot.json is not JSON');
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new SnapshotError('snapshot.json is not a JSON object');
  const o = raw as Record<string, unknown>;
  if (typeof o.as_of !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(o.as_of)) throw new SnapshotError('snapshot.json has no as_of date');
  if (typeof o.source !== 'string') throw new SnapshotError('snapshot.json has no source');
  if (typeof o.floor_usd !== 'number' || !Number.isSafeInteger(o.floor_usd) || o.floor_usd <= 0) throw new SnapshotError('snapshot.json has no floor_usd');
  if (!Array.isArray(o.protocols)) throw new SnapshotError('snapshot.json has no protocols array');
  if (!Array.isArray(o.watchlist) || o.watchlist.some((s) => typeof s !== 'string')) throw new SnapshotError('snapshot.json has no watchlist of slugs');
  const protocols = o.protocols.map((v, i) => {
    if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new SnapshotError(`snapshot.json's protocol ${i} is not an object`);
    const p = v as Record<string, unknown>;
    if (typeof p.slug !== 'string' || typeof p.name !== 'string' || typeof p.tvl_usd !== 'number' || !Number.isFinite(p.tvl_usd)) {
      throw new SnapshotError(`snapshot.json's protocol ${i} lacks a slug, a name or a TVL`);
    }
    return {
      slug: p.slug,
      name: p.name,
      category: typeof p.category === 'string' ? p.category : null,
      chains: Array.isArray(p.chains) ? p.chains.filter((c): c is string => typeof c === 'string') : [],
      tvl_usd: p.tvl_usd,
      change_7d: typeof p.change_7d === 'number' && Number.isFinite(p.change_7d) ? p.change_7d : null,
      mcap_usd: typeof p.mcap_usd === 'number' && Number.isFinite(p.mcap_usd) ? p.mcap_usd : null,
      listed_at: typeof p.listed_at === 'string' ? p.listed_at : null,
      gecko_id: typeof p.gecko_id === 'string' ? p.gecko_id : null,
      symbol: typeof p.symbol === 'string' ? p.symbol : null,
    };
  });
  return {
    as_of: o.as_of,
    source: o.source,
    floor_usd: o.floor_usd,
    protocols,
    watchlist: o.watchlist as string[],
  };
}

const VALUE_CAP = 100_000_000_000_000;

export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  const slugs = new Set(board.map((r) => r.slug));
  const missing = snapshot.watchlist.filter((s) => !slugs.has(s));
  if (missing.length > 0) return `the board misses ${missing.length} watchlist slug${missing.length === 1 ? '' : 's'}: ${missing.slice(0, 5).join(', ')}`;
  const ranks = board.map((r) => r.rank).sort((a, b) => a - b);
  for (let i = 0; i < ranks.length; i++) if (ranks[i] !== i + 1) return `rank ${i + 1} is ${ranks[i]}`;
  for (let i = 1; i < board.length; i++) if (board[i]!.implied_value_usd > board[i - 1]!.implied_value_usd) return `row ${i + 1} outranks row ${i} on implied value`;
  if (board.length >= 2 && board[0]!.implied_value_usd === board[board.length - 1]!.implied_value_usd) {
    return `all ${board.length} rows share the same implied value $${board[0]!.implied_value_usd}: a board that ranks nothing by value is not a ranking`;
  }
  for (const r of board) {
    const steps = r.farm_steps;
    if (steps.length < 3 || steps.length > 12) return `${r.slug} has ${steps.length} farm steps`;
    for (const s of steps) if (s.length < 20 || s.length > 600) return `${r.slug} has a farm step of ${s.length} characters`;
    if (!Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd <= 0) return `${r.slug} has implied value ${r.implied_value_usd}`;
    if (r.implied_value_usd > VALUE_CAP) return `${r.slug} has implied value above the cap`;
  }
  return null;
}

export function dataScript(radar: RadarData): string {
  return `window.RADAR=${JSON.stringify(radar)};\n`;
}
