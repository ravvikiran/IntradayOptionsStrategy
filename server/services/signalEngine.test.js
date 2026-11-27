const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const engine = require('./signalEngine');

/** Build an option chain fixture. Each row: [strike, ce, pe] where ce/pe are partial CE/PE objects. */
function chain(spot, rows) {
  return {
    records: { underlyingValue: spot },
    filtered: {
      data: rows.map(([strikePrice, CE, PE]) => ({ strikePrice, CE, PE })),
    },
  };
}

const leg = (openInterest, changeinOpenInterest = 0, totalTradedVolume = 0, impliedVolatility = 15) => ({
  openInterest,
  changeinOpenInterest,
  totalTradedVolume,
  impliedVolatility,
});

describe('analyzePCR', () => {
  test('PCR above 1.3 is bullish (+2)', () => {
    const r = engine.analyzePCR(chain(100, [[100, leg(100), leg(200)]]));
    assert.equal(r.score, 2);
    assert.equal(r.value, '2.00');
  });

  test('PCR below 0.7 is bearish (-2)', () => {
    const r = engine.analyzePCR(chain(100, [[100, leg(200), leg(100)]]));
    assert.equal(r.score, -2);
  });

  test('PCR between 0.7 and 1.3 is neutral', () => {
    const r = engine.analyzePCR(chain(100, [[100, leg(100), leg(100)]]));
    assert.equal(r.score, 0);
  });

  test('no call OI falls back to PCR of 1 (neutral)', () => {
    const r = engine.analyzePCR(chain(100, [[100, leg(0), leg(500)]]));
    assert.equal(r.score, 0);
  });
});

describe('analyzeMaxPain', () => {
  const rows = [
    [90, leg(10), leg(100)],
    [100, leg(100), leg(100)],
    [110, leg(100), leg(10)],
  ];

  test('finds the strike with minimum total payout', () => {
    const r = engine.analyzeMaxPain(chain(100, rows));
    assert.equal(r.value, 100);
  });

  test('spot more than 0.3% above max pain is bearish (-1)', () => {
    const r = engine.analyzeMaxPain(chain(105, rows));
    assert.equal(r.score, -1);
  });

  test('spot more than 0.3% below max pain is bullish (+1)', () => {
    const r = engine.analyzeMaxPain(chain(95, rows));
    assert.equal(r.score, 1);
  });

  test('empty chain returns score 0 with N/A', () => {
    const r = engine.analyzeMaxPain(chain(100, []));
    assert.equal(r.score, 0);
    assert.equal(r.value, 'N/A');
  });
});

describe('analyzeOISupRes', () => {
  // Max put OI at 18000 (support), max call OI at 19000 (resistance).
  const rows = [
    [18000, leg(10), leg(1000)],
    [18500, leg(10), leg(10)],
    [19000, leg(1000), leg(10)],
  ];

  test('spot at support is bullish (+2)', () => {
    assert.equal(engine.analyzeOISupRes(chain(18010, rows)).score, 2);
  });

  test('spot at resistance is bearish (-2)', () => {
    assert.equal(engine.analyzeOISupRes(chain(19000, rows)).score, -2);
  });

  test('spot in upper half of range leans bearish (-1)', () => {
    assert.equal(engine.analyzeOISupRes(chain(18700, rows)).score, -1);
  });

  test('spot in lower half of range leans bullish (+1)', () => {
    assert.equal(engine.analyzeOISupRes(chain(18300, rows)).score, 1);
  });

  test('support at or above resistance is ignored', () => {
    const inverted = [
      [19000, leg(10), leg(1000)],
      [18000, leg(1000), leg(10)],
    ];
    assert.equal(engine.analyzeOISupRes(chain(18500, inverted)).score, 0);
  });
});

describe('analyzeChangeInOI', () => {
  test('fresh put writing is bullish (+2)', () => {
    const r = engine.analyzeChangeInOI(chain(100, [[100, leg(0, 10), leg(0, 500)]]));
    assert.equal(r.score, 2);
  });

  test('fresh call writing is bearish (-2)', () => {
    const r = engine.analyzeChangeInOI(chain(100, [[100, leg(0, 500), leg(0, 10)]]));
    assert.equal(r.score, -2);
  });

  test('put unwinding is mildly bearish (-1)', () => {
    const r = engine.analyzeChangeInOI(chain(100, [[100, leg(0, -10), leg(0, -500)]]));
    assert.equal(r.score, -1);
  });

  test('call unwinding is mildly bullish (+1)', () => {
    const r = engine.analyzeChangeInOI(chain(100, [[100, leg(0, -500), leg(0, -10)]]));
    assert.equal(r.score, 1);
  });

  test('no change is neutral', () => {
    const r = engine.analyzeChangeInOI(chain(100, [[100, leg(0, 0), leg(0, 0)]]));
    assert.equal(r.score, 0);
  });
});

