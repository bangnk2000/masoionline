import type { Action, ActionPayload } from '../shared/types.ts';
import type { Game } from './game.ts';

/** Chọn nước đi cho bot, hoặc null nếu bot không còn gì để làm. Bot chỉ dùng thông tin mà một người chơi ở vị trí đó thấy. */
export function botMove(game: Game, id: string, random: () => number = Math.random): { type: Action; payload: ActionPayload } | null {
	const options = game.options(id);
	if (!options.length) return null;
	const pick = <T>(list: T[]): T => list[Math.floor(random() * list.length)];

	const bite = options.find((o) => o.type === 'wolf:vote');
	if (bite) {
		// Theo mục tiêu đang dẫn đầu để bầy đạt đa số.
		const { ballots, slot } = game.viewFor(id).privateInfo.wolf!;
		const votes = ballots[slot - 1].votes;
		const mine = votes.find((v) => v.voterId === id)?.targetId;
		const count = (t: string) => votes.filter((v) => v.targetId === t).length;
		const leader = votes.map((v) => v.targetId).sort((a, b) => count(b) - count(a) || a.localeCompare(b))[0];
		if (mine && mine === leader) return null;
		return bite.targets!.length ? { type: 'wolf:vote', payload: { targetId: leader ?? pick(bite.targets!) } } : null;
	}

	const usable = options.filter((o) => !o.targets || o.targets.length >= (o.min ?? 1));
	const active = usable.filter((o) => !o.type.endsWith(':skip') || usable.length === 1);
	const option = random() < 0.8 && active.length ? pick(active) : pick(usable);
	if (!option) return null;
	if (option.roles) return { type: option.type, payload: { role: pick(option.roles) } };
	if (!option.targets) return { type: option.type, payload: {} };

	let targets = option.targets;
	if (option.type === 'vote') {
		const { allies, lover } = game.viewFor(id).privateInfo;
		const enemies = targets.filter((t) => !allies.includes(t) && t !== lover?.id);
		if (enemies.length) targets = enemies;
		// Đôi khi hùa theo số đông để ván đấu có người bị treo.
		const votes = Object.values(game.viewFor(id).dayVotes).filter((t) => targets.includes(t));
		if (votes.length && random() < 0.6) return { type: 'vote', payload: { targetId: pick(votes) } };
	}
	const chosen: string[] = [];
	const wanted = (option.min ?? 1) + Math.floor(random() * ((option.max ?? 1) - (option.min ?? 1) + 1));
	while (chosen.length < wanted) {
		const rest = targets.filter((t) => !chosen.includes(t));
		if (!rest.length) break;
		chosen.push(pick(rest));
	}
	return { type: option.type, payload: { targetIds: chosen } };
}
