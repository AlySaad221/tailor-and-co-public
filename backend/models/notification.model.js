const mongoose = require("mongoose");

const TYPES = ["order_placed", "order_status", "low_stock", "report_ready"];

const notificationSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    type: { type: String, enum: TYPES, required: true },
    message: { type: String, required: true, maxlength: 300 },
    link: { type: String, maxlength: 200 },
    order: { type: mongoose.Schema.Types.ObjectId, ref: "Order" },
    read: { type: Boolean, default: false },
  },
  { timestamps: true }
);

notificationSchema.index({ user: 1, read: 1, createdAt: -1 });

module.exports = mongoose.model("Notification", notificationSchema);
module.exports.TYPES = TYPES;
