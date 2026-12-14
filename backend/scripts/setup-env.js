// Creates backend/.env from .env.example (with a random JWT_SECRET) if it doesn't exist yet.
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const root = path.join(__dirname, "..");
const target = path.join(root, ".env");

if (fs.existsSync(target)) {
  console.log(".env already exists, leaving it as is");
} else {
  const example = fs.readFileSync(path.join(root, ".env.example"), "utf8");
  const secret = crypto.randomBytes(32).toString("hex");
  fs.writeFileSync(target, example.replace(/^JWT_SECRET=.*$/m, `JWT_SECRET=${secret}`));
  console.log("Created backend/.env with a random JWT_SECRET");
}
