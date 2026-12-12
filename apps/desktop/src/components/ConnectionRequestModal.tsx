import React, { useState } from 'react';
import { ShieldAlert, Check, X } from 'lucide-react';
import { AccessMode, Capability, type ConnectionRequest } from '@linkvero/shared';
import { Badge, Button, Select, Toggle } from '../design-system/components';

interface ConnectionRequestModalProps {
  request: ConnectionRequest;
  onAccept: (
    requestId: string,
    grantedMode: AccessMode,
    grantedCapabilities: Capability[],
  ) => void;
  onReject: (requestId: string) => void;
}

export const ConnectionRequestModal: React.FC<ConnectionRequestModalProps> = ({
  request,
  onAccept,
  onReject,
}) => {
  const [grantedMode, setGrantedMode] = useState<AccessMode>(request.requestedMode);
  const [allowClipboard, setAllowClipboard] = useState(
    request.requestedCapabilities.includes(Capability.CLIPBOARD_READ),
  );
  const [allowFileTransfer, setAllowFileTransfer] = useState(
    request.requestedCapabilities.includes(Capability.FILE_TRANSFER_SEND),
  );

  const handleAccept = () => {
    const caps: Capability[] = [Capability.VIEW_SCREEN, Capability.SWITCH_MONITOR];
    if (grantedMode !== AccessMode.VIEW_ONLY) {
      caps.push(Capability.MOUSE_INPUT, Capability.KEYBOARD_INPUT);
      if (allowClipboard) {
        caps.push(Capability.CLIPBOARD_READ, Capability.CLIPBOARD_WRITE);
      }
      if (allowFileTransfer) {
        caps.push(Capability.FILE_TRANSFER_SEND, Capability.FILE_TRANSFER_RECEIVE);
      }
    }
    if (grantedMode === AccessMode.ADMIN) {
      caps.push(Capability.MANAGE_PARTICIPANTS, Capability.CHANGE_PERMISSIONS);
    }
    onAccept(request.requestId, grantedMode, caps);
  };

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(6, 9, 19, 0.74)',
        backdropFilter: 'blur(12px)',
        WebkitBackdropFilter: 'blur(12px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 1000,
        padding: 20,
      }}
    >
      <div
        style={{
          width: '100%',
          maxWidth: 480,
          background: 'rgba(15, 23, 42, 0.92)',
          backdropFilter: 'blur(28px) saturate(180%)',
          WebkitBackdropFilter: 'blur(28px) saturate(180%)',
          border: '1px solid var(--lv-border-strong)',
          borderRadius: 'var(--lv-radius-lg)',
          boxShadow: 'var(--lv-shadow-md), var(--lv-specular)',
          padding: 24,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 14 }}>
          <div
            style={{
              width: 40,
              height: 40,
              borderRadius: 'var(--lv-radius-md)',
              background: 'var(--lv-warning-soft)',
              color: 'var(--lv-warning)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <ShieldAlert size={20} />
          </div>
          <div>
            <h2 style={{ margin: 0, fontSize: 16, fontWeight: 600 }}>
              Incoming Connection Request
            </h2>
            <p style={{ margin: '2px 0 0', fontSize: 12, color: 'var(--lv-text-muted)' }}>
              Explicit approval is required before any screen or input access is granted.
            </p>
          </div>
        </div>

        <div
          style={{
            background: 'var(--lv-bg-subtle)',
            borderRadius: 'var(--lv-radius-md)',
            padding: 14,
            marginBottom: 16,
            fontSize: 13,
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
            <span style={{ color: 'var(--lv-text-muted)' }}>Device Name</span>
            <strong>{request.fromDeviceName}</strong>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
            <span style={{ color: 'var(--lv-text-muted)' }}>Device ID</span>
            <code style={{ fontFamily: 'var(--lv-font-mono)' }}>{request.fromDeviceId}</code>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
            <span style={{ color: 'var(--lv-text-muted)' }}>Key Fingerprint</span>
            <code style={{ fontFamily: 'var(--lv-font-mono)', fontSize: 11 }}>
              {request.fromFingerprint || 'Unverified'}
            </code>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ color: 'var(--lv-text-muted)' }}>Requested Mode</span>
            <Badge tone="accent">{request.requestedMode}</Badge>
          </div>
        </div>

        <div style={{ marginBottom: 14 }}>
          <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 6 }}>
            Granted Access Mode
          </label>
          <Select
            value={grantedMode}
            onChange={(e) => setGrantedMode(e.target.value as AccessMode)}
            style={{ width: '100%' }}
          >
            <option value={AccessMode.VIEW_ONLY}>View Only (Screen & Monitors)</option>
            <option value={AccessMode.CONTROLLING}>Controlling (Mouse & Keyboard)</option>
            <option value={AccessMode.ADMIN}>Admin (Session Management)</option>
          </Select>
        </div>

        {grantedMode !== AccessMode.VIEW_ONLY && (
          <div style={{ borderTop: '1px solid var(--lv-border)', paddingTop: 8, marginBottom: 16 }}>
            <Toggle
              checked={allowClipboard}
              onChange={setAllowClipboard}
              label="Allow Clipboard Synchronization"
              description="Permit bidirectional text clipboard sync during this session."
            />
            <Toggle
              checked={allowFileTransfer}
              onChange={setAllowFileTransfer}
              label="Allow File Transfer"
              description="Permit sending and receiving files with this peer."
            />
          </div>
        )}

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
          <Button variant="danger" onClick={() => onReject(request.requestId)}>
            <X size={15} /> Reject
          </Button>
          <Button variant="primary" onClick={handleAccept}>
            <Check size={15} /> Accept & Start Session
          </Button>
        </div>
      </div>
    </div>
  );
};
