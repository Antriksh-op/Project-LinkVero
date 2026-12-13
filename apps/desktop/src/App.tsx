import React, { useEffect, useRef, useState } from 'react';
import {
  Home,
  Monitor,
  Laptop,
  Activity,
  FolderSync,
  Settings,
  Shield,
  AlertCircle,
  User,
  LogOut,
} from 'lucide-react';
import {
  AccessMode,
  Capability,
  SessionStatus,
  type AuthSession,
  type ChatMessage,
  type ConnectionRequest,
  type DeviceIdentity,
  type FileTransferItem,
  type LinkVeroSettings,
  type NetworkDiagnostics,
  type RemoteSession,
  type SavedDevice,
} from '@linkvero/shared';
import { Badge, Button, StatusDot } from './design-system/components';
import { ConnectionRequestModal } from './components/ConnectionRequestModal';
import { AccountModal } from './components/AccountModal';
import { HomePage } from './pages/HomePage';
import { RemoteAccessPage } from './pages/RemoteAccessPage';
import { DevicesPage } from './pages/DevicesPage';
import { SessionsPage } from './pages/SessionsPage';
import { FileTransferPage } from './pages/FileTransferPage';
import { SettingsPage } from './pages/SettingsPage';
import { WebRtcPeerManager, type PeerStatsSnapshot } from './modules/webrtcManager';

type NavPage = 'home' | 'remote' | 'devices' | 'sessions' | 'files' | 'settings';

const NAV_ITEMS: Array<{ id: NavPage; label: string; icon: React.ReactNode }> = [
  { id: 'home', label: 'Home', icon: <Home size={15} /> },
  { id: 'remote', label: 'Remote', icon: <Monitor size={15} /> },
  { id: 'devices', label: 'Devices', icon: <Laptop size={15} /> },
  { id: 'sessions', label: 'Sessions', icon: <Activity size={15} /> },
  { id: 'files', label: 'Files', icon: <FolderSync size={15} /> },
  { id: 'settings', label: 'Settings', icon: <Settings size={15} /> },
];

function applyThemeAndAccent(theme: string, accentColor?: string): void {
  const normalized = theme === 'liquid-glass' ? 'liquid-obsidian' : theme || 'liquid-obsidian';
  document.documentElement.setAttribute('data-theme', normalized);
  if (normalized === 'obsidian-gold') {
    document.documentElement.style.setProperty('--lv-accent', '#d4af37');
    document.documentElement.style.setProperty('--lv-accent-hover', '#b89225');
    document.documentElement.style.setProperty('--lv-accent-soft', 'rgba(212, 175, 55, 0.2)');
    document.documentElement.style.setProperty('--lv-accent-text', '#000000');
  } else if (accentColor) {
    document.documentElement.style.setProperty('--lv-accent', accentColor);
    document.documentElement.style.setProperty('--lv-accent-hover', accentColor);
    document.documentElement.style.setProperty('--lv-accent-soft', `${accentColor}33`);
    document.documentElement.style.setProperty('--lv-accent-text', '#ffffff');
  }
}

function RemoteAudioPlayer({ stream }: { stream: MediaStream }) {
  const ref = useRef<HTMLAudioElement | null>(null);
  useEffect(() => {
    if (ref.current) {
      ref.current.srcObject = stream;
      ref.current.volume = 1.0;
      void ref.current.play().catch(() => {});
    }
  }, [stream]);
  return <audio ref={ref} autoPlay playsInline />;
}

