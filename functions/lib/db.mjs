// Database access through the RDS Data API:
// SQL goes over HTTPS to Aurora,
// which runs it on its own pooled connections.
// No database connections, drivers or network setup in the function.
import { setTimeout as sleep } from 'node:timers/promises';
import { RDSDataClient, ExecuteStatementCommand } from '@aws-sdk/client-rds-data';

const { DB_CLUSTER_ARN, DB_SECRET_ARN, DB_NAME } = process.env;
// Part of the Lambda Node.js runtime
const client = new RDSDataClient();

// A paused database (0 capacity) takes about 15 s to resume.
// Meanwhile the Data API answers with DatabaseResumingException:
// wait and retry, for up to 8 × 5 s = 40 s.
const RESUME_RETRIES = 8;
const RESUME_WAIT_MS = 5000;

// Runs one SQL statement with named parameters.
// Returns { rows, rowCount }:
//   query('SELECT * FROM measurements WHERE sensor_id = :id', { id: 'light-01' })
export async function query(sql, params = {}) {
  const result = await send(
    new ExecuteStatementCommand({
      resourceArn: DB_CLUSTER_ARN,
      secretArn: DB_SECRET_ARN,
      database: DB_NAME,
      sql,
      parameters: Object.entries(params).map(([name, value]) => ({ name, value: toField(value) })),
      // Rows as one JSON string, instead of typed values per column
      formatRecordsAs: 'JSON',
    }),
  );

  return {
    rows: JSON.parse(result.formattedRecords ?? '[]'),
    rowCount: result.numberOfRecordsUpdated,
  };
}

// The Data API needs each value's type. Strings are sent as text:
// SQL casts them where another type is needed, e.g.
// CAST(:measured_at AS timestamptz).
function toField(value) {
  if (value === null || value === undefined) return { isNull: true };
  if (Number.isInteger(value)) return { longValue: value };
  if (typeof value === 'number') return { doubleValue: value };
  return { stringValue: String(value) };
}

// Sends the command, retrying while a paused database resumes.
async function send(command) {
  for (let attempt = 1; ; attempt++) {
    try {
      return await client.send(command);
    } catch (err) {
      const resuming = err.name === 'DatabaseResumingException';
      if (!resuming || attempt === RESUME_RETRIES) throw err;

      console.log(`database is resuming, retry ${attempt} in ${RESUME_WAIT_MS / 1000} s`);
      await sleep(RESUME_WAIT_MS);
    }
  }
}
