require("dotenv").config();
const http = require("http");
const mongoose = require("mongoose");

const missing = ["MONGO_URI", "JWT_SECRET"].filter((key) => !process.env[key]);
if (missing.length) {
  console.error(`❌ Missing environment variables: ${missing.join(", ")} (see .env.example)`);
  process.exit(1);
}

const app = require("./app");
const { initSocket } = require("./services/socket");
const queue = require("./jobs/queue");
const { registerJobs } = require("./jobs/handlers");
const { startScheduler } = require("./jobs/scheduler");
const { bootstrapData } = require("./services/bootstrap");

const PORT = process.env.PORT || 5000;
const server = http.createServer(app);
initSocket(server, app.allowedOrigins);
registerJobs();

mongoose
  .connect(process.env.MONGO_URI, { serverSelectionTimeoutMS: 10000 })
  .then(async () => {
    console.log("✅ MongoDB Connected");
    await bootstrapData();
    queue.startWorker();
    startScheduler();
    server.listen(PORT, () => console.log(`🚀 Server running on port ${PORT}`));
  })
  .catch((err) => {
    console.error("❌ DB Connection Error:", err.message);
    process.exit(1);
  });

// graceful shutdown (Render / Railway send SIGTERM on every deploy)
process.on("SIGTERM", () => {
  queue.stopWorker();
  server.close(() => mongoose.disconnect().then(() => process.exit(0)));
});
