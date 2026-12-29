import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Role } from '../../shared/roles.ts';
import { GameError } from '../game.ts';
import { Table } from './helpers.ts';

const V: Role = 'VILLAGER';
const W: Role = 'WEREWOLF';
const bite = (t: string) => ['wolf:vote', t] as ['wolf:vote', string];

test('Ma Sói: cắn chết, và thắng khi đông bằng số còn lại', () => {
	const t = new Table([W, V, V, V]);
	t.night({ a: bite('b') });
	assert.equal(t.aliveIds, 'acd');
	t.noHang();
	t.night({ a: bite('c') });
	t.morning();
	assert.equal(t.winner, 'WEREWOLF');
	assert.equal(t.winnerIds, 'a');
});
test('Bầy Sói: cần quá nửa phiếu, đổi được phiếu, hết giờ thì bỏ lượt', () => {
	const t = new Table([W, W, V, V, V, V, V]);
	t.timeout();
	t.act('a', bite('c'));
	t.act('b', bite('d'));
	assert.equal(t.game.phase, 'NIGHT_WOLF');
	t.timeout();
	assert.equal(t.aliveIds, 'abcdefg');
	t.noHang();
	t.act('a', bite('c'));
	t.act('b', bite('d'));
	t.act('b', bite('c'));
	assert.equal(t.game.phase, 'DAY_REVEAL');
	assert.ok(!t.alive('c'));
	assert.throws(() => t.act('a', bite('d')), GameError);
});
test('Dân thắng khi treo hết Sói', () => {
	const t = new Table([W, V, V, V]);
	t.night();
	t.hang('a');
	assert.equal(t.winner, 'VILLAGE');
	assert.equal(t.winnerIds, 'bcd');
});
test('Không cắn được đồng đội', () => {
	const t = new Table([W, W, V, V, V]);
	t.timeout();
	assert.throws(() => t.act('a', bite('b')), GameError);
});
test('Sói Trắng: chỉ cắn riêng đêm chẵn, thắng một mình', () => {
	const t = new Table(['WHITE_WEREWOLF', W, V, V, V, V]);
	t.night({ a: bite('c'), b: bite('c') });
	t.noHang();
	t.night({ a: [bite('d'), ['white-wolf:kill', 'b']], b: bite('d') });
	assert.equal(t.aliveIds, 'aef');
	t.hang('e');
	assert.equal(t.winner, 'WHITE_WEREWOLF');
	assert.equal(t.winnerIds, 'a');
});
test('Tiên Tri: soi phe, Sói giả dạng ra Dân, Gián Điệp được báo', () => {
	const t = new Table(['SEER', W, 'ALPHA_WEREWOLF', 'SPY_WEREWOLF', 'SHADOW_WEREWOLF', 'CRAZY_WEREWOLF', 'JESTER', V, V, V, V, V, V, V]);
	const expected: [string, string][] = [['b', 'Ma Sói'], ['c', 'Dân Làng'], ['d', 'Dân Làng'], ['e', 'Dân Làng'], ['f', 'Ma Sói'], ['g', 'Trung Lập']];
	for (const [id, team] of expected) {
		t.night({ a: ['seer:inspect', id] });
		assert.match(t.history('a'), new RegExp(`Soi ${id.toUpperCase()}: Phe ${team}`));
		t.noHang();
	}
	assert.match(t.history('d'), /Tiên Tri vừa soi B/);
});
test('Kết quả soi được trả về ngay cho người soi', () => {
	const t = new Table(['SEER', W, V, V]);
	t.timeout();
	assert.match(t.act('a', ['seer:inspect', 'b'])!, /Phe Ma Sói/);
});
test('Tiên Tri Tập Sự kế thừa sau khi Tiên Tri chết', () => {
	const t = new Table(['SEER', 'APPRENTICE_SEER', W, V, V, V]);
	t.night({ c: bite('a') });
	t.noHang();
	t.night({ b: ['seer:inspect', 'c'] });
	assert.match(t.history('b'), /Soi C: Phe Ma Sói/);
});
test('Sói Hai Mạng: chịu một bình độc, chết ngay khi bị treo', () => {
	const t = new Table(['TOUGH_WEREWOLF', 'WITCH', V, V, V, V]);
	t.night({ b: ['witch:kill', 'a'] });
	assert.ok(t.alive('a'));
	t.hang('a');
	assert.equal(t.winner, 'VILLAGE');
});
test('Sói Bé: chết ban đêm thì bầy có thêm một lượt cắn', () => {
	const t = new Table(['WOLF_CUB', W, 'WITCH', V, V, V, V, V]);
	t.night({ c: ['witch:kill', 'a'] });
	assert.ok(!t.alive('a'));
	t.noHang();
	t.night({ b: [bite('d'), bite('e')] });
	assert.equal(t.aliveIds, 'bcfgh');
	t.noHang();
	t.night({ b: bite('f') });
	assert.equal(t.aliveIds, 'bcgh', 'lượt cắn thêm chỉ có một đêm');
});
test('Sói Bé: bị treo cổ thì phe Sói thắng, Yêu Tinh còn sống thắng cùng', () => {
	const t = new Table(['WOLF_CUB', W, V, V, V, 'DEMON']);
	t.night();
	t.hang('a');
	assert.equal(t.winner, 'WEREWOLF');
	assert.equal(t.winnerIds, 'abf');
});
test('Phù Thủy Sói: khiên chặn treo cổ, khóa chặn kỹ năng', () => {
	const t = new Table(['WOLF_WITCH', W, V, V, V, V]);
	t.night({ a: ['wolf-witch:shield', 'b'] });
	t.hang('b');
	assert.ok(t.alive('b'));
	const u = new Table(['WOLF_WITCH', 'SEER', V, V, V]);
	u.night({ a: ['wolf-witch:silence', 'b'] });
	assert.equal(u.history('b'), '');
	assert.throws(() => u.act('b', ['seer:inspect', 'a']), GameError);
});
test('Sói Già: chết thì đêm sau phiếu cắn đầu không tính, treo thì khóa một người bỏ phiếu', () => {
	const t = new Table(['OLD_WOLF', W, W, V, V, V, V, V, V]);
	t.night();
	assert.deepEqual(t.game.viewFor('a').privateInfo.allies, []);
	assert.deepEqual(t.game.viewFor('b').privateInfo.allies, ['c']);
	t.hang('a');
	assert.equal(t.game.players.filter((p) => t.game.viewFor(p.id).privateInfo.locked).length, 1);
	assert.ok(['b', 'c'].every((id) => !t.game.viewFor(id).privateInfo.locked), 'chọn seed để bầy không bị khóa');
	t.act('b', bite('d'));
	t.act('c', bite('e'));
	assert.ok(!t.alive('e') && t.alive('d'), 'phiếu đầu của b không tính nên phiếu của c quyết định');
});
test('Sói Điên chỉ thấy mình là Dân, vẫn thắng cùng Sói', () => {
	const t = new Table(['CRAZY_WEREWOLF', W, V, V, V]);
	t.night({ b: bite('c') });
	const v = t.game.viewFor('a');
	assert.equal(v.selfRole, 'VILLAGER');
	assert.equal(v.selfTeam, 'VILLAGE');
	assert.equal(v.players[0].role, 'VILLAGER');
	t.morning();
	assert.equal(t.winner, 'WEREWOLF');
	assert.equal(t.winnerIds, 'ab');
});
test('Sói Tàng Hình cắn riêng, vô hại với Sói', () => {
	const t = new Table(['SHADOW_WEREWOLF', W, V, V, V, V, V]);
	t.night({ a: ['shadow-wolf:kill', 'b'], b: bite('c') });
	assert.equal(t.aliveIds, 'abdefg');
	t.noHang();
	t.night({ a: ['shadow-wolf:kill', 'd'], b: bite('a') });
	assert.equal(t.aliveIds, 'abefg');
});
test('Thợ Săn bắn khi chết; hết giờ thì bắn ngẫu nhiên', () => {
	const t = new Table(['HUNTER', W, V, V, V]);
	t.night({ b: bite('a') });
	t.morning({ a: ['hunter:shoot', 'b'] });
	assert.equal(t.winner, 'VILLAGE');
	const u = new Table(['HUNTER', W, V, V, V, V, V]);
	u.night({ b: bite('a') });
	u.timeout();
	assert.equal(u.game.phase, 'DAY_HUNTER_SHOT');
	u.timeout();
	assert.equal(u.aliveIds.length, 5);
});
for (const [role, type] of [['GUARD', 'guard:protect'], ['DOCTOR', 'doctor:protect']] as const)
	test(`${role}: chặn cắn, không chọn trùng hai đêm, không chặn bình độc`, () => {
		const t = new Table([role, W, 'WITCH', V, V, V]);
		t.night({ a: [type, 'd'], b: bite('d') });
		assert.ok(t.alive('d'));
		assert.equal(t.game.get('a').saves, 1);
		t.noHang();
		assert.ok(!t.game.options('a')[0].targets!.includes('d'));
		t.night({ a: [type, 'e'], c: ['witch:kill', 'e'] });
		assert.ok(!t.alive('e'));
	});
