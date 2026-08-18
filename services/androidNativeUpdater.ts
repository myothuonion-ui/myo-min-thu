import type { UpdateProgress } from '../components/DesktopUpdatePanel';

type NativeAndroidObject = {
  getVersion?: () => string;
  checkForUpdates?: (requestId: string) => void;
  installUpdate?: (requestId: string) => void;
};

declare global {
  interface Window {
    EpsAndroidNative?: NativeAndroidObject;
    __epsAndroidUpdaterResolve?: (requestId: string, payloadJson: string) => void;
    __epsAndroidUpdaterProgress?: (payloadJson: string) => void;
  }
}

type PendingRequest = {
  resolve: (value: any) => void;
  reject: (reason?: any) => void;
  timeout: number;
};

const pending = new Map<string, PendingRequest>();
const progressListeners = new Set<(payload: UpdateProgress) => void>();
let installed = false;

function requestId() {
  return `upd_${Date.now()}_${Math.random().toString(36).slice(2)}`;
}

function callNative(method: 'checkForUpdates' | 'installUpdate') {
  const native = window.EpsAndroidNative;
  const fn = native?.[method];
  if (typeof fn !== 'function') return Promise.reject(new Error('Android updater bridge is unavailable.'));
  const id = requestId();
  return new Promise<any>((resolve, reject) => {
    const timeout = window.setTimeout(() => {
      pending.delete(id);
      reject(new Error('Android updater request timed out.'));
    }, method === 'installUpdate' ? 10 * 60 * 1000 : 60 * 1000);
    pending.set(id, { resolve, reject, timeout });
    try {
      fn.call(native, id);
    } catch (error) {
      window.clearTimeout(timeout);
      pending.delete(id);
      reject(error);
    }
  });
}

export function installAndroidUpdaterBridge() {
  if (installed || !window.EpsAndroidNative) return;
  installed = true;

  window.__epsAndroidUpdaterResolve = (id, payloadJson) => {
    const item = pending.get(id);
    if (!item) return;
    pending.delete(id);
    window.clearTimeout(item.timeout);
    try {
      item.resolve(JSON.parse(payloadJson || '{}'));
    } catch (error) {
      item.reject(error);
    }
  };

  window.__epsAndroidUpdaterProgress = (payloadJson) => {
    try {
      const payload = JSON.parse(payloadJson || '{}') as UpdateProgress;
      progressListeners.forEach((listener) => listener(payload));
    } catch {}
  };

  window.epsAndroid = {
    getVersion: async () => String(window.EpsAndroidNative?.getVersion?.() || '0.0.0'),
    checkForUpdates: () => callNative('checkForUpdates'),
    installUpdate: () => callNative('installUpdate'),
    onUpdateProgress: (callback) => {
      progressListeners.add(callback);
      return () => progressListeners.delete(callback);
    },
  };
}
