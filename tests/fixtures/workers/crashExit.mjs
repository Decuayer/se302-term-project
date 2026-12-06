// Exits with a non-zero code before posting a result.
import { parentPort } from 'node:worker_threads'

parentPort.on('message', () => {
  process.exit(1)
})
