// A small background job queue stored in MongoDB (the "jobs" collection).
// - enqueue() adds a job and returns at once, so the HTTP request is not slowed down.
// - The worker polls every few seconds, claims one job atomically (findOneAndUpdate),
//   runs its handler and saves the result. Failed jobs are retried with a delay, up to maxAttempts.
const Job = require("../models/job.model");

const handlers = new Map();
let timer = null;
let busy = false;

function register(name, handler) {
  handlers.set(name, handler);
}

function enqueue(name, data = {}, { runAt = new Date(), maxAttempts = 3 } = {}) {
  if (!handlers.has(name)) throw new Error(`Unknown job: ${name}`);
  return Job.create({ name, data, runAt, maxAttempts });
}

// Runs at most one job. Returns the job, or null when nothing is waiting.
async function processNext() {
  const job = await Job.findOneAndUpdate(
    { status: "queued", runAt: { $lte: new Date() } },
    { $set: { status: "running", startedAt: new Date() }, $inc: { attempts: 1 } },
    { sort: { runAt: 1 }, new: true }
  );
  if (!job) return null;

  try {
    const result = await handlers.get(job.name)(job.data, job);
    job.set({ status: "completed", result: result ?? null, finishedAt: new Date(), lastError: undefined });
  } catch (err) {
    const retry = job.attempts < job.maxAttempts;
    job.set({
      status: retry ? "queued" : "failed",
      lastError: err.message,
      runAt: new Date(Date.now() + 30_000 * job.attempts), // back off before the next try
      finishedAt: retry ? undefined : new Date(),
    });
    if (!retry) console.error(`Job ${job.name} failed:`, err.message);
  }
  await job.save();
  return job;
}

// Runs every waiting job (used by tests and by the worker tick).
async function drain() {
  let count = 0;
  while (await processNext()) count += 1;
  return count;
}

function startWorker(intervalMs = Number(process.env.JOB_POLL_MS) || 5000) {
  if (timer) return;
  // jobs left "running" by a crash are put back in the queue
  Job.updateMany({ status: "running" }, { status: "queued" }).catch(() => {});
  timer = setInterval(async () => {
    if (busy) return;
    busy = true;
    try {
      await drain();
    } catch (err) {
      console.error("Job worker error:", err.message);
    } finally {
      busy = false;
    }
  }, intervalMs);
  timer.unref();
}

function stopWorker() {
  clearInterval(timer);
  timer = null;
}

module.exports = { register, enqueue, processNext, drain, startWorker, stopWorker };
