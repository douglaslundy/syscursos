ALTER TABLE "enrollments" ALTER COLUMN "alexa_review" SET DEFAULT false;
UPDATE "enrollments" SET "alexa_review" = false;
