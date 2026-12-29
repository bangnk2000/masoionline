import { fileURLToPath } from 'node:url';
import { startServer } from './app.ts';

const env = process.env;
const app = await startServer({
	port: Number(env.PORT ?? 3000),
	dbPath: env.DB_PATH ?? 'data/masoi.db',
	staticDir: fileURLToPath(new URL('../build', import.meta.url)),
	adminPassword: env.ADMIN_PASSWORD || null,
	secureCookie: env.COOKIE_SECURE === 'true',
	botsAllowed: env.ALLOW_BOTS !== 'false',
	timeScale: Number(env.TIME_SCALE ?? 1)
});
console.log(`Ma Sói đang chạy ở cổng ${app.port}`);

for (const signal of ['SIGINT', 'SIGTERM'] as const)
	process.once(signal, async () => {
		await app.close();
		process.exit(0);
	});
