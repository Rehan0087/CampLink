# DB Queries (Backend)

Backend SQL is SQLite and lives close to the code that uses it (routes/services/jobs). To make queries easy to find and understand, every query is executed through **labelled DB helpers** so the SQL itself is prefixed with a comment.

## Where the helpers live

- `server/src/sql.js`: adds `/* <label> */` at the start of a SQL string.
- `server/src/db.js`: exports `dbAllL`, `dbGetL`, `dbRunL` which call SQLite with that comment prefix.

## How to write a query (pattern)

Use the `*L` variants and give each query a label that describes *where it’s used* and *what it does*.

```js
await dbGetL(
  'routes.activities.getById.selectActivity',
  `SELECT ... FROM activities WHERE id = ?`,
  [activityId]
);
```

The SQL that hits SQLite starts with:

```sql
/* routes.activities.getById.selectActivity */
SELECT ...
```

## Label naming convention

Use a dot-separated path you can grep quickly:

- `routes.<file>.<endpoint>.<action>`
- `services.<file>.<function>.<action>`
- `jobs.<file>.<action>`

Examples:

- `routes.activities.rsvp.selectScheduleClashes`
- `routes.channels.sendMessage.insertMessage`
- `services.lookups.setUserInterests.insertRelation`

## Finding code fast

- “Where did this query come from?” → search for the label text.
- “What touches table X?” → search for `FROM table_x` / `INTO table_x` / `UPDATE table_x`.

