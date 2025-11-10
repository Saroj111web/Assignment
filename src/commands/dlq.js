// src/commands/dlq.js
const jobCore = require('../core/job');
const Table = require('cli-table3');
const chalk = require('chalk');

function listDlq(db, stmts) {
      const jobs = jobCore.getJobsByState(db, stmts, 'dead');

      if (jobs.length === 0) {
            console.log(chalk.green('✅ Dead Letter Queue is empty.'));
            return;
      }

      console.log(chalk.bold.red('💀 Dead Letter Queue'));
      const table = new Table({
            head: [chalk.cyan('ID'), chalk.cyan('Command'), chalk.cyan('Attempts')],
      });

      jobs.forEach((job) => {
            table.push([job.id, job.command, job.attempts]);
      });

      console.log(table.toString());
}

function retryDlqJob(db, stmts, jobId) {
      const job = jobCore.getJob(db, stmts, jobId);
      if (!job) {
            console.error(chalk.red(`Error: Job ${jobId} not found.`));
            return;
      }
      if (job.state !== 'dead') {
            console.error(chalk.yellow(`Warning: Job ${jobId} is not in DLQ.`));
            return;
      }

      // Reset attempts and requeue
      const nextRunAt = Math.floor(Date.now() / 1000);
      jobCore.requeueJob(db, stmts, jobId, 0, nextRunAt);

      console.log(chalk.green(`♻️ Requeued job ${jobId}.`));
}

module.exports = { listDlq, retryDlqJob };