import React, { useState } from 'react';
import { Save, RotateCcw } from 'lucide-react';
import { AccessMode, type LinkVeroSettings } from '@linkvero/shared';
import { Button, Card, Input, Select, Toggle } from '../design-system/components';

type SettingsSection =
  | 'general'
  | 'security'
  | 'privacy'
  | 'display'
  | 'audio'
  | 'clipboard'
  | 'network'
  | 'devices';

const SECTIONS: Array<{ id: SettingsSection; label: string }> = [
  { id: 'general', label: 'General' },
  { id: 'security', label: 'Security' },
  { id: 'privacy', label: 'Privacy' },
  { id: 'display', label: 'Display' },
  { id: 'audio', label: 'Audio' },
  { id: 'clipboard', label: 'Clipboard' },
  { id: 'network', label: 'Network' },
  { id: 'devices', label: 'Devices' },
];

interface SettingsPageProps {
  settings: LinkVeroSettings;
  onSave: (next: LinkVeroSettings) => Promise<void>;
  onRegenerateIdentity: () => Promise<void>;
}

export const SettingsPage: React.FC<SettingsPageProps> = ({
  settings,
  onSave,
  onRegenerateIdentity,
}) => {
  const [activeTab, setActiveTab] = useState<SettingsSection>('general');
  const [draft, setDraft] = useState<LinkVeroSettings>(settings);
  const [savedNotice, setSavedNotice] = useState(false);

  const handleSave = async () => {
    await onSave(draft);
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 1800);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 20, fontWeight: 700 }}>Settings</h1>
          <p style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--lv-text-muted)' }}>
            Configure security, privacy, display, audio, clipboard, and network preferences.
          </p>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          {savedNotice && (
            <span style={{ fontSize: 12, color: 'var(--lv-success)', fontWeight: 600 }}>
              Settings saved
            </span>
          )}
          <Button onClick={() => void handleSave()}>
            <Save size={14} /> Save Changes
          </Button>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '200px 1fr', gap: 18 }}>
        <Card style={{ padding: 10 }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            {SECTIONS.map((sec) => (
              <button
                key={sec.id}
                onClick={() => setActiveTab(sec.id)}
                style={{
                  textAlign: 'left',
                  padding: '9px 12px',
                  borderRadius: 'var(--lv-radius-sm)',
                  border: 'none',
                  cursor: 'pointer',
                  fontFamily: 'inherit',
                  fontSize: 13,
                  fontWeight: activeTab === sec.id ? 600 : 500,
                  background:
                    activeTab === sec.id ? 'var(--lv-accent-soft)' : 'transparent',
                  color:
                    activeTab === sec.id ? 'var(--lv-accent)' : 'var(--lv-text-secondary)',
                }}
              >
                {sec.label}
              </button>
            ))}
          </div>
        </Card>

        <Card title={SECTIONS.find((s) => s.id === activeTab)?.label}>
          {activeTab === 'general' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 6 }}>
                  Local Device Name
                </label>
                <Input
                  value={draft.general.deviceName}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      general: { ...draft.general, deviceName: e.target.value },
                    })
                  }
                />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 6 }}>
                  Interface Theme
                </label>
                <Select
                  value={draft.general.theme}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      general: {
                        ...draft.general,
                        theme: e.target.value as 'liquid-glass' | 'dark' | 'light',
                      },
                    })
                  }
                >
                  <option value="liquid-glass">Liquid Glass (Dark)</option>
                  <option value="dark">Midnight Pro (Solid Dark)</option>
                  <option value="light">Clean Light</option>
                </Select>
              </div>
              <Toggle
                checked={draft.general.minimizeToTray}
                onChange={(v) =>
                  setDraft({ ...draft, general: { ...draft.general, minimizeToTray: v } })
                }
                label="Minimize to System Tray"
                description="Keep LinkVero available in the background when the window is closed."
              />
            </div>
          )}

          {activeTab === 'security' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 6 }}>
                  Default Incoming Access Mode
                </label>
                <Select
                  value={draft.security.defaultIncomingMode}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      security: {
                        ...draft.security,
                        defaultIncomingMode: e.target.value as AccessMode,
                      },
                    })
                  }
                >
                  <option value={AccessMode.VIEW_ONLY}>View Only</option>
                  <option value={AccessMode.CONTROLLING}>Controlling</option>
                  <option value={AccessMode.ADMIN}>Admin</option>
                </Select>
              </div>
              <Toggle
                checked={draft.security.requireExplicitApproval}
                onChange={(v) =>
                  setDraft({
                    ...draft,
                    security: { ...draft.security, requireExplicitApproval: v },
                  })
                }
                label="Require Explicit Connection Approval"
                description="Always prompt before allowing any incoming connection."
              />
              <Toggle
                checked={draft.security.allowUnattendedAccess}
                onChange={(v) =>
                  setDraft({
                    ...draft,
                    security: { ...draft.security, allowUnattendedAccess: v },
                  })
                }
                label="Allow Authorized Unattended Access"
                description="Only for explicitly pre-authorized devices with verified keys."
              />
              <div style={{ paddingTop: 10, borderTop: '1px solid var(--lv-border)' }}>
                <Button variant="secondary" size="sm" onClick={() => void onRegenerateIdentity()}>
                  <RotateCcw size={13} /> Regenerate Device Keypair & ID
                </Button>
              </div>
            </div>
          )}

          {activeTab === 'privacy' && (
            <div>
              <Toggle
                checked={draft.privacy.privacyModeEnabled}
                onChange={(v) =>
                  setDraft({ ...draft, privacy: { ...draft.privacy, privacyModeEnabled: v } })
                }
                label="Privacy Mode"
                description="Pause screen sharing immediately when enabled."
              />
              <Toggle
                checked={draft.privacy.showActiveSessionBanner}
                onChange={(v) =>
                  setDraft({
                    ...draft,
                    privacy: { ...draft.privacy, showActiveSessionBanner: v },
                  })
                }
                label="Always Show Active Session Banner"
                description="Visible indicator whenever a remote participant is connected."
              />
            </div>
          )}

          {activeTab === 'display' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 6 }}>
                  Target Streaming Resolution
                </label>
                <Select
                  value={draft.display.resolution}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      display: {
                        ...draft.display,
                        resolution: e.target.value as LinkVeroSettings['display']['resolution'],
                      },
                    })
                  }
                >
                  <option value="native">Native</option>
                  <option value="1080p">1080p</option>
                  <option value="720p">720p</option>
                  <option value="480p">480p</option>
                </Select>
              </div>
              <div>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 6 }}>
                  Frame Rate (FPS)
                </label>
                <Select
                  value={draft.display.frameRate}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      display: {
                        ...draft.display,
                        frameRate: Number(e.target.value) as 15 | 30 | 60,
                      },
                    })
                  }
                >
                  <option value={15}>15 FPS</option>
                  <option value={30}>30 FPS</option>
                  <option value={60}>60 FPS</option>
                </Select>
              </div>
            </div>
          )}

          {activeTab === 'audio' && (
            <div>
              <Toggle
                checked={draft.audio.microphoneEnabledByDefault}
                onChange={(v) =>
                  setDraft({
                    ...draft,
                    audio: { ...draft.audio, microphoneEnabledByDefault: v },
                  })
                }
                label="Enable Microphone by Default on Voice Join"
                description="Leave off to always join voice sessions muted."
              />
              <Toggle
                checked={draft.audio.noiseSuppression}
                onChange={(v) =>
                  setDraft({ ...draft, audio: { ...draft.audio, noiseSuppression: v } })
                }
                label="Noise Suppression"
              />
              <Toggle
                checked={draft.audio.echoCancellation}
                onChange={(v) =>
                  setDraft({ ...draft, audio: { ...draft.audio, echoCancellation: v } })
                }
                label="Echo Cancellation"
              />
            </div>
          )}

          {activeTab === 'clipboard' && (
            <div>
              <Toggle
                checked={draft.clipboard.syncEnabled}
                onChange={(v) =>
                  setDraft({ ...draft, clipboard: { ...draft.clipboard, syncEnabled: v } })
                }
                label="Enable Clipboard Synchronization"
                description="Never silently syncs without explicit session permission."
              />
              <Toggle
                checked={draft.clipboard.allowOutgoingSync}
                onChange={(v) =>
                  setDraft({
                    ...draft,
                    clipboard: { ...draft.clipboard, allowOutgoingSync: v },
                  })
                }
                label="Allow Outgoing Clipboard Sync"
              />
              <Toggle
                checked={draft.clipboard.allowIncomingSync}
                onChange={(v) =>
                  setDraft({
                    ...draft,
                    clipboard: { ...draft.clipboard, allowIncomingSync: v },
                  })
                }
                label="Allow Incoming Clipboard Sync"
              />
            </div>
          )}

          {activeTab === 'network' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 6 }}>
                  Signalling Server URL
                </label>
                <Input
                  value={draft.network.signallingServerUrl}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      network: { ...draft.network, signallingServerUrl: e.target.value },
                    })
                  }
                />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 6 }}>
                  TURN Relay URL (Optional)
                </label>
                <Input
                  placeholder="turn:relay.example.com:3478"
                  value={draft.network.turnServerUrl}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      network: { ...draft.network, turnServerUrl: e.target.value },
                    })
                  }
                />
              </div>
              <Toggle
                checked={draft.network.preferDirectP2P}
                onChange={(v) =>
                  setDraft({ ...draft, network: { ...draft.network, preferDirectP2P: v } })
                }
                label="Prefer Direct Peer-to-Peer (ICE/STUN)"
                description="Falls back to TURN relay when NAT traversal fails."
              />
              <div style={{ paddingTop: 10, borderTop: '1px solid var(--lv-border)' }}>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 6 }}>
                  Google OAuth Client ID (Optional)
                </label>
                <Input
                  placeholder="xxxx.apps.googleusercontent.com"
                  value={draft.auth.googleClientId}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      auth: { ...draft.auth, googleClientId: e.target.value },
                    })
                  }
                />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 6 }}>
                  GitHub OAuth Client ID (Optional)
                </label>
                <Input
                  placeholder="Ov23li..."
                  value={draft.auth.githubClientId}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      auth: { ...draft.auth, githubClientId: e.target.value },
                    })
                  }
                />
              </div>
            </div>
          )}

          {activeTab === 'devices' && (
            <div>
              <Toggle
                checked={draft.devices.autoRefreshPresence}
                onChange={(v) =>
                  setDraft({
                    ...draft,
                    devices: { ...draft.devices, autoRefreshPresence: v },
                  })
                }
                label="Auto-Refresh Saved Device Presence"
                description="Periodically query signalling server for Device Book online status."
              />
            </div>
          )}
        </Card>
      </div>
    </div>
  );
};
