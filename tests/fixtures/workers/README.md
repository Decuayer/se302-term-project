# Worker fixtures

Small plain-JavaScript worker scripts used by `tests/unit/main/workerManager.test.ts` to
exercise `SchedulerWorkerManager` with real `worker_threads` (success, engine error,
crash, hang, CPU-bound work, malformed replies). They mimic the message protocol of
`src/main/workers/schedulerWorker.ts` (`WorkerRequest` / `WorkerResponse` in
`src/shared/ipcTypes.ts`) without needing a TypeScript loader.
