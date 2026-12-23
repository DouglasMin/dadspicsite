import type { Rect } from './parseCaptions';

const DARK_BELOW = 150;
const LIGHT_ABOVE = 225;
const MIN_LIGHT_RATIO = 0.5;
const PADDING_PX = 3;

/**
 * 글자가 없는 세로 틈이 글자 높이의 gapRatio배 이상인 곳에서 칸을 나눈다.
 * 밝은 바탕의 어두운 글씨가 아니면(그림 속 글자나 서명) 빈 배열을 돌려준다.
 */
export function splitByGaps(image: ImageData, box: Rect, gapRatio: number): Rect[] {
  const left = Math.max(0, Math.floor(box.x));
  const top = Math.max(0, Math.floor(box.y));
  const width = Math.min(image.width, Math.ceil(box.x + box.width)) - left;
  const height = Math.min(image.height, Math.ceil(box.y + box.height)) - top;
  if (width <= 0 || height <= 0) return [];

  const inkColumns = new Set<number>();
  const inkRows = new Set<number>();
  let lightCount = 0;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const i = ((top + y) * image.width + left + x) * 4;
      const luminance = image.data[i] * 0.299 + image.data[i + 1] * 0.587 + image.data[i + 2] * 0.114;
      if (luminance > LIGHT_ABOVE) lightCount += 1;
      if (luminance < DARK_BELOW) {
        inkColumns.add(x);
        inkRows.add(y);
      }
    }
  }
  if (inkColumns.size === 0 || lightCount < width * height * MIN_LIGHT_RATIO) return [];

  const minGap = (Math.max(...inkRows) - Math.min(...inkRows) + 1) * gapRatio;
  const columns = [...inkColumns].sort((a, b) => a - b);
  const starts = columns.filter((x, i) => i === 0 || x - columns[i - 1] - 1 >= minGap);

  return starts.map((start, i) => {
    const end = i + 1 < starts.length ? columns[columns.indexOf(starts[i + 1]) - 1] : columns[columns.length - 1];
    const x = Math.max(0, left + start - PADDING_PX);
    return { x, y: top, width: Math.min(image.width, left + end + 1 + PADDING_PX) - x, height };
  });
}
