// Every simulated service uses the same provider. Adjacent sessions can coexist.
const duration = "CASE service_code WHEN 'signature' THEN 60 WHEN 'signature_plus' THEN 75 WHEN 'extended' THEN 90 WHEN 'extended_plus' THEN 105 END";
export const overlap = `
 consent_version = 'sandbox-unified-v2'
 AND (status = 'card_saved' OR (status = 'pending' AND created_at > datetime('now', '-1 hour')))
 AND id <> ?
 AND unixepoch(starts_at) < unixepoch(?) + ? * 60
 AND unixepoch(starts_at) + (${duration}) * 60 > unixepoch(?)
`;

export const holdRehearsal = `
 INSERT OR IGNORE INTO reservations
 (id, client_id, service_code, amount_cents, consent_version, consent_at, starts_at)
 SELECT ?, ?, ?, ?, 'sandbox-unified-v2', CURRENT_TIMESTAMP, ?
 WHERE NOT EXISTS (SELECT 1 FROM reservations WHERE ${overlap})
`;
