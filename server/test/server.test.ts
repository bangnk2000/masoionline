import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { get } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { io, type Socket } from 'socket.io-client';
import { PACK_ROLES, type RoleConfig } from '../../shared/roles.ts';
import { targetPayload, type Ack, type ChatMessage, type GameState, type RoomInfo, type User } from '../../shared/types.ts';
import { startServer, type App } from '../app.ts';

const dir = mkdtempSync(join(tmpdir(), 'masoi-'));
writeFileSync(join(dir, 'index.html'), '<title>spa</title>');
const options = { port: 0, dbPath: join(dir, 'test.db'), staticDir: dir, adminPassword: 'mat-khau', secureCookie: false, botsAllowed: true, timeScale: 0.02, graceMs: 150, abandonMs: 400 };
let app: App;
before(async () => void (app = await startServer(options)));
after(async () => {
	for (const s of sockets) s.disconnect();
	await app.close();
	rmSync(dir, { recursive: true });
});

const base = () => `http://localhost:${app.port}`;
const sockets: Socket[] = [];

async function http(path: string, { body, cookie = '' }: { body?: unknown; cookie?: string } = {}) {
	const res = await fetch(`${base()}/api/${path}`, {
		headers: { cookie, ...(body !== undefined && { 'Content-Type': 'application/json' }) },
		...(body !== undefined && { method: 'POST', body: JSON.stringify(body) })
	});
	return { status: res.status, cookie: res.headers.get('set-cookie')?.split(';')[0] ?? '', json: (await res.json()) as any };
}

async function until(check: () => unknown, what: string, ms = 8000) {
	const end = Date.now() + ms;
	while (!check()) {
		if (Date.now() > end) throw new Error(`Hết giờ chờ: ${what}`);
		await new Promise((r) => setTimeout(r, 5));
	}
}

class Client {
	socket!: Socket;
	room: RoomInfo | null = null;
	game: GameState | null = null;
	states: GameState[] = [];
	chat: ChatMessage[] = [];
	events: [string, unknown][] = [];
	user: User;
	cookie: string;
	constructor(user: User, cookie: string) {
		this.user = user;
		this.cookie = cookie;
	}
	async connect() {
		this.socket = io(base(), { extraHeaders: { cookie: this.cookie }, forceNew: true, transports: ['websocket'], reconnection: false });
		sockets.push(this.socket);
		this.socket.on('room:updated', (r) => (this.room = r));
		this.socket.on('game:state', (g) => {
			this.game = g;
			if (g) this.states.push(g);
		});
		this.socket.on('chat:message', (m) => this.chat.push(m));
		for (const e of ['room:disbanded', 'room:sessionMoved', 'room:joinRequestResponded', 'chat:history']) this.socket.on(e, (d) => this.events.push([e, d]));
		await new Promise<void>((resolve, reject) => {
			this.socket.once('connect', resolve);
			this.socket.once('connect_error', reject);
		});
		return this;
	}
	raw = (event: string, payload: unknown = {}): Promise<Ack<any>> => this.socket.timeout(3000).emitWithAck(event, payload);
	async send(event: string, payload: unknown = {}) {
		const ack = await this.raw(event, payload);
		if (!ack.ok) throw new Error(`${event}: ${ack.error.code} ${ack.error.message}`);
		return ack.data;
	}
	async rejected(code: string, event: string, payload: unknown = {}) {
		const ack = await this.raw(event, payload);
		assert.equal(ack.ok ? 'OK' : ack.error.code, code, event);
	}
	/** Đánh ngẫu nhiên theo đúng các lựa chọn server đưa ra. */
	autoplay() {
		this.socket.on('game:state', async (g: GameState | null) => {
			const o = g?.options.filter((x) => x.enabled === undefined && x.type !== 'day:timer-skip')[0];
			if (!g || !o) return;
			const targets = [...(o.targets ?? [])].sort(() => Math.random() - 0.5).slice(0, o.max);
			await this.raw(`action:${o.type}`, { role: o.roles?.[0], ...targetPayload(o.type, targets) }).catch(() => {});
		});
	}
}
let serial = 0;
async function player() {
	const { json, cookie } = await http('session', { body: { name: `Người ${++serial}` } });
	assert.ok(json.ok, json.error);
	return new Client(json.data, cookie).connect();
}
const settings = (roleConfig: RoleConfig, extra = {}) => ({ name: 'Thử', dayDiscussionSeconds: 15, roleConfig, ...extra });

