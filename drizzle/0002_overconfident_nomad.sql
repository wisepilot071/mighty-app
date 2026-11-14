CREATE TABLE "class_notes" (
	"id" text PRIMARY KEY NOT NULL,
	"recording_id" text NOT NULL,
	"course_id" text NOT NULL,
	"course_title" text NOT NULL,
	"term" text,
	"instructor" text,
	"session_title" text NOT NULL,
	"session_date" text,
	"youtube_url" text NOT NULL,
	"status" text DEFAULT 'PENDING' NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"next_attempt_at" text,
	"last_error" text,
	"working_since" text,
	"transcript_chars" integer,
	"duration_min" integer,
	"notes" jsonb,
	"quality_score" integer,
	"quality_grade" text,
	"quality" jsonb,
	"generated_at" text,
	"created_at" text DEFAULT to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') NOT NULL,
	"updated_at" text DEFAULT to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') NOT NULL,
	CONSTRAINT "class_notes_recording_id_unique" UNIQUE("recording_id")
);
--> statement-breakpoint
CREATE INDEX "class_notes_course_idx" ON "class_notes" USING btree ("course_id","session_date");--> statement-breakpoint
CREATE INDEX "class_notes_status_idx" ON "class_notes" USING btree ("status","next_attempt_at");