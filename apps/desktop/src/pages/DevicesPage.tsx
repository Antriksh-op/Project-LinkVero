import React, { useState } from 'react';
import { Laptop, Plus, RefreshCw, Trash2, ArrowRight } from 'lucide-react';
import { AccessMode, Capability, type SavedDevice } from '@linkvero/shared';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Input,
  StatusDot,
} from '../design-system/components';

interface DevicesPageProps {
  devices: SavedDevice[];
  signallingConnected: boolean;
  onAddDevice: (input: { deviceId: string; customName: string; notes?: string }) => Promise<void>;
  onRemoveDevice: (id: string) => Promise<void>;
  onRefreshPresence: () => Promise<void>;
  onConnect: (deviceId: string) => Promise<void>;
}

export const DevicesPage: React.FC<DevicesPageProps> = ({
  devices,
  signallingConnected,
  onAddDevice,
  onRemoveDevice,
  onRefreshPresence,
  onConnect,
}) => {
  const [deviceId, setDeviceId] = useState('');
  const [customName, setCustomName] = useState('');
  const [notes, setNotes] = useState('');

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!deviceId.trim() || !customName.trim()) return;
    await onAddDevice({ deviceId, customName, notes });
    setDeviceId('');
    setCustomName('');
    setNotes('');
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 20, fontWeight: 700 }}>Device Book</h1>
          <p style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--lv-text-muted)' }}>
            Manage trusted remote computers and check live availability.
          </p>
        </div>
        <Button
          variant="secondary"
          size="sm"
          disabled={!signallingConnected}
          onClick={() => void onRefreshPresence()}
        >
          <RefreshCw size={13} /> Refresh Availability
        </Button>
      </div>

      <Card title="Add Device">
        <form
          onSubmit={(e) => void handleAdd(e)}
          style={{
            display: 'grid',
            gridTemplateColumns: '1fr 1fr 1fr auto',
            gap: 10,
            alignItems: 'center',
          }}
        >
          <Input
            placeholder="Device ID (LV-XXX-XXX-XXX)"
            value={deviceId}
            onChange={(e) => setDeviceId(e.target.value)}
            style={{ fontFamily: 'var(--lv-font-mono)' }}
          />
          <Input
            placeholder="Custom Name (e.g. Office Desktop)"
            value={customName}
            onChange={(e) => setCustomName(e.target.value)}
          />
          <Input
            placeholder="Notes (optional)"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
          <Button type="submit" disabled={!deviceId.trim() || !customName.trim()}>
            <Plus size={14} /> Add
          </Button>
        </form>
      </Card>

      <Card title={`Saved Devices (${devices.length})`}>
        {devices.length === 0 ? (
          <EmptyState
            icon={<Laptop size={28} />}
            title="Your Device Book is empty"
            description="Save devices you connect to regularly so you can verify availability and connect with one click."
          />
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {devices.map((d) => (
              <div
                key={d.id}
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
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <StatusDot status={d.status} />
                  <div>
                    <div style={{ fontSize: 14, fontWeight: 600 }}>{d.customName}</div>
                    <div style={{ fontSize: 12, color: 'var(--lv-text-muted)' }}>
                      <code style={{ fontFamily: 'var(--lv-font-mono)' }}>{d.deviceId}</code>
                      {d.notes ? ` · ${d.notes}` : ''}
                    </div>
                  </div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <Badge tone={d.status === 'online' ? 'success' : 'neutral'}>
                    {d.status}
                  </Badge>
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={!signallingConnected}
                    onClick={() => void onConnect(d.deviceId)}
                  >
                    Connect <ArrowRight size={13} />
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => void onRemoveDevice(d.id)}
                    title="Remove device"
                  >
                    <Trash2 size={14} />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
};
