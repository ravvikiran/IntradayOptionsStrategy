const fs = require('fs');
const path = require('path');

/**
 * File-backed journal storage.
 *
 * - Path can be overridden with the JOURNAL_FILE env var (used by tests).
 * - Writes are atomic: data goes to a temp file, then the temp file replaces the
 *   journal. The previous version is kept as `<file>.bak`.
 * - If the main file is corrupt, the backup is used.
 */
function journalPath() {
  return process.env.JOURNAL_FILE || path.join(__dirname, '../data/trade-journal.json');
}

function parseEntries(raw) {
  const parsed = JSON.parse(raw);
  return Array.isArray(parsed) ? parsed : [];
}

function readJournal() {
  const file = journalPath();
  if (!fs.existsSync(file)) {
    writeJournal([]);
    return [];
  }
  try {
    return parseEntries(fs.readFileSync(file, 'utf8'));
  } catch (err) {
    console.error('Failed to read journal:', err.message);
    const backup = `${file}.bak`;
    if (fs.existsSync(backup)) {
      try {
        const entries = parseEntries(fs.readFileSync(backup, 'utf8'));
        console.error('Recovered journal from backup file.');
        return entries;
      } catch (backupErr) {
        console.error('Backup journal is also unreadable:', backupErr.message);
      }
    }
    return [];
  }
}

function writeJournal(entries) {
  const file = journalPath();
  const dir = path.dirname(file);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });

  const tmp = `${file}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(entries, null, 2));
  if (fs.existsSync(file)) {
    try {
      // Only back up a readable file so a corrupt journal never overwrites a good backup.
      parseEntries(fs.readFileSync(file, 'utf8'));
      fs.copyFileSync(file, `${file}.bak`);
    } catch (err) {
      console.error('Could not update journal backup:', err.message);
    }
  }
  fs.renameSync(tmp, file);
}

module.exports = { readJournal, writeJournal, journalPath };
