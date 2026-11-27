import React from 'react';
import { formatNumber, signed } from '../utils/format';

function Cell({ label, value, tone, sub }) {
  return (
    <div className="strip-cell">
      <span className="strip-label">{label}</span>
      <span className={`strip-value ${tone || ''}`}>{value}</span>
      {sub && <span className={`strip-sub ${tone || ''}`}>{sub}</span>}
    </div>
  );
}

/** Key numbers for the selected index, laid out like a terminal ticker row. */
function MarketStrip({ snapshot }) {
  if (!snapshot) return null;
  const { spot, vix, pcr, atmIV, support, resistance, maxPain, expiry } = snapshot;
  const vixChange = vix?.changePercent;
  const pcrTone = pcr === null ? '' : pcr > 1.3 ? 'up' : pcr < 0.7 ? 'down' : '';

  return (
    <div className="market-strip" role="list" aria-label="Key market numbers">
      <div role="listitem"><Cell label="Spot" value={formatNumber(spot)} /></div>
      <div role="listitem">
        <Cell
          label="India VIX"
          value={vix?.value != null ? Number(vix.value).toFixed(2) : '\u2014'}
          sub={Number.isFinite(vixChange) ? `${signed(vixChange)}%` : null}
          tone={Number.isFinite(vixChange) ? (vixChange > 0 ? 'down' : vixChange < 0 ? 'up' : '') : ''}
        />
      </div>
      <div role="listitem"><Cell label="PCR" value={pcr != null ? Number(pcr).toFixed(2) : '\u2014'} tone={pcrTone} /></div>
      <div role="listitem"><Cell label="ATM IV" value={atmIV != null ? `${atmIV}%` : '\u2014'} /></div>
      <div role="listitem"><Cell label="Support" value={formatNumber(support, 0)} tone="up" /></div>
      <div role="listitem"><Cell label="Resistance" value={formatNumber(resistance, 0)} tone="down" /></div>
      <div role="listitem"><Cell label="Max pain" value={formatNumber(maxPain, 0)} /></div>
      <div role="listitem"><Cell label="Expiry" value={expiry || '\u2014'} /></div>
    </div>
  );
}

export default MarketStrip;
