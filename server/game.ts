import {
	DISGUISED_ROLES, PACK_ROLES, ROLES, TEAM_NAME, type Role, type RoleConfig, type Team
} from '../shared/roles.ts';
import type {
	Action, ActionOption, ActionPayload, ErrorCode, GameOver, GameState, LogEntry, Phase, VoteResult, Winner
} from '../shared/types.ts';

export class GameError extends Error {
	code: ErrorCode;
	constructor(code: ErrorCode, message: string) {
		super(message);
		this.code = code;
	}
}

type AttackType = 'pack' | 'shadow' | 'white' | 'witch' | 'demon' | 'hunter';
type Cause = AttackType | 'trap' | 'host' | 'lover' | 'bodyguard' | 'hang';

export interface GamePlayer {
	id: string;
	name: string;
	isBot: boolean;
	/** Đã rời phòng: bot chơi thay và không được tính thắng. */
	left: boolean;
	role: Role;
	team: Team;
	alive: boolean;
	lives: number;
	canVote: boolean;
	armor: boolean;
	armorUsed: boolean;
	actingBlacksmith: boolean;
	whitewashed: boolean;
	turnedWolf: boolean;
	becameSeer: boolean;
	loverId: string | null;
	wardId: string | null;
	idolId: string | null;
	lastTargetId: string | null;
	healPotion: boolean;
	poisonPotion: boolean;
	skillUsed: boolean;
	ghostCharges: number;
	enchanted: Set<string>;
	/** Mục tiêu -> vòng cuối cùng còn hiệu lực. */
	marks: Map<string, number>;
	reaperScore: number;
	history: LogEntry[];
	kills: number;
	saves: number;
}

interface Night {
	locked: Set<string>;
	shielded: Set<string>;
	disrupted: Set<string>;
	silenced: Set<string>;
	/** Mục tiêu -> những người đang bảo vệ. */
	guarded: Map<string, string[]>;
	ghosted: Map<string, string[]>;
	/** Bé Đào -> chủ nhà. */
	visits: Map<string, string>;
	bites: { targetId: string; by: string[] }[];
	strikes: { targetId: string; by: string; type: 'shadow' | 'white' | 'witch' }[];
	healedBy: string | null;
	peeking: Set<string>;
	trapped: boolean;
}

interface WolfTurn {
	slot: number;
	slots: number;
	voters: string[];
	penalty: boolean;
	ballots: Map<string, string>[];
	trap: boolean;
	done: boolean;
}

export interface GameOptions {
	roomId: string;
	players: { id: string; name: string; isBot: boolean }[];
	roleConfig: RoleConfig;
	hasSheriff: boolean;
	showRole: boolean;
	discussionSeconds: number;
	random?: () => number;
	now?: () => number;
	/** Nhân mọi thời lượng, dùng khi kiểm thử. */
	timeScale?: number;
	/** Chia bài cố định theo thứ tự người chơi, dùng khi kiểm thử. */
	fixedRoles?: Role[];
}

/** Thứ tự thức dậy: khóa kỹ năng trước, bảo vệ và điều tra, rồi tấn công, cuối cùng là Phù Thủy. */
const NIGHT_ORDER = [
	'NIGHT_THIEF', 'NIGHT_CUPID', 'NIGHT_WILD_GIRL', 'NIGHT_BODYGUARD', 'NIGHT_DEMON_LORD', 'NIGHT_WOLF_WITCH',
	'NIGHT_SILENCER', 'NIGHT_VOTE_DISRUPTOR', 'NIGHT_WHITEWASHER', 'NIGHT_GUARD', 'NIGHT_DOCTOR', 'NIGHT_GHOST',
	'NIGHT_WANDERER', 'NIGHT_SEER', 'NIGHT_FORTUNETELLER', 'NIGHT_DETECTIVE', 'NIGHT_PIED_PIPER', 'NIGHT_GRIM_REAPER',
	'NIGHT_DEMON', 'NIGHT_SHADOW', 'NIGHT_WOLF', 'NIGHT_WHITE_WOLF', 'NIGHT_WITCH'
] as const satisfies Phase[];
type NightPhase = (typeof NIGHT_ORDER)[number];

const PHASE_ROLE: Record<NightPhase, Role> = {
	NIGHT_THIEF: 'THIEF', NIGHT_CUPID: 'CUPID', NIGHT_WILD_GIRL: 'WILD_GIRL', NIGHT_BODYGUARD: 'BODYGUARD',
	NIGHT_DEMON_LORD: 'DEMON_LORD', NIGHT_WOLF_WITCH: 'WOLF_WITCH', NIGHT_SILENCER: 'SILENCER',
	NIGHT_VOTE_DISRUPTOR: 'VOTE_DISRUPTOR', NIGHT_WHITEWASHER: 'WHITEWASHER', NIGHT_GUARD: 'GUARD', NIGHT_DOCTOR: 'DOCTOR',
	NIGHT_GHOST: 'GHOST', NIGHT_WANDERER: 'WANDERER', NIGHT_SEER: 'SEER', NIGHT_FORTUNETELLER: 'FORTUNETELLER',
	NIGHT_DETECTIVE: 'DETECTIVE', NIGHT_PIED_PIPER: 'PIED_PIPER', NIGHT_GRIM_REAPER: 'GRIM_REAPER', NIGHT_DEMON: 'DEMON',
	NIGHT_SHADOW: 'SHADOW_WEREWOLF', NIGHT_WOLF: 'WEREWOLF', NIGHT_WHITE_WOLF: 'WHITE_WEREWOLF', NIGHT_WITCH: 'WITCH'
};
/** Lựa chọn chỉ làm một lần đầu ván: hết giờ thì server chọn giúp. */
const SETUP_PHASES: Phase[] = ['NIGHT_THIEF', 'NIGHT_CUPID', 'NIGHT_WILD_GIRL', 'NIGHT_BODYGUARD'];

const SECONDS: Partial<Record<Phase, number>> = {
	ROLE_ASSIGN: 25, NIGHT_WOLF: 40, DAY_REVEAL: 8, DAY_HUNTER_SHOT: 25, DAY_SHERIFF_TRANSFER: 20,
	DAY_SHERIFF_ELECTION: 40, DAY_CORONER: 20, DAY_VOTE: 45, DAY_RESULT: 8
};
const NIGHT_SECONDS = 25;
const REAPER_GOAL = 3;
const MAX_ROUNDS = 40;
const SOLO_SURVIVORS: Role[] = ['TRAITOR', 'DEMON', 'DEMON_LORD', 'LONE_HUNTER', 'PIED_PIPER', 'GRIM_REAPER'];

export class Game {
	readonly players: GamePlayer[];
	phase: Phase = 'ROLE_ASSIGN';
	round = 0;
	deadline = 0;
	gameOver: GameOver | null = null;
	readonly startedAt: number;

