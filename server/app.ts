import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { existsSync } from 'node:fs';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import sirv from 'sirv';
import { Server } from 'socket.io';
import { isValidName } from '../shared/types.ts';
import { CATEGORIES, openDb, type Category } from './db.ts';
import { GameError } from './game.ts';
import { Rooms, type RoomOptions } from './rooms.ts';

export interface AppOptions extends RoomOptions {
	port: number;
	dbPath: string;
	staticDir: string;
	adminPassword: string | null;
	secureCookie: boolean;
}

class HttpError extends Error {
	status: number;
	constructor(status: number, message: string) {
		super(message);
		this.status = status;
	}
}

const SESSION = 'ms_session';
const ADMIN = 'ms_admin';
const YEAR = 365 * 24 * 3600;
const ADMIN_TTL = 12 * 3600;
const MAX_BODY = 100_000;
const MAX_AVATAR = 60_000;

const cookies = (header = ''): Record<string, string> =>
	Object.fromEntries(header.split(';').map((c) => c.trim().split('=')).filter((c) => c.length === 2));

/** Chặn dò mật khẩu và tạo tài khoản hàng loạt. */
function limiter(max: number, windowMs: number) {
	const hits = new Map<string, number[]>();
	return (key: string) => {
		const now = Date.now();
		if (hits.size > 5000) hits.clear();
		const recent = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
		recent.push(now);
		hits.set(key, recent);
		if (recent.length > max) throw new HttpError(429, 'Bạn thử quá nhiều lần. Hãy chờ một lát.');
	};
}

async function readJson(req: IncomingMessage): Promise<Record<string, unknown>> {
	// Form của trang khác không gửi được kiểu này nếu không qua CORS.
	if (!req.headers['content-type']?.startsWith('application/json')) throw new HttpError(415, 'Yêu cầu phải là JSON.');
	const chunks: Buffer[] = [];
	let size = 0;
	for await (const chunk of req) {
		size += chunk.length;
		if (size > MAX_BODY) throw new HttpError(413, 'Dữ liệu quá lớn.');
		chunks.push(chunk);
	}
	try {
		const body = JSON.parse(Buffer.concat(chunks).toString());
		if (typeof body === 'object' && body && !Array.isArray(body)) return body;
	} catch {
		/* rơi xuống lỗi bên dưới */
	}
	throw new HttpError(400, 'JSON không hợp lệ.');
}

