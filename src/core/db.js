// src/core/db.js
const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');

// Create .queue directory if it doesn't exist
const dbDir = path.join(process.cwd(), '.queue');
if (!fs.existsSync(dbDir)) {
      fs.mkdirSync(dbDir);
}

const dbPath = path.join(dbDir, 'queue.db');
const db = new Database(dbPath);

function setup() {
      // Use WAL mode for better concurrency (multiple readers, one writer)
      db.pragma('journal_mode = WAL');

      // Jobs table
      db.exec(`
    CREATE TABLE IF NOT EXISTS jobs (
      id TEXT PRIMARY KEY,
      command TEXT NOT NULL,
      state TEXT NOT NULL DEFAULT 'pending',
      attempts INTEGER NOT NULL DEFAULT 0,
      max_retries INTEGER NOT NULL DEFAULT 3,
      base_backoff INTEGER NOT NULL DEFAULT 2,
      run_at INTEGER NOT NULL DEFAULT (strftime('%s', 'now')),
      created_at INTEGER NOT NULL DEFAULT (strftime('%s', 'now')),
      updated_at INTEGER NOT NULL DEFAULT (strftime('%s', 'now'))
    )
  `);

      // Index for efficient worker polling
      db.exec(`
    CREATE INDEX IF NOT EXISTS idx_jobs_state_run_at 
    ON jobs (state, run_at)
  `);

      return db;
}

module.exports = { db: setup() };