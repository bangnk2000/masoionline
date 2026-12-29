import type { Role, RoleConfig } from '../../shared/roles.ts';
import type { Action, ActionPayload } from '../../shared/types.ts';
import { Game } from '../game.ts';

export function seeded(seed: number) {
	return () => {
		seed = (seed + 0x6d2b79f5) | 0;
		let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
		t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

export const configOf = (roles: Role[]): RoleConfig => {
	const c: RoleConfig = {};
	for (const r of roles) c[r] = (c[r] ?? 0) + 1;
	return c;
};

type Move = [Action, ...string[]] | [Action, ActionPayload];
/** Người chơi tên a, b, c… theo thứ tự bài. */
export class Table {
	clock = 0;
	game: Game;
	constructor(roles: Role[], opts: { sheriff?: boolean; showRole?: boolean; seats?: number; seed?: number } = {}) {
		const seats = opts.seats ?? roles.length;
		this.game = new Game({
			roomId: 'TEST',
			players: Array.from({ length: seats }, (_, i) => ({ id: String.fromCharCode(97 + i), name: String.fromCharCode(65 + i), isBot: false })),
			roleConfig: configOf(roles), fixedRoles: roles, hasSheriff: opts.sheriff ?? false, showRole: opts.showRole ?? true,
			discussionSeconds: 60, random: seeded(opts.seed ?? 1), now: () => this.clock
		});
	}
	act(id: string, [type, ...rest]: Move) {
		const payload = typeof rest[0] === 'object' ? rest[0] : { targetIds: rest as string[] };
		return this.game.act(id, type, payload);
	}
	timeout() {
		this.clock = Math.max(this.clock, this.game.deadline);
		this.game.tick();
	}
	/** Chạy tới khi rời khỏi các phase thỏa `inside`, thực hiện mỗi nước đi khi nó hợp lệ, còn lại để hết giờ. */
	private run(inside: () => boolean, moves: Record<string, Move | Move[]>) {
		const todo = Object.entries(moves).flatMap(([id, m]) => (Array.isArray(m[0]) ? (m as Move[]) : [m as Move]).map((move) => ({ id, move })));
		while (inside()) {
			const i = todo.findIndex(({ id, move }) => this.game.options(id).some((o) => o.type === move[0]));
			if (i >= 0) {
				const [{ id, move }] = todo.splice(i, 1);
				this.act(id, move);
			} else this.timeout();
		}
		if (todo.length) throw new Error(`Nước đi chưa dùng: ${JSON.stringify(todo)} tại ${this.game.phase}`);
	}
	night(moves: Record<string, Move | Move[]> = {}) {
		if (this.game.phase === 'ROLE_ASSIGN') this.timeout();
		this.run(() => this.game.phase.startsWith('NIGHT_'), moves);
	}
	/** Chạy từ sáng tới lúc bắt đầu bỏ phiếu. */
	morning(moves: Record<string, Move | Move[]> = {}) {
		this.run(() => this.game.phase.startsWith('DAY_') && this.game.phase !== 'DAY_VOTE', moves);
	}
	/** Mọi người còn quyền đều bỏ phiếu cho `target`, trừ khi có phiếu riêng; rồi chạy hết ngày. */
	hang(target: string, after: Record<string, Move | Move[]> = {}) {
		if (this.game.phase !== 'DAY_VOTE') this.morning();
		for (const p of this.game.players) {
			if (this.game.phase !== 'DAY_VOTE') break;
			const o = this.game.options(p.id).find((x) => x.type === 'vote');
			if (o) this.act(p.id, o.targets!.includes(target) ? ['vote', target] : ['vote:skip']);
		}
		this.run(() => this.game.phase.startsWith('DAY_'), after);
	}
	noHang() {
		if (this.game.phase !== 'DAY_VOTE') this.morning();
		this.run(() => this.game.phase.startsWith('DAY_'), {});
	}
	alive = (id: string) => this.game.get(id).alive;
	get aliveIds() {
		return this.game.players.filter((p) => p.alive).map((p) => p.id).join('');
	}
	get winner() {
		return this.game.gameOver?.winner;
	}
	get winnerIds() {
		return this.game.gameOver?.winnerIds.join('');
	}
	history = (id: string) => this.game.get(id).history.map((h) => h.text).join('\n');
}
