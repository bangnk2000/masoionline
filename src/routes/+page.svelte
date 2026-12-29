<script lang="ts">
	import { goto } from '$app/navigation';
	import { app, send, signIn, watchLobby } from '$lib/client.svelte';
	import Avatar from '$lib/components/Avatar.svelte';
	import ProfileModal from '$lib/components/ProfileModal.svelte';
	import SettingsModal from '$lib/components/SettingsModal.svelte';
	import SignIn from '$lib/components/SignIn.svelte';
	import type { RoomInfo, RoomSettings } from '$shared/types';

	let creating = $state(false);
	let editing = $state(false);
	let code = $state('');

	$effect(() => (app.user ? watchLobby() : undefined));

	async function create(settings: RoomSettings) {
		const room = await send<RoomInfo>('room:create', { settings });
		await goto(`/room/${room.roomId}`);
	}
	function join(e: SubmitEvent) {
		e.preventDefault();
		if (code.trim()) void goto(`/room/${encodeURIComponent(code.trim().toUpperCase())}`);
	}
</script>

{#if !app.user}
	<SignIn onsubmit={signIn} />
{:else}
	<div class="page">
		<header class="row spread">
			<h1>🐺 Ma Sói</h1>
			<nav class="row">
				<a href="/roles">Vai trò</a>
				<a href="/leaderboard">Xếp hạng</a>
				<button class="row" onclick={() => (editing = true)}><Avatar name={app.user.name} src={app.user.avatar} size={26} /> {app.user.name}</button>
			</nav>
		</header>

		<section class="panel row spread">
			<button class="primary" onclick={() => (creating = true)}>Tạo phòng</button>
			<form class="row join" onsubmit={join}>
				<input bind:value={code} maxlength="5" placeholder="Mã phòng" aria-label="Mã phòng" autocomplete="off" />
				<button disabled={code.trim().length !== 5}>Vào phòng</button>
			</form>
		</section>

		<section class="stack">
			<div class="row spread">
				<h2>Phòng đang mở</h2>
				{#if app.lobby}<span class="dim small">{app.lobby.stats.totalOnline} người trực tuyến</span>{/if}
			</div>
			{#each app.lobby?.rooms ?? [] as r (r.roomId)}
				<a class="panel room" href="/room/{r.roomId}">
					<span><strong>{r.name}</strong> <span class="dim small">{r.roomId} · {r.hostName}</span></span>
					<span class="small dim">{r.isPlaying ? 'Đang chơi' : r.isLocked ? 'Đã khóa' : r.requiresApproval ? 'Cần duyệt' : 'Đang chờ'}</span>
					<span class="count">{r.players}/{r.capacity}</span>
				</a>
			{:else}
				<p class="panel dim">{app.lobby ? 'Chưa có phòng nào. Hãy tạo phòng và gửi đường dẫn cho bạn bè.' : 'Đang tải danh sách phòng…'}</p>
			{/each}
		</section>
	</div>
	{#if creating}<SettingsModal submitLabel="Tạo phòng" onsubmit={create} onclose={() => (creating = false)} />{/if}
	{#if editing}<ProfileModal user={app.user} onclose={() => (editing = false)} />{/if}
{/if}

<style>
	.join input {
		width: 9rem;
		text-transform: uppercase;
	}
	.room {
		display: grid;
		grid-template-columns: 1fr auto auto;
		align-items: center;
		gap: 1rem;
		color: inherit;
		text-decoration: none;
	}
	.room:hover {
		border-color: var(--accent);
	}
	.count {
		font-variant-numeric: tabular-nums;
	}
</style>
