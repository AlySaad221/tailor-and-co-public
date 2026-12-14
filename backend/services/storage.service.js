// Cloud file storage (Cloudinary). Configure with CLOUDINARY_URL=cloudinary://<key>:<secret>@<cloud_name>
const cloudinary = require("cloudinary").v2;

const isConfigured = () => Boolean(process.env.CLOUDINARY_URL);

function uploadImage(buffer, folder = "tailor-and-co/products") {
  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      { folder, resource_type: "image", transformation: [{ width: 1200, crop: "limit" }, { fetch_format: "auto", quality: "auto" }] },
      (err, result) => (err ? reject(err) : resolve({ url: result.secure_url, publicId: result.public_id }))
    );
    stream.end(buffer);
  });
}

module.exports = { isConfigured, uploadImage };
