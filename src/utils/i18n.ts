import { LANGUAGES } from '@/constants/LANGUAGES';

const en = {
  settings: 'Romajin Settings',
  contextMenu: 'Show reading and translation',
  notReady: 'Not available yet. Try again in a moment.',
  problems: 'Problems',
  dictionaryFailed: 'Could not load the dictionary for readings',
  translationFailed: 'Could not translate the lyrics',
  lookFailed: 'The lyrics page look was turned off after an error',
  connectionHint: 'Check your internet connection',
  restartHint: 'Restart Spotify to try again',
  retry: 'Try again',
  retrying: 'Trying…',
  translation: 'Translation',
  enabled: 'Enabled',
  enabledDescription: 'Shows a translation above each line. Lyrics are sent to Google Translate.',
  targetLanguage: 'Translate to',
  reading: 'Reading',
  convertTo: 'Script',
  convertToDescription: 'The script that readings are written in',
  convertMode: 'Display',
  convertModeDescription: 'Where and how readings are shown',
  hiragana: 'Hiragana',
  katakana: 'Katakana',
  romaji: 'Romaji',
  normal: 'Below the line',
  spaced: 'Below, spaced',
  okurigana: 'Below, in brackets',
  furigana: 'Above the kanji',
  style: 'Appearance',
  appStyle: 'Apple Music look',
  appStyleDescription: 'Colors, home, search and the playback bar',
  lyricsStyle: 'Lyrics page',
  lyricsStyleDescription: 'Shows the player next to the lyrics and highlights the current line',
  hideSung: 'Hide sung lines',
  hideSungDescription: 'Scrolling brings them back',
  blur: 'Blur other lines',
  blurDescription: 'The further from the current line, the stronger',
  lyricsSize: 'Lyrics size',
  furiganaSize: 'Furigana size',
  small: 'Small',
  medium: 'Default',
  large: 'Large',
  extraLarge: 'Extra large',
  seek: 'Seek',
  shuffle: 'Shuffle',
  playPause: 'Play or pause',
  repeat: 'Repeat',
  volume: 'Volume',
  previous: 'Previous',
  next: 'Next',
};

type Messages = typeof en;

const ko: Messages = {
  settings: 'Romajin 설정',
  contextMenu: '읽는 법과 번역 보기',
  notReady: '아직 불러오지 못했습니다. 잠시 후 다시 시도하세요.',
  problems: '문제',
  dictionaryFailed: '발음 사전을 불러오지 못했습니다',
  translationFailed: '가사를 번역하지 못했습니다',
  lookFailed: '오류가 나서 가사 화면 스타일을 껐습니다',
  connectionHint: '인터넷 연결을 확인하세요',
  restartHint: 'Spotify를 다시 시작하면 다시 시도합니다',
  retry: '다시 시도',
  retrying: '시도하는 중…',
  translation: '번역',
  enabled: '번역 사용',
  enabledDescription: '가사 위에 번역을 표시합니다. 가사는 Google 번역으로 전송됩니다.',
  targetLanguage: '번역할 언어',
  reading: '발음',
  convertTo: '표기 문자',
  convertToDescription: '발음을 어떤 문자로 표시할지 정합니다',
  convertMode: '표시 방식',
  convertModeDescription: '발음을 어디에 어떻게 표시할지 정합니다',
  hiragana: '히라가나',
  katakana: '가타카나',
  romaji: '로마자',
  normal: '가사 아래',
  spaced: '가사 아래 (띄어쓰기)',
  okurigana: '가사 아래 (괄호)',
  furigana: '한자 위 (후리가나)',
  style: '화면',
  appStyle: 'Apple Music 스타일',
  appStyleDescription: '앱의 색상, 홈, 검색, 재생바를 바꿉니다',
  lyricsStyle: '가사 화면',
  lyricsStyleDescription: '가사 옆에 플레이어를 보여주고 지금 부르는 줄을 강조합니다',
  hideSung: '지난 가사 숨기기',
  hideSungDescription: '스크롤하면 다시 보입니다',
  blur: '다른 줄 흐리게',
  blurDescription: '지금 부르는 줄에서 멀수록 흐려집니다',
  lyricsSize: '가사 글자 크기',
  furiganaSize: '후리가나 크기',
  small: '작게',
  medium: '기본',
  large: '크게',
  extraLarge: '아주 크게',
  seek: '재생 위치',
  shuffle: '셔플',
  playPause: '재생 또는 일시 정지',
  repeat: '반복',
  volume: '음량',
  previous: '이전',
  next: '다음',
};

