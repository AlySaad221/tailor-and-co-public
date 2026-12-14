const mongoose = require("mongoose");
const Report = require("../models/report.model");
const Job = require("../models/job.model");
const ApiError = require("../utils/ApiError");
const { paginate } = require("../utils/paginate");
const queue = require("../jobs/queue");

// GET /api/v1/reports?page=&limit=  (admin, staff)
exports.list = async (req, res) => {
  res.json(await paginate(Report, {}, req.query, { defaultLimit: 10 }));
};

// POST /api/v1/reports  { from?, to? }  (admin, staff)
// Does not build the report itself: it queues a background job and answers 202 at once.
// When the job finishes, the user gets a real-time notification.
exports.generate = async (req, res) => {
  const { from, to } = req.body || {};
  const end = to && !Number.isNaN(Date.parse(to)) ? new Date(to) : new Date();
  const start = from && !Number.isNaN(Date.parse(from)) ? new Date(from) : new Date(end.getTime() - 7 * 24 * 60 * 60 * 1000);
  if (start >= end) throw new ApiError(400, "'from' must be before 'to'");

  const job = await queue.enqueue("sales-report", { from: start, to: end, requestedBy: req.user.id });
  res.status(202).json({ jobId: job._id, status: job.status });
};

// GET /api/v1/reports/jobs/:id  (admin, staff) — lets the client check a queued job
exports.jobStatus = async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) throw new ApiError(400, "Invalid job id");
  const job = await Job.findById(req.params.id).select("name status attempts result lastError createdAt finishedAt");
  if (!job) throw new ApiError(404, "Job not found");
  res.json(job);
};