export async function startServer(opts: AppOptions) {
	const db = openDb(opts.dbPath);
	const adminTokens = new Map<string, number>();
	const limitLogin = limiter(5, 60_000);
	// Sau Docker hoặc proxy, cả nhóm bạn có thể chung một địa chỉ IP.
	const limitSignup = limiter(100, 60_000);
	const statics = existsSync(opts.staticDir)
		? sirv(opts.staticDir, {
				single: true,
				gzip: true,
				setHeaders: (res, path) => res.setHeader('Cache-Control', path.startsWith('/_app/immutable/') ? 'public, max-age=31536000, immutable' : 'no-cache')
			})
		: null;

	const setCookie = (res: ServerResponse, name: string, value: string, maxAge: number) =>
		res.appendHeader('Set-Cookie', `${name}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${opts.secureCookie ? '; Secure' : ''}`);

	async function api(req: IncomingMessage, res: ServerResponse, url: URL): Promise<unknown> {
		const route = `${req.method} ${url.pathname}`;
		const jar = cookies(req.headers.cookie);
		const ip = req.socket.remoteAddress ?? '';
		const user = db.userByToken(jar[SESSION]);
		const page = Math.max(1, Math.floor(Number(url.searchParams.get('page'))) || 1);

		switch (route) {
			case 'GET /api/health':
				return { ok: true, uptime: Math.round(process.uptime()), ...db.totals() };
			case 'GET /api/me':
				return user;
			case 'POST /api/session': {
				const { name } = await readJson(req);
				if (typeof name !== 'string' || !isValidName(name)) throw new HttpError(400, 'Tên phải từ 2 đến 12 ký tự.');
				if (user) return user;
				limitSignup(ip);
				const created = db.createUser(name.trim());
				setCookie(res, SESSION, created.token, YEAR);
				return created.user;
			}
			case 'POST /api/profile': {
				if (!user) throw new HttpError(401, 'Bạn chưa đăng nhập.');
				const { name, image } = await readJson(req);
				let avatar: { type: string; data: Buffer } | null = null;
				if (image !== undefined) {
					const m = typeof image === 'string' ? /^data:(image\/(?:webp|jpeg|png));base64,([A-Za-z0-9+/=]+)$/.exec(image) : null;
					if (!m) throw new HttpError(400, 'Ảnh phải là WebP, JPEG hoặc PNG.');
					avatar = { type: m[1], data: Buffer.from(m[2], 'base64') };
					if (avatar.data.length > MAX_AVATAR) throw new HttpError(413, 'Ảnh quá lớn.');
				}
				if (name !== undefined && name !== user.name) {
					if (typeof name !== 'string' || !isValidName(name)) throw new HttpError(400, 'Tên phải từ 2 đến 12 ký tự.');
					if (user.nameChangeAvailableAt > Date.now()) throw new HttpError(429, 'Bạn chỉ được đổi tên 7 ngày một lần.');
					db.rename(user.id, name.trim());
				}
				if (avatar) db.setAvatar(user.id, avatar.type, avatar.data);
				return db.user(user.id);
			}
			case 'GET /api/leaderboard': {
				const category = url.searchParams.get('category') ?? 'rating';
				if (!Object.hasOwn(CATEGORIES, category)) throw new HttpError(400, 'Hạng mục không hợp lệ.');
				return db.leaderboard(category as Category);
			}
			case 'POST /api/admin/login': {
				if (!opts.adminPassword) throw new HttpError(403, 'Chưa đặt ADMIN_PASSWORD nên trang quản trị đang tắt.');
				limitLogin(ip);
				const { password } = await readJson(req);
				const digest = (s: string) => createHash('sha256').update(s).digest();
				if (typeof password !== 'string' || !timingSafeEqual(digest(password), digest(opts.adminPassword))) throw new HttpError(401, 'Sai mật khẩu.');
				const token = randomBytes(32).toString('base64url');
				adminTokens.set(token, Date.now() + ADMIN_TTL * 1000);
				setCookie(res, ADMIN, token, ADMIN_TTL);
				return { ok: true };
			}
		}

		const [, section, id, action] = url.pathname.split('/').slice(1);
		if (req.method === 'GET' && section === 'players' && id) {
			const player = db.player(id);
			if (!player) throw new HttpError(404, 'Người chơi chưa có ván xếp hạng nào.');
			return player;
		}
		if (section === 'admin') {
			if ((adminTokens.get(jar[ADMIN] ?? '') ?? 0) < Date.now()) throw new HttpError(401, 'Bạn chưa đăng nhập quản trị.');
			if (req.method === 'POST' && id === 'logout') {
				adminTokens.delete(jar[ADMIN]);
				setCookie(res, ADMIN, '', 0);
				return { ok: true };
			}
			const itemId = action;
			const verb = url.pathname.split('/')[5];
			if (req.method === 'POST' && id === 'rooms' && itemId && verb === 'disband') {
				const { reason } = await readJson(req);
				rooms.disbandById(itemId, (typeof reason === 'string' && reason.trim().slice(0, 200)) || 'Quản trị viên đã giải tán phòng.');
				return { ok: true };
			}
			if (req.method === 'GET') {
				if (id === 'overview')
					return { ...db.totals(), rooms: rooms.adminList(), uptime: Math.round(process.uptime()), node: process.version, memoryMb: Math.round(process.memoryUsage().rss / 1e6) };
				if (id === 'games' && itemId) {
					const game = db.game(itemId);
					if (!game) throw new HttpError(404, 'Không tìm thấy ván đấu.');
					return game;
				}
				if (id === 'games') return db.games(page);
				if (id === 'users') return db.users(page, url.searchParams.get('q')?.slice(0, 40) ?? '');
			}
		}
		throw new HttpError(404, 'Không tìm thấy.');
	}

	const http = createServer(async (req, res) => {
		res.setHeader('X-Content-Type-Options', 'nosniff');
		res.setHeader('X-Frame-Options', 'DENY');
		res.setHeader('Referrer-Policy', 'same-origin');
		const url = URL.parse(req.url ?? '/', 'http://localhost');
		if (!url) return void res.writeHead(400).end();
		const avatar = /^\/api\/avatar\/([\w-]+)$/.exec(url.pathname);
		if (avatar && req.method === 'GET') {
			const row = db.avatar(avatar[1]);
			if (!row?.avatar) return void res.writeHead(404).end();
			return void res.writeHead(200, { 'Content-Type': row.avatar_type, 'Cache-Control': 'public, max-age=31536000, immutable' }).end(row.avatar);
		}
		if (!url.pathname.startsWith('/api/')) {
			if (statics) return statics(req, res, () => void res.writeHead(404).end());
			return void res.writeHead(404).end('Chưa build giao diện. Hãy chạy: npm run build');
		}
		res.setHeader('Content-Type', 'application/json; charset=utf-8');
		res.setHeader('Cache-Control', 'no-store');
		try {
			const data = await api(req, res, url);
			res.end(JSON.stringify({ ok: true, data }));
		} catch (e) {
			const status = e instanceof HttpError ? e.status : e instanceof GameError ? 404 : 500;
			if (status === 500) console.error(`[${req.method} ${url.pathname}]`, e);
			res.statusCode = status;
			res.end(JSON.stringify({ ok: false, error: status === 500 ? 'Máy chủ gặp lỗi.' : (e as Error).message }));
		}
	});

	const io = new Server(http, {
		maxHttpBufferSize: 64_000,
		// WebSocket không bị CORS chặn, nên phải tự đối chiếu Origin với Host.
		allowRequest: (req, done) => {
			const { origin, host } = req.headers;
			let same = !origin;
			try {
				same ||= new URL(origin!).host === host;
			} catch {
				/* Origin hỏng: từ chối */
			}
			done(null, same);
		}
	});
	io.use((socket, next) => {
		const user = db.userByToken(cookies(socket.handshake.headers.cookie)[SESSION]);
		if (!user) return next(new Error('Unauthorized'));
		socket.data.user = user;
		next();
	});
	const rooms = new Rooms(io, db, opts);

	await new Promise<void>((resolve, reject) => {
		http.once('error', reject);
		http.listen(opts.port, resolve);
	});
	return {
		port: (http.address() as AddressInfo).port,
		async close() {
			rooms.close();
			await io.close();
			db.close();
		}
	};
}
export type App = Awaited<ReturnType<typeof startServer>>;
