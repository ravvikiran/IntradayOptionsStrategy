import React from 'react';

/**
 * Layout-matched loading skeletons.
 *
 * Each skeleton mirrors the structure and spacing of the real content it
 * stands in for, so when the data arrives and the real markup replaces the
 * skeleton there is no layout shift. All shapes reuse the token-driven
 * `.skeleton` shimmer defined in styles.css and respect prefers-reduced-motion
 * (the shimmer animation is neutralized globally).
 */

export function StatGridSkeleton({ count = 6 }) {
  return (
    <div className="journal-stats" aria-hidden="true">
      {Array.from({ length: count }).map((_, i) => (
        <div className="stat-card" key={i}>
          <div className="skeleton-stat">
            <div className="skeleton skeleton-line lg skeleton-w-50" />
            <div className="skeleton skeleton-line sm skeleton-w-70" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function ChartCardSkeleton({ className = 'pnl-chart-container' }) {
  return (
    <div className={className} aria-hidden="true">
      <div className="skeleton skeleton-line lg skeleton-w-40" style={{ marginBottom: 'var(--space-md)' }} />
      <div className="skeleton skeleton-chart" />
    </div>
  );
}

/** Mirrors the SignalCard block: header row, score gauge, action row. */
export function SignalCardSkeleton() {
  return (
    <div className="signal-card neutral" aria-hidden="true">
      <div className="signal-header">
        <div className="skeleton skeleton-line lg skeleton-w-50" style={{ maxWidth: 220 }} />
        <div className="skeleton skeleton-line skeleton-w-40" style={{ maxWidth: 90, height: '1.5rem', borderRadius: 'var(--radius-full)' }} />
      </div>
      <div className="score-gauge">
        <div className="skeleton" style={{ width: 80, height: 80, borderRadius: '50%', flexShrink: 0 }} />
        <div className="score-details skeleton-card-lines" style={{ flex: 1 }}>
          <div className="skeleton skeleton-line skeleton-w-100" />
          <div className="skeleton skeleton-line sm skeleton-w-60" />
        </div>
      </div>
      <div className="skeleton skeleton-line lg skeleton-w-40" style={{ maxWidth: 160, marginTop: 'var(--space-md)' }} />
    </div>
  );
}

/** Mirrors a single collapsed journal trade card. */
export function TradeCardSkeleton() {
  return (
    <div className="journal-entry status-closed" aria-hidden="true">
      <div className="journal-entry-header">
        <div className="skeleton skeleton-line lg skeleton-w-40" style={{ maxWidth: 200 }} />
        <div className="skeleton skeleton-line skeleton-w-40" style={{ maxWidth: 70 }} />
      </div>
      <div className="journal-entry-details">
        {Array.from({ length: 6 }).map((_, i) => (
          <div className="journal-detail" key={i}>
            <div className="skeleton skeleton-line sm skeleton-w-60" style={{ marginBottom: 6 }} />
            <div className="skeleton skeleton-line skeleton-w-70" />
          </div>
        ))}
      </div>
    </div>
  );
}
