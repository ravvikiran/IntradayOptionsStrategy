import React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

/**
 * Shared, deliberate data-view states.
 *
 * ErrorState: human, recoverable failure view. A failed fetch should never
 * look like an empty dataset — this makes the distinction explicit and gives
 * the user a way back (retry).
 *
 * EmptyState: guides the user to the next action rather than sitting blank.
 * (Mirrors the existing .empty-state markup used elsewhere so styling stays
 * consistent.)
 */

export function ErrorState({
  title = 'Something went wrong',
  message = 'We couldn\'t load this data. It may be a temporary network issue.',
  onRetry,
  retrying = false,
}) {
  return (
    <div className="error-state" role="alert">
      <div className="error-state-icon" aria-hidden="true">
        <AlertTriangle size={32} />
      </div>
      <h3>{title}</h3>
      <p>{message}</p>
      {onRetry && (
        <button className="btn btn-primary" onClick={onRetry} disabled={retrying}>
          <RefreshCw size={16} className={retrying ? 'spinning' : ''} />
          {retrying ? 'Retrying…' : 'Try again'}
        </button>
      )}
    </div>
  );
}

export function EmptyState({ icon = '📭', title, message, action }) {
  return (
    <div className="empty-state">
      <div className="empty-state-icon" aria-hidden="true">{icon}</div>
      <h3>{title}</h3>
      {message && <p>{message}</p>}
      {action && <div style={{ marginTop: 'var(--space-md)' }}>{action}</div>}
    </div>
  );
}
