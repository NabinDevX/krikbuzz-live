import { pgTable, integer, unique, serial, text, foreignKey, jsonb, timestamp, check, uuid, index, bigserial, bigint, primaryKey } from "drizzle-orm/pg-core"
import { sql } from "drizzle-orm"



export const migrations = pgTable("migrations", {
	version: integer().primaryKey().notNull(),
});

export const teams = pgTable("teams", {
	id: serial().primaryKey().notNull(),
	name: text().notNull(),
}, (table) => [
	unique("teams_name_key").on(table.name),
]);

export const matches = pgTable("matches", {
	id: text().primaryKey().notNull(),
	home: integer().notNull(),
	away: integer().notNull(),
	seq: integer().default(0).notNull(),
	state: jsonb().notNull(),
	ticked: timestamp({ withTimezone: true, mode: 'string' }),
}, (table) => [
	foreignKey({
			columns: [table.home],
			foreignColumns: [teams.id],
			name: "matches_home_fkey"
		}),
	foreignKey({
			columns: [table.away],
			foreignColumns: [teams.id],
			name: "matches_away_fkey"
		}),
]);

export const users = pgTable("users", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	normalizedEmail: text("normalized_email").notNull(),
	name: text().notNull(),
	passwordHash: text("password_hash").notNull(),
	role: text().default('fan').notNull(),
}, (table) => [
	unique("users_normalized_email_key").on(table.normalizedEmail),
	check("users_role_check", sql`role = ANY (ARRAY['fan'::text, 'admin'::text])`),
]);

export const predictions = pgTable("predictions", {
	id: bigserial({ mode: "bigint" }).primaryKey().notNull(),
	userId: uuid("user_id").notNull(),
	matchId: text("match_id").notNull(),
	innings: integer().notNull(),
	overNo: integer("over_no").notNull(),
	bucket: text().notNull(),
	status: text().default('open').notNull(),
}, (table) => [
	index("prediction_over").using("btree", table.matchId.asc().nullsLast().op("int4_ops"), table.innings.asc().nullsLast().op("text_ops"), table.overNo.asc().nullsLast().op("int4_ops")),
	index("user_predictions").using("btree", table.userId.asc().nullsLast().op("int8_ops"), table.id.desc().nullsFirst().op("int8_ops")),
	foreignKey({
			columns: [table.userId],
			foreignColumns: [users.id],
			name: "predictions_user_id_fkey"
		}),
	foreignKey({
			columns: [table.matchId],
			foreignColumns: [matches.id],
			name: "predictions_match_id_fkey"
		}),
	unique("predictions_user_id_match_id_innings_over_no_key").on(table.userId, table.overNo, table.matchId, table.innings),
	check("predictions_bucket_check", sql`bucket = ANY (ARRAY['0-5'::text, '6-10'::text, '11+'::text])`),
]);

export const points = pgTable("points", {
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	predictionId: bigint("prediction_id", { mode: "number" }).primaryKey().notNull(),
	points: integer().notNull(),
}, (table) => [
	foreignKey({
			columns: [table.predictionId],
			foreignColumns: [predictions.id],
			name: "points_prediction_id_fkey"
		}),
	check("points_points_check", sql`points = ANY (ARRAY[0, 3, 10])`),
]);

export const chat = pgTable("chat", {
	id: bigserial({ mode: "bigint" }).primaryKey().notNull(),
	matchId: text("match_id").notNull(),
	userId: uuid("user_id").notNull(),
	body: text().notNull(),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
}, (table) => [
	index("chat_history").using("btree", table.matchId.asc().nullsLast().op("int8_ops"), table.id.asc().nullsLast().op("int8_ops")),
	foreignKey({
			columns: [table.matchId],
			foreignColumns: [matches.id],
			name: "chat_match_id_fkey"
		}),
	foreignKey({
			columns: [table.userId],
			foreignColumns: [users.id],
			name: "chat_user_id_fkey"
		}),
]);

export const outbox = pgTable("outbox", {
	id: bigserial({ mode: "bigint" }).primaryKey().notNull(),
	matchId: text("match_id").notNull(),
	event: jsonb().notNull(),
}, (table) => [
	foreignKey({
			columns: [table.matchId],
			foreignColumns: [matches.id],
			name: "outbox_match_id_fkey"
		}),
]);

