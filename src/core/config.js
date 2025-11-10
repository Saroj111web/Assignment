// src/core/config.js
const fs = require('fs');
const path = require('path');

const configDir = path.join(process.cwd(), '.queue');
const configPath = path.join(configDir, 'config.json');

// Ensure directory exists
if (!fs.existsSync(configDir)) {
      fs.mkdirSync(configDir);
}

function getAllConfig() {
      if (!fs.existsSync(configPath)) {
            return {};
      }
      try {
            const data = fs.readFileSync(configPath, 'utf-8');
            return JSON.parse(data);
      } catch (e) {
            return {};
      }
}

function setConfig(key, value) {
      const config = getAllConfig();
      config[key] = value;
      fs.writeFileSync(configPath, JSON.stringify(config, null, 2));
      return config;
}

function getConfig(key, defaultValue) {
      const config = getAllConfig();
      return config[key] !== undefined ? config[key] : defaultValue;
}

module.exports = {
      getAllConfig,
      setConfig,
      getConfig,
};