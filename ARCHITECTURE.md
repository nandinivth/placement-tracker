# Design notes

## Why `status_history` drives conversion metrics

`applications.stage` only says where an application is now. A candidate rejected after a technical round shows as `Rejected`, which hides that they reached an interview. `status_history` adds a row on creation and on every stage change, so the app can ask "did this ever reach OA?" and measure time from Applied to the first response.

Trade-off: a card dragged to the wrong stage and back still counts as having reached it. A production version could offer an undo that removes the mistaken row.

## Why `notification_logs` makes reminders idempotent

The cron job runs repeatedly, so it will see the same due event many times. A unique index on `(event_id, channel)` allows one log row per reminder. The worker locks that row with `FOR UPDATE SKIP LOCKED`, sends only if it is not `Sent`, then records the result. Failed sends are retried until the event time passes. Rescheduling an event deletes its logs so a new reminder can go out.

Trade-off: delivery is at-least-once. A crash after sending but before commit causes a resend, so the webhook gets an `Idempotency-Key` for the receiver to deduplicate. A queue would be the next step at larger scale.

## Why fractional indexing for drag-and-drop

Integer positions force many rows to be renumbered on each move. With a `double precision` `position_index`, a card dropped between 1024 and 2048 gets 1536, and only that row changes.

Trade-off: repeated halving runs out of precision. When two neighbours are closer than 0.000001, the server renumbers that column in steps of 1024. Moves are applied inside a transaction that locks the user's row. The client updates the board optimistically and rolls back if the request fails.

## Why HttpOnly refresh cookies with rotation

- The access token is a short-lived JWT (15 minutes) held only in memory.
- The refresh token is a random value in an HttpOnly, SameSite=Lax cookie (Secure in production), so page scripts cannot read it. The database stores only its SHA-256 hash.
- Each refresh revokes the old token and issues a new one. If a revoked token comes back, every token from that login is revoked.
- The client runs one refresh at a time, across tabs too (Web Locks), so normal use does not look like theft.
- Writes from an unexpected `Origin` are rejected.

Trade-offs: HttpOnly does not stop injected scripts from making requests while the page is open, so XSS prevention still matters. An access token stays valid until it expires, even after sign-out.
