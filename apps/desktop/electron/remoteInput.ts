import { spawn, type ChildProcessByStdio } from 'node:child_process';
import type { Writable } from 'node:stream';
import { screen } from 'electron';

export type RemoteInputEvent =
  | { kind: 'mouse_move'; x: number; y: number }
  | { kind: 'mouse_click'; button: 'left' | 'right' | 'middle'; action: 'down' | 'up' }
  | { kind: 'mouse_scroll'; deltaX: number; deltaY: number }
  | { kind: 'key'; key: string; action: 'down' | 'up' };

const KEY_TO_VK: Record<string, number> = {
  Backspace: 0x08,
  Tab: 0x09,
  Enter: 0x0d,
  Shift: 0x10,
  Control: 0x11,
  Alt: 0x12,
  Escape: 0x1b,
  ' ': 0x20,
  ArrowLeft: 0x25,
  ArrowUp: 0x26,
  ArrowRight: 0x27,
  ArrowDown: 0x28,
  Delete: 0x2e,
};

function resolveVirtualKey(key: string): number | null {
  if (key in KEY_TO_VK) return KEY_TO_VK[key] ?? null;
  if (key.length === 1) {
    const code = key.toUpperCase().charCodeAt(0);
    if ((code >= 0x30 && code <= 0x39) || (code >= 0x41 && code <= 0x5a)) {
      return code;
    }
  }
  return null;
}

/**
 * Windows-first remote input injector using a compiled C# stdin loop inside PowerShell.
 * Uses logical display bounds (matching non-DPI-aware SetCursorPos) for accurate placement
 * and avoids per-event PowerShell parsing overhead for instant cursor response.
 */
export class WindowsRemoteInputInjector {
  private ps: ChildProcessByStdio<Writable, null, null> | null = null;

  private ensureProcess(): ChildProcessByStdio<Writable, null, null> | null {
    if (process.platform !== 'win32') return null;
    if (this.ps && !this.ps.killed) return this.ps;

    const script = `
Add-Type @"
using System;
using System.Runtime.InteropServices;
public class LVInput {
  [DllImport("user32.dll")] public static extern bool SetCursorPos(int X, int Y);
  [DllImport("user32.dll")] public static extern void mouse_event(uint dwFlags, int dx, int dy, int dwData, UIntPtr dwExtraInfo);
  [DllImport("user32.dll")] public static extern void keybd_event(byte bVk, byte bScan, uint dwFlags, UIntPtr dwExtraInfo);
  public static void RunLoop() {
    string line;
    while ((line = Console.ReadLine()) != null) {
      var p = line.Split(' ');
      if (p.Length < 2) continue;
      if (p[0] == "M" && p.Length == 3) {
        SetCursorPos(int.Parse(p[1]), int.Parse(p[2]));
      } else if (p[0] == "C" && p.Length == 2) {
        mouse_event(uint.Parse(p[1]), 0, 0, 0, UIntPtr.Zero);
      } else if (p[0] == "W" && p.Length == 2) {
        mouse_event(0x0800, 0, 0, int.Parse(p[1]), UIntPtr.Zero);
      } else if (p[0] == "K" && p.Length == 3) {
        keybd_event(byte.Parse(p[1]), 0, uint.Parse(p[2]), UIntPtr.Zero);
      }
    }
  }
}
"@
[LVInput]::RunLoop()
`;
    const encoded = Buffer.from(script, 'utf16le').toString('base64');
    const ps = spawn('powershell.exe', ['-NoLogo', '-NoProfile', '-EncodedCommand', encoded], {
      stdio: ['pipe', 'ignore', 'ignore'],
      windowsHide: true,
    });

    ps.on('exit', () => {
      if (this.ps === ps) this.ps = null;
    });
    this.ps = ps;
    return ps;
  }

  public inject(ev: RemoteInputEvent): void {
    const ps = this.ensureProcess();
    if (!ps) return;

    const primary = screen.getPrimaryDisplay();
    const width = primary.bounds.width;
    const height = primary.bounds.height;

    if (ev.kind === 'mouse_move') {
      const px = Math.max(0, Math.min(width - 1, Math.round(ev.x * width)));
      const py = Math.max(0, Math.min(height - 1, Math.round(ev.y * height)));
      ps.stdin.write(`M ${px} ${py}\n`);
    } else if (ev.kind === 'mouse_click') {
      const flag =
        ev.button === 'left'
          ? ev.action === 'down'
            ? 0x0002
            : 0x0004
          : ev.button === 'right'
            ? ev.action === 'down'
              ? 0x0008
              : 0x0010
            : ev.action === 'down'
              ? 0x0020
              : 0x0040;
      ps.stdin.write(`C ${flag}\n`);
    } else if (ev.kind === 'mouse_scroll') {
      const wheel = Math.round(-ev.deltaY);
      ps.stdin.write(`W ${wheel}\n`);
    } else if (ev.kind === 'key') {
      const vk = resolveVirtualKey(ev.key);
      if (vk === null) return;
      const flags = ev.action === 'up' ? 0x0002 : 0x0000;
      ps.stdin.write(`K ${vk} ${flags}\n`);
    }
  }

  public dispose(): void {
    if (this.ps && !this.ps.killed) {
      this.ps.kill();
      this.ps = null;
    }
  }
}
