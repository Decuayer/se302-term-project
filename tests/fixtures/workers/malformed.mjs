// Replies with a message that does not follow the WorkerResponse protocol.
import { parentPort } from 'node:worker_threads'

parentPort.on('message', () => {
  parentPort.postMessage({ hello: 'world' })
})
