// Blocks its own thread with CPU work for BUSY_MS, then posts the result.
import { parentPort } from 'node:worker_threads'
import { RESULT } from './result.mjs'

const BUSY_MS = 1500

parentPort.on('message', (message) => {
  if (message.type !== 'run') return
  const end = Date.now() + BUSY_MS
  let counter = 0
  while (Date.now() < end) counter += 1
  parentPort.postMessage({
    type: 'result',
    payload: { ...RESULT, stats: { ...RESULT.stats, backtrackCount: counter > 0 ? 0 : 1 } },
  })
})
