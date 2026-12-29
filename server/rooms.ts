import { randomInt, randomUUID } from 'node:crypto';
import type { Server, Socket } from 'socket.io';
import { ALL_ROLES, playersNeeded, validateRoleConfig, type Role, type RoleConfig } from '../shared/roles.ts';
import {
	ACTIONS, REACTIONS, type Ack, type Action, type ActionPayload, type Channel, type ChatMessage, type GameState,
	type LobbyState, type RoomInfo, type RoomSettings, type User
} from '../shared/types.ts';
import { botMove } from './bot.ts';
import type { Db } from './db.ts';
import { Game, GameError } from './game.ts';

export interface RoomOptions {
	botsAllowed: boolean;
	timeScale: number;
	/** Thời gian chờ trước khi bỏ người mất kết nối khỏi phòng chờ. */
	graceMs?: number;
	/** Thời gian giữ ván khi không còn người thật nào kết nối. */
	abandonMs?: number;
}

interface Member {
	id: string;
	name: string;
	avatar: string | null;
	isBot: boolean;
	ready: boolean;
	socket: Socket | null;
	graceTimer?: NodeJS.Timeout;
	/** Còn đang xem kết quả ván trước. */
	inGame: boolean;
	lastSent: string;
}

interface Room {
	id: string;
	hostId: string;
	settings: RoomSettings;
	locked: boolean;
	members: Member[];
	requests: Map<string, { user: User; socket: Socket }>;
	game: Game | null;
	chat: ChatMessage[];
	timer?: NodeJS.Timeout;
	botTimer?: NodeJS.Timeout;
	abandonTimer?: NodeJS.Timeout;
}

const BOT_NAMES = ['An', 'Bình', 'Chi', 'Dũng', 'Em', 'Phúc', 'Giang', 'Hà', 'Khoa', 'Lan', 'Minh', 'Nga', 'Oanh', 'Phong', 'Quân', 'Sơn', 'Thảo', 'Uyên', 'Vy', 'Yến'];
const CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const CHAT_LIMIT = 100;
const CHAT_LENGTH = 300;

const fail = (code: ConstructorParameters<typeof GameError>[0], message: string) => new GameError(code, message);
const isObject = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);

function parseSettings(input: unknown): RoomSettings {
	if (!isObject(input) || !isObject(input.roleConfig)) throw fail('BAD_REQUEST', 'Cài đặt phòng không hợp lệ.');
	const roleConfig: RoleConfig = {};
	for (const [role, n] of Object.entries(input.roleConfig)) {
		if (!ALL_ROLES.includes(role as Role) || role === 'SHERIFF' || !Number.isInteger(n) || (n as number) < 0 || (n as number) > 20)
			throw fail('BAD_REQUEST', 'Bộ bài không hợp lệ.');
		if (n) roleConfig[role as Role] = n as number;
	}
	const error = validateRoleConfig(roleConfig);
	if (error) throw fail('BAD_REQUEST', error);
	return {
		name: (typeof input.name === 'string' && input.name.trim().slice(0, 24)) || 'Làng Mới',
		requiresApproval: input.requiresApproval === true,
		hasSheriff: input.hasSheriff === true,
		showRoleAfterAction: input.showRoleAfterAction !== false,
		viewMode: input.viewMode === 'card' ? 'card' : 'ellipse',
		dayDiscussionSeconds: Math.min(600, Math.max(15, Math.round(Number(input.dayDiscussionSeconds)) || 90)),
		roleConfig
	};
}

/** Đưa mọi dạng payload `action:*` về kiểu chuẩn, bỏ phần không hợp lệ. */
function parsePayload(input: unknown): ActionPayload {
	if (!isObject(input)) return {};
	const str = (x: unknown) => (typeof x === 'string' ? x : undefined);
	return {
		targetId: str(input.targetId),
		targetIdA: str(input.targetIdA),
		targetIdB: str(input.targetIdB),
		targetIds: Array.isArray(input.targetIds) ? input.targetIds.filter((t): t is string => typeof t === 'string').slice(0, 5) : undefined,
		role: ALL_ROLES.find((r) => r === input.role),
		enabled: typeof input.enabled === 'boolean' ? input.enabled : undefined
	};
}

