<script lang="ts">
	import { api, formatDate } from '$lib/api';
	import Modal from '$lib/components/Modal.svelte';
	import { winnerText } from '$lib/text';
	import { ROLES, type Role } from '$shared/roles';
	import type { LogEntry, Winner } from '$shared/types';

	interface Overview { users: number; games: number; uptime: number; node: string; memoryMb: number; rooms: { roomId: string; name: string; phase: string; round: number; capacity: number; players: { name: string; isBot: boolean; isConnected: boolean }[] }[] }
	interface GameRow { id: string; roomId: string; winner: Winner; reason: string; rounds: number; ranked: number; startedAt: number; endedAt: number; players: number }
	interface GameDetail extends Omit<GameRow, 'players'> { log: LogEntry[]; players: { name: string; role: Role; won: number; survived: number; kills: number; saves: number; delta: number }[] }
	interface UserRow { id: string; name: string; rating: number; createdAt: number; lastSeenAt: number }
	interface Paged<T> { total: number; items: T[] }

	const TABS = { rooms: 'Phòng', games: 'Ván đấu', users: 'Người chơi' } as const;
	let tab = $state<keyof typeof TABS>('rooms');
	let signedIn = $state<boolean | null>(null);
	let password = $state('');
	let error = $state('');
	let overview = $state<Overview | null>(null);
	let games = $state<Paged<GameRow> | null>(null);
	let users = $state<Paged<UserRow> | null>(null);
	let page = $state(1);
	let search = $state('');
	let detail = $state<GameDetail | null>(null);
	let closing = $state<{ roomId: string; name: string } | null>(null);
	let reason = $state('');

	async function load() {
		error = '';
		try {
			overview = await api<Overview>('admin/overview');
			signedIn = true;
			if (tab === 'games') games = await api(`admin/games?page=${page}`);
			if (tab === 'users') users = await api(`admin/users?page=${page}&q=${encodeURIComponent(search)}`);
		} catch (e) {
			if (signedIn) error = (e as Error).message;
			signedIn = signedIn ?? false;
		}
	}
	void load();
	$effect(() => {
		if (!signedIn || tab !== 'rooms') return;
		const t = setInterval(load, 5000);
		return () => clearInterval(t);
	});

	async function guard(fn: () => Promise<unknown>) {
		error = '';
		try {
			await fn();
		} catch (e) {
			error = (e as Error).message;
		}
	}
	const login = (e: SubmitEvent) => {
		e.preventDefault();
		void guard(async () => {
			await api('admin/login', { password });
			password = '';
			await load();
		});
	};
	const logout = () => guard(async () => {
		await api('admin/logout', {});
		signedIn = false;
		overview = null;
	});
	const disband = () => guard(async () => {
		await api(`admin/rooms/${closing!.roomId}/disband`, { reason });
		closing = null;
		reason = '';
		await load();
	});
	function show(next: keyof typeof TABS) {
		tab = next;
		page = 1;
		void load();
	}
	function turn(delta: number) {
		page += delta;
		void load();
	}
	const total = $derived(tab === 'games' ? games?.total : tab === 'users' ? users?.total : undefined);
</script>

