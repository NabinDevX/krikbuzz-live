-- Current sql file was generated after introspecting the database
-- If you want to run this migration please uncomment this code before executing migrations
/*
CREATE TABLE "migrations" (
	"version" integer PRIMARY KEY NOT NULL
);
--> statement-breakpoint
CREATE TABLE "teams" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	CONSTRAINT "teams_name_key" UNIQUE("name")
);
--> statement-breakpoint
CREATE TABLE "matches" (
	"id" text PRIMARY KEY NOT NULL,
	"home" integer NOT NULL,
	"away" integer NOT NULL,
	"seq" integer DEFAULT 0 NOT NULL,
	"state" jsonb NOT NULL,
	"ticked" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"normalized_email" text NOT NULL,
	"name" text NOT NULL,
	"password_hash" text NOT NULL,
	"role" text DEFAULT 'fan' NOT NULL,
	CONSTRAINT "users_normalized_email_key" UNIQUE("normalized_email"),
	CONSTRAINT "users_role_check" CHECK (role = ANY (ARRAY['fan'::text, 'admin'::text]))
);
--> statement-breakpoint
CREATE TABLE "predictions" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"match_id" text NOT NULL,
	"innings" integer NOT NULL,
	"over_no" integer NOT NULL,
	"bucket" text NOT NULL,
	"status" text DEFAULT 'open' NOT NULL,
	CONSTRAINT "predictions_user_id_match_id_innings_over_no_key" UNIQUE("user_id","over_no","match_id","innings"),
	CONSTRAINT "predictions_bucket_check" CHECK (bucket = ANY (ARRAY['0-5'::text, '6-10'::text, '11+'::text]))
);
--> statement-breakpoint
CREATE TABLE "points" (
	"prediction_id" bigint PRIMARY KEY NOT NULL,
	"points" integer NOT NULL,
	CONSTRAINT "points_points_check" CHECK (points = ANY (ARRAY[0, 3, 10]))
);
--> statement-breakpoint
CREATE TABLE "chat" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"match_id" text NOT NULL,
	"user_id" uuid NOT NULL,
	"body" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "outbox" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"match_id" text NOT NULL,
	"event" jsonb NOT NULL
);
--> statement-breakpoint
CREATE TABLE "players" (
	"team_id" integer NOT NULL,
	"slot" integer NOT NULL,
	"name" text NOT NULL,
	CONSTRAINT "players_pkey" PRIMARY KEY("team_id","slot"),
	CONSTRAINT "players_slot_check" CHECK ((slot >= 0) AND (slot <= 10))
);
--> statement-breakpoint
CREATE TABLE "annotations" (
	"match_id" text NOT NULL,
	"seq" integer NOT NULL,
	"kind" text NOT NULL,
	"payload" jsonb NOT NULL,
	CONSTRAINT "annotations_pkey" PRIMARY KEY("seq","match_id","kind")
);
--> statement-breakpoint
CREATE TABLE "jobs" (
	"match_id" text NOT NULL,
	"seq" integer NOT NULL,
	"kind" text NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	CONSTRAINT "jobs_pkey" PRIMARY KEY("seq","match_id","kind")
);
--> statement-breakpoint
CREATE TABLE "innings" (
	"match_id" text NOT NULL,
	"number" integer NOT NULL,
	"cycle" integer GENERATED ALWAYS AS ((((number - 1) / 2) + 1)) STORED,
	"display_number" integer GENERATED ALWAYS AS ((((number - 1) % 2) + 1)) STORED,
	"state" jsonb NOT NULL,
	CONSTRAINT "innings_pkey" PRIMARY KEY("number","match_id"),
	CONSTRAINT "innings_number_check" CHECK (number > 0)
);
--> statement-breakpoint
CREATE TABLE "overs" (
	"match_id" text NOT NULL,
	"innings" integer NOT NULL,
	"number" integer NOT NULL,
	"runs" integer NOT NULL,
	"legal" integer NOT NULL,
	CONSTRAINT "overs_pkey" PRIMARY KEY("number","match_id","innings"),
	CONSTRAINT "overs_number_check" CHECK ((number >= 1) AND (number <= 20)),
	CONSTRAINT "overs_runs_check" CHECK (runs >= 0),
	CONSTRAINT "overs_legal_check" CHECK ((legal >= 0) AND (legal <= 6))
);
--> statement-breakpoint
CREATE TABLE "deliveries" (
	"match_id" text NOT NULL,
	"seq" integer NOT NULL,
	"innings" integer NOT NULL,
	"over_no" integer NOT NULL,
	"event" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
	CONSTRAINT "deliveries_pkey" PRIMARY KEY("seq","match_id"),
	CONSTRAINT "deliveries_seq_check" CHECK (seq > 0)
);
--> statement-breakpoint
ALTER TABLE "matches" ADD CONSTRAINT "matches_home_fkey" FOREIGN KEY ("home") REFERENCES "public"."teams"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "matches" ADD CONSTRAINT "matches_away_fkey" FOREIGN KEY ("away") REFERENCES "public"."teams"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "predictions" ADD CONSTRAINT "predictions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "predictions" ADD CONSTRAINT "predictions_match_id_fkey" FOREIGN KEY ("match_id") REFERENCES "public"."matches"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "points" ADD CONSTRAINT "points_prediction_id_fkey" FOREIGN KEY ("prediction_id") REFERENCES "public"."predictions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chat" ADD CONSTRAINT "chat_match_id_fkey" FOREIGN KEY ("match_id") REFERENCES "public"."matches"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chat" ADD CONSTRAINT "chat_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "outbox" ADD CONSTRAINT "outbox_match_id_fkey" FOREIGN KEY ("match_id") REFERENCES "public"."matches"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "players" ADD CONSTRAINT "players_team_id_fkey" FOREIGN KEY ("team_id") REFERENCES "public"."teams"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "annotations" ADD CONSTRAINT "annotations_match_id_seq_kind_fkey" FOREIGN KEY ("match_id","seq","kind") REFERENCES "public"."jobs"("match_id","seq","kind") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "jobs" ADD CONSTRAINT "jobs_match_id_seq_fkey" FOREIGN KEY ("match_id","seq") REFERENCES "public"."deliveries"("match_id","seq") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "innings" ADD CONSTRAINT "innings_match_id_fkey" FOREIGN KEY ("match_id") REFERENCES "public"."matches"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "overs" ADD CONSTRAINT "overs_match_id_innings_fkey" FOREIGN KEY ("match_id","innings") REFERENCES "public"."innings"("match_id","number") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "deliveries" ADD CONSTRAINT "deliveries_match_id_fkey" FOREIGN KEY ("match_id") REFERENCES "public"."matches"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "prediction_over" ON "predictions" USING btree ("match_id" int4_ops,"innings" text_ops,"over_no" int4_ops);--> statement-breakpoint
CREATE INDEX "user_predictions" ON "predictions" USING btree ("user_id" int8_ops,"id" int8_ops);--> statement-breakpoint
CREATE INDEX "chat_history" ON "chat" USING btree ("match_id" int8_ops,"id" int8_ops);--> statement-breakpoint
CREATE INDEX "pending_jobs" ON "jobs" USING btree ("seq" int4_ops) WHERE (status = 'pending'::text);--> statement-breakpoint
CREATE INDEX "delivery_over" ON "deliveries" USING btree ("match_id" int4_ops,"innings" int4_ops,"over_no" int4_ops);--> statement-breakpoint
CREATE INDEX "player_deliveries" ON "deliveries" USING btree (match_id int4_ops,innings int4_ops,((event ->> 'striker'::text)) int4_ops);
*/