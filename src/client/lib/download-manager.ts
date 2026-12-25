import { useEffect, useState } from 'react';
import { createSHA256, type IHasher } from 'hash-wasm';

export type DownloadStatus =
  | 'queued'
  | 'downloading'
  | 'paused'
  | 'verifying'
  | 'completed'
  | 'native'
  | 'error';

export interface DownloadRecord {
  id: string;
  path: string;
  fileName: string;
  appSlug?: string;
  version?: string;
  sha256?: string;
  sizeBytes: number;
  downloadedBytes: number;
  status: DownloadStatus;
  speedBps: number;
  etaSeconds: number | null;
  verified: boolean | null;
  error: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface DownloadOptions {
  path: string;
  fileName: string;
  appSlug?: string;
  version?: string;
  sha256?: string;
  sizeBytes?: number;
}

interface Task {
  options: DownloadOptions;
  record: DownloadRecord;
  controller: AbortController | null;
  chunks: Uint8Array[];
  offset: number;
  hasher: IHasher | null;
  hashState: Uint8Array | null;
  samples: { bytes: number; time: number }[];
  lastUiUpdate: number;
  stopping: boolean;
}

const DB_NAME = 'loda-downloads';
const STORE_NAME = 'history';
/**
 * حدّ التحقق المحلي من البصمة: 128 ميجابايت بالضبط.
 *
 * ملفات IPA المعلن عنها أو التي يظهر حجمها أثناء القراءة بـ ≤ 128 MiB:
 *   تُخزَّن مؤقتًا في الذاكرة، وتُحسب بصمة SHA-256 تدريجيًا عبر hash-wasm،
 *   ولا يُحفظ الملف إلا بعد مطابقة البصمة مع sha256 المسجّل في D1.
 * ملفات > 128 MiB (أو غير معروفة الحجم وتجاوزت الحد):
 *   يُلغى التخزين المؤقت فورًا ويُفوَّض التنزيل إلى مدير تنزيلات المتصفح،
 *   دون تحقق SHA-256 في المتصفح (التحقق الخادمي يظل مطبّقًا عند الرفع).
 */
const MAX_STREAM_BYTES = 128 * 1024 * 1024;
const NATIVE_HANDOFF_REASON = 'The file is larger than 128 MB and was handed off to your browser download manager without a local hash check.';
const MAX_AUTO_RETRIES = 2;

function openDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const request = indexedDB.open(DB_NAME, 1);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'id' });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function dbLoadAll(): Promise<DownloadRecord[]> {
  const db = await openDb();
  if (!db) return [];
  return new Promise((resolve) => {
    try {
      const request = db.transaction(STORE_NAME, 'readonly').objectStore(STORE_NAME).getAll();
      request.onsuccess = () => {
        db.close();
        resolve((request.result as DownloadRecord[]) ?? []);
      };
      request.onerror = () => {
        db.close();
        resolve([]);
      };
    } catch {
      db.close();
      resolve([]);
    }
  });
}

async function dbPut(record: DownloadRecord): Promise<void> {
  const db = await openDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const request = db.transaction(STORE_NAME, 'readwrite').objectStore(STORE_NAME).put(record);
      request.onsuccess = () => resolve();
      request.onerror = () => resolve();
    } catch {
      resolve();
    } finally {
      db.close();
    }
  });
}

async function dbDelete(id: string): Promise<void> {
  const db = await openDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const request = db.transaction(STORE_NAME, 'readwrite').objectStore(STORE_NAME).delete(id);
      request.onsuccess = () => resolve();
      request.onerror = () => resolve();
    } catch {
      resolve();
    } finally {
      db.close();
    }
  });
}

