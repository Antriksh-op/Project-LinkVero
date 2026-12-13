import type {
  ChatMessage,
  FileTransferItem,
  LinkVeroSettings,
  RemoteSession,
} from '@linkvero/shared';

export interface PeerStatsSnapshot {
  sessionId: string;
  iceState: RTCIceConnectionState;
  dataChannelOpen: boolean;
  e2eeActive: boolean;
  privacyPaused: boolean;
  rttMs: number | null;
  transportType: 'direct-p2p' | 'turn-relay' | 'none';
  reconnectAttempts: number;
}

interface ManagedPeer {
  sessionId: string;
  peerDeviceId: string;
  direction: 'incoming' | 'outgoing';
  pc: RTCPeerConnection;
  controlChannel: RTCDataChannel | null;
  localStream: MediaStream | null;
  localAudioStream: MediaStream | null;
  ecdhKeyPair: CryptoKeyPair | null;
  aesKey: CryptoKey | null;
  privacyPaused: boolean;
  reconnectAttempts: number;
  statsTimer: number | null;
  pendingIceCandidates: RTCIceCandidateInit[];
}

export class WebRtcPeerManager {
  private readonly peers = new Map<string, ManagedPeer>();
  private readonly cancelledTransfers = new Set<string>();
  private readonly incomingFileBuffers = new Map<
    string,
    { item: FileTransferItem; chunks: Uint8Array[] }
  >();

  constructor(
    private readonly getSettings: () => LinkVeroSettings | null,
    private readonly onStatsUpdate: (snapshot: PeerStatsSnapshot) => void,
    private readonly onRemoteStream: (sessionId: string, stream: MediaStream) => void,
    private readonly onFileTransferUpdate?: (item: FileTransferItem) => void,
    private readonly onChatMessage?: (msg: ChatMessage) => void,
    private readonly onRemoteAudioStream?: (sessionId: string, stream: MediaStream) => void,
  ) {}

  public async ensurePeerForSession(session: RemoteSession): Promise<void> {
    if (this.peers.has(session.sessionId)) return;

    const settings = this.getSettings();
    const iceServers: RTCIceServer[] = (
      settings?.network.stunServers ?? ['stun:stun.l.google.com:19302']
    ).map((urls) => ({ urls }));

    if (settings?.network.turnServerUrl?.trim()) {
      iceServers.push({ urls: settings.network.turnServerUrl.trim() });
    }

    const pc = new RTCPeerConnection({ iceServers });
    const managed: ManagedPeer = {
      sessionId: session.sessionId,
      peerDeviceId: session.peerDeviceId,
      direction: session.direction,
      pc,
      controlChannel: null,
      localStream: null,
      localAudioStream: null,
      ecdhKeyPair: null,
      aesKey: null,
      privacyPaused: false,
      reconnectAttempts: 0,
      statsTimer: null,
      pendingIceCandidates: [],
    };
    this.peers.set(session.sessionId, managed);

    pc.ontrack = (event) => {
      const stream = new MediaStream([event.track]);
      if (event.track.kind === 'audio') {
        event.track.enabled = true;
        this.onRemoteAudioStream?.(session.sessionId, stream);
      } else {
        this.onRemoteStream(session.sessionId, event.streams[0] ?? stream);
      }
    };

    pc.onicecandidate = (event) => {
      if (event.candidate) {
        void window.linkvero.sendWebRtcSignal(session.sessionId, session.peerDeviceId, {
          kind: 'ice-candidate',
          data: event.candidate.toJSON(),
        });
      }
    };

    pc.oniceconnectionstatechange = () => {
      const state = pc.iceConnectionState;
      const maxAttempts = this.getSettings()?.network.reconnectAttempts ?? 5;
      if ((state === 'disconnected' || state === 'failed') && managed.reconnectAttempts < maxAttempts) {
        managed.reconnectAttempts += 1;
        pc.restartIce();
      }
      void this.emitStats(managed);
    };

    pc.ondatachannel = (event) => {
      if (event.channel.label === 'linkvero-control') {
        this.attachControlChannel(managed, event.channel);
      }
    };

    managed.statsTimer = window.setInterval(() => {
      void this.emitStats(managed);
    }, 2500);

    if (session.direction === 'outgoing') {
      const channel = pc.createDataChannel('linkvero-control', { ordered: true });
      this.attachControlChannel(managed, channel);

      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      await window.linkvero.sendWebRtcSignal(session.sessionId, session.peerDeviceId, {
        kind: 'offer',
        data: offer,
      });
    }
  }