	private readonly opts: GameOptions;
	private readonly random: () => number;
	private readonly now: () => number;
	private extraCards: Role[] = [];
	/** Người còn phải hành động trong phase hiện tại. */
	private pending = new Set<string>();
	/** Người được biết phase đêm thật. */
	private awake = new Set<string>();
	private nightIndex = -1;
	private night: Night = newNight();
	private wolf: WolfTurn | null = null;
	private nextNight = { extraBite: false, penalty: false, locked: new Set<string>() };
	private trapUsed = false;
	private venoms: { targetId: string; by: string; due: number }[] = [];
	private deaths: { id: string; cause: Cause; by: string[]; round: number; night: boolean }[] = [];
	private silencedToday = new Set<string>();
	private disruptedToday = new Set<string>();
	private villageDisabled = false;
	private hunterQueue: string[] = [];
	private afterDeaths: 'day' | 'night' = 'day';
	private electionDone: boolean;
	private coronerDone = false;
	private skips = new Set<string>();
	private ballots = new Map<string, string | null>();
	private outcome: { winner: Winner; reason: string } | null = null;
	private log: LogEntry[] = [];
	private secretLog: LogEntry[] = [];
	private voteResult: VoteResult | null = null;
	sheriffId: string | null = null;

	constructor(opts: GameOptions) {
		this.opts = opts;
		this.random = opts.random ?? Math.random;
		this.now = opts.now ?? Date.now;
		this.startedAt = this.now();
		this.electionDone = !opts.hasSheriff;
		const deck = opts.fixedRoles
			? [...opts.fixedRoles]
			: this.shuffle(Object.entries(opts.roleConfig).flatMap(([r, n]) => Array<Role>(n ?? 0).fill(r as Role)));
		this.players = opts.players.map((p, i) => newPlayer(p, deck[i]));
		// Lá Kẻ Cắp dư không có tác dụng gì, nên đổi thành Dân Làng.
		this.extraCards = deck.slice(opts.players.length).map((r) => (r === 'THIEF' ? 'VILLAGER' : r));
		this.enter('ROLE_ASSIGN', this.players.map((p) => p.id));
	}

	// ───────────── Tiện ích ─────────────

	private shuffle<T>(list: T[]): T[] {
		const a = [...list];
		for (let i = a.length - 1; i > 0; i--) {
			const j = Math.floor(this.random() * (i + 1));
			[a[i], a[j]] = [a[j], a[i]];
		}
		return a;
	}
	private pick = <T>(list: T[]): T => list[Math.floor(this.random() * list.length)];

	get(id: string): GamePlayer {
		const p = this.players.find((x) => x.id === id);
		if (!p) throw new GameError('INVALID_TARGET', 'Không tìm thấy người chơi.');
		return p;
	}
	private name = (id: string) => this.get(id).name;
	private get alive() {
		return this.players.filter((p) => p.alive);
	}
	private aliveIds = (...except: string[]) => this.alive.filter((p) => !except.includes(p.id)).map((p) => p.id);

	/** Thành viên bầy: biết nhau và cùng cắn. */
	isPack = (p: GamePlayer) => PACK_ROLES.includes(p.role) || p.turnedWolf;
	/** Sói Bé biết bầy và được bầy biết, nhưng không cắn. */
	private knowsPack = (p: GamePlayer) => this.isPack(p) || p.role === 'WOLF_CUB';

	private announce(text: string) {
		const entry = { round: this.round, text };
		this.log.push(entry);
		this.secretLog.push(entry);
	}
	private secret(text: string) {
		this.secretLog.push({ round: this.round, text });
	}
	private tell(p: GamePlayer, text: string) {
		p.history.push({ round: this.round, text });
	}

	private enter(phase: Phase, actors: string[], seconds = SECONDS[phase] ?? NIGHT_SECONDS) {
		this.phase = phase;
		this.pending = new Set(actors);
		this.awake = new Set(actors);
		this.deadline = this.now() + seconds * 1000 * (this.opts.timeScale ?? 1);
	}
	private done(id: string) {
		this.pending.delete(id);
		if (this.pending.size === 0) this.endPhase();
	}

	// ───────────── Đồng hồ và chuyển phase ─────────────

	/** Gọi khi tới hạn. Người chưa hành động bị bỏ lượt hoặc được chọn giúp. */
	tick() {
		if (this.phase === 'GAME_OVER' || this.now() < this.deadline) return;
		if (SETUP_PHASES.includes(this.phase) || this.phase === 'DAY_HUNTER_SHOT' || this.phase === 'DAY_SHERIFF_TRANSFER') {
			const phase = this.phase;
			for (const id of [...this.pending]) {
				if (this.phase !== phase) return;
				const o = this.options(id).find((x) => x.targets?.length || x.roles?.length);
				if (o?.roles) this.act(id, o.type, { role: this.pick(o.roles) });
				else if (o?.targets && o.targets.length >= (o.min ?? 1)) this.act(id, o.type, { targetIds: this.shuffle(o.targets).slice(0, o.min) });
				else this.done(id);
			}
			return;
		}
		this.pending.clear();
		this.endPhase();
	}

	private endPhase() {
		switch (this.phase) {
			case 'ROLE_ASSIGN':
				return this.startNight();
			case 'NIGHT_WOLF':
				this.closeWolfTurn();
				return this.advanceNight();
			case 'DAY_REVEAL':
			case 'DAY_HUNTER_SHOT':
			case 'DAY_SHERIFF_TRANSFER':
			case 'DAY_RESULT':
				return this.settle();
			case 'DAY_SHERIFF_ELECTION':
				this.closeElection();
				return this.advanceDay();
			case 'DAY_CORONER':
				return this.advanceDay();
			case 'DAY_DISCUSSION':
				return this.startVote();
			case 'DAY_VOTE':
				return this.closeVote();
			default:
				return this.advanceNight();
		}
	}

	// ───────────── Ban đêm ─────────────

	private startNight() {
		if (this.round >= MAX_ROUNDS) return this.finish('NO_WINNER', `Ván đấu vượt quá ${MAX_ROUNDS} vòng.`);
		this.round++;
		this.night = newNight();
		this.night.locked = this.nextNight.locked;
		this.silencedToday.clear();
		this.disruptedToday.clear();
		this.ballots.clear();
		this.voteResult = null;
		this.coronerDone = false;
		this.nightIndex = -1;
		this.announce(`Đêm ${this.round} buông xuống.`);

		for (const p of this.alive) {
			if (p.role === 'WILD_GIRL' && !p.turnedWolf && p.idolId && !this.get(p.idolId).alive) {
				p.turnedWolf = true;
				p.team = 'WEREWOLF';
				this.tell(p, 'Thần tượng của bạn đã chết. Bạn hóa thành Ma Sói và gia nhập bầy.');
				this.secret(`${p.name} hóa Sói vì thần tượng đã chết.`);
			}
			if (p.role === 'APPRENTICE_SEER' && !p.becameSeer && this.deaths.some((d) => this.get(d.id).role === 'SEER')) {
				p.becameSeer = true;
				this.tell(p, 'Tiên Tri đã chết. Từ đêm nay bạn soi thay.');
			}
		}
		this.advanceNight();
	}

	private advanceNight() {
		while (++this.nightIndex < NIGHT_ORDER.length) {
			const phase = NIGHT_ORDER[this.nightIndex];
			if (phase === 'NIGHT_WOLF') {
				if (this.startWolfTurn()) return;
				continue;
			}
			const actors = this.nightActors(phase);
			if (actors.length) return this.enter(phase, actors);
			if (this.needsDecoy(phase)) return this.enterDecoy(phase);
		}
		this.resolveNight();
	}

