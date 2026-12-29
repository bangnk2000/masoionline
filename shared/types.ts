import type { Role, RoleConfig, Team } from './roles.ts';

export type Phase =
	| 'ROLE_ASSIGN'
	/** Phase giả gửi cho người không hành động, để không lộ vai nào đang thức. */
	| 'NIGHT_SLEEP'
	| 'NIGHT_THIEF' | 'NIGHT_CUPID' | 'NIGHT_WILD_GIRL' | 'NIGHT_BODYGUARD' | 'NIGHT_DEMON_LORD' | 'NIGHT_WOLF_WITCH'
	| 'NIGHT_SILENCER' | 'NIGHT_VOTE_DISRUPTOR' | 'NIGHT_WHITEWASHER' | 'NIGHT_GUARD' | 'NIGHT_DOCTOR' | 'NIGHT_GHOST'
	| 'NIGHT_WANDERER' | 'NIGHT_SEER' | 'NIGHT_FORTUNETELLER' | 'NIGHT_DETECTIVE' | 'NIGHT_PIED_PIPER'
	| 'NIGHT_GRIM_REAPER' | 'NIGHT_DEMON' | 'NIGHT_SHADOW' | 'NIGHT_WOLF' | 'NIGHT_WHITE_WOLF' | 'NIGHT_WITCH'
	| 'DAY_REVEAL' | 'DAY_HUNTER_SHOT' | 'DAY_SHERIFF_TRANSFER' | 'DAY_SHERIFF_ELECTION' | 'DAY_CORONER'
	| 'DAY_DISCUSSION' | 'DAY_VOTE' | 'DAY_RESULT'
	| 'GAME_OVER';

export type Channel = 'ALL' | 'WOLF' | 'DEAD' | 'CUPID';
export type ViewMode = 'ellipse' | 'card';

/** Tên hành động. Event socket tương ứng là `action:<tên>`. */
export const ACTIONS = [
	'role:confirm', 'thief:steal', 'cupid:link', 'wild-girl:idol', 'bodyguard:protect',
	'demon-lord:curse', 'demon-lord:skip', 'wolf-witch:shield', 'wolf-witch:silence', 'wolf-witch:skip',
	'silencer:silence', 'vote-disruptor:disrupt', 'whitewasher:wash', 'whitewasher:skip',
	'guard:protect', 'doctor:protect', 'ghost:protect', 'ghost:skip', 'wanderer:visit',
	'seer:inspect', 'fortune:compare', 'detective:investigate', 'pied-piper:enchant',
	'grim-reaper:reap', 'grim-reaper:skip', 'demon:poison', 'demon:skip',
	'shadow-wolf:kill', 'shadow-wolf:skip', 'wolf:vote', 'wolf:trap-peeker', 'little-girl:peek', 'little-girl:skip',
	'white-wolf:kill', 'white-wolf:skip', 'witch:heal', 'witch:kill', 'witch:skip',
	'hunter:shoot', 'sheriff:vote', 'sheriff:transfer', 'coroner:investigate', 'coroner:skip',
	'blacksmith:armor', 'actor:perform', 'day:timer-skip', 'vote', 'vote:skip'
] as const;
export type Action = (typeof ACTIONS)[number];

/** Server liệt kê mọi hành động hợp lệ; client chỉ hiển thị, không tự suy luật. */
export interface ActionOption {
	type: Action;
	targets?: string[];
	min?: number;
	max?: number;
	/** Hai lá bài của Kẻ Cắp. */
	roles?: Role[];
	/** Trạng thái hiện tại của nút bật/tắt. */
	enabled?: boolean;
}

export interface ActionPayload {
	targetId?: string;
	targetIdA?: string;
	targetIdB?: string;
	targetIds?: string[];
	role?: Role;
	enabled?: boolean;
	slot?: number;
}

export interface LogEntry {
	round: number;
	text: string;
}

export interface PlayerView {
	id: string;
	name: string;
	avatar: string | null;
	isBot: boolean;
	isConnected: boolean;
	isAlive: boolean;
	isSilenced: boolean;
	hasVoted: boolean;
	canVote: boolean;
	role?: Role;
}

export interface VoteResult {
	round: number;
	hangedId: string | null;
	/** Người bị biểu quyết nhưng thoát án treo. */
	survived: boolean;
	isTie: boolean;
	tally: { targetId: string; weight: number }[];
	threshold: number;
}

