const mongoose = require("mongoose");

const SIZES = ["S", "M", "L", "XL"];

const productSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 100 },
    description: { type: String, trim: true, maxlength: 1000 },
    price: { type: Number, required: true, min: 0 },
    // one-to-many: a category has many products
    category: { type: mongoose.Schema.Types.ObjectId, ref: "Category", required: true },
    sizes: {
      type: [{ type: String, enum: SIZES }],
      default: SIZES,
      validate: { validator: (v) => v.length > 0, message: "At least one size is required" },
    },
    stock: { type: Number, min: 0, default: 10, validate: Number.isInteger },
    imageUrl: { type: String, trim: true, maxlength: 500 },
  },
  { timestamps: true }
);

// Indexes for the queries the shop runs most: filter by category + price, sort by date / price / name.
productSchema.index({ category: 1, price: 1 });
productSchema.index({ createdAt: -1 });
productSchema.index({ name: 1 });
productSchema.index({ stock: 1 });

// Foreign-key check: the category must exist.
productSchema.pre("validate", async function () {
  if (!this.isModified("category") || !this.category) return;
  if (!mongoose.isValidObjectId(this.category)) return; // the cast error is reported by mongoose
  const exists = await mongoose.model("Category").exists({ _id: this.category });
  if (!exists) this.invalidate("category", "Category does not exist");
});

// Same check for findByIdAndUpdate / findOneAndUpdate.
productSchema.pre("findOneAndUpdate", async function () {
  const update = this.getUpdate() || {};
  const category = update.category ?? update.$set?.category;
  if (category === undefined) return;
  if (!mongoose.isValidObjectId(category) || !(await mongoose.model("Category").exists({ _id: category }))) {
    const err = new Error("Category does not exist");
    err.status = 400;
    throw err;
  }
});

// Like ON DELETE RESTRICT: products that appear in orders cannot be deleted (set stock to 0 instead).
productSchema.pre("findOneAndDelete", async function () {
  const id = this.getFilter()._id;
  if (await mongoose.model("Order").exists({ "items.product": id })) {
    const err = new Error("This product appears in orders and cannot be deleted. Set its stock to 0 instead.");
    err.status = 409;
    throw err;
  }
});

module.exports = mongoose.model("Product", productSchema);
module.exports.SIZES = SIZES;
