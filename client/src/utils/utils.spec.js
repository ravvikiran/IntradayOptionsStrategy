import { computePosition, breakeven, longOptionPayoff, buildPayoffSeries, normalizeSettings, DEFAULT_SETTINGS } from './risk';
import { parseNseTimestamp, formatNumber, formatCompact, timeAgo } from './format';

describe('computePosition', () => {
  const base = { premium: 100, lotSize: 50, capital: 100000, riskPercent: 2, stopLossPercent: 30 };

  test('sizes lots so the loss at the stop fits the risk budget', () => {
    // loss per lot = 100 * 0.3 * 50 = 1500; budget = 2000 -> 1 lot
    const p = computePosition(base);
    expect(p.lots).toBe(1);
    expect(p.maxLossAtStop).toBe(1500);
    expect(p.stopPremium).toBe(70);
  });

  test('returns 0 lots when one lot exceeds the risk budget', () => {
    expect(computePosition({ ...base, premium: 200 }).lots).toBe(0);
  });

  test('caps lots by capital', () => {
    const p = computePosition({ ...base, capital: 6000, riskPercent: 100 });
    expect(p.lots).toBe(1);
    expect(p.limitedByCapital).toBe(true);
  });

  test('returns null without a premium or lot size', () => {
    expect(computePosition({ ...base, premium: 0 })).toBeNull();
    expect(computePosition({ ...base, lotSize: undefined })).toBeNull();
  });
});

describe('option payoff', () => {
  test('long call: loss capped at premium, profit above breakeven', () => {
    expect(longOptionPayoff('CE', 100, 10, 90)).toBe(-10);
    expect(longOptionPayoff('CE', 100, 10, 110)).toBe(0);
    expect(longOptionPayoff('CE', 100, 10, 130)).toBe(20);
    expect(breakeven('CE', 100, 10)).toBe(110);
  });

  test('long put mirrors the call', () => {
    expect(longOptionPayoff('PE', 100, 10, 110)).toBe(-10);
    expect(longOptionPayoff('PE', 100, 10, 70)).toBe(20);
    expect(breakeven('PE', 100, 10)).toBe(90);
  });

  test('series spans spot, strike, breakeven and levels', () => {
    const s = buildPayoffSeries({ type: 'CE', strike: 24300, premium: 100, quantity: 65, spot: 24280, levels: [24200, 24900] });
    expect(s[0].price).toBeLessThan(24200);
    expect(s[s.length - 1].price).toBeGreaterThan(24900);
    expect(Math.min(...s.map(p => p.pnl))).toBe(-6500);
  });
});

describe('normalizeSettings', () => {
  test('falls back to defaults for junk', () => {
    expect(normalizeSettings(null)).toEqual(DEFAULT_SETTINGS);
    expect(normalizeSettings({ capital: 'abc' }).capital).toBe(DEFAULT_SETTINGS.capital);
  });

  test('clamps out-of-range values', () => {
    const s = normalizeSettings({ riskPercent: 500, stopLossPercent: -5 });
    expect(s.riskPercent).toBe(100);
    expect(s.stopLossPercent).toBe(1);
  });
});

describe('format helpers', () => {
  test('parses NSE IST timestamps', () => {
    const d = parseNseTimestamp('27-Nov-2026 15:30:00');
    expect(d.toISOString()).toBe('2026-11-27T10:00:00.000Z');
    expect(parseNseTimestamp('garbage')).toBeNull();
    expect(parseNseTimestamp(undefined)).toBeNull();
  });

  test('formats numbers with Indian grouping and compacts OI', () => {
    expect(formatNumber(1234567)).toBe('12,34,567');
    expect(formatNumber(null)).toBe('\u2014');
    expect(formatCompact(1250000)).toBe('12.50L');
    expect(formatCompact(25000000)).toBe('2.50Cr');
  });

  test('timeAgo', () => {
    const now = Date.now();
    expect(timeAgo(new Date(now - 30000), now)).toBe('30s ago');
    expect(timeAgo(new Date(now - 5 * 60000), now)).toBe('5m ago');
  });
});