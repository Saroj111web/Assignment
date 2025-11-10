// src/commands/worker.js
const cluster = require('cluster');
const { runWorkerLoop } = require('../core/worker');
const { db } = require('../core/db');
const { getAllConfig } = require('../core/config');
const { prepareStatements } = require('../core/job');
const logger = require('../util/logger');
const chalk = require('chalk');

function startWorkers(options) {
      const count = Number(options.count) || 1;

      if (cluster.isMaster) {
            console.log(chalk.bold.blue(`Starting ${count} worker(s)...`));
            console.log(chalk.gray('Press Ctrl+C to stop workers gracefully.'));

            // Fork workers.
            for (let i = 0; i < count; i++) {
                  cluster.fork();
            }

            cluster.on('exit', (worker, code, signal) => {
                  // Re-spawn worker if it died unexpectedly
                  if (code !== 0 && !worker.exitedAfterDisconnect) {
                        logger.error(
                              'Master',
                              `Worker ${worker.process.pid} died. Respawning...`
                        );
                        cluster.fork();
                  }
            });

            // Handle graceful shutdown
            process.on('SIGINT', () => {
                  console.log(chalk.yellow('\nGraceful shutdown initiated...'));
                  for (const id in cluster.workers) {
                        cluster.workers[id].send('shutdown');
                  }
                  // Give workers 5 seconds to finish
                  setTimeout(() => {
                        console.log(chalk.red('Forcing shutdown.'));
                        process.exit(0);
                  }, 5000);
            });

      } else {
            // This is a worker process
            const config = getAllConfig();
            // Each worker needs its own set of prepared statements
            const stmts = prepareStatements(db);
            runWorkerLoop(db, stmts, config);
      }
}

// The 'stop' command is conceptual.
// The `start` command runs in the foreground, so 'stop' is just Ctrl+C.
function stopWorkers() {
      console.log(
            chalk.yellow(
                  'To stop workers, press Ctrl+C in the terminal where `queuectl worker start` is running.'
            )
      );
}

module.exports = { startWorkers, stopWorkers };