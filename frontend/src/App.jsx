import { useEffect, useMemo, useState } from 'react'
import {
	AppBar,
	Alert,
	Box,
	Button,
	Card,
	CardActions,
	CardContent,
	Chip,
	CircularProgress,
	Container,
	CssBaseline,
	Divider,
	FormControl,
	InputLabel,
	MenuItem,
	Select,
	Stack,
	Tab,
	Tabs,
	TextField,
	ThemeProvider,
	Typography,
	createTheme,
} from '@mui/material'
import { Link, Route, Routes, useLocation } from 'react-router-dom'
import { Log, setLoggerConfig } from 'logging_middleware'
import './App.css'

const NOTIFICATIONS_API_URL =
	import.meta.env.VITE_NOTIFICATIONS_API_URL ||
	'http://4.224.186.213/evaluation-service/notifications'

const LOG_API_URL =
	import.meta.env.VITE_AFFORDMED_LOG_URL ||
	'http://4.224.186.213/evaluation-service/logs'

const ACCESS_TOKEN = import.meta.env.VITE_AFFORDMED_ACCESS_TOKEN || ''

const WEIGHTS = {
	Placement: 3,
	Result: 2,
	Event: 1,
}

const theme = createTheme({
	palette: {
		mode: 'light',
		primary: { main: '#b24b2e' },
		secondary: { main: '#2e7d74' },
		background: {
			default: 'transparent',
			paper: '#fffdf8',
		},
		text: {
			primary: '#1c1712',
			secondary: '#524a42',
		},
	},
	typography: {
		fontFamily: '"Space Grotesk", "Segoe UI", sans-serif',
		h1: {
			fontFamily: '"Newsreader", "Times New Roman", serif',
			fontWeight: 600,
		},
		h2: {
			fontFamily: '"Newsreader", "Times New Roman", serif',
			fontWeight: 600,
		},
		h5: {
			fontFamily: '"Newsreader", "Times New Roman", serif',
			fontWeight: 600,
		},
	},
	shape: {
		borderRadius: 16,
	},
})

function readViewed() {
	try {
		const raw = localStorage.getItem('viewed_notifications')
		return raw ? new Set(JSON.parse(raw)) : new Set()
	} catch {
		return new Set()
	}
}

function storeViewed(set) {
	localStorage.setItem('viewed_notifications', JSON.stringify([...set]))
}

async function fetchNotifications({ page, limit, type }) {
	const params = new URLSearchParams()
	params.set('page', String(page))
	params.set('limit', String(limit))
	if (type && type !== 'All') {
		params.set('notification_type', type)
	}

	const response = await fetch(`${NOTIFICATIONS_API_URL}?${params.toString()}`, {
		headers: {
			...(ACCESS_TOKEN ? { Authorization: `Bearer ${ACCESS_TOKEN}` } : {}),
		},
	})

	if (!response.ok) {
		const text = await response.text()
		throw new Error(`notifications_api_failed status=${response.status} body=${text}`)
	}

	return response.json()
}

function NotificationCard({ notification, viewed, onMarkViewed }) {
	return (
		<Card
			className="card-enter"
			variant="outlined"
			sx={{
				borderColor: viewed ? 'rgba(28, 23, 18, 0.08)' : 'rgba(178, 75, 46, 0.35)',
				backgroundColor: viewed ? '#fffdf8' : 'rgba(255, 244, 232, 0.85)',
			}}
		>
			<CardContent>
				<Stack direction="row" spacing={1} alignItems="center" mb={1.5}>
					<Chip label={notification.Type} color="secondary" size="small" />
					{!viewed && <Chip label="New" color="primary" size="small" />}
				</Stack>
				<Typography variant="h6" sx={{ mb: 1 }}>
					{notification.Message}
				</Typography>
				<Typography variant="body2" color="text.secondary">
					{notification.Timestamp}
				</Typography>
			</CardContent>
			<CardActions sx={{ px: 2, pb: 2 }}>
				<Button
					size="small"
					variant={viewed ? 'outlined' : 'contained'}
					onClick={() => onMarkViewed(notification.ID)}
				>
					{viewed ? 'Viewed' : 'Mark as viewed'}
				</Button>
			</CardActions>
		</Card>
	)
}

