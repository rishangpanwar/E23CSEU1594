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
export declare function setLoggerConfig(
	partial: Partial<LoggerConfig>
): void;
export declare function Log(
	stack: Stack,
	level: Level,
	pkg: LogPackage,
	message: string
): Promise<LogResult>;
