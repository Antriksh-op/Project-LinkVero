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
import { Badge, StatusDot } from './design-system/components';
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

export const App: React.FC = () => {
  const [page, setPage] = useState<NavPage>('home');
  const [identity, setIdentity] = useState<DeviceIdentity | null>(null);
  const [settings, setSettings] = useState<LinkVeroSettings | null>(null);
  const [devices, setDevices] = useState<SavedDevice[]>([]);
  const [sessions, setSessions] = useState<RemoteSession[]>([]);
  const [diagnostics, setDiagnostics] = useState<NetworkDiagnostics | null>(null);
  const [incomingRequest, setIncomingRequest] = useState<ConnectionRequest | null>(null);
  const [authSession, setAuthSession] = useState<AuthSession | null>(null);
  const [accountModalOpen, setAccountModalOpen] = useState(false);
  const [bannerError, setBannerError] = useState<string | null>(null);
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
      document.documentElement.setAttribute('data-theme', cfg.general.theme || 'liquid-glass');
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

  const activeSession = sessions.find(
    (s) => s.status === SessionStatus.ACTIVE || s.status === SessionStatus.CONNECTING,
  );

  const handleSaveSettings = async (next: LinkVeroSettings) => {
    const saved = await window.linkvero.updateSettings(next);
    setSettings(saved);
    document.documentElement.setAttribute(
      'data-theme',
      saved.general.theme || 'liquid-glass',
    );
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100vh', overflow: 'hidden' }}>
      {/* Top Floating Glass Header + Pill Navigation */}
      <header
        className="lv-titlebar-drag"
        style={{
          height: 58,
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
              width: 30,
              height: 30,
              borderRadius: 8,
              objectFit: 'cover',
              boxShadow: '0 4px 12px rgba(99, 102, 241, 0.35)',
            }}
          />
          <span style={{ fontWeight: 700, fontSize: 14, letterSpacing: 0.2 }}>LinkVero</span>
        </div>

        {/* Centered Liquid Glass Dock */}
        <nav
          className="lv-titlebar-nodrag"
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 4,
            padding: 4,
            borderRadius: 999,
            background: 'var(--lv-bg-surface)',
            backdropFilter: 'var(--lv-glass-blur)',
            WebkitBackdropFilter: 'var(--lv-glass-blur)',
            border: '1px solid var(--lv-border)',
            boxShadow: 'var(--lv-shadow-sm), var(--lv-specular)',
          }}
        >
          {NAV_ITEMS.map((item) => {
            const active = page === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setPage(item.id)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                  padding: '6px 13px',
                  borderRadius: 999,
                  border: 'none',
                  cursor: 'pointer',
                  fontFamily: 'inherit',
                  fontSize: 12,
                  fontWeight: active ? 600 : 500,
                  background: active ? 'var(--lv-accent)' : 'transparent',
                  color: active ? '#fff' : 'var(--lv-text-secondary)',
                  transition: 'all 140ms ease',
                }}
              >
                {item.icon}
                {item.label}
              </button>
            );
          })}
        </nav>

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
                onClick={() => {
                  void window.linkvero.logoutAccount().then(() => setAuthSession(null));
                }}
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
            <StatusDot status={diagnostics?.signallingConnected ? 'online' : 'warning'} />
            <span style={{ color: 'var(--lv-text-secondary)', fontWeight: 500 }}>
              {diagnostics?.signallingConnected ? 'Online' : 'Offline'}
            </span>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main
        style={{
          flex: 1,
          overflowY: 'auto',
          padding: '12px 28px 28px',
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
      {accountModalOpen && (
        <AccountModal
          onClose={() => setAccountModalOpen(false)}
          onAuthenticated={(session) => setAuthSession(session)}
        />
      )}
    </div>
  );
};
