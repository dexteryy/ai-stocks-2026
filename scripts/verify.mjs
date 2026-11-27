import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { runInNewContext } from 'node:vm';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const read = path => readFile(resolve(root, path), 'utf8');
const page = await read('dist/index.html');
const data = JSON.parse(await read('src/market-data.json'));
const research = JSON.parse(await read('src/research.json'));
const content = JSON.parse(await read('src/content.json'));
const english = JSON.parse(await read('src/content.en.json'));
const embedded = id => JSON.parse(page.match(new RegExp(`<script id="${id}" type="application/json">([\\s\\S]*?)</script>`))[1]);
assert.deepEqual(embedded('public-data'), data);
assert.deepEqual(embedded('public-research'), research);
assert.deepEqual(embedded('public-content'), { zh: content, en: english });
assert.deepEqual((await readdir(resolve(root, 'dist'))).sort(), ['404.html', '_headers', 'index.html']);
assert.deepEqual(Object.keys(data).sort(), ['asOf', 'assets', 'dates', 'dollarVolumes', 'endDate', 'phases', 'series']);
assert.equal(data.assets.length, 78);
assert.equal(data.endDate, data.dates.at(-1));
assert.equal(data.asOf, data.endDate + ' close');
const exchangeHolidays = new Set(['2026-07-03', '2026-09-07', '2026-11-26']);
const tradingDates = [];
const day = new Date('2026-06-30');
while (day <= new Date(data.endDate)) {
  const iso = day.toISOString().slice(0, 10);
  if (day.getUTCDay() % 6 !== 0 && !exchangeHolidays.has(iso)) tradingDates.push(iso);
  day.setUTCDate(day.getUTCDate() + 1);
}
assert.deepEqual(data.dates, tradingDates);
assert.ok(data.dates.includes('2026-11-25'));
const endpoints = ['2026-06-30', '2026-07-29', '2026-10-06', '2026-11-20', data.endDate];
const index = date => data.dates.indexOf(date);
assert.deepEqual(data.phases, endpoints.slice(1).map((endDate, i) => ({
  id: 'p' + (i + 1), startDate: endpoints[i], endDate, sessions: index(endDate) - index(endpoints[i])
})));
assert.equal(data.dates[index(endpoints[3]) + 1], '2026-11-23');

const fields = ['ticker', 'name', 'groups', 'kind', 'priceDate', 'phaseReturns', 'total', 'vol', 'mdd', 'phase3Mdd', 'corrNvda', 'betaNvda', 'upCapture', 'downCapture', 'riskDays', 'upDays', 'downDays', 'medianDollarVolume20'].sort();
const byTicker = new Map(data.assets.map(a => [a.ticker, a]));
assert.equal(byTicker.size, data.assets.length);
for (const table of [data.series, data.dollarVolumes]) assert.deepEqual(Object.keys(table).sort(), [...byTicker.keys()].sort());