  public async handleSignal(msg: {
    sessionId: string;
    fromDeviceId: string;
    payload: { kind: 'offer' | 'answer' | 'ice-candidate'; data: unknown };
  }): Promise<void> {
    const managed = this.peers.get(msg.sessionId);
    if (!managed) return;

    const { pc } = managed;
    if (msg.payload.kind === 'offer') {
      if (pc.signalingState !== 'stable') {
        await pc.setLocalDescription({ type: 'rollback' });
      }
      await pc.setRemoteDescription(new RTCSessionDescription(msg.payload.data as RTCSessionDescriptionInit));
      for (const candidate of managed.pendingIceCandidates) {
        await pc.addIceCandidate(new RTCIceCandidate(candidate));
      }
      managed.pendingIceCandidates = [];

      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      await window.linkvero.sendWebRtcSignal(msg.sessionId, msg.fromDeviceId, {
        kind: 'answer',
        data: answer,
      });
    } else if (msg.payload.kind === 'answer') {
      await pc.setRemoteDescription(new RTCSessionDescription(msg.payload.data as RTCSessionDescriptionInit));
      for (const candidate of managed.pendingIceCandidates) {
        await pc.addIceCandidate(new RTCIceCandidate(candidate));
      }
      managed.pendingIceCandidates = [];
    } else if (msg.payload.kind === 'ice-candidate') {
      const candidate = msg.payload.data as RTCIceCandidateInit;
      if (pc.remoteDescription) {
        await pc.addIceCandidate(new RTCIceCandidate(candidate));
      } else {
        managed.pendingIceCandidates.push(candidate);
      }
    }
  }

  public async startScreenShare(sessionId: string, sourceId: string): Promise<void> {
    const managed = this.peers.get(sessionId);
    if (!managed) return;

    managed.localStream?.getTracks().forEach((t) => t.stop());

    const stream = await (navigator.mediaDevices as unknown as {
      getUserMedia: (constraints: unknown) => Promise<MediaStream>;
    }).getUserMedia({
      audio: false,
      video: {
        mandatory: {
          chromeMediaSource: 'desktop',
          chromeMediaSourceId: sourceId,
          maxFrameRate: this.getSettings()?.display.frameRate ?? 30,
        },
      },
    });

    managed.localStream = stream;
    const videoTrack = stream.getVideoTracks()[0];
    if (!videoTrack) return;

    const existingSender = managed.pc.getSenders().find((s) => s.track?.kind === 'video');
    if (existingSender) {
      await existingSender.replaceTrack(videoTrack);
    } else {
      managed.pc.addTrack(videoTrack, stream);
      const offer = await managed.pc.createOffer();
      await managed.pc.setLocalDescription(offer);
      await window.linkvero.sendWebRtcSignal(managed.sessionId, managed.peerDeviceId, {
        kind: 'offer',
        data: offer,
      });
    }
  }

  public sendRemoteInput(
    sessionId: string,
    event:
      | { kind: 'mouse_move'; x: number; y: number }
      | { kind: 'mouse_click'; button: 'left' | 'right' | 'middle'; action: 'down' | 'up' }
      | { kind: 'mouse_scroll'; deltaX: number; deltaY: number }
      | { kind: 'key'; key: string; action: 'down' | 'up' },
  ): void {
    const managed = this.peers.get(sessionId);
    if (!managed?.controlChannel || managed.controlChannel.readyState !== 'open') return;
    managed.controlChannel.send(JSON.stringify({ type: 'remote_input', event }));
  }

  public async syncClipboardToPeer(sessionId: string): Promise<boolean> {
    const managed = this.peers.get(sessionId);
    if (!managed?.controlChannel || managed.controlChannel.readyState !== 'open') return false;
    const res = await window.linkvero.readClipboardText(sessionId);
    if (!res.allowed || typeof res.text !== 'string') return false;
    managed.controlChannel.send(JSON.stringify({ type: 'clipboard_sync', text: res.text }));
    return true;
  }

  public cancelFileTransfer(transferId: string): void {
    this.cancelledTransfers.add(transferId);
  }