async function table(n: number, roleConfig: RoleConfig, extra = {}) {
	const players = await Promise.all(Array.from({ length: n }, player));
	const { roomId } = await players[0].send('room:create', { settings: settings(roleConfig, extra) });
	for (const p of players.slice(1)) {
		await p.send('room:join', { roomId });
		await p.send('room:ready');
	}
	return { players, host: players[0], roomId };
}

test('trang tĩnh, health và request hỏng', async () => {
	assert.match(await (await fetch(`${base()}/room/ABCDE`)).text(), /spa/);
	assert.equal((await http('health')).json.data.ok, true);
	assert.equal((await http('khong-co')).status, 404);
	const status = await new Promise((resolve) => get({ port: app.port, path: '//' }, (res) => resolve(res.resume().statusCode)));
	assert.equal(status, 400);
	const res = await fetch(`${base()}/api/session`, { method: 'POST', body: '{"name":"Form"}' });
	assert.equal(res.status, 415);
	assert.equal((await http('health')).status, 200);
});

test('từ chối socket không có phiên hoặc từ trang khác', async () => {
	await assert.rejects(new Client({} as User, 'ms_session=sai').connect(), /Unauthorized/);
	const p = await player();
	const evil = io(base(), { extraHeaders: { cookie: p.cookie, origin: 'http://evil.example' }, transports: ['websocket'], reconnection: false, forceNew: true });
	await new Promise<void>((resolve, reject) => {
		evil.once('connect_error', () => resolve());
		evil.once('connect', () => reject(new Error('đã kết nối được')));
	});
	evil.disconnect();
});

test('hồ sơ: ảnh đại diện và giới hạn đổi tên', async () => {
	const p = await player();
	const image = `data:image/png;base64,${Buffer.from('anh').toString('base64')}`;
	const { json } = await http('profile', { cookie: p.cookie, body: { image, name: 'Tên Mới' } });
	assert.equal(json.data.name, 'Tên Mới');
	assert.equal(await (await fetch(base() + json.data.avatar)).text(), 'anh');
	assert.equal((await http('profile', { cookie: p.cookie, body: { name: 'Lần Hai' } })).status, 429);
	assert.equal((await http('profile', { cookie: p.cookie, body: { image: 'data:text/html;base64,AAAA' } })).status, 400);
	assert.equal((await http('profile', { body: { name: 'Khách' } })).status, 401);
});

test('duyệt người, khóa phòng, mời ra, quyền chủ phòng', async () => {
	const [host, a, b] = await Promise.all([player(), player(), player()]);
	const { roomId } = await host.send('room:create', { settings: settings({ WEREWOLF: 1, VILLAGER: 3 }, { requiresApproval: true }) });
	await a.rejected('JOIN_REQUEST_SENT', 'room:join', { roomId });
	await b.rejected('JOIN_REQUEST_SENT', 'room:join', { roomId });
	await until(() => host.room?.joinRequests.length === 2, 'hai yêu cầu');
	await host.send('room:respondJoinRequest', { candidateId: a.user.id, approve: true });
	await host.send('room:respondJoinRequest', { candidateId: b.user.id, approve: false });
	await until(() => a.room?.players.length === 2 && b.events.some(([e]) => e === 'room:joinRequestResponded'), 'phản hồi');
	assert.equal((b.events.find(([e]) => e === 'room:joinRequestResponded')![1] as { approved: boolean }).approved, false);
	assert.deepEqual(a.room!.joinRequests, []);

	for (const e of ['room:start', 'room:toggleLock', 'room:addBot', 'room:kick']) await a.rejected('NOT_HOST', e);
	await host.send('room:toggleLock');
	await b.rejected('ROOM_LOCKED', 'room:join', { roomId });
	await host.rejected('NOT_ENOUGH_PLAYERS', 'room:start');
	await host.rejected('BAD_REQUEST', 'room:updateSettings', { settings: settings({ KHONG_CO: 3 } as RoleConfig) });
	await host.send('room:kick', { playerId: a.user.id });
	await until(() => a.events.some(([e]) => e === 'room:disbanded'), 'bị mời ra');
	await a.rejected('ROOM_NOT_FOUND', 'room:ready');
});

