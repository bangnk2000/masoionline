<script lang="ts">
	let { name, src, size = 40 }: { name: string; src: string | null; size?: number } = $props();
	const hue = $derived([...name].reduce((h, c) => (h * 31 + c.codePointAt(0)!) % 360, 7));
</script>

<span class="avatar" style:--size="{size}px" style:--hue={hue}>
	{#if src}<img {src} alt="" />{:else}<span aria-hidden="true">{[...name.replace(/^Bot /, '')][0]?.toUpperCase()}</span>{/if}
</span>

<style>
	.avatar {
		width: var(--size);
		height: var(--size);
		flex: none;
		display: inline-grid;
		place-items: center;
		border-radius: 50%;
		overflow: hidden;
		background: hsl(var(--hue) 45% 34%);
		color: #fff;
		font-weight: 700;
		font-size: calc(var(--size) * 0.45);
		line-height: 1;
	}
	img {
		width: 100%;
		height: 100%;
		object-fit: cover;
	}
</style>