<svelte:head><title>Quản trị · Ma Sói</title></svelte:head>
<div class="page">
	<header class="row spread">
		<h1>Quản trị</h1>
		<div class="row"><a href="/">Về sảnh</a>{#if signedIn}<button onclick={logout}>Đăng xuất</button>{/if}</div>
	</header>
	{#if error}<p class="error" role="alert">{error}</p>{/if}

	{#if signedIn === false}
		<form class="panel stack login" onsubmit={login}>
			<label class="stack">Mật khẩu quản trị <input type="password" bind:value={password} autocomplete="current-password" /></label>
			<button class="primary" disabled={!password}>Đăng nhập</button>
		</form>
	{:else if overview}
		<p class="dim">{overview.users} người chơi · {overview.games} ván đã lưu · chạy {Math.floor(overview.uptime / 60)} phút · {overview.memoryMb} MB · Node {overview.node}</p>
		<div class="row" role="group" aria-label="Mục">
			{#each Object.entries(TABS) as [key, label] (key)}<button aria-pressed={tab === key} onclick={() => show(key as keyof typeof TABS)}>{label}</button>{/each}
		</div>
		{#if tab === 'users'}
			<form class="row" onsubmit={(e) => (e.preventDefault(), show('users'))}><input class="search" type="search" bind:value={search} placeholder="Tìm theo tên" aria-label="Tìm theo tên" /><button>Tìm</button></form>
		{/if}
		<div class="panel scroll-x">
			{#if tab === 'rooms'}
				<table>
					<thead><tr><th>Phòng</th><th>Trạng thái</th><th>Người chơi</th><th></th></tr></thead>
					<tbody>
						{#each overview.rooms as r (r.roomId)}
							<tr><td>{r.name} <span class="dim">{r.roomId}</span></td><td>{r.phase}{r.round ? `, vòng ${r.round}` : ''}</td><td class="wrap">{r.players.map((p) => p.name + (p.isConnected ? '' : ' (mất kết nối)')).join(', ')} ({r.players.length}/{r.capacity})</td><td><button onclick={() => (closing = r)}>Giải tán</button></td></tr>
						{:else}<tr><td colspan="4" class="dim">Không có phòng nào.</td></tr>{/each}
					</tbody>
				</table>
			{:else if tab === 'games' && games}
				<table>
					<thead><tr><th>Kết thúc</th><th>Phòng</th><th>Kết quả</th><th class="num">Người</th><th class="num">Vòng</th><th>Xếp hạng</th><th></th></tr></thead>
					<tbody>
						{#each games.items as g (g.id)}
							<tr><td>{formatDate(g.endedAt)}</td><td>{g.roomId}</td><td>{winnerText(g.winner)}</td><td class="num">{g.players}</td><td class="num">{g.rounds}</td><td>{g.ranked ? 'Có' : 'Không'}</td><td><button onclick={() => guard(async () => (detail = await api(`admin/games/${g.id}`)))}>Xem</button></td></tr>
						{:else}<tr><td colspan="7" class="dim">Chưa có ván nào.</td></tr>{/each}
					</tbody>
				</table>
			{:else if tab === 'users' && users}
				<table>
					<thead><tr><th>Tên</th><th class="num">Điểm</th><th>Tạo lúc</th><th>Hoạt động gần nhất</th></tr></thead>
					<tbody>
						{#each users.items as u (u.id)}<tr><td>{u.name}</td><td class="num">{u.rating}</td><td>{formatDate(u.createdAt)}</td><td>{formatDate(u.lastSeenAt)}</td></tr>
						{:else}<tr><td colspan="4" class="dim">Không tìm thấy ai.</td></tr>{/each}
					</tbody>
				</table>
			{/if}
		</div>
		{#if total !== undefined && total > 20}
			<div class="row"><button disabled={page <= 1} onclick={() => turn(-1)}>Trang trước</button><span>Trang {page}/{Math.ceil(total / 20)}</span><button disabled={page * 20 >= total} onclick={() => turn(1)}>Trang sau</button></div>
		{/if}
	{/if}
</div>

{#if closing}
	<Modal title="Giải tán phòng {closing.name}?" onclose={() => (closing = null)}>
		<p>Mọi người sẽ bị đưa về sảnh. Ván đang chơi không được lưu.</p>
		<label class="stack">Lý do hiển thị cho người chơi <input bind:value={reason} maxlength="200" /></label>
		<div class="row"><button class="primary" onclick={disband}>Giải tán</button><button onclick={() => (closing = null)}>Hủy</button></div>
	</Modal>
{/if}
{#if detail}
	<Modal title="{winnerText(detail.winner)}, phòng {detail.roomId}" onclose={() => (detail = null)} wide>
		<p>{detail.reason}</p>
		<ul>{#each detail.players as p, i (i)}<li>{p.name}: {ROLES[p.role].name}, {p.won ? 'thắng' : 'thua'}, {p.survived ? 'sống sót' : 'đã chết'}</li>{/each}</ul>
		<ol class="small">{#each detail.log as e, i (i)}<li>Vòng {e.round}: {e.text}</li>{/each}</ol>
	</Modal>
{/if}

<style>
	.login {
		max-width: 380px;
	}
	.search {
		width: min(260px, 100%);
	}
	.wrap {
		white-space: normal;
		min-width: 200px;
	}
	ul,
	ol {
		margin: 0;
		padding-left: 1.4rem;
	}
</style>
