# Known Issues & Incomplete Features

This file tracks features that are intentionally not yet implemented or have known limitations in the current phase.

## Incomplete Features (By Design — Roadmap Phases 2–7)
1. **Live Remote Screen Streaming (Phase 3):** `RemoteAccessPage` currently enumerates local displays and shareable sources (`desktopCapturer`) and shows a local preview, but WebRTC video track transport is not yet wired.
2. **Remote Mouse & Keyboard Input (Phase 3):** `IRemoteInputService` interface is defined in `@linkvero/shared`, pending Windows native input adapter implementation.
3. **File Transfer, Clipboard Sync, Voice, and Chat (Phases 4–5):** UI controls are visible and disabled/stubbed where appropriate; DataChannel/audio transport is pending.
4. **End-to-End Encryption Transport (Phase 6):** Device identity uses Ed25519 challenge-response, and private keys are encrypted at rest via `safeStorage`, but media/data channel E2EE is not yet active.

## Known Technical Limitations
- **Local Signalling Default:** Signalling defaults to `ws://127.0.0.1:8443` for local development. Production deployments must use `wss://` (TLS) and a TURN relay for symmetric NAT traversal.
- **OS Keychain Requirement:** `safeStorage.isEncryptionAvailable()` is required to persist the Ed25519 private key. Headless environments without a keychain/DPAPI will throw an error rather than falling back to plaintext storage.
