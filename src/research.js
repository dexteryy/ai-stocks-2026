const researchView = { sample: 'equities', axis: 0, screen: 'balanced', portfolio: 'balanced' };
const screenIds = ['offensive', 'balanced', 'diversifying'];
const sampleIds = ['equities', 'etfs'];
const replayColors = ['#137c70', '#776397', '#172b2c'];
const replayBaselines = ['equal-weight', 'nvda'];

function researchOptions(options, current, attribute) {
  return options.map(([value, label]) => `<button type="button" data-${attribute}="${value}" aria-pressed="${value === current}">${esc(label)}</button>`).join('');
}

function researchTable(columns, rows) {
  const heading = columns.map((label, index) => `<th scope="col" class="${index ? 'numeric-cell' : ''}">${esc(label)}</th>`).join('');
  return `<table class="research-table"><thead><tr>${heading}</tr></thead><tbody>${rows.join('')}</tbody></table>`;
}

function metricCell(value, units = 'return', field = '') {
  const formats = { return: pct, percent: plain, number: decimalMetric, dollars: compactDollars };
  return `<td class="numeric-cell ${units === 'return' ? sign(value) : ''}" data-metric="${field}">${formats[units](value)}</td>`;
}

function decimalMetric(value) {
  return value == null ? '\u2014' : value.toFixed(2);
}

function compactDollars(value) {
  if (value == null) return '\u2014';
  return new Intl.NumberFormat(language === 'zh' ? 'zh-CN' : 'en-US', {
    style: 'currency', currency: 'USD', notation: 'compact', maximumFractionDigits: 1
  }).format(value);
}

function scenarioName(id) {
  return copy.research.scenarioNames[id === 'equal-weight' ? 'equalWeight' : id];
}

function fillResearchText(id, template, values = {}) {
  q(id).textContent = fillCopy(template, { ...snapshotCopy, ...values });
}

function renderRegimes() {
  const labels = copy.research;
  const phase3 = research.phases[2], phase4 = research.phases[3];
  const { fullCount, median, nvdaReturn } = research.summary;
  fillResearchText('#research-intro', labels.intro, { fullCount, totalMedian: pct(median), nvdaTotal: pct(nvdaReturn) });
  fillResearchText('#regime-body', labels.regimeBody, {
    phase4N: phase4.n, phase4Up: phase4.positiveCount, phase4Above: phase4.aboveNvdaCount,
    phase4Median: pct(phase4.median), phase4Benchmark: pct(phase4.nvdaReturn), phase3Median: pct(phase3.median),
    phase3Benchmark: pct(phase3.nvdaReturn), phase3Drawdown: pct(nvda.phase3Mdd)
  });
  q('#phase-breadth').innerHTML = research.phases.map((phase, index) => {
    const share = (count, label) => `<div class="breadth-item"><span>${esc(label)}</span><strong>${count}/${phase.n}</strong><i aria-hidden="true" style="--share:${count / phase.n * 100}%"></i></div>`;
    return `<section class="breadth-card" data-phase="${phase.id}">
      <h4>${esc(copy.phaseNames[index])}</h4><p>${esc(dateRange(phaseWindows[index]))}</p>
      ${share(phase.positiveCount, labels.breadthUp)}${share(phase.aboveNvdaCount, labels.breadthAbove)}
      <div class="breadth-median"><span>${esc(labels.breadthMedian)}</span><strong class="${sign(phase.median)}">${pct(phase.median)}</strong></div>
    </section>`;
  }).join('');
  const short = research.shortPhase;
  const periods = [[labels.firstReboundDay, short.firstDay], [labels.followingReboundDays, short.followingDays]];
  q('#short-rebound').innerHTML = periods.map(([name, stats]) => `<article>
    <h4>${esc(name)}</h4><span class="${sign(stats.nvdaReturn)}"><b>${pct(stats.nvdaReturn, 2)}</b> NVDA</span>
    <span>${esc(labels.breadthMedian)} <b class="${sign(stats.median)}">${pct(stats.median)}</b></span>
    <span>${esc(labels.breadthUp)} <b>${stats.positiveCount}/${stats.n}</b></span></article>`).join('');
  const p4Leaders = assets.filter(asset => asset.p4 > nvda.p4).map(asset => asset.ticker);
  fillResearchText('#short-rebound-note', labels.shortNote, {
    dayWinners: short.firstDayWinners, lower: short.firstDayWinnersLowerAfterward,
    positive: short.firstDayWinnersStillPositive, leaders: p4Leaders.join(' / ')
  });
  q('#group-regimes').innerHTML = researchTable([labels.regimeGroup, ...copy.matrixHead.slice(0, 4)], research.groups.map(group => {
    const cells = group.phaseMedian.map((value, index) => {
      const alpha = Math.min(.24, Math.abs(value) / 230);
      return `<td class="numeric-cell regime-value ${sign(value)}" data-metric="p${index + 1}" style="--cell-wash:rgba(${value >= 0 ? '19,124,112' : '184,94,71'},${alpha})">
        <strong>${pct(value)}</strong><small>n=${group.phaseCounts[index]}</small></td>`;
    });
    return `<tr><th scope="row"><i class="category-dot" style="background:${groupColor(group.group)}"></i>${esc(copy.groups[group.group])}</th>${cells.join('')}</tr>`;
  }));
}

