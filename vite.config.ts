import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vite';

const target = process.env.SERVER_URL ?? 'http://localhost:3000';

export default defineConfig({
	plugins: [sveltekit()],
	server: {
		proxy: {
			'/api': target,
			'/socket.io': { target, ws: true }
		}
	}
});