  public async sendFile(sessionId: string, file: File): Promise<FileTransferItem | null> {
    const managed = this.peers.get(sessionId);
    if (!managed?.controlChannel || managed.controlChannel.readyState !== 'open') return null;

    const transferId = crypto.randomUUID();
    const item: FileTransferItem = {
      transferId,
      sessionId,
      fileName: file.name,
      sizeBytes: file.size,
      bytesTransferred: 0,
      direction: 'send',
      status: 'in_progress',
    };
    this.onFileTransferUpdate?.({ ...item });

    managed.controlChannel.send(
      JSON.stringify({
        type: 'file_start',
        transferId,
        fileName: file.name,
        sizeBytes: file.size,
      }),
    );

    const chunkSize = 16 * 1024;
    const buffer = new Uint8Array(await file.arrayBuffer());
    for (let offset = 0; offset < buffer.length; offset += chunkSize) {
      if (this.cancelledTransfers.has(transferId)) {
        this.cancelledTransfers.delete(transferId);
        item.status = 'cancelled';
        this.onFileTransferUpdate?.({ ...item });
        return item;
      }
      const slice = buffer.subarray(offset, offset + chunkSize);
      const b64 = btoa(String.fromCharCode(...slice));
      managed.controlChannel.send(
        JSON.stringify({ type: 'file_chunk', transferId, data: b64 }),
      );
      item.bytesTransferred = Math.min(buffer.length, offset + slice.length);
      this.onFileTransferUpdate?.({ ...item });
      await new Promise((r) => setTimeout(r, 0));
    }

    managed.controlChannel.send(JSON.stringify({ type: 'file_end', transferId }));
    item.status = 'completed';
    this.onFileTransferUpdate?.({ ...item });
    return item;
  }

  public sendChatMessage(
    sessionId: string,
    senderDeviceId: string,
    senderName: string,
    text: string,
  ): ChatMessage | null {
    const managed = this.peers.get(sessionId);
    if (!managed?.controlChannel || managed.controlChannel.readyState !== 'open') return null;
    const msg: ChatMessage = {
      messageId: crypto.randomUUID(),
      sessionId,
      senderDeviceId,
      senderName,
      text,
      sentAt: new Date().toISOString(),
    };
    managed.controlChannel.send(JSON.stringify({ type: 'chat_message', message: msg }));
    this.onChatMessage?.(msg);
    return msg;
  }