export interface PrivateInfo {
	history: LogEntry[];
	allies: string[];
	lover: { id: string; name: string; role: Role } | null;
	locked: boolean;
	villageDisabled: boolean;
	turnedWolf: boolean;
	becameSeer: boolean;
	armor: boolean;
	wolf: { slot: number; slots: number; needed: number; penalty: boolean; done: boolean; ballots: { slot: number; votes: { voterId: string; targetId: string }[] }[] } | null;
	witch: { heal: boolean; poison: boolean; victimId: string | null } | null;
	enchantedIds: string[];
	reaperScore: number | null;
	ghostCharges: number | null;
	wardId: string | null;
	idolId: string | null;
}

export type Winner = 'VILLAGE' | 'WEREWOLF' | 'LOVERS' | 'NO_WINNER' | Role;

export interface GameOver {
	winner: Winner;
	reason: string;
	winnerIds: string[];
	scores: { id: string; delta: number; kills: number; saves: number }[];
	mvpId: string;
	log: LogEntry[];
	ranked: boolean;
}

export interface GameState {
	roomId: string;
	phase: Phase;
	round: number;
	/** Số mili giây còn lại lúc gửi. Không gửi giờ tuyệt đối vì đồng hồ máy khách có thể lệch. */
	remainingMs: number | null;
	selfId: string;
	selfRole: Role;
	selfTeam: Team;
	players: PlayerView[];
	options: ActionOption[];
	privateInfo: PrivateInfo;
	sheriffId: string | null;
	dayVotes: Record<string, string>;
	nightDeaths: string[];
	voteResult: VoteResult | null;
	timerSkip: { current: number; required: number } | null;
	confirmed: { current: number; total: number } | null;
	log: LogEntry[];
	gameOver: GameOver | null;
}

export interface RoomSettings {
	name: string;
	requiresApproval: boolean;
	hasSheriff: boolean;
	showRoleAfterAction: boolean;
	viewMode: ViewMode;
	dayDiscussionSeconds: number;
	roleConfig: RoleConfig;
}

export interface RoomPlayer {
	id: string;
	name: string;
	avatar: string | null;
	isHost: boolean;
	isReady: boolean;
	isBot: boolean;
	isConnected: boolean;
}

export interface RoomInfo {
	roomId: string;
	settings: RoomSettings;
	isLocked: boolean;
	isPlaying: boolean;
	capacity: number;
	players: RoomPlayer[];
	joinRequests: { id: string; name: string; avatar: string | null }[];
	botsAllowed: boolean;
}

export interface LobbyRoom {
	roomId: string;
	name: string;
	hostName: string;
	players: number;
	capacity: number;
	requiresApproval: boolean;
	isLocked: boolean;
	isPlaying: boolean;
}

export interface LobbyState {
	rooms: LobbyRoom[];
	stats: { totalOnline: number; activeRooms: number };
}

export interface ChatMessage {
	id: string;
	channel: Channel;
	senderId: string;
	senderName: string;
	text: string;
	at: number;
	replyTo?: { id: string; senderName: string; text: string };
	reactions: Record<string, string[]>;
}

export const REACTIONS = ['👍', '❤️', '😆', '😮', '🐺'];

export interface User {
	id: string;
	name: string;
	avatar: string | null;
	nameChangeAvailableAt: number;
}

export type ErrorCode =
	| 'UNAUTHORIZED' | 'BAD_REQUEST' | 'RATE_LIMITED' | 'ROOM_NOT_FOUND' | 'ROOM_FULL' | 'ROOM_LOCKED' | 'ALREADY_IN_ROOM'
	| 'GAME_ALREADY_STARTED' | 'NOT_YOUR_TURN' | 'INVALID_TARGET' | 'NOT_HOST' | 'NOT_ENOUGH_PLAYERS'
	| 'JOIN_REQUEST_SENT' | 'FORBIDDEN' | 'INTERNAL';

export type Ack<T = unknown> = { ok: true; data: T } | { ok: false; error: { code: ErrorCode; message: string } };

export const isValidName = (name: string) => {
	const n = [...name.trim()].length;
	return n >= 2 && n <= 12;
};

/** Mỗi hành động nhận mục tiêu theo tên trường riêng của giao thức. */
export function targetPayload(type: Action, targets: string[]): ActionPayload {
	if (type === 'pied-piper:enchant') return { targetIds: targets };
	if (type === 'fortune:compare' || type === 'cupid:link') return { targetIdA: targets[0], targetIdB: targets[1] };
	return targets.length ? { targetId: targets[0] } : {};
}
