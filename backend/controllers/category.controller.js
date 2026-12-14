const mongoose = require("mongoose");
const Category = require("../models/category.model");
const ApiError = require("../utils/ApiError");

const slugify = (text) =>
  String(text).toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");

const checkId = (id) => {
  if (!mongoose.isValidObjectId(id)) throw new ApiError(400, "Invalid category id");
};

// GET /api/v1/categories  (public) — includes how many products each category has
exports.list = async (req, res) => {
  const categories = await Category.aggregate([
    { $lookup: { from: "products", localField: "_id", foreignField: "category", as: "products" } },
    { $project: { name: 1, slug: 1, description: 1, productCount: { $size: "$products" } } },
    { $sort: { name: 1 } },
  ]);
  res.json(categories);
};

// POST /api/v1/categories  (admin)
exports.create = async (req, res) => {
  const { name, description } = req.body;
  if (typeof name !== "string" || !name.trim()) throw new ApiError(400, "Name is required");
  res.status(201).json(await Category.create({ name, description, slug: slugify(name) }));
};

// PATCH /api/v1/categories/:id  (admin)
exports.update = async (req, res) => {
  checkId(req.params.id);
  const update = {};
  if (typeof req.body.name === "string" && req.body.name.trim()) {
    update.name = req.body.name;
    update.slug = slugify(req.body.name);
  }
  if (typeof req.body.description === "string") update.description = req.body.description;
  const category = await Category.findByIdAndUpdate(req.params.id, update, { new: true, runValidators: true });
  if (!category) throw new ApiError(404, "Category not found");
  res.json(category);
};

// DELETE /api/v1/categories/:id  (admin) — refused with 409 while products use it
exports.remove = async (req, res) => {
  checkId(req.params.id);
  const result = await Category.deleteOne({ _id: req.params.id });
  if (result.deletedCount === 0) throw new ApiError(404, "Category not found");
  res.status(204).end();
};
