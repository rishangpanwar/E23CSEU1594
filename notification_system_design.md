# Stage 1

## Core Actions

- List notifications for a student
- Mark notification as read
- Mark all as read
- Create notification (admin/HR)
- Real-time push to clients

## REST API Contract

### List notifications

**GET** `/api/notifications`

Headers

- `Authorization: Bearer <token>`
- `x-student-id: <studentId>`

Query Params

- `page` (number)
- `limit` (number)
- `notification_type` (Event | Result | Placement)
- `unread_only` (true | false)

Response 200

```json
{
  "page": 1,
  "limit": 20,
  "total": 500,
  "notifications": [
    {
      "id": "uuid",
      "studentId": 1042,
      "type": "Placement",
      "message": "CSX hiring",
      "createdAt": "2026-04-22T17:51:18Z",
      "isRead": false
    }
  ]
}
```

### Mark one as read

**PATCH** `/api/notifications/{id}/read`

Headers

- `Authorization: Bearer <token>`
- `x-student-id: <studentId>`

Body

```json
{
  "isRead": true
}
```

Response 200

```json
{
  "id": "uuid",
  "studentId": 1042,
  "isRead": true,
  "readAt": "2026-04-22T18:01:00Z"
}
```

### Mark all as read

**PATCH** `/api/notifications/read-all`

Headers

- `Authorization: Bearer <token>`
- `x-student-id: <studentId>`

Body

```json
{
  "readUpTo": "2026-04-22T18:01:00Z"
}
```

Response 200

```json
{
  "studentId": 1042,
  "updated": 182
}
```

### Create notification (admin/HR)

**POST** `/api/notifications`

Headers

- `Authorization: Bearer <token>`

Body

```json
{
  "audience": "all" ,
  "studentIds": [1042, 1050],
  "type": "Placement",
  "message": "CSX hiring",
  "sendEmail": true
}
```

Response 201

```json
{
  "jobId": "bulk-uuid",
  "created": 50000
}
```

## Real-time Mechanism

Use Server-Sent Events (SSE) for reliable one-way push to clients.

- Client connects to `GET /api/notifications/stream`
- Server sends `event: notification` with JSON payload
- On reconnect, client passes `Last-Event-ID` to resume

# Stage 2

## Storage Choice

Use PostgreSQL for strong consistency, efficient indexing, and mature JSON + full-text support. Notifications are relational and benefit from transactional writes (create + read status updates).

## Schema (PostgreSQL)

```sql
CREATE TABLE students (
  id BIGINT PRIMARY KEY,
  email TEXT NOT NULL,
  name TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE TYPE notification_type AS ENUM ('Event', 'Result', 'Placement');

CREATE TABLE notifications (
  id UUID PRIMARY KEY,
  student_id BIGINT NOT NULL REFERENCES students(id),
  type notification_type NOT NULL,
  message TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT now(),
  is_read BOOLEAN NOT NULL DEFAULT false,
  read_at TIMESTAMPTZ
);

CREATE INDEX idx_notifications_student_created
  ON notifications (student_id, created_at DESC);

CREATE INDEX idx_notifications_student_unread
  ON notifications (student_id, is_read, created_at DESC);
```

## Scale Issues + Fixes

- Large table scans when filtering by unread and time range
- Index bloat and slower writes at high volume
- Hot partitions for active students

Solutions

- Partition `notifications` by month or by student hash bucket
- Use composite indexes aligned to query patterns
- Use read replicas for read-heavy feeds
- Archive older notifications to cold storage

## Queries

List notifications

```sql
SELECT id, student_id, type, message, created_at, is_read
FROM notifications
WHERE student_id = $1
  AND ($2::boolean IS NULL OR is_read = $2)
  AND ($3::notification_type IS NULL OR type = $3)
ORDER BY created_at DESC
LIMIT $4 OFFSET $5;
```

Mark as read

```sql
UPDATE notifications
SET is_read = true, read_at = now()
WHERE id = $1 AND student_id = $2
RETURNING id, student_id, is_read, read_at;
```

Mark all as read

```sql
UPDATE notifications
SET is_read = true, read_at = now()
WHERE student_id = $1 AND created_at <= $2;
```

Create notification (bulk insert)

```sql
INSERT INTO notifications (id, student_id, type, message)
SELECT gen_random_uuid(), student_id, $1::notification_type, $2
FROM UNNEST($3::bigint[]) AS student_id;
```

# Stage 3

## Query Review

The query is accurate for unread rows only, but it is slow because it scans many rows and sorts without a supporting index.

Suggested index:

```sql
CREATE INDEX idx_notifications_unread_feed
  ON notifications (student_id, is_read, created_at ASC);
```

This allows index-only filtering on `student_id` + `is_read` and ordered reads by `created_at`. Cost drops from a full scan + sort to an index range scan with minimal sorting.

Indexing every column is not effective. It increases write costs, storage, and planner complexity. Indexes must match query patterns.

## Placement notifications in last 7 days

```sql
SELECT DISTINCT student_id
FROM notifications
WHERE type = 'Placement'
  AND created_at >= now() - interval '7 days';
```

# Stage 4

## Reduce DB Load

- Add caching for per-student feeds using Redis with short TTL
- Use SSE or WebSocket to push deltas instead of refetching on every load
- Use conditional requests with `If-Modified-Since` or `ETag`
- Use background sync: fetch once, then poll lightly for deltas

Tradeoffs

- Cache adds complexity and cache invalidation risks
- SSE/WebSocket needs connection management and load balancing
- Conditional requests reduce payload but still hit the DB unless backed by cache
- Polling is simpler but still generates steady load

# Stage 5

## Issues With Current Pseudocode

- Synchronous loop causes slow completion and timeouts
- No retries or dead-letter handling
- Partial failure leaves data inconsistent
- Email and DB insert not coordinated

## Redesign (Reliable + Fast)

Use a job queue and idempotent writes. Save notification first, then send email asynchronously.

```text
function notify_all(student_ids, message, type):
  job_id = create_job(student_ids, message, type)

  for chunk in chunked(student_ids, 500):
    enqueue("notify_chunk", { job_id, chunk, message, type })

worker notify_chunk(job):
  for student_id in job.chunk:
    upsert_notification(student_id, job.message, job.type)
    enqueue("send_email", { student_id, message, type })
    push_realtime(student_id, message, type)

worker send_email(job):
  if email_already_sent(job.student_id, job.message_id):
    return
  try:
    call_email_api(job.student_id, job.message)
    mark_email_sent(job.student_id, job.message_id)
  except transient_error:
    retry_with_backoff(job)
  except permanent_error:
    move_to_dead_letter(job)
```

Send email and DB insert should not be in one transaction. Email is external and non-transactional, so do DB first and make email idempotent with retries.

If 200 emails fail, the `send_email` jobs retry automatically; after retries they go to dead letter for manual review.

# Stage 6

## Priority Inbox

Score = weight + recency. Use a fixed-size min-heap to keep top 10 while streaming new notifications. This keeps memory $O(n)$ and updates at $O(\log n)$ per notification.

Weights: Placement = 3, Result = 2, Event = 1.

Implementation is in [backend/scripts/priority_inbox.js](backend/scripts/priority_inbox.js). Run it to fetch API data and print the top 10.

To maintain top 10 as new notifications arrive, keep the heap in memory and update on each incoming notification; drop the smallest score when the heap exceeds 10.
