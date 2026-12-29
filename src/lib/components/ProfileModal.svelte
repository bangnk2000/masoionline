<script lang="ts">
	import { api, formatDate } from '$lib/api';
	import { app, toast } from '$lib/client.svelte';
	import { isValidName, type User } from '$shared/types';
	import Avatar from './Avatar.svelte';
	import Modal from './Modal.svelte';

	let { user, onclose }: { user: User; onclose: () => void } = $props();
	// svelte-ignore state_referenced_locally
	let name = $state(user.name);
	let image = $state<string | null>(null);
	let error = $state('');
	let busy = $state(false);
	const canRename = $derived(user.nameChangeAvailableAt <= Date.now());

	/** Cắt vuông giữa ảnh và thu về 128×128. */
	async function pick(e: Event & { currentTarget: HTMLInputElement }) {
		const file = e.currentTarget.files?.[0];
		if (!file) return;
		error = '';
		try {
			const bitmap = await createImageBitmap(file);
			const side = Math.min(bitmap.width, bitmap.height);
			const canvas = Object.assign(document.createElement('canvas'), { width: 128, height: 128 });
			canvas.getContext('2d')!.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, 128, 128);
			const webp = canvas.toDataURL('image/webp', 0.8);
			image = webp.startsWith('data:image/webp') ? webp : canvas.toDataURL('image/jpeg', 0.8);
		} catch {
			error = 'Không đọc được tệp ảnh này.';
		}
	}
	async function save(e: SubmitEvent) {
		e.preventDefault();
		busy = true;
		error = '';
		try {
			app.user = await api<User>('profile', { name: name.trim(), ...(image && { image }) });
			toast('Đã lưu hồ sơ. Phòng đang mở sẽ cập nhật ở lần vào sau.');
			onclose();
		} catch (err) {
			error = (err as Error).message;
		}
		busy = false;
	}
</script>

<Modal title="Hồ sơ" {onclose}>
	<form class="stack" onsubmit={save}>
		<div class="row">
			<Avatar {name} src={image ?? user.avatar} size={72} />
			<label class="stack">Ảnh đại diện <input type="file" accept="image/*" onchange={pick} /></label>
		</div>
		<label class="stack">Tên hiển thị <input bind:value={name} maxlength="12" disabled={!canRename} /></label>
		<p class="dim small">{canRename ? 'Tên dài 2 đến 12 ký tự và chỉ đổi được 7 ngày một lần.' : `Bạn có thể đổi tên lại từ ${formatDate(user.nameChangeAvailableAt)}.`}</p>
		{#if error}<p class="error" role="alert">{error}</p>{/if}
		<button class="primary" disabled={busy || !isValidName(name)}>Lưu</button>
	</form>
</Modal>
