import { env } from 'onnxruntime-web';
import wasmUrl from 'onnxruntime-web/ort-wasm-simd-threaded.wasm?url';
import { PaddleOcrService } from 'ppu-paddle-ocr/web';
import {
  findCaptionGroups,
  formatDetails,
  mergeCaptions,
  type Caption,
  type CaptionField,
  type Rect,
} from './parseCaptions';
import { splitByGaps } from './splitByGaps';

// 지정하지 않으면 라이브러리가 외부 CDN에서 실행 파일을 받는다
env.wasm.wasmPaths = { wasm: wasmUrl };

const MAX_SIDE_PX = 2000;
// 이보다 글줄이 많으면 캡션이 아니라 평론·축사 같은 글 페이지로 본다
const MAX_CAPTION_LINES = 20;
// 글자 높이에 대한 간격의 비율
const WORD_GAP = 0.2;
const FIELD_GAP = 0.55;

export type CaptionResponse = { caption: Caption | null } | { error: string };

async function loadModel(name: string): Promise<ArrayBuffer> {
  const response = await fetch(`/ocr/${name}.bin`);
  if (!response.ok || !response.body) throw new Error(`OCR 모델을 받지 못했습니다: ${name} (${response.status})`);
  return new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
}

async function createService() {
  const [detection, recognition, charactersDictionary] = await Promise.all(
    ['detection', 'recognition-ko', 'dictionary-ko'].map(loadModel)
  );
  const service = new PaddleOcrService({
    model: { detection, recognition, charactersDictionary },
    session: { executionProviders: ['wasm'], graphOptimizationLevel: 'all' },
  });
  await service.initialize();
  return service;
}

async function drawImage(file: Blob) {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, MAX_SIDE_PX / Math.max(bitmap.width, bitmap.height));
  const canvas = new OffscreenCanvas(Math.round(bitmap.width * scale), Math.round(bitmap.height * scale));
  const context = canvas.getContext('2d', { willReadFrequently: true })!;
  context.fillStyle = '#fff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return { canvas, pixels: context.getImageData(0, 0, canvas.width, canvas.height) };
}

async function readCaption(service: PaddleOcrService, file: Blob): Promise<Caption | null> {
  const { canvas, pixels } = await drawImage(file);
  const { boxes } = await service.detect(canvas);
  const lines = boxes.filter((box) => splitByGaps(pixels, box, FIELD_GAP).length > 0);
  if (lines.length === 0 || lines.length > MAX_CAPTION_LINES) return null;

  const readTexts = async (rects: Rect[]) =>
    (await service.recognizeBoxes(canvas, rects)).map((result) => result.text.trim());

  const rects = lines.flatMap((line) => splitByGaps(pixels, line, FIELD_GAP));
  const texts = await readTexts(rects);
  const fields = rects.map((rect, i): CaptionField => ({ ...rect, text: texts[i] ?? '' }));

  const captions: Caption[] = [];
  for (const { title, size, note } of findCaptionGroups(fields)) {
    // 제목은 단어별로 잘라 읽어야 띄어쓰기가 살아난다
    const words = title ? await readTexts(splitByGaps(pixels, title, WORD_GAP)) : [];
    captions.push({ title: words.filter(Boolean).join(' '), details: formatDetails(size.text, note?.text) });
  }
  return captions.length > 0 ? mergeCaptions(captions) : null;
}

const servicePromise = createService();
servicePromise.catch(() => {}); // 오류는 아래에서 사진마다 알린다

self.onmessage = async ({ data }: MessageEvent<Blob>) => {
  let response: CaptionResponse;
  try {
    response = { caption: await readCaption(await servicePromise, data) };
  } catch (error) {
    response = { error: String(error) };
  }
  self.postMessage(response);
};