describe('analyzeIV', () => {
  const ivChain = (callIV, putIV) => chain(100, [[100, leg(1, 0, 0, callIV), leg(1, 0, 0, putIV)]]);

  test('put IV more than 15% above call IV is bearish skew (-1)', () => {
    assert.equal(engine.analyzeIV(ivChain(14, 17)).score, -1);
  });

  test('call IV more than 15% above put IV is bullish skew (+1)', () => {
    assert.equal(engine.analyzeIV(ivChain(17, 14)).score, 1);
  });

  test('similar IVs add no score', () => {
    assert.equal(engine.analyzeIV(ivChain(15, 15)).score, 0);
  });

  test('missing IV returns N/A', () => {
    const r = engine.analyzeIV(ivChain(0, 0));
    assert.equal(r.value, 'N/A');
    assert.equal(r.score, 0);
  });

  test('high IV adds a warning but no direction', () => {
    const r = engine.analyzeIV(ivChain(25, 25));
    assert.equal(r.score, 0);
    assert.match(r.explanation, /HIGH/);
  });
});

describe('analyzeVIX', () => {
  test('missing VIX scores 0', () => {
    const r = engine.analyzeVIX(null);
    assert.equal(r.score, 0);
    assert.equal(r.value, 'N/A');
  });

  test('normal VIX falling more than 3% is bullish (+1)', () => {
    assert.equal(engine.analyzeVIX({ last: 15, percentChange: -4 }).score, 1);
  });

  test('normal VIX rising more than 3% is bearish (-1)', () => {
    assert.equal(engine.analyzeVIX({ last: 15, percentChange: 4 }).score, -1);
  });

  test('high VIX spiking more than 5% is bearish (-1)', () => {
    assert.equal(engine.analyzeVIX({ last: 22, percentChange: 6 }).score, -1);
  });

  test('low VIX is neutral', () => {
    assert.equal(engine.analyzeVIX({ last: 10, percentChange: -5 }).score, 0);
  });
});

describe('analyzeVolumeOI', () => {
  test('heavy put volume with rising put OI is bullish (+1)', () => {
    const r = engine.analyzeVolumeOI(chain(100, [[100, leg(0, 0, 100), leg(0, 50, 1000)]]));
    assert.equal(r.score, 1);
  });

  test('heavy call volume with rising call OI is bearish (-1)', () => {
    const r = engine.analyzeVolumeOI(chain(100, [[100, leg(0, 50, 1000), leg(0, 0, 100)]]));
    assert.equal(r.score, -1);
  });

  test('balanced volume is neutral', () => {
    const r = engine.analyzeVolumeOI(chain(100, [[100, leg(0, 0, 500), leg(0, 0, 500)]]));
    assert.equal(r.score, 0);
  });
});

describe('getStrikeRecommendation', () => {
  const rows = [
    [99, leg(1), leg(1)],
    [100, leg(1), leg(1)],
    [101, leg(1), leg(1)],
    [102, leg(1), leg(1)],
  ];
  const oc = chain(100, rows);

  test('bullish intraday picks the ATM call at or above spot', () => {
    assert.equal(engine.getStrikeRecommendation(oc, 'BULLISH', 'intraday').strike, 100);
  });

  test('bullish positional picks one strike OTM', () => {
    assert.equal(engine.getStrikeRecommendation(oc, 'BULLISH', 'positional').strike, 101);
  });

  test('bearish intraday picks the ATM put at or below spot', () => {
    assert.equal(engine.getStrikeRecommendation(oc, 'BEARISH', 'intraday').strike, 100);
  });

  test('bearish positional picks one strike OTM', () => {
    assert.equal(engine.getStrikeRecommendation(oc, 'BEARISH', 'positional').strike, 99);
  });
});

