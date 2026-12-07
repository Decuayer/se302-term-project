/**
 * @file config.ts
 * @module main
 *
 * Responsibility: Main-process settings that are not scheduling rules (those live in
 * src/core/config/defaults.ts and belong to the whole team, T-0).
 *
 * Owner: Demir Cücü (Electron Platform & IPC) - D1-4
 * References: SRS NFR-02, FR-09, docs/md/decisions.md (D-05)
 */

/**
 * Maximum duration of one scheduling run before the worker is stopped and the run ends
 * with TIMEOUT. The engine target is under 5 s on the sample data (D4-5); 60 s leaves a
 * wide margin for larger inputs and slower machines. Confirmed by T-0 decision D-05
 * (docs/md/decisions.md, 07.12.2026).
 */
export const SCHEDULER_TIMEOUT_MS = 60_000
