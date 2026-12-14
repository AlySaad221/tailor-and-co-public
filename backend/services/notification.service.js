// Saves a notification in the database and pushes it to the user over the WebSocket at the same time.
const Notification = require("../models/notification.model");
const User = require("../models/user.model");
const { emitToUser } = require("./socket");

async function notifyUser(userId, { type, message, link, order }) {
  const notification = await Notification.create({ user: userId, type, message, link, order });
  emitToUser(String(userId), "notification", notification.toJSON());
  return notification;
}

// Sends the same notification to every admin and staff member.
async function notifyStaff(payload) {
  const staff = await User.find({ role: { $in: ["admin", "staff"] } }).select("_id").lean();
  return Promise.all(staff.map((u) => notifyUser(u._id, payload)));
}

module.exports = { notifyUser, notifyStaff };
