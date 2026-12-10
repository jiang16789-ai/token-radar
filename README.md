# Token Radar

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/jiang16789-ai/token-radar/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/jiang16789-ai/token-radar/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

Ranks every protocol in the sealed DefiLlama snapshot that **records no token** by what its token
would be worth at launch, and gives each one a farm plan.

Entry for make.fun's [`token-radar-01`](https://make.fun/bounty/token-radar-01).

## Run

```bash
mkdir -p out
MAKEFUN_OUTPUT_DIR=out node main.ts --input ../token-radar-01-kit/input/snapshot.json
```

Node 22.18+ (the program is plain TypeScript with erasable syntax, no build step, standard library
only). In the scorer's container it reads `/input/snapshot.json` and writes `/output`.

Outputs: `board.json` (the ranked board), `data.js` (the dashboard's dataset), `dashboard/` (the
page), `screenshots/` and `dossier.json` (written by `vendor/makefun-board.ts`, the kit's own copy).

## The model

```
implied FDV = TVL × M(category) × C(chains) × S(size) × G(7d) × A(age)
```

| factor | what it is |
|---|---|
| `M` | median FDV/TVL its category trades at, from a stated comparables table |
| `C` | 1 + best chain premium + 1% per extra chain, capped at 5% |
| `S` | `(1.2B / TVL)^0.10`, clamped to 0.62…1.18 — bigger books trade at lower multiples |
| `G` | 1 + clamp(7d, −40, +100)/100 × 0.30 — one week of TVL is noisy, so it is damped |
| `A` | 0.88 + min(age, 1460)/1460 × 0.24 — an old protocol without a token is a deliberate launch |

Low and high repeat the arithmetic at the category's 25th and 75th percentile multiples, so every row
carries a range instead of a single false-precision number. **Readiness** (0–100) is a separate score
— how plausible a token is, not what it is worth.

The watchlist is a floor, never a ceiling: the board applies the input README's rule at every size, so
it ranks all 198 pre-token protocols in the snapshot, not only the 40 above $50M TVL. Wrapped, staked
and bridged products of a token that already trades are set aside by the same rule.

Nothing special-cases a protocol name; one function scores every row. The whole model, including the
comparables table and the chain premiums, is printed inside the dashboard under **Method**.

## Layout

```
main.ts                 read snapshot → board.json, data.js, dashboard/, screenshots/, dossier.json
lib/model.ts            valuation, readiness, farm plans, the board, the gate's own check
vendor/makefun-board.ts the kit's dossier builder, byte for byte
dashboard/              index.html, app.css, app.js — static, no network, no framework
screenshots/            board, detail, filtered (rendered from dashboard/ in a headless browser)
```

## Honest limits

The snapshot carries no revenue, no float, no unlock schedule and no team. A multiple on TVL is a
proxy for those, which is why the board gives a range and why the range is the widest thing in it.
Implied value is this entry's own claim, not make.fun's, and not a forecast.

MIT licensed.
