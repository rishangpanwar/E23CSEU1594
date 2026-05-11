const defaultConfig = {
	baseUrl: 'http://4.224.186.213/evaluation-service/logs',
	token: '',
	timeoutMs: 6000,
};

let config = { ...defaultConfig };

export function setLoggerConfig(partial) {
	config = { ...config, ...partial };
}

export async function Log(stack, level, pkg, message) {
	const controller = new AbortController();
	const timeout = setTimeout(() => controller.abort(), config.timeoutMs);

	try {
		const response = await fetch(config.baseUrl, {
			method: 'POST',
			headers: {
				'Content-Type': 'application/json',
				Authorization: `Bearer ${config.token}`,
			},
			body: JSON.stringify({ stack, level, package: pkg, message }),
			signal: controller.signal,
		});

		const text = await response.text();
		const data = text ? JSON.parse(text) : null;

		if (!response.ok) {
			return {
				ok: false,
				status: response.status,
				error: typeof data === 'string' ? data : JSON.stringify(data),
			};
		}

		return { ok: true, status: response.status, data };
	} catch (error) {
		const messageText = error instanceof Error ? error.message : 'unknown error';
		return { ok: false, error: messageText };
	} finally {
		clearTimeout(timeout);
	}
}