const ja: Messages = {
  settings: 'Romajin 設定',
  contextMenu: '読み方と翻訳を表示',
  notReady: 'まだ読み込めていません。しばらくしてからもう一度お試しください。',
  problems: '問題',
  dictionaryFailed: '読み方の辞書を読み込めませんでした',
  translationFailed: '歌詞を翻訳できませんでした',
  lookFailed: 'エラーのため歌詞画面のスタイルをオフにしました',
  connectionHint: 'インターネット接続を確認してください',
  restartHint: 'Spotify を再起動すると再試行します',
  retry: '再試行',
  retrying: '再試行中…',
  translation: '翻訳',
  enabled: '翻訳を表示',
  enabledDescription: '歌詞の上に翻訳を表示します。歌詞は Google 翻訳に送信されます。',
  targetLanguage: '翻訳先の言語',
  reading: '読み方',
  convertTo: '文字の種類',
  convertToDescription: '読み方を表示する文字を選びます',
  convertMode: '表示方法',
  convertModeDescription: '読み方の表示位置と形式を選びます',
  hiragana: 'ひらがな',
  katakana: 'カタカナ',
  romaji: 'ローマ字',
  normal: '歌詞の下',
  spaced: '歌詞の下（分かち書き）',
  okurigana: '歌詞の下（かっこ）',
  furigana: '漢字の上（ふりがな）',
  style: '外観',
  appStyle: 'Apple Music 風の見た目',
  appStyleDescription: 'アプリの色、ホーム、検索、再生バーを変えます',
  lyricsStyle: '歌詞画面',
  lyricsStyleDescription: '歌詞の横にプレーヤーを表示し、現在の行を強調します',
  hideSung: '歌い終わった行を隠す',
  hideSungDescription: 'スクロールすると再び表示されます',
  blur: 'ほかの行をぼかす',
  blurDescription: '現在の行から離れるほど強くぼかします',
  lyricsSize: '歌詞の文字サイズ',
  furiganaSize: 'ふりがなのサイズ',
  small: '小',
  medium: '標準',
  large: '大',
  extraLarge: '特大',
  seek: '再生位置',
  shuffle: 'シャッフル',
  playPause: '再生または一時停止',
  repeat: 'リピート',
  volume: '音量',
  previous: '前へ',
  next: '次へ',
};

/** Spotify's language. Spicetify finds Locale by scanning Spotify's modules, so it can be missing. */
function getLocale(): string {
  return Spicetify.Locale?.getLocale?.() || navigator.language;
}

export function t(key: keyof Messages): string {
  const language = getLocale().slice(0, 2);
  return (language === 'ko' ? ko : language === 'ja' ? ja : en)[key];
}

/** Translate to the user's own language, unless that is the language of the lyrics. */
export function getDefaultTargetLanguage(): string {
  const locale = getLocale();
  const code = [locale, locale.split('-')[0]].find((val) => LANGUAGES.includes(val));
  return !code || code === 'ja' ? 'en' : code;
}

/** Google's language codes with their names in the user's language, sorted by name. */
export function getLanguageNames(): { code: string, name: string }[] {
  const locale = getLocale();
  const names = new Intl.DisplayNames([locale, 'en'], { type: 'language' });
  const scripts: Record<string, string> = { 'zh-CN': 'zh-Hans', 'zh-TW': 'zh-Hant' };
  return LANGUAGES
    .map((code) => ({ code, name: names.of(scripts[code] ?? code) ?? code }))
    .sort((a, b) => a.name.localeCompare(b.name, locale));
}
