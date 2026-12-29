import { goto } from '$app/navigation';
import { targetPayload, type Ack, type Action, type ActionPayload, type ChatMessage, type ErrorCode, type GameState, type LobbyState, type RoomInfo, type User } from '$shared/types';
import { io } from 'socket.io-client';
import { api } from './api';

export const app = $state({
	user: null as User | null,
	loaded: false,
	offline: false,
	lobby: null as LobbyState | null,
	room: null as RoomInfo | null,
	game: null as GameState | null,
	/** Mốc `performance.now()` khi phase hết giờ. */
	deadline: null as number | null,
	chat: [] as ChatMessage[],
	/** Trạng thái vào phòng đang mở. */
	entry: null as { roomId: string; status: 'joining' | 'pending' | 'failed'; message?: string } | null,
	toast: ''
});

export class ActionError extends Error {
	code: ErrorCode | 'TIMEOUT';
	constructor(code: ErrorCode | 'TIMEOUT', message: string) {
		super(message);
		this.code = code;
	}
}

const socket = io({ autoConnect: false, reconnectionDelayMax: 5000 });
/** Phòng mà trang hiện tại muốn ở, dùng để vào lại sau khi mất kết nối. */
let wanted: string | null = null;
let inLobby = false;
let toastTimer: ReturnType<typeof setTimeout>;

export function toast(text: string) {
	app.toast = text;
	clearTimeout(toastTimer);
	toastTimer = setTimeout(() => (app.toast = ''), 3500);
}

export async function send<T = unknown>(event: string, payload: unknown = {}): Promise<T> {
	let ack: Ack<T>;
	try {
		ack = await socket.timeout(5000).emitWithAck(event, payload);
	} catch {
		throw new ActionError('TIMEOUT', 'Máy chủ không phản hồi. Hãy thử lại.');
	}
	if (!ack.ok) throw new ActionError(ack.error.code, ack.error.message);
	return ack.data;
}

/** Như `send`, nhưng báo lỗi bằng thông báo nổi. Trả về false nếu thất bại. */
export async function attempt(event: string, payload: unknown = {}): Promise<boolean> {
	try {
		await send(event, payload);
		return true;
	} catch (e) {
		toast((e as Error).message);
		return false;
	}
}

export async function act(type: Action, targets: string[] = [], extra: ActionPayload = {}): Promise<string | null> {
	return (await send<{ message: string | null }>(`action:${type}`, { ...extra, ...targetPayload(type, targets) })).message;
}

function clearRoom() {
	app.room = null;
	app.game = null;
	app.deadline = null;
	app.chat = [];
}

async function join() {
	const roomId = wanted;
	if (!roomId || !socket.connected) return;
	if (app.room?.roomId !== roomId) app.entry = { roomId, status: 'joining' };
	try {
		const room = await send<RoomInfo>('room:join', { roomId });
		if (wanted !== roomId) return;
		app.room = room;
		app.entry = null;
	} catch (e) {
		if (wanted !== roomId) return;
		const { code, message } = e as ActionError;
		clearRoom();
		app.entry = { roomId, status: code === 'JOIN_REQUEST_SENT' ? 'pending' : 'failed', message };
	}
}

export function openRoom(roomId: string) {
	wanted = roomId.toUpperCase();
	void join();
}
/** Rời trang phòng. Người chơi vẫn ở trong phòng trừ khi bấm Thoát. */
export function closeRoom() {
	if (app.entry?.status === 'pending') void attempt('room:cancelJoinRequest', { roomId: app.entry.roomId });
	wanted = null;
	app.entry = null;
	clearRoom();
}
export async function leaveRoom() {
	wanted = null;
	await attempt('room:leave');
	clearRoom();
	await goto('/');
}

async function subscribeLobby() {
	try {
		app.lobby = await send<LobbyState>('lobby:subscribe');
	} catch {
		/* sẽ đăng ký lại ở lần kết nối sau */
	}
}
export function watchLobby() {
	inLobby = true;
	if (socket.connected) void subscribeLobby();
	return () => {
		inLobby = false;
		if (socket.connected) socket.emit('lobby:unsubscribe');
	};
}

export async function loadUser() {
	try {
		app.user = await api<User | null>('me');
		if (app.user) socket.connect();
	} catch (e) {
		toast((e as Error).message);
	}
	app.loaded = true;
}
export async function signIn(name: string) {
	app.user = await api<User>('session', { name });
	socket.connect();
}

socket.on('connect', () => {
	app.offline = false;
	if (inLobby) void subscribeLobby();
	void join();
});
socket.on('disconnect', () => (app.offline = true));
socket.on('connect_error', (e) => {
	if (e.message === 'Unauthorized') {
		app.user = null;
		clearRoom();
	} else app.offline = true;
});
socket.on('lobby:updated', (lobby: LobbyState) => (app.lobby = lobby));
socket.on('room:updated', (room: RoomInfo) => {
	// Sau khi thoát vẫn có thể còn một gói tin đến muộn.
	if (room.roomId === wanted) app.room = room;
});
socket.on('game:state', (game: GameState | null) => {
	if (game && game.roomId !== wanted) return;
	app.game = game;
	app.deadline = game?.remainingMs == null ? null : performance.now() + game.remainingMs;
});
socket.on('chat:history', (chat: ChatMessage[]) => (app.chat = chat));
socket.on('chat:message', (m: ChatMessage) => (app.chat = [...app.chat, m].slice(-200)));
socket.on('chat:reactionUpdated', ({ messageId, reactions }: { messageId: string; reactions: ChatMessage['reactions'] }) => {
	const m = app.chat.find((x) => x.id === messageId);
	if (m) m.reactions = reactions;
});
socket.on('room:joinRequestResponded', (r: { approved: boolean; roomId: string; roomInfo?: RoomInfo; message?: string }) => {
	if (r.roomId !== wanted) return;
	if (r.approved) {
		app.room = r.roomInfo!;
		app.entry = null;
	} else app.entry = { roomId: r.roomId, status: 'failed', message: r.message };
});
const kickedOut = (message: string) => {
	wanted = null;
	clearRoom();
	toast(message);
	void goto('/');
};
socket.on('room:disbanded', kickedOut);
socket.on('room:sessionMoved', () => kickedOut('Phòng đang mở ở một tab khác.'));
