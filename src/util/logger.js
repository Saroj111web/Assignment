// src/util/logger.js
const chalk = require('chalk');

const getTimestamp = () => new Date().toLocaleTimeString();

function log(pid, message) {
      console.log(
            `[${chalk.gray(getTimestamp())}] [${chalk.blue('WORKER-' + pid)}] ${message}`
      );
}

function info(pid, message) {
      log(pid, chalk.green(message));
}

function warn(pid, message) {
      log(pid, chalk.yellow(message));
}

function error(pid, message, err) {
      log(
            pid,
            chalk.red(message) + (err ? `\n${err.stack || err.message}` : '')
      );
}

module.exports = {
      info,
      warn,
      error,
};