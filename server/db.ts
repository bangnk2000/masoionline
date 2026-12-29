import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type { Role, Team } from '../shared/roles.ts';
import type { GameOver, User } from '../shared/types.ts';

const NAME_COOLDOWN = 7 * 24 * 3600 * 1000;
const START_RATING = 1000;

export const CATEGORIES = { rating: 'rating', wins: 'wins', saves: 'saves', kills: 'kills' } as const;
export type Category = keyof typeof CATEGORIES;

export interface FinishedGame {
	roomId: string;
	startedAt: number;
	rounds: number;
	result: GameOver;
	players: { id: string; name: string; isBot: boolean; role: Role; team: Team; alive: boolean }[];
}

interface UserRow {
	id: string;
	name: string;
	avatar_at: number | null;
	name_changed_at: number | null;
}

const hash = (token: string) => createHash('sha256').update(token).digest('hex');
export const avatarUrl = (id: string, at: number | null) => (at ? `/api/avatar/${id}?v=${at}` : null);

export function openDb(path: string) {
	if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
	const db = new DatabaseSync(path);
	db.exec(`
		PRAGMA journal_mode = WAL;
		PRAGMA foreign_keys = ON;
		CREATE TABLE IF NOT EXISTS users (
			id TEXT PRIMARY KEY, token_hash TEXT NOT NULL UNIQUE, name TEXT NOT NULL,
			avatar BLOB, avatar_type TEXT, avatar_at INTEGER, name_changed_at INTEGER,
			created_at INTEGER NOT NULL, last_seen_at INTEGER NOT NULL, rating INTEGER NOT NULL DEFAULT ${START_RATING}
		);
		CREATE TABLE IF NOT EXISTS games (
			id TEXT PRIMARY KEY, room_id TEXT NOT NULL, winner TEXT NOT NULL, reason TEXT NOT NULL, rounds INTEGER NOT NULL,
			ranked INTEGER NOT NULL, started_at INTEGER NOT NULL, ended_at INTEGER NOT NULL, log TEXT NOT NULL
		);
		CREATE TABLE IF NOT EXISTS game_players (
			game_id TEXT NOT NULL REFERENCES games(id) ON DELETE CASCADE, seat INTEGER NOT NULL,
			user_id TEXT REFERENCES users(id), name TEXT NOT NULL, role TEXT NOT NULL, team TEXT NOT NULL,
			won INTEGER NOT NULL, survived INTEGER NOT NULL, kills INTEGER NOT NULL, saves INTEGER NOT NULL, delta INTEGER NOT NULL,
			PRIMARY KEY (game_id, seat)
		);
		CREATE INDEX IF NOT EXISTS game_players_user ON game_players(user_id);
	`);

	const userCols = 'id, name, avatar_at, name_changed_at';
	const q = {
		byToken: db.prepare(`SELECT ${userCols} FROM users WHERE token_hash = ?`),
		byId: db.prepare(`SELECT ${userCols} FROM users WHERE id = ?`),
		insertUser: db.prepare('INSERT INTO users (id, token_hash, name, created_at, last_seen_at) VALUES (?, ?, ?, ?, ?)'),
		seen: db.prepare('UPDATE users SET last_seen_at = ? WHERE id = ?'),
		rename: db.prepare('UPDATE users SET name = ?, name_changed_at = ? WHERE id = ?'),
		setAvatar: db.prepare('UPDATE users SET avatar = ?, avatar_type = ?, avatar_at = ? WHERE id = ?'),
		avatar: db.prepare('SELECT avatar, avatar_type FROM users WHERE id = ?'),
		insertGame: db.prepare('INSERT INTO games VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'),
		insertPlayer: db.prepare('INSERT INTO game_players VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'),
		rate: db.prepare('UPDATE users SET rating = MAX(0, rating + ?) WHERE id = ?')
	};

	const toUser = (r: UserRow): User => ({
		id: r.id,
		name: r.name,
		avatar: avatarUrl(r.id, r.avatar_at),
		nameChangeAvailableAt: r.name_changed_at ? r.name_changed_at + NAME_COOLDOWN : 0
	});
	/** Chỉ ván không có bot mới tính vào thành tích. */
	const STATS = `
		SELECT u.id, u.name, u.avatar_at, u.rating, u.created_at,
			COUNT(g.id) AS games, COALESCE(SUM(p.won), 0) AS wins,
			COALESCE(SUM(p.kills), 0) AS kills, COALESCE(SUM(p.saves), 0) AS saves
		FROM users u JOIN game_players p ON p.user_id = u.id JOIN games g ON g.id = p.game_id AND g.ranked = 1`;
	type StatRow = { id: string; name: string; avatar_at: number | null; rating: number; created_at: number; games: number; wins: number; kills: number; saves: number };
	const toStats = ({ avatar_at, created_at, ...r }: StatRow) => ({ ...r, avatar: avatarUrl(r.id, avatar_at), createdAt: created_at });
	const page = (n: number) => [20, 20 * (n - 1)] as const;
	const count = (table: 'users' | 'games') => (db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get() as { n: number }).n;

	return {
		close: () => db.close(),

		createUser(name: string) {
			const token = randomBytes(32).toString('base64url');
			const id = randomUUID();
			const now = Date.now();
			q.insertUser.run(id, hash(token), name, now, now);
			return { token, user: this.user(id)! };
		},
		userByToken(token: string | undefined): User | null {
			const row = token ? (q.byToken.get(hash(token)) as UserRow | undefined) : undefined;
			return row ? toUser(row) : null;
		},
		user(id: string): User | null {
			const row = q.byId.get(id) as UserRow | undefined;
			return row ? toUser(row) : null;
		},
		seen: (id: string) => void q.seen.run(Date.now(), id),
		rename: (id: string, name: string) => void q.rename.run(name, Date.now(), id),
		setAvatar: (id: string, type: string, data: Buffer) => void q.setAvatar.run(data, type, Date.now(), id),
		avatar: (id: string) => q.avatar.get(id) as { avatar: Uint8Array | null; avatar_type: string } | undefined,

		saveGame(g: FinishedGame) {
			const id = randomUUID();
			db.exec('BEGIN');
			try {
				q.insertGame.run(id, g.roomId, g.result.winner, g.result.reason, g.rounds, g.result.ranked ? 1 : 0, g.startedAt, Date.now(), JSON.stringify(g.result.log));
				g.players.forEach((p, seat) => {
					const s = g.result.scores.find((x) => x.id === p.id)!;
					q.insertPlayer.run(id, seat, p.isBot ? null : p.id, p.name, p.role, p.team, g.result.winnerIds.includes(p.id) ? 1 : 0, p.alive ? 1 : 0, s.kills, s.saves, s.delta);
					if (g.result.ranked && !p.isBot) q.rate.run(s.delta, p.id);
				});
				db.exec('COMMIT');
			} catch (e) {
				db.exec('ROLLBACK');
				throw e;
			}
		},

		leaderboard: (category: Category) =>
			(db.prepare(`${STATS} GROUP BY u.id ORDER BY ${CATEGORIES[category]} DESC, wins DESC, u.created_at LIMIT 50`).all() as unknown as StatRow[]).map(toStats),
		player(id: string) {
			const row = db.prepare(`${STATS} WHERE u.id = ? GROUP BY u.id`).get(id) as unknown as StatRow | undefined;
			if (!row) return null;
			const teams = db.prepare(`SELECT p.team, COUNT(*) AS games, SUM(p.won) AS wins FROM game_players p JOIN games g ON g.id = p.game_id
				WHERE p.user_id = ? AND g.ranked = 1 GROUP BY p.team`).all(id);
			const recent = db.prepare(`SELECT g.id, g.winner, g.rounds, g.ended_at AS endedAt, p.role, p.won, p.survived, p.kills, p.saves, p.delta
				FROM game_players p JOIN games g ON g.id = p.game_id WHERE p.user_id = ? AND g.ranked = 1 ORDER BY g.ended_at DESC LIMIT 10`).all(id);
			return { ...toStats(row), teams, recent };
		},

		games: (n: number) => ({
			total: count('games'),
			items: db.prepare(`SELECT id, room_id AS roomId, winner, reason, rounds, ranked, started_at AS startedAt, ended_at AS endedAt,
				(SELECT COUNT(*) FROM game_players WHERE game_id = games.id) AS players FROM games ORDER BY ended_at DESC LIMIT ? OFFSET ?`).all(...page(n))
		}),
		game(id: string) {
			const row = db.prepare('SELECT id, room_id AS roomId, winner, reason, rounds, ranked, started_at AS startedAt, ended_at AS endedAt, log FROM games WHERE id = ?').get(id);
			if (!row) return null;
			return {
				...row,
				log: JSON.parse(row.log as string),
				players: db.prepare('SELECT user_id AS userId, name, role, team, won, survived, kills, saves, delta FROM game_players WHERE game_id = ? ORDER BY seat').all(id)
			};
		},
		users: (n: number, search: string) => {
			const like = `%${search.replace(/[\\%_]/g, '\\$&')}%`;
			return {
				total: (db.prepare(`SELECT COUNT(*) AS n FROM users WHERE name LIKE ? ESCAPE '\\'`).get(like) as { n: number }).n,
				items: db.prepare(`SELECT id, name, rating, created_at AS createdAt, last_seen_at AS lastSeenAt FROM users
					WHERE name LIKE ? ESCAPE '\\' ORDER BY last_seen_at DESC LIMIT ? OFFSET ?`).all(like, ...page(n))
			};
		},
		totals: () => ({ users: count('users'), games: count('games') })
	};
}
export type Db = ReturnType<typeof openDb>;
