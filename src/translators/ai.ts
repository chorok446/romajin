import { AiEngine, TranslateSettingModel } from '@/models/TranslateSettingModel';
import { getLanguageName } from '@/utils';
import { TranslationError } from './TranslationError';

export type Song = {
  title?: string
  artist?: string
  /** All lines in order, including repeated ones. */
  lines: string[]
  /** The lines to translate, also in order and including repeated ones. The others are only context. */
  texts: string[]
}

type AiRequest = { url: string, headers: Record<string, string>, body: unknown }
type AiApi = {
  toRequest(model: string, key: string, system: string, prompt: string): AiRequest
  /** @returns The JSON that the model wrote, or undefined if it refused or didn't finish. */
  getAnswer(response: any): string | undefined
}

/** Models think for a while before they answer, normally up to 20 seconds. Some requests never get an answer. */
const TIMEOUT_MS = 45_000;
const MAX_OUTPUT_TOKENS = 16_000;

const SCHEMA = {
  type: 'object',
  properties: {
    lines: {
      type: 'array',
      items: {
        type: 'object',
        properties: { id: { type: 'integer' }, text: { type: 'string' } },
        required: ['id', 'text'],
        additionalProperties: false,
      },
    },
  },
  required: ['lines'],
  additionalProperties: false,
};

const STYLES = {
  literal: 'Stay close to the wording and structure of each line, so that it helps with learning Japanese. That matters more here than sounding natural.',
  natural: 'Write what a native speaker would actually say or sing. Avoid the stiff wording of literal translations.',
  emotional: 'Bring out the emotion, imagery and lingering mood of the song in lyrical language.',
  meaning: 'Make clear what each line means in plain, easy words, also where the original is vague or idiomatic.',
};