export class Rooms {
	private rooms = new Map<string, Room>();
	private online = new Map<string, Set<Socket>>();
	private lobbyTimer?: NodeJS.Timeout;
	private readonly io: Server;
	private readonly db: Db;
	private readonly opts: RoomOptions;

	constructor(io: Server, db: Db, opts: RoomOptions) {
		this.io = io;
		this.db = db;
		this.opts = opts;
		io.on('connection', (socket) => this.connect(socket));
	}

	close() {
		clearTimeout(this.lobbyTimer);
		for (const room of this.rooms.values()) this.clearTimers(room);
	}

	// ───────────── Kết nối ─────────────

	private connect(socket: Socket) {
		const user: User = socket.data.user;
		const sockets = this.online.get(user.id) ?? new Set();
		this.online.set(user.id, sockets.add(socket));
		this.db.seen(user.id);

		let tokens = 20;
		const refill = setInterval(() => (tokens = Math.min(20, tokens + 10)), 1000);

		const on = <T>(event: string, handler: (payload: unknown) => T) =>
			socket.on(event, (...args: unknown[]) => {
				const ack = args.at(-1);
				const reply = (r: Ack) => typeof ack === 'function' && ack(r);
				if (--tokens < 0) return reply({ ok: false, error: { code: 'RATE_LIMITED', message: 'Bạn thao tác quá nhanh.' } });
				try {
					reply({ ok: true, data: handler(typeof args[0] === 'function' ? undefined : args[0]) ?? null });
				} catch (e) {
					if (!(e instanceof GameError)) console.error(`[${event}]`, e);
					reply({ ok: false, error: e instanceof GameError ? { code: e.code, message: e.message } : { code: 'INTERNAL', message: 'Máy chủ gặp lỗi.' } });
				}
			});
		const field = (p: unknown, key: string) => (isObject(p) && typeof p[key] === 'string' ? (p[key] as string) : '');

		on('lobby:subscribe', () => {
			socket.join('lobby');
			return this.lobby();
		});
		on('lobby:unsubscribe', () => void socket.leave('lobby'));
		on('room:create', (p) => this.create(socket, user, isObject(p) ? p.settings : null));
		on('room:join', (p) => this.join(socket, user, field(p, 'roomId')));
		on('room:rejoin', (p) => this.rejoin(socket, user, field(p, 'roomId')));
		on('room:cancelJoinRequest', (p) => this.cancelRequest(user.id, field(p, 'roomId')));
		on('room:leave', () => this.leave(user.id));
		on('room:updateSettings', (p) => this.updateSettings(user.id, isObject(p) ? p.settings : null));
		on('room:toggleLock', () => this.toggleLock(user.id));
		on('room:ready', () => this.toggleReady(user.id));
		on('room:start', () => this.start(user.id));
		on('room:playAgain', () => this.playAgain(user.id));
		on('room:addBot', () => this.addBot(user.id));
		on('room:kick', (p) => this.kick(user.id, field(p, 'playerId')));
		on('room:respondJoinRequest', (p) => this.respond(user.id, [field(p, 'candidateId')], isObject(p) && p.approve === true));
		on('room:respondAllJoinRequests', (p) => this.respond(user.id, null, isObject(p) && p.approve === true));
		on('chat:send', (p) => this.chat(user.id, p));
		on('chat:react', (p) => this.react(user.id, field(p, 'messageId'), field(p, 'emoji')));
		for (const action of ACTIONS) on(`action:${action}`, (p) => this.act(user.id, action, parsePayload(p)));

		socket.on('disconnect', () => {
			clearInterval(refill);
			sockets.delete(socket);
			if (!sockets.size) this.online.delete(user.id);
			for (const room of this.rooms.values()) if (room.requests.get(user.id)?.socket === socket) this.cancelRequest(user.id, room.id);
			const room = this.roomOf(user.id);
			const member = room?.members.find((m) => m.id === user.id);
			if (room && member?.socket === socket) this.detach(room, member);
			this.lobbyChanged();
		});
		this.lobbyChanged();
	}

