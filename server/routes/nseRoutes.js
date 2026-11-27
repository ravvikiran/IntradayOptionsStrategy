const express = require('express');
const router = express.Router();
const nseService = require('../services/nseService');

// Only these index symbols are served; anything else is rejected before reaching NSE.
const VALID_SYMBOLS = ['NIFTY', 'BANKNIFTY', 'FINNIFTY', 'MIDCPNIFTY'];
const VALID_INDEX_NAMES = ['NIFTY 50', 'NIFTY BANK', 'NIFTY FIN SERVICE', 'NIFTY MID SELECT', 'INDIA VIX', ...VALID_SYMBOLS];

// Get option chain for a symbol
router.get('/option-chain/:symbol', async (req, res) => {
  try {
    const symbol = req.params.symbol.toUpperCase();
    if (!VALID_SYMBOLS.includes(symbol)) {
      return res.status(400).json({ error: 'Invalid symbol', message: `Symbol must be one of: ${VALID_SYMBOLS.join(', ')}` });
    }
    const data = await nseService.getOptionChain(symbol);
    res.json(data);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch option chain', message: error.message });
  }
});

// Get VIX data
router.get('/vix', async (req, res) => {
  try {
    const data = await nseService.getVIX();
    if (!data) {
      return res.status(404).json({ error: 'VIX data not available', message: 'Could not find India VIX in index data. Market may be closed.' });
    }
    res.json(data);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch VIX', message: error.message });
  }
});

// Get index data
router.get('/index/:symbol', async (req, res) => {
  try {
    const symbol = req.params.symbol.toUpperCase();
    if (!VALID_INDEX_NAMES.includes(symbol)) {
      return res.status(400).json({ error: 'Invalid index', message: `Index must be one of: ${VALID_INDEX_NAMES.join(', ')}` });
    }
    const data = await nseService.getIndexData(symbol);
    if (!data) {
      return res.status(404).json({ error: 'Index not found', message: `No data found for index: ${symbol}` });
    }
    res.json(data);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch index data', message: error.message });
  }
});

// Get market status
router.get('/market-status', async (req, res) => {
  try {
    const data = await nseService.getMarketStatus();
    res.json(data);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch market status', message: error.message });
  }
});

module.exports = router;
