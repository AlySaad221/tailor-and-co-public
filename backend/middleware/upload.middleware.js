const multer = require("multer");
const ApiError = require("../utils/ApiError");

const ALLOWED = ["image/jpeg", "image/png", "image/webp"];

// Keeps the file in memory (max 2 MB, images only); the controller streams it to Cloudinary.
module.exports = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 2 * 1024 * 1024, files: 1 },
  fileFilter: (req, file, cb) =>
    ALLOWED.includes(file.mimetype) ? cb(null, true) : cb(new ApiError(400, "Only JPEG, PNG or WebP images are allowed")),
});