	private detach(room: Room, member: Member) {
		member.socket = null;
		if (!room.game || room.game.phase === 'GAME_OVER')
			member.graceTimer = setTimeout(() => this.remove(room, member.id), this.opts.graceMs ?? 30_000);
		if (!room.members.some((m) => m.socket)) {
			clearTimeout(room.abandonTimer);
			room.abandonTimer = setTimeout(() => this.disband(room, 'Phòng đã đóng vì không còn ai.'), this.opts.abandonMs ?? 300_000);
		}
		this.sync(room);
	}

	private attach(room: Room, member: Member, socket: Socket) {
		if (member.socket && member.socket !== socket) {
			member.socket.emit('room:sessionMoved');
			member.socket.leave(room.id);
		}
		clearTimeout(member.graceTimer);
		clearTimeout(room.abandonTimer);
		member.socket = socket;
		member.lastSent = '';
		socket.join(room.id);
		socket.emit('chat:history', room.chat.filter((m) => this.canRead(room, member.id, m)));
	}

	// ───────────── Phòng ─────────────

	private roomOf(userId: string) {
		for (const room of this.rooms.values()) if (room.members.some((m) => m.id === userId)) return room;
	}
	private mine(userId: string) {
		const room = this.roomOf(userId);
		if (!room) throw fail('ROOM_NOT_FOUND', 'Bạn không ở trong phòng nào.');
		return room;
	}
	private hosted(userId: string) {
		const room = this.mine(userId);
		if (room.hostId !== userId) throw fail('NOT_HOST', 'Chỉ chủ phòng mới làm được điều này.');
		return room;
	}
	private find(roomId: string) {
		const room = this.rooms.get(roomId.toUpperCase());
		if (!room) throw fail('ROOM_NOT_FOUND', 'Phòng không tồn tại hoặc đã đóng.');
		return room;
	}
	private isPlaying = (room: Room) => !!room.game && room.game.phase !== 'GAME_OVER';
	private notPlaying(room: Room) {
		if (this.isPlaying(room)) throw fail('GAME_ALREADY_STARTED', 'Ván đấu đang diễn ra.');
		return room;
	}

	private member = (user: User, socket: Socket | null, isBot = false): Member => ({
		id: user.id, name: user.name, avatar: user.avatar, isBot, ready: isBot, socket, inGame: false, lastSent: ''
	});

	/** Rời phòng cũ trước khi vào phòng mới; không cho bỏ ngang ván đang chơi một cách vô tình. */
	private freeUser(userId: string) {
		const room = this.roomOf(userId);
		if (!room) return;
		if (this.isPlaying(room)) throw fail('ALREADY_IN_ROOM', `Bạn đang chơi ở phòng ${room.id}. Hãy rời phòng đó trước.`);
		this.remove(room, userId);
	}

	private create(socket: Socket, user: User, input: unknown) {
		const settings = parseSettings(input);
		this.freeUser(user.id);
		let id: string;
		do id = Array.from({ length: 5 }, () => CODE_CHARS[randomInt(CODE_CHARS.length)]).join('');
		while (this.rooms.has(id));
		const fresh = this.db.user(user.id)!;
		const room: Room = { id, hostId: user.id, settings, locked: false, members: [], requests: new Map(), game: null, chat: [] };
		this.rooms.set(id, room);
		this.addMember(room, fresh, socket);
		return this.info(room, user.id);
	}

	private addMember(room: Room, user: User, socket: Socket | null, isBot = false) {
		const member = this.member(user, socket, isBot);
		if (member.id === room.hostId) member.ready = true;
		room.members.push(member);
		if (socket) this.attach(room, member, socket);
		this.sync(room);
	}

