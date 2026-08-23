import type { UpdateProgress } from '../components/DesktopUpdatePanel';

type NativeAndroidObject = {
  getVersion?: () => string;
  checkForUpdates?: (requestId: string) => void;
  installUpdate?: (requestId: string) => void;
  saveBase64File?: (requestId: string, fileName: string, mimeType: string, base64Data: string) => void;
};

declare global {
  interface Window {
    EpsAndroidNative?: NativeAndroidObject;
    __epsAndroidUpdaterResolve?: (requestId: string, payloadJson: string) => void;
    __epsAndroidUpdaterProgress?: (payloadJson: string) => void;
    __epsAndroidFileResolve?: (requestId: string, payloadJson: string) => void;
  }
}

type PendingRequest = {
  resolve: (value: any) => void;
  reject: (reason?: any) => void;
  timeout: number;
};

const pending = new Map<string, PendingRequest>();
const pendingFiles = new Map<string, PendingRequest>();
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

  window.__epsAndroidFileResolve = (id, payloadJson) => {
    const item = pendingFiles.get(id);
    if (!item) return;
    pendingFiles.delete(id);
    window.clearTimeout(item.timeout);
    try {
      const payload = JSON.parse(payloadJson || '{}');
      if (payload?.ok) item.resolve(payload);
      else item.reject(new Error(payload?.error || 'Android could not save the image.'));
    } catch (error) {
      item.reject(error);
    }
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

export function saveAndroidCardImage(fileName: string, mimeType: string, base64Data: string): Promise<any> | null {
  const native = window.EpsAndroidNative;
  if (typeof native?.saveBase64File !== 'function') return null;
  const id = `file_${Date.now()}_${Math.random().toString(36).slice(2)}`;
  return new Promise((resolve, reject) => {
    const timeout = window.setTimeout(() => {
      pendingFiles.delete(id);
      reject(new Error('Android image save timed out.'));
    }, 90 * 1000);
    pendingFiles.set(id, { resolve, reject, timeout });
    try {
      native.saveBase64File?.(id, fileName, mimeType, base64Data);
    } catch (error) {
      window.clearTimeout(timeout);
      pendingFiles.delete(id);
      reject(error);
    }
  });
}
