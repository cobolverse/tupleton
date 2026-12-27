// The errands: SQL on the buttons of the desk, each one a thing PostgreSQL does that the town shows.
// They run in order or on their own; each one that needs the harbour's table makes it if it isn't there.
const HARBOUR = `CREATE TABLE IF NOT EXISTS cargo (
  id serial PRIMARY KEY,
  ship text NOT NULL,
  goods text NOT NULL,
  tons int NOT NULL,
  landed date NOT NULL DEFAULT date '2026-12-27'
);
CREATE INDEX IF NOT EXISTS cargo_ship ON cargo (ship);`;

export const ERRANDS = [
  {
    id: "found", name: "Found the harbour", what: "a table, 2,000 rows, two indexes", look: "cargo",
    sql: `${HARBOUR}
INSERT INTO cargo (ship, goods, tons)
SELECT (ARRAY['Hollerith', 'Dijkstra', 'Codd', 'Hopper', 'Backus', 'Lovelace'])[1 + g % 6],
       (ARRAY['copper', 'tea', 'tape reels', 'punch cards', 'salt', 'timber'])[1 + (g * 7) % 6],
       10 + (g * 37) % 400
FROM generate_series(1, 2000) g;
SELECT ship, count(*), sum(tons) FROM cargo GROUP BY ship ORDER BY ship;`,
  },
  {
    id: "busy", name: "A busy day", what: "UPDATE a third: new versions, dead old ones", look: "cargo",
    sql: `${HARBOUR}
UPDATE cargo SET tons = tons + 5 WHERE id % 3 = 0;
SELECT count(*) AS updated FROM cargo WHERE id % 3 = 0;`,
  },
  {
    id: "storm", name: "A storm", what: "DELETE every fifth crate", look: "cargo",
    sql: `${HARBOUR}
DELETE FROM cargo WHERE id % 5 = 0;
SELECT count(*) AS left_on_the_quay FROM cargo;`,
  },
  {
    id: "sweep", name: "Sweep the streets", what: "VACUUM: dead tuples become free room", look: "cargo",
    sql: `VACUUM cargo;
SELECT relpages, reltuples::int AS tuples, relallvisible FROM pg_class WHERE relname = 'cargo';`,
  },
  {
    id: "freeze", name: "Freeze the ledger", what: "VACUUM FREEZE: blue windows, green roofs", look: "cargo",
    sql: `VACUUM (FREEZE) cargo;
SELECT relfrozenxid, age(relfrozenxid) FROM pg_class WHERE relname = 'cargo';`,
  },
  {
    id: "rebuild", name: "Rebuild the quarter", what: "VACUUM FULL: a new file, packed tight", look: "cargo",
    sql: `${HARBOUR}
VACUUM FULL cargo;
SELECT pg_relation_filenode('cargo') AS new_file, pg_size_pretty(pg_relation_size('cargo')) AS size;`,
  },
  {
    id: "rollback", name: "Change of plan", what: "BEGIN, DELETE all, ROLLBACK: a red lamp", look: "cargo",
    sql: `BEGIN;
DELETE FROM cargo;
ROLLBACK;
SELECT count(*) AS still_here FROM cargo;`,
  },
  {
    id: "plpgsql", name: "The harbourmaster", what: "a PL/pgSQL function, in COBOL", look: "manifest",
    sql: `CREATE TABLE IF NOT EXISTS manifest (ship text PRIMARY KEY, crates int, heaviest int);
CREATE OR REPLACE FUNCTION tally() RETURNS int LANGUAGE plpgsql AS $$
DECLARE r record; n int := 0;
BEGIN
  FOR r IN SELECT ship, count(*) AS c, max(tons) AS m FROM cargo GROUP BY ship LOOP
    INSERT INTO manifest VALUES (r.ship, r.c, r.m)
      ON CONFLICT (ship) DO UPDATE SET crates = excluded.crates, heaviest = excluded.heaviest;
    n := n + 1;
  END LOOP;
  RAISE NOTICE 'tallied % ships', n;
  RETURN n;
END $$;
SELECT tally();
SELECT * FROM manifest ORDER BY crates DESC;`,
  },
  {
    id: "words", name: "Read the logbook", what: "full-text search, Snowball stemming",
    sql: `SELECT to_tsvector('english', 'The ships were landing crates of copper and salted timbers') AS stemmed,
       to_tsvector('english', 'Ships landed') @@ to_tsquery('english', 'ship & land') AS matches;`,
  },
  {
    id: "checkpoint", name: "Ring the bell", what: "CHECKPOINT, and what pg_control says",
    sql: `CHECKPOINT;
SELECT checkpoint_lsn, redo_lsn, timeline_id, next_xid, checkpoint_time FROM pg_control_checkpoint();`,
  },
];
