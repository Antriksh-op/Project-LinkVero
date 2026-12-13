import React, { useEffect, useRef, useState } from 'react';
import {
  Monitor,
  Maximize2,
  Mic,
  MicOff,
  Clipboard,
  MessageSquare,
  FolderUp,
  PhoneOff,
  RefreshCw,
  Shield,
  Cast,
  Send,
  Lock,
  EyeOff,
  Eye,
} from 'lucide-react';
import {
  AccessMode,
  SessionStatus,
  SharingMode,
  type ChatMessage,
  type DisplayInfo,
  type RemoteSession,
  type ScreenSourceInfo,
} from '@linkvero/shared';
import { Badge, Button, Card, EmptyState, Input, Select } from '../design-system/components';
import type { PeerStatsSnapshot } from '../modules/webrtcManager';

interface RemoteAccessPageProps {
  sessions: RemoteSession[];
  peerStats?: Record<string, PeerStatsSnapshot>;
  remoteStreams?: Record<string, MediaStream>;
  remoteAudioStreams?: Record<string, MediaStream>;
  remoteCursor?: 'default' | 'crosshair' | 'pointer' | 'none';
  chatMessages?: Record<string, ChatMessage[]>;
  onStartScreenShare?: (sessionId: string, sourceId: string) => Promise<void>;
  onSendRemoteInput?: (
    sessionId: string,
    event:
      | { kind: 'mouse_move'; x: number; y: number }
      | { kind: 'mouse_click'; button: 'left' | 'right' | 'middle'; action: 'down' | 'up' }
      | { kind: 'mouse_scroll'; deltaX: number; deltaY: number }
      | { kind: 'key'; key: string; action: 'down' | 'up' },
  ) => void;
  onSyncClipboard?: (sessionId: string) => Promise<void>;
  onSendChat?: (sessionId: string, text: string) => void;
  onJoinVoice?: (sessionId: string, muted: boolean) => Promise<boolean>;
  onSetVoiceMuted?: (sessionId: string, muted: boolean) => void;
  onLeaveVoice?: (sessionId: string) => void;
  onTogglePrivacyMode?: (sessionId: string, paused: boolean) => void;
  onOpenFiles?: () => void;
  onTerminateSession: (sessionId: string) => Promise<void>;
}