	/** Vai đã chết hoặc bị khóa vẫn chiếm một khoảng thời gian, để độ dài đêm không tố cáo điều đó. */
	private needsDecoy(phase: NightPhase) {
		if (SETUP_PHASES.includes(phase) || phase === 'NIGHT_GHOST') return false;
		if (phase === 'NIGHT_WHITE_WOLF' && this.round % 2) return false;
		return this.players.some((p) => this.hasNightRole(p, phase) && (p.alive || !this.opts.showRole || p.whitewashed));
	}
	private enterDecoy(phase: Phase) {
		this.enter(phase, [], 3 + this.random() * 5);
	}
	private hasNightRole = (p: GamePlayer, phase: NightPhase) =>
		phase === 'NIGHT_WOLF' ? this.isPack(p) : phase === 'NIGHT_SEER' ? p.role === 'SEER' || p.becameSeer : p.role === PHASE_ROLE[phase];

	private canUseSkill = (p: GamePlayer) =>
		!this.night.locked.has(p.id) && !(this.villageDisabled && ROLES[p.role].team === 'VILLAGE' && !p.turnedWolf);

	private nightActors(phase: NightPhase): string[] {
		return this.players
			.filter((p) => {
				if (!this.hasNightRole(p, phase) || !this.canUseSkill(p)) return false;
				if (phase === 'NIGHT_GHOST') return !p.alive && p.ghostCharges > 0;
				if (!p.alive) return false;
				switch (phase) {
					case 'NIGHT_THIEF':
						return this.round === 1;
					case 'NIGHT_CUPID':
						return this.round === 1 && this.unlinked().length >= 2;
					case 'NIGHT_WILD_GIRL':
						return !p.idolId;
					case 'NIGHT_BODYGUARD':
						return !p.wardId;
					case 'NIGHT_WOLF_WITCH':
					case 'NIGHT_WHITEWASHER':
						return !p.skillUsed;
					case 'NIGHT_WHITE_WOLF':
						return this.round % 2 === 0 && this.packAllies(p).length > 0;
					case 'NIGHT_PIED_PIPER':
						return this.nightTargets(phase, p).length > 0;
					case 'NIGHT_WITCH':
						return p.healPotion || p.poisonPotion;
					default:
						return true;
				}
			})
			.map((p) => p.id);
	}

	private unlinked = () => this.alive.filter((p) => !p.loverId).map((p) => p.id);
	private packAllies = (p: GamePlayer) => this.alive.filter((x) => x.id !== p.id && this.knowsPack(x)).map((x) => x.id);

	private nightTargets(phase: Phase, p: GamePlayer): string[] {
		switch (phase) {
			case 'NIGHT_CUPID':
				return this.unlinked();
			case 'NIGHT_GUARD':
			case 'NIGHT_DOCTOR':
				return this.aliveIds(p.lastTargetId ?? '');
			case 'NIGHT_WANDERER':
				return this.aliveIds(p.id, p.lastTargetId ?? '');
			case 'NIGHT_VOTE_DISRUPTOR':
				return this.aliveIds();
			case 'NIGHT_WHITE_WOLF':
				return this.packAllies(p);
			case 'NIGHT_PIED_PIPER':
				return this.aliveIds(p.id, ...p.enchanted);
			default:
				return this.aliveIds(p.id);
		}
	}

	private startWolfTurn(): boolean {
		const pack = this.alive.filter((p) => this.isPack(p));
		if (!pack.length) return false;
		const voters = pack.filter((p) => !this.night.locked.has(p.id)).map((p) => p.id);
		const { extraBite, penalty } = this.nextNight;
		this.wolf = { slot: 1, slots: extraBite ? 2 : 1, voters, penalty, ballots: [new Map()], trap: false, done: false };
		if (this.countable() <= 0) this.wolf.done = true;
		const girls = this.alive.filter((p) => p.role === 'LITTLE_GIRL' && this.canUseSkill(p)).map((p) => p.id);
		const actors = [...girls, ...(this.wolf.done ? [] : voters)];
		if (actors.length) this.enter('NIGHT_WOLF', actors);
		else this.enterDecoy('NIGHT_WOLF');
		for (const id of voters) this.awake.add(id);
		return true;
	}
	private countable = () => this.wolf!.voters.length - (this.wolf!.penalty ? 1 : 0);
	private biteQuota = () => Math.floor(this.countable() / 2) + 1;

	private wolfVote(p: GamePlayer, targetId: string) {
		const w = this.wolf!;
		const ballot = w.ballots[w.slot - 1];
		ballot.set(p.id, targetId);
		const counted = [...ballot].slice(w.penalty ? 1 : 0);
		const by = counted.filter(([, t]) => t === targetId).map(([id]) => id);
		if (by.length < this.biteQuota()) return;
		this.night.bites.push({ targetId, by: [...ballot].filter(([, t]) => t === targetId).map(([id]) => id) });
		this.secret(`Bầy Sói chọn cắn ${this.name(targetId)}.`);
		if (w.slot < w.slots) {
			w.slot++;
			w.ballots.push(new Map());
			this.deadline = this.now() + SECONDS.NIGHT_WOLF! * 1000 * (this.opts.timeScale ?? 1);
			return;
		}
		w.done = true;
		for (const id of w.voters) this.pending.delete(id);
		if (!this.pending.size) this.endPhase();
	}

	private closeWolfTurn() {
		const w = this.wolf!;
		w.done = true;
		this.nextNight = { extraBite: false, penalty: false, locked: new Set() };
		if (w.trap) this.trapUsed = true;
		if (!this.night.peeking.size) return;
		if (w.trap) {
			this.night.trapped = true;
			this.night.bites = [];
			this.secret('Bẫy của bầy Sói bắt được kẻ rình trộm.');
			return;
		}
		for (const id of this.night.peeking) {
			const seen = this.shuffle(this.alive.filter(this.isPack)).slice(0, 2).map((x) => x.name);
			this.tell(this.get(id), `Bạn rình thấy trong bầy Sói có: ${seen.join(', ')}.`);
		}
	}

	private resolveNight() {
		// Nếu bầy Sói không còn ai, lượt cắn bị bỏ qua nên phải xóa hiệu ứng tại đây.
		this.nextNight = { extraBite: false, penalty: false, locked: new Set() };
		const n = this.night;
		const before = this.deaths.length;

		if (n.trapped) for (const id of n.peeking) this.kill(this.get(id), 'trap', this.wolf!.voters);
		n.bites.forEach((b, i) => {
			if (i === 0 && n.healedBy) {
				this.get(n.healedBy).saves++;
				return;
			}
			this.attack(b.targetId, 'pack', b.by);
		});
		for (const type of ['shadow', 'white', 'witch'] as const)
			for (const s of n.strikes.filter((x) => x.type === type)) this.attack(s.targetId, type, [s.by]);
		for (const v of this.venoms.filter((x) => x.due === this.round)) if (this.get(v.by).alive) this.attack(v.targetId, 'demon', [v.by]);
		this.venoms = this.venoms.filter((x) => x.due > this.round);

		// Một chủ nhà có thể chính là Bé Đào khác, nên lặp đến khi ổn định.
		for (let changed = true; changed; ) {
			changed = false;
			for (const [id, hostId] of n.visits) {
				const host = this.get(hostId);
				if (this.get(id).alive && (host.team === 'WEREWOLF' || !host.alive)) {
					this.kill(this.get(id), 'host', []);
					changed = true;
				}
			}
		}

		this.silencedToday = new Set([...n.silenced].filter((id) => this.get(id).alive));
		this.disruptedToday = n.disrupted;
		const dead = this.deaths.slice(before);
		this.announce(dead.length ? `Trời sáng. Đêm qua ${dead.map((d) => this.name(d.id)).join(', ')} đã chết.` : 'Trời sáng. Đêm qua không ai chết.');
		this.afterDeaths = 'day';
		this.enter('DAY_REVEAL', []);
	}

