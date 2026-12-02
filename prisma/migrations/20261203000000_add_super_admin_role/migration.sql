-- New highest role. Kept in its own migration: Postgres does not allow using an
-- enum value in the same transaction that adds it.
ALTER TYPE "Role" ADD VALUE IF NOT EXISTS 'SUPER_ADMIN' BEFORE 'ADMIN';
