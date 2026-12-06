/**
 * @file security.ts
 * @module main/ipc
 *
 * Responsibility: Decides whether an IPC call comes from the application's own window.
 * Only the top-level frame of a registered window whose origin is on the allow-list may
 * call the main process (Electron security checklist: "Validate the sender of all IPC
 * messages"). Everything else is rejected with FORBIDDEN.
 *
 * Owner: Demir Cücü (Electron Platform & IPC) - D1-3
 * References: architecture.png (Security & IPC Layer), SRS NFR-02
 */
import type { IpcMainInvokeEvent, WebContents } from 'electron'

/** Origins allowed to call the main process. */
let allowedOrigins: ReadonlySet<string> = new Set()
/** ids of the WebContents of the application's own windows. */
const trustedWebContentsIds = new Set<number>()

/**
 * Sets the renderer origins allowed to use IPC: `app://-` in production (electron-serve)
 * and `http://localhost:<port>` for the Next.js dev server.
 */
export function setAllowedOrigins(origins: readonly string[]): void {
  allowedOrigins = new Set(origins)
}

/** Marks a window's WebContents as trusted until it is destroyed. */
export function trustWebContents(webContents: WebContents): void {
  const { id } = webContents
  trustedWebContentsIds.add(id)
  webContents.once('destroyed', () => {
    trustedWebContentsIds.delete(id)
  })
}

/** True when the event was sent by the top-level frame of a trusted window. */
export function isTrustedSender(event: IpcMainInvokeEvent): boolean {
  const frame = event.senderFrame
  // senderFrame is null when the frame has already navigated away or been destroyed.
  if (!frame) return false
  if (!trustedWebContentsIds.has(event.sender.id)) return false
  if (frame !== event.sender.mainFrame) return false
  return allowedOrigins.has(frame.origin)
}

/** Test helper: forgets every trusted window and origin. */
export function resetIpcSecurity(): void {
  trustedWebContentsIds.clear()
  allowedOrigins = new Set()
}