	private join(socket: Socket, user: User, roomId: string) {
		const room = this.find(roomId);
		if (room.members.some((m) => m.id === user.id)) return this.rejoin(socket, user, roomId);
		this.notPlaying(room);
		if (room.locked) throw fail('ROOM_LOCKED', 'Phòng đang khóa.');
		if (room.members.length >= playersNeeded(room.settings.roleConfig)) throw fail('ROOM_FULL', 'Phòng đã đủ người.');
		const fresh = this.db.user(user.id)!;
		if (room.settings.requiresApproval) {
			room.requests.set(user.id, { user: fresh, socket });
			this.sync(room);
			throw fail('JOIN_REQUEST_SENT', 'Đã gửi yêu cầu. Hãy chờ chủ phòng duyệt.');
		}
		this.freeUser(user.id);
		this.addMember(room, fresh, socket);
		return this.info(room, user.id);
	}

	private rejoin(socket: Socket, user: User, roomId: string) {
		const room = this.find(roomId);
		const member = room.members.find((m) => m.id === user.id);
		if (!member) throw fail('ROOM_NOT_FOUND', 'Bạn không còn trong phòng này.');
		this.attach(room, member, socket);
		this.sync(room);
		return this.info(room, user.id);
	}

	private cancelRequest(userId: string, roomId: string) {
		const room = this.rooms.get(roomId.toUpperCase());
		if (room?.requests.delete(userId)) this.sync(room);
	}

	private respond(hostId: string, ids: string[] | null, approve: boolean) {
		const room = this.hosted(hostId);
		let approvedCount = 0;
		let rejectedCount = 0;
		for (const id of ids ?? [...room.requests.keys()]) {
			const request = room.requests.get(id);
			if (!request) continue;
			room.requests.delete(id);
			let message = 'Chủ phòng đã từ chối yêu cầu.';
			if (approve) {
				try {
					this.notPlaying(room);
					if (room.members.length >= playersNeeded(room.settings.roleConfig)) throw fail('ROOM_FULL', 'Phòng đã đủ người.');
					this.freeUser(id);
					this.addMember(room, request.user, request.socket);
					request.socket.emit('room:joinRequestResponded', { approved: true, roomId: room.id, roomInfo: this.info(room, id) });
					approvedCount++;
					continue;
				} catch (e) {
					if (!(e instanceof GameError)) throw e;
					message = e.message;
				}
			}
			rejectedCount++;
			request.socket.emit('room:joinRequestResponded', { approved: false, roomId: room.id, message });
		}
		this.sync(room);
		return { approvedCount, rejectedCount };
	}

	private leave(userId: string) {
		const room = this.roomOf(userId);
		if (room) this.remove(room, userId);
	}

	private remove(room: Room, userId: string) {
		const i = room.members.findIndex((m) => m.id === userId);
		if (i < 0) return;
		const [member] = room.members.splice(i, 1);
		clearTimeout(member.graceTimer);
		member.socket?.leave(room.id);
		const playing = this.isPlaying(room);
		if (playing) room.game!.leave(userId);
		const heirs = room.members.filter((m) => !m.isBot);
		if (!heirs.length) return this.disband(room, 'Phòng đã đóng vì không còn ai.');
		if (room.hostId === userId) {
			const heir = heirs.find((m) => m.socket) ?? heirs[0];
			room.hostId = heir.id;
			heir.ready = true;
		}
		if (!heirs.some((m) => m.socket)) {
			clearTimeout(room.abandonTimer);
			room.abandonTimer = setTimeout(() => this.disband(room, 'Phòng đã đóng vì không còn ai.'), this.opts.abandonMs ?? 300_000);
		}
		// Bot thay thế có thể đang tới lượt nên phải lên lịch lại.
		if (playing) this.advanced(room);
		else this.sync(room);
	}

	private clearTimers(room: Room) {
		clearTimeout(room.timer);
		clearTimeout(room.botTimer);
		clearTimeout(room.abandonTimer);
		for (const m of room.members) clearTimeout(m.graceTimer);
	}

	private disband(room: Room, reason: string) {
		this.clearTimers(room);
		this.rooms.delete(room.id);
		for (const { socket } of room.requests.values()) socket.emit('room:joinRequestResponded', { approved: false, roomId: room.id, message: reason });
		this.io.to(room.id).emit('room:disbanded', reason);
		this.io.in(room.id).socketsLeave(room.id);
		this.lobbyChanged();
	}

	disbandById(roomId: string, reason: string) {
		this.disband(this.find(roomId), reason);
	}

