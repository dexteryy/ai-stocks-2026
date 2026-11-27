# AI Equity Field Notes

A bilingual research page comparing 78 AI-related US-traded stocks, ADRs, and ETFs with NVIDIA across four market phases. The analysis covers upside response, drawdown, security selection, and portfolio simulations.

[Live site](https://ai-stocks-2026.dexmage.com)

## Explore

- Daily closing paths and phase endpoints share the same date windows and starting value of 100.
- The explorer supports overlapping categories, ticker and name search, sorting, absolute returns, and percentage-point differences versus NVDA.
- Select securities to compare their curves against NVIDIA. Each security has a detail view with daily risk metrics.
- Analysis shows market breadth, category medians, an interactive risk and return scatterplot, separate stock and ETF screens, and fixed-unit allocation simulations.
- CSV export includes all four phase returns, date boundaries, returns and risk metrics.
- The page follows the device language in Chinese or English. The explicit language switch preserves active controls and is saved locally.

## Run locally

Requires Node.js 22 or later. There are no third-party build or runtime dependencies.

```sh
npm test
```

Open `dist/index.html` directly in a browser. Styles, scripts, translations, market data, and analysis are embedded in the file.

## Deploy

Cloudflare Pages uses `main` for production, runs `npm test`, and serves `dist` at `ai-stocks-2026.dexmage.com`.

## Data and phases

The snapshot ends at the November 25, 2026 US regular-session close. Every phase uses common closing prices, and its daily returns begin after the start close.

| Phase | Starting close | Ending close | Daily returns |
| --- | --- | --- | ---: |
| 1. Initial pullback | June 30 | July 29 | 20 |
| 2. Summer-to-fall rebound | July 29 | October 6 | 48 |
| 3. Deep drawdown | October 6 | November 20 | 33 |
| 4. Late-November rebound | November 20 | November 25 | 3 |

The November 23 session is the first observation in phase 4. Its gains are measured from the November 20 close. Missing starting prices remain missing in the table, and later listings are rebased at the first available close in charts. Phase breadth and category medians use securities with prices at both endpoints. Category memberships overlap.

Closing prices are adjusted prices from [Stock Analysis historical data](https://stockanalysis.com/stocks/nvda/history/), which attributes them to S&P Global Market Intelligence. Listed closing prices were cross-checked against [Nasdaq historical quotes](https://www.nasdaq.com/market-activity/stocks/nvda/historical). KXIAY is an OTC ADR with a [Deutsche Bank depositary quote](https://adr.db.com/drwebrebrand/dr-universe/dr_details.html?identifier=12388).

## Research methodology

Volatility is the sample standard deviation of paired available daily returns times the square root of 252. Closing drawdown is the largest loss from a running closing-price peak. Correlation is Pearson correlation over paired daily returns. Beta is the covariance with NVDA divided by NVDA's daily return variance. Up-day and down-day capture divide the security's mean return by NVDA's mean return on dates when NVDA rose or fell, respectively.

The screens rank stocks and ADRs separately from ETFs. Eligibility requires both phase 2 endpoints, at least 40 paired returns with NVDA including at least 10 in each direction, and 20 observed daily traded-value estimates with a median of at least USD 5 million. A score is a weighted average of percentile ranks within the eligible peer group. The page exposes the weights. Risk-window sensitivity uses the latest 60 sessions with phase 2 returns held fixed.

The allocations use the first four qualifying stocks or ADRs in rank order, at most two members of any shared category, and absolute pairwise daily correlation of at most 0.85 in the screening window. The upside weighting is 35/25/20/20 percent. Balanced and diversification allocations start equally weighted. The baselines are all eligible stocks and ADRs assigned equal initial weights and a standalone NVDA comparison. Initial weights are converted to fixed units. Simulated paths allow weights to drift with prices.

The same-sample replay applies weights selected at the November 25 close to the October 7 to November 25 evaluation period. The earlier-information holdout uses the October 6 signal and October 7 simulated entry, with the currently curated universe. A shorter check uses the October 30 signal after the universe was fixed and November 2 entry. The evaluations overlap and the ranking rules were designed in hindsight. All simulations use adjusted closing prices and omit trading costs, slippage, and taxes.

## Repository layout

- `src/page.html`, `src/styles.css` and `src/app.js` render the explorer and price charts.
- `src/research.js` renders the quantitative analysis and allocation dashboard.
- `src/content.json` and `src/content.en.json` contain Chinese and English labels and copy.
- `src/market-data.json` contains public prices, traded-value estimates, and derived metrics.
- `src/research.json` contains aggregate research, screens, and simulations.
- `scripts/build.mjs` and `scripts/verify.mjs` build and verify the standalone page.
- `public/` contains static hosting headers and the 404 page.

## Public data boundary

The page contains public security metadata, market observations, calculated metrics, and illustrative model weights. It has no brokerage or account records, personal holdings, credentials, trackers, or external runtime requests. The selected language is stored only on the device.
