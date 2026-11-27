import React, { useState, useEffect, useCallback, useRef } from 'react';
import { motion } from 'framer-motion';
import { RefreshCw, Activity, AlertTriangle } from 'lucide-react';
import axios from 'axios';
import SignalCard from '../components/SignalCard';
import MarketStrip from '../components/MarketStrip';
import RiskPanel from '../components/RiskPanel';
import Disclaimer from '../components/Disclaimer';
import OIChart from '../components/charts/OIChart';
import { SignalCardSkeleton } from '../components/Skeletons';
import { useToast } from '../context/ToastContext';
import { formatIstTime, parseNseTimestamp, timeAgo } from '../utils/format';

const SYMBOLS = [
  { symbol: 'NIFTY', label: 'NIFTY 50' },
  { symbol: 'BANKNIFTY', label: 'BANK NIFTY' },
  { symbol: 'FINNIFTY', label: 'FIN NIFTY' },
  { symbol: 'MIDCPNIFTY', label: 'MIDCAP NIFTY' },
];

const REFRESH_SECONDS = 60;
// If the market is open and NSE's own timestamp is older than this, the data is stale.
const STALE_AFTER_MS = 5 * 60 * 1000;

// NSE returns { marketState: [{ market: "Capital Market", marketStatus: "Open", ... }] }
function detectMarketOpen(marketStatus) {
  if (!marketStatus) return null;
  if (Array.isArray(marketStatus.marketState)) {
    const capital = marketStatus.marketState.find(m => m.market === 'Capital Market');
    if (capital) return capital.marketStatus === 'Open';
    return marketStatus.marketState.some(m => m.marketStatus === 'Open');
  }
  if (Array.isArray(marketStatus)) {
    return marketStatus.some(m => m.marketStatus === 'Open' || m.status === 'Open');
  }
  return marketStatus.status === 'open' || marketStatus.marketStatus === 'Open';
}

function isTypingTarget(el) {
  return el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable);
}

