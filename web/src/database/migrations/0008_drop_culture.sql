ALTER TABLE "product" ALTER COLUMN "category" SET DATA TYPE text;--> statement-breakpoint
-- The founder retired the Culture collection: its pieces join Winter or Summer by kind
-- (T-shirts and shirts to Summer, everything else to Winter), as in src/shared/druk01.ts.
UPDATE "product" SET "category" = CASE WHEN "type" IN ('tee', 'shirt') THEN 'summer' ELSE 'winter' END WHERE "category" = 'culture';--> statement-breakpoint
DROP TYPE "public"."category";--> statement-breakpoint
CREATE TYPE "public"."category" AS ENUM('winter', 'summer');--> statement-breakpoint
ALTER TABLE "product" ALTER COLUMN "category" SET DATA TYPE "public"."category" USING "category"::"public"."category";