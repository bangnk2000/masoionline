<script lang="ts">
	import RoleInfo from '$lib/components/RoleInfo.svelte';
	import { ALL_ROLES, ROLES, TEAM_NAME, type Team } from '$shared/roles';
	const teams: Team[] = ['WEREWOLF', 'VILLAGE', 'NEUTRAL'];
</script>

<svelte:head><title>Vai trò · Ma Sói</title></svelte:head>
<div class="page">
	<header class="row spread"><h1>Vai trò</h1><a href="/">Về sảnh</a></header>
	{#each teams as t (t)}
		<section class="stack">
			<h2 class={t}>{TEAM_NAME[t]}</h2>
			<div class="grid">{#each ALL_ROLES.filter((r) => ROLES[r].team === t) as r (r)}<article class="panel"><RoleInfo role={r} /></article>{/each}</div>
		</section>
	{/each}
</div>

<style>
	.grid {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(300px, 100%), 1fr));
		gap: 0.75rem;
	}
</style>
