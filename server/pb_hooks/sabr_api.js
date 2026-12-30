/// <reference path="../pb_data/types.d.ts" />

// Answers GET /api/sabr/v1/<what>. Read only, and only the key owner's own rows.

const SCOPES = ['medicines', 'doses', 'readings', 'mood', 'nights'];
const REQUESTS_A_MINUTE = 60;
const MAX_DAYS = 366;
const DAY = 86400000;

function fail(e, status, code, message) {
  return e.json(status, { error: { code, message } });
}

/** The time of a YYYY-MM-DD, or null when it isn't a real date. */
function dayTime(s) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
  const t = Date.parse(`${s}T00:00:00Z`);
  return !isNaN(t) && new Date(t).toISOString().slice(0, 10) === s ? t : null;
}

const iso = (record, field) => record.getString(field).replace(' ', 'T') || null;

/** Finds the key and counts the request. */
function openKey(token) {
  let out = { status: 'unknown' };
  const hash = $security.sha256(token);
  $app.runInTransaction((tx) => {
    let key;
    try {
      key = tx.findFirstRecordByData('api_keys', 'key_hash', hash);
    } catch (_) {
      return;
    }
    const now = Date.now();
    const ends = iso(key, 'expires');
    if (ends && Date.parse(ends) <= now) {
      out = { status: 'expired' };
      return;
    }
    const fresh = now - key.getFloat('window_start') >= 60000;
    const count = fresh ? 0 : key.getInt('window_count');
    if (count >= REQUESTS_A_MINUTE) {
      out = { status: 'limited', wait: Math.ceil((key.getFloat('window_start') + 60000 - now) / 1000) };
      return;
    }
    if (fresh) key.set('window_start', now);
    key.set('window_count', count + 1);
    key.set('last_used', new Date(now).toISOString());
    tx.save(key);
    out = { status: 'ok', owner: key.getString('owner'), name: key.getString('name'), scopes: [...key.getStringSlice('scopes')], ends };
  });
  return out;
}

function answer(e) {
  e.response.header().set('Cache-Control', 'no-store');
  const m = /^Bearer\s+(\S+)$/i.exec(e.request.header.get('Authorization'));
  if (!m) return fail(e, 401, 'missing_key', 'Send your API key as "Authorization: Bearer sabr_...".');
  const key = openKey(m[1]);
  if (key.status === 'unknown') return fail(e, 401, 'invalid_key', 'This key does not exist or was turned off.');
  if (key.status === 'expired') return fail(e, 401, 'expired_key', 'This key has ended. Make a new one in Sabr.');
  if (key.status === 'limited') {
    e.response.header().set('Retry-After', String(key.wait));
    return fail(e, 429, 'rate_limited', `At most ${REQUESTS_A_MINUTE} requests a minute.`);
  }

  const what = e.request.pathValue('what');
  if (what === 'me') return e.json(200, { name: key.name, can_read: key.scopes, ends: key.ends });
  if (!SCOPES.includes(what)) return fail(e, 404, 'not_found', `There is no "${what}" here.`);
  if (!key.scopes.includes(what)) return fail(e, 403, 'missing_permission', `This key may not read ${what}.`);

  // The newest upload, whatever it changed: how up to date the answer is.
  const rowsOf = (list) => [].concat(...list.map((r) => JSON.parse(r.getString('rows') || '[]') || []));
  const updatedOf = (list) => list.map((r) => iso(r, 'updated')).sort().pop() || null;

  if (what === 'medicines') {
    const list = $app.findRecordsByFilter('api_data', 'owner = {:owner} && scope = {:scope}', '', 1, 0, { owner: key.owner, scope: what });
    return e.json(200, { updated: updatedOf(list), medicines: rowsOf(list) });
  }

  // Without dates: the last 30 days. Tomorrow is included, for people ahead of the server's clock.
  const q = e.request.url.query();
  const day = (t) => new Date(t).toISOString().slice(0, 10);
  const to = q.get('to') || day(Date.now() + DAY);
  const toTime = dayTime(to);
  const from = q.get('from') || (toTime == null ? '' : day(toTime - 30 * DAY));
  const fromTime = dayTime(from);
  if (fromTime == null || toTime == null) return fail(e, 400, 'bad_request', 'Dates must look like 2026-12-01.');
  if (fromTime > toTime) return fail(e, 400, 'bad_request', '"from" must not be after "to".');
  if ((toTime - fromTime) / DAY + 1 > MAX_DAYS) return fail(e, 400, 'bad_request', `Ask for at most ${MAX_DAYS} days at a time.`);
  const list = $app.findRecordsByFilter(
    'api_data',
    'owner = {:owner} && scope = {:scope} && month >= {:first} && month <= {:last}',
    'month',
    0,
    0,
    { owner: key.owner, scope: what, first: from.slice(0, 7), last: to.slice(0, 7) },
  );
  return e.json(200, { from, to, updated: updatedOf(list), [what]: rowsOf(list).filter((r) => r.date >= from && r.date <= to) });
}

module.exports = { answer };