	/** Trả về true nếu đòn hạ được mục tiêu. */
	private attack(targetId: string, type: AttackType, by: string[]) {
		const t = this.get(targetId);
		if (!t.alive) return false;
		const n = this.night;
		if (type !== 'hunter') {
			if ((type === 'pack' || type === 'shadow') && t.team === 'WEREWOLF') return false;
			if (type !== 'white' && n.visits.has(t.id)) return false;
			const savers = [
				...(type === 'pack' || type === 'shadow' || type === 'demon' ? (n.guarded.get(t.id) ?? []) : []),
				...(type !== 'white' ? (n.ghosted.get(t.id) ?? []) : [])
			];
			if (savers.length) {
				for (const id of savers) this.get(id).saves++;
				this.secret(`${t.name} được bảo vệ khỏi một đòn chí mạng.`);
				return false;
			}
			if (n.shielded.has(t.id) && type !== 'pack' && type !== 'shadow') return false;
			if (t.armor) {
				t.armor = false;
				this.tell(t, 'Bộ giáp đã vỡ sau khi cứu bạn một mạng.');
				return false;
			}
			const guard = this.alive.find((p) => p.wardId === t.id && this.canUseSkill(p));
			if (guard) {
				guard.saves++;
				this.secret(`${guard.name} chết thay cho ${t.name}.`);
				this.kill(guard, 'bodyguard', by);
				return false;
			}
		}
		const elderLife = t.role === 'ELDER' && type !== 'white';
		const toughLife = t.role === 'TOUGH_WEREWOLF' && type !== 'pack' && type !== 'shadow';
		if (t.lives > 1 && (elderLife || toughLife || t.role === 'LONE_HUNTER')) {
			t.lives--;
			this.tell(t, 'Bạn vừa thoát chết và mất một mạng.');
			this.secret(`${t.name} thoát chết nhờ còn mạng dự phòng.`);
			return false;
		}
		this.kill(t, type, by);
		return true;
	}

	private kill(t: GamePlayer, cause: Cause, by: string[]) {
		if (!t.alive) return;
		t.alive = false;
		this.deaths.push({ id: t.id, cause, by, round: this.round, night: this.phase.startsWith('NIGHT_') });
		this.secret(`${t.name} (${ROLES[t.role].name}) chết: ${CAUSE_TEXT[cause]}.`);
		for (const id of by) if (id !== t.id) this.get(id).kills++;

		for (const p of this.players) {
			p.enchanted.delete(t.id);
			if (p.alive && (p.marks.get(t.id) ?? 0) >= this.round) {
				p.reaperScore++;
				this.tell(p, `${t.name} đã chết đúng như dự đoán. Bạn có ${p.reaperScore}/${REAPER_GOAL} điểm.`);
			}
			p.marks.delete(t.id);
		}

		if (t.role === 'HUNTER') this.hunterQueue.push(t.id);
		if (t.role === 'WOLF_CUB') {
			if (cause === 'hang') this.outcome ??= { winner: 'WEREWOLF', reason: 'Ma Sói Bé bị treo cổ, bầy Sói trả thù cả làng.' };
			else this.nextNight.extraBite = true;
		}
		if (t.role === 'OLD_WOLF') this.nextNight.penalty = true;
		if (cause === 'hang') {
			if (t.role === 'OLD_WOLF') {
				const voters = [...this.ballots].filter(([v, x]) => x === t.id && this.weight(v) > 0).map(([v]) => v);
				if (voters.length) this.nextNight.locked.add(this.pick(voters));
			}
			if (t.role === 'ELDER') {
				this.villageDisabled = true;
				this.announce('Già Làng bị treo cổ. Phe Dân mất các kỹ năng chủ động.');
			}
			if (t.role === 'AVENGER') this.outcome ??= { winner: 'NO_WINNER', reason: 'Kẻ Báo Thù bị treo cổ và kéo tất cả cùng thua.' };
			for (const g of this.alive.filter((p) => p.wardId === t.id)) this.kill(g, 'bodyguard', []);
		}
		if (t.loverId) this.kill(this.get(t.loverId), 'lover', []);
	}

	// ───────────── Ban ngày ─────────────

	/** Xử lý hậu quả của các cái chết: Thợ Săn, xét thắng, trao huy hiệu, rồi đi tiếp. */
	private settle(): void {
		const hunter = this.hunterQueue.shift();
		if (hunter) {
			if (this.alive.length) return this.enter('DAY_HUNTER_SHOT', [hunter]);
			return this.settle();
		}
		const win = this.outcome ?? this.checkWin();
		if (win) return this.finish(win.winner, win.reason);
		if (this.sheriffId && !this.get(this.sheriffId).alive) return this.enter('DAY_SHERIFF_TRANSFER', [this.sheriffId]);
		if (this.afterDeaths === 'day') this.advanceDay();
		else this.startNight();
	}

	private advanceDay() {
		if (!this.electionDone) {
			this.ballots.clear();
			return this.enter('DAY_SHERIFF_ELECTION', this.aliveIds());
		}
		if (!this.coronerDone) {
			this.coronerDone = true;
			const coroners = this.alive.filter((p) => p.role === 'CORONER' && !this.villageDisabled).map((p) => p.id);
			if (coroners.length && this.nightDeaths().length) return this.enter('DAY_CORONER', coroners);
		}
		for (const id of this.silencedToday) this.announce(`${this.name(id)} bị bịt miệng trong phiên thảo luận này.`);
		this.skips.clear();
		this.enter('DAY_DISCUSSION', [], this.opts.discussionSeconds);
	}
	private nightDeaths = () => this.deaths.filter((d) => d.round === this.round && d.night).map((d) => d.id);

	private closeElection() {
		this.electionDone = true;
		const tally = new Map<string, number>();
		for (const t of this.ballots.values()) if (t) tally.set(t, (tally.get(t) ?? 0) + 1);
		const top = Math.max(0, ...tally.values());
		this.ballots.clear();
		if (!top) return this.announce('Không ai được bầu làm Cảnh Sát Trưởng.');
		this.sheriffId = this.pick([...tally].filter(([, n]) => n === top).map(([id]) => id));
		this.announce(`${this.name(this.sheriffId)} được bầu làm Cảnh Sát Trưởng.`);
	}

	/** Bot không được tính vào ngưỡng, để người thật có thời gian thảo luận. */
	private skipVoters() {
		const humans = this.alive.filter((p) => !p.isBot);
		return humans.length ? humans : this.alive;
	}
	private skipsRequired = () => Math.floor(this.skipVoters().length / 2) + 1;

