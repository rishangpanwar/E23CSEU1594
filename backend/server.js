import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import { setLoggerConfig, Log } from 'logging_middleware';
import { requestLogger } from './middleware/logger.js';

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());
app.use(requestLogger);

setLoggerConfig({
	token: process.env.AFFORDMED_ACCESS_TOKEN || '',
	baseUrl: process.env.AFFORDMED_LOG_URL || 'http://4.224.186.213/evaluation-service/logs',
});

app.get('/', (req, res) => {
	res.json({ status: 'ok', message: 'Basic Express server running' });
});

app.get('/api/notifications', async (req, res) => {
	try {
		const params = new URLSearchParams();
		if (req.query.page) params.set('page', String(req.query.page));
		if (req.query.limit) params.set('limit', String(req.query.limit));
		if (req.query.notification_type) {
			params.set('notification_type', String(req.query.notification_type));
		}

		const url = `${process.env.NOTIFICATIONS_API_URL}?${params.toString()}`;
		const authHeader = req.get('authorization');
		const response = await fetch(url, {
			headers: {
				Authorization: authHeader || `Bearer ${process.env.AFFORDMED_ACCESS_TOKEN}`,
			},
		});

		if (!response.ok) {
			const text = await response.text();
			await Log(
				'backend',
				'error',
				'service',
				`notifications_proxy_failed status=${response.status} body=${text}`
			);
			return res
				.status(response.status)
				.json({ error: 'notifications_proxy_failed', details: text });
		}

		const data = await response.json();
		await Log('backend', 'info', 'service', 'notifications_proxy_success');
		return res.json(data);
	} catch (error) {
		const message = error instanceof Error ? error.message : 'unknown error';
		await Log('backend', 'error', 'service', `notifications_proxy_error ${message}`);
		return res.status(500).json({ error: 'notifications_proxy_error' });
	}
});

app.post('/echo', (req, res) => {
	res.json({ received: req.body });
});

app.use((req, res) => {
	res.status(404).json({ error: 'Not found' });
});

app.listen(PORT, () => {
	Log('backend', 'info', 'config', `server_started port=${PORT}`);
});

export default app;
