const { rateLimit } = require("express-rate-limit");
const { filterXSS } = require("xss");

// Removes HTML from every string and drops keys that start with "$" or contain "."
// (blocks stored XSS and NoSQL operator injection such as { "email": { "$gt": "" } }).
function clean(value) {
  if (typeof value === "string") return filterXSS(value, { whiteList: {}, stripIgnoreTag: true, stripIgnoreTagBody: ["script", "style"] });
  if (Array.isArray(value)) return value.map(clean);
  if (value && typeof value === "object") {
    const out = {};
    for (const [key, v] of Object.entries(value)) {
      if (key.startsWith("$") || key.includes(".")) continue;
      out[key] = key === "password" && typeof v === "string" ? v : clean(v); // passwords are only hashed, never shown
    }
    return out;
  }
  return value;
}

const sanitizeBody = (req, res, next) => {
  if (req.body && typeof req.body === "object") req.body = clean(req.body);
  next();
};

const isTest = () => process.env.NODE_ENV === "test";

// General limit for the whole API.
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: Number(process.env.RATE_LIMIT_MAX) || 500,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  skip: isTest,
  message: { error: "Too many requests, please try again later" },
});

// Strict limit for login / register: only failed attempts count (brute-force protection).
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: Number(process.env.AUTH_RATE_LIMIT_MAX) || 10,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  skipSuccessfulRequests: true,
  skip: isTest,
  message: { error: "Too many attempts, please try again in 15 minutes" },
});

module.exports = { clean, sanitizeBody, apiLimiter, authLimiter };
