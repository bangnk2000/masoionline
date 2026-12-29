<script lang="ts">
	import { page } from '$app/state';
	import '../app.css';
	import { app, loadUser } from '$lib/client.svelte';

	let { children } = $props();
	void loadUser();

	const inRoom = $derived(page.route.id === '/room/[id]');
	const time = $derived(inRoom && app.game?.phase.startsWith('DAY_') ? 'day' : 'night');
	// Hộp thoại nằm ở lớp trên cùng của trang, nên màu phải đặt ở gốc.
	$effect(() => {
		document.documentElement.dataset.time = time;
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
