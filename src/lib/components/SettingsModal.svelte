<script lang="ts">
	import { MAX_PLAYERS, DECK_ROLES, ROLES, TEAM_NAME, balanceOf, playersNeeded, validateRoleConfig, type Role, type RoleConfig, type Team } from '$shared/roles';
	import type { RoomSettings } from '$shared/types';
	import Modal from './Modal.svelte';
	import RoleInfo from './RoleInfo.svelte';

	let { initial, submitLabel, onsubmit, onclose }: { initial?: RoomSettings; submitLabel: string; onsubmit: (s: RoomSettings) => Promise<void>; onclose: () => void } = $props();

	const PRESETS: { label: string; config: RoleConfig }[] = [
		{ label: '5 người', config: { WEREWOLF: 1, FORTUNETELLER: 1, VILLAGER: 3 } },
		{ label: '8 người', config: { WEREWOLF: 2, SEER: 1, GUARD: 1, VILLAGER: 4 } },
		{ label: '12 người', config: { WEREWOLF: 2, ALPHA_WEREWOLF: 1, SEER: 1, GUARD: 1, WITCH: 1, HUNTER: 1, CUPID: 1, JESTER: 1, VILLAGER: 3 } },
		{ label: '16 người', config: { WEREWOLF: 3, ALPHA_WEREWOLF: 1, SEER: 1, GUARD: 1, WITCH: 1, HUNTER: 1, ELDER: 1, LITTLE_GIRL: 1, CUPID: 1, JESTER: 1, VILLAGER: 4 } },
		{ label: '20 người', config: { WEREWOLF: 4, ALPHA_WEREWOLF: 1, SEER: 1, GUARD: 1, WITCH: 1, HUNTER: 1, ELDER: 1, LITTLE_GIRL: 1, DETECTIVE: 1, CUPID: 1, JESTER: 1, VILLAGER: 6 } }
	];
	// svelte-ignore state_referenced_locally
	let settings = $state<RoomSettings>(
		initial
			? $state.snapshot(initial)
			: { name: 'Làng Mới', requiresApproval: false, hasSheriff: false, showRoleAfterAction: false, viewMode: 'ellipse', dayDiscussionSeconds: 90, roleConfig: { ...PRESETS[0].config } }
	);
	let team = $state<Team>('WEREWOLF');
	let search = $state('');
	let detail = $state<Role | null>(null);
	let error = $state('');
	let busy = $state(false);

	const shown = $derived(DECK_ROLES.filter((r) => (search.trim() ? ROLES[r].name.toLowerCase().includes(search.trim().toLowerCase()) : ROLES[r].team === team)));
	const need = $derived(playersNeeded(settings.roleConfig));
	const balance = $derived(balanceOf(settings.roleConfig));
	const invalid = $derived(validateRoleConfig(settings.roleConfig));
	const countOf = (t: Team) => DECK_ROLES.reduce((n, r) => n + (ROLES[r].team === t ? (settings.roleConfig[r] ?? 0) : 0), 0);

	function change(role: Role, delta: number) {
		const next = (settings.roleConfig[role] ?? 0) + delta;
		if (next <= 0) delete settings.roleConfig[role];
		else settings.roleConfig[role] = next;
	}
	async function submit(e: SubmitEvent) {
		e.preventDefault();
		busy = true;
		error = '';
		try {
			await onsubmit($state.snapshot(settings));
		} catch (err) {
			error = (err as Error).message;
		}
		busy = false;
	}
</script>

