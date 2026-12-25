import { createSHA256 } from 'hash-wasm';
import type { CreateUploadInput, UploadCompleteResponse } from '../../shared/types';
import { api, ApiError } from '../api';

export type UploadPhase = 'hashing' | 'starting' | 'uploading' | 'finalizing';

export interface UploadProgress {
  phase: UploadPhase;
  percent: number;
  message: string;
}

export type UploadIpaInput = Omit<CreateUploadInput, 'fileName' | 'totalSize' | 'sha256'>;

export interface UploadIpaOptions {
  signal?: AbortSignal;
  onProgress?: (progress: UploadProgress) => void;
}

const HASH_CHUNK = 8 * 1024 * 1024;
const MAX_ATTEMPTS = 3;

function throwIfAborted(signal?: AbortSignal): void {
  if (signal?.aborted) throw new DOMException('تم إلغاء الرفع.', 'AbortError');
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** يحسب بصمة SHA-256 للملف على أجزاء دون تحميل الملف كاملًا في الذاكرة. */
export async function hashFileSha256(
  file: File,
  onProgress?: (percent: number) => void,
  signal?: AbortSignal,
): Promise<string> {
  const hasher = await createSHA256();
  hasher.init();
  for (let offset = 0; offset < file.size; offset += HASH_CHUNK) {
    throwIfAborted(signal);
    const end = Math.min(offset + HASH_CHUNK, file.size);
    const buffer = await file.slice(offset, end).arrayBuffer();
    hasher.update(new Uint8Array(buffer));
    onProgress?.(Math.round((end / Math.max(file.size, 1)) * 100));
  }
  return hasher.digest('hex');
}

/**
 * يرفع ملف IPA إلى R2 على أجزاء (كل جزء 8MB) مع إعادة المحاولة عند فشل الشبكة.
 * الخطوات: بصمة SHA-256 ← فتح جلسة رفع ← رفع الأجزاء ← الإكمال والتحقق على الخادم.
 */
export async function uploadIpa(
  file: File,
  input: UploadIpaInput,
  options: UploadIpaOptions = {},
): Promise<UploadCompleteResponse> {
  const { signal, onProgress } = options;
  if (!/\.ipa$/i.test(file.name)) {
    throw new ApiError('اختر ملفًا بامتداد .ipa.', 400, 'invalid_file');
  }
  if (file.size <= 0) {
    throw new ApiError('الملف المختار فارغ.', 400, 'empty_file');
  }

  onProgress?.({ phase: 'hashing', percent: 0, message: 'حساب بصمة SHA-256 للملف…' });
  const digest = await hashFileSha256(
    file,
    (percent) => onProgress?.({ phase: 'hashing', percent, message: 'حساب بصمة SHA-256 للملف…' }),
    signal,
  );
  throwIfAborted(signal);

  onProgress?.({ phase: 'starting', percent: 0, message: 'فتح جلسة رفع جديدة على الخادم…' });
  const session = await api.createUpload({
    ...input,
    fileName: file.name,
    totalSize: file.size,
    sha256: digest,
  });

  let uploadedBytes = 0;
  try {
    for (let partNumber = 1; partNumber <= session.partsCount; partNumber += 1) {
      throwIfAborted(signal);
      const start = (partNumber - 1) * session.partSize;
      const end = Math.min(start + session.partSize, file.size);
      const expectedBytes = end - start;
      const chunk = await file.slice(start, end).arrayBuffer();
      if (chunk.byteLength !== expectedBytes) {
        throw new ApiError('تغيّر الملف أثناء الرفع. أعد اختيار الملف وحاول مجددًا.', 400, 'file_changed');
      }

      let lastError: unknown = null;
      for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
        throwIfAborted(signal);
        try {
          await api.uploadPart(session.id, partNumber, chunk);
          lastError = null;
          break;
        } catch (error) {
          lastError = error;
          // أخطاء العميل (4xx) لا تُعاد، فقط أخطاء الشبكة/الخادم.
          if (error instanceof ApiError && error.status >= 400 && error.status < 500) break;
          if (attempt < MAX_ATTEMPTS) await sleep(800 * attempt);
        }
      }
      if (lastError) {
        if (lastError instanceof ApiError) throw lastError;
        throw new ApiError('انقطع الاتصال أثناء رفع الجزء. حاول مرة أخرى.', 0, 'network_error');
      }

      uploadedBytes = end;
      const percent = Math.round((uploadedBytes / file.size) * 100);
      onProgress?.({
        phase: 'uploading',
        percent,
        message: `جارٍ رفع الجزء ${partNumber} من ${session.partsCount}…`,
      });
    }

    onProgress?.({
      phase: 'finalizing',
      percent: 100,
      message: 'التحقق من بنية ملف IPA وحفظ الإصدار…',
    });
    return await api.completeUpload(session.id);
  } catch (error) {
    // إلغاء الجلسة عند فشل غير قابل للاستئناف (مع تجاهل أخطاء الإلغاء).
    if (error instanceof DOMException && error.name === 'AbortError') {
      void api.abortUpload(session.id).catch(() => undefined);
      throw error;
    }
    if (error instanceof ApiError && error.status >= 400 && error.status < 500) {
      throw error;
    }
    void api.abortUpload(session.id).catch(() => undefined);
    throw error;
  }
}
