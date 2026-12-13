// Database admin: Aurora is not reachable from outside AWS (no psql), so the schema and checks run here.
// aws lambda invoke --function-name iot-hub-serverless-db-admin --payload '{"action":"stats"}' out.json
import { readFileSync } from 'node:fs';
import { query } from '../lib/db.mjs';

const SCHEMA = readFileSync(new URL('./schema.sql', import.meta.url), 'utf8');

const ACTIONS = {
  // Creates the table if it does not exist yet. Run by Terraform on apply.
  async migrate() {
    await query(SCHEMA);
    return 'schema applied';
  },

  // Rows and anomalies per sensor type.
  async stats() {
    const { rows } = await query(`
      SELECT sensor_type, count(*)::int AS rows, count(anomaly)::int AS anomalies,
             min(measured_at) AS first, max(measured_at) AS last
      FROM measurements GROUP BY sensor_type ORDER BY sensor_type`);
    return rows;
  },

  // The 10 most recently processed rows.
  async latest() {
    const { rows } = await query('SELECT * FROM measurements ORDER BY processed_at DESC LIMIT 10');
    return rows;
  },
};

export async function handler({ action }) {
  const run = ACTIONS[action];
  if (!run) throw new Error(`unknown action "${action}", use one of: ${Object.keys(ACTIONS).join(', ')}`);
  return run();
}
