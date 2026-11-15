ALTER TABLE "users" ADD COLUMN "notifications_seen_at" text;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "calendar_feed_hash" text;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "calendar_feed_salt" text;--> statement-breakpoint
CREATE UNIQUE INDEX "users_calendar_feed_idx" ON "users" USING btree ("calendar_feed_hash");