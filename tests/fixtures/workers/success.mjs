// Posts a burst of progress updates, then the result.
import { parentPort } from 'node:worker_threads'
import { RESULT } from './result.mjs'

parentPort.on('message', (message) => {
  if (message.type !== 'run') return
  for (let percent = 0; percent < 100; percent += 2) {
    parentPort.postMessage({
      type: 'progress',
      payload: { phase: 'searching', percent, message: `${percent}%` },
    })
  }
  parentPort.postMessage({ type: 'result', payload: RESULT })
})
