# API for your own programs

Read your data from Sabr in a spreadsheet, a script or a home dashboard. Read only: programs can't add, change or delete anything.

It is off by default. It needs a server: the Sabr server or [your own](README.md), with the current `pb_migrations/` and `pb_hooks/`.

## What is readable, and by whom

Your backup is encrypted and stays that way, so a program can't read it. For the API, the phone uploads a second copy of only the kinds of data you pick, **in readable form**. Whoever runs the server can read that copy, and so can anyone who has one of your keys. Turning a kind off deletes it from the server. Turning the API off, or signing out, deletes all of it and every key.

The phone sends this month and the 12 before it, at the same moments as the backup: a couple of minutes after a change, when you leave the app, and a few times a day. So an answer can be a little behind the phone.

## Keys

In the app: Settings, **Backup and sharing**, **API keys**. Pick what programs may read, then make a key: give it a name, choose what this key can read, and when it ends. The key is made on the phone and shown once. The server keeps only a SHA-256 hash of it and a short preview.

You can have 10 keys. Turning one off takes effect with the next request.

## Requests

The address is shown under the keys. Send the key in a header, never in the address:

```sh
curl -H "Authorization: Bearer sabr_..." \
  "https://sabr-sync.danishali.dev/api/sabr/v1/doses?from=2026-12-01&to=2026-12-31"
```

| Request | Returns |
| --- | --- |
| `GET /me` | The key's `name`, what it `can_read`, and when it `ends` |
| `GET /medicines` | What you take now: name, strength, form, schedule, times, stock |
| `GET /doses?from&to` | Each dose: date, time, medicine, status |
| `GET /readings?from&to` | Blood sugar, blood pressure and other readings |
| `GET /mood?from&to` | Mood from 1 (awful) to 5 (great), and symptoms |
| `GET /nights?from&to` | CPAP and other machine nights: hours, events per hour (`ahi`), mask fit |

- Dates are `YYYY-MM-DD`, both ends included, at most 366 days. Without them you get the last 30 days.
- The list is under the same name as the request, oldest first. `updated` is when that data last changed on the server.
- Empty fields are left out.
- 60 requests a minute per key.

```json
{
  "from": "2026-12-01", "to": "2026-12-01", "updated": "2026-12-01T05:04:10.120Z",
  "doses": [{
    "date": "2026-12-01", "time": "08:00", "medicine_id": "…", "medicine": "Metformin", "strength": "500 mg", "kind": "medicine",
    "status": "taken", "taken_at": "2026-12-01T04:02:11.000Z", "timing": "on_time", "amount": 1
  }]
}
```

- `status` is `taken`, `skipped` (left out on purpose), `missed` (you said you didn't take it) or `unanswered` (a past dose with no answer).
- `timing`, for taken doses, is `on_time`, `early` or `late`. Doses taken as needed have `as_needed` and no `time`.
- `date` and `time` are the phone's local time. `taken_at` and `at` are UTC.
- Each reading has a `type`. `sugar` has `sugar` in mg/dL and `timing`. `bp` has `systolic`, `diastolic` and maybe `pulse`. The others have a `value`: `weight` (kg), `bodyFat` (%), `waist` (cm), `temperature` (°C), `oxygen` (%), `pulse` and `breathing` (a minute), `peakFlow` (L/min). Units stay the same whatever the app shows.
- Notes you write, photos, and sleep, steps and heart rate from Health Connect are never included.

### Errors

`{ "error": { "code": "…", "message": "…" } }`

| Status | Codes |
| --- | --- |
| 400 | `bad_request` |
| 401 | `missing_key`, `invalid_key`, `expired_key` |
| 403 | `missing_permission` |
| 404 | `not_found` |
| 429 | `rate_limited` (wait for `Retry-After` seconds) |

Within `/v1`, new fields and requests may be added. Nothing is renamed or removed.

## How it works

The app builds the rows in `src/domain/publish.ts` and keeps the server's copy in step in `src/sync/api.ts`. On the server, `api_data` holds one record per kind and month and `api_keys` holds the key hashes; both can only be read by their owner. `pb_hooks/sabr_api.js` checks the key and answers.
