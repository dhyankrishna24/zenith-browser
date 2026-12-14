/// <reference types="vite/client" />
import type { FindStatus } from '@shared/types';
import type { ZenithBridge } from './lib/cefBridge';

declare global {
  interface Window {
    zenith: ZenithBridge;
    cefQuery?: (opts: {
      request: string;
      persistent?: boolean;
      onSuccess: (response: string) => void;
      onFailure: (errorCode: number, errorMessage: string) => void;
    }) => number;
    __zenithOnState?: (rawJson: string) => void;
    __zenithOnFindStatus?: (status: FindStatus) => void;
  }
}
