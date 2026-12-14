const mongoose = require("mongoose");
const User = require("../models/user.model");
const ApiError = require("../utils/ApiError");
const { paginate } = require("../utils/paginate");

const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// GET /api/v1/users?role=&search=&page=&limit=   (admin)
exports.list = async (req, res) => {
  const { role, search } = req.query;
  const filter = {};
  if (typeof role === "string" && User.ROLES.includes(role)) filter.role = role;
  if (typeof search === "string" && search.trim()) {
    const re = new RegExp(escapeRegex(search.trim()), "i");
    filter.$or = [{ name: re }, { email: re }];
  }
  res.json(await paginate(User, filter, req.query, { defaultLimit: 10 }));
};

// PATCH /api/v1/users/:id/role   (admin)
exports.updateRole = async (req, res) => {
  const { role } = req.body;
  if (!mongoose.isValidObjectId(req.params.id)) throw new ApiError(400, "Invalid user id");
  if (!User.ROLES.includes(role)) throw new ApiError(400, `Role must be one of: ${User.ROLES.join(", ")}`);
  if (req.params.id === req.user.id) throw new ApiError(400, "You cannot change your own role");

  const user = await User.findByIdAndUpdate(req.params.id, { role }, { new: true, runValidators: true });
  if (!user) throw new ApiError(404, "User not found");
  res.json(user);
};
