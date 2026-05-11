import crypto from 'crypto';
import { Log } from 'logging_middleware';

export function requestLogger(req, res, next) {
	const start = Date.now();
	const requestId = crypto.randomUUID();
	res.setHeader('x-request-id', requestId);

	res.on('finish', () => {
		const durationMs = Date.now() - start;
		const message = `http_request id=${requestId} method=${req.method} path=${req.originalUrl} status=${res.statusCode} durationMs=${durationMs}`;
		Log('backend', 'info', 'middleware', message);
	});

	next();
}