	private startVote() {
		this.ballots.clear();
		const voters = this.alive.filter((p) => p.canVote).map((p) => p.id);
		this.enter('DAY_VOTE', voters);
		if (!voters.length) this.endPhase();
	}
	private weight = (id: string) => (this.disruptedToday.has(id) ? 0 : id === this.sheriffId ? 2 : 1);

	private closeVote() {
		const voters = this.alive.filter((p) => p.canVote).map((p) => p.id);
		const threshold = Math.max(1, Math.ceil(voters.reduce((s, id) => s + this.weight(id), 0) / 2));
		const tally = new Map<string, number>();
		for (const [v, t] of this.ballots) if (t) tally.set(t, (tally.get(t) ?? 0) + this.weight(v));
		const top = Math.max(0, ...tally.values());
		const leaders = [...tally].filter(([, n]) => n === top && n >= threshold).map(([id]) => id);
		let hanged: string | null = leaders.length === 1 ? leaders[0] : null;
		if (leaders.length > 1 && this.sheriffId && this.weight(this.sheriffId) > 0) {
			const choice = this.ballots.get(this.sheriffId);
			if (choice && leaders.includes(choice)) hanged = choice;
		}
		this.voteResult = {
			round: this.round,
			hangedId: hanged,
			survived: false,
			isTie: leaders.length > 1 && !hanged,
			tally: [...tally].map(([targetId, weight]) => ({ targetId, weight })).sort((a, b) => b.weight - a.weight),
			threshold
		};
		if (!hanged) this.announce(this.voteResult.isTie ? 'Hòa phiếu. Không ai bị treo cổ.' : `Không ai đủ ${threshold} phiếu. Không ai bị treo cổ.`);
		else if (this.hang(this.get(hanged))) return;
		this.afterDeaths = 'night';
		this.enter('DAY_RESULT', []);
	}

	/** Trả về true nếu ván kết thúc ngay. */
	private hang(t: GamePlayer): boolean {
		if (t.role === 'JESTER') {
			this.finish('JESTER', `Làng biểu quyết treo ${t.name}, đúng điều Kẻ Chán Đời mong muốn.`, [t.id]);
			return true;
		}
		if (t.role === 'INNOCENT') {
			this.finish('VILLAGE', `Làng suýt treo oan Lãng Khách ${t.name}.`);
			return true;
		}
		const survive = (text: string) => {
			this.voteResult!.survived = true;
			this.announce(`${t.name} bị biểu quyết treo cổ nhưng thoát chết.`);
			this.tell(t, text);
			return false;
		};
		if (this.night.shielded.has(t.id)) return survive('Khiên của Phù Thủy Sói đã cứu bạn khỏi giá treo.');
		if (t.armor) {
			t.armor = false;
			return survive('Bộ giáp đã vỡ sau khi cứu bạn khỏi giá treo.');
		}
		if (t.role === 'IDIOT' || (t.role === 'FOOL' && t.canVote)) {
			t.canVote = false;
			return survive('Bạn thoát án treo nhưng mất quyền bỏ phiếu.');
		}
		if (t.role === 'LONE_HUNTER' && t.lives > 1) {
			t.lives--;
			return survive('Bạn thoát án treo và mất một mạng.');
		}
		this.announce(`${t.name} bị làng treo cổ.`);
		this.kill(t, 'hang', []);
		return false;
	}

	// ───────────── Thắng thua ─────────────

	private checkWin(): { winner: Winner; reason: string } | null {
		const alive = this.alive;
		if (!alive.length) return { winner: 'NO_WINNER', reason: 'Không còn ai sống sót.' };
		for (const p of alive) {
			if (p.role === 'PIED_PIPER' && alive.length > 1 && alive.every((x) => x === p || p.enchanted.has(x.id)))
				return { winner: 'PIED_PIPER', reason: 'Cả làng đã bị tiếng sáo mê hoặc.' };
		}
		if (alive.some((p) => p.role === 'GRIM_REAPER' && p.reaperScore >= REAPER_GOAL))
			return { winner: 'GRIM_REAPER', reason: `Thần Chết đã đoán đúng ${REAPER_GOAL} cái chết.` };
		if (alive.length === 2 && alive[0].loverId === alive[1].id && alive[0].team !== alive[1].team)
			return { winner: 'LOVERS', reason: 'Cặp tình nhân là hai người cuối cùng.' };
		if (alive.length === 1 && SOLO_SURVIVORS.includes(alive[0].role))
			return { winner: alive[0].role, reason: `${alive[0].name} là người duy nhất còn sống.` };

		const wolves = alive.filter((p) => p.team === 'WEREWOLF');
		const others = alive.length - wolves.length;
		if (wolves.length === 1 && wolves[0].role === 'WHITE_WEREWOLF' && others <= 1)
			return { winner: 'WHITE_WEREWOLF', reason: 'Ma Sói Trắng là con sói cuối cùng.' };
		if (!wolves.length) {
			// Yêu Tinh vẫn giết người, nên làng chưa an toàn.
			if (alive.some((p) => p.role === 'DEMON')) return null;
			if (alive.some((p) => p.team === 'VILLAGE')) return { winner: 'VILLAGE', reason: 'Mọi Ma Sói đã bị tiêu diệt.' };
			return { winner: 'NO_WINNER', reason: 'Không còn Ma Sói và cũng không còn dân làng.' };
		}
		if (wolves.length >= others) return { winner: 'WEREWOLF', reason: 'Ma Sói đã đông bằng số người còn lại.' };
		return null;
	}

	private finish(winner: Winner, reason: string, soloIds?: string[]) {
		const wins = (p: GamePlayer): boolean => {
			if (soloIds) return soloIds.includes(p.id);
			// Điều kiện thắng phe kích hoạt ngay lúc biểu quyết: Yêu Tinh còn sống được thắng cùng.
			const instant = (winner === 'WEREWOLF' && !!this.outcome) || (winner === 'VILLAGE' && this.phase === 'DAY_VOTE');
			if (instant && p.role === 'DEMON' && p.alive) return true;
			switch (winner) {
				case 'NO_WINNER':
					return false;
				case 'LOVERS':
					return p.alive;
				case 'VILLAGE':
				case 'WEREWOLF':
					if (p.team === winner) return true;
					if (winner === 'VILLAGE' && (p.role === 'CUPID' || p.role === 'GHOST')) return true;
					return p.alive && (p.role === 'FOOL' || p.role === 'IDIOT' || p.role === 'LONE_HUNTER');
				case 'PIED_PIPER':
					return p.alive && p.role === 'PIED_PIPER' && this.alive.every((x) => x === p || p.enchanted.has(x.id));
				case 'GRIM_REAPER':
					return p.alive && p.role === 'GRIM_REAPER' && (p.reaperScore >= REAPER_GOAL || this.alive.length === 1);
				default:
					return p.alive && p.role === winner;
			}
		};
		const winnerIds = this.players.filter((p) => !p.left && wins(p)).map((p) => p.id);
		const scores = this.players.map((p) => ({
			id: p.id,
			delta: (winnerIds.includes(p.id) ? 20 : -10) + (p.alive ? 5 : 0) + p.kills * 2 + p.saves * 3,
			kills: p.kills,
			saves: p.saves
		}));
		this.announce(`Ván đấu kết thúc. ${reason}`);
		this.phase = 'GAME_OVER';
		this.deadline = 0;
		this.pending.clear();
		this.gameOver = {
			winner, reason, winnerIds, scores,
			mvpId: scores.reduce((a, b) => (b.delta > a.delta ? b : a)).id,
			log: this.secretLog,
			ranked: this.players.every((p) => !p.isBot || p.left)
		};
	}

