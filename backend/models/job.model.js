const mongoose = require("mongoose");

// A background job. The worker (jobs/queue.js) picks queued jobs whose runAt has passed.
const STATUSES = ["queued", "running", "completed", "failed"];

const jobSchema = new mongoose.Schema(
  {
    name: { type: String, required: true },
    data: { type: mongoose.Schema.Types.Mixed, default: {} },
    status: { type: String, enum: STATUSES, default: "queued" },
    runAt: { type: Date, default: Date.now },
    attempts: { type: Number, default: 0 },
    maxAttempts: { type: Number, default: 3 },
    lastError: { type: String },
    result: { type: mongoose.Schema.Types.Mixed },
    startedAt: Date,
    finishedAt: Date,
  },
  { timestamps: true }
);

jobSchema.index({ status: 1, runAt: 1 });

module.exports = mongoose.model("Job", jobSchema);
module.exports.STATUSES = STATUSES;
