// Scheduled jobs (cron). Every day at 00:05 the queue gets a sales report for the previous day.
const cron = require("node-cron");
const queue = require("./queue");

function startScheduler() {
  const schedule = process.env.REPORT_CRON || "5 0 * * *";
  return cron.schedule(schedule, async () => {
    const to = new Date();
    to.setHours(0, 0, 0, 0);
    const from = new Date(to.getTime() - 24 * 60 * 60 * 1000);
    try {
      await queue.enqueue("sales-report", { from, to });
    } catch (err) {
      console.error("Could not schedule the daily report:", err.message);
    }
  });
}

module.exports = { startScheduler };