	// ───────────── Hành động ─────────────

	/** Nguồn duy nhất quyết định ai được làm gì. Client, bot và `act` đều dùng hàm này. */
	options(id: string): ActionOption[] {
		const p = this.get(id);
		const one = (type: Action, targets: string[]): ActionOption => ({ type, targets, min: 1, max: 1 });
		const skip = (type: Action): ActionOption => ({ type });
		const out: ActionOption[] = [];

		if (this.phase === 'DAY_DISCUSSION') {
			if (!p.alive) return out;
			if (!this.villageDisabled && !p.armorUsed) {
				if (p.role === 'BLACKSMITH' || p.actingBlacksmith) out.push({ type: 'blacksmith:armor' });
				else if (p.role === 'ACTOR') {
					const dead = this.players.filter((x) => !x.alive && x.role === 'BLACKSMITH' && !x.whitewashed).map((x) => x.id);
					if (dead.length) out.push(one('actor:perform', dead));
				}
			}
			if (!this.skips.has(id) && this.skipVoters().includes(p)) out.push({ type: 'day:timer-skip' });
			return out;
		}

		if (this.phase === 'NIGHT_WOLF' && this.wolf && !this.wolf.done && this.wolf.voters.includes(id)) {
			const taken = this.night.bites.map((b) => b.targetId);
			const allies = this.packAllies(p);
			out.push(one('wolf:vote', this.aliveIds(id, ...allies, ...taken)));
			if (!this.trapUsed && (this.opts.roleConfig.LITTLE_GIRL ?? 0) > 0) out.push({ type: 'wolf:trap-peeker', enabled: this.wolf.trap });
			return out;
		}
		if (!this.pending.has(id)) return out;

		const targets = this.nightTargets(this.phase, p);
		switch (this.phase) {
			case 'ROLE_ASSIGN':
				return [{ type: 'role:confirm' }];
			case 'NIGHT_THIEF': {
				const i = 2 * this.players.filter((x) => x.role === 'THIEF' || x.skillUsed).indexOf(p);
				return [{ type: 'thief:steal', roles: this.extraCards.slice(i, i + 2).map(publicFace) }];
			}
			case 'NIGHT_CUPID':
				return [{ type: 'cupid:link', targets, min: 2, max: 2 }];
			case 'NIGHT_WILD_GIRL':
				return [one('wild-girl:idol', targets)];
			case 'NIGHT_BODYGUARD':
				return [one('bodyguard:protect', targets)];
			case 'NIGHT_DEMON_LORD':
				return [one('demon-lord:curse', targets), skip('demon-lord:skip')];
			case 'NIGHT_WOLF_WITCH':
				return [one('wolf-witch:shield', [id, ...this.packAllies(p)]), one('wolf-witch:silence', targets), skip('wolf-witch:skip')];
			case 'NIGHT_SILENCER':
				return [one('silencer:silence', targets)];
			case 'NIGHT_VOTE_DISRUPTOR':
				return [one('vote-disruptor:disrupt', targets)];
			case 'NIGHT_WHITEWASHER':
				return [one('whitewasher:wash', this.aliveIds()), skip('whitewasher:skip')];
			case 'NIGHT_GUARD':
				return [one('guard:protect', targets)];
			case 'NIGHT_DOCTOR':
				return [one('doctor:protect', targets)];
			case 'NIGHT_GHOST':
				return [one('ghost:protect', targets), skip('ghost:skip')];
			case 'NIGHT_WANDERER':
				return [one('wanderer:visit', targets)];
			case 'NIGHT_SEER':
				return [one('seer:inspect', targets)];
			case 'NIGHT_FORTUNETELLER':
				return [{ type: 'fortune:compare', targets, min: 2, max: 2 }];
			case 'NIGHT_DETECTIVE':
				return [one('detective:investigate', targets)];
			case 'NIGHT_PIED_PIPER':
				return [{ type: 'pied-piper:enchant', targets, min: 1, max: 2 }];
			case 'NIGHT_GRIM_REAPER':
				return [one('grim-reaper:reap', targets), skip('grim-reaper:skip')];
			case 'NIGHT_DEMON':
				return [one('demon:poison', targets), skip('demon:skip')];
			case 'NIGHT_SHADOW':
				return [one('shadow-wolf:kill', targets), skip('shadow-wolf:skip')];
			case 'NIGHT_WOLF':
				return [skip('little-girl:peek'), skip('little-girl:skip')];
			case 'NIGHT_WHITE_WOLF':
				return [one('white-wolf:kill', targets), skip('white-wolf:skip')];
			case 'NIGHT_WITCH':
				if (p.healPotion && this.night.bites.length) out.push({ type: 'witch:heal' });
				if (p.poisonPotion) out.push(one('witch:kill', targets));
				return [...out, skip('witch:skip')];
			case 'DAY_HUNTER_SHOT':
				return [one('hunter:shoot', targets)];
			case 'DAY_SHERIFF_TRANSFER':
				return [one('sheriff:transfer', targets)];
			case 'DAY_SHERIFF_ELECTION':
				return [one('sheriff:vote', targets)];
			case 'DAY_CORONER':
				return [one('coroner:investigate', this.nightDeaths()), skip('coroner:skip')];
			case 'DAY_VOTE': {
				const pipers = this.players.filter((x) => x.role === 'PIED_PIPER' && x.enchanted.has(id)).map((x) => x.id);
				return [one('vote', this.aliveIds(id, ...pipers)), skip('vote:skip')];
			}
		}
		return out;
	}

	/** Thực hiện một hành động. Trả về kết quả riêng cho người gọi (nếu có) để hiện ngay. */
	act(id: string, type: Action, payload: ActionPayload = {}): string | null {
		const p = this.get(id);
		const option = this.options(id).find((o) => o.type === type);
		if (!option) throw new GameError('NOT_YOUR_TURN', 'Bạn không thể làm điều này lúc này.');
		const targets = targetsOf(payload);
		if (option.targets) {
			const ok = targets.length >= option.min! && targets.length <= option.max! && new Set(targets).size === targets.length && targets.every((t) => option.targets!.includes(t));
			if (!ok) throw new GameError('INVALID_TARGET', 'Mục tiêu không hợp lệ.');
		}
		const [a, b] = targets;
		const historyBefore = p.history.length;
		this.perform(p, type, a, b, targets, payload, option);
		return p.history.length > historyBefore && INSTANT_RESULT.includes(type) ? p.history[historyBefore].text : null;
	}

