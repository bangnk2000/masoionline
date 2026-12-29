<script lang="ts">
	import { copy } from '$lib/api';
	import { app, attempt, leaveRoom, send, toast } from '$lib/client.svelte';
	import { ROLES, type Role } from '$shared/roles';
	import type { RoomInfo } from '$shared/types';
	import Avatar from './Avatar.svelte';
	import Chat from './Chat.svelte';
	import Modal from './Modal.svelte';
	import RoleInfo from './RoleInfo.svelte';
	import SettingsModal from './SettingsModal.svelte';

	let { room }: { room: RoomInfo } = $props();
	let editing = $state(false);
	let detail = $state<Role | null>(null);

	const me = $derived(room.players.find((p) => p.id === app.user?.id));
	const missing = $derived(room.capacity - room.players.length);
	const waiting = $derived(room.players.filter((p) => !p.isReady));
	const deck = $derived(Object.entries(room.settings.roleConfig) as [Role, number][]);
	const status = $derived(missing > 0 ? `Còn thiếu ${missing} người.` : waiting.length ? `Đang chờ ${waiting.map((p) => p.name).join(', ')} sẵn sàng.` : 'Đã đủ người và sẵn sàng.');
	const share = async () => toast((await copy(location.href)) ? 'Đã sao chép đường dẫn phòng.' : `Hãy gửi mã phòng ${room.roomId} cho bạn bè.`);
</script>

<div class="page">
	<header class="row spread">
		<div>
			<h1>{room.settings.name}</h1>
			<p class="dim">Mã phòng <strong class="code">{room.roomId}</strong></p>
		</div>
		<div class="row">
			<button onclick={share}>Sao chép đường dẫn</button>
			{#if me?.isHost}
				<button onclick={() => attempt('room:toggleLock')} aria-pressed={room.isLocked}>{room.isLocked ? '🔒 Đang khóa' : '🔓 Đang mở'}</button>
				<button onclick={() => (editing = true)}>Cài đặt</button>
			{/if}
			<button class="quiet" onclick={leaveRoom}>Thoát phòng</button>
		</div>
	</header>

	{#if room.joinRequests.length}
		<section class="panel stack" aria-label="Yêu cầu vào phòng">
			<div class="row spread">
				<h2>Yêu cầu vào phòng</h2>
				<div class="row">
					<button onclick={() => attempt('room:respondAllJoinRequests', { approve: true })}>Duyệt tất cả</button>
					<button class="quiet" onclick={() => attempt('room:respondAllJoinRequests', { approve: false })}>Từ chối tất cả</button>
				</div>
			</div>
			{#each room.joinRequests as r (r.id)}
				<div class="row spread">
					<span class="row"><Avatar name={r.name} src={r.avatar} size={32} /> {r.name}</span>
					<span class="row">
						<button class="primary" onclick={() => attempt('room:respondJoinRequest', { candidateId: r.id, approve: true })}>Duyệt</button>
						<button onclick={() => attempt('room:respondJoinRequest', { candidateId: r.id, approve: false })}>Từ chối</button>
					</span>
				</div>
			{/each}
		</section>
	{/if}

	<div class="columns">
		<div class="stack">
			<section class="panel stack">
				<h2>Người chơi ({room.players.length}/{room.capacity})</h2>
				<ul class="players">
					{#each room.players as p (p.id)}
						<li>
							<Avatar name={p.name} src={p.avatar} />
							<span class="who">{p.name} {#if p.isHost}<span class="dim small">Chủ phòng</span>{/if}</span>
							<span class={['small', { dim: !p.isReady }]}>{!p.isConnected ? 'Mất kết nối' : p.isReady ? 'Sẵn sàng' : 'Chưa sẵn sàng'}</span>
							{#if me?.isHost && !p.isHost}<button class="quiet kick" aria-label="Mời {p.name} ra khỏi phòng" onclick={() => attempt('room:kick', { playerId: p.id })}>✕</button>{/if}
						</li>
					{/each}
				</ul>
				<div class="row">
					{#if me?.isHost}
						<button class="primary" disabled={missing !== 0 || waiting.length > 0} onclick={() => attempt('room:start')}>Bắt đầu</button>
						{#if room.botsAllowed}<button disabled={missing <= 0} onclick={() => attempt('room:addBot')}>Thêm bot</button>{/if}
					{:else}
						<button class="primary" onclick={() => attempt('room:ready')}>{me?.isReady ? 'Hủy sẵn sàng' : 'Sẵn sàng'}</button>
					{/if}
					<span class="dim">{status}</span>
				</div>
				{#if room.players.some((p) => p.isBot)}<p class="dim small">Ván có bot không tính vào bảng xếp hạng.</p>{/if}
			</section>
			<section class="panel stack">
				<h2>Bộ bài</h2>
				<div class="row">
					{#each deck as [r, n] (r)}<button onclick={() => (detail = r)}><span aria-hidden="true">{ROLES[r].icon}</span> {ROLES[r].name}{n > 1 ? ` ×${n}` : ''}</button>{/each}
				</div>
				<p class="dim small">
					Thảo luận {room.settings.dayDiscussionSeconds} giây · {room.settings.hasSheriff ? 'Có' : 'Không có'} Cảnh Sát Trưởng · {room.settings.showRoleAfterAction ? 'Lật bài khi chết' : 'Giấu bài khi chết'}
				</p>
			</section>
		</div>
		<div class="panel chat"><Chat /></div>
	</div>
</div>

{#if editing}
	<SettingsModal
		initial={room.settings}
		submitLabel="Lưu"
		onclose={() => (editing = false)}
		onsubmit={async (settings) => {
			await send('room:updateSettings', { settings });
			editing = false;
		}}
	/>
{/if}
{#if detail}<Modal title="Vai trò" onclose={() => (detail = null)}><RoleInfo role={detail} /></Modal>{/if}

<style>
	.columns {
		display: grid;
		gap: 1.25rem;
	}
	.chat {
		height: 440px;
	}
	@media (min-width: 860px) {
		.columns {
			grid-template-columns: 1fr 340px;
		}
		.chat {
			height: 560px;
		}
	}
	.code {
		color: var(--ink);
		letter-spacing: 0.1em;
	}
	.players {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	li {
		display: flex;
		align-items: center;
		gap: 0.75rem;
		min-height: 56px;
		border-bottom: 1px solid var(--line);
	}
	.who {
		flex: 1;
	}
	.kick {
		width: 40px;
		padding: 0;
	}
</style>