function makeRecord(options: DownloadOptions, previous?: DownloadRecord): DownloadRecord {
  const now = new Date().toISOString();
  return {
    id: options.path,
    path: options.path,
    fileName: options.fileName,
    appSlug: options.appSlug,
    version: options.version,
    sha256: options.sha256?.toLowerCase(),
    sizeBytes: options.sizeBytes ?? previous?.sizeBytes ?? 0,
    downloadedBytes: 0,
    status: 'queued',
    speedBps: 0,
    etaSeconds: null,
    verified: null,
    error: null,
    createdAt: previous?.createdAt ?? now,
    updatedAt: now,
  };
}

class DownloadManager {
  private tasks = new Map<string, Task>();
  private records = new Map<string, DownloadRecord>();
  private listeners = new Set<() => void>();
  private initialized = false;

  constructor() {
    void this.loadHistory();
  }

  private async loadHistory(): Promise<void> {
    const stored = await dbLoadAll();
    for (const record of stored) {
      // لا تُستأنف التنزيلات غير المكتملة بعد إعادة تحميل الصفحة.
      if (record.status === 'downloading' || record.status === 'paused' || record.status === 'verifying') {
        record.status = 'paused';
        record.error = 'Download stopped when the page closed. Click Retry to start over.';
        record.speedBps = 0;
        record.etaSeconds = null;
        await dbPut(record);
      }
      this.records.set(record.id, record);
    }
    this.initialized = true;
    this.emit();
  }

  private emit(): void {
    for (const listener of this.listeners) listener();
  }