function AllNotifications() {
	const [page, setPage] = useState(1)
	const [limit, setLimit] = useState(10)
	const [type, setType] = useState('All')
	const [loading, setLoading] = useState(false)
	const [error, setError] = useState('')
	const [data, setData] = useState([])
	const [viewed, setViewed] = useState(() => readViewed())

	useEffect(() => {
		setLoggerConfig({ token: ACCESS_TOKEN, baseUrl: LOG_API_URL })
	}, [])

	useEffect(() => {
		let active = true

		async function load() {
			setLoading(true)
			setError('')
			await Log('frontend', 'info', 'api', `fetch_all page=${page} limit=${limit}`)

			try {
				const response = await fetchNotifications({ page, limit, type })
				if (!active) return
				setData(response.notifications || [])
			} catch (err) {
				if (!active) return
				const message = err instanceof Error ? err.message : 'Unknown error'
				await Log('frontend', 'error', 'api', `fetch_all_failed ${message}`)
				setError(message)
			} finally {
				if (active) setLoading(false)
			}
		}

		load()
		return () => {
			active = false
		}
	}, [page, limit, type])

	const handleMarkViewed = (id) => {
		const next = new Set(viewed)
		next.add(id)
		setViewed(next)
		storeViewed(next)
	}

	return (
		<Box sx={{ mt: 4 }}>
			<Stack spacing={3}>
				<Stack direction={{ xs: 'column', md: 'row' }} spacing={2} alignItems="center">
					<FormControl sx={{ minWidth: 160 }} size="small">
						<InputLabel id="all-type-label">Type</InputLabel>
						<Select
							labelId="all-type-label"
							value={type}
							label="Type"
							onChange={(event) => setType(event.target.value)}
						>
							{['All', 'Placement', 'Result', 'Event'].map((item) => (
								<MenuItem key={item} value={item}>
									{item}
								</MenuItem>
							))}
						</Select>
					</FormControl>
					<TextField
						label="Items per page"
						type="number"
						size="small"
						value={limit}
						onChange={(event) =>
							setLimit(Math.min(10, Math.max(5, Number(event.target.value || 10))))
						}
						inputProps={{ min: 5, max: 10 }}
						sx={{ maxWidth: 180 }}
					/>
					<Stack direction="row" spacing={1}>
						<Button
							variant="outlined"
							disabled={page === 1}
							onClick={() => setPage((prev) => Math.max(1, prev - 1))}
						>
							Previous
						</Button>
						<Button variant="contained" onClick={() => setPage((prev) => prev + 1)}>
							Next
						</Button>
					</Stack>
				</Stack>

				{loading && (
					<Box sx={{ display: 'flex', justifyContent: 'center', py: 4 }}>
						<CircularProgress />
					</Box>
				)}

				{error && <Alert severity="error">{error}</Alert>}

				<Stack spacing={2}>
					{data.map((notification) => (
						<NotificationCard
							key={notification.ID}
							notification={notification}
							viewed={viewed.has(notification.ID)}
							onMarkViewed={handleMarkViewed}
						/>
					))}
				</Stack>
			</Stack>
		</Box>
	)
}

