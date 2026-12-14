const mongoose = require("mongoose");

// Sales report produced by the background job queue.
const reportSchema = new mongoose.Schema(
  {
    periodStart: { type: Date, required: true },
    periodEnd: { type: Date, required: true },
    ordersCount: { type: Number, required: true, min: 0 },
    cancelledCount: { type: Number, required: true, min: 0 },
    revenue: { type: Number, required: true, min: 0 },
    itemsSold: { type: Number, required: true, min: 0 },
    topProducts: [
      {
        _id: false,
        product: { type: mongoose.Schema.Types.ObjectId, ref: "Product" },
        name: String,
        quantity: Number,
        revenue: Number,
      },
    ],
    requestedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" }, // empty when made by the schedule
  },
  { timestamps: true }
);

reportSchema.index({ createdAt: -1 });

module.exports = mongoose.model("Report", reportSchema);