  private releaseBuffers(task: Task, keepChunks = false): void {
    if (!keepChunks) task.chunks = [];
    task.hasher = null;
    task.hashState = null;
    task.samples = [];
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  getRecords = (): DownloadRecord[] =>
    [...this.records.values()].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));

  getRecord = (path: string): DownloadRecord | undefined => this.records.get(path);

  private update(task: Task, patch: Partial<DownloadRecord>, persist = false): void {
    task.record = { ...task.record, ...patch, updatedAt: new Date().toISOString() };
    this.records.set(task.record.id, task.record);
    if (persist) void dbPut(task.record);
    this.emit();
  }

  start(options: DownloadOptions): DownloadRecord {
    const existing = this.tasks.get(options.path);
    if (existing && (existing.record.status === 'downloading' || existing.record.status === 'paused')) {
      return existing.record;
    }
    const previous = this.records.get(options.path);
    const record = makeRecord(options, previous);
    const task: Task = {
      options,
      record,
      controller: null,
      chunks: [],
      offset: 0,
      hasher: null,
      hashState: null,
      samples: [],
      lastUiUpdate: 0,
      stopping: false,
    };
    this.tasks.set(options.path, task);
    this.records.set(options.path, record);
    this.emit();
    void this.run(task);
    return record;
  }

  pause(path: string): void {
    const task = this.tasks.get(path);
    if (!task || task.record.status !== 'downloading') return;
    task.stopping = true;
    task.controller?.abort(new DOMException('Paused', 'AbortError'));
    if (task.hasher && task.record.sha256) task.hashState = task.hasher.save();
    this.releaseBuffers(task, true);
    this.update(
      task,
      { status: 'paused', speedBps: 0, etaSeconds: null, downloadedBytes: task.offset },
      true,
    );
  }

  resume(path: string): void {
    const task = this.tasks.get(path);
    if (!task || task.record.status !== 'paused') return;
    this.update(task, { status: 'queued', error: null }, false);
    void this.run(task);
  }

  retry(path: string): void {
    const task = this.tasks.get(path);
    if (!task) {
      const record = this.records.get(path);
      if (!record) return;
      this.start({
        path: record.path,
        fileName: record.fileName,
        appSlug: record.appSlug,
        version: record.version,
        sha256: record.sha256,
        sizeBytes: record.sizeBytes,
      });
      return;
    }
    task.offset = 0;
    this.releaseBuffers(task);
    this.update(task, { status: 'queued', downloadedBytes: 0, error: null, verified: null, speedBps: 0, etaSeconds: null }, false);
    void this.run(task);
  }

  async remove(path: string): Promise<void> {
    const task = this.tasks.get(path);
    if (task) {
      task.stopping = true;
      task.controller?.abort(new DOMException('Removed', 'AbortError'));
      this.releaseBuffers(task);
      this.tasks.delete(path);
    }
    this.records.delete(path);
    await dbDelete(path);
    this.emit();
  }

  async clearCompleted(): Promise<void> {
    const completed = [...this.records.values()]
      .filter((item) => item.status === 'completed' || item.status === 'native')
      .map((item) => item.id);
    await Promise.all(completed.map((id) => this.remove(id)));
  }

  private async fallbackNative(task: Task, reason?: string): Promise<void> {
    try {
      const head = await fetch(task.options.path, { method: 'HEAD', credentials: 'same-origin', cache: 'no-store' });
      if (!head.ok) {
        this.update(task, { status: 'error', error: null }, false);
        throw new Error(
          head.status === 404
            ? 'This file is not currently available on the server. Try again later or contact the admins.'
            : `Could not prepare the download (status ${head.status}).`,
        );
      }
    } catch (error) {
      this.update(
        task,
        {
          status: 'error',
          error: error instanceof Error ? error.message : 'Could not connect to the server.',
        },
        true,
      );
      return;
    }
    const anchor = document.createElement('a');
    anchor.href = task.options.path;
    anchor.download = task.options.fileName;
    anchor.rel = 'noopener';
    anchor.style.display = 'none';
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    this.update(
      task,
      {
        status: 'native',
        downloadedBytes: task.options.sizeBytes ?? 0,
        speedBps: 0,
        etaSeconds: null,
        error: reason ?? null,
        verified: null,
      },
      true,
    );
  }

  private async run(task: Task): Promise<void> {
    const size = task.options.sizeBytes ?? 0;
    if (size > MAX_STREAM_BYTES) {
      this.releaseBuffers(task);
      await this.fallbackNative(task, NATIVE_HANDOFF_REASON);
      return;
    }

    let attempt = 0;
    while (attempt <= MAX_AUTO_RETRIES && !task.stopping) {
      this.update(task, { status: 'downloading', error: null }, attempt === 0);
      const controller = new AbortController();
      task.controller = controller;
      try {
        const headers: Record<string, string> = {};
        if (task.offset > 0) headers.Range = `bytes=${task.offset}-`;
        const response = await fetch(task.options.path, {
          headers,
          credentials: 'same-origin',
          cache: 'no-store',
          signal: controller.signal,
        });

        if (task.stopping || controller.signal.aborted) return;
        if (response.status === 416 && task.offset > 0) {
          task.offset = 0;
          this.releaseBuffers(task);
          continue;
        }
        if (!response.ok && response.status !== 206) {
          throw new Error(`Could not download the file (status ${response.status}).`);
        }
        const isPartial = response.status === 206;
        if (task.offset > 0 && !isPartial) {
          task.offset = 0;
          this.releaseBuffers(task);
        }

        const contentRange = response.headers.get('content-range');
        const total = Number(
          (contentRange?.split('/').pop() ?? response.headers.get('content-length') ?? task.options.sizeBytes ?? 0),
        );
        if (total > MAX_STREAM_BYTES) {
          this.releaseBuffers(task);
          await this.fallbackNative(task, NATIVE_HANDOFF_REASON);
          return;
        }

        if (task.record.sha256 && !task.hasher) {
          task.hasher = await createSHA256();
          if (task.hashState) task.hasher.load(task.hashState);
          else task.hasher.init();
        }
        if (!response.body) throw new Error('Your browser does not support streaming downloads.');

        const reader = response.body.getReader();
        while (!task.stopping) {
          const { done, value } = await reader.read();
          if (done) break;
          if (!value || value.length === 0) continue;
          const chunk = new Uint8Array(value);
          if (task.offset + chunk.length > MAX_STREAM_BYTES) {
            try {
              await reader.cancel();
            } catch {
              // تجاهل
            }
            this.releaseBuffers(task);
            await this.fallbackNative(task, NATIVE_HANDOFF_REASON);
            return;
          }
          task.chunks.push(chunk);
          task.offset += chunk.length;
          task.hasher?.update(chunk);
          this.trackProgress(task, total);
        }
        if (task.stopping) {
          try {
            await reader.cancel();
          } catch {
            // تجاهل
          }
          return;
        }

        this.update(task, { status: 'verifying', speedBps: 0, etaSeconds: null, downloadedBytes: task.offset }, false);
        if (task.record.sha256 && task.hasher) {
          const digest = task.hasher.digest('hex');
          if (digest.toLowerCase() !== task.record.sha256.toLowerCase()) {
            this.update(
              task,
              {
                status: 'error',
                verified: false,
                error: 'SHA-256 verification failed; the file may be corrupted or modified. The file was not saved.',
              },
              true,
            );
            this.releaseBuffers(task);
            return;
          }
        }

        const blob = new Blob(task.chunks as BlobPart[], {
          type: 'application/octet-stream',
        });
        this.releaseBuffers(task);
        const url = URL.createObjectURL(blob);
        const anchor = document.createElement('a');
        anchor.href = url;
        anchor.download = task.options.fileName;
        anchor.rel = 'noopener';
        anchor.style.display = 'none';
        document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 60_000);

        this.update(
          task,
          {
            status: 'completed',
            downloadedBytes: task.offset,
            sizeBytes: total || task.offset,
            speedBps: 0,
            etaSeconds: null,
            verified: task.record.sha256 ? true : null,
            error: null,
          },
          true,
        );
        return;
      } catch (error) {
        if (task.stopping || (error instanceof DOMException && error.name === 'AbortError')) return;
        attempt += 1;
        if (attempt <= MAX_AUTO_RETRIES) {
          this.update(
            task,
            { status: 'downloading', error: `Connection lost, retrying (${attempt}/${MAX_AUTO_RETRIES})…` },
            false,
          );
          await new Promise((resolve) => window.setTimeout(resolve, 700 * attempt));
          continue;
        }
        this.update(
          task,
          {
            status: 'error',
            speedBps: 0,
            etaSeconds: null,
            downloadedBytes: task.offset,
            error: error instanceof Error ? error.message : 'Could not complete the download. Please retry.',
          },
          true,
        );
        return;
      }
    }
  }

  private trackProgress(task: Task, total: number): void {
    const now = performance.now();
    task.samples.push({ bytes: task.offset, time: now });
    while (task.samples.length > 2 && now - task.samples[0].time > 2500) {
      task.samples.shift();
    }
    const first = task.samples[0];
    const elapsed = (now - first.time) / 1000;
    const speed = elapsed > 0 ? (task.offset - first.bytes) / elapsed : 0;
    const remaining = total > task.offset ? (total - task.offset) / Math.max(speed, 1) : null;
    if (now - task.lastUiUpdate >= 180) {
      task.lastUiUpdate = now;
      this.update(
        task,
        {
          downloadedBytes: task.offset,
          sizeBytes: total || task.record.sizeBytes,
          speedBps: Math.max(0, speed),
          etaSeconds: speed > 0 ? remaining : null,
        },
        false,
      );
    }
  }
}

export const downloadManager = new DownloadManager();

export function useDownloadRecord(path: string): DownloadRecord | undefined {
  const [record, setRecord] = useState<DownloadRecord | undefined>(() => downloadManager.getRecord(path));
  useEffect(
    () => downloadManager.subscribe(() => setRecord(downloadManager.getRecord(path))),
    [path],
  );
  return record;
}

export function useDownloadRecords(): DownloadRecord[] {
  const [records, setRecords] = useState<DownloadRecord[]>(() => downloadManager.getRecords());
  useEffect(() => downloadManager.subscribe(() => setRecords(downloadManager.getRecords())), []);
  return records;
}
