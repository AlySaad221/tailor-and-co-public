const mongoose = require("mongoose");
const Product = require("../models/product.model");
const Category = require("../models/category.model");
const ApiError = require("../utils/ApiError");
const { paginate } = require("../utils/paginate");

const FIELDS = ["name", "description", "price", "category", "sizes", "stock", "imageUrl"];
const pick = (body) => Object.fromEntries(FIELDS.filter((f) => body[f] !== undefined).map((f) => [f, body[f]]));

const checkId = (id) => {
  if (!mongoose.isValidObjectId(id)) throw new ApiError(400, "Invalid product id");
};

const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const SORTS = {
  newest: { createdAt: -1 },
  price_asc: { price: 1, _id: 1 },
  price_desc: { price: -1, _id: 1 },
  name: { name: 1 },
};

const CATEGORY_FIELDS = "name slug";

// GET /api/v1/products?category=&search=&minPrice=&maxPrice=&inStock=&sort=&page=&limit=
// Multi-criteria filtering + server-side pagination.
exports.list = async (req, res) => {
  const { category, search, minPrice, maxPrice, inStock, sort } = req.query;
  const filter = {};

  if (typeof category === "string" && category) {
    const found = mongoose.isValidObjectId(category)
      ? { _id: category }
      : await Category.findOne({ slug: category.toLowerCase() }).select("_id").lean();
    filter.category = found ? found._id : null; // unknown category -> no results
  }
  if (typeof search === "string" && search.trim()) {
    const re = new RegExp(escapeRegex(search.trim()), "i");
    filter.$or = [{ name: re }, { description: re }];
  }
  const min = Number(minPrice);
  const max = Number(maxPrice);
  if (typeof minPrice === "string" && minPrice !== "" && !Number.isNaN(min)) filter.price = { ...filter.price, $gte: min };
  if (typeof maxPrice === "string" && maxPrice !== "" && !Number.isNaN(max)) filter.price = { ...filter.price, $lte: max };
  if (inStock === "true") filter.stock = { $gt: 0 };

  res.json(
    await paginate(Product, filter, req.query, {
      sort: SORTS[sort] || SORTS.newest,
      populate: { path: "category", select: CATEGORY_FIELDS },
    })
  );
};

// GET /api/v1/products/:id
exports.get = async (req, res) => {
  checkId(req.params.id);
  const product = await Product.findById(req.params.id).populate("category", CATEGORY_FIELDS);
  if (!product) throw new ApiError(404, "Product not found");
  res.json(product);
};

// POST /api/v1/products  (admin, staff)
exports.create = async (req, res) => {
  const product = await Product.create(pick(req.body));
  res.status(201).json(await product.populate("category", CATEGORY_FIELDS));
};

// PATCH /api/v1/products/:id  (admin, staff)
exports.update = async (req, res) => {
  checkId(req.params.id);
  const product = await Product.findByIdAndUpdate(req.params.id, pick(req.body), {
    new: true,
    runValidators: true,
  }).populate("category", CATEGORY_FIELDS);
  if (!product) throw new ApiError(404, "Product not found");
  res.json(product);
};

// DELETE /api/v1/products/:id  (admin only) — refused with 409 if the product is in orders
exports.remove = async (req, res) => {
  checkId(req.params.id);
  const product = await Product.findByIdAndDelete(req.params.id);
  if (!product) throw new ApiError(404, "Product not found");
  res.status(204).end();
};
