CREATE TABLE "plan_hours" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"date" text NOT NULL,
	"start" text NOT NULL,
	"end" text NOT NULL,
	"subject_id" text,
	"note" text DEFAULT '' NOT NULL,
	"source" text DEFAULT 'MINE' NOT NULL,
	"done" boolean DEFAULT false NOT NULL,
	"created_at" text DEFAULT to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') NOT NULL,
	"updated_at" text DEFAULT to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') NOT NULL
);
--> statement-breakpoint
ALTER TABLE "class_notes" ADD COLUMN "transcript" jsonb;--> statement-breakpoint
ALTER TABLE "class_notes" ADD COLUMN "transcript_source" text;--> statement-breakpoint
ALTER TABLE "class_notes" ADD COLUMN "resources_text" text;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "password_hash" text;--> statement-breakpoint
ALTER TABLE "plan_hours" ADD CONSTRAINT "plan_hours_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "plan_hours" ADD CONSTRAINT "plan_hours_subject_id_subjects_id_fk" FOREIGN KEY ("subject_id") REFERENCES "public"."subjects"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "plan_hours_slot_idx" ON "plan_hours" USING btree ("user_id","date","start");--> statement-breakpoint
CREATE INDEX "plan_hours_user_date_idx" ON "plan_hours" USING btree ("user_id","date");