// An error with an HTTP status. Throw it anywhere in a route: the central error handler turns it into JSON.
class ApiError extends Error {
  constructor(status, message, details) {
    super(message);
    this.status = status;
    if (details) this.details = details;
  }
}

module.exports = ApiError;
