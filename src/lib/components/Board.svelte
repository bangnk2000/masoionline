<script lang="ts">
	import { ROLES } from '$shared/roles';
	import type { GameState } from '$shared/types';
	import Avatar from './Avatar.svelte';

	let { game, viewMode, selectable, selected, ontoggle }: { game: GameState; viewMode: 'ellipse' | 'card'; selectable: Set<string>; selected: string[]; ontoggle: (id: string) => void } = $props();

	let width = $state(0);
	/** Đông hơn thì ghế trên hình elip đè lên nhau, nên xếp theo viền chữ nhật. */
	const ELLIPSE_MAX = 12;
	/** Số ghế mỗi cạnh dọc của viền, không tính góc. */
	const SIDE = 3;
	const crowded = $derived(game.players.length > ELLIPSE_MAX);
	/** Số ghế cạnh dưới (luôn lẻ để bản thân ngồi chính giữa) và cạnh trên. */
	const bottom = $derived(Math.floor((game.players.length - 2 * SIDE) / 2) | 1);
	const top = $derived(game.players.length - 2 * SIDE - bottom);
	const round = $derived(viewMode === 'ellipse' && width >= (crowded ? Math.max(720, 118 * Math.max(bottom, top)) : 720));
	const info = $derived(game.privateInfo);
	const names = $derived(new Map(game.players.map((p) => [p.id, p.name])));
	const wolfVotes = $derived(info.wolf?.ballots[info.wolf.slot - 1]?.votes ?? []);
	const votesFor = (id: string) =>
		[...Object.entries(game.dayVotes).filter(([, t]) => t === id).map(([v]) => v), ...wolfVotes.filter((v) => v.targetId === id).map((v) => v.voterId)].map((v) => names.get(v));

	/** Đặt người chơi quanh bàn, bản thân luôn ở giữa cạnh dưới. */
	const seats = $derived.by(() => {
		const n = game.players.length;
		const self = game.players.findIndex((p) => p.id === game.selfId);
		if (crowded) {
			// Đi theo chiều kim đồng hồ từ giữa cạnh dưới: sang trái, lên, sang phải, xuống.
			const at = (x: number, row: number) => `left:calc(57px + (100% - 114px) * ${x});top:${10 + (80 * row) / (SIDE + 1)}%`;
			const low = Array.from({ length: bottom }, (_, k) => at(1 - k / (bottom - 1), SIDE + 1));
			const mid = (bottom - 1) / 2;
			const ring = [
				...low.slice(mid),
				...Array.from({ length: SIDE }, (_, k) => at(0, SIDE - k)),
				...Array.from({ length: top }, (_, k) => at(k / (top - 1), 0)),
				...Array.from({ length: SIDE }, (_, k) => at(1, k + 1)),
				...low.slice(0, mid)
			];
			return game.players.map((_, i) => ring[(i - self + n) % n]);
		}
		return game.players.map((_, i) => {
			const angle = Math.PI / 2 + ((i - self) / n) * 2 * Math.PI;
			return `left:${50 + 42 * Math.cos(angle)}%;top:${50 + 39 * Math.sin(angle)}%`;
		});
	});
</script>