	private updateSettings(userId: string, input: unknown) {
		const room = this.notPlaying(this.hosted(userId));
		const settings = parseSettings(input);
		if (playersNeeded(settings.roleConfig) < room.members.length) throw fail('BAD_REQUEST', `Phòng đang có ${room.members.length} người, bộ bài phải đủ cho họ.`);
		room.settings = settings;
		this.sync(room);
		return this.info(room, userId);
	}
	private toggleLock(userId: string) {
		const room = this.hosted(userId);
		room.locked = !room.locked;
		this.sync(room);
		return this.info(room, userId);
	}
	private toggleReady(userId: string) {
		const room = this.notPlaying(this.mine(userId));
		const m = room.members.find((x) => x.id === userId)!;
		m.inGame = false;
		if (userId !== room.hostId) m.ready = !m.ready;
		this.sync(room);
	}
	private addBot(userId: string) {
		const room = this.notPlaying(this.hosted(userId));
		if (!this.opts.botsAllowed) throw fail('FORBIDDEN', 'Máy chủ này không cho phép bot.');
		if (room.members.length >= playersNeeded(room.settings.roleConfig)) throw fail('ROOM_FULL', 'Phòng đã đủ người.');
		const name = BOT_NAMES.map((n) => `Bot ${n}`).find((n) => !room.members.some((m) => m.name === n))!;
		this.addMember(room, { id: `bot-${randomUUID()}`, name, avatar: null, nameChangeAvailableAt: 0 }, null, true);
	}
	private kick(userId: string, targetId: string) {
		const room = this.notPlaying(this.hosted(userId));
		if (targetId === userId) throw fail('INVALID_TARGET', 'Bạn không thể tự mời mình ra.');
		const target = room.members.find((m) => m.id === targetId);
		if (!target) throw fail('INVALID_TARGET', 'Người này không ở trong phòng.');
		target.socket?.emit('room:disbanded', 'Bạn đã bị mời ra khỏi phòng.');
		this.remove(room, targetId);
	}

	// ───────────── Ván đấu ─────────────

	private start(userId: string) {
		const room = this.notPlaying(this.hosted(userId));
		const need = playersNeeded(room.settings.roleConfig);
		if (room.members.length !== need) throw fail('NOT_ENOUGH_PLAYERS', `Bộ bài này cần đúng ${need} người, phòng đang có ${room.members.length}.`);
		if (room.members.some((m) => !m.ready)) throw fail('NOT_ENOUGH_PLAYERS', 'Vẫn còn người chưa sẵn sàng.');
		if (room.members.some((m) => !m.isBot && !m.socket)) throw fail('NOT_ENOUGH_PLAYERS', 'Có người đang mất kết nối.');
		for (const id of [...room.requests.keys()]) this.respond(userId, [id], false);
		room.chat = [];
		this.io.to(room.id).emit('chat:history', []);
		for (const m of room.members) m.inGame = true;
		room.game = new Game({
			roomId: room.id,
			players: room.members.map(({ id, name, isBot }) => ({ id, name, isBot })),
			roleConfig: room.settings.roleConfig,
			hasSheriff: room.settings.hasSheriff,
			showRole: room.settings.showRoleAfterAction,
			discussionSeconds: room.settings.dayDiscussionSeconds,
			timeScale: this.opts.timeScale
		});
		this.advanced(room);
	}

	private act(userId: string, type: Action, payload: ActionPayload) {
		const room = this.mine(userId);
		if (!room.game) throw fail('NOT_YOUR_TURN', 'Ván đấu chưa bắt đầu.');
		const result = room.game.act(userId, type, payload);
		this.advanced(room);
		return { message: result };
	}

	/** Gọi sau mỗi thay đổi của ván: đặt lại đồng hồ, cho bot đi, gửi state. */
	private advanced(room: Room) {
		const game = room.game!;
		clearTimeout(room.timer);
		clearTimeout(room.botTimer);
		if (game.phase === 'GAME_OVER') this.finished(room);
		else {
			room.timer = setTimeout(() => {
				game.tick();
				this.advanced(room);
			}, Math.max(0, game.deadline - Date.now()) + 5);
			this.scheduleBot(room);
		}
		this.sync(room);
	}

