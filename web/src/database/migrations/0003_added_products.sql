ALTER TABLE "product" ADD COLUMN "added" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "product" ADD COLUMN "weave" text;--> statement-breakpoint
ALTER TABLE "product" ADD COLUMN "colour" text;--> statement-breakpoint
ALTER TABLE "product" ADD COLUMN "colour_family" text;--> statement-breakpoint
ALTER TABLE "product" ADD COLUMN "occasions" jsonb;--> statement-breakpoint
ALTER TABLE "product" ADD COLUMN "blurb" text;--> statement-breakpoint
ALTER TABLE "product" ADD COLUMN "details" jsonb;--> statement-breakpoint
ALTER TABLE "product" ADD COLUMN "sizes" jsonb;--> statement-breakpoint
ALTER TABLE "product" ADD COLUMN "photos" jsonb;--> statement-breakpoint
CREATE INDEX "product_added_idx" ON "product" USING btree ("added","created_at");