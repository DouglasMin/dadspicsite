export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** 한 줄 안에서 넓은 간격으로 나뉜 글 덩어리. 제목, 크기·재료, 성경 구절이 각각 하나가 된다. */
export interface CaptionField extends Rect {
  /** 덩어리를 통째로 읽은 글. 숫자가 정확하다 */
  text: string;
}

export interface CaptionGroup {
  title: CaptionField | null;
  size: CaptionField;
  note: CaptionField | null;
}

export interface Caption {
  title: string;
  details: string;
}

// 예: 530x651mm 혼합재료, 캔버스
const SIZE_PATTERN = /(\d{2,4})\s*[x×X*]\s*(\d{2,4})\s*(mm|cm)?/i;

const bottomOf = (rect: Rect) => rect.y + rect.height;
const rightOf = (rect: Rect) => rect.x + rect.width;

function isSameLine(a: Rect, b: Rect) {
  return Math.abs(a.y + a.height / 2 - (b.y + b.height / 2)) < Math.min(a.height, b.height) / 2;
}

/** 위아래로 붙어 있고 왼쪽이나 오른쪽 끝이 맞춰진 두 줄인지 */
function isStacked(upper: Rect, lower: Rect) {
  const gap = lower.y - bottomOf(upper);
  const isAligned =
    Math.abs(upper.x - lower.x) < lower.height || Math.abs(rightOf(upper) - rightOf(lower)) < lower.height;
  return isAligned && lower.y > upper.y && gap > -lower.height / 2 && gap < lower.height;
}

/** 크기 표기를 기준으로 제목(왼쪽 또는 윗줄)과 덧붙인 글(오른쪽 또는 아랫줄)을 찾는다. */
export function findCaptionGroups(fields: CaptionField[]): CaptionGroup[] {
  const sizes = fields.filter((field) => SIZE_PATTERN.test(field.text));
  const others = fields.filter((field) => !sizes.includes(field) && field.text.trim());

  return sizes
    .map((size) => {
      const inLine = others.filter((field) => isSameLine(field, size));
      const left = inLine.filter((field) => field.x < size.x).sort((a, b) => b.x - a.x)[0];
      const right = inLine.filter((field) => field.x > size.x).sort((a, b) => a.x - b.x)[0];
      return {
        size,
        title: left ?? others.find((field) => isStacked(field, size)) ?? null,
        note: right ?? others.find((field) => isStacked(size, field)) ?? null,
      };
    })
    .sort((a, b) => a.size.y - b.size.y || a.size.x - b.size.x);
}

export function formatDetails(sizeText: string, noteText = '') {
  const details = sizeText
    .replace(SIZE_PATTERN, (_match, width, height, unit = '') => `${width}x${height}${unit} `)
    .replace(/\s*[.,]+\s*/g, ', ')
    .replace(/\s+/g, ' ')
    .replace(/[,\s]+$/, '')
    .trim();
  return [details, noteText.trim()].filter(Boolean).join(' · ');
}

/** 한 장에 작품이 여러 점이면 " / "로 잇는다. */
export function mergeCaptions(captions: Caption[]): Caption {
  const join = (values: string[]) => values.filter(Boolean).join(' / ');
  return { title: join(captions.map((c) => c.title)), details: join(captions.map((c) => c.details)) };
}
