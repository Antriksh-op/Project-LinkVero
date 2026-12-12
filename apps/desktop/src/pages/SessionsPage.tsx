import React from 'react';
import { Activity, PhoneOff, Lock } from 'lucide-react';
import { SessionStatus, type RemoteSession } from '@linkvero/shared';
import { Badge, Button, Card, EmptyState } from '../design-system/components';

interface SessionsPageProps {
  sessions: RemoteSession[];
  onTerminateSession: (sessionId: string) => Promise<void>;
}

export const SessionsPage: React.FC<SessionsPageProps> = ({
  sessions,
  onTerminateSession,
}) => {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div>
        <h1 style={{ margin: 0, fontSize: 20, fontWeight: 700 }}>Sessions</h1>
        <p style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--lv-text-muted)' }}>
          Monitor active connections, access modes, and session history.
        </p>
      </div>

      <Card title={`All Sessions (${sessions.length})`}>
        {sessions.length === 0 ? (
          <EmptyState
            icon={<Activity size={28} />}
            title="No recorded sessions"
            description="When you accept or initiate a remote session, it will be tracked here with start time, access mode, and termination controls."
          />
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {sessions.map((s) => {
              const isActive =
                s.status === SessionStatus.ACTIVE || s.status === SessionStatus.CONNECTING;
              return (
                <div
                  key={s.sessionId}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '12px 14px',
                    borderRadius: 'var(--lv-radius-sm)',
                    border: '1px solid var(--lv-border)',
                    background: 'var(--lv-bg-subtle)',
                  }}
                >
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <strong style={{ fontSize: 14 }}>{s.peerDeviceName}</strong>
                      <Badge tone="accent">{s.permissions.mode}</Badge>
                      <Badge tone={isActive ? 'success' : 'neutral'}>{s.status}</Badge>
                      {s.isEncrypted && (
                        <Badge tone="success">
                          <Lock size={11} /> E2EE
                        </Badge>
                      )}
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--lv-text-muted)', marginTop: 4 }}>
                      ID: <code>{s.peerDeviceId}</code> · Direction: {s.direction} · Started:{' '}
                      {new Date(s.startedAt).toLocaleString()}
                    </div>
                  </div>
                  {isActive && (
                    <Button
                      variant="danger"
                      size="sm"
                      onClick={() => void onTerminateSession(s.sessionId)}
                    >
                      <PhoneOff size={13} /> Terminate
                    </Button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </Card>
    </div>
  );
};
