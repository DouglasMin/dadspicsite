import type { CaptionResponse } from './captionWorker';
import type { Caption } from './parseCaptions';

const TIMEOUT_MS = 60_000;

/** 사진 속 캡션을 별도 스레드에서 한 장씩 읽는다. 사진은 브라우저 밖으로 나가지 않는다. */
export function createCaptionReader() {
  let worker: Worker | null = null;
  let queue: Promise<unknown> = Promise.resolve();

  const dispose = () => {
    worker?.terminate();
    worker = null;
  };

  const readNow = (file: File) =>
    new Promise<Caption | null>((resolve, reject) => {
      worker ??= new Worker(new URL('./captionWorker.ts', import.meta.url), { type: 'module' });
      const fail = (message: string) => {
        dispose();
        reject(new Error(message));
      };
      const timer = setTimeout(() => fail('글자 읽기 시간이 초과되었습니다'), TIMEOUT_MS);
      worker.onmessage = ({ data }: MessageEvent<CaptionResponse>) => {
        clearTimeout(timer);
        if ('error' in data) fail(data.error);
        else resolve(data.caption);
      };
      worker.onerror = (event) => {
        clearTimeout(timer);
        fail(event.message);
      };
      worker.postMessage(file);
    });

  const read = (file: File) => {
    const result = queue.then(() => readNow(file));
    queue = result.catch(() => {});
    return result;
  };

  return { read, dispose };
}
