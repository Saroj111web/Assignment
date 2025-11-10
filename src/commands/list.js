// src/commands/list.js
const jobCore = require('../core/job');
const Table = require('cli-table3');
const chalk = require('chalk');

function listJobs(db, stmts, options) {
      const state = options.state || 'pending';
      const jobs = jobCore.getJobsByState(db, stmts, state);

      if (jobs.length === 0) {
            console.log(chalk.yellow(`No jobs found with state: ${state}`));
            return;
      }

      const table = new Table({
            head: [
                  chalk.cyan('ID'),
                  chalk.cyan('Command'),
                  chalk.cyan('Attempts'),
                  chalk.cyan('Last Updated'),
            ],
            colWidths: [30, 40, 10, 30],
      });

      jobs.forEach((job) => {
            table.push([
                  job.id,
                  job.command,
                  job.attempts,
                  new Date(job.updated_at * 1000).toLocaleString(),
            ]);
      });

      console.log(table.toString());
}

module.exports = { listJobs };