<script lang="ts">
	import type { Snippet } from 'svelte';
	let { title, onclose, wide = false, children }: { title: string; onclose: () => void; wide?: boolean; children: Snippet } = $props();
	let dialog: HTMLDialogElement;
	$effect(() => {
		dialog.showModal();
		return () => dialog.close();
	});
</script>

<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
<dialog
	bind:this={dialog}
	class={{ wide }}
	aria-label={title}
	oncancel={(e) => {
		// Hủy hộp chọn tệp cũng phát sự kiện này và nổi bọt lên đây.
		if (e.target !== dialog) return;
		e.preventDefault();
		onclose();
	}}
	onclick={(e) => e.target === dialog && onclose()}
>
	<div class="body">
		<header class="row spread">
			<h2>{title}</h2>
			<button class="quiet" onclick={onclose} aria-label="Đóng">✕</button>
		</header>
		{@render children()}
	</div>
</dialog>

<style>
	dialog {
		width: min(480px, calc(100vw - 1.5rem));
		max-height: calc(100dvh - 1.5rem);
		padding: 0;
		border: 1px solid var(--line);
		border-radius: var(--radius);
		background: var(--panel);
		color: var(--ink);
	}
	dialog.wide {
		width: min(880px, calc(100vw - 1.5rem));
	}
	dialog::backdrop {
		background: rgb(5 8 18 / 0.7);
	}
	.body {
		display: grid;
		gap: 1rem;
		padding: 1rem;
	}
</style>
