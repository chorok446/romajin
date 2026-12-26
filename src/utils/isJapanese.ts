// Without the marks that other languages use as well: "・" and "ー".
const KANA = /[\u3041-\u3096\u309D-\u309F\u30A1-\u30FA\u30FD-\u30FF\u31F0-\u31FF\uFF66-\uFF6F\uFF71-\uFF9D]/;
const KANJI = /[\u3005-\u3007\u3400-\u4DBF\u4E00-\u9FFF\uF900-\uFAFF]/;
const HANGUL = /[\u1100-\u11FF\u3130-\u318F\uAC00-\uD7AF]/;

export function hasKana(text: string): boolean {
  return KANA.test(text);
}

/**
 * @param allowKanjiOnly Whether text with kanji but no kana counts. It could be Chinese as well,
 * so pass false if the text around it has no kana either.
 */
export default function isJapanese(text: string, allowKanjiOnly = true): boolean {
  return hasKana(text) || (allowKanjiOnly && KANJI.test(text) && !HANGUL.test(text));
}