describe('generateSignal', () => {
  // Chain built so that every rule points bullish: heavy put OI, fresh put writing, spot near support.
  const bullish = chain(18010, [
    [18000, leg(100, 100, 100, 17), leg(1000, 500, 1000, 14)],
    [18100, leg(300, 10, 100, 17), leg(100, 10, 100, 14)],
    [19000, leg(900, 10, 100, 17), leg(50, 10, 100, 14)],
  ]);

  test('returns NO SIGNAL with a data-check rule for an empty chain', () => {
    const s = engine.generateSignal(chain(0, []), null, 'NIFTY');
    assert.equal(s.signal, 'NO SIGNAL');
    assert.equal(s.direction, 'NEUTRAL');
    assert.equal(s.ruleResults[0].rule, 'Data Check');
  });

  test('score at or above +3 yields BUY CE', () => {
    const s = engine.generateSignal(bullish, { last: 15, percentChange: -4 }, 'NIFTY');
    assert.ok(s.totalScore >= 3, `expected score >= 3, got ${s.totalScore}`);
    assert.equal(s.signal, 'BUY CE (CALL)');
    assert.equal(s.direction, 'BULLISH');
    assert.equal(s.ruleResults.length, 7);
  });

  test('score at or below -3 yields BUY PE', () => {
    const bearish = chain(18990, [
      [18000, leg(50, 10, 100, 14), leg(900, 10, 100, 17)],
      [18900, leg(100, 10, 100, 14), leg(300, 10, 100, 17)],
      [19000, leg(1000, 500, 1000, 14), leg(100, 100, 100, 17)],
    ]);
    const s = engine.generateSignal(bearish, { last: 15, percentChange: 4 }, 'NIFTY');
    assert.ok(s.totalScore <= -3, `expected score <= -3, got ${s.totalScore}`);
    assert.equal(s.signal, 'BUY PE (PUT)');
    assert.equal(s.direction, 'BEARISH');
  });

  test('confidence is HIGH only at |score| >= 5', () => {
    const s = engine.generateSignal(bullish, { last: 15, percentChange: -4 }, 'NIFTY');
    assert.equal(s.confidence, s.totalScore >= 5 ? 'HIGH' : 'MEDIUM');
  });

  test('score total equals the sum of the rule scores', () => {
    const s = engine.generateSignal(bullish, null, 'NIFTY');
    assert.equal(
      s.totalScore,
      s.ruleResults.reduce((sum, r) => sum + r.score, 0)
    );
  });
});

describe('getRiskManagement', () => {
  const oc = chain(100, [
    [90, leg(1), leg(900)],
    [110, leg(900), leg(1)],
  ]);

  test('bullish stop-loss references the put-OI support strike', () => {
    assert.match(engine.getRiskManagement('BULLISH', 100, oc).stopLoss, /90/);
  });

  test('bearish stop-loss references the call-OI resistance strike', () => {
    assert.match(engine.getRiskManagement('BEARISH', 100, oc).stopLoss, /110/);
  });

  test('neutral direction means no trade', () => {
    assert.match(engine.getRiskManagement('NEUTRAL', 100, oc).stopLoss, /No signal/);
  });
});

describe('buildMarketSnapshot', () => {
  const oc = {
    records: { underlyingValue: 18010, timestamp: '27-Nov-2026 15:30:00', expiryDates: ['28-Nov-2026'] },
    filtered: {
      data: [
        { strikePrice: 18000, expiryDate: '28-Nov-2026', CE: leg(100), PE: { ...leg(1000), lastPrice: 60 } },
        { strikePrice: 18100, expiryDate: '28-Nov-2026', CE: { ...leg(900), lastPrice: 80 }, PE: leg(100) },
      ],
    },
  };

  test('reports levels, PCR, ATM strike and the NSE timestamp', () => {
    const s = engine.buildMarketSnapshot(oc, { last: 14.5, percentChange: -1.2 });
    assert.equal(s.spot, 18010);
    assert.equal(s.atmStrike, 18000);
    assert.equal(s.support, 18000);
    assert.equal(s.resistance, 18100);
    assert.equal(s.pcr, 1.1);
    assert.equal(s.dataAsOf, '27-Nov-2026 15:30:00');
    assert.equal(s.expiry, '28-Nov-2026');
    assert.deepEqual(s.vix, { value: 14.5, changePercent: -1.2 });
    assert.equal(s.strikes.length, 2);
    assert.equal(s.strikes[0].strike, 18000);
  });

  test('does not throw on missing data', () => {
    const s = engine.buildMarketSnapshot(undefined, null);
    assert.equal(s.spot, 0);
    assert.deepEqual(s.strikes, []);
    assert.equal(s.vix, null);
  });

  test('generateSignal includes the snapshot and the strike premium', () => {
    const s = engine.generateSignal(oc, null, 'NIFTY');
    assert.ok(s.marketSnapshot);
    const rec = engine.getStrikeRecommendation(oc, 'BULLISH', 'intraday');
    assert.equal(rec.optionType, 'CE');
    assert.equal(rec.premium, 80);
  });
});