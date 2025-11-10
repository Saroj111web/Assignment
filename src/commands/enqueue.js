// src/commands/enqueue.js
const jobCore = require('../core/job');
const chalk = require('chalk');

function enqueueJob(db, stmts, jobJson, defaults) {
      try {
            const jobData = JSON.parse(jobJson);
            const job = jobCore.createJob(db, stmts, jobData, defaults);
            console.log(chalk.green(`✅ Successfully enqueued job: ${job.id}`));
      } catch (err) {
            if (err instanceof SyntaxError) {
                  console.error(chalk.red('Error: Invalid JSON string provided.'));
            } else {
                  console.error(chalk.red(`Error: ${err.message}`));
            }
      }
}

module.exports = { enqueueJob };