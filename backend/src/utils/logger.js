import { createLogger, format, transports } from "winston";

const consoleLogFormat = format.combine(
  format.colorize(),
  format.printf(({ level, message, timestamp }) => {
    return `${level}:${message}`;
  }),
);

const logger = createLogger({
  level: "info",
  format: format.combine(format.timestamp(), format.json()),
  transports: [
    new transports.Console({ format: consoleLogFormat }),
    new transports.File({ filename: "app.log", level: "info" }),
    new transports.File({ filename: "error.log", level: "error" }),
  ],
});

export default logger;
