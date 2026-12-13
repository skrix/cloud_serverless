// Query parameters of both history endpoints (Aurora and DynamoDB).
// from, to and limit, all optional.

export const DEFAULT_LIMIT = 100;
const MAX_LIMIT = 1000;

// ISO 8601 with a time zone, e.g.:
//   2026-12-13T10:00:00Z
//   2026-12-13T10:00:00.123Z
//   2026-12-13T12:00:00+02:00
const ISO_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/;
const TIME_RULE = 'must be an ISO 8601 time with a time zone, e.g. 2026-12-13T10:00:00Z';

// Returns the problems with the given parameters.
// An empty list means they are valid.
export function validate({ from, to, limit }) {
  const problems = [];

  if (from !== undefined && !isIsoTime(from)) problems.push(`from ${TIME_RULE}`);
  if (to !== undefined && !isIsoTime(to)) problems.push(`to ${TIME_RULE}`);
  if (limit !== undefined && !isValidLimit(limit)) problems.push(`limit must be a whole number from 1 to ${MAX_LIMIT}`);
  if (problems.length === 0 && isAfter(from, to)) problems.push('from must not be later than to');

  return problems;
}

// Date.parse accepts 2026-02-30 and rolls it over to March 2.
// A real date comes back unchanged.
function isIsoTime(text) {
  if (!ISO_TIME.test(text) || Number.isNaN(Date.parse(text))) return false;

  const day = text.slice(0, 10);
  return new Date(`${day}T00:00:00Z`).toISOString().startsWith(day);
}

function isValidLimit(text) {
  const limit = Number(text);
  return Number.isInteger(limit) && limit >= 1 && limit <= MAX_LIMIT;
}

function isAfter(from, to) {
  return from !== undefined && to !== undefined && Date.parse(from) > Date.parse(to);
}
