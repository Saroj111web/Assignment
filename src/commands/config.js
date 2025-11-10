// src/commands/config.js
const configCore = require('../core/config');
const chalk = require('chalk');
const Table = require('cli-table3');

function setConfig(key, value) {
      // Try to parse as number
      const numValue = Number(value);
      const finalValue = !isNaN(numValue) ? numValue : value;

      configCore.setConfig(key, finalValue);
      console.log(chalk.green(`Set ${key} = ${finalValue}`));
}

function showConfig() {
      const config = configCore.getAllConfig();
      console.log(chalk.bold('🔧 Current Configuration'));

      const table = new Table({
            head: [chalk.cyan('Key'), chalk.cyan('Value')],
      });

      if (Object.keys(config).length === 0) {
            console.log(chalk.yellow('No configuration set. Using defaults.'));
            return;
      }

      for (const [key, value] of Object.entries(config)) {
            table.push([key, value]);
      }
      console.log(table.toString());
}

module.exports = { setConfig, showConfig };