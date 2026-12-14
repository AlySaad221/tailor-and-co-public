const fs = require("fs");
const path = require("path");
const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const cookieParser = require("cookie-parser");
const mongoose = require("mongoose");
const YAML = require("yaml");
const swaggerUi = require("swagger-ui-express");

const v1 = require("./routes");
const { sanitizeBody, apiLimiter } = require("./middleware/security.middleware");
const { notFound, errorHandler } = require("./middleware/error.middleware");

// Only the front-end origin(s) listed in CLIENT_URL may call the API from a browser.
const allowedOrigins = (process.env.CLIENT_URL || "http://localhost:4200")
  .split(",")
  .map((o) => o.trim())
  .filter(Boolean);

const app = express();
app.set("trust proxy", Number(process.env.TRUST_PROXY ?? 1)); // real client IP behind Render / Vercel
app.disable("x-powered-by");

// security headers; the Swagger UI page needs its own scripts, so it gets the same headers without the CSP
const secureHeaders = helmet();
const docsHeaders = helmet({ contentSecurityPolicy: false });
app.use((req, res, next) => (req.path.startsWith("/api/v1/docs") ? docsHeaders : secureHeaders)(req, res, next));
app.use(cors({ origin: allowedOrigins, credentials: true }));
app.use(express.json({ limit: "100kb" }));
app.use(cookieParser());
app.use(sanitizeBody);

// health check for the host and the CI pipeline: 503 while the database is down
const health = (req, res) => {
  const db = mongoose.connection.readyState === 1 ? "up" : "down";
  res.status(db === "up" ? 200 : 503).json({ status: db === "up" ? "ok" : "degraded", db, uptime: Math.round(process.uptime()) });
};
app.get("/api/health", health);
app.get("/api/v1/health", health);

// API documentation (OpenAPI / Swagger)
const spec = YAML.parse(fs.readFileSync(path.join(__dirname, "docs", "openapi.yaml"), "utf8"));
app.get("/api/v1/openapi.json", (req, res) => res.json(spec));
app.use("/api/v1/docs", swaggerUi.serve, swaggerUi.setup(spec));

app.use("/api/v1", apiLimiter, v1);

app.use(notFound);
app.use(errorHandler);

module.exports = app;
module.exports.allowedOrigins = allowedOrigins;
