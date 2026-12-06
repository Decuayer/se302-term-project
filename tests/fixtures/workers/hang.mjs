// Accepts the run but never answers (used for timeout and cancel).
import { parentPort } from 'node:worker_threads'

parentPort.on('message', () => {})
