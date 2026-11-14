CREATE TABLE "study_buddies" (
	"id" text PRIMARY KEY NOT NULL,
	"requester_id" text NOT NULL,
	"addressee_id" text NOT NULL,
	"status" text DEFAULT 'PENDING' NOT NULL,
	"created_at" text DEFAULT to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') NOT NULL,
	"responded_at" text
);
--> statement-breakpoint
CREATE TABLE "together_joins" (
	"session_id" text NOT NULL,
	"user_id" text NOT NULL,
	"joined_at" text DEFAULT to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') NOT NULL,
	CONSTRAINT "together_joins_session_id_user_id_pk" PRIMARY KEY("session_id","user_id")
);
--> statement-breakpoint
CREATE TABLE "together_sessions" (
	"id" text PRIMARY KEY NOT NULL,
	"buddy_id" text NOT NULL,
	"started_by" text NOT NULL,
	"focus_minutes" integer NOT NULL,
	"status" text DEFAULT 'ACTIVE' NOT NULL,
	"started_at" text DEFAULT to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') NOT NULL,
	"ended_at" text
);
--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "show_in_directory" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "last_seen_at" text;--> statement-breakpoint
ALTER TABLE "study_buddies" ADD CONSTRAINT "study_buddies_requester_id_users_id_fk" FOREIGN KEY ("requester_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "study_buddies" ADD CONSTRAINT "study_buddies_addressee_id_users_id_fk" FOREIGN KEY ("addressee_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "together_joins" ADD CONSTRAINT "together_joins_session_id_together_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."together_sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "together_joins" ADD CONSTRAINT "together_joins_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "together_sessions" ADD CONSTRAINT "together_sessions_buddy_id_study_buddies_id_fk" FOREIGN KEY ("buddy_id") REFERENCES "public"."study_buddies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "together_sessions" ADD CONSTRAINT "together_sessions_started_by_users_id_fk" FOREIGN KEY ("started_by") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "study_buddies_pair_idx" ON "study_buddies" USING btree (least("requester_id", "addressee_id"),greatest("requester_id", "addressee_id"));--> statement-breakpoint
CREATE INDEX "study_buddies_requester_idx" ON "study_buddies" USING btree ("requester_id","status");--> statement-breakpoint
CREATE INDEX "study_buddies_addressee_idx" ON "study_buddies" USING btree ("addressee_id","status");--> statement-breakpoint
CREATE UNIQUE INDEX "together_one_active_idx" ON "together_sessions" USING btree ("buddy_id") WHERE status = 'ACTIVE';