<script lang="ts">
	import { page } from '$app/state';
	import { app, closeRoom, openRoom, signIn } from '$lib/client.svelte';
	import GameOver from '$lib/components/GameOver.svelte';
	import GameView from '$lib/components/GameView.svelte';
	import SignIn from '$lib/components/SignIn.svelte';
	import WaitingRoom from '$lib/components/WaitingRoom.svelte';
	import { untrack } from 'svelte';

	const roomId = $derived(page.params.id!.toUpperCase());
	const signedIn = $derived(!!app.user);
	$effect(() => {
		if (!signedIn) return;
		const id = roomId;
		untrack(() => openRoom(id));
		return () => untrack(closeRoom);
	});
</script>

<svelte:head><title>Phòng {roomId} · Ma Sói</title></svelte:head>

{#if !signedIn}
	<SignIn onsubmit={signIn} />
{:else if app.room?.roomId === roomId}
	{#if app.game?.phase === 'GAME_OVER'}<GameOver game={app.game} />
	{:else if app.game}<GameView game={app.game} room={app.room} />
	{:else}<WaitingRoom room={app.room} />{/if}
{:else}
	<div class="page">
		<div class="panel stack">
			{#if app.entry?.status === 'pending'}
				<h1>Đang chờ duyệt</h1>
				<p>Chủ phòng {roomId} sẽ xem yêu cầu của bạn. Hãy giữ trang này mở.</p>
			{:else if app.entry?.status === 'failed'}
				<h1>Không vào được phòng {roomId}</h1>
				<p>{app.entry.message}</p>
			{:else}
				<p role="status">Đang vào phòng {roomId}…</p>
			{/if}
			<div class="row">
				{#if app.entry?.status === 'failed'}<button class="primary" onclick={() => openRoom(roomId)}>Thử lại</button>{/if}
				<a href="/">Về sảnh</a>
			</div>
		</div>
	</div>
{/if}
