-- Runs once when the Postgres data volume is first initialised.
-- The Prisma schema stores 768-dimension embedding vectors; without the
-- extension `prisma db push` fails with: type "vector" does not exist.
CREATE EXTENSION IF NOT EXISTS vector;
