-- AlterTable
ALTER TABLE "users" ADD COLUMN "password_changed_at" TIMESTAMP(3);

-- Data: promote the firm's owners to SUPER_ADMIN. Idempotent; a no-op on
-- databases where these accounts do not exist.
UPDATE "users"
SET "role" = 'SUPER_ADMIN', "updated_at" = CURRENT_TIMESTAMP
WHERE "email" IN ('caetanojpo@gmail.com', 'pedro.gomes-1999@hotmail.com');
