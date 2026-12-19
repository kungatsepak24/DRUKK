ALTER TABLE "order" ADD COLUMN "razorpay_order_id" text;--> statement-breakpoint
ALTER TABLE "order" ADD COLUMN "razorpay_payment_id" text;--> statement-breakpoint
CREATE UNIQUE INDEX "order_guest_idempotency_idx" ON "order" USING btree ("idempotency_key") WHERE "order"."user_id" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "order_razorpay_idx" ON "order" USING btree ("razorpay_order_id");