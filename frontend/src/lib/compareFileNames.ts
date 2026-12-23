/** 글자 종류별 순서: 한글 → 알파벳 → 숫자 → 그 외(공백·기호) */
function rankOf(token: string): number {
  if (/^[가-힣ㄱ-ㅎㅏ-ㅣ]/.test(token)) return 0;
  if (/^[a-z]/i.test(token)) return 1;
  if (/^\d/.test(token)) return 2;
  return 3;
}

/** 확장자를 떼고, 연속된 숫자는 한 덩어리로 묶는다(2가 10보다 앞에 오도록). */
function tokenize(fileName: string): string[] {
  // macOS는 한글 파일명을 자모로 분해해 넘기므로 NFC로 합친다
  return fileName.normalize('NFC').replace(/\.[^.]+$/, '').match(/\d+|\D/gu) ?? [];
}

/** 파일 이름을 한글 → 알파벳 → 숫자 순으로 비교한다. */
export function compareFileNames(a: string, b: string): number {
  const left = tokenize(a);
  const right = tokenize(b);

  for (let i = 0; i < Math.min(left.length, right.length); i += 1) {
    const rank = rankOf(left[i]);
    const byRank = rank - rankOf(right[i]);
    if (byRank !== 0) return byRank;

    const byValue =
      rank === 2 ? Number(left[i]) - Number(right[i]) : left[i].localeCompare(right[i], 'ko');
    if (byValue !== 0) return byValue;
  }

  return left.length - right.length;
}
