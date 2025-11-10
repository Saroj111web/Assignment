// src/core/worker.js
const { exec } = require('child_process');
const { findAndLockJob, updateJobState, requeueJob } = require('./job');
const logger = require('../util/logger');

const POLLING_INTERVAL = 1000; // 1 second

/**
 * Executes the job's command in a shell.
 */
function executeCommand(command) {
      return new Promise((resolve, reject) => {
            const child = exec(command, (error, stdout, stderr) => {
                  if (error) {
                        // 'error' object contains exit code
                        error.stdout = stdout;
                        error.stderr = stderr;
                        reject(error);
                        return;
                  }
                  resolve({ stdout, stderr });
            });
      });
}

/**
 * Handles a job that has failed execution.
 * Decides whether to retry or move to DLQ.
 */
function handleFailedJob(db, stmts, job, config) {
      const pid = process.pid;
      const newAttempts = job.attempts + 1;
      const maxRetries = job.max_retries || config.maxRetries || 3;

      if (newAttempts <= maxRetries) {
            // Retry with exponential backoff
            const baseBackoff = job.base_backoff || config.baseBackoff || 2;
            const delayInSeconds = Math.pow(baseBackoff, newAttempts);
            const nextRunAt = Math.floor(Date.now() / 1000) + delayInSeconds;

            logger.warn(
                  pid,
                  `Job ${job.id} failed. Retrying in ${delayInSeconds}s (Attempt ${newAttempts}/${maxRetries})`
            );
            requeueJob(db, stmts, job.id, newAttempts, nextRunAt);
      } else {
            // Max retries exceeded, move to Dead Letter Queue
            logger.error(
                  pid,
                  `Job ${job.id} failed permanently after ${maxRetries} retries. Moving to DLQ.`
            );
            updateJobState(db, stmts, job.id, 'dead');
      }
}

/**
 * The main worker loop.
 */
async function runWorkerLoop(db, stmts, config) {
      const pid = process.pid;
      logger.info(pid, 'Worker started. Polling for jobs...');

      // Flag for graceful shutdown
      let running = true;
      process.on('message', (msg) => {
            if (msg === 'shutdown') {
                  logger.warn(pid, 'Shutdown signal received. Finishing current job...');
                  running = false;
            }
      });

      while (running) {
            let job = null;
            try {
                  job = findAndLockJob(db, stmts);

                  if (job) {
                        logger.info(pid, `Processing job ${job.id}: ${job.command}`);
                        try {
                              // --- Execute the job ---
                              const { stdout, stderr } = await executeCommand(job.command);
                              // --- Job Succeeded ---
                              logger.info(pid, `Completed job ${job.id}`);
                              if (stdout) logger.info(pid, `STDOUT: ${stdout.trim()}`);
                              if (stderr) logger.warn(pid, `STDERR: ${stderr.trim()}`);
                              updateJobState(db, stmts, job.id, 'completed');

                        } catch (execError) {
                              // --- Job Failed ---
                              logger.error(pid, `Failed job ${job.id}. Exit code: ${execError.code}`);
                              if (execError.stderr) logger.error(pid, `STDERR: ${execError.stderr.trim()}`);
                              handleFailedJob(db, stmts, job, config);
                        }
                  } else {
                        // No job found, wait before polling again
                        if (running) {
                              await new Promise(resolve => setTimeout(resolve, POLLING_INTERVAL));
                        }
                  }
            } catch (err) {
                  logger.error(pid, 'Unhandled error in worker loop', err);
                  // If the job was locked but failed, release it
                  if (job) {
                        updateJobState(db, stmts, job.id, 'pending'); // Release lock
                  }
            }
      }

      logger.warn(pid, 'Worker shutting down.');
      process.exit(0);
}

module.exports = { runWorkerLoop };