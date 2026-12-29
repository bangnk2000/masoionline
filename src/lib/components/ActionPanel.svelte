<script lang="ts">
	import { act } from '$lib/client.svelte';
	import { ACTION_TEXT, PHASE_TEXT } from '$lib/text';
	import { ROLES, type Role } from '$shared/roles';
	import type { ActionOption, GameState } from '$shared/types';

	let { game, selected, onsent }: { game: GameState; selected: string[]; onsent: (result: string | null) => void } = $props();
	let busy = $state(false);
	let error = $state('');

	const names = $derived(new Map(game.players.map((p) => [p.id, p.name])));
	const me = $derived(game.players.find((p) => p.id === game.selfId)!);
	const info = $derived(game.privateInfo);
	const count = $derived(Math.max(0, ...game.options.map((o) => o.max ?? 0)));
	const fits = (o: ActionOption) => !o.targets || (selected.length >= o.min! && selected.length <= o.max! && selected.every((t) => o.targets!.includes(t)));

	$effect(() => {
		void game.phase;
		error = '';
	});

	async function run(o: ActionOption, role?: Role) {
		busy = true;
		error = '';
		try {
			onsent(await act(o.type, o.targets ? selected : [], { role, enabled: o.enabled === undefined ? undefined : !o.enabled }));
		} catch (e) {
			error = (e as Error).message;
		}
		busy = false;
	}
</script>

<section class="panel stack" aria-label="Hành động" aria-live="polite">
	<p>{PHASE_TEXT[game.phase].hint}</p>

	{#if info.locked}<p class="error">Kỹ năng của bạn bị khóa đêm nay.</p>{/if}
	{#if game.phase === 'NIGHT_WITCH' && info.witch}
		<p>{info.witch.victimId ? `Bầy Sói vừa cắn ${names.get(info.witch.victimId)}.` : info.witch.heal ? 'Bầy Sói không cắn ai ở lượt đầu.' : 'Bạn đã hết bình cứu nên không biết nạn nhân là ai.'}</p>
	{/if}
	{#if info.wolf}
		<p class="dim small">
			{#if info.wolf.done}Bầy đã xong lượt.{:else}
				Cần {info.wolf.needed} phiếu cho cùng một người.
				{#if info.wolf.slots > 1}Đây là lượt cắn {info.wolf.slot}/{info.wolf.slots}.{/if}
				{#if info.wolf.penalty}Sói Già đã chết nên lá phiếu đầu tiên không được tính.{/if}
			{/if}
		</p>
	{/if}
	{#if game.phase === 'DAY_REVEAL'}
		<p>{game.nightDeaths.length ? `Đêm qua ${game.nightDeaths.map((id) => names.get(id)).join(', ')} đã chết.` : 'Đêm qua không ai chết.'}</p>
	{/if}
	{#if game.phase === 'DAY_RESULT' && game.voteResult}
		{const r = $derived(game.voteResult)}
		<p>
			{#if r.hangedId && r.survived}{names.get(r.hangedId)} bị biểu quyết treo cổ nhưng thoát chết.
			{:else if r.hangedId}{names.get(r.hangedId)} bị treo cổ.
			{:else if r.isTie}Hòa phiếu, không ai bị treo.
			{:else}Không ai đủ {r.threshold} phiếu.{/if}
		</p>
		{#if r.tally.length}<ul class="small">{#each r.tally as t (t.targetId)}<li>{names.get(t.targetId)}: {t.weight} phiếu hợp lệ</li>{/each}</ul>{/if}
	{/if}

	{#if count}
		<p class="dim small">
			{selected.length ? `Đang chọn: ${selected.map((id) => names.get(id)).join(', ')}` : count > 1 ? `Chọn tối đa ${count} người trên bàn.` : 'Chọn một người trên bàn.'}
		</p>
	{/if}
	<div class="row">
		{#each game.options as o (o.type)}
			{#if o.roles}
				{#each o.roles as r, i (i)}<button class="primary" disabled={busy} title={ROLES[r].description} onclick={() => run(o, r)}>{ROLES[r].icon} {ROLES[r].name}</button>{/each}
			{:else}
				<button class={{ primary: !!o.targets || game.options.length === 1 }} disabled={busy || !fits(o)} aria-pressed={o.enabled} onclick={() => run(o)}>
					{ACTION_TEXT[o.type]}{#if o.enabled !== undefined}: {o.enabled ? 'Bật' : 'Tắt'}{/if}
				</button>
			{/if}
		{/each}
	</div>
	{#if game.confirmed}<p class="dim small">{game.confirmed.current}/{game.confirmed.total} người đã sẵn sàng.</p>{/if}
	{#if game.timerSkip}<p class="dim small">{game.timerSkip.current}/{game.timerSkip.required} người muốn kết thúc sớm.</p>{/if}
	{#if !me.isAlive && !game.options.length}<p class="dim">Bạn đã chết. Hãy theo dõi ván đấu và trò chuyện ở Cõi âm.</p>
	{:else if game.phase === 'DAY_VOTE' && !me.canVote}<p class="dim">Bạn đã mất quyền bỏ phiếu.</p>
	{:else if me.hasVoted}<p class="dim">Đã gửi phiếu. Đang chờ những người khác.</p>{/if}
	{#if error}<p class="error" role="alert">{error}</p>{/if}
</section>

<style>
	ul {
		margin: 0;
		padding-left: 1.2rem;
	}
</style>
