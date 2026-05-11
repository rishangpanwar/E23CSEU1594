import 'dotenv/config';
import { Log, setLoggerConfig } from 'logging_middleware';

const NOTIFICATIONS_API_URL =
	process.env.NOTIFICATIONS_API_URL ||
	'http://4.224.186.213/evaluation-service/notifications';

const WEIGHT = {
	Placement: 3,
	Result: 2,
	Event: 1,
};

function parseTimestamp(value) {
	return new Date(value).getTime();
}

function score(notification) {
	const weight = WEIGHT[notification.Type] || 0;
	return weight * 1_000_000_000_000 + parseTimestamp(notification.Timestamp);
}

class MinHeap {
	constructor(limit) {
		this.items = [];
		this.limit = limit;
	}

	peek() {
		return this.items[0] || null;
	}

	push(item) {
		this.items.push(item);
		this.bubbleUp(this.items.length - 1);
		if (this.items.length > this.limit) {
			this.pop();
		}
	}

	pop() {
		if (this.items.length === 0) return null;
		if (this.items.length === 1) return this.items.pop();
		const top = this.items[0];
		this.items[0] = this.items.pop();
		this.bubbleDown(0);
		return top;
	}

	bubbleUp(index) {
		let idx = index;
		while (idx > 0) {
			const parent = Math.floor((idx - 1) / 2);
			if (this.items[parent].score <= this.items[idx].score) break;
			this.swap(parent, idx);
			idx = parent;
		}
	}

	bubbleDown(index) {
		let idx = index;
		while (true) {
			const left = idx * 2 + 1;
			const right = idx * 2 + 2;
			let smallest = idx;

			if (
				left < this.items.length &&
				this.items[left].score < this.items[smallest].score
			) {
				smallest = left;
			}

			if (
				right < this.items.length &&
				this.items[right].score < this.items[smallest].score
			) {
				smallest = right;
			}

			if (smallest === idx) break;
			this.swap(idx, smallest);
			idx = smallest;
		}
	}

	swap(a, b) {
		[this.items[a], this.items[b]] = [this.items[b], this.items[a]];
	}

	toSortedArrayDesc() {
		return [...this.items].sort((a, b) => b.score - a.score);
	}
}

async function fetchNotifications() {
	const response = await fetch(NOTIFICATIONS_API_URL, {
		headers: {
			Authorization: `Bearer ${process.env.AFFORDMED_ACCESS_TOKEN}`,
		},
	});

	if (!response.ok) {
		const text = await response.text();
		throw new Error(`notifications_api_failed status=${response.status} body=${text}`);
	}

	return response.json();
}

async function main() {
	setLoggerConfig({
		token: process.env.AFFORDMED_ACCESS_TOKEN || '',
	});

	await Log('backend', 'info', 'service', 'priority_inbox_fetch_start');

	const data = await fetchNotifications();
	const heap = new MinHeap(10);

	for (const notification of data.notifications || []) {
		heap.push({
			...notification,
			score: score(notification),
		});
	}

	const top = heap.toSortedArrayDesc();
	await Log(
		'backend',
		'info',
		'service',
		`priority_inbox_ready count=${top.length}`
	);

	console.log('Top 10 priority notifications');
	console.table(
		top.map((item) => ({
			ID: item.ID,
			Type: item.Type,
			Message: item.Message,
			Timestamp: item.Timestamp,
		}))
	);
}

main().catch(async (error) => {
	await Log(
		'backend',
		'error',
		'service',
		`priority_inbox_failed error=${error.message}`
	);
	console.error(error);
	process.exit(1);
});