function renderScreen() {
  const labels = copy.research;
  const models = research.screens[researchView.sample];
  const screen = models.find(model => model.id === researchView.screen);
  const parameters = research.parameters;
  q('#research-sample').innerHTML = researchOptions(sampleIds.map((id, index) => [id, labels.sampleLabels[index]]), researchView.sample, 'sample');
  q('#research-axes').innerHTML = researchOptions(labels.axesLabels.map((label, index) => [index, label]), researchView.axis, 'axis');
  q('#screen-options').innerHTML = researchOptions(screenIds.map(id => [id, labels.screenNames[id]]), researchView.screen, 'screen');
  fillResearchText('#screen-body', labels.screenBody);
  fillResearchText('#screen-rules', labels.screenRules[screen.id] + ' ' + labels.eligible, {
    eligible: screen.eligibleCount,
    minDays: parameters.minRiskDays, minVolume: compactDollars(parameters.minMedianDollarVolume),
    minDirectionDays: parameters.minDirectionDays, liquidityDays: parameters.liquidityDays
  });
  const weightedRanks = Object.entries(parameters.rankingWeights[screen.id])
    .map(([key, weight]) => `${labels.rankMetrics[key]} ${plain(weight * 100, 0)}`).join(' / ');
  fillResearchText('#screen-method-body', labels.screenMethodBody, { weightedRanks });
  const rows = screen.candidates.map(ticker => {
    const asset = byTicker[ticker];
    const cells = [
      metricCell(screen.scores[ticker], 'number', 'score'),
      metricCell(asset.upCapture, 'percent', 'upCapture'),
      metricCell(asset.downCapture, 'percent', 'downCapture'),
      metricCell(asset.p2, 'return', 'p2'),
      metricCell(asset.phase3Mdd, 'return', 'phase3Mdd'),
      metricCell(asset.p4, 'return', 'p4'),
      metricCell(asset.vol, 'percent', 'vol'),
      metricCell(asset.corrNvda, 'number', 'corrNvda'),
      metricCell(asset.medianDollarVolume20, 'dollars', 'dollarVolume')
    ];
    return `<tr data-ticker="${ticker}"><th scope="row">${assetLabel(asset)}</th>${cells.join('')}</tr>`;
  });
  q('#screen-table').innerHTML = researchTable(labels.screenColumns, rows);
  const stability = research.stability.find(row => row.id === screen.id);
  q('#stability-note').hidden = researchView.sample !== 'equities' || !stability;
  if (stability) fillResearchText('#stability-note', labels.stability, {
    recentDays: parameters.recentRiskDays, retained: stability.overlapCount, top: stability.topCount,
    rankCorr: decimalMetric(stability.spearman)
  });
  renderResearchScatter();
}

function plotExtent(values) {
  const low = Math.min(...values), high = Math.max(...values);
  const interval = (high - low) / 4 || 1;
  const scale = 10 ** Math.floor(Math.log10(interval));
  const step = ([1, 2, 5, 10].find(factor => factor * scale >= interval) || 10) * scale;
  const min = Math.floor(low / step) * step;
  const max = Math.max(Math.ceil(high / step) * step, min + step);
  const ticks = Array.from({ length: Math.round((max - min) / step) + 1 }, (_, index) => min + index * step);
  return { min, max, ticks };
}

