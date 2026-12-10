export function calendlyRetryAt(value, now=Date.now()) {
 if(typeof value!=="string"||!value.trim())return null;
 const raw=value.trim();
 const next=/^\d+$/.test(raw)?now+Number(raw)*1000:Date.parse(raw);
 if(!Number.isSafeInteger(next)||next<=now||next>now+7*86400000)return null;
 return next;
}

export async function currentCalendlyCooldown(db, now=Date.now()) {
 const exists=await db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='internal_calendly_cooldown'").first();
 if(!exists)return null;
 const row=await db.prepare("SELECT retry_at FROM internal_calendly_cooldown WHERE id=1 AND retry_at>?").bind(now).first();
 return row?.retry_at??null;
}

export async function rememberCalendlyCooldown(db, retryAt) {
 if(retryAt===null)return;
 await db.prepare("CREATE TABLE IF NOT EXISTS internal_calendly_cooldown (id INTEGER PRIMARY KEY CHECK(id=1), retry_at INTEGER NOT NULL)").run();
 await db.prepare("INSERT INTO internal_calendly_cooldown(id,retry_at) VALUES(1,?) ON CONFLICT(id) DO UPDATE SET retry_at=max(retry_at,excluded.retry_at)").bind(retryAt).run();
}
