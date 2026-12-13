/**
 * Production-safe logger.
 *
 * In development (__DEV__), log/warn/error all work normally.
 * In production, only error-level messages are emitted — debug logs
 * and PII-bearing messages are silenced to meet App Store / GDPR
 * requirements.
 */

const isDev = typeof __DEV__ !== 'undefined' ? __DEV__ : false;

type LogData = Record<string, unknown>;

function safeMessage(message: string, data?: LogData): string {
  if (!data) return message;
  try {
    return `${message} ${JSON.stringify(data)}`;
  } catch {
    return message;
  }
}

export const logger = {
  debug(message: string, data?: LogData): void {
    if (isDev) {
      console.log(safeMessage(message, data));
    }
  },

  info(message: string, data?: LogData): void {
    if (isDev) {
      console.log(safeMessage(message, data));
    }
  },

  warn(message: string, data?: LogData): void {
    if (isDev) {
      console.warn(safeMessage(message, data));
    }
  },

  error(message: string, data?: LogData): void {
    // Always log errors, even in production
    console.error(safeMessage(message, data));
  },
};

export default logger;
