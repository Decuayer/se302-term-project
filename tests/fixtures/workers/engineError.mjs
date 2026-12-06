// Reports an engine failure the way schedulerWorker.ts does.
import { parentPort } from 'node:worker_threads'

parentPort.on('message', (message) => {
  if (message.type !== 'run') return
  parentPort.postMessage({
    type: 'error',
    payload: {
      code: 'ENGINE_ERROR',
      message: 'The scheduling engine is not available yet (task D4-2).',
    },
  })
})