const closeReturn = (prices, start, end) => prices[start] == null || prices[end] == null ? null : (prices[end] / prices[start] - 1) * 100;
const near = (actual, expected, label) => {
  if (expected == null) assert.equal(actual, expected, label);
  else assert.ok(Number.isFinite(actual) && Math.abs(actual - expected) < 0.00006, `${label}: ${actual} vs ${expected}`);
};
const mean = values => values.reduce((sum, value) => sum + value, 0) / values.length;
const median = values => {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = (sorted.length - 1) / 2;
  return (sorted[Math.floor(middle)] + sorted[Math.ceil(middle)]) / 2;
};
function drawdown(prices) {
  let peak = 0, result = 0;
  for (const value of prices) {
    if (value == null) continue;
    peak = Math.max(peak, value);
    result = Math.min(result, (value / peak - 1) * 100);
  }
  return result;
}
function dailyReturns(prices) {
  return prices.slice(1).map((price, i) => closeReturn(prices, i, i + 1));
}
function pairedRisk(first, second) {
  const pairs = first.flatMap((value, i) => value == null || second[i] == null ? [] : [[value, second[i]]]);
  const meanFirst = mean(pairs.map(([a]) => a)), meanSecond = mean(pairs.map(([, b]) => b));
  const ssFirst = pairs.reduce((sum, [a]) => sum + (a - meanFirst) ** 2, 0);
  const ssSecond = pairs.reduce((sum, [, b]) => sum + (b - meanSecond) ** 2, 0);
  const cross = pairs.reduce((sum, [a, b]) => sum + (a - meanFirst) * (b - meanSecond), 0);
  const up = pairs.filter(([, b]) => b > 0), down = pairs.filter(([, b]) => b < 0);
  const capture = group => group.length ? 100 * mean(group.map(([a]) => a)) / mean(group.map(([, b]) => b)) : null;
  return {
    vol: Math.sqrt(ssFirst * 252 / (pairs.length - 1)),
    corrNvda: cross / Math.sqrt(ssFirst * ssSecond),
    betaNvda: cross / ssSecond,
    upCapture: capture(up), downCapture: capture(down),
    riskDays: pairs.length, upDays: up.length, downDays: down.length
  };
}
const nvda = byTicker.get('NVDA');
const benchmarkPrices = data.series.NVDA;
const benchmarkReturns = dailyReturns(benchmarkPrices);
for (const asset of data.assets) {
  const { ticker, groups, phaseReturns } = asset;
  assert.deepEqual(Object.keys(asset).sort(), fields);
  assert.equal(asset.priceDate, data.endDate);
  assert.ok(['equity', 'etf'].includes(asset.kind));
  assert.ok(groups.length > 0 && new Set(groups).size === groups.length);
  assert.ok(groups.every(group => Object.hasOwn(content.groups, group)));
  const prices = data.series[ticker], volume = data.dollarVolumes[ticker];
  assert.equal(prices.length, data.dates.length);
  assert.equal(volume.length, data.dates.length);
  assert.ok(prices.every(price => price === null || Number.isFinite(price) && price > 0));
  assert.ok(volume.every(value => value === null || Number.isFinite(value) && value >= 0));
  const firstAvailable = prices.findIndex(price => price !== null);
  assert.ok(firstAvailable >= 0 && prices.slice(firstAvailable).every(price => price !== null));
  assert.equal(phaseReturns.length, data.phases.length);
  data.phases.forEach(({ startDate, endDate, id }, i) =>
    near(phaseReturns[i], closeReturn(prices, index(startDate), index(endDate)), `${ticker} ${id}`)
  );
  near(asset.total, closeReturn(prices, 0, prices.length - 1), `${ticker} total`);
  near(asset.mdd, drawdown(prices), `${ticker} drawdown`);
  near(asset.phase3Mdd, drawdown(prices.slice(index(endpoints[2]), index(endpoints[3]) + 1)), `${ticker} phase 3 drawdown`);
  const risk = pairedRisk(dailyReturns(prices), benchmarkReturns);
  for (const [key, result] of Object.entries(risk)) near(asset[key], result, `${ticker} ${key}`);
  const recentLiquidity = volume.slice(-20);
  near(asset.medianDollarVolume20, recentLiquidity.every(v => v != null) ? median(recentLiquidity) : null, `${ticker} liquidity`);
}
assert.ok(Object.keys(content.groups).every(group => data.assets.some(asset => asset.groups.includes(group))));
const leafPaths = (value, prefix = '') => Object.entries(value).flatMap(([key, item]) => {
  const path = prefix ? `${prefix}.${key}` : key;
  return item && typeof item === 'object' ? leafPaths(item, path) : [path];
});
assert.deepEqual(leafPaths(english).sort(), leafPaths(content).sort(), 'Translation keys must match');
for (const language of [content, english]) {
  for (const match of page.matchAll(/data-(?:copy|aria-copy|title-copy)="([^"]+)"/g)) {
    let value = language;
    for (const key of match[1].split('.')) value = value[key];
    assert.equal(typeof value, 'string', match[1]);
  }
  assert.deepEqual(Object.keys(language.assetNames).sort(), data.assets.map(a => a.ticker).sort());
}
for (const [key, value] of Object.entries(english)) {
  if (key === 'languageButton' || key === 'switchLanguage') continue;
  assert.ok(!/[\u3400-\u9fff]/.test(JSON.stringify(value)), `Untranslated English copy: ${key}`);
}
const localeCode = await read('src/i18n.js');
const locale = runInNewContext(localeCode + '\n({ resolveLanguage, loadLanguagePreference, saveLanguagePreference })');
for (const [saved, devices, expected] of [
  [null, [], 'zh'], [null, ['zh-CN'], 'zh'], [null, ['zh-TW'], 'zh'],
  [null, ['zh-Hant-HK'], 'zh'], [null, ['en-US', 'zh-CN'], 'en'],
  [null, ['ja-JP'], 'en'], [null, ['', 'zh-Hans'], 'zh'],
  ['en', ['zh-CN'], 'en'], ['zh', ['en-US'], 'zh'], ['invalid', ['en'], 'en']
]) assert.equal(locale.resolveLanguage(saved, devices), expected);
let savedValue = null;
const stored = runInNewContext(localeCode + '\n({ loadLanguagePreference, saveLanguagePreference })', {
  localStorage: {
    getItem(key) { assert.equal(key, 'ai-equity-language'); return savedValue; },
    setItem(key, value) { assert.equal(key, 'ai-equity-language'); savedValue = value; }
  }
});
stored.saveLanguagePreference('en');
assert.equal(stored.loadLanguagePreference(), 'en');
assert.equal(locale.loadLanguagePreference(), null);
assert.doesNotThrow(() => locale.saveLanguagePreference('zh'));
const blocked = runInNewContext(localeCode + '\n({ loadLanguagePreference, saveLanguagePreference })', {
  get localStorage() { throw new Error('Storage blocked'); }
});
assert.equal(blocked.loadLanguagePreference(), null);
assert.doesNotThrow(() => blocked.saveLanguagePreference('en'));
assert.ok(!/[^\x00-\x7F]/.test(page), 'Generated HTML must be ASCII');
assert.ok(!/market_value_usd|nav_weight_pct|acc_id|account_id|cost_basis|\/Users\//i.test(page));
assert.ok(!/<(?:script|iframe)[^>]*src=/.test(page));
assert.ok(!/fetch\(|XMLHttpRequest|WebSocket|sendBeacon|document\.cookie/.test(page));
assert.equal((page.match(/localStorage\./g) || []).length, 2, 'Only the language preference may use local storage');
assert.ok(page.includes('href="https://github.com/dexteryy/ai-stocks-2026"'));
assert.ok(page.includes('href="https://x.com/dexteryy"'));
assert.ok(!Object.hasOwn(content, 'sources'));
assert.ok(page.includes("connect-src 'none'"));
assert.ok(data.assets.some(a => a.ticker === 'KXIAY'));
assert.equal(data.endDate, data.dates.at(-1));
assert.equal(data.asOf, data.endDate + ' close');
assert.ok(!/\b(?:shares|watchlist|held|isNew|portfolio|position)\b/i.test(JSON.stringify(data)));
const comparables = data.assets.filter(a => a.total !== null);
assert.equal(research.summary.universeCount, byTicker.size);
assert.equal(research.summary.fullCount, comparables.length);
assert.equal(research.summary.positiveCount, comparables.filter(a => a.total > 0).length);
assert.equal(research.summary.aboveNvdaCount, comparables.filter(a => a.total > nvda.total).length);
near(research.summary.median, median(comparables.map(a => a.total)), 'Full-period median');
for (const [i, phase] of research.phases.entries()) {
  assert.equal(phase.id, data.phases[i].id);
  const returns = data.assets.map(a => a.phaseReturns[i]).filter(v => v !== null);
  assert.equal(phase.n, returns.length);
  assert.equal(phase.positiveCount, returns.filter(value => value > 0).length);
  assert.equal(phase.aboveNvdaCount, returns.filter(value => value > nvda.phaseReturns[i]).length);
  near(phase.median, median(returns), `${phase.id} median`);
  near(phase.nvdaReturn, nvda.phaseReturns[i], `${phase.id} benchmark`);
}
assert.deepEqual(research.groups.map(group => group.group), Object.keys(content.groups));
for (const group of research.groups) {
  const members = data.assets.filter(asset => asset.groups.includes(group.group));
  assert.equal(group.totalN, members.length);
  for (let i = 0; i < data.phases.length; i++) {
    const returns = members.map(asset => asset.phaseReturns[i]).filter(value => value !== null);
    assert.equal(group.phaseCounts[i], returns.length);
    near(group.phaseMedian[i], median(returns), `${group.group} phase ${i + 1} median`);
  }
}

const short = research.shortPhase;
const first = index(endpoints[3]), middle = index(short.firstDate), last = index(data.endDate);
assert.equal(middle, first + 1);
const firstDayGainers = data.assets.map(a => a.ticker).filter(t => closeReturn(data.series[t], first, middle) > 0);
assert.equal(short.firstDayWinners, firstDayGainers.length);
assert.equal(short.firstDayWinnersStillPositive, firstDayGainers.filter(t => closeReturn(data.series[t], first, last) > 0).length);
assert.equal(short.firstDayWinnersLowerAfterward, firstDayGainers.filter(t => closeReturn(data.series[t], middle, last) < 0).length);
for (const [key, start, end] of [['firstDay', first, middle], ['followingDays', middle, last]]) {
  const returns = data.assets.map(a => closeReturn(data.series[a.ticker], start, end));
  const benchmark = closeReturn(benchmarkPrices, start, end);
  assert.equal(short[key].n, returns.length);
  assert.equal(short[key].positiveCount, returns.filter(v => v > 0).length);
  assert.equal(short[key].aboveNvdaCount, returns.filter(v => v > benchmark).length);
  near(short[key].median, median(returns), `${key} median`);
  near(short[key].nvdaReturn, benchmark, `${key} benchmark`);
}
const { parameters } = research;
const scenarioIds = ['offensive', 'balanced', 'diversifying'];
function eligibleAt(kind, signal) {
  return data.assets.filter(asset => {
    const { ticker } = asset;
    if (asset.kind !== kind || ticker === 'NVDA' || asset.phaseReturns[1] == null) return false;
    const risk = pairedRisk(dailyReturns(data.series[ticker].slice(0, signal + 1)), benchmarkReturns.slice(0, signal));
    const volumes = data.dollarVolumes[ticker].slice(signal - parameters.liquidityDays + 1, signal + 1);
    return risk.riskDays >= parameters.minRiskDays && risk.upDays >= parameters.minDirectionDays && risk.downDays >= parameters.minDirectionDays
      && volumes.length === parameters.liquidityDays && volumes.every(v => v != null) && median(volumes) >= parameters.minMedianDollarVolume;
  });
}
for (const [scope, kind] of [['equities', 'equity'], ['etfs', 'etf']]) {
  const eligible = new Set(eligibleAt(kind, last).map(asset => asset.ticker));
  assert.deepEqual(research.screens[scope].map(screen => screen.id), scenarioIds);
  for (const screen of research.screens[scope]) {
    assert.equal(screen.eligibleCount, eligible.size);
    assert.equal(screen.candidates.length, Math.min(parameters.rankSlots, eligible.size));
    assert.equal(new Set(screen.candidates).size, screen.candidates.length);
    for (const [i, ticker] of screen.candidates.entries()) {
      assert.ok(eligible.has(ticker));
      assert.ok(screen.scores[ticker] > 0 && screen.scores[ticker] <= 100);
      if (i > 0) assert.ok(screen.scores[screen.candidates[i - 1]] >= screen.scores[ticker]);
    }
  }
}

const expectedRuns = {
  current: [data.endDate, '2026-10-07'],
  holdout: ['2026-10-06', '2026-10-07'],
  publishedUniverse: ['2026-10-30', '2026-11-02']
};
assert.deepEqual(Object.keys(research.portfolios).sort(), Object.keys(expectedRuns).sort());
for (const [key, [signalDate, entryDate]] of Object.entries(expectedRuns)) {
  const run = research.portfolios[key];
  const signal = index(signalDate), entry = index(entryDate);
  assert.equal(run.signalDate, signalDate);
  assert.equal(run.entryDate, entryDate);
  assert.equal(run.endDate, data.endDate);
  if (key !== 'current') assert.equal(entry, signal + 1);
  const eligible = eligibleAt('equity', signal).map(asset => asset.ticker).sort();
  assert.deepEqual(run.scenarios.map(scenario => scenario.id), [...scenarioIds, 'equal-weight', 'nvda']);
  for (const scenario of run.scenarios) {
    const { weights, id, metrics, phaseReturns } = scenario;
    const tickers = weights.map(({ ticker }) => ticker);
    assert.equal(new Set(tickers).size, tickers.length);
    near(weights.reduce((sum, asset) => sum + asset.weight, 0), 100, `${key} ${id} sum of weights`);
    if (id === 'nvda') assert.deepEqual(weights, [{ ticker: 'NVDA', weight: 100 }]);
    else if (id === 'equal-weight') {
      assert.deepEqual([...tickers].sort(), eligible);
      for (const asset of weights) near(asset.weight, 100 / eligible.length, `${key} equal-weight allocation`);
    } else {
      assert.deepEqual(weights.map(asset => asset.weight), parameters.weightTemplates[id]);
      assert.ok(tickers.every(ticker => eligible.includes(ticker)));
      for (const group of Object.keys(content.groups)) {
        assert.ok(tickers.filter(ticker => byTicker.get(ticker).groups.includes(group)).length <= parameters.maxPerGroup);
      }
      tickers.forEach((ticker, i) => {
        const a = dailyReturns(data.series[ticker].slice(0, signal + 1));
        for (const other of tickers.slice(i + 1)) {
          const b = dailyReturns(data.series[other].slice(0, signal + 1));
          assert.ok(Math.abs(pairedRisk(a, b).corrNvda) <= parameters.maxAbsPairCorr + 0.000001);
        }
      });
    }
    const values = data.dates.slice(entry).map((_, day) => weights.reduce((sum, asset) => {
      const prices = data.series[asset.ticker];
      return sum + asset.weight * prices[entry + day] / prices[entry];
    }, 0));
    const boundary = index(endpoints[3]) - entry;
    assert.equal(metrics.sessions, values.length - 1);
    assert.deepEqual(phaseReturns.slice(0, 2), [null, null]);
    near(phaseReturns[2], closeReturn(values, 0, boundary), `${key} ${id} through phase 3`);
    near(phaseReturns[3], closeReturn(values, boundary, values.length - 1), `${key} ${id} phase 4`);
    near(metrics.total, closeReturn(values, 0, values.length - 1), `${key} ${id} total`);
    near(metrics.mdd, drawdown(values), `${key} ${id} drawdown`);
    const risk = pairedRisk(dailyReturns(values), benchmarkReturns.slice(entry));
    for (const metric of ['vol', 'corrNvda', 'betaNvda', 'upCapture', 'downCapture']) near(metrics[metric], risk[metric], `${key} ${id} ${metric}`);
    near(scenario.effectiveNames, 1 / weights.reduce((sum, asset) => sum + (asset.weight / 100) ** 2, 0), `${key} ${id} effective security count`);
  }
}
assert.ok(!data.assets.some(a => ['ARKQ', 'CABZ', 'HUMN', 'KOID', 'KTOS', 'PDYN', 'TSLA', 'TEAM', 'ARKX', 'EUAD', 'JEDI'].includes(a.ticker)));
assert.equal(Object.keys(content.groups).length, 8);
assert.equal(data.assets.filter(a => a.kind === 'etf').length, 19);
assert.ok(!/14:50|d2Close|lastIsLive/.test(page));
assert.ok(!/three market phases|what changed after october 30|rebound profit retained/i.test(page));
console.log(`Verified public data boundary, ${data.assets.length} securities, four phase returns, independent model trade windows, and portfolio paths.`);
