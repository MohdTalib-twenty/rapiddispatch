# RapidDispatch

Ambulance booking and dispatch for one city (Hyderabad). All data is made up.

## Run

Needs Docker Desktop.

```bash
docker compose up --build
```

| What | Where |
|---|---|
| Dispatcher page | http://localhost:3000 |
| API | http://localhost:4000 |
| SMS "notifications" | `docker compose logs -f worker` |

The database is created and seeded (12 ambulances) on first start. `docker compose down` followed by `up` gives a fresh database.

## Tests

Needs Node 22 or newer.

```bash
docker compose up -d db
cd api && npm install && npm test
```

The database tests create and use their own `rapiddispatch_test` database.

## API

| Method | Path | Notes |
|---|---|---|
| POST | `/bookings` | Body: `patientName`, `phone`, `pickupLatitude`, `pickupLongitude`, `destinationHospital`, `priority` |
| GET | `/bookings` | `?status=&priority=&page=&limit=` |
| GET | `/bookings/:id` | Includes status history |
| POST | `/bookings/:id/assign` | Returns the booking with vehicle number and ETA |
| PATCH | `/bookings/:id/status` | Body: `{ "status": "en_route" }` |
| GET | `/ambulances` | |
| GET | `/summary` | `?date=YYYY-MM-DD` (IST): bookings created that day per status, average minutes to pickup |

Errors are `{ "error": { "code", "message", "details"? } }`: 400 bad JSON, 404 not found, 409 not allowed in the current state, 422 invalid input.

## Design

```
Browser (Next.js) -> API (Express) -> PostgreSQL
                                        | outbox
                          API sender -> queue (ElasticMQ) -> worker -> SMS log
```

- **Plain SQL with `pg`, no ORM.** The locking is the important part and is visible in the code.
- **No double assignment.** Assignment runs in one transaction that locks the booking and then the free ambulances (`SELECT ... FOR UPDATE`). A concurrent request waits and no longer sees the taken ambulance. A partial unique index on `bookings.ambulance_id` is a second safety net. Assignments are therefore serialised, which is fine for one city.
- **ALS rule.** Critical bookings get the nearest free ALS, else the nearest BLS. Assumption (the brief does not say): urgent and normal bookings get a BLS first, so ALS stays free for critical calls.
- **Status rules** are one map in `api/src/status.ts`. `assigned` can only be reached through `/assign`.
- **Queue: ElasticMQ.** It speaks the SQS protocol, so the code uses the AWS SDK, needs no AWS account and starts with the rest of the stack. The app depends on a small `EventQueue` interface. Moving to AWS SQS means changing the endpoint and credentials in `api/src/queue.ts`.
- **Outbox.** Events are saved in the same transaction as the status change and sent afterwards, so a queue outage does not lose them or block dispatching. Delivery is at-least-once.
- **ETA** is straight-line distance at an assumed 25 km/h.
- **Dispatcher actions only.** There is no driver app; the dispatcher records what the driver reports.

## Known gaps

- No login or roles.
- A patient may get the same SMS twice (at-least-once delivery); the consumer does not de-duplicate.
- No dead-letter queue: a message that always fails is retried until it expires.
- ElasticMQ keeps messages in memory, so restarting it drops messages not yet consumed.
- The board loads at most 100 bookings (open ones first) and polls every 3 seconds.
- Ambulance locations never change after seeding.
- The schema is applied only to an empty database; there are no migrations.
- No automated tests for the web page.

## With more time

Migrations, authentication, dead-letter queue and idempotent consumer, live ambulance locations with PostGIS, server push instead of polling, the worker as an AWS Lambda, and CI.

## How I used AI tools

- I used Claude Code to go through the brief, discuss the architecture and clarify ALS vs BLS, the status flow and why a queue is used.
- Claude Code skills loaded as guidance: `backend-patterns`, `api-design`, `fullstack-guardian`, `test-master`.
- Claude Code wrote the code, tests, Docker setup and the first draft of this README.
- We compared queue options (BullMQ, RabbitMQ, Redis, ElasticMQ) before choosing.
- Where I changed its direction: I asked for plain validation instead of Zod, so that I can explain and change it myself.