test('Thầy Bói và Thám Tử', () => {
	const t = new Table(['FORTUNETELLER', 'DETECTIVE', W, V, 'ALPHA_WEREWOLF', V, V]);
	t.night({ a: ['fortune:compare', 'c', 'd'], b: ['detective:investigate', 'd'] });
	assert.match(t.history('a'), /KHÁC phe/);
	assert.match(t.history('b'), /KHÔNG có chức năng/);
	t.noHang();
	t.night({ a: ['fortune:compare', 'c', 'e'], b: ['detective:investigate', 'e'] });
	assert.match(t.history('a'), /CÙNG phe/);
	assert.match(t.history('b'), /E CÓ chức năng/);
	assert.throws(() => new Table(['FORTUNETELLER', W, V]).act('a', ['fortune:compare', 'b', 'b']), GameError);
});
test('Phù Thủy: cứu chính mình, mỗi bình một lần, mỗi đêm một bình', () => {
	const t = new Table(['WITCH', W, V, V, V, V]);
	t.night({ b: bite('a'), a: ['witch:heal'] });
	assert.ok(t.alive('a'));
	t.noHang();
	t.night({ b: bite('c'), a: ['witch:kill', 'd'] });
	assert.equal(t.aliveIds, 'abef');
	assert.match(t.history('a'), /bình cứu/);
	t.noHang();
	t.night({ b: bite('e') });
	assert.ok(!t.history('a').match(/bình cứu[\s\S]*bình cứu/));
});
test('Tẩy Trắng: người khác thấy Dân Làng tới hết ván', () => {
	const t = new Table(['WHITEWASHER', W, 'SEER', V, V, V]);
	t.night({ a: ['whitewasher:wash', 'c'], b: bite('c') });
	assert.equal(t.game.viewFor('d').players[2].role, 'VILLAGER');
	assert.equal(t.game.viewFor('c').players[2].role, 'SEER');
	t.hang('b');
	assert.equal(t.game.viewFor('d').players[2].role, 'SEER');
});
test('Pháp Y biết phe gây án', () => {
	const t = new Table(['CORONER', W, V, V, V, V]);
	t.night({ b: bite('c') });
	t.morning({ a: ['coroner:investigate', 'c'] });
	assert.match(t.history('a'), /C chết bởi Phe Ma Sói/);
});
test('Bịt Miệng và Phá Phiếu', () => {
	const t = new Table(['SILENCER', 'VOTE_DISRUPTOR', W, V, V]);
	t.night({ a: ['silencer:silence', 'd'], b: ['vote-disruptor:disrupt', 'e'] });
	while (t.game.phase !== 'DAY_DISCUSSION') t.timeout();
	assert.ok(t.game.isSilenced('d') && t.game.viewFor('a').players[3].isSilenced);
	t.timeout();
	assert.ok(!t.game.isSilenced('d'));
	t.act('e', ['vote', 'd']);
	t.timeout();
	assert.equal(t.game.viewFor('a').voteResult!.tally[0].weight, 0);
	assert.ok(t.alive('d'));
});
test('Cảnh Sát Trưởng: phiếu x2, phá hòa, trao huy hiệu khi chết', () => {
	const t = new Table([V, W, V, V, V, V], { sheriff: true });
	t.night();
	t.timeout();
	for (const id of 'bcdef') t.act(id, ['sheriff:vote', 'a']);
	t.act('a', ['sheriff:vote', 'b']);
	assert.equal(t.game.sheriffId, 'a');
	t.morning();
	assert.equal(t.game.viewFor('a').dayVotes.b, undefined);
	t.act('a', ['vote', 'c']);
	t.act('b', ['vote', 'c']);
	t.act('c', ['vote', 'd']);
	for (const id of 'def') t.act(id, ['vote:skip']);
	assert.equal(t.game.viewFor('a').voteResult!.tally[0].weight, 3);
	assert.equal(t.game.viewFor('a').voteResult!.threshold, 4);
	assert.ok(t.alive('c'));
	t.timeout();
	t.night({ b: bite('a') });
	t.morning({ a: ['sheriff:transfer', 'c'] });
	assert.equal(t.game.sheriffId, 'c');
});
test('Hòa phiếu: phiếu của Cảnh Sát Trưởng quyết định', () => {
	const t = new Table([V, W, V, V, V], { sheriff: true });
	t.night();
	t.timeout();
	for (const id of 'bcde') t.act(id, ['sheriff:vote', 'a']);
	t.timeout();
	t.morning();
	t.act('a', ['vote', 'c']);
	t.act('b', ['vote', 'c']);
	t.act('c', ['vote', 'd']);
	t.act('d', ['vote', 'c']);
	t.act('e', ['vote', 'd']);
	assert.ok(!t.alive('c'));
});
test('Cô Bé: rình thành công, hoặc sập bẫy và bầy mất lượt cắn', () => {
	const t = new Table(['LITTLE_GIRL', W, W, V, V, V, V]);
	t.night({ a: ['little-girl:peek'], b: bite('d'), c: bite('d') });
	assert.match(t.history('a'), /rình thấy/);
	assert.ok(!t.alive('d'));
	t.noHang();
	t.night({ b: [['wolf:trap-peeker', { enabled: true }], bite('e')], a: ['little-girl:peek'], c: bite('e') });
	assert.ok(!t.alive('a') && t.alive('e'));
	t.noHang();
	assert.ok(!t.game.options('b').some((o) => o.type === 'wolf:trap-peeker'), 'bẫy chỉ dùng một lần');
});
test('Thợ Rèn: giáp chặn treo cổ một lần', () => {
	const t = new Table(['BLACKSMITH', W, V, V, V, V]);
	t.night();
	t.morning({ a: ['blacksmith:armor'] });
	t.hang('a');
	assert.ok(t.alive('a'));
	t.night();
	t.hang('a');
	assert.ok(!t.alive('a'));
});
test('Diễn Viên mượn giáp của Thợ Rèn đã chết', () => {
	const t = new Table(['ACTOR', 'BLACKSMITH', W, V, V, V, V]);
	t.night({ c: bite('b') });
	t.morning({ a: [['actor:perform', 'b'], ['blacksmith:armor']] });
	t.noHang();
	t.night({ c: bite('a') });
	assert.ok(t.alive('a'));
});
test('Lãng Khách bị treo thì Dân thắng ngay', () => {
	const t = new Table(['INNOCENT', W, V, V, 'DEMON']);
	t.night();
	t.hang('a');
	assert.equal(t.winner, 'VILLAGE');
	assert.equal(t.winnerIds, 'acde');
	assert.ok(t.alive('a'));
});
test('Già Làng: chịu đòn đầu, bị treo thì Dân mất kỹ năng', () => {
	const t = new Table(['ELDER', W, 'SEER', V, V, V, V]);
	t.night({ b: bite('a') });
	assert.ok(t.alive('a'));
	t.hang('a');
	t.timeout();
	assert.ok(!t.game.options('c').some((o) => o.type === 'seer:inspect'));
	t.night();
	assert.equal(t.history('c'), '');
});
test('Vệ Sĩ chết thay, và chết theo khi chủ bị treo', () => {
	const t = new Table(['BODYGUARD', W, V, V, V, V]);
	t.night({ a: ['bodyguard:protect', 'c'], b: bite('c') });
	assert.equal(t.aliveIds, 'bcdef');
	const u = new Table(['BODYGUARD', W, V, V, V, V, V]);
	u.night({ a: ['bodyguard:protect', 'c'] });
	u.hang('c');
	assert.equal(u.aliveIds, 'bdefg');
});
test('Bé Đào: vắng nhà thì thoát cắn, chết nếu chủ nhà là Sói hoặc chết', () => {
	const t = new Table(['WANDERER', W, V, V, V, V, V]);
	t.night({ a: ['wanderer:visit', 'c'], b: bite('a') });
	assert.ok(t.alive('a'));
	t.noHang();
	t.night({ a: ['wanderer:visit', 'd'], b: bite('d') });
	assert.ok(!t.alive('a') && !t.alive('d'));
	const u = new Table(['WANDERER', W, V, V, V]);
	u.night({ a: ['wanderer:visit', 'b'] });
	assert.ok(!u.alive('a'));
});
test('Cô Gái Hoang Dã hóa Sói đêm sau khi thần tượng chết', () => {
	const t = new Table(['WILD_GIRL', W, V, V, V, V, V]);
	t.night({ a: ['wild-girl:idol', 'c'], b: bite('c') });
	assert.equal(t.game.get('a').team, 'VILLAGE');
	t.noHang();
	assert.equal(t.game.get('a').team, 'WEREWOLF');
	assert.ok(t.game.inWolfChat('a'));
	assert.deepEqual(t.game.viewFor('b').privateInfo.allies, ['a']);
	t.night({ a: bite('d'), b: bite('d') });
	assert.ok(!t.alive('d'));
});
test('Kẻ Cắp chọn một trong hai lá dư và dùng được kỹ năng đêm đầu', () => {
	const t = new Table(['THIEF', W, V, V, 'SEER', 'CUPID'], { seats: 4 });
	t.timeout();
	assert.deepEqual(t.game.options('a')[0].roles, ['SEER', 'CUPID']);
	t.night({ a: [['thief:steal', { role: 'CUPID' }], ['cupid:link', 'c', 'd']] });
	assert.equal(t.game.get('a').role, 'CUPID');
	assert.equal(t.game.get('c').loverId, 'd');
});
test('Hai Kẻ Cắp có hai cặp lá riêng', () => {
	const t = new Table(['THIEF', 'THIEF', W, V, V, 'SEER', 'GUARD', 'WITCH', 'HUNTER'], { seats: 5 });
	t.timeout();
	t.act('a', ['thief:steal', { role: 'GUARD' }]);
	assert.deepEqual(t.game.options('b')[0].roles, ['WITCH', 'HUNTER']);
	t.act('b', ['thief:steal', { role: 'WITCH' }]);
	assert.equal(t.game.get('b').role, 'WITCH');
	assert.equal(t.game.phase, 'NIGHT_GUARD');
});
test('Kẻ Phản Bội thắng khi là người cuối cùng', () => {
	const t = new Table(['TRAITOR', W, 'HUNTER']);
	t.night({ b: bite('c') });
	t.morning({ c: ['hunter:shoot', 'b'] });
	assert.equal(t.winner, 'TRAITOR');
	assert.equal(t.winnerIds, 'a');
});
test('Kẻ Khờ thoát treo một lần, Kẻ Ăn Hại thoát mãi, cả hai mất phiếu', () => {
	const t = new Table(['FOOL', 'IDIOT', W, V, V, V, V]);
	t.night();
	t.hang('a');
	assert.ok(t.alive('a') && !t.game.get('a').canVote);
	t.night();
	t.hang('a');
	assert.ok(!t.alive('a'));
	for (let i = 0; i < 2; i++) {
		t.night();
		t.hang('b');
		assert.ok(t.alive('b'));
	}
	t.night();
	t.hang('c');
	assert.equal(t.winnerIds, 'bdefg');
});
test('Yêu Tinh: nọc phát tác đêm sau, vô hiệu nếu Yêu Tinh chết trước', () => {
	const t = new Table(['DEMON', W, V, V, V, V, V]);
	t.night({ a: ['demon:poison', 'c'] });
	assert.ok(t.alive('c'));
	t.noHang();
	t.night();
	assert.ok(!t.alive('c'));
	const u = new Table(['DEMON', W, V, V, V, V, V]);
	u.night({ a: ['demon:poison', 'c'] });
	u.hang('a');
	u.night();
	assert.ok(u.alive('c'));
});
test('Thần Tình Yêu: chết theo nhau, thắng riêng khi khác phe, thắng cùng Dân', () => {
	const t = new Table(['CUPID', W, V, V, V, V, V]);
	t.night({ a: ['cupid:link', 'c', 'd'], b: bite('c') });
	assert.equal(t.aliveIds, 'abefg');
	t.hang('b');
	assert.equal(t.winnerIds, 'acdefg');
	const u = new Table(['CUPID', W, V, V]);
	u.night({ a: ['cupid:link', 'b', 'c'], b: bite('a') });
	u.hang('d');
	assert.equal(u.winner, 'LOVERS');
	assert.equal(u.winnerIds, 'bc');
});
test('Thợ Săn Độc thoát chết lần đầu', () => {
	const t = new Table(['LONE_HUNTER', W, V, V, V]);
	t.night({ b: bite('a') });
	assert.ok(t.alive('a'));
	t.hang('a');
	assert.ok(!t.alive('a'));
});
test('Quỷ Dữ khóa kỹ năng, kể cả phiếu cắn', () => {
	const t = new Table(['DEMON_LORD', W, 'SEER', V, V]);
	t.night({ a: ['demon-lord:curse', 'b'] });
	assert.equal(t.aliveIds, 'abcde');
	t.noHang();
	t.night({ a: ['demon-lord:curse', 'c'] });
	assert.equal(t.history('c'), '');
});
test('Kẻ Báo Thù bị treo thì không ai thắng', () => {
	const t = new Table(['AVENGER', W, V, V, V]);
	t.night();
	t.hang('a');
	assert.equal(t.winner, 'NO_WINNER');
	assert.equal(t.winnerIds, '');
});
test('Kẻ Thổi Sáo: người bị mê hoặc không bỏ phiếu được, mê hoặc hết thì thắng', () => {
	const t = new Table(['PIED_PIPER', W, V, V, V]);
	t.night({ a: ['pied-piper:enchant', 'b', 'c'] });
	t.morning();
	assert.ok(!t.game.options('b')[0].targets!.includes('a'));
	assert.ok(t.game.options('d')[0].targets!.includes('a'));
	t.noHang();
	t.night({ a: ['pied-piper:enchant', 'd', 'e'] });
	t.morning();
	assert.equal(t.winner, 'PIED_PIPER');
	assert.equal(t.winnerIds, 'a');
});
test('Thần Chết: tính điểm khi đoán đúng, đủ 3 điểm thì thắng', () => {
	const t = new Table(['GRIM_REAPER', W, V, V, V, V, V, V, V]);
	for (const id of 'cde') {
		t.night({ a: ['grim-reaper:reap', id], b: bite(id) });
		if (id !== 'e') t.noHang();
	}
	t.morning();
	assert.equal(t.winner, 'GRIM_REAPER');
});
test('Kẻ Chán Đời thắng ngay khi bị treo', () => {
	const t = new Table(['JESTER', W, V, V, 'JESTER']);
	t.night();
	t.hang('a');
	assert.equal(t.winner, 'JESTER');
	assert.equal(t.winnerIds, 'a');
});
test('Vong Hồn bảo vệ sau khi chết, tối đa 3 lượt', () => {
	const t = new Table(['GHOST', W, V, V, V, V, V]);
	t.night({ b: bite('a') });
	for (let i = 0; i < 3; i++) {
		t.noHang();
		t.night({ a: ['ghost:protect', 'c'], b: bite('c') });
		assert.ok(t.alive('c'));
	}
	t.noHang();
	assert.equal(t.game.get('a').ghostCharges, 0);
	t.night({ b: bite('c') });
	assert.ok(!t.alive('c'));
});
test('Rời ván: bot chơi thay và không được tính thắng', () => {
	const t = new Table([W, V, V, V]);
	t.game.leave('b');
	t.night();
	t.hang('a');
	assert.equal(t.winnerIds, 'cd');
});
test('Giấu bài: thông báo chung không nêu vai của Thợ Săn và Già Làng', () => {
	const logOf = (t: Table) => t.game.viewFor('d').log.map((l) => l.text).join('\n');
	const h = new Table(['HUNTER', W, V, V, V, V], { showRole: false });
	h.night({ b: bite('a') });
	h.morning({ a: ['hunter:shoot', 'c'] });
	assert.match(logOf(h), /A kéo C chết cùng\./);
	assert.doesNotMatch(logOf(h), /Thợ Săn/);
	assert.equal(h.game.viewFor('d').players[0].role, undefined);

	const e = new Table(['ELDER', W, V, V, V, V], { showRole: false });
	e.night();
	e.hang('a');
	assert.match(logOf(e), /Phe Dân mất các kỹ năng chủ động/);
	assert.doesNotMatch(logOf(e), /Già Làng/);
	assert.equal(e.game.viewFor('d').players[0].role, undefined);
});
test('Thợ Săn bị treo cổ vẫn kéo một người chết cùng', () => {
	const t = new Table(['HUNTER', W, V, V, V, V]);
	t.night();
	t.hang('a', { a: ['hunter:shoot', 'c'] });
	assert.equal(t.aliveIds, 'bdef');
});
for (const role of ['ELDER', 'TOUGH_WEREWOLF', 'LONE_HUNTER'] as const)
	test(`Thợ Săn: ${role} không thoát nhờ mạng dự phòng`, () => {
		const t = new Table(['HUNTER', W, role, V, V, V, V]);
		t.night({ b: bite('a'), ...(role === 'TOUGH_WEREWOLF' && { c: bite('a') }) });
		t.morning({ a: ['hunter:shoot', 'c'] });
		assert.ok(!t.alive('c'));
	});
