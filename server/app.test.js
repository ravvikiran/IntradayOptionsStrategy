const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

// Use a throwaway journal file and make sure nothing touches the real one.
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'journal-test-'));
process.env.JOURNAL_FILE = path.join(tmpDir, 'journal.json');

const app = require('./index');

let server;
let base;

before(async () => {
  await new Promise(resolve => {
    server = app.listen(0, '127.0.0.1', resolve);
  });
  base = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  await new Promise(resolve => server.close(resolve));
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

const json = (method, url, body) =>
  fetch(base + url, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

const bullishTrade = {
  symbol: 'nifty',
  direction: 'BULLISH',
  entryPrice: 100,
  spotAtEntry: 100,
  stopLoss: 90,
  target: 120,
};

test('health endpoint reports version and status', async () => {
  const res = await fetch(`${base}/api/health`);
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.status, 'healthy');
  assert.match(body.version, /^\d+\.\d+\.\d+$/);
});

test('sends a content security policy and hides x-powered-by', async () => {
  const res = await fetch(`${base}/api/health`);
  assert.match(res.headers.get('content-security-policy') || '', /default-src 'self'/);
  assert.equal(res.headers.get('x-powered-by'), null);
});

test('CORS allows local origins and does not echo unknown ones', async () => {
  const bad = await fetch(`${base}/api/health`, { headers: { Origin: 'https://evil.example' } });
  assert.equal(bad.headers.get('access-control-allow-origin'), null);
  const good = await fetch(`${base}/api/health`, { headers: { Origin: 'http://localhost:3000' } });
  assert.equal(good.headers.get('access-control-allow-origin'), 'http://localhost:3000');
});

test('unknown API route returns 404 JSON', async () => {
  const res = await fetch(`${base}/api/nope`);
  assert.equal(res.status, 404);
});

test('invalid symbols are rejected before calling NSE', async () => {
  const a = await fetch(`${base}/api/signals/generate/FOO`);
  assert.equal(a.status, 400);
  const b = await fetch(`${base}/api/nse/option-chain/FOO`);
  assert.equal(b.status, 400);
});

test('malformed JSON returns 400 without leaking internals', async () => {
  const res = await fetch(`${base}/api/journal`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{ not json',
  });
  assert.equal(res.status, 400);
  const body = await res.json();
  assert.equal(body.error, 'Invalid JSON body');
});

test('journal: create, reject duplicate, close with P&L, stats', async () => {
  const created = await json('POST', '/api/journal', bullishTrade);
  assert.equal(created.status, 201);
  const trade = await created.json();
  assert.equal(trade.symbol, 'NIFTY');
  assert.equal(trade.status, 'open');
  assert.equal(trade.riskReward, '1:2.0');

  const dup = await json('POST', '/api/journal', bullishTrade);
  assert.equal(dup.status, 409);

  const bad = await json('POST', `/api/journal/${trade.id}/close`, { exitPrice: -5 });
  assert.equal(bad.status, 400);

  const closed = await json('POST', `/api/journal/${trade.id}/close`, { exitPrice: 110 });
  assert.equal(closed.status, 200);
  const closedTrade = await closed.json();
  assert.equal(closedTrade.pnl, 10);
  assert.equal(closedTrade.status, 'closed_manual');

  const again = await json('POST', `/api/journal/${trade.id}/close`, { exitPrice: 110 });
  assert.equal(again.status, 400);

  const stats = await (await fetch(`${base}/api/journal/stats`)).json();
  assert.equal(stats.closed, 1);
  assert.equal(stats.wins, 1);
  assert.equal(stats.totalPnl, '10.00');
});

test('journal: bearish close computes P&L in the right direction', async () => {
  const res = await json('POST', '/api/journal', { ...bullishTrade, symbol: 'BANKNIFTY', direction: 'BEARISH' });
  const trade = await res.json();
  const closed = await (await json('POST', `/api/journal/${trade.id}/close`, { exitPrice: 95 })).json();
  assert.equal(closed.pnl, 5);
});

test('journal: invalid feedback is rejected, valid feedback saved', async () => {
  const list = await (await fetch(`${base}/api/journal`)).json();
  const id = list[0].id;
  assert.equal((await json('POST', `/api/journal/${id}/feedback`, { feedback: 'meh' })).status, 400);
  const ok = await json('POST', `/api/journal/${id}/feedback`, { feedback: 'good_signal' });
  assert.equal(ok.status, 200);
  assert.equal((await ok.json()).feedback, 'good_signal');
});

test('journal: CSV export neutralizes spreadsheet formulas', async () => {
  const res = await json('POST', '/api/journal', {
    ...bullishTrade,
    symbol: 'FINNIFTY',
    notes: '=HYPERLINK("http://evil.example")',
  });
  assert.equal(res.status, 201);
  const response = await fetch(`${base}/api/journal/export.csv`);
  const bytes = new Uint8Array(await response.clone().arrayBuffer());
  assert.deepEqual([...bytes.slice(0, 3)], [0xef, 0xbb, 0xbf], 'expected a UTF-8 BOM so Excel reads it correctly');
  const csv = await response.text();
  assert.match(csv, /^id,symbol,/);
  assert.ok(csv.includes(`"'=HYPERLINK(""http://evil.example"")"`), 'formula should be prefixed with an apostrophe');
});

test('journal: JSON import adds new trades and skips existing ids', async () => {
  const backup = await (await fetch(`${base}/api/journal/export.json`)).json();
  const before = backup.length;

  const dupes = await (await json('POST', '/api/journal/import', backup)).json();
  assert.equal(dupes.added, 0);
  assert.equal(dupes.skipped, before);

  const fresh = [{ id: 'import-1', symbol: 'nifty', direction: 'BULLISH', status: 'target_hit', pnl: 12.5 }];
  const result = await (await json('POST', '/api/journal/import', fresh)).json();
  assert.equal(result.added, 1);
  assert.equal(result.total, before + 1);

  assert.equal((await json('POST', '/api/journal/import', { nope: true })).status, 400);
});

test('journal: delete removes a trade and 404s afterwards', async () => {
  assert.equal((await fetch(`${base}/api/journal/import-1`, { method: 'DELETE' })).status, 200);
  assert.equal((await fetch(`${base}/api/journal/import-1`, { method: 'DELETE' })).status, 404);
});

test('journal: a backup file is kept and used if the main file is corrupt', async () => {
  const file = process.env.JOURNAL_FILE;
  assert.ok(fs.existsSync(`${file}.bak`), 'expected a .bak file after several writes');
  const expected = JSON.parse(fs.readFileSync(`${file}.bak`, 'utf8')).length;
  fs.writeFileSync(file, '{corrupt');
  const list = await (await fetch(`${base}/api/journal`)).json();
  assert.equal(list.length, expected);
});