<Modal title={initial ? 'Cài đặt phòng' : 'Tạo phòng'} {onclose} wide>
	<form onsubmit={submit} class="stack">
		<div class="columns">
			<div class="stack">
				<label class="stack tight">Tên phòng <input bind:value={settings.name} maxlength="24" /></label>
				<label class="stack tight">
					<span>Thời gian thảo luận: <strong>{settings.dayDiscussionSeconds} giây</strong></span>
					<input type="range" min="30" max="300" step="15" bind:value={settings.dayDiscussionSeconds} />
				</label>
				<label class="stack tight">
					Bàn chơi
					<select bind:value={settings.viewMode}><option value="ellipse">Quanh bàn</option><option value="card">Lưới thẻ</option></select>
				</label>
				<label class="check"><input type="checkbox" bind:checked={settings.requiresApproval} /> Duyệt người vào phòng</label>
				<label class="check"><input type="checkbox" bind:checked={settings.hasSheriff} /> Bầu Cảnh Sát Trưởng</label>
				<label class="check"><input type="checkbox" bind:checked={settings.showRoleAfterAction} /> Lật bài khi chết</label>
			</div>

			<div class="stack">
				<div class="row">
					<span class="dim small">Bộ bài mẫu:</span>
					{#each PRESETS as p (p.label)}<button type="button" onclick={() => (settings.roleConfig = { ...p.config })}>{p.label}</button>{/each}
				</div>
				<div class="row" role="group" aria-label="Lọc theo phe">
					{#each ['WEREWOLF', 'VILLAGE', 'NEUTRAL'] as const as t (t)}
						<button type="button" aria-pressed={!search && team === t} onclick={() => ((team = t), (search = ''))}>{TEAM_NAME[t].replace('Phe ', '')} ({countOf(t)})</button>
					{/each}
				</div>
				<input type="search" placeholder="Tìm vai trò" aria-label="Tìm vai trò" bind:value={search} />
				<ul class="roles">
					{#each shown as r (r)}
						{const n = $derived(settings.roleConfig[r] ?? 0)}
						<li class={{ chosen: n > 0 }}>
							<button type="button" class="quiet name" onclick={() => (detail = r)} title="Xem mô tả"><span aria-hidden="true">{ROLES[r].icon}</span> {ROLES[r].name}</button>
							<button type="button" class="step" onclick={() => change(r, -1)} disabled={!n} aria-label="Bớt {ROLES[r].name}">−</button>
							<output>{n}</output>
							<button type="button" class="step" onclick={() => change(r, 1)} disabled={need >= MAX_PLAYERS && r !== 'THIEF'} aria-label="Thêm {ROLES[r].name}">+</button>
						</li>
					{:else}<li class="dim">Không có vai trò nào khớp.</li>{/each}
				</ul>
			</div>
		</div>
		<div class="row spread">
			<p>
				<strong>{need} người chơi</strong>
				<span class="dim">· {Math.abs(balance) <= 2 ? 'Cân bằng' : balance < 0 ? 'Nghiêng về Sói' : 'Nghiêng về Dân'} ({balance > 0 ? '+' : ''}{balance})</span>
				{#if settings.roleConfig.THIEF}<br /><span class="dim small">Mỗi Kẻ Cắp cần thêm hai lá bài dư.</span>{/if}
			</p>
			<button class="primary" disabled={busy || !!invalid}>{submitLabel}</button>
		</div>
		{#if error || invalid}<p class="error" role="alert">{error || invalid}</p>{/if}
	</form>
</Modal>
{#if detail}<Modal title="Vai trò" onclose={() => (detail = null)}><RoleInfo role={detail} /></Modal>{/if}

<style>
	.columns {
		display: grid;
		gap: 1.25rem;
	}
	@media (min-width: 760px) {
		.columns {
			grid-template-columns: 260px 1fr;
		}
	}
	.tight {
		gap: 0.3rem;
	}
	.check {
		display: flex;
		align-items: center;
		gap: 0.6rem;
		min-height: 32px;
	}
	.roles {
		list-style: none;
		margin: 0;
		padding: 0;
		height: 300px;
		overflow-y: auto;
		border: 1px solid var(--line);
		border-radius: 9px;
	}
	li {
		display: flex;
		align-items: center;
		gap: 0.4rem;
		padding: 0.25rem 0.5rem;
		border-bottom: 1px solid var(--line);
	}
	li.chosen {
		background: var(--raised);
	}
	.name {
		flex: 1;
		min-width: 0;
		text-align: left;
		border-color: transparent;
	}
	.step {
		width: 40px;
		padding: 0;
	}
	output {
		width: 1.5rem;
		text-align: center;
		font-variant-numeric: tabular-nums;
	}
</style>