	private scheduleBot(room: Room) {
		const game = room.game!;
		const moves = game.players.filter((p) => p.isBot).flatMap((p) => {
			const move = botMove(game, p.id);
			return move ? [{ id: p.id, move }] : [];
		});
		if (!moves.length) return;
		const { id, move } = moves[Math.floor(Math.random() * moves.length)];
		room.botTimer = setTimeout(() => {
			// Mọi thay đổi khác đều hủy timer này, nên nước đi vẫn còn hợp lệ.
			game.act(id, move.type, move.payload);
			this.advanced(room);
		}, (400 + Math.random() * 1200) * this.opts.timeScale);
	}

	private finished(room: Room) {
		const game = room.game!;
		for (const m of room.members) m.ready = m.isBot || m.id === room.hostId;
		try {
			this.db.saveGame({
				roomId: room.id,
				startedAt: game.startedAt,
				rounds: game.round,
				result: game.gameOver!,
				players: game.players.map((p) => ({ id: p.id, name: p.name, isBot: p.isBot && !p.left, role: p.role, team: p.team, alive: p.alive }))
			});
		} catch (e) {
			console.error('Không lưu được ván đấu:', e);
		}
		for (const m of room.members) if (!m.isBot && !m.socket) m.graceTimer = setTimeout(() => this.remove(room, m.id), this.opts.graceMs ?? 30_000);
	}

	private playAgain(userId: string) {
		const room = this.notPlaying(this.mine(userId));
		room.members.find((m) => m.id === userId)!.inGame = false;
		this.sync(room);
	}

	// ───────────── Gửi state ─────────────

	private info(room: Room, viewerId: string): RoomInfo {
		return {
			roomId: room.id,
			settings: room.settings,
			isLocked: room.locked,
			isPlaying: this.isPlaying(room),
			capacity: playersNeeded(room.settings.roleConfig),
			players: room.members.map((m) => ({
				id: m.id, name: m.name, avatar: m.avatar, isHost: m.id === room.hostId, isReady: m.ready, isBot: m.isBot, isConnected: m.isBot || !!m.socket
			})),
			joinRequests: viewerId === room.hostId ? [...room.requests.values()].map(({ user }) => ({ id: user.id, name: user.name, avatar: user.avatar })) : [],
			botsAllowed: this.opts.botsAllowed
		};
	}

	private sync(room: Room) {
		if (!this.rooms.has(room.id)) return;
		for (const m of room.members) {
			if (!m.socket) continue;
			const game = m.inGame ? this.stateFor(room, m.id) : null;
			const info = this.info(room, m.id);
			// Chỉ gửi khi nội dung đổi. Nếu không, nhịp gửi sẽ cho người đang ngủ biết có người vừa hành động.
			const key = JSON.stringify([info, game && { ...game, remainingMs: 0, deadline: game.remainingMs === null ? 0 : room.game!.deadline }]);
			if (key === m.lastSent) continue;
			m.lastSent = key;
			m.socket.emit('room:updated', info);
			m.socket.emit('game:state', game);
		}
		this.lobbyChanged();
	}

	private stateFor(room: Room, id: string): GameState | null {
		if (!room.game?.players.some((p) => p.id === id)) return null;
		const view = room.game.viewFor(id);
		return {
			...view,
			players: view.players.map((p) => {
				const m = room.members.find((x) => x.id === p.id);
				return { ...p, avatar: m?.avatar ?? null, isConnected: p.isBot || !!m?.socket };
			})
		};
	}

	private lobby(): LobbyState {
		const rooms = [...this.rooms.values()];
		return {
			rooms: rooms.map((r) => ({
				roomId: r.id,
				name: r.settings.name,
				hostName: r.members.find((m) => m.id === r.hostId)?.name ?? '',
				players: r.members.length,
				capacity: playersNeeded(r.settings.roleConfig),
				requiresApproval: r.settings.requiresApproval,
				isLocked: r.locked,
				isPlaying: this.isPlaying(r)
			})),
			stats: { totalOnline: this.online.size, activeRooms: rooms.length }
		};
	}
	private lobbyChanged() {
		this.lobbyTimer ??= setTimeout(() => {
			this.lobbyTimer = undefined;
			this.io.to('lobby').emit('lobby:updated', this.lobby());
		}, 200);
	}