	private perform(p: GamePlayer, type: Action, a: string, b: string, targets: string[], payload: ActionPayload, option: ActionOption) {
		const n = this.night;
		const push = (map: Map<string, string[]>, key: string) => map.set(key, [...(map.get(key) ?? []), p.id]);
		const tell = (text: string) => {
			this.tell(p, text);
			this.secret(`${p.name} (${ROLES[p.role].name}): ${text}`);
		};
		switch (type) {
			case 'role:confirm':
				break;
			case 'thief:steal': {
				if (!payload.role || !option.roles!.includes(payload.role)) throw new GameError('INVALID_TARGET', 'Lá bài không hợp lệ.');
				const i = 2 * this.players.filter((x) => x.role === 'THIEF' || x.skillUsed).indexOf(p);
				const card = this.extraCards[i + option.roles!.indexOf(payload.role)];
				this.secret(`${p.name} (Kẻ Cắp) chọn lá ${ROLES[card].name}.`);
				this.tell(p, `Bạn đã lấy lá ${ROLES[payload.role].name}.`);
				// Đánh dấu trước để vị trí hai lá dư của Kẻ Cắp khác không bị xê dịch.
				p.skillUsed = true;
				this.setRole(p, card);
				this.pending.delete(p.id);
				if (!this.pending.size) {
					for (const x of this.players) x.skillUsed = false;
					this.endPhase();
				}
				return;
			}
			case 'cupid:link':
				this.get(a).loverId = b;
				this.get(b).loverId = a;
				tell(`Đã ghép đôi ${this.name(a)} và ${this.name(b)}.`);
				this.tell(this.get(a), `Bạn yêu ${this.name(b)}.`);
				this.tell(this.get(b), `Bạn yêu ${this.name(a)}.`);
				// Thần Tình Yêu tiếp theo có thể không còn ai để ghép.
				if (this.unlinked().length < 2) this.pending.clear();
				break;
			case 'wild-girl:idol':
				p.idolId = a;
				tell(`Thần tượng của bạn là ${this.name(a)}.`);
				break;
			case 'bodyguard:protect':
				p.wardId = a;
				tell(`Bạn bảo vệ ${this.name(a)} đến hết ván.`);
				break;
			case 'demon-lord:curse':
				n.locked.add(a);
				tell(`Nguyền rủa ${this.name(a)}.`);
				break;
			case 'wolf-witch:shield':
				p.skillUsed = true;
				n.shielded.add(a);
				tell(`Tạo khiên cho ${this.name(a)}.`);
				break;
			case 'wolf-witch:silence':
				p.skillUsed = true;
				n.locked.add(a);
				tell(`Khóa kỹ năng của ${this.name(a)}.`);
				break;
			case 'silencer:silence':
				n.silenced.add(a);
				tell(`Bịt miệng ${this.name(a)}.`);
				break;
			case 'vote-disruptor:disrupt':
				n.disrupted.add(a);
				tell(`Vô hiệu phiếu của ${this.name(a)}.`);
				break;
			case 'whitewasher:wash':
				p.skillUsed = true;
				this.get(a).whitewashed = true;
				tell(`Tẩy trắng ${this.name(a)}.`);
				break;
			case 'guard:protect':
			case 'doctor:protect':
				p.lastTargetId = a;
				push(n.guarded, a);
				tell(`Bảo vệ ${this.name(a)}.`);
				break;
			case 'ghost:protect':
				p.ghostCharges--;
				push(n.ghosted, a);
				tell(`Phù hộ ${this.name(a)}. Còn ${p.ghostCharges} lượt.`);
				break;
			case 'wanderer:visit':
				p.lastTargetId = a;
				n.visits.set(p.id, a);
				tell(`Ngủ nhờ nhà ${this.name(a)}.`);
				break;
			case 'seer:inspect': {
				const t = this.get(a);
				const team = DISGUISED_ROLES.includes(t.role) ? 'VILLAGE' : t.team;
				tell(`Soi ${t.name}: ${TEAM_NAME[team]}.`);
				for (const spy of this.alive.filter((x) => x.role === 'SPY_WEREWOLF')) this.tell(spy, `Tiên Tri vừa soi ${t.name}.`);
				break;
			}
			case 'fortune:compare':
				tell(`${this.name(a)} và ${this.name(b)} ${this.get(a).team === this.get(b).team ? 'CÙNG phe' : 'KHÁC phe'}.`);
				break;
			case 'detective:investigate':
				tell(`${this.name(a)} ${this.get(a).role === 'VILLAGER' ? 'KHÔNG có chức năng' : 'CÓ chức năng'}.`);
				break;
			case 'pied-piper:enchant':
				for (const t of targets) p.enchanted.add(t);
				tell(`Mê hoặc ${targets.map(this.name).join(' và ')}.`);
				break;
			case 'grim-reaper:reap':
				p.marks.set(a, this.round + 1);
				tell(`Đánh dấu ${this.name(a)}.`);
				break;
			case 'demon:poison':
				this.venoms.push({ targetId: a, by: p.id, due: this.round + 1 });
				tell(`Đầu độc ${this.name(a)}.`);
				break;
			case 'shadow-wolf:kill':
				n.strikes.push({ targetId: a, by: p.id, type: 'shadow' });
				tell(`Cắn riêng ${this.name(a)}.`);
				break;
			case 'white-wolf:kill':
				n.strikes.push({ targetId: a, by: p.id, type: 'white' });
				tell(`Phản bội, cắn ${this.name(a)}.`);
				break;
			case 'witch:heal':
				p.healPotion = false;
				n.healedBy = p.id;
				tell(`Dùng bình cứu cho ${this.name(n.bites[0].targetId)}.`);
				break;
			case 'witch:kill':
				p.poisonPotion = false;
				n.strikes.push({ targetId: a, by: p.id, type: 'witch' });
				tell(`Dùng bình độc với ${this.name(a)}.`);
				break;
			case 'wolf:vote':
				return this.wolfVote(p, a);
			case 'wolf:trap-peeker':
				this.wolf!.trap = payload.enabled ?? !this.wolf!.trap;
				return;
			case 'little-girl:peek':
				n.peeking.add(p.id);
				break;
			case 'hunter:shoot':
				this.announce(`Thợ Săn ${p.name} bắn ${this.name(a)}.`);
				this.announce(this.attack(a, 'hunter', [p.id]) ? `${this.name(a)} đã chết.` : `${this.name(a)} thoát chết.`);
				break;
			case 'sheriff:transfer':
				this.sheriffId = a;
				this.announce(`${this.name(a)} nhận huy hiệu Cảnh Sát Trưởng.`);
				break;
			case 'sheriff:vote':
			case 'vote':
				this.ballots.set(p.id, a);
				break;
			case 'vote:skip':
				this.ballots.set(p.id, null);
				break;
			case 'coroner:investigate': {
				const d = this.deaths.find((x) => x.id === a)!;
				const team = CAUSE_TEAM[d.cause];
				tell(`${this.name(a)} chết bởi ${team ? TEAM_NAME[team] : 'nguyên nhân không xác định được'}.`);
				break;
			}
			case 'blacksmith:armor':
				p.armor = p.armorUsed = true;
				tell('Bạn đã mặc giáp.');
				return;
			case 'actor:perform':
				p.actingBlacksmith = true;
				tell(`Bạn vào vai Thợ Rèn của ${this.name(a)}.`);
				return;
			case 'day:timer-skip':
				this.skips.add(p.id);
				if (this.skips.size >= this.skipsRequired()) this.endPhase();
				return;
		}
		this.done(p.id);
	}

