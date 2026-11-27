import React from 'react';
import { Info } from 'lucide-react';

/** Always-visible notice. Kept short so it is read, and not dismissible on purpose. */
function Disclaimer() {
  return (
    <p className="disclaimer" role="note">
      <Info size={14} aria-hidden="true" />
      <span>
        Educational tool, not investment advice. Data comes from an unofficial NSE source and may be delayed, cached for up to 30 seconds, or incomplete.
        Check prices in your broker before trading. Options can lose their entire premium.
      </span>
    </p>
  );
}

export default Disclaimer;
