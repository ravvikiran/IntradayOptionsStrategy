import React, { useId, useMemo, useState } from 'react';
import { Settings2 } from 'lucide-react';
import PayoffChart from './charts/PayoffChart';
import { useSettings } from '../context/SettingsContext';
import { breakeven, computePosition, longOptionPayoff } from '../utils/risk';
import { formatNumber, formatRupees } from '../utils/format';

function Metric({ label, value, tone, hint }) {
  return (
    <div className="metric" title={hint}>
      <span className="metric-label">{label}</span>
      <span className={`metric-value ${tone || ''}`}>{value}</span>
    </div>
  );
}

function NumberField({ label, value, onChange, min, max, step = 1, suffix }) {
  const id = useId();
  // Keep what the user is typing separate from the stored (clamped) value,
  // so a half-typed number isn't snapped to the minimum on every keystroke.
  const [draft, setDraft] = useState(null);
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <div className="field-input">
        <input
          id={id}
          type="number"
          inputMode="decimal"
          value={draft ?? value}
          min={min}
          max={max}
          step={step}
          onChange={e => {
            setDraft(e.target.value);
            if (e.target.value !== '' && Number.isFinite(Number(e.target.value))) onChange(Number(e.target.value));
          }}
          onBlur={() => setDraft(null)}
        />
        {suffix && <span>{suffix}</span>}
      </div>
    </div>
  );
}

