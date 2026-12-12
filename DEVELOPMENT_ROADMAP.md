# LinkVero Development Roadmap

Last Updated: 2026-12-13

## Phase 1 — Foundation (Completed)
- [x] Standalone `LinkVero` workspace & Git initialization
- [x] Shared TypeScript contracts & protocol definitions (`@linkvero/shared`)
- [x] Centralized `AccessControlEngine` (`VIEW_ONLY`, `CONTROLLING`, `ADMIN`) & Ed25519 identity (`@linkvero/security`)
- [x] Electron desktop app shell with `contextIsolation`, `safeStorage` encrypted private key storage, and local persistence
- [x] Liquid Glass design system (Liquid Glass Dark, Midnight Pro, Clean Light) & official LinkVero logo
- [x] Primary UI pages: Home, Remote Access, Devices, Sessions, File Transfer, Settings (all 8 sections)
- [x] Explicit incoming connection request modal (`ConnectionRequestModal`)
- [x] Real local monitor & window/screen source enumeration (`desktopCapturer`)
- [x] Node.js WebSocket Signalling Server with Ed25519 challenge-response auth & presence queries

## Phase 2 — Connection Infrastructure (Completed)
- [x] WebRTC `RTCPeerConnection` lifecycle & ICE/STUN/TURN negotiation over `webrtc_signal`
- [x] Controlled reconnection & session recovery (`restartIce()`)
- [x] Live network diagnostics (ICE state, DataChannel status, RTT, transport type)

## Phase 3 — Core Remote Desktop (Completed)
- [x] Real-time screen capture streaming over WebRTC video track
- [x] Authorized mouse & keyboard injection on Windows (`WindowsRemoteInputInjector` gated by `AccessControlEngine`)
- [x] Full-screen remote viewing mode

## Phase 4 — Advanced Remote Features (Completed)
- [x] Selective screen sharing controls (Entire Desktop / Application / Window)
- [x] Bidirectional clipboard synchronization (explicitly authorized via `AccessControlEngine`)
- [x] Chunked file transfer over WebRTC DataChannels with progress & cancellation

## Phase 5 — Collaboration (Completed)
- [x] Session chat over WebRTC DataChannel
- [x] Voice communication (Join/Leave, Mute/Unmute, noise suppression & echo cancellation)
- [x] Multi-session switcher

## Phase 6 — Security, Privacy & Accounts (Completed)
- [x] Ephemeral ECDH P-256 + HKDF-SHA256 + AES-256-GCM session encryption & unit tests
- [x] Privacy Mode enforcement (instant video track pause without disconnecting)
- [x] User Accounts (Email/Password + Google & GitHub OAuth 2.0 PKCE) with `safeStorage` token persistence

## Phase 7 — Polish & Packaging (Ready to Build)
- [x] Free-tier cloud deployment config (`render.yaml`, `Dockerfile`)
- [x] Windows `.exe` installer & portable packaging config (`electron-builder`)
- [ ] Cross-device live verification (PC + Laptop) & final installer build