function PriorityInbox() {
	const [limit, setLimit] = useState(10)
	const [type, setType] = useState('All')
	const [loading, setLoading] = useState(false)
	const [error, setError] = useState('')
	const [data, setData] = useState([])
	const [viewed, setViewed] = useState(() => readViewed())

	const scored = useMemo(() => {
		return [...data]
			.map((item) => ({
				...item,
				score: (WEIGHTS[item.Type] || 0) * 1_000_000_000_000 + new Date(item.Timestamp).getTime(),
			}))
			.sort((a, b) => b.score - a.score)
			.slice(0, limit)
	}, [data, limit])

	useEffect(() => {
		let active = true

		async function load() {
			setLoading(true)
			setError('')
			await Log('frontend', 'info', 'api', `fetch_priority limit=10 type=${type}`)

			try {
				const response = await fetchNotifications({ page: 1, limit: 10, type })
				if (!active) return
				setData(response.notifications || [])
			} catch (err) {
				if (!active) return
				const message = err instanceof Error ? err.message : 'Unknown error'
				await Log('frontend', 'error', 'api', `fetch_priority_failed ${message}`)
				setError(message)
			} finally {
				if (active) setLoading(false)
			}
		}

		load()
		return () => {
			active = false
		}
	}, [type])

	const handleMarkViewed = (id) => {
		const next = new Set(viewed)
		next.add(id)
		setViewed(next)
		storeViewed(next)
	}

	return (
		<Box sx={{ mt: 4 }}>
			<Stack spacing={3}>
				<Stack direction={{ xs: 'column', md: 'row' }} spacing={2} alignItems="center">
					<FormControl sx={{ minWidth: 160 }} size="small">
						<InputLabel id="priority-type-label">Type</InputLabel>
						<Select
							labelId="priority-type-label"
							value={type}
							label="Type"
							onChange={(event) => setType(event.target.value)}
						>
							{['All', 'Placement', 'Result', 'Event'].map((item) => (
								<MenuItem key={item} value={item}>
									{item}
								</MenuItem>
							))}
						</Select>
					</FormControl>
					<TextField
						label="Top N"
						type="number"
						size="small"
						value={limit}
						onChange={(event) =>
							setLimit(Math.min(10, Math.max(5, Number(event.target.value || 10))))
						}
						inputProps={{ min: 5, max: 10 }}
						sx={{ maxWidth: 120 }}
					/>
				</Stack>

				{loading && (
					<Box sx={{ display: 'flex', justifyContent: 'center', py: 4 }}>
						<CircularProgress />
					</Box>
				)}

				{error && <Alert severity="error">{error}</Alert>}

				<Stack spacing={2}>
					{scored.map((notification) => (
						<NotificationCard
							key={notification.ID}
							notification={notification}
							viewed={viewed.has(notification.ID)}
							onMarkViewed={handleMarkViewed}
						/>
					))}
				</Stack>
			</Stack>
		</Box>
	)
}

function useRouteTab() {
	const location = useLocation()
	if (location.pathname.startsWith('/priority')) return 1
	return 0
}

export default function App() {
	const tabIndex = useRouteTab()

	return (
		<ThemeProvider theme={theme}>
			<CssBaseline />
			<Box sx={{ minHeight: '100vh' }}>
				<AppBar
					position="sticky"
					elevation={0}
					sx={{
						backgroundColor: 'rgba(255, 253, 248, 0.92)',
						color: 'text.primary',
						borderBottom: '1px solid rgba(28, 23, 18, 0.08)',
						backdropFilter: 'blur(12px)',
					}}
				>
					<Container maxWidth="lg" sx={{ py: 2 }}>
						<Stack direction={{ xs: 'column', md: 'row' }} spacing={2} alignItems={{ xs: 'flex-start', md: 'center' }}>
							<Box sx={{ flex: 1 }}>
								<Typography variant="h4">Campus Notification Center</Typography>
								<Typography variant="body2" color="text.secondary">
									Real-time updates for placements, results, and campus events.
								</Typography>
							</Box>
							<Tabs
								value={tabIndex}
								textColor="primary"
								indicatorColor="primary"
								sx={{
									'& .MuiTab-root': { fontWeight: 600 },
								}}
							>
								<Tab label="All Notifications" component={Link} to="/" />
								<Tab label="Priority Inbox" component={Link} to="/priority" />
							</Tabs>
						</Stack>
					</Container>
				</AppBar>

				<Container maxWidth="lg" sx={{ pb: 6 }}>
					<Box sx={{ position: 'relative', pt: 6 }}>
						<Box className="hero-sheen" />
						<Stack spacing={2} sx={{ position: 'relative' }}>
							<Typography variant="h2">Stay ahead of campus deadlines.</Typography>
							<Typography variant="body1" color="text.secondary" sx={{ maxWidth: 680 }}>
								Filter by notification type, quickly mark viewed items, and keep your priority inbox focused on what matters most.
							</Typography>
						</Stack>
					</Box>

					<Divider sx={{ my: 4 }} />

					{!ACCESS_TOKEN && (
						<Alert severity="warning" sx={{ mb: 3 }}>
							Missing access token. Set <strong>VITE_AFFORDMED_ACCESS_TOKEN</strong> in frontend/.env to load notifications.
						</Alert>
					)}

					<Routes>
						<Route path="/" element={<AllNotifications />} />
						<Route path="/priority" element={<PriorityInbox />} />
					</Routes>
				</Container>
			</Box>
		</ThemeProvider>
	)
}