<div class={['board', { round, crowded }]} bind:clientWidth={width}>
	{#if round}<div class="table" aria-hidden="true">{game.phase.startsWith('DAY_') ? '☀️' : '🌙'}</div>{/if}
	{#each game.players as p, i (p.id)}
		{const votes = $derived(votesFor(p.id))}
		<button
			class={['seat', { dead: !p.isAlive, can: selectable.has(p.id), self: p.id === game.selfId }]}
			style={round ? seats[i] : ''}
			disabled={!selectable.has(p.id)}
			aria-pressed={selected.includes(p.id)}
			onclick={() => ontoggle(p.id)}
		>
			<span class="face">
				<Avatar name={p.name} src={p.avatar} size={48} />
				{#if !p.isAlive}<span class="skull" aria-hidden="true">☠️</span>{/if}
				{#if votes.length}<span class="votes" title={votes.join(', ')}>{votes.length}<span class="visually-hidden"> phiếu</span></span>{/if}
			</span>
			<span class="name">{p.name}{p.id === game.selfId ? ' (bạn)' : ''}</span>
			<span class="tags small">
				{#if p.role}<span class={ROLES[p.role].team}>{ROLES[p.role].icon} {ROLES[p.role].name}</span>{:else if !p.isAlive}<span class="dim">Đã chết</span>{/if}
				{#if p.id === game.sheriffId}<span title="Cảnh Sát Trưởng">⭐</span>{/if}
				{#if p.id === info.lover?.id}<span title="Người yêu của bạn">❤️</span>{/if}
				{#if p.id === info.wardId}<span title="Người bạn bảo vệ">🪖</span>{/if}
				{#if p.id === info.idolId}<span title="Thần tượng của bạn">🌟</span>{/if}
				{#if info.enchantedIds.includes(p.id)}<span title="Đã bị bạn mê hoặc">🎶</span>{/if}
				{#if p.isSilenced}<span title="Bị bịt miệng">🤐</span>{/if}
				{#if !p.canVote}<span title="Mất quyền bỏ phiếu">🚫</span>{/if}
				{#if p.hasVoted}<span title="Đã bỏ phiếu">✅</span>{/if}
				{#if !p.isConnected}<span title="Mất kết nối">📵</span>{/if}
			</span>
			{#if votes.length}<span class="voters small dim" title={votes.join(', ')}>{votes.join(', ')}</span>{/if}
		</button>
	{/each}
</div>

<style>
	.board {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(104px, 1fr));
		gap: 0.5rem;
	}
	.board.round {
		display: block;
		position: relative;
		height: 100%;
		min-height: 560px;
	}
	.board.round.crowded {
		min-height: 620px;
	}
	.table {
		position: absolute;
		inset: 24% 22%;
		display: grid;
		place-items: center;
		border-radius: 50%;
		border: 1px solid var(--line);
		background: color-mix(in srgb, var(--panel) 45%, transparent);
		font-size: 3rem;
	}
	.seat {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 0.15rem;
		padding: 0.5rem 0.35rem;
		min-width: 0;
		opacity: 1;
		background: var(--panel);
		cursor: default;
	}
	.round .seat {
		position: absolute;
		width: 122px;
		transform: translate(-50%, -50%);
	}
	.round.crowded .seat {
		width: 114px;
	}
	.can {
		cursor: pointer;
		border-color: var(--accent);
	}
	.can:hover {
		background: var(--raised);
	}
	.seat[aria-pressed='true'] {
		background: var(--accent);
		color: var(--on-accent);
	}
	.seat[aria-pressed='true'] :global(*) {
		color: inherit;
	}
	.dead {
		background: color-mix(in srgb, var(--panel) 80%, transparent);
		border-style: dashed;
	}
	.dead .face {
		filter: grayscale(1);
	}
	.self .name {
		font-weight: 700;
	}
	.face {
		position: relative;
		line-height: 0;
	}
	.skull {
		position: absolute;
		inset: auto -6px -4px auto;
		font-size: 1.1rem;
		line-height: 1;
	}
	.votes {
		position: absolute;
		top: -6px;
		right: -10px;
		min-width: 22px;
		padding: 0 5px;
		border-radius: 11px;
		background: var(--danger);
		color: var(--bg) !important;
		font-size: 0.8125rem;
		font-weight: 700;
		line-height: 22px;
	}
	.name {
		max-width: 100%;
		overflow-wrap: anywhere;
		line-height: 1.2;
	}
	.tags {
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: 0 0.25rem;
		line-height: 1.3;
	}
	.voters {
		max-width: 100%;
		line-height: 1.2;
	}
	.round .voters {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
</style>
