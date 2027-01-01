-- New accounts go through the setup wizard once. Existing accounts are left alone (default false).
ALTER TABLE "User" ADD COLUMN "needsSetup" BOOLEAN NOT NULL DEFAULT false;