function renderResearchScatter() {
  const svg = q('#research-scatter');
  const width = q('#scatter-box').clientWidth, height = width < 600 ? 315 : 390;
  if (width < 100) return;
  const labels = copy.research, axis = researchView.axis;
  const [xKey, yKey] = axis === 0 ? ['phase3Mdd', 'upCapture'] : ['betaNvda', 'p4'];
  const kind = researchView.sample === 'equities' ? 'equity' : 'etf';
  const shown = assets.filter(a => a.kind === kind && a.ticker !== 'NVDA' && a[xKey] != null && a[yKey] != null);
  const points = [...shown, nvda];
  const xExtent = plotExtent(points.map(a => a[xKey])), yExtent = plotExtent(points.map(a => a[yKey]));
  const margin = { left: 46, right: 18, top: 40, bottom: 54 };
  const right = width - margin.right, bottom = height - margin.bottom;
  const x = value => margin.left + (value - xExtent.min) / (xExtent.max - xExtent.min) * (right - margin.left);
  const y = value => bottom - (value - yExtent.min) / (yExtent.max - yExtent.min) * (bottom - margin.top);
  const tick = value => Number(value.toFixed(2));
  const referenceX = x(nvda[xKey]), referenceY = y(nvda[yKey]);
  const gridX = xExtent.ticks.map(value => `<line x1="${x(value)}" x2="${x(value)}" y1="${margin.top}" y2="${bottom}" stroke="#d8ded6"/><text x="${x(value)}" y="${bottom + 20}" text-anchor="middle">${tick(value)}</text>`);
  const gridY = yExtent.ticks.map(value => `<line x1="${margin.left}" x2="${right}" y1="${y(value)}" y2="${y(value)}" stroke="#d8ded6"/><text x="${margin.left - 8}" y="${y(value) + 4}" text-anchor="end">${tick(value)}</text>`);
  const markers = points.map(a => {
    const benchmark = a.ticker === 'NVDA', fill = benchmark ? colors.NVDA : groupColor(a.groups[0]);
    const detail = `${a.ticker} / ${assetName(a)} | ${labels.axisX[axis]}: ${decimalMetric(a[xKey])} | ${labels.axisY[axis]}: ${decimalMetric(a[yKey])}`;
    return `<circle data-detail="${a.ticker}" data-x="${a[xKey]}" data-y="${a[yKey]}" data-phase4="${a.p4}" cx="${x(a[xKey])}" cy="${y(a[yKey])}" r="${benchmark ? 6 : 4.5}" fill="${fill}" fill-opacity=".85" stroke="var(--paper)" stroke-width="1" tabindex="0" role="button" aria-label="${esc(detail)}"><title>${esc(detail)}</title></circle>`;
  });
  svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
  svg.style.height = height + 'px';
  svg.innerHTML = `<text x="${margin.left}" y="18" class="axis-label">${esc(labels.axisY[axis])}</text>
    <text x="${(margin.left + right) / 2}" y="${height - 6}" text-anchor="middle" class="axis-label">${esc(labels.axisX[axis])}</text>
    ${gridX.join('')}${gridY.join('')}
    <path d="M${referenceX},${margin.top} V${bottom} M${margin.left},${referenceY} H${right}" stroke="#172b2c" opacity=".4" fill="none"/>
    ${markers.join('')}
    <text x="${referenceX + (referenceX > right - 40 ? -8 : 8)}" y="${referenceY - 8}" text-anchor="${referenceX > right - 40 ? 'end' : 'start'}" class="scatter-benchmark">NVDA</text>`;
}

function weightSummary(id, weights) {
  return id === 'equal-weight' ? weights.length + ' \u00d7 ' + plain(100 / weights.length)
    : weights.map(({ ticker, weight }) => ticker + ' ' + plain(weight, 0)).join(' / ');
}

function allocationRows(run, withWeights = false) {
  return run.scenarios.map(scenario => {
    const { id, phaseReturns, metrics, weights } = scenario;
    const style = id === 'nvda' ? 'benchmark-row' : id === researchView.portfolio ? 'chosen-model' : '';
    const composition = withWeights ? `<td class="allocation-composition">${weightSummary(id, weights)}</td>` : '';
    return `<tr class="${style}" data-portfolio-row="${id}"><th scope="row">${esc(scenarioName(id))}</th>
      ${metricCell(phaseReturns[2], 'return', 'p3')}${metricCell(phaseReturns[3], 'return', 'p4')}${metricCell(metrics.total, 'return', 'total')}
      ${metricCell(metrics.vol, 'percent', 'vol')}${metricCell(metrics.mdd, 'return', 'mdd')}${metricCell(metrics.corrNvda, 'number', 'corrNvda')}
      ${metricCell(metrics.betaNvda, 'number', 'betaNvda')}${metricCell(metrics.upCapture, 'percent', 'upCapture')}${metricCell(metrics.downCapture, 'percent', 'downCapture')}
      ${composition}</tr>`;
  });
}

