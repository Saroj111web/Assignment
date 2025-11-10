// src/commands/status.js
const jobCore = require('../core/job');
const Table = require('cli-table3');
const chalk = require('chalk');

function showStatus(db, stmts) {
      const stats = jobCore.getStats(db, stmts);

      console.log(chalk.bold('📊 Queue Status'));

      const table = new Table({
            head: [chalk.cyan('State'), chalk.cyan('Count')],
      });

      let total = 0;
      const stateMap = {
            pending: 0,
            processing: 0,
            completed: 0,
            dead: 0,
            failed: 0, // 'failed' isn't used, but good to show 0
      };

      stats.forEach((row) => {
            stateMap[row.state] = row.count;
            total += row.count;
      });

      table.push(
            { [chalk.yellow('Pending')]: [stateMap.pending] },
            { [chalk.blue('Processing')]: [stateMap.processing] },
            { [chalk.green('Completed')]: [stateMap.completed] },
            { [chalk.red('Dead')]: [stateMap.dead] },
            { [chalk.bold('Total')]: [total] }
      );

      console.log(table.toString());
}

module.exports = { showStatus };