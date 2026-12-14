const ApiError = require("../utils/ApiError");
const storage = require("../services/storage.service");

// POST /api/v1/uploads/image  (multipart field "image", admin + staff)
// Streams the image to Cloudinary and returns its HTTPS URL to save as product.imageUrl.
exports.image = async (req, res) => {
  if (!req.file) throw new ApiError(400, "Choose an image to upload (field name: image)");
  if (!storage.isConfigured()) throw new ApiError(503, "Image uploads are not configured on the server (CLOUDINARY_URL)");
  const uploaded = await storage.uploadImage(req.file.buffer);
  res.status(201).json(uploaded);
};
