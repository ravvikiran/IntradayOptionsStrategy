import { clamp } from './format';

/**
 * Default contract sizes. NSE revises these from time to time, so they are
 * editable in the UI. Verify against the latest NSE circular before trading.
 */
export const DEFAULT_SETTINGS = {
  capital: 100000,
  riskPercent: 2,
  stopLossPercent: 30,
  lotSizes: { NIFTY: 65, BANKNIFTY: 30, FINNIFTY: 60, MIDCPNIFTY: 120 },
};

/** Merge saved settings over the defaults and clamp every value to a sane range. */
export function normalizeSettings(raw) {
  const s = raw && typeof raw === 'object' ? raw : {};
  const num = (v, fallback, min, max) => {
    const n = Number(v);
    return Number.isFinite(n) ? clamp(n, min, max) : fallback;
  };
  const lots = s.lotSizes && typeof s.lotSizes === 'object' ? s.lotSizes : {};
  return {
    capital: num(s.capital, DEFAULT_SETTINGS.capital, 1000, 1e9),
    riskPercent: num(s.riskPercent, DEFAULT_SETTINGS.riskPercent, 0.1, 100),
    stopLossPercent: num(s.stopLossPercent, DEFAULT_SETTINGS.stopLossPercent, 1, 100),
    lotSizes: Object.fromEntries(
      Object.entries(DEFAULT_SETTINGS.lotSizes).map(([k, d]) => [k, Math.round(num(lots[k], d, 1, 100000))])
    ),
  };
}

/**
 * Position sizing for a long option.
 * Risk budget = capital x risk%. Loss per lot at the stop = premium x SL% x lot size.
 * Lots are capped so the premium paid never exceeds capital.
 */
export function computePosition({ premium, lotSize, capital, riskPercent, stopLossPercent }) {
  if (!(premium > 0) || !(lotSize > 0)) return null;
  const riskBudget = (capital * riskPercent) / 100;
  const lossPerLot = premium * (stopLossPercent / 100) * lotSize;
  const costPerLot = premium * lotSize;
  const byRisk = Math.floor(riskBudget / lossPerLot);
  const byCapital = Math.floor(capital / costPerLot);
  const lots = Math.max(0, Math.min(byRisk, byCapital));
  return {
    riskBudget,
    lossPerLot,
    costPerLot,
    lots,
    quantity: lots * lotSize,
    premiumPaid: lots * costPerLot,
    maxLossAtStop: lots * lossPerLot,
    stopPremium: premium * (1 - stopLossPercent / 100),
    limitedByCapital: byCapital < byRisk,
  };
}

/** P&L per unit of a long option at expiry, for a given underlying price. */
export function longOptionPayoff(type, strike, premium, underlying) {
  const intrinsic = type === 'CE' ? Math.max(underlying - strike, 0) : Math.max(strike - underlying, 0);
  return intrinsic - premium;
}

export function breakeven(type, strike, premium) {
  return type === 'CE' ? strike + premium : strike - premium;
}

/**
 * Build payoff curve points around spot. `lots * lotSize` scales per-unit P&L to rupees.
 * The range always includes strike, breakeven, support and resistance.
 */
export function buildPayoffSeries({ type, strike, premium, quantity, spot, levels = [], points = 61 }) {
  const anchors = [spot, strike, breakeven(type, strike, premium), ...levels].filter(n => Number.isFinite(n) && n > 0);
  const lo = Math.min(...anchors);
  const hi = Math.max(...anchors);
  const pad = Math.max((hi - lo) * 0.15, spot * 0.01);
  const start = lo - pad;
  const end = hi + pad;
  const step = (end - start) / (points - 1);
  const qty = quantity > 0 ? quantity : 1;
  return Array.from({ length: points }, (_, i) => {
    const price = start + step * i;
    const pnl = longOptionPayoff(type, strike, premium, price) * qty;
    return { price: Math.round(price * 100) / 100, pnl: Math.round(pnl * 100) / 100 };
  });
}
