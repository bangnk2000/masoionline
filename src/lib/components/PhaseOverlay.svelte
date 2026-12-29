<script lang="ts">
	import { PHASE_TEXT } from '$lib/text';
	import type { GameState, Phase } from '$shared/types';

	let { game }: { game: GameState } = $props();

	const FLASH_MS = 2200;
	const NIGHTFALL_MS = 3500;
	/** Các pha mà người không có lượt chỉ biết chờ. */
	const WAITING: Phase[] = ['ROLE_ASSIGN', 'DAY_REVEAL', 'DAY_HUNTER_SHOT', 'DAY_SHERIFF_TRANSFER', 'DAY_CORONER'];
	const DAY_ICON: Partial<Record<Phase, string>> = {
		ROLE_ASSIGN: '🎴', DAY_REVEAL: '🌅', DAY_HUNTER_SHOT: '💥', DAY_SHERIFF_TRANSFER: '⭐', DAY_SHERIFF_ELECTION: '⭐',
		DAY_CORONER: '🔬', DAY_DISCUSSION: '💬', DAY_VOTE: '⚖️', DAY_RESULT: '📜'
	};

	let flash = $state(true);
	let nightfall = $state(true);

	const night = $derived(game.phase.startsWith('NIGHT_'));
	const myTurn = $derived(game.options.length > 0);
	const names = $derived(new Map(game.players.map((p) => [p.id, p.name])));
	const alive = $derived(game.players.find((p) => p.id === game.selfId)!.isAlive);
	// Bầy Sói vẫn cần nhìn phiếu cắn trên bàn sau khi đã chốt.
	const waiting = $derived(!myTurn && (WAITING.includes(game.phase) || (night && !game.privateInfo.wolf)));

	const phaseKey = $derived(`${game.round}:${game.phase}`);
	const nightKey = $derived(night ? game.round : 0);
	$effect(() => {
		void phaseKey;
		flash = true;
		const t = setTimeout(() => (flash = false), FLASH_MS);
		return () => clearTimeout(t);
	});
	$effect(() => {
		nightfall = nightKey > 0;
		const t = setTimeout(() => (nightfall = false), NIGHTFALL_MS);
		return () => clearTimeout(t);
	});

	// Không bao giờ nói vai nào đang thức: người đang ngủ chỉ nhận NIGHT_SLEEP.
	const view = $derived.by(() => {
		const { title, hint } = PHASE_TEXT[game.phase];
		if (night) {
			if (myTurn) return { icon: '👁️', title: 'Đến lượt bạn', hint: `${title}. ${hint}` };
			if (nightfall) return { icon: '🌘', title: `Đêm ${game.round} buông xuống`, hint: 'Cả làng nhắm mắt lại.' };
			return { icon: '🌙', title: 'Làng đang ngủ', hint: 'Đang chờ các vai trò hành động…' };
		}
		const icon = DAY_ICON[game.phase] ?? '☀️';
		if (game.phase === 'ROLE_ASSIGN') return { icon, title, hint: 'Đang chờ mọi người xem bài…' };
		if (game.phase === 'DAY_REVEAL')
			return { icon, title: 'Trời sáng', hint: game.nightDeaths.length ? `Đêm qua ${game.nightDeaths.map((id) => names.get(id)).join(', ')} đã chết.` : 'Đêm qua không ai chết.' };
		if (game.phase === 'DAY_RESULT' && game.voteResult) {
			const { hangedId, survived } = game.voteResult;
			return { icon, title, hint: !hangedId ? 'Không ai bị treo cổ.' : `${names.get(hangedId)} ${survived ? 'thoát án treo.' : 'bị treo cổ.'}` };
		}
		return { icon, title, hint };
	});
</script>

{#if waiting || flash}
	<!-- Lớp tự tắt không chặn chuột, để ai nhanh tay vẫn chọn được người trên bàn. -->
	<div class={['overlay', { waiting }]} role="status">
		{#key view.title}
			<div class="notice">
				<span class="icon" aria-hidden="true">{view.icon}</span>
				<strong>{view.title}</strong>
				<p>{view.hint}</p>
				{#if waiting && game.confirmed}<p class="dim small">{game.confirmed.current}/{game.confirmed.total} người đã sẵn sàng.</p>{/if}
				{#if waiting && night && !alive}<p class="dim small">Bạn đã chết. Hãy trò chuyện ở Cõi âm.</p>{/if}
				{#if waiting && game.phase !== 'DAY_REVEAL'}<span class="dots" aria-hidden="true"><i></i><i></i><i></i></span>{/if}
			</div>
		{/key}
	</div>
{/if}

<style>
	.overlay {
		position: absolute;
		inset: 0;
		z-index: 1;
		border-radius: var(--radius);
		background: color-mix(in srgb, var(--bg) 82%, transparent);
		pointer-events: none;
		animation: fade 0.3s ease-out;
	}
	/* Vẽ lại tranh nền để che kín bàn mà vẫn thấy cảnh. */
	.waiting {
		--veil: color-mix(in srgb, var(--bg) var(--veil-strength), transparent);
		background: linear-gradient(var(--veil), var(--veil)), var(--scene) center / cover no-repeat;
		pointer-events: auto;
	}
	/* Bàn trên điện thoại dài hơn màn hình, nên thông báo bám theo khi cuộn. */
	.notice {
		position: sticky;
		top: 0;
		height: min(100%, 100dvh - 180px);
		padding: 1rem;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 0.5rem;
		text-align: center;
		animation: rise 0.45s ease-out;
	}
	.icon {
		font-size: 4.5rem;
		line-height: 1.1;
	}
	strong {
		font-size: clamp(1.6rem, 4vw, 2.5rem);
		line-height: 1.2;
	}
	.notice p {
		max-width: 44ch;
	}
	.dots {
		display: flex;
		gap: 0.5rem;
		margin-top: 0.5rem;
	}
	.dots i {
		width: 9px;
		height: 9px;
		border-radius: 50%;
		background: var(--accent);
		animation: pulse 1.2s infinite ease-in-out;
	}
	.dots i:nth-child(2) {
		animation-delay: 0.2s;
	}
	.dots i:nth-child(3) {
		animation-delay: 0.4s;
	}
	@keyframes fade {
		from { opacity: 0; }
	}
	@keyframes rise {
		from { opacity: 0; transform: translateY(14px); }
	}
	@keyframes pulse {
		0%, 100% { opacity: 0.25; }
		50% { opacity: 1; }
	}
</style>
