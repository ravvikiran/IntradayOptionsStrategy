import React, { useMemo } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { formatCompact, formatNumber, formatRupees } from '../../utils/format';
import { breakeven, buildPayoffSeries } from '../../utils/risk';

const tooltipStyle = {
  background: 'var(--bg-card)',
  border: '1px solid var(--border-strong)',
  borderRadius: 4,
  fontSize: 12,
  fontFamily: 'var(--font-mono)',
};

/**
 * Profit/loss at expiry for the recommended long option, scaled to the sized position.
 * Shows breakeven, spot, support and resistance so the trade's room is visible at a glance.
 */
function PayoffChart({ type, strike, premium, quantity, spot, support, resistance }) {
  const series = useMemo(
    () =>
      buildPayoffSeries({
        type,
        strike,
        premium,
        quantity,
        spot,
        levels: [support, resistance],
      }).map(p => ({ ...p, profit: Math.max(p.pnl, 0), loss: Math.min(p.pnl, 0) })),
    [type, strike, premium, quantity, spot, support, resistance]
  );

  const be = breakeven(type, strike, premium);
  const markers = [
    { value: spot, label: 'Spot', className: 'ref-spot' },
    { value: be, label: 'B/E', className: 'ref-pain' },
    { value: support, label: 'Support', className: 'ref-support' },
    { value: resistance, label: 'Resist.', className: 'ref-resistance' },
  ].filter(m => Number.isFinite(m.value) && m.value > 0);

  return (
    <div>
      <div
        className="chart-box"
        role="img"
        aria-label={`Profit and loss at expiry for a long ${type} at strike ${strike}. Breakeven ${Math.round(be)}.`}
      >
        <ResponsiveContainer width="100%" height={260}>
          <AreaChart data={series} margin={{ top: 18, right: 20, left: 0, bottom: 0 }}>
            <CartesianGrid strokeDasharray="2 4" stroke="var(--border-color)" />
            <XAxis
              type="number"
              dataKey="price"
              domain={['dataMin', 'dataMax']}
              tick={{ fill: 'var(--text-muted)', fontSize: 11, fontFamily: 'var(--font-mono)' }}
              tickLine={false}
              axisLine={{ stroke: 'var(--border-strong)' }}
              tickFormatter={v => formatNumber(v, 0)}
              minTickGap={28}
            />
            <YAxis
              tick={{ fill: 'var(--text-muted)', fontSize: 11, fontFamily: 'var(--font-mono)' }}
              tickLine={false}
              axisLine={false}
              tickFormatter={formatCompact}
              width={52}
            />
            <Tooltip
              contentStyle={tooltipStyle}
              labelStyle={{ color: 'var(--text-secondary)' }}
              formatter={(_, __, item) => [formatRupees(item.payload.pnl, 0), 'P&L at expiry']}
              labelFormatter={label => `Underlying ${formatNumber(label, 0)}`}
            />
            <ReferenceLine y={0} stroke="var(--border-strong)" />
            {markers.map(m => (
              <ReferenceLine
                key={m.label}
                x={m.value}
                className={m.className}
                stroke="currentColor"
                strokeDasharray="4 3"
                label={{ value: m.label, position: 'top', fontSize: 10, fill: 'currentColor' }}
              />
            ))}
            <Area type="linear" dataKey="profit" stroke="var(--color-success)" fill="var(--color-success)" fillOpacity={0.25} isAnimationActive={false} />
            <Area type="linear" dataKey="loss" stroke="var(--color-danger)" fill="var(--color-danger)" fillOpacity={0.25} isAnimationActive={false} />
          </AreaChart>
        </ResponsiveContainer>
      </div>
      <p className="chart-note">
        P&amp;L at expiry for the sized position. For an intraday exit, time value means real P&amp;L differs from this curve.
      </p>
    </div>
  );
}

export default PayoffChart;
