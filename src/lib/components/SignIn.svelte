<script lang="ts">
	import { isValidName } from '$shared/types';
	let { onsubmit }: { onsubmit: (name: string) => Promise<void> } = $props();
	let name = $state('');
	let error = $state('');
	let busy = $state(false);

	async function submit(e: SubmitEvent) {
		e.preventDefault();
		busy = true;
		error = '';
		try {
			await onsubmit(name);
		} catch (err) {
			error = (err as Error).message;
		}
		busy = false;
	}
</script>

<main>
	<form class="panel stack" onsubmit={submit}>
		<h1>🐺 Ma Sói</h1>
		<p>Đêm nay trong làng có sói. Bạn tên gì?</p>
		<label class="stack">Tên hiển thị <input bind:value={name} maxlength="12" autocomplete="nickname" /></label>
		<p class="dim small">Tên dài 2 đến 12 ký tự. Trình duyệt này sẽ nhớ bạn, không cần mật khẩu.</p>
		{#if error}<p class="error" role="alert">{error}</p>{/if}
		<button class="primary" disabled={busy || !isValidName(name)}>Vào làng</button>
	</form>
</main>

<style>
	main {
		min-height: 100dvh;
		display: grid;
		place-items: center;
		padding: 1rem;
	}
	form {
		width: min(380px, 100%);
		padding: 1.5rem;
	}
</style>
