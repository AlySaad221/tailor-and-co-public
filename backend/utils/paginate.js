// Reads ?page=&limit= from the query string (safe defaults, limit capped at 50)
// and runs the query on the server, returning one page plus the totals.
function pageParams(query, defaultLimit = 12) {
  const page = Math.max(Number.parseInt(query.page, 10) || 1, 1);
  const limit = Math.min(Math.max(Number.parseInt(query.limit, 10) || defaultLimit, 1), 50);
  return { page, limit, skip: (page - 1) * limit };
}

async function paginate(Model, filter, query, { sort = { createdAt: -1 }, populate, defaultLimit } = {}) {
  const { page, limit, skip } = pageParams(query, defaultLimit);
  let finder = Model.find(filter).sort(sort).skip(skip).limit(limit);
  if (populate) finder = finder.populate(populate);
  const [data, total] = await Promise.all([finder, Model.countDocuments(filter)]);
  return { data, page, limit, total, totalPages: Math.max(Math.ceil(total / limit), 1) };
}

module.exports = { pageParams, paginate };