	// ───────────── Chat ─────────────

	private canRead(room: Room, id: string, m: ChatMessage) {
		const g = room.game;
		if (m.channel === 'ALL') return true;
		if (!g?.players.some((p) => p.id === id)) return false;
		if (g.phase === 'GAME_OVER') return true;
		const p = g.get(id);
		if (m.channel === 'DEAD') return !p.alive;
		if (m.channel === 'WOLF') return g.inWolfChat(id);
		return m.senderId === id || p.loverId === m.senderId;
	}
	private canWrite(room: Room, id: string, channel: Channel) {
		const g = room.game;
		if (!this.isPlaying(room) || !g) return channel === 'ALL';
		const p = g.get(id);
		switch (channel) {
			case 'ALL':
				return p.alive && !g.phase.startsWith('NIGHT_') && !g.isSilenced(id);
			case 'WOLF':
				return p.alive && g.inWolfChat(id);
			case 'DEAD':
				return !p.alive;
			case 'CUPID':
				return p.alive && !!p.loverId;
		}
	}
	private deliver(room: Room, message: ChatMessage, event: string, data: unknown) {
		for (const m of room.members) if (m.socket && this.canRead(room, m.id, message)) m.socket.emit(event, data);
	}

	private chat(userId: string, input: unknown) {
		const room = this.mine(userId);
		if (!isObject(input) || typeof input.text !== 'string') throw fail('BAD_REQUEST', 'Tin nhắn không hợp lệ.');
		const text = input.text.trim().slice(0, CHAT_LENGTH);
		const channel = (['ALL', 'WOLF', 'DEAD', 'CUPID'] as const).find((c) => c === (input.channel ?? 'ALL'));
		if (!text || !channel) throw fail('BAD_REQUEST', 'Tin nhắn không hợp lệ.');
		if (!this.canWrite(room, userId, channel)) throw fail('FORBIDDEN', 'Lúc này bạn không thể nhắn ở kênh này.');
		// Lấy nội dung trích dẫn từ server để không ai giả được lời người khác.
		const quoted = typeof input.replyTo === 'string' ? room.chat.find((m) => m.id === input.replyTo && m.channel === channel && this.canRead(room, userId, m)) : undefined;
		const message: ChatMessage = {
			id: randomUUID(), channel, senderId: userId, senderName: room.members.find((m) => m.id === userId)!.name, text, at: Date.now(), reactions: {},
			replyTo: quoted && { id: quoted.id, senderName: quoted.senderName, text: quoted.text.slice(0, 80) }
		};
		room.chat = [...room.chat, message].slice(-CHAT_LIMIT);
		this.deliver(room, message, 'chat:message', message);
	}

	private react(userId: string, messageId: string, emoji: string) {
		const room = this.mine(userId);
		const m = room.chat.find((x) => x.id === messageId);
		if (!m || !REACTIONS.includes(emoji) || !this.canRead(room, userId, m) || !this.canWrite(room, userId, m.channel)) throw fail('BAD_REQUEST', 'Không thể thả cảm xúc.');
		const users = m.reactions[emoji] ?? [];
		const next = users.includes(userId) ? users.filter((u) => u !== userId) : [...users, userId];
		if (next.length) m.reactions[emoji] = next;
		else delete m.reactions[emoji];
		this.deliver(room, m, 'chat:reactionUpdated', { messageId, reactions: m.reactions });
	}

	// ───────────── Admin ─────────────

	adminList() {
		return [...this.rooms.values()].map((r) => ({
			roomId: r.id,
			name: r.settings.name,
			phase: r.game?.phase ?? 'WAITING',
			round: r.game?.round ?? 0,
			capacity: playersNeeded(r.settings.roleConfig),
			players: r.members.map((m) => ({ name: m.name, isBot: m.isBot, isConnected: m.isBot || !!m.socket }))
		}));
	}
}
