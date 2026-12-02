-- Uploaded avatar: only the storage key is persisted; the URL is built from PUBLIC_API_URL.
ALTER TABLE "users" ADD COLUMN "avatar_key" VARCHAR(255);
