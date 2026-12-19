# Security Policy

## Supported Versions

Security fixes are applied to the latest minor release line on `main`:

| Version | Supported                             |
| ------- | ------------------------------------- |
| `1.1.x` | Yes                                   |
| `1.0.x` | Security fixes via upgrade to `1.1.x` |
| `< 1.0` | No (pre-release candidates)           |

## Security Architecture

Exam Scheduler is designed to run **100% offline** on Student Affairs workstations:

- **Sandboxed Renderer:** Electron runs with `contextIsolation: true`, `nodeIntegration: false`, and renderer sandboxing enabled.
- **Typed IPC Boundary:** The preload bridge (`src/main/preload.ts`) exposes only the typed `window.api` contract (`src/shared/ipcTypes.ts`). Every main-process IPC handler verifies the sender frame (`src/main/ipc/security.ts`) and validates all inputs (`src/main/ipc/validators.ts`).
- **No Telemetry or Network Access:** The packaged desktop application makes zero outbound network requests and stores no student data on remote servers.
- **No Plaintext Persistence of Student Rosters:** Imported student, course, classroom, and attendance datasets live strictly in memory for the active session; only non-sensitive UI/algorithm settings are persisted locally.

## Reporting a Vulnerability

If you discover a security vulnerability (for example an IPC validation bypass, path traversal, or dependency issue), **please do not open a public GitHub issue**.

Instead:

1. Use GitHub's **Security > Advisories > Report a vulnerability** workflow on this repository, or contact the project manager (`@Decuayer`) privately.
2. Include a clear description of the issue, affected version, reproduction steps, and potential impact.

We will acknowledge reports within 48 hours and work to release a patched version promptly.
