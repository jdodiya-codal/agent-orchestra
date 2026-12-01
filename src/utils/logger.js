/**
 * Central structured logger supporting log levels and formatted output.
 */
export const LogLevel = {
  DEBUG: 0,
  INFO: 1,
  WARN: 2,
  ERROR: 3,
};

const LEVEL_NAMES = ['DEBUG', 'INFO', 'WARN', 'ERROR'];

class Logger {
  constructor(level = LogLevel.INFO) {
    this.level = level;
  }

  setLevel(level) {
    this.level = level;
  }

  _format(levelName, message, meta = null) {
    const timestamp = new Date().toISOString();
    const metaStr = meta ? ` ${JSON.stringify(meta)}` : '';
    return `[${timestamp}] [${levelName}] ${message}${metaStr}`;
  }

  debug(message, meta = null) {
    if (this.level <= LogLevel.DEBUG) {
      console.log(this._format('DEBUG', message, meta));
    }
  }

  info(message, meta = null) {
    if (this.level <= LogLevel.INFO) {
      console.log(this._format('INFO', message, meta));
    }
  }

  warn(message, meta = null) {
    if (this.level <= LogLevel.WARN) {
      console.warn(this._format('WARN', message, meta));
    }
  }

  error(message, meta = null) {
    if (this.level <= LogLevel.ERROR) {
      console.error(this._format('ERROR', message, meta));
    }
  }
}

export const logger = new Logger(
  process.env.LOG_LEVEL ? LogLevel[process.env.LOG_LEVEL.toUpperCase()] ?? LogLevel.INFO : LogLevel.INFO
);
