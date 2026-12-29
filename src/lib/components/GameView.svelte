<script lang="ts">
	import { act, app, leaveRoom, toast } from '$lib/client.svelte';
	import { PHASE_TEXT } from '$lib/text';
	import { ROLES, TEAM_NAME } from '$shared/roles';
	import type { GameState, RoomInfo } from '$shared/types';
	import ActionPanel from './ActionPanel.svelte';
	import Board from './Board.svelte';
	import Chat from './Chat.svelte';
	import Modal from './Modal.svelte';
	import PhaseOverlay from './PhaseOverlay.svelte';
	import RoleInfo from './RoleInfo.svelte';

	let { game, room }: { game: GameState; room: RoomInfo } = $props();
	let tab = $state<'chat' | 'log' | 'mine'>('chat');
	let selected = $state<string[]>([]);
	let result = $state<string | null>(null);
	let showRole = $state(false);
	let leaving = $state(false);
	let now = $state(performance.now());

	const info = $derived(game.privateInfo);
	const role = $derived(ROLES[game.selfRole]);
	const selectable = $derived(new Set(game.options.flatMap((o) => o.targets ?? [])));
	const max = $derived(Math.max(1, ...game.options.map((o) => o.max ?? 1)));
	const left = $derived(app.deadline === null ? null : Math.max(0, Math.ceil((app.deadline - now) / 1000)));
	const alive = $derived(game.players.filter((p) => p.isAlive).length);
	const names = $derived(new Map(game.players.map((p) => [p.id, p.name])));
	const entries = $derived(tab === 'log' ? game.log : info.history);

	$effect(() => {
		const t = setInterval(() => (now = performance.now()), 250);
		return () => clearInterval(t);
	});
	$effect(() => window.scrollTo(0, 0));
	// Sang phase mới thì bỏ lựa chọn cũ.
	$effect(() => {
		void game.phase;
		void game.round;
		void info.wolf?.slot;
		selected = [];
	});
	// Mục tiêu có thể trở nên không hợp lệ giữa chừng.
	const valid = $derived(selected.filter((id) => selectable.has(id)));

	function toggle(id: string) {
		if (valid.includes(id)) selected = valid.filter((x) => x !== id);
		else selected = max === 1 ? [id] : [...valid, id].slice(-max);
	}
	async function ready() {
		try {
			await act('role:confirm');
		} catch (e) {
			toast((e as Error).message);
		}
	}
</script>