export const players = pgTable("players", {
	teamId: integer("team_id").notNull(),
	slot: integer().notNull(),
	name: text().notNull(),
}, (table) => [
	foreignKey({
			columns: [table.teamId],
			foreignColumns: [teams.id],
			name: "players_team_id_fkey"
		}),
	primaryKey({ columns: [table.teamId, table.slot], name: "players_pkey"}),
	check("players_slot_check", sql`(slot >= 0) AND (slot <= 10)`),
]);

export const annotations = pgTable("annotations", {
	matchId: text("match_id").notNull(),
	seq: integer().notNull(),
	kind: text().notNull(),
	payload: jsonb().notNull(),
}, (table) => [
	foreignKey({
			columns: [table.matchId, table.seq, table.kind],
			foreignColumns: [jobs.matchId, jobs.seq, jobs.kind],
			name: "annotations_match_id_seq_kind_fkey"
		}),
	primaryKey({ columns: [table.seq, table.matchId, table.kind], name: "annotations_pkey"}),
]);

export const jobs = pgTable("jobs", {
	matchId: text("match_id").notNull(),
	seq: integer().notNull(),
	kind: text().notNull(),
	attempts: integer().default(0).notNull(),
	status: text().default('pending').notNull(),
}, (table) => [
	index("pending_jobs").using("btree", table.seq.asc().nullsLast().op("int4_ops")).where(sql`(status = 'pending'::text)`),
	foreignKey({
			columns: [table.matchId, table.seq],
			foreignColumns: [deliveries.matchId, deliveries.seq],
			name: "jobs_match_id_seq_fkey"
		}),
	primaryKey({ columns: [table.seq, table.matchId, table.kind], name: "jobs_pkey"}),
]);

export const innings = pgTable("innings", {
	matchId: text("match_id").notNull(),
	number: integer().notNull(),
	cycle: integer().generatedAlwaysAs(sql`(((number - 1) / 2) + 1)`),
	displayNumber: integer("display_number").generatedAlwaysAs(sql`(((number - 1) % 2) + 1)`),
	state: jsonb().notNull(),
}, (table) => [
	foreignKey({
			columns: [table.matchId],
			foreignColumns: [matches.id],
			name: "innings_match_id_fkey"
		}),
	primaryKey({ columns: [table.number, table.matchId], name: "innings_pkey"}),
	check("innings_number_check", sql`number > 0`),
]);

export const overs = pgTable("overs", {
	matchId: text("match_id").notNull(),
	innings: integer().notNull(),
	number: integer().notNull(),
	runs: integer().notNull(),
	legal: integer().notNull(),
}, (table) => [
	foreignKey({
			columns: [table.matchId, table.innings],
			foreignColumns: [innings.matchId, innings.number],
			name: "overs_match_id_innings_fkey"
		}),
	primaryKey({ columns: [table.number, table.matchId, table.innings], name: "overs_pkey"}),
	check("overs_number_check", sql`(number >= 1) AND (number <= 20)`),
	check("overs_runs_check", sql`runs >= 0`),
	check("overs_legal_check", sql`(legal >= 0) AND (legal <= 6)`),
]);

export const deliveries = pgTable("deliveries", {
	matchId: text("match_id").notNull(),
	seq: integer().notNull(),
	innings: integer().notNull(),
	overNo: integer("over_no").notNull(),
	event: jsonb().notNull(),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'string' }).default(sql`clock_timestamp()`).notNull(),
}, (table) => [
	index("delivery_over").using("btree", table.matchId.asc().nullsLast().op("int4_ops"), table.innings.asc().nullsLast().op("int4_ops"), table.overNo.asc().nullsLast().op("int4_ops")),
	index("player_deliveries").using("btree", sql`match_id`, sql`innings`, sql`((event ->> 'striker'::text))`),
	foreignKey({
			columns: [table.matchId],
			foreignColumns: [matches.id],
			name: "deliveries_match_id_fkey"
		}),
	primaryKey({ columns: [table.seq, table.matchId], name: "deliveries_pkey"}),
	check("deliveries_seq_check", sql`seq > 0`),
]);
