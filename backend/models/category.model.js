const mongoose = require("mongoose");

const categorySchema = new mongoose.Schema(
  {
    name: { type: String, required: true, unique: true, trim: true, maxlength: 40 },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true, match: /^[a-z0-9-]+$/ },
    description: { type: String, trim: true, maxlength: 300 },
  },
  { timestamps: true }
);

// Like ON DELETE RESTRICT: a category that still has products cannot be deleted.
categorySchema.pre("deleteOne", { document: false, query: true }, async function () {
  const id = this.getFilter()._id;
  const count = await mongoose.model("Product").countDocuments({ category: id });
  if (count > 0) {
    const err = new Error(`This category still has ${count} product(s)`);
    err.status = 409;
    throw err;
  }
});

module.exports = mongoose.model("Category", categorySchema);
