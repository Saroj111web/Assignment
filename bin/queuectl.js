#!/usr/bin/env node

const { Command } = require('commander');
const program = new Command();

// --- Core Initialization ---
// We initialize DB and Config ONCE and pass them around.
const { db } = require('../src/core/db');
const configCore = require('../src/core/config');
const jobCore = require('../src/core/job');
const stmts = jobCore.prepareStatements(db); // Prepare all SQL statements
// ----------------------------

// --- Command Handlers ---
const { enqueueJob } = require('../src/commands/enqueue');
const { listJobs } = require('../src/commands/list');
const { showStatus } = require('../src/commands/status');
const { setConfig, showConfig } = require('../src/commands/config');
const { listDlq, retryDlqJob } = require('../src/commands/dlq');
const { startWorkers, stopWorkers } = require('../src/commands/worker');
// ----------------------------

program
      .name('queuectl')
      .description('A CLI-based background job queue system')
      .version('1.0.0');

// --- Enqueue Command ---
program
      .command('enqueue <jobJson>')
      .description('Add a new job to the queue (e.g., \'{"id":"j1","command":"ls"}\')')
      .action((jobJson) => {
            const defaults = {
                  maxRetries: configCore.getConfig('max-retries'),
                  baseBackoff: configCore.getConfig('base-backoff'),
            };
            enqueueJob(db, stmts, jobJson, defaults);
      });

// --- Worker Commands ---
const worker = program.command('worker').description('Manage worker processes');

worker
      .command('start')
      .description('Start one or more worker processes')
      .option('-c, --count <n>', 'Number of workers to start', 1)
      .action(startWorkers); // Note: This command is long-running

worker
      .command('stop')
      .description('Stop running workers (gracefully)')
      .action(stopWorkers);

// --- Status Command ---
program
      .command('status')
      .description('Show summary of all job states')
      .action(() => showStatus(db, stmts));

// --- List Command ---
program
      .command('list')
      .description('List jobs by state')
      .option('-s, --state <state>', 'Job state (pending, completed, dead)', 'pending')
      .action((options) => listJobs(db, stmts, options));

// --- DLQ Commands ---
const dlq = program.command('dlq').description('Manage the Dead Letter Queue');

dlq
      .command('list')
      .description('View all jobs in the DLQ')
      .action(() => listDlq(db, stmts));

dlq
      .command('retry <jobId>')
      .description('Retry a specific job from the DLQ')
      .action((jobId) => retryDlqJob(db, stmts, jobId));

// --- Config Commands ---
const config = program.command('config').description('Manage system configuration');

config
      .command('set <key> <value>')
      .description('Set a configuration value (e.g., max-retries 3)')
      .action(setConfig);

config
      .command('show')
      .description('Show all current configuration values')
      .action(showConfig);


// --- Finalization ---
// Make the file executable:
// chmod +x bin/queuectl
program.parse(process.argv);