function replayDates(run) {
  return { signal: shortDate(run.signalDate), entry: shortDate(run.entryDate), end: shortDate(run.endDate) };
}

function renderAllocation() {
  const labels = copy.research;
  const current = research.portfolios.current, holdout = research.portfolios.holdout;
  const scenario = current.scenarios.find(item => item.id === researchView.portfolio);
  const largestGroup = [...scenario.primaryExposures].sort((a, b) => b.weight - a.weight)[0];
  const { maxPerGroup, maxAbsPairCorr } = research.parameters;
  q('#portfolio-options').innerHTML = researchOptions(screenIds.map(id => [id, scenarioName(id)]), researchView.portfolio, 'portfolio');
  q('#portfolio-weights').innerHTML = scenario.weights.map(({ ticker, weight }) => {
    return `<div class="allocation-weight" data-weight-ticker="${ticker}" data-weight="${weight}">${assetLabel(byTicker[ticker])}
      <span class="weight-track" aria-hidden="true"><i style="width:${weight}%"></i></span><strong>${plain(weight)}</strong></div>`;
  }).join('');
  const legend = [scenario.id, ...replayBaselines];
  q('#portfolio-legend').innerHTML = legend.map((id, index) => `<span><i style="background:${replayColors[index]}"></i>${esc(scenarioName(id))}</span>`).join('');
  const replayColumns = labels.portfolioColumns.map((label, index) => index === 3 ? labels.replayReturn : label);
  q('#portfolio-metrics').innerHTML = researchTable(replayColumns, allocationRows(current));
  q('#holdout-table').innerHTML = researchTable([...labels.portfolioColumns, labels.holdoutComposition], allocationRows(holdout, true));
  fillResearchText('#allocation-body', labels.allocationBody, { maxPerGroup, maxAbsPairCorr: decimalMetric(maxAbsPairCorr) });
  fillResearchText('#portfolio-risk', labels.portfolioRisk, {
    meanCorr: decimalMetric(scenario.meanPairCorr), maxCorr: decimalMetric(scenario.maxPairCorr),
    topGroup: copy.groups[largestGroup.group], topWeight: plain(largestGroup.weight), effectiveNames: decimalMetric(scenario.effectiveNames)
  });
  fillResearchText('#portfolio-note', labels.portfolioNote, replayDates(current));
  fillResearchText('#holdout-body', labels.holdoutBody, replayDates(holdout));
  const published = research.portfolios.publishedUniverse;
  q('#pool-check').hidden = !published;
  if (published) {
    fillResearchText('#pool-body', labels.poolBody, { ...replayDates(published), sessions: published.scenarios[0].metrics.sessions });
    q('#pool-table').innerHTML = researchTable([labels.portfolioColumns[0], labels.portfolioColumns[3], labels.portfolioColumns[5], labels.holdoutComposition], published.scenarios.map(({ id, metrics, weights }) =>
      `<tr data-portfolio-row="${id}"><th scope="row">${esc(scenarioName(id))}</th>${metricCell(metrics.total, 'return', 'total')}${metricCell(metrics.mdd, 'return', 'mdd')}<td class="allocation-composition">${weightSummary(id, weights)}</td></tr>`
    ));
  }
  renderPortfolioChart();
}