test('chủ phòng mất kết nối lâu thì chuyển quyền, phòng trống thì đóng', async () => {
	const { players: [host, a], roomId } = await table(2, { WEREWOLF: 1, VILLAGER: 3 });
	host.socket.disconnect();
	await until(() => a.room?.players.length === 1 && a.room.players[0].isHost, 'chuyển quyền');
	a.socket.disconnect();
	const b = await player();
	await new Promise((r) => setTimeout(r, 300));
	await b.rejected('ROOM_NOT_FOUND', 'room:join', { roomId });
});

test('mở tab thứ hai thì tab cũ nhường chỗ', async () => {
	const { host, roomId } = await table(2, { WEREWOLF: 1, VILLAGER: 3 });
	const second = await new Client(host.user, host.cookie).connect();
	await second.send('room:join', { roomId });
	await until(() => host.events.some(([e]) => e === 'room:sessionMoved'), 'sessionMoved');
	host.socket.disconnect();
	await new Promise((r) => setTimeout(r, 250));
	assert.equal(second.room!.players.length, 2);
});

test('ván trọn vẹn qua socket: kênh chat, kết nối lại, lưu kết quả', { timeout: 40_000 }, async () => {
	const { players, host, roomId } = await table(6, { WEREWOLF: 2, SEER: 1, WITCH: 1, VILLAGER: 2 });
	await host.send('room:start');
	await until(() => players.every((p) => p.game), 'state đầu tiên');
	const wolves = players.filter((p) => PACK_ROLES.includes(p.game!.selfRole));
	const others = players.filter((p) => !wolves.includes(p));
	assert.equal(wolves.length, 2);

	await wolves[0].send('chat:send', { channel: 'WOLF', text: 'cắn ai đây' });
	await others[0].rejected('FORBIDDEN', 'chat:send', { channel: 'WOLF', text: 'nghe lén' });
	await others[0].rejected('FORBIDDEN', 'chat:send', { channel: 'DEAD', text: 'giả chết' });
	await others[0].rejected('NOT_YOUR_TURN', 'action:wolf:vote', { targetId: wolves[0].user.id });
	await until(() => wolves[1].chat.length === 1, 'chat sói');
	assert.ok(others.every((p) => p.chat.length === 0));
	const stranger = await player();
	await stranger.rejected('GAME_ALREADY_STARTED', 'room:join', { roomId });

	// Người ngoài bầy vào lại không thấy tin của Sói và vẫn đúng vai cũ.
	const role = others[0].game!.selfRole;
	others[0].socket.disconnect();
	await until(() => host === others[0] || host.game!.players.some((p) => !p.isConnected), 'báo mất kết nối');
	await others[0].connect();
	await others[0].send('room:join', { roomId });
	await until(() => others[0].events.some(([e]) => e === 'chat:history'), 'lịch sử chat');
	assert.deepEqual(others[0].events.filter(([e]) => e === 'chat:history').at(-1)![1], []);
	assert.equal(others[0].game!.selfRole, role);

	for (const p of players) p.autoplay();
	await until(() => players.every((p) => p.game?.phase === 'GAME_OVER'), 'hết ván', 35_000);
	for (const p of others)
		for (const s of p.states) {
			if (s.phase === 'GAME_OVER') continue;
			const me = s.players.find((x) => x.id === s.selfId)!;
			if (!me.isAlive) continue;
			for (const x of s.players) assert.ok(!x.role || !x.isAlive || x.id === s.selfId, `${s.selfRole} thấy vai trò của người còn sống ở ${s.phase}`);
			assert.ok(!s.privateInfo.wolf && !s.privateInfo.allies.length);
		}

	assert.equal(players[0].game!.gameOver!.ranked, true);
	const board = (await http('leaderboard')).json.data as { id: string }[];
	assert.ok(players.every((p) => board.some((r) => r.id === p.user.id)));
	assert.equal((await http(`players/${host.user.id}`)).json.data.recent.length, 1);

	await host.send('room:playAgain');
	await until(() => host.game === null, 'về phòng chờ');
	assert.equal(host.room!.players.length, 6);
});

test('một người chơi với bot', { timeout: 20_000 }, async () => {
	const { host } = await table(1, { WEREWOLF: 1, SEER: 1, VILLAGER: 3 });
	for (let i = 0; i < 4; i++) await host.send('room:addBot');
	await host.rejected('ROOM_FULL', 'room:addBot');
	await host.send('room:start');
	await host.rejected('ALREADY_IN_ROOM', 'room:create', { settings: settings({ WEREWOLF: 1, VILLAGER: 3 }) });
	host.autoplay();
	await until(() => host.game?.phase === 'GAME_OVER', 'hết ván', 18_000);
	assert.equal(host.game!.gameOver!.ranked, false);
	assert.equal((await http(`players/${host.user.id}`)).status, 404);
	await host.send('room:leave');
	await host.send('room:create', { settings: settings({ WEREWOLF: 1, VILLAGER: 3 }) });
});

