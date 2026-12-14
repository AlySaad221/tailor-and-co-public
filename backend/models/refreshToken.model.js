const mongoose = require("mongoose");

// One document per refresh token. Only a SHA-256 hash is stored, never the token itself.
// "family" groups every token that came from the same login, so a reused (stolen) token can revoke them all.
const refreshTokenSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    tokenHash: { type: String, required: true, unique: true },
    family: { type: String, required: true },
    expiresAt: { type: Date, required: true },
    revokedAt: { type: Date },
    replacedBy: { type: String },
  },
  { timestamps: true }
);

refreshTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 }); // MongoDB deletes expired tokens
refreshTokenSchema.index({ family: 1 });

module.exports = mongoose.model("RefreshToken", refreshTokenSchema);
