# Week 9: PostgreSQL and Prisma, Explain it

## 1. Why does Booking have `eventId` but Event has no `bookingIds`?

A table column holds one value per row, so one event row cannot hold a list of booking ids without breaking first normal form (and nothing would stop the list from pointing at bookings that no longer exist). Instead each booking points at its one event: the "many" side of a 1-N relation stores the foreign key. `bookings Booking[]` in the Prisma schema is not a column at all; it only tells Prisma how to follow `Booking.eventId` backwards (a `WHERE "eventId" = ?` query), which the `@@index([eventId])` keeps fast.

## 2. Why keep `booked` if we could compute it with COUNT/SUM?

`booked` is a cached total: reading one column is much cheaper than summing every booking on every `GET /events`, and above all it gives the seat check a single row to lock and test (`booked <= capacity - seats`) inside one UPDATE. The price is that it must never drift from `SUM(bookings.seats)`, so every write that changes bookings also changes `booked` in the same transaction: create = increment + insert, delete = delete + decrement, and a cascaded event delete removes both together. The client may never set `booked` itself (the DTO refuses it, 400).

## 3. `prisma migrate dev` vs `prisma generate`

`migrate dev` compares `schema.prisma` with the migration history, writes a new SQL file in `prisma/migrations/`, and runs it, so it is the one that changes the database (it also runs `generate` at the end). `prisma generate` only reads the schema and rebuilds the TypeScript client in `src/generated/prisma`, so the types and methods like `prisma.booking.create` match the schema; it never touches the database. That is why `npm install` can run `generate` (postinstall) safely, and why a teammate pulling new migrations runs `migrate dev` (or `migrate deploy` on a server).

## 4. 1 query vs 21 queries for 20 events with their bookings

That is the N+1 query problem: one query for the 20 events, then one more query per event to load its bookings (20 more), each a network round trip to the database.

```ts
// N+1: 1 + 20 queries
const events = await prisma.event.findMany({ take: 20 });
for (const e of events) e.bookings = await prisma.booking.findMany({ where: { eventId: e.id } });

// include: Prisma loads all the bookings at once (WHERE "eventId" IN (...))
const events = await prisma.event.findMany({ take: 20, include: { bookings: true } });
```

With `include`, the number of queries no longer grows with the number of events (Prisma sends the events query plus one batched `IN` query, or a single JOIN, depending on its relation load strategy).

## 5. Two students book the last seat at the same moment

Read-check-update: (1) A reads the event: booked 29 of 30. (2) B reads it too: still 29, because A has not written yet. (3) A checks in JavaScript: 1 seat left, OK. (4) B checks: also 1 left, OK. (5) A writes booked = 30. (6) B writes booked = 30 as well (or 31 with increment), and both bookings are created, so two people hold the last seat. The gap between the read and the write is the bug; in my run of the test, 6, 9 and 5 of the 10 requests succeeded instead of 3.

Conditional `updateMany` puts the check inside the UPDATE itself: `UPDATE "Event" SET booked = booked + 1 WHERE id = 2 AND booked <= 29`. PostgreSQL locks the row while it updates it, so B's UPDATE waits for A's transaction to commit, then re-evaluates the WHERE against the new value (30), which is now false, so `count` is 0 and B gets 409. There is no moment where two requests can both see "1 seat left", so exactly 3 of 10 succeed, every time.