test('rời ván giữa chừng: bot chơi thay, người rời bị tính thua', { timeout: 20_000 }, async () => {
	const { players: [host, quitter] } = await table(2, { WEREWOLF: 1, SEER: 1, VILLAGER: 3 });
	for (let i = 0; i < 3; i++) await host.send('room:addBot');
	await host.send('room:start');
	await until(() => quitter.game, 'state đầu tiên');
	await quitter.send('room:leave');
	assert.equal(host.game!.phase !== 'GAME_OVER', true);
	host.autoplay();
	await until(() => host.game?.phase === 'GAME_OVER', 'hết ván', 18_000);
	assert.ok(!host.game!.gameOver!.winnerIds.includes(quitter.user.id));
	assert.ok(!host.room!.players.some((p) => p.id === quitter.user.id));
	await quitter.send('room:create', { settings: settings({ WEREWOLF: 1, VILLAGER: 3 }) });
});

test('người đang tới lượt rời ván thì bot đi thay ngay, không chờ hết giờ', async () => {
	const slow = await startServer({ ...options, dbPath: ':memory:', timeScale: 0.2 });
	const fast = app;
	app = slow;
	try {
		const { players, host } = await table(4, { WEREWOLF: 1, VILLAGER: 3 });
		await host.send('room:start');
		await until(() => players.every((p) => p.game), 'state đầu tiên');
		for (const p of players.slice(0, 3)) await p.send('action:role:confirm');
		assert.equal(host.game!.phase, 'ROLE_ASSIGN');
		const left = host.game!.remainingMs!;
		assert.ok(left > 3000, String(left));
		await players[3].send('room:leave');
		await until(() => host.game!.phase !== 'ROLE_ASSIGN', 'qua phase', 1500);
	} finally {
		app = fast;
		for (const s of sockets) if ((s.io as unknown as { uri: string }).uri.endsWith(String(slow.port))) s.disconnect();
		await slow.close();
	}
});

test('chặn gửi quá nhanh', async () => {
	const p = await player();
	const acks = await Promise.all(Array.from({ length: 40 }, () => p.raw('lobby:subscribe')));
	assert.ok(acks.some((a) => !a.ok && a.error.code === 'RATE_LIMITED'));
});

test('quản trị: đăng nhập, xem, giải tán', async () => {
	assert.equal((await http('admin/overview')).status, 401);
	assert.equal((await http('admin/login', { body: { password: 'sai' } })).status, 401);
	const { cookie } = await http('admin/login', { body: { password: 'mat-khau' } });
	const { host, roomId } = await table(1, { WEREWOLF: 1, VILLAGER: 3 });
	const { json } = await http('admin/overview', { cookie });
	assert.ok(json.data.rooms.some((r: { roomId: string }) => r.roomId === roomId));
	assert.equal((await http(`admin/rooms/${roomId}/disband`, { body: { reason: 'x' } })).status, 401);
	assert.equal((await http(`admin/rooms/${roomId}/disband`, { cookie, body: { reason: 'Bảo trì' } })).status, 200);
	await until(() => host.events.some(([e, d]) => e === 'room:disbanded' && d === 'Bảo trì'), 'giải tán');
	const games = (await http('admin/games', { cookie })).json.data;
	assert.ok(games.total >= 2);
	assert.ok((await http(`admin/games/${games.items[0].id}`, { cookie })).json.data.log.length);
	assert.ok((await http(`admin/users?q=${encodeURIComponent('Người')}`, { cookie })).json.data.total > 0);
	await http('admin/logout', { cookie, body: {} });
	assert.equal((await http('admin/overview', { cookie })).status, 401);
});

test('dữ liệu còn nguyên sau khi khởi động lại', async () => {
	const p = await player();
	const before = (await http('leaderboard')).json.data;
	for (const s of sockets) s.disconnect();
	await app.close();
	app = await startServer(options);
	assert.equal((await http('me', { cookie: p.cookie })).json.data.id, p.user.id);
	assert.deepEqual((await http('leaderboard')).json.data, before);
	assert.ok(before.length);
});
