import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DECK_ROLES, playersNeeded, validateRoleConfig, type Role } from '../../shared/roles.ts';
import { botMove } from '../bot.ts';
import { Game } from '../game.ts';
import { configOf, seeded } from './helpers.ts';

const GAMES = Number(process.env.FUZZ_GAMES ?? 3000);

test(`${GAMES} ván ngẫu nhiên đều kết thúc và không lộ thông tin`, () => {
	const wins = new Map<string, number>();
	const seen = new Set<Role>();
	for (let seed = 1; seed <= GAMES; seed++) {
		const random = seeded(seed);
		const deck: Role[] = [];
		do {
			deck.length = 0;
			const size = 3 + Math.floor(random() * 18);
			for (let i = 0; i < size; i++) deck.push(DECK_ROLES[Math.floor(random() * DECK_ROLES.length)]);
		} while (validateRoleConfig(configOf(deck)));
		deck.forEach((r) => seen.add(r));
		let clock = 0;
		const showRole = random() < 0.5;
		const game = new Game({
			roomId: 'FUZZ', roleConfig: configOf(deck), hasSheriff: random() < 0.5, showRole, discussionSeconds: 30, random, now: () => clock,
			players: Array.from({ length: playersNeeded(configOf(deck)) }, (_, i) => ({ id: `p${i}`, name: `P${i}`, isBot: random() < 0.3 }))
		});
		let steps = 0;
		while (game.phase !== 'GAME_OVER') {
			assert.ok(++steps < 20000, `seed ${seed} bị kẹt ở ${game.phase}`);
			if (steps % 7 === 1) checkLeaks(game, showRole, seed);
			const movers = game.players.filter((p) => game.options(p.id).length);
			const p = movers[Math.floor(random() * movers.length)];
			const move = p && random() < 0.93 ? botMove(game, p.id, random) : null;
			if (move) game.act(p.id, move.type, move.payload);
			else {
				clock = Math.max(clock, game.deadline);
				game.tick();
			}
		}
		const { winner, winnerIds } = game.gameOver!;
		if (winner === 'NO_WINNER') assert.equal(winnerIds.length, 0);
		else assert.ok(winnerIds.length > 0, `seed ${seed}: ${winner} thắng mà không có ai thắng`);
		wins.set(winner, (wins.get(winner) ?? 0) + 1);
	}
	assert.equal(seen.size, DECK_ROLES.length, 'mọi vai trò phải xuất hiện');
	console.log(Object.fromEntries([...wins].sort((a, b) => b[1] - a[1])));
});

/** So những gì mỗi người nhận được với danh sách điều họ được phép biết. */
function checkLeaks(game: Game, showRole: boolean, seed: number) {
	const knows = (p: (typeof game.players)[number]) => game.isPack(p) || p.role === 'WOLF_CUB';
	for (const me of game.players) {
		const view = game.viewFor(me.id);
		const where = `seed ${seed}, ${me.id} (${me.role}) ở ${game.phase}`;
		for (const shown of view.players) {
			const real = game.get(shown.id);
			if (shown.role === undefined || shown.id === me.id) continue;
			const allowed = (!real.alive && showRole) || me.loverId === real.id || (knows(me) && knows(real));
			assert.ok(allowed, `${where} thấy vai của ${shown.id}`);
			if (real.whitewashed && !knows(me) && me.loverId !== real.id) assert.equal(shown.role, 'VILLAGER', where);
		}
		if (me.role === 'CRAZY_WEREWOLF' && me.alive) assert.ok(view.selfRole === 'VILLAGER' && view.selfTeam === 'VILLAGE' && view.privateInfo.allies.length === 0, where);
		if (view.phase === 'NIGHT_SLEEP') assert.ok(view.options.length === 0 && view.remainingMs === null, where);
		else if (game.phase.startsWith('NIGHT_') && !game.options(me.id).length) assert.ok(game.phase === 'NIGHT_WOLF' ? game.isPack(me) || me.role === 'LITTLE_GIRL' : true, where);
		if (!game.isPack(me)) assert.equal(view.privateInfo.wolf, null, where);
		if (me.role !== 'WITCH') assert.equal(view.privateInfo.witch, null, where);
		assert.equal(view.gameOver, null);
	}
}
