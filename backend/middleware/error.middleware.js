// Centralized error handling: every error thrown in a route ends up here
// (Express 5 forwards rejected promises from async handlers automatically).
const mongoose = require("mongoose");
const multer = require("multer");

exports.notFound = (req, res) => res.status(404).json({ error: "Route not found" });

// eslint-disable-next-line no-unused-vars
exports.errorHandler = (err, req, res, next) => {
  let status = err.status || err.statusCode || 500;
  let message = err.message;
  let details;

  if (err instanceof mongoose.Error.ValidationError) {
    status = 400;
    details = Object.fromEntries(Object.entries(err.errors).map(([field, e]) => [field, e.message]));
    message = "Validation failed";
  } else if (err instanceof mongoose.Error.CastError) {
    status = 400;
    message = `Invalid ${err.path}`;
  } else if (err.code === 11000) {
    status = 409;
    message = `${Object.keys(err.keyValue || { value: 1 })[0]} already exists`;
  } else if (err instanceof multer.MulterError) {
    status = 400;
  } else if (err.type === "entity.parse.failed") {
    status = 400;
    message = "Malformed JSON";
  }

  if (status >= 500) {
    console.error(err);
    message = "Internal server error";
  }
  res.status(status).json(details ? { error: message, details } : { error: message });
};
