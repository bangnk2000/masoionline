<script lang="ts">
	import { api, formatDate } from '$lib/api';
	import Avatar from '$lib/components/Avatar.svelte';
	import Modal from '$lib/components/Modal.svelte';
	import { winnerText } from '$lib/text';
	import { ROLES, TEAM_NAME, type Role, type Team } from '$shared/roles';
	import type { Winner } from '$shared/types';

	interface Stats { id: string; name: string; avatar: string | null; rating: number; games: number; wins: number; kills: number; saves: number; createdAt: number }
	interface Detail extends Stats {
		teams: { team: Team; games: number; wins: number }[];
		recent: { id: string; winner: Winner; rounds: number; endedAt: number; role: Role; won: number; survived: number; kills: number; saves: number; delta: number }[];
	}
	const CATEGORIES = { rating: 'Điểm', wins: 'Ván thắng', saves: 'Lượt cứu', kills: 'Hạ gục' } as const;
	let category = $state<keyof typeof CATEGORIES>('rating');
	let detail = $state<Detail | null>(null);
	let error = $state('');
	const rows = $derived(api<Stats[]>(`leaderboard?category=${category}`));

	async function open(id: string) {
		error = '';
		try {
			detail = await api<Detail>(`players/${id}`);
		} catch (e) {
			error = (e as Error).message;
		}
	}
</script>

<svelte:head><title>Xếp hạng · Ma Sói</title></svelte:head>
<div class="page">
	<header class="row spread"><h1>Bảng xếp hạng</h1><a href="/">Về sảnh</a></header>
	<div class="row" role="group" aria-label="Xếp theo">
		{#each Object.entries(CATEGORIES) as [key, label] (key)}<button aria-pressed={category === key} onclick={() => (category = key as keyof typeof CATEGORIES)}>{label}</button>{/each}
	</div>
	{#if error}<p class="error" role="alert">{error}</p>{/if}
	<div class="panel scroll-x">
		{#await rows}<p class="dim">Đang tải…</p>
		{:then list}
			{#if list.length}
				<table>
					<thead><tr><th class="num">Hạng</th><th>Người chơi</th><th class="num">Điểm</th><th class="num">Ván</th><th class="num">Thắng</th><th class="num">Cứu</th><th class="num">Hạ gục</th></tr></thead>
					<tbody>
						{#each list as p, i (p.id)}
							<tr>
								<td class="num">{i + 1}</td>
								<td><button class="quiet row" onclick={() => open(p.id)}><Avatar name={p.name} src={p.avatar} size={28} />{p.name}</button></td>
								<td class="num">{p.rating}</td><td class="num">{p.games}</td><td class="num">{p.wins}</td><td class="num">{p.saves}</td><td class="num">{p.kills}</td>
							</tr>
						{/each}
					</tbody>
				</table>
			{:else}<p class="dim">Chưa có ván xếp hạng nào. Ván không có bot sẽ được tính.</p>{/if}
		{:catch e}<p class="error" role="alert">{e.message}</p>{/await}
	</div>
</div>

{#if detail}
	<Modal title={detail.name} onclose={() => (detail = null)} wide>
		<p>{detail.rating} điểm · thắng {detail.wins}/{detail.games} ván · tham gia từ {formatDate(detail.createdAt)}</p>
		<p class="row">{#each detail.teams as t (t.team)}<span class={t.team}>{TEAM_NAME[t.team]}: thắng {t.wins}/{t.games}</span>{/each}</p>
		<div class="scroll-x">
			<table>
				<thead><tr><th>Lúc</th><th>Vai trò</th><th>Kết quả</th><th>Bên thắng</th><th class="num">Điểm</th></tr></thead>
				<tbody>
					{#each detail.recent as g (g.id)}
						<tr><td>{formatDate(g.endedAt)}</td><td>{ROLES[g.role].icon} {ROLES[g.role].name}</td><td>{g.won ? 'Thắng' : 'Thua'}, {g.survived ? 'sống sót' : 'đã chết'}</td><td>{winnerText(g.winner)}</td><td class="num">{g.delta > 0 ? '+' : ''}{g.delta}</td></tr>
					{/each}
				</tbody>
			</table>
		</div>
	</Modal>
{/if}