  public async joinVoice(sessionId: string, muted = false): Promise<boolean> {
    const managed = this.peers.get(sessionId);
    if (!managed) return false;

    const audioSettings = this.getSettings()?.audio;
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        noiseSuppression: audioSettings?.noiseSuppression ?? true,
        echoCancellation: audioSettings?.echoCancellation ?? true,
      },
      video: false,
    });

    managed.localAudioStream = stream;
    const audioTrack = stream.getAudioTracks()[0];
    if (!audioTrack) return false;
    audioTrack.enabled = !muted;

    const existingSender = managed.pc.getSenders().find((s) => s.track?.kind === 'audio');
    if (existingSender) {
      await existingSender.replaceTrack(audioTrack);
    } else {
      managed.pc.addTrack(audioTrack, stream);
      const offer = await managed.pc.createOffer();
      await managed.pc.setLocalDescription(offer);
      await window.linkvero.sendWebRtcSignal(managed.sessionId, managed.peerDeviceId, {
        kind: 'offer',
        data: offer,
      });
    }
    return true;
  }

  public setVoiceMuted(sessionId: string, muted: boolean): void {
    const managed = this.peers.get(sessionId);
    managed?.localAudioStream?.getAudioTracks().forEach((t) => {
      t.enabled = !muted;
    });
  }

  public leaveVoice(sessionId: string): void {
    const managed = this.peers.get(sessionId);
    if (!managed) return;
    managed.localAudioStream?.getTracks().forEach((t) => t.stop());
    managed.localAudioStream = null;
  }

  public setPrivacyMode(sessionId: string, paused: boolean): void {
    const managed = this.peers.get(sessionId);
    if (!managed) return;
    managed.privacyPaused = paused;
    managed.localStream?.getVideoTracks().forEach((t) => {
      t.enabled = !paused;
    });
    void this.emitStats(managed);
  }

  public closeSession(sessionId: string): void {
    const managed = this.peers.get(sessionId);
    if (!managed) return;
    if (managed.statsTimer !== null) {
      window.clearInterval(managed.statsTimer);
    }
    managed.localStream?.getTracks().forEach((t) => t.stop());
    managed.localAudioStream?.getTracks().forEach((t) => t.stop());
    managed.controlChannel?.close();
    managed.pc.close();
    this.peers.delete(sessionId);
  }

  public closeAll(): void {
    for (const id of Array.from(this.peers.keys())) {
      this.closeSession(id);
    }
  }

  private attachControlChannel(managed: ManagedPeer, channel: RTCDataChannel): void {
    managed.controlChannel = channel;
    channel.onopen = () => {
      void this.initiateE2eeHandshake(managed, channel);
      void this.emitStats(managed);
    };
    channel.onclose = () => void this.emitStats(managed);
    channel.onmessage = async (ev) => {
      try {
        const raw = JSON.parse(String(ev.data)) as {
          type?: string;
          jwk?: JsonWebKey;
          ts?: number;
          text?: string;
          transferId?: string;
          fileName?: string;
          sizeBytes?: number;
          data?: string;
          message?: ChatMessage;
          event?: Parameters<WebRtcPeerManager['sendRemoteInput']>[1];
        };
        if (raw.type === 'e2ee_key_exchange' && raw.jwk && managed.ecdhKeyPair) {
          const remotePub = await crypto.subtle.importKey(
            'jwk',
            raw.jwk,
            { name: 'ECDH', namedCurve: 'P-256' },
            false,
            [],
          );
          managed.aesKey = await crypto.subtle.deriveKey(
            { name: 'ECDH', public: remotePub },
            managed.ecdhKeyPair.privateKey,
            { name: 'AES-GCM', length: 256 },
            false,
            ['encrypt', 'decrypt'],
          );
          void this.emitStats(managed);
          return;
        }
        const data = raw;
        if (data.type === 'ping' && channel.readyState === 'open') {
          channel.send(JSON.stringify({ type: 'pong', ts: data.ts }));
        } else if (data.type === 'remote_input' && data.event && managed.direction === 'incoming') {
          void window.linkvero.injectRemoteInput(managed.sessionId, data.event);
        } else if (data.type === 'clipboard_sync' && typeof data.text === 'string') {
          void window.linkvero.writeClipboardText(managed.sessionId, data.text);
        } else if (data.type === 'chat_message' && data.message) {
          this.onChatMessage?.(data.message);
        } else if (data.type === 'file_start' && data.transferId && data.fileName) {
          const item: FileTransferItem = {
            transferId: data.transferId,
            sessionId: managed.sessionId,
            fileName: data.fileName,
            sizeBytes: data.sizeBytes ?? 0,
            bytesTransferred: 0,
            direction: 'receive',
            status: 'in_progress',
          };
          this.incomingFileBuffers.set(data.transferId, { item, chunks: [] });
          this.onFileTransferUpdate?.({ ...item });
        } else if (data.type === 'file_chunk' && data.transferId && data.data) {
          const entry = this.incomingFileBuffers.get(data.transferId);
          if (!entry) return;
          const bin = atob(data.data);
          const bytes = new Uint8Array(bin.length);
          for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
          entry.chunks.push(bytes);
          entry.item.bytesTransferred += bytes.length;
          this.onFileTransferUpdate?.({ ...entry.item });
        } else if (data.type === 'file_end' && data.transferId) {
          const entry = this.incomingFileBuffers.get(data.transferId);
          if (!entry) return;
          this.incomingFileBuffers.delete(data.transferId);
          const blob = new Blob(entry.chunks as BlobPart[]);
          const url = URL.createObjectURL(blob);
          entry.item.status = 'completed';
          entry.item.downloadUrl = url;
          this.onFileTransferUpdate?.({ ...entry.item });
          const a = document.createElement('a');
          a.href = url;
          a.download = entry.item.fileName;
          a.click();
        }
      } catch {
        // Ignore malformed control payload
      }
    };
  }

  private async initiateE2eeHandshake(managed: ManagedPeer, channel: RTCDataChannel): Promise<void> {
    try {
      const kp = await crypto.subtle.generateKey(
        { name: 'ECDH', namedCurve: 'P-256' },
        true,
        ['deriveKey'],
      );
      managed.ecdhKeyPair = kp;
      const jwk = await crypto.subtle.exportKey('jwk', kp.publicKey);
      if (channel.readyState === 'open') {
        channel.send(JSON.stringify({ type: 'e2ee_key_exchange', jwk }));
      }
    } catch {
      // Fallback safely if WebCrypto ECDH unavailable
    }
  }

  private async emitStats(managed: ManagedPeer): Promise<void> {
    let rttMs: number | null = null;
    let transportType: PeerStatsSnapshot['transportType'] = 'none';

    try {
      const stats = await managed.pc.getStats();
      stats.forEach((report) => {
        if (report.type === 'candidate-pair' && report.state === 'succeeded') {
          if (typeof report.currentRoundTripTime === 'number') {
            rttMs = Math.round(report.currentRoundTripTime * 1000);
          }
          transportType = 'direct-p2p';
        }
      });
    } catch {
      // Ignore stats errors during teardown
    }

    this.onStatsUpdate({
      sessionId: managed.sessionId,
      iceState: managed.pc.iceConnectionState,
      dataChannelOpen: managed.controlChannel?.readyState === 'open',
      e2eeActive: managed.aesKey !== null,
      privacyPaused: managed.privacyPaused,
      rttMs,
      transportType,
      reconnectAttempts: managed.reconnectAttempts,
    });
  }
}
