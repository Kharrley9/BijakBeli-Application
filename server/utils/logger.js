const winston = require('winston');
const path = require('path');

const logger = winston.createLogger({
  level: 'info',
  format: winston.format.combine(
    winston.format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
    winston.format.errors({ stack: true }),
    winston.format.json()
  ),
  defaultMeta: { service: 'bijakbeli-api' },
  // Vercel's disk is read-only, so log files are only written when running on a PC
  transports: process.env.VERCEL
    ? []
    : [
        new winston.transports.File({
          filename: path.join(__dirname, '..', 'logs', 'error.log'),
          level: 'error',
        }),
        new winston.transports.File({
          filename: path.join(__dirname, '..', 'logs', 'combined.log'),
        }),
      ],
});

// Console too in production: hosts like Vercel show stdout as the service log.
logger.add(
  new winston.transports.Console({
    format:
      process.env.NODE_ENV === 'production'
        ? winston.format.simple()
        : winston.format.combine(winston.format.colorize(), winston.format.simple()),
  })
);

module.exports = logger;
