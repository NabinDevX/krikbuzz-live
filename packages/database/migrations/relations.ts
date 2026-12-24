import { relations } from "drizzle-orm/relations";
import { teams, matches, users, predictions, points, chat, outbox, players, jobs, annotations, deliveries, innings, overs } from "./schema";

export const matchesRelations = relations(matches, ({one, many}) => ({
	team_home: one(teams, {
		fields: [matches.home],
		references: [teams.id],
		relationName: "matches_home_teams_id"
	}),
	team_away: one(teams, {
		fields: [matches.away],
		references: [teams.id],
		relationName: "matches_away_teams_id"
	}),
	predictions: many(predictions),
	chats: many(chat),
	outboxes: many(outbox),
	innings: many(innings),
	deliveries: many(deliveries),
}));

export const teamsRelations = relations(teams, ({many}) => ({
	matches_home: many(matches, {
		relationName: "matches_home_teams_id"
	}),
	matches_away: many(matches, {
		relationName: "matches_away_teams_id"
	}),
	players: many(players),
}));

export const predictionsRelations = relations(predictions, ({one, many}) => ({
	user: one(users, {
		fields: [predictions.userId],
		references: [users.id]
	}),
	match: one(matches, {
		fields: [predictions.matchId],
		references: [matches.id]
	}),
	points: many(points),
}));

export const usersRelations = relations(users, ({many}) => ({
	predictions: many(predictions),
	chats: many(chat),
}));

export const pointsRelations = relations(points, ({one}) => ({
	prediction: one(predictions, {
		fields: [points.predictionId],
		references: [predictions.id]
	}),
}));

export const chatRelations = relations(chat, ({one}) => ({
	match: one(matches, {
		fields: [chat.matchId],
		references: [matches.id]
	}),
	user: one(users, {
		fields: [chat.userId],
		references: [users.id]
	}),
}));

export const outboxRelations = relations(outbox, ({one}) => ({
	match: one(matches, {
		fields: [outbox.matchId],
		references: [matches.id]
	}),
}));

export const playersRelations = relations(players, ({one}) => ({
	team: one(teams, {
		fields: [players.teamId],
		references: [teams.id]
	}),
}));

export const annotationsRelations = relations(annotations, ({one}) => ({
	job: one(jobs, {
		fields: [annotations.matchId],
		references: [jobs.matchId]
	}),
}));

export const jobsRelations = relations(jobs, ({one, many}) => ({
	annotations: many(annotations),
	delivery: one(deliveries, {
		fields: [jobs.matchId],
		references: [deliveries.matchId]
	}),
}));

export const deliveriesRelations = relations(deliveries, ({one, many}) => ({
	jobs: many(jobs),
	match: one(matches, {
		fields: [deliveries.matchId],
		references: [matches.id]
	}),
}));

export const inningsRelations = relations(innings, ({one, many}) => ({
	match: one(matches, {
		fields: [innings.matchId],
		references: [matches.id]
	}),
	overs: many(overs),
}));

export const oversRelations = relations(overs, ({one}) => ({
	inning: one(innings, {
		fields: [overs.matchId],
		references: [innings.matchId]
	}),
}));