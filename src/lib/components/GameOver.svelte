<script lang="ts">
	import { app, attempt, leaveRoom } from '$lib/client.svelte';
	import { winnerText } from '$lib/text';
	import { ROLES } from '$shared/roles';
	import type { GameState } from '$shared/types';
	import Avatar from './Avatar.svelte';
	import Chat from './Chat.svelte';

	let { game }: { game: GameState } = $props();
	const over = $derived(game.gameOver!);
	const won = $derived(over.winnerIds.includes(game.selfId));
	const rows = $derived(
		game.players
			.map((p) => ({ ...p, ...over.scores.find((s) => s.id === p.id)!, won: over.winnerIds.includes(p.id) }))
			.sort((a, b) => Number(b.won) - Number(a.won) || b.delta - a.delta)
	);
	const mvp = $derived(game.players.find((p) => p.id === over.mvpId));
	$effect(() => window.scrollTo(0, 0));
</script>

<div class="page">
	<header class="stack">
		<h1>{winnerText(over.winner)}</h1>
		<p>{over.reason}</p>
		<p><strong>{won ? 'Bạn thắng ván này.' : 'Bạn thua ván này.'}</strong> <span class="dim">Xuất sắc nhất: {mvp?.name}.</span></p>
		<div class="row">
			<button class="primary" onclick={() => attempt('room:playAgain')}>Về phòng chờ</button>
			<button class="quiet" onclick={leaveRoom}>Thoát phòng</button>
			{#if !over.ranked}<span class="dim small">Ván có bot nên không tính điểm xếp hạng.</span>{/if}
		</div>
	</header>
	<section class="panel scroll-x">
		<table>
			<thead><tr><th>Người chơi</th><th>Vai trò</th><th>Kết quả</th><th class="num">Hạ gục</th><th class="num">Cứu</th><th class="num">Điểm</th></tr></thead>
			<tbody>
				{#each rows as p (p.id)}
					<tr>
						<td><span class="row"><Avatar name={p.name} src={p.avatar} size={28} />{p.name}</span></td>
						<td class={ROLES[p.role!].team}>{ROLES[p.role!].icon} {ROLES[p.role!].name}</td>
						<td>{p.won ? 'Thắng' : 'Thua'}, {p.isAlive ? 'sống sót' : 'đã chết'}</td>
						<td class="num">{p.kills}</td>
						<td class="num">{p.saves}</td>
						<td class="num">{p.delta > 0 ? '+' : ''}{p.delta}</td>
					</tr>
				{/each}
			</tbody>
		</table>
	</section>
	<div class="columns">
		<section class="panel stack">
			<h2>Diễn biến đầy đủ</h2>
			<ol>{#each over.log as e, i (i)}<li><span class="dim small">Vòng {e.round}</span> {e.text}</li>{/each}</ol>
		</section>
		<div class="panel chat"><Chat /></div>
	</div>
</div>

<style>
	.columns {
		display: grid;
		gap: 1.25rem;
	}
	@media (min-width: 860px) {
		.columns {
			grid-template-columns: 1fr 340px;
		}
	}
	td .row {
		flex-wrap: nowrap;
	}
	ol {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: 0.3rem;
		max-height: 440px;
		overflow-y: auto;
	}
	.chat {
		height: 480px;
	}
</style>
