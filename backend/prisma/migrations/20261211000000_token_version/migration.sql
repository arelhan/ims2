-- Bumped on every password change to revoke previously issued JWTs.
ALTER TABLE "User" ADD COLUMN "tokenVersion" INTEGER NOT NULL DEFAULT 0;
