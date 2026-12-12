# LinkVero Architecture & Networking Design

## 1. Module Separation
LinkVero separates UI, OS/IPC host, security/permissions, and signalling into distinct packages:
- **`@linkvero/shared`**: Pure TypeScript types, protocol messages, and service contracts. Zero runtime dependencies.
- **`@linkvero/security`**: Ed25519 identity generation/verification and `AccessControlEngine`. All capability checks must pass through this module.
- **`@linkvero/signalling-server`**: Stateless-capable WebSocket relay for device registration, challenge-response auth, presence, and SDP/ICE signalling.
- **`@linkvero/desktop`**: Electron main process (holds encrypted private keys, talks to signalling server, enumerates displays/windows) + React renderer (strictly isolated via `contextBridge`).

## 2. Networking Architecture & Limitations
- **Signalling:** WebSocket (`ws://` in local dev, `wss://` required in production).
- **Media & Data (Phase 2+):** WebRTC Peer-to-Peer (`RTCPeerConnection`) using STUN for NAT discovery and **TURN relay** fallback when direct P2P is blocked by symmetric NATs or corporate firewalls.
- **Limitation:** Direct P2P connectivity cannot be assumed. Without a configured TURN server, connections between peers behind strict NATs will fail.

## 3. Security Principles
- Device IDs (`LV-XXX-XXX-XXX`) are **addressing identifiers only**, never credentials.
- Authentication uses Ed25519 challenge-response (`createAuthChallenge` / `signAuthChallenge` / `verifyAuthChallengeResponse`).
- Private keys never enter the React renderer process and are encrypted at rest via Electron `safeStorage` (Windows DPAPI).
- `ADMIN` mode only governs LinkVero session capabilities and never bypasses Windows UAC or OS authentication.
