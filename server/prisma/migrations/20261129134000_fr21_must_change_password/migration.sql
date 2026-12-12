-- F-16 FR-21: temporary password must be changed at first sign-in. Existing rows get false.
-- AlterTable
ALTER TABLE "User" ADD COLUMN     "mustChangePassword" BOOLEAN NOT NULL DEFAULT false;
