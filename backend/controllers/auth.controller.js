const bcrypt = require("bcryptjs");
const User = require("../models/user.model");
const ApiError = require("../utils/ApiError");
const tokens = require("../services/token.service");

const isString = (value) => typeof value === "string" && value.trim() !== "";
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const BCRYPT_ROUNDS = 12;

// Sends the access token in the body and the refresh token in an HTTP-only cookie.
async function startSession(res, user, status = 200) {
  const refreshToken = await tokens.issueRefreshToken(user);
  res.cookie(tokens.COOKIE_NAME, refreshToken, tokens.cookieOptions());
  res.status(status).json({ accessToken: tokens.signAccessToken(user), user });
}

// POST /api/v1/auth/register
exports.register = async (req, res) => {
  const { name, email, password, phone, address } = req.body;
  if (!isString(name) || !isString(email) || !isString(password)) {
    throw new ApiError(400, "Name, email and password are required");
  }
  if (!EMAIL.test(email.trim())) throw new ApiError(400, "Email is not valid");
  if (password.length < 8 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) {
    throw new ApiError(400, "Password must be at least 8 characters and contain a letter and a number");
  }
  if (await User.exists({ email: email.trim().toLowerCase() })) throw new ApiError(409, "Email is already registered");

  // role is never taken from the request: new accounts are always customers
  const user = await User.create({
    name,
    email,
    password: await bcrypt.hash(password, BCRYPT_ROUNDS), // bcrypt adds a random salt to every hash
    phone: isString(phone) ? phone : undefined,
    address: isString(address) ? address : undefined,
  });
  await startSession(res, user, 201);
};

// POST /api/v1/auth/login
exports.login = async (req, res) => {
  const { email, password } = req.body;
  if (!isString(email) || !isString(password)) throw new ApiError(400, "Email and password are required");

  const user = await User.findOne({ email: email.trim().toLowerCase() });
  if (!user || !(await bcrypt.compare(password, user.password))) {
    throw new ApiError(401, "Invalid email or password");
  }
  await startSession(res, user);
};

// POST /api/v1/auth/refresh  — rotation: the old refresh token is revoked and a new one is set
exports.refresh = async (req, res) => {
  const rotated = await tokens.rotateRefreshToken(req.cookies?.[tokens.COOKIE_NAME]);
  if (!rotated) {
    res.clearCookie(tokens.COOKIE_NAME, { ...tokens.cookieOptions(), maxAge: undefined });
    throw new ApiError(401, "Session expired, please log in again");
  }
  const user = await User.findById(rotated.userId);
  if (!user) throw new ApiError(401, "Session expired, please log in again");

  res.cookie(tokens.COOKIE_NAME, rotated.token, tokens.cookieOptions());
  res.json({ accessToken: tokens.signAccessToken(user), user });
};

// POST /api/v1/auth/logout
exports.logout = async (req, res) => {
  await tokens.revokeRefreshToken(req.cookies?.[tokens.COOKIE_NAME]);
  res.clearCookie(tokens.COOKIE_NAME, { ...tokens.cookieOptions(), maxAge: undefined });
  res.status(204).end();
};

// GET /api/v1/auth/me
exports.me = async (req, res) => {
  const user = await User.findById(req.user.id);
  if (!user) throw new ApiError(404, "User not found");
  res.json(user);
};
