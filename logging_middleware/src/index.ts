export type Stack = 'backend' | 'frontend';
export type Level = 'debug' | 'info' | 'warn' | 'error' | 'fatal';
export type BackendPackage =
	| 'cache'
	| 'controller'
	| 'cron_job'
	| 'db'
	| 'domain'
	| 'handler'
	| 'repository'
	| 'route'
	| 'service'
	| 'auth'
	| 'config'
	| 'middleware'
	| 'utils';
export type FrontendPackage =
	| 'api'
	| 'component'
	| 'hook'
	| 'page'
	| 'state'
	| 'style'
	| 'auth'
	| 'config'
	| 'middleware'
	| 'utils';
export type LogPackage = BackendPackage | FrontendPackage;

export interface LoggerConfig {
	baseUrl: string;
	token: string;
	timeoutMs: number;
}

export interface LogResult {
	ok: boolean;
	status?: number;
	data?: unknown;
	error?: string;
}

const defaultConfig: LoggerConfig = {
	baseUrl: 'http://4.224.186.213/evaluation-service/logs',
	token: '',
	timeoutMs: 6000,
};

let config: LoggerConfig = { ...defaultConfig };

export function setLoggerConfig(partial: Partial<LoggerConfig>) {
	config = { ...config, ...partial };
}

export async function Log(
	stack: Stack,
	level: Level,
	pkg: LogPackage,
	message: string
): Promise<LogResult> {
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