	private setRole(p: GamePlayer, role: Role) {
		p.role = role;
		p.team = ROLES[role].team;
		p.lives = startingLives(role);
	}

	/** Người chơi bỏ ván: bot chơi thay để ván không bị đứng. */
	leave(id: string) {
		const p = this.get(id);
		p.left = p.isBot = true;
	}

	// ───────────── Góc nhìn từng người ─────────────

	/** Vai của `t` mà `viewer` được phép thấy. */
	private visibleRole(viewer: GamePlayer, t: GamePlayer): Role | undefined {
		if (this.phase === 'GAME_OVER') return t.role;
		const revealed = !t.alive && this.opts.showRole;
		if (t === viewer) return revealed ? t.role : publicFace(t.role);
		if (viewer.loverId === t.id) return publicFace(t.role);
		if (this.knowsPack(viewer) && this.knowsPack(t)) return t.role;
		if (revealed) return t.whitewashed ? 'VILLAGER' : t.role;
	}

	/** Người thuộc kênh chat Sói. */
	inWolfChat = (id: string) => this.isPack(this.get(id));
	isSilenced = (id: string) => this.phase === 'DAY_DISCUSSION' && this.silencedToday.has(id);

	viewFor(id: string): Omit<GameState, 'players'> & { players: Omit<GameState['players'][number], 'avatar' | 'isConnected'>[] } {
		const me = this.get(id);
		const over = this.phase === 'GAME_OVER';
		const isNight = this.phase.startsWith('NIGHT_');
		const asleep = isNight && !this.awake.has(id);
		const selfRole = this.visibleRole(me, me)!;
		const pack = this.isPack(me);
		const w = pack && this.phase === 'NIGHT_WOLF' ? this.wolf : null;
		const voting = this.phase === 'DAY_VOTE' || this.phase === 'DAY_SHERIFF_ELECTION' || this.phase === 'DAY_RESULT';
		const lover = me.loverId ? this.get(me.loverId) : null;
		return {
			roomId: this.opts.roomId,
			phase: asleep ? 'NIGHT_SLEEP' : this.phase,
			round: this.round,
			remainingMs: asleep || over ? null : Math.max(0, this.deadline - this.now()),
			selfId: id,
			selfRole,
			selfTeam: selfRole === me.role ? me.team : ROLES[selfRole].team,
			players: this.players.map((p) => ({
				id: p.id,
				name: p.name,
				isBot: p.isBot,
				isAlive: p.alive,
				isSilenced: !isNight && this.silencedToday.has(p.id),
				hasVoted: (this.phase === 'DAY_VOTE' || this.phase === 'DAY_SHERIFF_ELECTION') && this.ballots.has(p.id),
				canVote: p.canVote,
				role: this.visibleRole(me, p)
			})),
			options: this.options(id),
			privateInfo: {
				history: me.history,
				allies: this.knowsPack(me) ? this.players.filter((p) => p !== me && this.knowsPack(p)).map((p) => p.id) : [],
				lover: lover && { id: lover.id, name: lover.name, role: over ? lover.role : publicFace(lover.role) },
				locked: isNight && this.night.locked.has(id),
				villageDisabled: this.villageDisabled,
				turnedWolf: me.turnedWolf,
				becameSeer: me.becameSeer,
				armor: me.armor,
				wolf: w && {
					slot: w.slot,
					slots: w.slots,
					needed: this.biteQuota(),
					penalty: w.penalty,
					done: w.done,
					ballots: w.ballots.map((m, i) => ({ slot: i + 1, votes: [...m].map(([voterId, targetId]) => ({ voterId, targetId })) }))
				},
				witch: me.role === 'WITCH' ? {
					heal: me.healPotion,
					poison: me.poisonPotion,
					victimId: this.phase === 'NIGHT_WITCH' && me.healPotion && this.awake.has(id) ? (this.night.bites[0]?.targetId ?? null) : null
				} : null,
				enchantedIds: [...me.enchanted],
				reaperScore: me.role === 'GRIM_REAPER' ? me.reaperScore : null,
				ghostCharges: me.role === 'GHOST' ? me.ghostCharges : null,
				wardId: me.wardId,
				idolId: me.idolId
			},
			sheriffId: this.sheriffId,
			dayVotes: voting ? Object.fromEntries([...this.ballots].filter((e): e is [string, string] => e[1] !== null)) : {},
			nightDeaths: isNight ? [] : this.nightDeaths(),
			voteResult: this.voteResult,
			timerSkip: this.phase === 'DAY_DISCUSSION' ? { current: this.skips.size, required: this.skipsRequired() } : null,
			confirmed: this.phase === 'ROLE_ASSIGN' ? { current: this.players.length - this.pending.size, total: this.players.length } : null,
			log: this.log,
			gameOver: this.gameOver
		};
	}
}

const INSTANT_RESULT: Action[] = ['seer:inspect', 'fortune:compare', 'detective:investigate', 'coroner:investigate'];

const CAUSE_TEXT: Record<Cause, string> = {
	pack: 'bị bầy Sói cắn', shadow: 'bị Sói Tàng Hình cắn', white: 'bị Sói Trắng cắn', witch: 'trúng bình độc', demon: 'trúng nọc Yêu Tinh',
	hunter: 'bị Thợ Săn bắn', trap: 'sập bẫy khi rình Sói', host: 'gặp nạn ở nhà ngủ nhờ', lover: 'chết theo người yêu',
	bodyguard: 'hy sinh cùng người được bảo vệ', hang: 'bị treo cổ'
};
const CAUSE_TEAM: Partial<Record<Cause, Team>> = {
	pack: 'WEREWOLF', shadow: 'WEREWOLF', white: 'WEREWOLF', trap: 'WEREWOLF', witch: 'VILLAGE', hunter: 'VILLAGE', demon: 'NEUTRAL'
};

/** Ma Sói Điên luôn được cho xem lá Dân Làng. */
const publicFace = (role: Role): Role => (role === 'CRAZY_WEREWOLF' ? 'VILLAGER' : role);
const startingLives = (role: Role) => (role === 'ELDER' || role === 'LONE_HUNTER' || role === 'TOUGH_WEREWOLF' ? 2 : 1);

const targetsOf = (x: ActionPayload): string[] =>
	x.targetIds ?? [x.targetId, x.targetIdA, x.targetIdB].filter((t): t is string => t !== undefined);

function newNight(): Night {
	return {
		locked: new Set(), shielded: new Set(), disrupted: new Set(), silenced: new Set(), guarded: new Map(), ghosted: new Map(),
		visits: new Map(), bites: [], strikes: [], healedBy: null, peeking: new Set(), trapped: false
	};
}

function newPlayer(p: { id: string; name: string; isBot: boolean }, role: Role): GamePlayer {
	return {
		...p, left: false, role, team: ROLES[role].team, alive: true, lives: startingLives(role), canVote: true,
		armor: false, armorUsed: false, actingBlacksmith: false, whitewashed: false, turnedWolf: false, becameSeer: false,
		loverId: null, wardId: null, idolId: null, lastTargetId: null, healPotion: true, poisonPotion: true, skillUsed: false,
		ghostCharges: 3, enchanted: new Set(), marks: new Map(), reaperScore: 0, history: [], kills: 0, saves: 0
	};
}
