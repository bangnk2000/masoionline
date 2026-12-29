<script lang="ts">
	import { ROLES, TEAM_NAME, type Role } from '$shared/roles';
	let { role }: { role: Role } = $props();
	const meta = $derived(ROLES[role]);
	const level = { basic: 'Cơ bản', intermediate: 'Trung cấp', advanced: 'Nâng cao' };
</script>

<div class="stack">
	<div class="row">
		<span class="icon" aria-hidden="true">{meta.icon}</span>
		<div>
			<h3>{meta.name}</h3>
			<p class="small"><span class={meta.team}>{TEAM_NAME[meta.team]}</span> <span class="dim">· {level[meta.complexity]}</span></p>
		</div>
	</div>
	<p>{meta.description}</p>
	{#if meta.win}<p><strong>Điều kiện thắng:</strong> {meta.win}</p>{/if}
</div>

<style>
	.icon {
		font-size: 2.5rem;
		line-height: 1;
	}
</style>