/** Position sizing, risk numbers and expiry payoff for the recommended strike. */
function RiskPanel({ signal }) {
  const { settings, updateSettings } = useSettings();
  const [timeframe, setTimeframe] = useState('intraday');
  const [showSettings, setShowSettings] = useState(false);

  const rec = signal.strikeRecommendation?.[timeframe];
  const snapshot = signal.marketSnapshot;
  const lotSize = settings.lotSizes[signal.symbol];

  const position = useMemo(
    () =>
      rec && rec.premium
        ? computePosition({
            premium: rec.premium,
            lotSize,
            capital: settings.capital,
            riskPercent: settings.riskPercent,
            stopLossPercent: settings.stopLossPercent,
          })
        : null,
    [rec, lotSize, settings]
  );

  if (signal.direction === 'NEUTRAL') {
    return (
      <section className="panel" aria-labelledby="risk-title">
        <header className="panel-header">
          <h2 id="risk-title">Risk &amp; sizing</h2>
        </header>
        <p className="panel-empty">No actionable signal, so there is nothing to size. Wait for a score of at least &plusmn;{signal.threshold}.</p>
      </section>
    );
  }

  const type = rec?.optionType;
  const be = rec?.premium ? breakeven(type, rec.strike, rec.premium) : null;
  const beDistance = be && signal.spotPrice ? ((be - signal.spotPrice) / signal.spotPrice) * 100 : null;

  // Reward if the underlying reaches the opposing OI level by expiry.
  const targetLevel = signal.direction === 'BULLISH' ? snapshot?.resistance : snapshot?.support;
  const rewardAtTarget =
    position && targetLevel
      ? longOptionPayoff(type, rec.strike, rec.premium, targetLevel) * position.quantity
      : null;
  const rr = rewardAtTarget !== null && position?.maxLossAtStop > 0 ? rewardAtTarget / position.maxLossAtStop : null;

  return (
    <section className="panel" aria-labelledby="risk-title">
      <header className="panel-header">
        <h2 id="risk-title">Risk &amp; sizing</h2>
        <div className="panel-tools">
          <div className="segmented" role="group" aria-label="Timeframe">
            {['intraday', 'positional'].map(t => (
              <button key={t} type="button" className={timeframe === t ? 'active' : ''} aria-pressed={timeframe === t} onClick={() => setTimeframe(t)}>
                {t === 'intraday' ? 'Intraday' : 'Positional'}
              </button>
            ))}
          </div>
          <button
            type="button"
            className="icon-btn"
            aria-expanded={showSettings}
            aria-controls="sizing-settings"
            aria-label="Edit capital, risk and lot sizes"
            onClick={() => setShowSettings(s => !s)}
          >
            <Settings2 size={16} />
          </button>
        </div>
      </header>

      {showSettings && (
        <div id="sizing-settings" className="settings-grid">
          <NumberField label="Capital" value={settings.capital} min={1000} step={1000} suffix="₹" onChange={v => updateSettings({ capital: v })} />
          <NumberField label="Risk per trade" value={settings.riskPercent} min={0.1} max={100} step={0.5} suffix="%" onChange={v => updateSettings({ riskPercent: v })} />
          <NumberField label="Stop-loss on premium" value={settings.stopLossPercent} min={1} max={100} step={5} suffix="%" onChange={v => updateSettings({ stopLossPercent: v })} />
          <NumberField
            label={`${signal.symbol} lot size`}
            value={lotSize}
            min={1}
            onChange={v => updateSettings({ lotSizes: { [signal.symbol]: v } })}
          />
          <p className="settings-note">Lot sizes change by NSE circular. Check the current value before placing an order.</p>
        </div>
      )}

      {!rec || !rec.premium ? (
        <p className="panel-empty">
          No option premium in the data (market closed or illiquid strike), so sizing can&rsquo;t be calculated.
        </p>
      ) : !position ? (
        <p className="panel-empty">Lot size is not set for {signal.symbol}.</p>
      ) : (
        <>
          <div className="trade-line">
            <span className={`pill ${signal.direction === 'BULLISH' ? 'pill-up' : 'pill-down'}`}>BUY {type}</span>
            <strong className="mono">
              {signal.symbol} {formatNumber(rec.strike, 0)} {type}
            </strong>
            <span className="muted mono">@ {formatRupees(rec.premium)}</span>
            {snapshot?.expiry && <span className="muted">exp {snapshot.expiry}</span>}
          </div>

          <div className="metric-grid">
            <Metric label="Lots" value={position.lots} tone={position.lots === 0 ? 'down' : ''} hint="Largest whole number of lots that keeps the loss at your stop within your risk budget." />
            <Metric label="Quantity" value={formatNumber(position.quantity, 0)} />
            <Metric label="Premium paid" value={formatRupees(position.premiumPaid, 0)} />
            <Metric label="Max loss at stop" value={formatRupees(position.maxLossAtStop, 0)} tone="down" hint={`Premium falls to ${formatRupees(position.stopPremium)}`} />
            <Metric label="Stop premium" value={formatRupees(position.stopPremium)} />
            <Metric label="Risk budget" value={formatRupees(position.riskBudget, 0)} hint={`${settings.riskPercent}% of capital`} />
            <Metric
              label="Breakeven"
              value={`${formatNumber(be, 0)}${beDistance !== null ? ` (${beDistance > 0 ? '+' : ''}${beDistance.toFixed(2)}%)` : ''}`}
              hint="Underlying level needed at expiry to recover the premium."
            />
            <Metric
              label="R:R at OI target"
              value={rr !== null ? `1 : ${rr.toFixed(1)}` : '\u2014'}
              tone={rr !== null && rr >= 2 ? 'up' : rr !== null && rr < 1 ? 'down' : ''}
              hint="Payoff at expiry if the underlying reaches the opposing OI level, divided by max loss at stop."
            />
          </div>

          {position.lots === 0 && (
            <p className="panel-warn" role="status">
              One lot costs {formatRupees(position.costPerLot, 0)} and loses {formatRupees(position.lossPerLot, 0)} at your stop. That is above your risk budget, so this trade doesn&rsquo;t fit your rules.
            </p>
          )}
          {position.limitedByCapital && position.lots > 0 && (
            <p className="panel-warn" role="status">Lots are limited by available capital, not by risk.</p>
          )}

          <PayoffChart
            type={type}
            strike={rec.strike}
            premium={rec.premium}
            quantity={position.quantity}
            spot={signal.spotPrice}
            support={snapshot?.support}
            resistance={snapshot?.resistance}
          />
        </>
      )}
    </section>
  );
}

export default RiskPanel;
