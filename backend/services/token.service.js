// Access tokens: short-lived JWTs sent in the Authorization header.
// Refresh tokens: random strings in an HTTP-only cookie, stored hashed, rotated on every use.
const crypto = require("crypto");
const jwt = require("jsonwebtoken");
const RefreshToken = require("../models/refreshToken.model");

const ACCESS_TTL = process.env.ACCESS_TOKEN_TTL || "15m";
const REFRESH_DAYS = Number(process.env.REFRESH_TOKEN_DAYS) || 7;
const COOKIE_NAME = "refreshToken";

const hash = (token) => crypto.createHash("sha256").update(token).digest("hex");

const signAccessToken = (user) =>
  jwt.sign({ id: String(user._id), role: user.role }, process.env.JWT_SECRET, { expiresIn: ACCESS_TTL });

async function issueRefreshToken(user, family = crypto.randomUUID()) {
  const token = crypto.randomBytes(48).toString("hex");
  await RefreshToken.create({
    user: user._id,
    tokenHash: hash(token),
    family,
    expiresAt: new Date(Date.now() + REFRESH_DAYS * 24 * 60 * 60 * 1000),
  });
  return token;
}

// Returns { userId, token } for a valid refresh token and replaces it with a new one.
// If a token that was already used shows up again, the whole family is revoked (token theft).
async function rotateRefreshToken(token) {
  if (typeof token !== "string" || !token) return null;
  const stored = await RefreshToken.findOne({ tokenHash: hash(token) });
  if (!stored) return null;

  if (stored.revokedAt) {
    await RefreshToken.updateMany({ family: stored.family, revokedAt: null }, { revokedAt: new Date() });
    return null;
  }
  if (stored.expiresAt < new Date()) return null;

  const fresh = await issueRefreshToken({ _id: stored.user }, stored.family);
  stored.revokedAt = new Date();
  stored.replacedBy = hash(fresh);
  await stored.save();
  return { userId: stored.user, token: fresh };
}

async function revokeRefreshToken(token) {
  if (typeof token !== "string" || !token) return;
  const stored = await RefreshToken.findOne({ tokenHash: hash(token) });
  if (stored) await RefreshToken.updateMany({ family: stored.family, revokedAt: null }, { revokedAt: new Date() });
}

const isProduction = () => process.env.NODE_ENV === "production";

const cookieOptions = () => ({
  httpOnly: true, // JavaScript in the browser can never read it (XSS-safe)
  secure: isProduction(), // HTTPS only in production
  sameSite: process.env.COOKIE_SAMESITE || "lax",
  path: "/api/v1/auth",
  maxAge: REFRESH_DAYS * 24 * 60 * 60 * 1000,
});

module.exports = {
  COOKIE_NAME,
  signAccessToken,
  issueRefreshToken,
  rotateRefreshToken,
  revokeRefreshToken,
  cookieOptions,
  hash,
};
