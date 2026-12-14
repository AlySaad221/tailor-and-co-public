// Database migrations (migrate-mongo). Run with: npm run migrate   (status: npm run migrate:status)
require("dotenv").config();

module.exports = {
  mongodb: { url: process.env.MONGO_URI },
  migrationsDir: "migrations",
  changelogCollectionName: "changelog",
  migrationFileExtension: ".js",
  useFileHash: false,
  moduleSystem: "commonjs",
};