function renderPortfolioChart() {
  const svg = q('#portfolio-chart');
  const width = svg.clientWidth, height = 264;
  if (width < 100) return;
  const run = research.portfolios.current;
  const start = dataset.dates.indexOf(run.entryDate), end = dataset.dates.indexOf(run.endDate);
  const dates = dataset.dates.slice(start, end + 1);
  const ids = [researchView.portfolio, ...replayBaselines];
  const series = ids.map(id => {
    const { weights } = run.scenarios.find(scenario => scenario.id === id);
    const values = dates.map((_, day) => weights.reduce((sum, item) => {
      const prices = dataset.series[item.ticker];
      return sum + item.weight * prices[start + day] / prices[start];
    }, 0));
    return { id, values };
  });
  const bounds = plotExtent(series.flatMap(item => item.values));
  const left = 38, right = width - 17, top = 22, bottom = height - 30;
  const x = index => left + (right - left) * index / (dates.length - 1);
  const y = value => bottom - (bottom - top) * (value - bounds.min) / (bounds.max - bounds.min);
  const grid = bounds.ticks.map(value => `<line x1="${left}" x2="${right}" y1="${y(value)}" y2="${y(value)}" stroke="#d8ded6"/><text x="${left - 6}" y="${y(value) + 4}" text-anchor="end">${Number(value.toFixed(1))}</text>`);
  const lines = series.map(({ id, values }, index) => {
    const coordinates = values.map((value, day) => `${x(day).toFixed(2)},${y(value).toFixed(2)}`).join(' ');
    const endpoint = values.at(-1);
    return `<polyline class="portfolio-line" data-scenario="${id}" points="${coordinates}" fill="none" stroke="${replayColors[index]}" stroke-width="${index ? 2 : 3}"/>
      <circle data-scenario="${id}" data-value="${endpoint.toFixed(6)}" cx="${right}" cy="${y(endpoint)}" r="3" fill="${replayColors[index]}"><title>${esc(scenarioName(id))}: ${endpoint.toFixed(1)}</title></circle>`;
  });
  const phaseBoundary = dates.indexOf(phaseWindows.at(-1)[0]);
  const boundary = x(phaseBoundary);
  svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
  svg.innerHTML = `<rect x="${boundary}" y="${top}" width="${right - boundary}" height="${bottom - top}" fill="#776397" opacity=".08"/>
    <line x1="${boundary}" x2="${boundary}" y1="${top}" y2="${bottom}" stroke="#776397" opacity=".55" stroke-dasharray="4 4"/>
    ${grid.join('')}${lines.join('')}
    <text x="${left}" y="${height - 8}">${shortDate(dates[0])}</text>
    <text x="${right}" y="${height - 8}" text-anchor="end">${shortDate(dates.at(-1))}</text>
    <text x="${boundary - 4}" y="${height - 8}" text-anchor="end">${shortDate(dates[phaseBoundary])}</text>`;
}

function renderResearchCharts() {
  renderResearchScatter();
  renderPortfolioChart();
}

function bindResearch() {
  const onChoice = (id, key, action) => q(id).addEventListener('click', event => {
    const button = event.target.closest(`[data-${key}]`);
    if (!button) return;
    researchView[key] = key === 'axis' ? Number(button.dataset[key]) : button.dataset[key];
    action();
    q(`${id} [data-${key}][aria-pressed=true]`).focus();
  });
  onChoice('#research-sample', 'sample', renderScreen);
  onChoice('#research-axes', 'axis', renderScreen);
  onChoice('#screen-options', 'screen', renderScreen);
  onChoice('#portfolio-options', 'portfolio', renderAllocation);
  q('#analysis').addEventListener('click', event => {
    const button = event.target.closest('[data-detail]');
    if (button) openDetail(button.dataset.detail);
  });
  q('#research-scatter').addEventListener('keydown', event => {
    if (['Enter', ' '].includes(event.key) && event.target.matches('[data-detail]')) {
      event.preventDefault();
      openDetail(event.target.dataset.detail);
    }
  });
}

function renderResearch() {
  renderRegimes();
  renderScreen();
  renderAllocation();
  const evaluation = Object.fromEntries(research.portfolios.holdout.scenarios.map(({ id, metrics }) => [id, metrics]));
  const balanced = evaluation.balanced, diversifying = evaluation.diversifying, offensive = evaluation.offensive;
  const benchmark = evaluation.nvda, equal = evaluation['equal-weight'];
  fillResearchText('#research-conclusion', copy.research.conclusion, {
    offensiveReturn: pct(offensive.total), offensiveDrawdown: pct(offensive.mdd),
    balancedReturn: pct(balanced.total), balancedDrawdown: pct(balanced.mdd), diversifiedReturn: pct(diversifying.total),
    diversifiedDrawdown: pct(diversifying.mdd), diversifiedVol: plain(diversifying.vol),
    equalReturn: pct(equal.total), equalDrawdown: pct(equal.mdd), benchmarkDrawdown: pct(benchmark.mdd),
    modelP4Max: pct(Math.max(...research.portfolios.holdout.scenarios.filter(model => screenIds.includes(model.id)).map(model => model.phaseReturns[3]))),
    benchmarkP4: pct(research.phases[3].nvdaReturn)
  });
}
