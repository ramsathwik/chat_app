import { ApiError } from "../utils/api-error.js";
import logger from "../utils/logger.js";
export const errorHandler = (err, req, res, next) => {
  logger.error(err.message || "Internal Server Error");
  res.status(err.statusCode || 500).json({
    success: false,
    statusCode: err.statusCode || 500,
    message: err.message || "Internal Server Error",
    errors: err.errors || [],
  });
};