function Dashboard() {
  const [selectedSymbol, setSelectedSymbol] = useState('NIFTY');
  const [signal, setSignal] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [lastFetchAt, setLastFetchAt] = useState(null);
  const [marketStatus, setMarketStatus] = useState(null);
  const [autoRefresh, setAutoRefresh] = useState(false);
  const [now, setNow] = useState(Date.now());

  const toast = useToast();
  const requestId = useRef(0);
  const signalRef = useRef(null);
  const loadingRef = useRef(false);
  const nextRefreshAt = useRef(0);

  signalRef.current = signal;

  const fetchSignal = useCallback(
    async (symbol, silent = false) => {
      if (loadingRef.current && silent) return;
      const id = ++requestId.current;
      loadingRef.current = true;
      if (!silent) setLoading(true);
      try {
        const response = await axios.get(`/api/signals/generate/${symbol}`);
        if (id !== requestId.current) return; // a newer request superseded this one
        setSignal(response.data);
        setError(null);
        setLastFetchAt(Date.now());
      } catch (err) {
        if (id !== requestId.current) return;
        const msg =
          err.response?.data?.message ||
          err.response?.data?.error ||
          'Failed to fetch signal. NSE might be down or the market is closed.';
        setError(msg);
        // Keep the last good data for the same symbol on screen; it is flagged as stale below.
        if (!signalRef.current || signalRef.current.symbol !== symbol) setSignal(null);
        if (silent) toast.error('Auto-refresh failed. Showing the last data.');
      } finally {
        if (id === requestId.current) {
          loadingRef.current = false;
          setLoading(false);
          nextRefreshAt.current = Date.now() + REFRESH_SECONDS * 1000;
        }
      }
    },
    [toast]
  );

  const fetchMarketStatus = useCallback(async () => {
    try {
      const res = await axios.get('/api/nse/market-status');
      setMarketStatus(res.data);
    } catch {
      // Non-critical
    }
  }, []);

  useEffect(() => {
    setSignal(null);
    setError(null);
    fetchSignal(selectedSymbol);
    fetchMarketStatus();
  }, [selectedSymbol, fetchSignal, fetchMarketStatus]);

  // One 1-second clock drives the "x ago" labels and the auto-refresh countdown.
  // Auto-refresh pauses while the tab is hidden to save NSE requests.
  useEffect(() => {
    const timer = setInterval(() => {
      const t = Date.now();
      setNow(t);
      if (autoRefresh && document.visibilityState === 'visible' && t >= nextRefreshAt.current && !loadingRef.current) {
        fetchSignal(selectedSymbol, true);
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [autoRefresh, selectedSymbol, fetchSignal]);

  useEffect(() => {
    if (autoRefresh) nextRefreshAt.current = Date.now() + REFRESH_SECONDS * 1000;
  }, [autoRefresh]);

  // Keyboard: 1-4 switch index, R refreshes.
  useEffect(() => {
    const onKey = e => {
      if (e.metaKey || e.ctrlKey || e.altKey || isTypingTarget(e.target)) return;
      const index = Number(e.key) - 1;
      if (index >= 0 && index < SYMBOLS.length) setSelectedSymbol(SYMBOLS[index].symbol);
      else if (e.key.toLowerCase() === 'r') fetchSignal(selectedSymbol);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selectedSymbol, fetchSignal]);

  const isMarketOpen = detectMarketOpen(marketStatus);
  const snapshot = signal?.marketSnapshot;
  const dataTime = parseNseTimestamp(snapshot?.dataAsOf);
  const dataAge = dataTime ? now - dataTime.getTime() : null;
  const isStale = Boolean(error && signal) || (isMarketOpen === true && dataAge !== null && dataAge > STALE_AFTER_MS);
  const secondsToRefresh = Math.max(0, Math.ceil((nextRefreshAt.current - now) / 1000));

  let freshness = { tone: 'muted', text: 'Waiting for data' };
  if (signal) {
    if (error) freshness = { tone: 'warn', text: `Refresh failed. Showing data from ${formatIstTime(lastFetchAt ? new Date(lastFetchAt) : null)}` };
    else if (isStale) freshness = { tone: 'warn', text: `Stale: NSE data is ${timeAgo(dataTime, now).replace(' ago', '')} old` };
    else if (isMarketOpen === false) freshness = { tone: 'muted', text: 'Market closed: showing last session data' };
    else freshness = { tone: 'ok', text: 'Data is current' };
  }

  return (
    <div className="dashboard terminal-page">
      <div className="page-title-row">
        <div>
          <h1>Signal terminal</h1>
          <p className="page-sub">7-rule options flow analysis for NSE indices</p>
        </div>
        <div className="status-cluster">
          {isMarketOpen !== null && (
            <span className={`status-chip ${isMarketOpen ? 'open' : 'closed'}`}>
              <span className="status-dot" aria-hidden="true" />
              {isMarketOpen ? 'Market open' : 'Market closed'}
            </span>
          )}
          <span className={`status-chip fresh-${freshness.tone}`} role="status" aria-live="polite">
            {isStale && <AlertTriangle size={12} aria-hidden="true" />}
            {freshness.text}
          </span>
        </div>
      </div>

      <div className="toolbar">
        <div className="tabs" role="group" aria-label="Index">
          {SYMBOLS.map(({ symbol, label }, i) => (
            <button
              key={symbol}
              type="button"
              className={`tab ${selectedSymbol === symbol ? 'active' : ''}`}
              onClick={() => setSelectedSymbol(symbol)}
              aria-pressed={selectedSymbol === symbol}
              title={`Press ${i + 1}`}
            >
              {label}
              <kbd className="kbd">{i + 1}</kbd>
            </button>
          ))}
        </div>

        <div className="toolbar-right">
          {snapshot?.dataAsOf && (
            <span className="meta-text" title="Timestamp from NSE on the option chain">
              NSE {formatIstTime(dataTime)} IST
            </span>
          )}
          <label className="auto-refresh-toggle">
            <input type="checkbox" checked={autoRefresh} onChange={e => setAutoRefresh(e.target.checked)} />
            <span>
              Auto {autoRefresh ? `(${secondsToRefresh}s)` : `(${REFRESH_SECONDS}s)`}
            </span>
          </label>
          <button
            className="btn btn-primary refresh-btn"
            onClick={() => fetchSignal(selectedSymbol)}
            disabled={loading}
            aria-label="Refresh signal data"
            title="Press R"
          >
            <RefreshCw size={14} className={loading ? 'spinning' : ''} />
            {loading ? 'Analyzing' : 'Refresh'}
            <kbd className="kbd">R</kbd>
          </button>
        </div>
      </div>

      <Disclaimer />

      {loading && !signal && (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
          <p className="meta-text meta-text--sm" style={{ marginBottom: 'var(--space-md)' }}>
            <Activity size={12} /> Fetching NSE data and running 7 rules. This can take a few seconds.
          </p>
          <SignalCardSkeleton />
        </motion.div>
      )}

      {error && (
        <div className="error-msg" role="alert">
          <AlertTriangle size={16} /> <span>{error}</span>
        </div>
      )}

      {signal && (
        <>
          <MarketStrip snapshot={snapshot} />
          <div className="terminal-grid">
            <div className="terminal-col">
              <SignalCard signal={signal} />
            </div>
            <div className="terminal-col">
              <section className="panel" aria-labelledby="oi-title">
                <header className="panel-header">
                  <h2 id="oi-title">Open interest by strike</h2>
                </header>
                <OIChart snapshot={snapshot} />
              </section>
              <RiskPanel signal={signal} />
            </div>
          </div>
        </>
      )}

      <p className="footnote">
        Score &ge; &plusmn;{signal?.threshold ?? 3} triggers a signal. Score &ge; &plusmn;5 is HIGH confidence. Nearest weekly expiry analyzed.
      </p>
    </div>
  );
}

export default Dashboard;