<div class="game">
	<header class="panel row spread">
		<div class="row">
			<div>
				<h1>{PHASE_TEXT[game.phase].title}</h1>
				<p class="dim small">{game.round ? `Vòng ${game.round} · ` : ''}Còn sống {alive}/{game.players.length}</p>
			</div>
			{#if left !== null}<span class={['timer', { hurry: left <= 10 }]} role="timer" aria-label="Thời gian còn lại">{Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}</span>{/if}
		</div>
		<div class="row">
			<button onclick={() => (showRole = true)}><span aria-hidden="true">{role.icon}</span> {role.name}</button>
			<button class="quiet" onclick={() => (leaving = true)}>Thoát</button>
		</div>
	</header>

	<main class="layout">
		<div class="table-area"><Board {game} viewMode={room.settings.viewMode} {selectable} selected={valid} ontoggle={toggle} /><PhaseOverlay {game} /></div>
		<div class="actions">
			<ActionPanel
				{game}
				selected={valid}
				onsent={(r) => {
					selected = [];
					result = r;
				}}
			/>
		</div>
		<aside class="panel side">
			<div class="row" role="tablist" aria-label="Bảng thông tin">
				<button role="tab" aria-selected={tab === 'chat'} onclick={() => (tab = 'chat')}>Trò chuyện</button>
				<button role="tab" aria-selected={tab === 'log'} onclick={() => (tab = 'log')}>Nhật ký</button>
				<button role="tab" aria-selected={tab === 'mine'} onclick={() => (tab = 'mine')}>Của tôi</button>
			</div>
			<div class="side-body" role="tabpanel">
				{#if tab === 'chat'}<Chat />
				{:else}
					{#if tab === 'mine'}
						<ul class="facts small">
							<li><span class={game.selfTeam}>{TEAM_NAME[game.selfTeam]}</span></li>
							{#if info.allies.length}<li>Đồng đội Sói: {info.allies.map((id) => names.get(id)).join(', ')}</li>{/if}
							{#if info.lover}<li>Người yêu: {info.lover.name} ({ROLES[info.lover.role].name})</li>{/if}
							{#if info.turnedWolf}<li>Bạn đã hóa Sói.</li>{/if}
							{#if info.becameSeer}<li>Bạn đã kế nghiệp Tiên Tri.</li>{/if}
							{#if info.armor}<li>Bạn đang mặc giáp.</li>{/if}
							{#if info.witch}<li>Bình cứu: {info.witch.heal ? 'còn' : 'hết'} · Bình độc: {info.witch.poison ? 'còn' : 'hết'}</li>{/if}
							{#if info.reaperScore !== null}<li>Điểm Thần Chết: {info.reaperScore}/3</li>{/if}
							{#if info.ghostCharges !== null}<li>Lượt phù hộ còn lại: {info.ghostCharges}</li>{/if}
							{#if info.villageDisabled}<li>Phe Dân đã mất kỹ năng chủ động.</li>{/if}
						</ul>
					{/if}
					<ol class="log">
						{#each [...entries].reverse() as e, i (entries.length - i)}<li><span class="dim small">Vòng {e.round}</span> {e.text}</li>{:else}<li class="dim">Chưa có gì.</li>{/each}
					</ol>
				{/if}
			</div>
		</aside>
	</main>
</div>

{#if game.phase === 'ROLE_ASSIGN' && game.options.length}
	<Modal title="Vai trò của bạn" onclose={ready}>
		<RoleInfo role={game.selfRole} />
		{#if info.allies.length}<p>Đồng đội Sói: <strong>{info.allies.map((id) => names.get(id)).join(', ')}</strong></p>{/if}
		<button class="primary" onclick={ready}>Sẵn sàng</button>
	</Modal>
{/if}
{#if showRole}<Modal title="Vai trò của bạn" onclose={() => (showRole = false)}><RoleInfo role={game.selfRole} /></Modal>{/if}
{#if result}
	<Modal title="Kết quả" onclose={() => (result = null)}>
		<p>{result}</p>
		<button class="primary" onclick={() => (result = null)}>Đã hiểu</button>
	</Modal>
{/if}
{#if leaving}
	<Modal title="Thoát ván đấu?" onclose={() => (leaving = false)}>
		<p>Bot sẽ chơi thay bạn. Bạn không vào lại ván này được và bị tính thua.</p>
		<div class="row"><button class="primary" onclick={leaveRoom}>Thoát ván</button><button onclick={() => (leaving = false)}>Ở lại</button></div>
	</Modal>
{/if}

<style>
	.game {
		padding: 0.75rem;
		display: flex;
		flex-direction: column;
		gap: 0.75rem;
	}
	header {
		padding: 0.5rem 0.75rem;
	}
	h1 {
		font-size: 1.35rem;
	}
	.timer {
		font-size: 1.5rem;
		font-weight: 700;
		font-variant-numeric: tabular-nums;
		padding: 0 0.6rem;
	}
	.hurry {
		color: var(--danger);
	}
	.layout {
		display: grid;
		gap: 0.75rem;
	}
	.table-area {
		position: relative;
		min-height: 320px;
	}
	.side {
		height: 420px;
		display: flex;
		flex-direction: column;
		gap: 0.75rem;
	}
	.side-body {
		flex: 1;
		min-height: 0;
		overflow-y: auto;
	}
	.actions {
		position: sticky;
		bottom: 0.5rem;
		z-index: 1;
	}
	@media (min-width: 1024px) {
		.game {
			height: 100dvh;
			min-height: 740px;
		}
		.layout {
			flex: 1;
			min-height: 0;
			grid-template: auto 1fr / 1fr 360px;
		}
		.table-area {
			grid-row: 1 / 3;
			min-height: 0;
		}
		.side {
			height: auto;
			min-height: 0;
		}
	}
	.log,
	.facts {
		list-style: none;
		margin: 0 0 0.75rem;
		padding: 0;
		display: grid;
		gap: 0.4rem;
	}
</style>