const APIS: Record<AiEngine, AiApi> = {
  gemini: {
    toRequest: (model, key, system, prompt) => ({
      url: `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
      headers: { 'x-goog-api-key': key },
      body: {
        systemInstruction: { parts: [{ text: system }] },
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: {
          responseMimeType: 'application/json',
          responseJsonSchema: SCHEMA,
          // Flash-Lite doesn't think at all below that, and sounds like a literal translation.
          thinkingConfig: { thinkingLevel: model.includes('flash-lite') ? 'high' : 'low' },
          maxOutputTokens: MAX_OUTPUT_TOKENS,
        },
      },
    }),
    getAnswer: ({ candidates: [candidate] = [] as any[] }) => candidate?.finishReason === 'STOP'
      ? candidate.content.parts.filter((part: any) => !part.thought).map((part: any) => part.text ?? '').join('')
      : undefined,
  },
  openai: {
    toRequest: (model, key, system, prompt) => ({
      url: 'https://api.openai.com/v1/responses',
      headers: { authorization: `Bearer ${key}` },
      body: {
        model,
        instructions: system,
        input: prompt,
        reasoning: { effort: 'low' },
        text: { format: { type: 'json_schema', name: 'translation', strict: true, schema: SCHEMA } },
        max_output_tokens: MAX_OUTPUT_TOKENS,
        store: false,
      },
    }),
    getAnswer: ({ status, output }) => status === 'completed'
      ? output.flatMap(({ content }: any) => content ?? []).find(({ type }: any) => type === 'output_text')?.text
      : undefined,
  },
  claude: {
    toRequest: (model, key, system, prompt) => ({
      url: 'https://api.anthropic.com/v1/messages',
      headers: {
        'x-api-key': key,
        'anthropic-version': '2023-06-01',
        // Meant for pages where users bring their own key, like here.
        'anthropic-dangerous-direct-browser-access': 'true',
      },
      body: {
        model,
        system,
        messages: [{ role: 'user', content: prompt }],
        output_config: { effort: 'low', format: { type: 'json_schema', schema: SCHEMA } },
        max_tokens: MAX_OUTPUT_TOKENS,
      },
    }),
    getAnswer: ({ stop_reason, content }) => stop_reason === 'end_turn'
      ? content.find(({ type }: any) => type === 'text')?.text
      : undefined,
  },
};

/** What goes wrong most often in a language, by its code. */
const LANGUAGE_NOTES: Record<string, string> = {
  ko: `
Korean in particular:
- 10代, 20代 and so on are ages: 십 대, 이십 대. Never 열대, which means the tropics. 二十歳 is 스무 살.
- Use casual speech (반말) throughout, unless the narrator speaks politely in the original.
- Keep people that the original names, above all with も, だけ, さえ or in a contrast: 君も is 너도, 僕だけ is 나만. Only leave out a plain subject like 僕は if the line before has the same one. Prefer 너 or 그대 to 당신 for 君 and あなた, and don't use 그녀.
- Don't copy Japanese grammar: no ~해 버렸다 for every ~てしまう, no chains of ~의 for の, no ~하는 것 or ~인 채로 where a simple verb works. Choose particles and word order as in Korean songs.
- Write idioms and set phrases as the Korean expression with the same meaning.
- Examples of the original, a stiff translation and a natural one:
  変わってしまったこの街 | 변해 버린 이 거리 | 달라진 이 거리
  彼女は笑っていた | 그녀는 웃고 있었다 | 그 애는 웃고 있었어
  強がりな僕のことを | 강한 척하는 나의 일을 | 강한 척하는 나를
  子供のままでいたい | 아이인 채로 있고 싶다 | 언제까지나 아이이고 싶어
  何度も名前を呼んだ | 몇 번이나 이름을 불렀다 | 이름을 부르고 또 불렀어
  僕さえいなければ | 없으면 (wrong, 나만 is missing) | 나만 없으면
`,
};

function getSystemPrompt({ targetLanguage, translationStyle, instructions }: TranslateSettingModel): string {
  const style = translationStyle === 'custom' ? instructions || STYLES.natural : STYLES[translationStyle];
  return `You translate Japanese song lyrics into ${getLanguageName(targetLanguage, 'en')}. Each translation is shown next to its original line while the song plays.

The user sends the lines of a song in order as JSON. Translate every line that has an id, and return each id exactly once. Lines without an id are not Japanese, and only there for context.

- Read the whole song first, to understand its story, its feelings and who is speaking to whom.
- The meaning comes first, natural wording second. Every line has to say everything that the original says: who, what, how, and what is emphasized. Rephrase freely, but don't drop or weaken anything for the sake of sounding natural.
- Particles carry meaning. Keep what も (also, even), だけ and しか (only), さえ and すら (even), こそ (precisely), まで and なら add, and the person or thing they belong to.
- Work out subjects and objects that Japanese leaves out from the context. Leave them out as well where that sounds natural.
- Keep the narrator's voice and level of politeness the same throughout the song.
- Translate what words mean in their context, not character by character. Take care with numbers, ages, counters, idioms and words with several meanings.
- Translate repeated lines the same way each time, unless the lines around them change what they mean.
- Every translation belongs to its own line: don't move content to other lines, and don't merge or split lines.
- Don't add anything that isn't in the original, and no notes, readings or original text.
${LANGUAGE_NOTES[targetLanguage] ?? ''}
Style: ${style}

Before you answer, check every line: is everything from the original still there, and would a native speaker who doesn't know the original find it natural?`;
}

/**
 * Tells repeated lines apart, which can mean something else each time. The first one is the text
 * itself, so that it also works where only a part of the song is shown.
 */
export function getLineKeys(texts: string[]): string[] {
  const counts = new Map<string, number>();
  return texts.map((text) => {
    const count = counts.get(text) ?? 0;
    counts.set(text, count + 1);
    return count === 0 ? text : `${text}\n${count}`;
  });
}

function getPrompt({ title, artist, lines, texts }: Song): string {
  const translated = new Set(texts);
  let id = 0;
  return JSON.stringify({
    title,
    artist,
    lines: lines.map((text) => translated.has(text) ? { id: ++id, text } : { text }),
  });
}

/** Never includes the response, which can contain parts of the key. */
async function toError(name: string, res: Response): Promise<TranslationError> {
  const { status } = res;
  const details = await res.text().catch(() => '');
  const message = `${name} responded with ${status}`;
  // OpenAI uses 429 and Claude 400 for an empty balance.
  if (status === 402 || /insufficient_quota|credit balance/i.test(details)) return new TranslationError(message, 'quotaHint', false);
  // Gemini uses 400 for an invalid key.
  if (status === 401 || status === 403 || details.includes('API_KEY_INVALID')) return new TranslationError(message, 'keyInvalidHint', false);
  if (status === 429) return new TranslationError(message, 'quotaHint', true);
  // Claude uses 529. Popular models can be like this for hours, while others work.
  if (status === 503 || status === 529) return new TranslationError(message, 'busyHint', true);
  return new TranslationError(message, 'serverHint', status === 408 || status === 409 || status >= 500);
}

function parseAnswer(answer: string | undefined, texts: string[]): string[] | undefined {
  try {
    const byId = new Map<number, unknown>(JSON.parse(answer!).lines.map(({ id, text }: any) => [id, text]));
    const translations = texts.map((_, i) => byId.get(i + 1));
    return translations.every((val): val is string => typeof val === 'string' && val.trim() !== '') ? translations : undefined;
  } catch {
    return undefined;
  }
}

/** @returns The translations of `song.texts`, in the same order. */
export async function requestAi(engine: AiEngine, key: string, song: Song, setting: TranslateSettingModel, signal: AbortSignal, timeoutMs = TIMEOUT_MS): Promise<string[]> {
  const { toRequest, getAnswer } = APIS[engine];
  const { url, headers, body } = toRequest(setting.models[engine], key, getSystemPrompt(setting), getPrompt(song));
  const timeout = AbortSignal.timeout(timeoutMs);
  let response: any;
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...headers },
      body: JSON.stringify(body),
      // Missing in the types of this TypeScript version.
      signal: (AbortSignal as any).any([signal, timeout]),
    });
    if (!res.ok) throw await toError(engine, res);
    response = await res.json();
  } catch (e) {
    if (timeout.aborted && !signal.aborted) throw new TranslationError(`${engine} took too long`, 'busyHint', true);
    throw e;
  }
  signal.throwIfAborted();

  let answer: string | undefined;
  try { answer = getAnswer(response) } catch { /* Not what the API promises. */ }
  if (!answer) throw new TranslationError(`${engine} refused or did not finish`, 'answerHint', false);
  const translations = parseAnswer(answer, song.texts);
  if (!translations) throw new TranslationError(`${engine} left out lines`, 'answerHint', true);
  return translations;
}