export const RemoteAccessPage: React.FC<RemoteAccessPageProps> = ({
  sessions,
  peerStats = {},
  remoteStreams = {},
  remoteAudioStreams = {},
  remoteCursor = 'default',
  chatMessages = {},
  onStartScreenShare,
  onSendRemoteInput,
  onSyncClipboard,
  onSendChat,
  onJoinVoice,
  onSetVoiceMuted,
  onLeaveVoice,
  onTogglePrivacyMode,
  onOpenFiles,
  onTerminateSession,
}) => {
  const activeSessions = sessions.filter(
    (s) => s.status === SessionStatus.ACTIVE || s.status === SessionStatus.CONNECTING,
  );
  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(null);
  const activeSession =
    activeSessions.find((s) => s.sessionId === selectedSessionId) ?? activeSessions[0];

  const activeStats = activeSession ? peerStats[activeSession.sessionId] : undefined;
  const remoteStream = activeSession ? remoteStreams[activeSession.sessionId] : undefined;
  const remoteAudio = activeSession ? remoteAudioStreams[activeSession.sessionId] : undefined;
  const messages = activeSession ? (chatMessages[activeSession.sessionId] ?? []) : [];

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const lastMoveSentRef = useRef<number>(0);

  const [isFullscreen, setIsFullscreen] = useState(false);
  const [displays, setDisplays] = useState<DisplayInfo[]>([]);
  const [sharingMode, setSharingMode] = useState<SharingMode>(SharingMode.ENTIRE_DESKTOP);
  const [sources, setSources] = useState<ScreenSourceInfo[]>([]);
  const [selectedSourceId, setSelectedSourceId] = useState<string>('');
  const [chatOpen, setChatOpen] = useState(false);
  const [chatDraft, setChatDraft] = useState('');
  const [voiceJoined, setVoiceJoined] = useState(false);
  const [voiceMuted, setVoiceMuted] = useState(false);

  useEffect(() => {
    if (videoRef.current && remoteStream) {
      videoRef.current.srcObject = remoteStream;
    }
  }, [remoteStream]);

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(document.fullscreenElement === viewportRef.current);
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  useEffect(() => {
    if (audioRef.current && remoteAudio) {
      audioRef.current.srcObject = remoteAudio;
      audioRef.current.volume = 1.0;
      void audioRef.current.play().catch(() => {});
    }
  }, [remoteAudio]);

  const loadLocalSources = async (mode: SharingMode) => {
    const [displayList, sourceList] = await Promise.all([
      window.linkvero.listDisplays(),
      window.linkvero.listShareableSources(mode),
    ]);
    setDisplays(displayList);
    setSources(sourceList);
    if (sourceList[0] && !sourceList.some((s) => s.id === selectedSourceId)) {
      setSelectedSourceId(sourceList[0].id);
    }
  };

  useEffect(() => {
    void loadLocalSources(sharingMode);
  }, [sharingMode]);

  const handleToggleVoice = async () => {
    if (!activeSession) return;
    if (voiceJoined) {
      onLeaveVoice?.(activeSession.sessionId);
      setVoiceJoined(false);
    } else {
      const ok = await onJoinVoice?.(activeSession.sessionId, voiceMuted);
      if (ok) setVoiceJoined(true);
    }
  };

  const handleToggleMute = () => {
    if (!activeSession) return;
    const next = !voiceMuted;
    setVoiceMuted(next);
    onSetVoiceMuted?.(activeSession.sessionId, next);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <audio ref={audioRef} autoPlay />

      {/* Multi-Session Switcher */}
      {activeSessions.length > 1 && (
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {activeSessions.map((s) => (
            <Button
              key={s.sessionId}
              size="sm"
              variant={activeSession?.sessionId === s.sessionId ? 'primary' : 'secondary'}
              onClick={() => setSelectedSessionId(s.sessionId)}
            >
              {s.peerDeviceName} ({s.permissions.mode})
            </Button>
          ))}
        </div>
      )}

      {/* Top Session Control Bar */}
      <Card style={{ padding: 14 }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 10,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <Badge tone={activeSession ? 'success' : 'neutral'}>
              {activeSession ? `Session: ${activeSession.peerDeviceId}` : 'No Active Peer'}
            </Badge>
            <Badge tone="accent">
              <Shield size={12} />{' '}
              {activeSession?.permissions.mode ?? AccessMode.VIEW_ONLY}
            </Badge>
            {activeStats?.e2eeActive && (
              <Badge tone="success">
                <Lock size={11} /> E2EE Verified
              </Badge>
            )}
            {remoteAudio && (
              <Badge tone="success">
                <Mic size={11} /> Voice Receiving
              </Badge>
            )}
            <Select
              value={sharingMode}
              onChange={(e) => setSharingMode(e.target.value as SharingMode)}
              title="Selective Screen Sharing Mode"
            >
              <option value={SharingMode.ENTIRE_DESKTOP}>Share: Entire Desktop</option>
              <option value={SharingMode.APPLICATION}>Share: Application</option>
              <option value={SharingMode.WINDOW}>Share: Individual Window</option>
            </Select>
            <Select
              value={selectedSourceId}
              onChange={(e) => setSelectedSourceId(e.target.value)}
              style={{ maxWidth: 220 }}
            >
              {sources.map((src) => (
                <option key={src.id} value={src.id}>
                  {src.name}
                </option>
              ))}
            </Select>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => void loadLocalSources(sharingMode)}
            >
              <RefreshCw size={13} /> Refresh
            </Button>
            {activeSession && activeSession.direction === 'incoming' && selectedSourceId && (
              <>
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => void onStartScreenShare?.(activeSession.sessionId, selectedSourceId)}
                >
                  <Cast size={13} /> Share Screen
                </Button>
                <Button
                  variant={activeStats?.privacyPaused ? 'danger' : 'secondary'}
                  size="sm"
                  onClick={() =>
                    onTogglePrivacyMode?.(
                      activeSession.sessionId,
                      !(activeStats?.privacyPaused ?? false),
                    )
                  }
                  title="Pause screen sharing immediately without disconnecting"
                >
                  {activeStats?.privacyPaused ? <EyeOff size={13} /> : <Eye size={13} />}
                  {activeStats?.privacyPaused ? 'Privacy Paused' : 'Privacy Mode'}
                </Button>
              </>
            )}
            <Button
              variant="secondary"
              size="sm"
              disabled={!activeSession}
              onClick={() => activeSession && void onSyncClipboard?.(activeSession.sessionId)}
              title="Send local clipboard text to peer (requires permission)"
            >
              <Clipboard size={13} /> Sync Clipboard
            </Button>
            <Button
              variant="secondary"
              size="sm"
              disabled={!activeSession}
              onClick={() => onOpenFiles?.()}
            >
              <FolderUp size={13} /> Files
            </Button>
            <Button
              variant={voiceJoined ? 'primary' : 'secondary'}
              size="sm"
              disabled={!activeSession}
              onClick={() => void handleToggleVoice()}
            >
              {voiceJoined ? <Mic size={13} /> : <MicOff size={13} />}
              {voiceJoined ? 'Leave Voice' : 'Join Voice'}
            </Button>
            {voiceJoined && (
              <Button variant="secondary" size="sm" onClick={handleToggleMute}>
                {voiceMuted ? 'Unmute' : 'Mute'}
              </Button>
            )}
            <Button
              variant={chatOpen ? 'primary' : 'secondary'}
              size="sm"
              disabled={!activeSession}
              onClick={() => setChatOpen((v) => !v)}
            >
              <MessageSquare size={13} /> Chat {messages.length > 0 ? `(${messages.length})` : ''}
            </Button>
            <Button
              variant="secondary"
              size="sm"
              disabled={!remoteStream}
              onClick={() => void viewportRef.current?.requestFullscreen()}
              title="Full-Screen Mode"
            >
              <Maximize2 size={13} />
            </Button>
            {activeSession && (
              <Button
                variant="danger"
                size="sm"
                onClick={() => void onTerminateSession(activeSession.sessionId)}
              >
                <PhoneOff size={13} /> Disconnect
              </Button>
            )}
          </div>
        </div>
      </Card>

      {/* Main Viewport + Optional Chat Drawer */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: chatOpen && activeSession ? '1fr 310px' : '1fr',
          gap: 14,
          alignItems: 'stretch',
        }}
      >
        <Card
          title="Remote Desktop Viewport"
          subtitle={`Detected ${displays.length} local monitor(s) · Selective sharing mode: ${sharingMode}`}
        >
          {activeSession ? (
            remoteStream ? (
              <div
                ref={viewportRef}
                tabIndex={0}
                style={{
                  background: '#000',
                  borderRadius: 'var(--lv-radius-md)',
                  overflow: 'hidden',
                  outline: 'none',
                }}
                onKeyDown={(e) => {
                  if (activeSession.permissions.mode === AccessMode.VIEW_ONLY) return;
                  onSendRemoteInput?.(activeSession.sessionId, {
                    kind: 'key',
                    key: e.key,
                    action: 'down',
                  });
                }}
                onKeyUp={(e) => {
                  if (activeSession.permissions.mode === AccessMode.VIEW_ONLY) return;
                  onSendRemoteInput?.(activeSession.sessionId, {
                    kind: 'key',
                    key: e.key,
                    action: 'up',
                  });
                }}
              >
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  style={{
                    width: '100%',
                    height: isFullscreen ? '100vh' : 'auto',
                    maxHeight: isFullscreen ? 'none' : 540,
                    objectFit: 'contain',
                    display: 'block',
                    cursor: remoteCursor,
                  }}
                  onMouseMove={(e) => {
                    if (activeSession.permissions.mode === AccessMode.VIEW_ONLY) return;
                    const now = performance.now();
                    if (now - lastMoveSentRef.current < 25) return;
                    lastMoveSentRef.current = now;

                    const video = e.currentTarget;
                    const rect = video.getBoundingClientRect();
                    const vw = video.videoWidth || rect.width;
                    const vh = video.videoHeight || rect.height;
                    const scale = Math.min(rect.width / vw, rect.height / vh);
                    const renderedW = vw * scale;
                    const renderedH = vh * scale;
                    const offsetX = (rect.width - renderedW) / 2;
                    const offsetY = (rect.height - renderedH) / 2;
                    const nx = (e.clientX - rect.left - offsetX) / renderedW;
                    const ny = (e.clientY - rect.top - offsetY) / renderedH;
                    if (nx < 0 || nx > 1 || ny < 0 || ny > 1) return;

                    onSendRemoteInput?.(activeSession.sessionId, {
                      kind: 'mouse_move',
                      x: nx,
                      y: ny,
                    });
                  }}
                  onMouseDown={(e) => {
                    if (activeSession.permissions.mode === AccessMode.VIEW_ONLY) return;
                    const btn = e.button === 2 ? 'right' : e.button === 1 ? 'middle' : 'left';
                    onSendRemoteInput?.(activeSession.sessionId, {
                      kind: 'mouse_click',
                      button: btn,
                      action: 'down',
                    });
                  }}
                  onMouseUp={(e) => {
                    if (activeSession.permissions.mode === AccessMode.VIEW_ONLY) return;
                    const btn = e.button === 2 ? 'right' : e.button === 1 ? 'middle' : 'left';
                    onSendRemoteInput?.(activeSession.sessionId, {
                      kind: 'mouse_click',
                      button: btn,
                      action: 'up',
                    });
                  }}
                  onWheel={(e) => {
                    if (activeSession.permissions.mode === AccessMode.VIEW_ONLY) return;
                    onSendRemoteInput?.(activeSession.sessionId, {
                      kind: 'mouse_scroll',
                      deltaX: e.deltaX,
                      deltaY: e.deltaY,
                    });
                  }}
                  onContextMenu={(e) => e.preventDefault()}
                />
              </div>
            ) : (
              <EmptyState
                icon={<Monitor size={32} />}
                title={`Session ${activeSession.status} with ${activeSession.peerDeviceId}`}
                description={`WebRTC ICE: ${activeStats?.iceState ?? 'initializing'} · DataChannel: ${activeStats?.dataChannelOpen ? 'open' : 'connecting'} · RTT: ${activeStats?.rttMs != null ? `${activeStats.rttMs} ms` : '—'} · Transport: ${activeStats?.transportType ?? 'none'}. ${activeSession.direction === 'incoming' ? 'Click "Share Screen" above to start streaming.' : 'Waiting for host to share screen...'}`}
              />
            )
          ) : (
            <div
              style={{
                background: 'var(--lv-bg-subtle)',
                borderRadius: 'var(--lv-radius-md)',
                padding: 20,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: 12,
              }}
            >
              {sources.find((s) => s.id === selectedSourceId)?.thumbnailDataUrl ? (
                <img
                  src={sources.find((s) => s.id === selectedSourceId)?.thumbnailDataUrl}
                  alt="Selected shareable source preview"
                  style={{
                    maxWidth: '100%',
                    maxHeight: 360,
                    borderRadius: 'var(--lv-radius-sm)',
                    border: '1px solid var(--lv-border-strong)',
                  }}
                />
              ) : (
                <Monitor size={40} />
              )}
              <div style={{ fontSize: 13, color: 'var(--lv-text-secondary)', textAlign: 'center' }}>
                <strong>Local Shareable Source Preview</strong> — Connect to a peer from Home or
                Devices to start a remote session.
              </div>
            </div>
          )}
        </Card>

        {chatOpen && activeSession && (
          <Card
            title="Session Chat"
            style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}
          >
            <div
              style={{
                flex: 1,
                minHeight: 240,
                maxHeight: 420,
                overflowY: 'auto',
                display: 'flex',
                flexDirection: 'column',
                gap: 8,
                marginBottom: 12,
              }}
            >
              {messages.length === 0 ? (
                <div style={{ fontSize: 12, color: 'var(--lv-text-muted)', textAlign: 'center', marginTop: 24 }}>
                  No messages yet.
                </div>
              ) : (
                messages.map((m) => (
                  <div
                    key={m.messageId}
                    style={{
                      padding: '8px 10px',
                      borderRadius: 'var(--lv-radius-sm)',
                      background: 'var(--lv-bg-subtle)',
                      fontSize: 12,
                    }}
                  >
                    <div style={{ fontWeight: 600, marginBottom: 2 }}>{m.senderName}</div>
                    <div>{m.text}</div>
                  </div>
                ))
              )}
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!chatDraft.trim()) return;
                onSendChat?.(activeSession.sessionId, chatDraft.trim());
                setChatDraft('');
              }}
              style={{ display: 'flex', gap: 8 }}
            >
              <Input
                placeholder="Type a message..."
                value={chatDraft}
                onChange={(e) => setChatDraft(e.target.value)}
              />
              <Button type="submit" size="sm" disabled={!chatDraft.trim()}>
                <Send size={13} />
              </Button>
            </form>
          </Card>
        )}
      </div>
    </div>
  );
};
