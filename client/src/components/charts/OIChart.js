import React, { useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { formatCompact, formatNumber } from '../../utils/format';

const MODES = [
  { id: 'oi', label: 'Open interest', call: 'callOI', put: 'putOI' },
  { id: 'chg', label: 'Change in OI', call: 'callChgOI', put: 'putChgOI' },
];

const tooltipStyle = {
  background: 'var(--bg-card)',
  border: '1px solid var(--border-strong)',
  borderRadius: 4,
  fontSize: 12,
  fontFamily: 'var(--font-mono)',
};

/** Open interest by strike around the money, with spot, support, resistance and max-pain markers. */
function OIChart({ snapshot }) {
  const [mode, setMode] = useState('oi');
  const active = MODES.find(m => m.id === mode);
  const data = snapshot?.strikes || [];

  if (data.length === 0) {
    return <p className="chart-empty">No option chain data to chart.</p>;
  }

  const strikeSet = new Set(data.map(d => d.strike));
  const markers = [
    { value: snapshot.atmStrike, label: 'Spot', className: 'ref-spot' },
    { value: snapshot.support, label: 'Support', className: 'ref-support' },
    { value: snapshot.resistance, label: 'Resistance', className: 'ref-resistance' },
    { value: snapshot.maxPain, label: 'Max pain', className: 'ref-pain' },
  ].filter(m => strikeSet.has(m.value));

  return (
    <div>
      <div className="segmented" role="group" aria-label="Chart data">
        {MODES.map(m => (
          <button
            key={m.id}
            type="button"
            className={mode === m.id ? 'active' : ''}
            aria-pressed={mode === m.id}
            onClick={() => setMode(m.id)}
          >
            {m.label}
          </button>
        ))}
      </div>
      <div
        className="chart-box"
        role="img"
        aria-label={`Bar chart of call and put ${active.label.toLowerCase()} by strike. Support ${snapshot.support}, resistance ${snapshot.resistance}.`}
      >
        <ResponsiveContainer width="100%" height={280}>
          <BarChart data={data} margin={{ top: 18, right: 8, left: 0, bottom: 0 }} barGap={1}>
            <CartesianGrid strokeDasharray="2 4" stroke="var(--border-color)" vertical={false} />
            <XAxis
              dataKey="strike"
              tick={{ fill: 'var(--text-muted)', fontSize: 11, fontFamily: 'var(--font-mono)' }}
              tickLine={false}
              axisLine={{ stroke: 'var(--border-strong)' }}
              interval="preserveStartEnd"
              minTickGap={14}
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
              cursor={{ fill: 'var(--bg-elevated)', opacity: 0.5 }}
              formatter={(value, name) => [formatNumber(value, 0), name]}
              labelFormatter={label => `Strike ${formatNumber(label, 0)}`}
            />
            <Legend wrapperStyle={{ fontSize: 12, color: 'var(--text-secondary)' }} iconType="square" />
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
            <Bar dataKey={active.call} name="Calls" fill="var(--color-danger)" radius={[2, 2, 0, 0]} />
            <Bar dataKey={active.put} name="Puts" fill="var(--color-success)" radius={[2, 2, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <p className="chart-note">
        Heavy put OI marks support (writers defend it). Heavy call OI marks resistance. Window: 21 strikes around the money.
      </p>
    </div>
  );
}

export default OIChart;
