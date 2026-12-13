import React, { useRef } from 'react';
import { FolderSync, Upload, X, Download } from 'lucide-react';
import type { FileTransferItem } from '@linkvero/shared';
import { Badge, Button, Card, EmptyState } from '../design-system/components';

interface FileTransferPageProps {
  transfers?: FileTransferItem[];
  activeSessionId?: string | null;
  onSendFile?: (sessionId: string, file: File) => Promise<void>;
  onCancelTransfer?: (transferId: string) => void;
}

export const FileTransferPage: React.FC<FileTransferPageProps> = ({
  transfers = [],
  activeSessionId = null,
  onSendFile,
  onCancelTransfer,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 20, fontWeight: 700 }}>File Transfer</h1>
          <p style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--lv-text-muted)' }}>
            Permission-controlled file transfers between connected devices.
          </p>
        </div>
        <div>
          <input
            ref={fileInputRef}
            type="file"
            style={{ display: 'none' }}
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file && activeSessionId) {
                void onSendFile?.(activeSessionId, file);
              }
              e.target.value = '';
            }}
          />
          <Button
            disabled={!activeSessionId}
            onClick={() => fileInputRef.current?.click()}
          >
            <Upload size={14} /> Send File
          </Button>
        </div>
      </div>

      <Card title={`Transfer Queue & History (${transfers.length})`}>
        {transfers.length === 0 ? (
          <EmptyState
            icon={<FolderSync size={28} />}
            title="No active file transfers"
            description={
              activeSessionId
                ? 'Click "Send File" above to send a file over your active WebRTC DataChannel.'
                : 'Connect to a peer first to send or receive files.'
            }
          />
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {transfers.map((t) => {
              const pct =
                t.sizeBytes > 0 ? Math.round((t.bytesTransferred / t.sizeBytes) * 100) : 100;
              return (
                <div
                  key={t.transferId}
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
                    <div style={{ fontSize: 13, fontWeight: 600 }}>{t.fileName}</div>
                    <div style={{ fontSize: 11, color: 'var(--lv-text-muted)' }}>
                      {t.direction.toUpperCase()} · {pct}% ({t.bytesTransferred} / {t.sizeBytes} bytes)
                    </div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <Badge tone={t.status === 'completed' ? 'success' : 'accent'}>
                      {t.status}
                    </Badge>
                    {t.status === 'completed' && t.downloadUrl && (
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => {
                          const a = document.createElement('a');
                          a.href = t.downloadUrl!;
                          a.download = t.fileName;
                          a.click();
                        }}
                      >
                        <Download size={13} /> Download
                      </Button>
                    )}
                    {t.status === 'in_progress' && (
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => onCancelTransfer?.(t.transferId)}
                      >
                        <X size={13} />
                      </Button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Card>
    </div>
  );
};
