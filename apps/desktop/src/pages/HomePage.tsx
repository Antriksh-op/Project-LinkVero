import React, { useState } from 'react';
import {
  Copy,
  Check,
  ArrowRight,
  ShieldCheck,
  Monitor,
  Laptop,
  Activity,
  RefreshCw,
} from 'lucide-react';
import {
  AccessMode,
  Capability,
  SessionStatus,
  type DeviceIdentity,
  type NetworkDiagnostics,
  type RemoteSession,
  type SavedDevice,
} from '@linkvero/shared';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Input,
  Select,
  StatusDot,
} from '../design-system/components';

interface HomePageProps {
  identity: DeviceIdentity | null;
  diagnostics: NetworkDiagnostics | null;
  devices: SavedDevice[];
  sessions: RemoteSession[];
  onQuickConnect: (deviceId: string, mode: AccessMode, caps: Capability[]) => Promise<void>;
  onNavigate: (page: 'remote' | 'devices' | 'sessions' | 'settings') => void;
  onReconnectSignalling: () => Promise<void>;
}

export const HomePage: React.FC<HomePageProps> = ({
  identity,
  diagnostics,
  devices,
  sessions,
  onQuickConnect,
  onNavigate,
  onReconnectSignalling,
}) => {
  const [targetId, setTargetId] = useState('');
  const [requestedMode, setRequestedMode] = useState<AccessMode>(AccessMode.VIEW_ONLY);
  const [copied, setCopied] = useState(false);
  const [connecting, setConnecting] = useState(false);

  const activeSessions = sessions.filter(
    (s) => s.status === SessionStatus.ACTIVE || s.status === SessionStatus.CONNECTING,
  );

  const handleCopyId = async () => {
    if (!identity) return;
    await navigator.clipboard.writeText(identity.deviceId);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleConnect = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetId.trim()) return;
    setConnecting(true);
    try {
      const caps =
        requestedMode === AccessMode.VIEW_ONLY
          ? [Capability.VIEW_SCREEN, Capability.SWITCH_MONITOR]
          : [
              Capability.VIEW_SCREEN,
              Capability.SWITCH_MONITOR,
              Capability.MOUSE_INPUT,
              Capability.KEYBOARD_INPUT,
            ];
      await onQuickConnect(targetId.trim(), requestedMode, caps);
    } finally {
      setConnecting(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 12,
        }}
      >
        <div>
          <h1 style={{ margin: 0, fontSize: 22, fontWeight: 700 }}>
            Welcome to LinkVero
          </h1>
          <p style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--lv-text-muted)' }}>
            Connect. Control. Collaborate. — Privacy-first remote desktop workspace.
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <Badge
            tone={
              diagnostics?.signallingConnected
                ? 'success'
                : diagnostics?.signallingConnecting
                  ? 'accent'
                  : 'warning'
            }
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
            {diagnostics?.signallingConnected
              ? 'Signalling Connected'
              : diagnostics?.signallingConnecting
                ? 'Connecting...'
                : 'Signalling Offline'}
          </Badge>
          <Button variant="secondary" size="sm" onClick={() => void onReconnectSignalling()}>
            <RefreshCw size={13} /> Retry
          </Button>
        </div>
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))',
          gap: 18,
        }}
      >
        <Card
          title="My Device Identity"
          subtitle="Share your Device ID to receive an authorized connection request."
          action={<Badge tone="accent"><ShieldCheck size={12} /> Ed25519 Authenticated</Badge>}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '14px 16px',
              background: 'var(--lv-bg-subtle)',
              borderRadius: 'var(--lv-radius-md)',
              marginBottom: 12,
            }}
          >
            <div>
              <div style={{ fontSize: 11, color: 'var(--lv-text-muted)', marginBottom: 2 }}>
                THIS DEVICE ID
              </div>
              <div
                style={{
                  fontFamily: 'var(--lv-font-mono)',
                  fontSize: 22,
                  fontWeight: 700,
                  letterSpacing: 1,
                }}
              >
                {identity?.deviceId ?? 'Loading...'}
              </div>
            </div>
            <Button variant="secondary" size="sm" onClick={() => void handleCopyId()}>
              {copied ? <Check size={14} /> : <Copy size={14} />}
              {copied ? 'Copied' : 'Copy'}
            </Button>
          </div>
          <div style={{ fontSize: 12, color: 'var(--lv-text-muted)' }}>
            Key Fingerprint:{' '}
            <code style={{ fontFamily: 'var(--lv-font-mono)' }}>
              {identity?.fingerprint ?? '—'}
            </code>
          </div>
        </Card>

        <Card
          title="Quick Connect"
          subtitle="Enter a remote Device ID to send an explicit connection request."
        >
          <form onSubmit={(e) => void handleConnect(e)} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <Input
              placeholder="LV-000-000-000"
              value={targetId}
              onChange={(e) => setTargetId(e.target.value)}
              style={{ fontFamily: 'var(--lv-font-mono)', fontSize: 14 }}
            />
            <div style={{ display: 'flex', gap: 10 }}>
              <Select
                value={requestedMode}
                onChange={(e) => setRequestedMode(e.target.value as AccessMode)}
                style={{ flex: 1 }}
              >
                <option value={AccessMode.VIEW_ONLY}>View Only</option>
                <option value={AccessMode.CONTROLLING}>Controlling</option>
                <option value={AccessMode.ADMIN}>Admin</option>
              </Select>
              <Button
                type="submit"
                disabled={!targetId.trim() || connecting || !diagnostics?.signallingConnected}
              >
                Connect <ArrowRight size={14} />
              </Button>
            </div>
            {!diagnostics?.signallingConnected && (
              <div
                style={{
                  fontSize: 12,
                  color: diagnostics?.signallingConnecting
                    ? 'var(--lv-text-muted)'
                    : 'var(--lv-warning)',
                }}
              >
                {diagnostics?.signallingConnecting
                  ? 'Connecting to LinkVero network...'
                  : 'Unable to reach signalling server. Retrying automatically...'}
              </div>
            )}
          </form>
        </Card>
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))',
          gap: 18,
        }}
      >
        <Card
          title="Saved Devices"
          subtitle="Frequently accessed computers in your Device Book."
          action={
            <Button variant="ghost" size="sm" onClick={() => onNavigate('devices')}>
              Manage
            </Button>
          }
        >
          {devices.length === 0 ? (
            <EmptyState
              icon={<Laptop size={24} />}
              title="No saved devices"
              description="Add a trusted device to your Device Book for quick access and presence checks."
              action={
                <Button variant="secondary" size="sm" onClick={() => onNavigate('devices')}>
                  Add Device
                </Button>
              }
            />
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {devices.slice(0, 4).map((d) => (
                <div
                  key={d.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '10px 12px',
                    borderRadius: 'var(--lv-radius-sm)',
                    background: 'var(--lv-bg-subtle)',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <StatusDot status={d.status} />
                    <div>
                      <div style={{ fontSize: 13, fontWeight: 600 }}>{d.customName}</div>
                      <div style={{ fontSize: 11, fontFamily: 'var(--lv-font-mono)', color: 'var(--lv-text-muted)' }}>
                        {d.deviceId}
                      </div>
                    </div>
                  </div>
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={!diagnostics?.signallingConnected}
                    onClick={() =>
                      void onQuickConnect(d.deviceId, AccessMode.VIEW_ONLY, [
                        Capability.VIEW_SCREEN,
                      ])
                    }
                  >
                    Connect
                  </Button>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card
          title="Active & Recent Sessions"
          subtitle="Live session state and recent connection history."
          action={
            <Button variant="ghost" size="sm" onClick={() => onNavigate('sessions')}>
              View All
            </Button>
          }
        >
          {sessions.length === 0 ? (
            <EmptyState
              icon={<Activity size={24} />}
              title="No sessions yet"
              description="Active and completed remote sessions will appear here with duration and mode details."
              action={
                <Button variant="secondary" size="sm" onClick={() => onNavigate('remote')}>
                  <Monitor size={13} /> Open Remote Workspace
                </Button>
              }
            />
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {sessions.slice(0, 4).map((s) => (
                <div
                  key={s.sessionId}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '10px 12px',
                    borderRadius: 'var(--lv-radius-sm)',
                    background: 'var(--lv-bg-subtle)',
                  }}
                >
                  <div>
                    <div style={{ fontSize: 13, fontWeight: 600 }}>{s.peerDeviceName}</div>
                    <div style={{ fontSize: 11, color: 'var(--lv-text-muted)' }}>
                      {s.peerDeviceId} · {s.permissions.mode}
                    </div>
                  </div>
                  <Badge
                    tone={
                      s.status === SessionStatus.ACTIVE
                        ? 'success'
                        : s.status === SessionStatus.CONNECTING
                          ? 'warning'
                          : 'neutral'
                    }
                  >
                    {s.status}
                  </Badge>
                </div>
              ))}
              {activeSessions.length > 0 && (
                <div style={{ fontSize: 12, color: 'var(--lv-success)', marginTop: 4 }}>
                  {activeSessions.length} active/pending session(s).
                </div>
              )}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
};
