const mongoose = require("mongoose");

// Each line links the order to a product: orders <-> products is many-to-many.
// name / price / image are copied so old orders still show what was paid.
const orderItemSchema = new mongoose.Schema(
  {
    product: { type: mongoose.Schema.Types.ObjectId, ref: "Product", required: true },
    name: { type: String, required: true },
    price: { type: Number, required: true, min: 0 },
    imageUrl: { type: String },
    size: { type: String, required: true },
    quantity: { type: Number, required: true, min: 1 },
  },
  { _id: false }
);

const STATUSES = ["pending", "shipped", "delivered", "cancelled"];

const orderSchema = new mongoose.Schema(
  {
    // one-to-many: a user has many orders
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    items: {
      type: [orderItemSchema],
      validate: { validator: (v) => v.length > 0, message: "Order must contain items" },
    },
    total: { type: Number, required: true, min: 0 },
    shippingAddress: { type: String, required: true, trim: true, maxlength: 300 },
    phone: { type: String, required: true, trim: true },
    paymentMethod: { type: String, enum: ["cash_on_delivery"], default: "cash_on_delivery" },
    status: { type: String, enum: STATUSES, default: "pending" },
  },
  { timestamps: true }
);

orderSchema.index({ user: 1, createdAt: -1 }); // "my orders"
orderSchema.index({ status: 1, createdAt: -1 }); // staff order list filtered by status
orderSchema.index({ createdAt: -1 }); // dashboard date ranges
orderSchema.index({ "items.product": 1 }); // recommender + delete check

// Foreign-key check: the user must exist.
orderSchema.pre("validate", async function () {
  if (!this.isNew) return;
  if (!(await mongoose.model("User").exists({ _id: this.user }))) this.invalidate("user", "User does not exist");
});

module.exports = mongoose.model("Order", orderSchema);
module.exports.STATUSES = STATUSES;
