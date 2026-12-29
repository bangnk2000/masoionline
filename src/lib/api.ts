export async function api<T>(path: string, body?: unknown): Promise<T> {
	let res: Response;
	try {
		res = await fetch(`/api/${path}`, body === undefined ? {} : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
	} catch {
		throw new Error('Không kết nối được máy chủ.');
	}
	const json = await res.json().catch(() => null);
	if (!json?.ok) throw new Error(json?.error ?? 'Máy chủ gặp lỗi.');
	return json.data;
}

/** `navigator.clipboard` không có khi mở qua HTTP trong mạng LAN. */
export async function copy(text: string): Promise<boolean> {
	try {
		await navigator.clipboard.writeText(text);
		return true;
	} catch {
		const el = document.createElement('textarea');
		el.value = text;
		el.style.position = 'fixed';
		document.body.append(el);
		el.select();
		const ok = document.execCommand('copy');
		el.remove();
		return ok;
	}
}

export const formatDate = (ms: number) => new Date(ms).toLocaleString('vi-VN', { dateStyle: 'short', timeStyle: 'short' });
