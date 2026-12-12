import type { LinkVeroBridge } from '../../electron/preload';

declare global {
  interface Window {
    linkvero: LinkVeroBridge;
  }
}

export {};
