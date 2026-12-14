const jwt = require("jsonwebtoken");

const readToken = (req) => {
  const header = req.headers.authorization;
  return header && header.startsWith("Bearer ") ? header.slice(7) : null;
};

// Requires a valid access token. Sets req.user = { id, role }.
exports.protect = (req, res, next) => {
  const token = readToken(req);
  if (!token) return res.status(401).json({ error: "Not authorized" });
  try {
    req.user = jwt.verify(token, process.env.JWT_SECRET);
    next();
  } catch (err) {
    res.status(401).json({ error: err.name === "TokenExpiredError" ? "Token expired" : "Token invalid" });
  }
};

// Role-based access control, enforced on the server: authorize("admin", "staff")
exports.authorize =
  (...roles) =>
  (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({ error: "You do not have permission to do this" });
    }
    next();
  };

// Reads the token when there is a valid one, but lets anonymous visitors through.
exports.optionalAuth = (req, res, next) => {
  const token = readToken(req);
  if (token) {
    try {
      req.user = jwt.verify(token, process.env.JWT_SECRET);
    } catch {
      // invalid or expired token: treat as a guest
    }
  }
  next();
};
