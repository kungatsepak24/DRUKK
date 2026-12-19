ALTER TABLE "product" ALTER COLUMN "category" SET DATA TYPE text;--> statement-breakpoint
-- DRUK replaces the first build's silk / daily / lehenga pieces (the founder chose to start fresh).
-- Their bag and wishlist lines go with them; past orders keep their own snapshot of name and price.
DELETE FROM "product" WHERE "category" NOT IN ('winter', 'summer', 'culture');--> statement-breakpoint
DROP TYPE "public"."category";--> statement-breakpoint
CREATE TYPE "public"."category" AS ENUM('winter', 'summer', 'culture');--> statement-breakpoint
ALTER TABLE "product" ALTER COLUMN "category" SET DATA TYPE "public"."category" USING "category"::"public"."category";--> statement-breakpoint
ALTER TABLE "product" ADD COLUMN "size_stock" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "product" ADD COLUMN "type" text DEFAULT 'tee' NOT NULL;