<script lang="ts">
	import { app, attempt } from '$lib/client.svelte';
	import { REACTIONS, type Channel, type ChatMessage } from '$shared/types';
	import { PACK_ROLES } from '$shared/roles';

	const LABEL: Record<Channel, string> = { ALL: 'Chung', WOLF: 'Bầy Sói', DEAD: 'Cõi âm', CUPID: 'Tình nhân' };
	let text = $state('');
	let replyTo = $state<ChatMessage | null>(null);
	let picked = $state<Channel | null>(null);
	let menu = $state<string | null>(null);
	let list: HTMLElement;

	const game = $derived(app.game);
	const playing = $derived(game && game.phase !== 'GAME_OVER');
	const me = $derived(game?.players.find((p) => p.id === game.selfId));
	const night = $derived(!!game?.phase.startsWith('NIGHT_'));
	const channels = $derived.by((): Channel[] => {
		if (!game || !playing || !me) return ['ALL'];
		if (!me.isAlive) return ['ALL', 'DEAD'];
		const out: Channel[] = ['ALL'];
		if (PACK_ROLES.includes(game.selfRole) || game.privateInfo.turnedWolf) out.push('WOLF');
		if (game.privateInfo.lover) out.push('CUPID');
		return out;
	});
	/** Kênh phù hợp với tình huống, dùng khi người chơi chưa tự chọn. */
	const natural = $derived(channels.includes('DEAD') ? 'DEAD' : night && channels.length > 1 ? channels[1] : 'ALL');
	const channel = $derived(picked && channels.includes(picked) ? picked : natural);
	const blocked = $derived.by(() => {
		if (!playing || !me || channel !== 'ALL') return '';
		if (!me.isAlive) return 'Người chết chỉ được đọc kênh này.';
		if (night) return 'Kênh chung đóng vào ban đêm.';
		if (me.isSilenced && game?.phase === 'DAY_DISCUSSION') return 'Bạn bị bịt miệng trong phiên này.';
		return '';
	});
	const messages = $derived(app.chat.filter((m) => m.channel === channel || (game?.phase === 'GAME_OVER' && channel === 'ALL')));

	// Đổi giữa đêm và ngày thì quay về kênh phù hợp.
	$effect(() => {
		void night;
		picked = null;
	});
	$effect(() => {
		void messages.length;
		void channel;
		list.scrollTop = list.scrollHeight;
	});

	async function submit(e: SubmitEvent) {
		e.preventDefault();
		const value = text.trim();
		if (!value || blocked) return;
		if (await attempt('chat:send', { channel, text: value, replyTo: replyTo?.id })) {
			text = '';
			replyTo = null;
		}
	}
</script>

<section class="chat" aria-label="Trò chuyện">
	{#if channels.length > 1}
		<div class="row tabs" role="group" aria-label="Kênh chat">
			{#each channels as c (c)}<button aria-pressed={c === channel} onclick={() => ((picked = c), (replyTo = null))}>{LABEL[c]}</button>{/each}
		</div>
	{/if}
	<div class="messages" bind:this={list} role="log" aria-label="Tin nhắn">
		{#each messages as m (m.id)}
			<div class={['message', { mine: m.senderId === app.user?.id }]}>
				{#if m.replyTo}<p class="quote small">{m.replyTo.senderName}: {m.replyTo.text}</p>{/if}
				<p>
					<strong>{m.senderName}</strong>{#if m.channel !== channel}<span class="dim small"> ({LABEL[m.channel]})</span>{/if}
					<span class="text">{m.text}</span>
				</p>
				<div class="row tools">
					{#each Object.entries(m.reactions) as [emoji, users] (emoji)}
						<button class="chip" aria-pressed={users.includes(app.user?.id ?? '')} disabled={!!blocked} onclick={() => attempt('chat:react', { messageId: m.id, emoji })}>{emoji} {users.length}</button>
					{/each}
					{#if !blocked}
						<button class="chip quiet" aria-label="Thả cảm xúc" aria-expanded={menu === m.id} onclick={() => (menu = menu === m.id ? null : m.id)}>☺</button>
						{#if m.channel === channel}<button class="chip quiet" onclick={() => (replyTo = m)}>Trả lời</button>{/if}
					{/if}
				</div>
				{#if menu === m.id}
					<div class="row tools">
						{#each REACTIONS as emoji (emoji)}
							<button class="chip" onclick={() => ((menu = null), attempt('chat:react', { messageId: m.id, emoji }))}>{emoji}</button>
						{/each}
					</div>
				{/if}
			</div>
		{:else}<p class="dim">Chưa có tin nhắn.</p>{/each}
	</div>
	{#if replyTo}<p class="row spread small"><span class="dim">Trả lời {replyTo.senderName}</span><button class="chip quiet" onclick={() => (replyTo = null)}>Hủy</button></p>{/if}
	<form onsubmit={submit}>
		<input bind:value={text} maxlength="300" placeholder={blocked || `Nhắn ở kênh ${LABEL[channel]}`} aria-label="Tin nhắn" disabled={!!blocked} autocomplete="off" />
		<button class="primary" disabled={!!blocked || !text.trim()}>Gửi</button>
	</form>
</section>

<style>
	.chat {
		display: flex;
		flex-direction: column;
		gap: 0.6rem;
		min-height: 0;
		height: 100%;
	}
	.messages {
		flex: 1;
		min-height: 120px;
		overflow-y: auto;
		display: flex;
		flex-direction: column;
		gap: 0.35rem;
	}
	.message {
		padding: 0.35rem 0.6rem;
		border-radius: 9px;
		overflow-wrap: anywhere;
	}
	.mine {
		background: var(--raised);
	}
	.quote {
		color: var(--dim);
		border-left: 2px solid var(--line);
		padding-left: 0.5rem;
	}
	.tools {
		gap: 0.25rem;
	}
	.chip {
		min-height: 28px;
		padding: 0 0.5rem;
		font-size: 0.8125rem;
	}
	.chip.quiet {
		border-color: transparent;
		color: var(--dim);
	}
	form {
		display: flex;
		gap: 0.5rem;
	}
</style>
