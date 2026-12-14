const mongoose = require("mongoose");
const Notification = require("../models/notification.model");
const ApiError = require("../utils/ApiError");
const { paginate } = require("../utils/paginate");

// GET /api/v1/notifications?page=&limit=  — also returns how many are unread
exports.mine = async (req, res) => {
  const [page, unread] = await Promise.all([
    paginate(Notification, { user: req.user.id }, req.query, { defaultLimit: 10 }),
    Notification.countDocuments({ user: req.user.id, read: false }),
  ]);
  res.json({ ...page, unread });
};

// PATCH /api/v1/notifications/:id/read
exports.markRead = async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) throw new ApiError(400, "Invalid notification id");
  const n = await Notification.findOneAndUpdate({ _id: req.params.id, user: req.user.id }, { read: true }, { new: true });
  if (!n) throw new ApiError(404, "Notification not found");
  res.json(n);
};

// PATCH /api/v1/notifications/read-all
exports.markAllRead = async (req, res) => {
  const result = await Notification.updateMany({ user: req.user.id, read: false }, { read: true });
  res.json({ updated: result.modifiedCount });
};
