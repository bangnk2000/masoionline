<script lang="ts">
	import { page } from '$app/state';
	import '../app.css';
	import day from '$lib/assets/day.png';
	import night from '$lib/assets/night.png';
	import { app, loadUser } from '$lib/client.svelte';

	let { children } = $props();
	void loadUser();

	const inRoom = $derived(page.route.id === '/room/[id]');
	const time = $derived(inRoom && app.game?.phase.startsWith('DAY_') ? 'day' : 'night');
	const scene = $derived.by(() => {
		const game = inRoom ? app.game : null;
		if (!game) return 'lobby';
		if (game.phase !== 'GAME_OVER') return time;
		const winner = game.gameOver?.winner;
		return winner === 'VILLAGE' ? 'village-win' : winner === 'WEREWOLF' ? 'wolf-win' : 'lobby';
	});
	// Tải sẵn để lúc chuyển ngày đêm không bị trống nền.
	$effect(() => {
		if (inRoom) for (const src of [day, night]) new Image().src = src;
	});
	// Hộp thoại nằm ở lớp trên cùng của trang, nên màu phải đặt ở gốc.
	$effect(() => {
		document.documentElement.dataset.time = time;
		document.documentElement.dataset.scene = scene;
	});
</script>

<svelte:head><title>Ma Sói</title></svelte:head>

<div class="app">
	{#if app.loaded}{@render children()}{/if}
	{#if app.user && app.offline}<p class="status" role="status">Đang kết nối lại máy chủ…</p>{/if}
	{#if app.toast}<p class="status" role="status">{app.toast}</p>{/if}
</div>

<style>
	.status {
		position: fixed;
		z-index: 10;
		left: 50%;
		bottom: 1rem;
		transform: translateX(-50%);
		width: max-content;
		max-width: calc(100vw - 2rem);
		padding: 0.6rem 1rem;
		border-radius: 9px;
		background: var(--ink);
		color: var(--bg);
	}
</style>