export const App: React.FC = () => {
  const [page, setPage] = useState<NavPage>('home');
  const [identity, setIdentity] = useState<DeviceIdentity | null>(null);
  const [settings, setSettings] = useState<LinkVeroSettings | null>(null);
  const [devices, setDevices] = useState<SavedDevice[]>([]);
  const [sessions, setSessions] = useState<RemoteSession[]>([]);
  const [diagnostics, setDiagnostics] = useState<NetworkDiagnostics | null>(null);
  const [incomingRequest, setIncomingRequest] = useState<ConnectionRequest | null>(null);
  const [authSession, setAuthSession] = useState<AuthSession | null>(null);
  const [authLoaded, setAuthLoaded] = useState(false);
  const [accountModalOpen, setAccountModalOpen] = useState(false);
  const [logoutConfirmOpen, setLogoutConfirmOpen] = useState(false);
  const [splashPhase, setSplashPhase] = useState<'in' | 'out' | 'done'>('in');
  const [bannerError, setBannerError] = useState<string | null>(null);

  // Sliding Liquid Glass Dock state
  const dockRef = useRef<HTMLElement | null>(null);
  const tabRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const [pillStyle, setPillStyle] = useState<{ left: number; width: number }>({
    left: 6,
    width: 82,
  });
  const [draggingDock, setDraggingDock] = useState(false);
  const [dragCenterX, setDragCenterX] = useState<number | null>(null);
  const [dragHoverPage, setDragHoverPage] = useState<NavPage | null>(null);

  useEffect(() => {
    const t1 = window.setTimeout(() => setSplashPhase('out'), 950);
    const t2 = window.setTimeout(() => setSplashPhase('done'), 1350);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, []);
  const [peerStats, setPeerStats] = useState<Record<string, PeerStatsSnapshot>>({});
  const [remoteStreams, setRemoteStreams] = useState<Record<string, MediaStream>>({});
  const [remoteAudioStreams, setRemoteAudioStreams] = useState<Record<string, MediaStream>>({});
  const [fileTransfers, setFileTransfers] = useState<FileTransferItem[]>([]);
  const [chatMessages, setChatMessages] = useState<Record<string, ChatMessage[]>>({});
  const settingsRef = useRef<LinkVeroSettings | null>(null);
  settingsRef.current = settings;

  const webrtcRef = useRef<WebRtcPeerManager | null>(null);
  if (!webrtcRef.current) {
    webrtcRef.current = new WebRtcPeerManager(
      () => settingsRef.current,
      (snapshot) =>
        setPeerStats((prev) => ({ ...prev, [snapshot.sessionId]: snapshot })),
      (sessionId, stream) =>
        setRemoteStreams((prev) => ({ ...prev, [sessionId]: stream })),
      (item) =>
        setFileTransfers((prev) => {
          const idx = prev.findIndex((t) => t.transferId === item.transferId);
          if (idx === -1) return [item, ...prev];
          const next = [...prev];
          next[idx] = item;
          return next;
        }),
      (msg) =>
        setChatMessages((prev) => ({
          ...prev,
          [msg.sessionId]: [...(prev[msg.sessionId] ?? []), msg],
        })),
      (sessionId, stream) =>
        setRemoteAudioStreams((prev) => ({ ...prev, [sessionId]: stream })),
    );
  }

  useEffect(() => {
    const load = async () => {
      const [id, cfg, devList, sessList, diag, savedAuth] = await Promise.all([
        window.linkvero.getIdentity(),
        window.linkvero.getSettings(),
        window.linkvero.listDevices(),
        window.linkvero.listSessions(),
        window.linkvero.getDiagnostics(),
        window.linkvero.getAuthSession(),
      ]);
      setIdentity(id);
      setSettings(cfg);
      setDevices(devList);
      setSessions(sessList);
      setDiagnostics(diag);
      setAuthSession(savedAuth);
      setAuthLoaded(true);
      applyThemeAndAccent(cfg.general.theme, cfg.general.accentColor);
    };
    void load();

    const unsubDiag = window.linkvero.onDiagnostics(setDiagnostics);
    const unsubReq = window.linkvero.onIncomingRequest(setIncomingRequest);
    const unsubSessions = window.linkvero.onSessionsChanged((nextSessions) => {
      setSessions(nextSessions);
      for (const s of nextSessions) {
        if (s.status === SessionStatus.CONNECTING || s.status === SessionStatus.ACTIVE) {
          void webrtcRef.current?.ensurePeerForSession(s);
        } else if (s.status === SessionStatus.ENDED || s.status === SessionStatus.REJECTED) {
          webrtcRef.current?.closeSession(s.sessionId);
        }
      }
    });
    const unsubWebRtc = window.linkvero.onWebRtcSignal((msg) => {
      void webrtcRef.current?.handleSignal(msg);
    });
    const unsubPresence = window.linkvero.onPresenceUpdate((statuses) => {
      setDevices((prev) =>
        prev.map((d) => ({ ...d, status: statuses[d.deviceId] ?? d.status })),
      );
    });
    const unsubErr = window.linkvero.onSignallingError((err) => {
      setBannerError(`${err.code}: ${err.message}`);
    });

    return () => {
      unsubDiag();
      unsubReq();
      unsubSessions();
      unsubWebRtc();
      unsubPresence();
      unsubErr();
      webrtcRef.current?.closeAll();
    };
  }, []);

  useEffect(() => {
    const target = dragHoverPage ?? page;
    const activeBtn = tabRefs.current[target];
    if (activeBtn) {
      setPillStyle({ left: activeBtn.offsetLeft, width: activeBtn.offsetWidth });
    }
  }, [page, dragHoverPage, authSession]);

  const resolveDockPageAtClientX = (clientX: number): NavPage | null => {
    for (const item of NAV_ITEMS) {
      const btn = tabRefs.current[item.id];
      if (!btn) continue;
      const rect = btn.getBoundingClientRect();
      if (clientX >= rect.left && clientX <= rect.right) {
        return item.id;
      }
    }
    return null;
  };

  const handleDockPointerDown = (e: React.PointerEvent<HTMLElement>) => {
    setDraggingDock(true);
    e.currentTarget.setPointerCapture(e.pointerId);
    const dockRect = dockRef.current?.getBoundingClientRect();
    if (dockRect) {
      setDragCenterX(e.clientX - dockRect.left);
    }
    const target = resolveDockPageAtClientX(e.clientX);
    if (target) setDragHoverPage(target);
  };

  const handleDockPointerMove = (e: React.PointerEvent<HTMLElement>) => {
    if (!draggingDock) return;
    const dockRect = dockRef.current?.getBoundingClientRect();
    if (dockRect) {
      setDragCenterX(e.clientX - dockRect.left);
    }
    const target = resolveDockPageAtClientX(e.clientX);
    if (target && target !== dragHoverPage) setDragHoverPage(target);
  };

  const handleDockPointerUp = (e: React.PointerEvent<HTMLElement>) => {
    if (!draggingDock) return;
    if (dragHoverPage && dragHoverPage !== page) {
      setPage(dragHoverPage);
    }
    setDraggingDock(false);
    setDragCenterX(null);
    setDragHoverPage(null);
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  const activeSession = sessions.find(
    (s) => s.status === SessionStatus.ACTIVE || s.status === SessionStatus.CONNECTING,
  );

  const handleSaveSettings = async (next: LinkVeroSettings) => {
    const saved = await window.linkvero.updateSettings(next);
    setSettings(saved);
    applyThemeAndAccent(saved.general.theme, saved.general.accentColor);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100vh', overflow: 'hidden' }}>
      {Object.entries(remoteAudioStreams).map(([sid, stream]) => (
        <RemoteAudioPlayer key={sid} stream={stream} />
      ))}
      {/* Clean Top Frameless Header */}
      <header
        className="lv-titlebar-drag"
        style={{
          height: 52,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          paddingLeft: 20,
          paddingRight: 150,
          flexShrink: 0,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <img
            src="./linkvero-logo.jpg"
            alt="LinkVero"
            style={{
              width: 28,
              height: 28,
              borderRadius: 8,
              objectFit: 'cover',
              boxShadow: '0 4px 12px rgba(99, 102, 241, 0.35)',
            }}
          />
          <span style={{ fontWeight: 700, fontSize: 14, letterSpacing: 0.2 }}>LinkVero</span>
          <span style={{ fontSize: 11, color: 'var(--lv-text-muted)' }}>
            Connect. Control. Collaborate.
          </span>
        </div>

        <div
          className="lv-titlebar-nodrag"
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
          }}
        >
          {authSession ? (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                padding: '4px 10px',
                borderRadius: 999,
                background: 'var(--lv-bg-surface)',
                border: '1px solid var(--lv-border)',
                fontSize: 12,
              }}
            >
              <User size={13} />
              <span style={{ fontWeight: 600 }}>{authSession.user.displayName}</span>
              <button
                onClick={() => setLogoutConfirmOpen(true)}
                title="Sign Out"
                style={{
                  background: 'none',
                  border: 'none',
                  color: 'var(--lv-text-muted)',
                  cursor: 'pointer',
                  display: 'flex',
                  padding: 2,
                }}
              >
                <LogOut size={12} />
              </button>
            </div>
          ) : (
            <button
              onClick={() => setAccountModalOpen(true)}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                padding: '5px 12px',
                borderRadius: 999,
                background: 'var(--lv-accent-soft)',
                border: '1px solid var(--lv-accent)',
                color: 'var(--lv-text-primary)',
                fontSize: 12,
                fontWeight: 600,
                cursor: 'pointer',
                fontFamily: 'inherit',
              }}
            >
              <User size={12} /> Sign In
            </button>
          )}
          <button
            onClick={() => setPage('settings')}
            title="Settings"
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              width: 30,
              height: 30,
              borderRadius: '50%',
              background: page === 'settings' ? 'var(--lv-accent)' : 'var(--lv-bg-surface)',
              border: '1px solid var(--lv-border)',
              color: page === 'settings' ? '#fff' : 'var(--lv-text-secondary)',
              cursor: 'pointer',
            }}
          >
            <Settings size={14} />
          </button>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              padding: '5px 12px',
              borderRadius: 999,
              background: 'var(--lv-bg-surface)',
              border: '1px solid var(--lv-border)',
              fontSize: 12,
            }}
          >
            <StatusDot
              status={
                diagnostics?.signallingConnected
                  ? 'online'
                  : diagnostics?.signallingConnecting
                    ? 'unknown'
                    : 'warning'
              }
            />
            <span style={{ color: 'var(--lv-text-secondary)', fontWeight: 500 }}>
              {diagnostics?.signallingConnected
                ? 'Online'
                : diagnostics?.signallingConnecting
                  ? 'Connecting...'
                  : 'Offline'}
            </span>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main
        style={{
          flex: 1,
          overflowY: 'auto',
          padding: '10px 28px 92px',
          maxWidth: 1240,
          width: '100%',
          marginInline: 'auto',
        }}
      >
        {activeSession && (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '10px 16px',
              marginBottom: 16,
              borderRadius: 'var(--lv-radius-md)',
              background: 'var(--lv-accent-soft)',
              backdropFilter: 'var(--lv-glass-blur)',
              border: '1px solid var(--lv-accent)',
              fontSize: 13,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <Shield size={16} color="var(--lv-accent)" />
              <span>
                Active session with <strong>{activeSession.peerDeviceId}</strong>
              </span>
              <Badge tone="accent">{activeSession.permissions.mode}</Badge>
            </div>
            <button
              onClick={() => void window.linkvero.terminateSession(activeSession.sessionId)}
              style={{
                background: 'var(--lv-danger)',
                color: '#fff',
                border: 'none',
                borderRadius: 8,
                padding: '5px 12px',
                fontSize: 12,
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              Disconnect
            </button>
          </div>
        )}

        {bannerError && (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '10px 14px',
              marginBottom: 16,
              borderRadius: 'var(--lv-radius-md)',
              background: 'var(--lv-danger-soft)',
              color: 'var(--lv-danger)',
              fontSize: 13,
            }}
          >
            <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <AlertCircle size={15} /> {bannerError}
            </span>
            <button
              onClick={() => setBannerError(null)}
              style={{
                background: 'transparent',
                border: 'none',
                color: 'inherit',
                cursor: 'pointer',
                fontWeight: 600,
              }}
            >
              Dismiss
            </button>
          </div>
        )}

        <div key={page} className="lv-page-enter">
          {page === 'home' && (
          <HomePage
            identity={identity}
            diagnostics={diagnostics}
            devices={devices}
            sessions={sessions}
            onQuickConnect={async (deviceId, mode, caps) => {
              await window.linkvero.sendConnectRequest(deviceId, mode, caps);
            }}
            onNavigate={(target) => setPage(target)}
            onReconnectSignalling={async () => {
              const diag = await window.linkvero.reconnectSignalling();
              setDiagnostics(diag);
            }}
          />
        )}

        {page === 'remote' && (
          <RemoteAccessPage
            sessions={sessions}
            peerStats={peerStats}
            remoteStreams={remoteStreams}
            remoteAudioStreams={remoteAudioStreams}
            remoteCursor={settings?.display.remoteCursor ?? 'default'}
            chatMessages={chatMessages}
            onStartScreenShare={async (sessionId, sourceId) => {
              await webrtcRef.current?.startScreenShare(sessionId, sourceId);
            }}
            onSendRemoteInput={(sessionId, event) => {
              webrtcRef.current?.sendRemoteInput(sessionId, event);
            }}
            onSyncClipboard={async (sessionId) => {
              await webrtcRef.current?.syncClipboardToPeer(sessionId);
            }}
            onSendChat={(sessionId, text) => {
              if (!identity) return;
              webrtcRef.current?.sendChatMessage(
                sessionId,
                identity.deviceId,
                identity.deviceName,
                text,
              );
            }}
            onJoinVoice={async (sessionId, muted) => {
              return (await webrtcRef.current?.joinVoice(sessionId, muted)) ?? false;
            }}
            onSetVoiceMuted={(sessionId, muted) => {
              webrtcRef.current?.setVoiceMuted(sessionId, muted);
            }}
            onLeaveVoice={(sessionId) => {
              webrtcRef.current?.leaveVoice(sessionId);
            }}
            onTogglePrivacyMode={(sessionId, paused) => {
              webrtcRef.current?.setPrivacyMode(sessionId, paused);
            }}
            onOpenFiles={() => setPage('files')}
            onTerminateSession={async (id) => {
              webrtcRef.current?.closeSession(id);
              const updated = await window.linkvero.terminateSession(id);
              setSessions(updated);
            }}
          />
        )}

        {page === 'devices' && (
          <DevicesPage
            devices={devices}
            signallingConnected={Boolean(diagnostics?.signallingConnected)}
            onAddDevice={async (input) => {
              const updated = await window.linkvero.addDevice(input);
              setDevices(updated);
            }}
            onRemoveDevice={async (id) => {
              const updated = await window.linkvero.removeDevice(id);
              setDevices(updated);
            }}
            onRefreshPresence={async () => {
              await window.linkvero.refreshDevicePresence();
            }}
            onConnect={async (deviceId) => {
              await window.linkvero.sendConnectRequest(deviceId, AccessMode.VIEW_ONLY, [
                Capability.VIEW_SCREEN,
              ]);
            }}
          />
        )}

        {page === 'sessions' && (
          <SessionsPage
            sessions={sessions}
            onTerminateSession={async (id) => {
              const updated = await window.linkvero.terminateSession(id);
              setSessions(updated);
            }}
          />
        )}

        {page === 'files' && (
          <FileTransferPage
            transfers={fileTransfers}
            activeSessionId={activeSession?.sessionId ?? null}
            onSendFile={async (sessionId, file) => {
              await webrtcRef.current?.sendFile(sessionId, file);
            }}
            onCancelTransfer={(id) => webrtcRef.current?.cancelFileTransfer(id)}
          />
        )}

        {page === 'settings' && settings && (
          <SettingsPage
            settings={settings}
            onSave={handleSaveSettings}
            onRegenerateIdentity={async () => {
              const nextId = await window.linkvero.regenerateIdentity();
              setIdentity(nextId);
            }}
          />
        )}
        </div>
      </main>

      {incomingRequest && (
        <ConnectionRequestModal
          request={incomingRequest}
          onAccept={async (reqId, mode, caps) => {
            await window.linkvero.respondToRequest(reqId, true, mode, caps);
            setIncomingRequest(null);
            setPage('remote');
          }}
          onReject={async (reqId) => {
            await window.linkvero.respondToRequest(
              reqId,
              false,
              undefined,
              undefined,
              'Declined by user',
            );
            setIncomingRequest(null);
          }}
        />
      )}
      {(accountModalOpen || (authLoaded && !authSession)) && (
        <AccountModal
          required={authLoaded && !authSession}
          onClose={() => setAccountModalOpen(false)}
          onAuthenticated={(session) => {
            setAuthSession(session);
            setAccountModalOpen(false);
          }}
        />
      )}

      {logoutConfirmOpen && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(6, 9, 19, 0.72)',
            backdropFilter: 'blur(12px)',
            WebkitBackdropFilter: 'blur(12px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 1100,
            padding: 20,
          }}
        >
          <div
            className="lv-page-enter"
            style={{
              width: '100%',
              maxWidth: 360,
              background: 'rgba(15, 23, 42, 0.94)',
              backdropFilter: 'blur(28px)',
              border: '1px solid var(--lv-border-strong)',
              borderRadius: 'var(--lv-radius-lg)',
              boxShadow: 'var(--lv-shadow-md), var(--lv-specular)',
              padding: 22,
            }}
          >
            <h3 style={{ margin: '0 0 8px', fontSize: 16, fontWeight: 700 }}>
              Sign out of LinkVero?
            </h3>
            <p style={{ margin: '0 0 18px', fontSize: 13, color: 'var(--lv-text-muted)' }}>
              You will need to sign in again to access LinkVero on this device.
            </p>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
              <Button variant="secondary" onClick={() => setLogoutConfirmOpen(false)}>
                Cancel
              </Button>
              <Button
                variant="danger"
                onClick={() => {
                  void window.linkvero.logoutAccount().then(() => {
                    setAuthSession(null);
                    setLogoutConfirmOpen(false);
                  });
                }}
              >
                Sign Out
              </Button>
            </div>
          </div>
        </div>
      )}

      {splashPhase !== 'done' && (
        <div
          className={splashPhase === 'out' ? 'lv-splash-exit' : undefined}
          style={{
            position: 'fixed',
            inset: 0,
            background: 'var(--lv-bg-app)',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 14,
            zIndex: 2000,
          }}
        >
          <img
            src="./linkvero-logo.jpg"
            alt="LinkVero"
            className="lv-splash-logo"
            style={{
              width: 84,
              height: 84,
              borderRadius: 22,
              objectFit: 'cover',
              boxShadow: '0 16px 48px rgba(99, 102, 241, 0.45)',
            }}
          />
          <div className="lv-page-enter" style={{ textAlign: 'center' }}>
            <div style={{ fontSize: 24, fontWeight: 800, letterSpacing: 0.4 }}>LinkVero</div>
            <div style={{ fontSize: 12, color: 'var(--lv-text-muted)', marginTop: 4 }}>
              Connect. Control. Collaborate.
            </div>
          </div>
        </div>
      )}

      {/* Floating Bottom Liquid Glass Dock with Hold & Slide */}
      <div
        style={{
          position: 'fixed',
          bottom: 18,
          left: '50%',
          transform: 'translateX(-50%)',
          zIndex: 400,
          userSelect: 'none',
        }}
      >
        <nav
          ref={dockRef}
          onPointerDown={handleDockPointerDown}
          onPointerMove={handleDockPointerMove}
          onPointerUp={handleDockPointerUp}
          onPointerCancel={handleDockPointerUp}
          style={{
            position: 'relative',
            display: 'flex',
            alignItems: 'center',
            gap: 4,
            padding: 6,
            borderRadius: 999,
            background: 'var(--lv-bg-surface)',
            backdropFilter: 'var(--lv-glass-blur)',
            WebkitBackdropFilter: 'var(--lv-glass-blur)',
            border: '1px solid var(--lv-border-strong)',
            boxShadow: 'var(--lv-shadow-md), var(--lv-specular)',
            touchAction: 'none',
          }}
        >
          {/* Sliding Liquid Glass Pill Indicator */}
          <div
            style={{
              position: 'absolute',
              top: 6,
              bottom: 6,
              left:
                draggingDock && dragCenterX !== null
                  ? Math.max(
                      6,
                      Math.min(
                        (dockRef.current?.clientWidth ?? 560) - pillStyle.width - 6,
                        dragCenterX - pillStyle.width / 2,
                      ),
                    )
                  : pillStyle.left,
              width: pillStyle.width,
              borderRadius: 999,
              background: 'var(--lv-accent)',
              border: '1px solid rgba(255, 255, 255, 0.28)',
              boxShadow: draggingDock
                ? '0 8px 24px rgba(0, 0, 0, 0.45), inset 0 1px 0 rgba(255,255,255,0.4)'
                : '0 4px 14px rgba(0, 0, 0, 0.35), inset 0 1px 0 rgba(255,255,255,0.28)',
              transform: draggingDock ? 'scale(1.06)' : 'scale(1)',
              transition: draggingDock
                ? 'transform 120ms ease, width 140ms ease'
                : 'left 260ms cubic-bezier(0.22, 1, 0.36, 1), width 220ms cubic-bezier(0.22, 1, 0.36, 1), transform 180ms ease',
              pointerEvents: 'none',
              zIndex: 0,
            }}
          />

          {NAV_ITEMS.map((item) => {
            const active = (dragHoverPage ?? page) === item.id;
            return (
              <button
                key={item.id}
                ref={(el) => {
                  tabRefs.current[item.id] = el;
                }}
                onClick={() => setPage(item.id)}
                style={{
                  position: 'relative',
                  zIndex: 1,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 7,
                  padding: '8px 15px',
                  borderRadius: 999,
                  border: 'none',
                  outline: 'none',
                  cursor: draggingDock ? 'grabbing' : 'pointer',
                  fontFamily: 'inherit',
                  fontSize: 12,
                  fontWeight: active ? 600 : 500,
                  background: 'transparent',
                  color: active ? '#fff' : 'var(--lv-text-secondary)',
                  transition: 'color 150ms ease',
                }}
              >
                {item.icon}
                {item.label}
              </button>
            );
          })}
        </nav>
      </div>
    </div>
  );
};
