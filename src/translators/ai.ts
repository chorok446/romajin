import { AiEngine, TranslateSettingModel } from '@/models/TranslateSettingModel';
import { getLanguageName } from '@/utils';
import { TranslationError } from './TranslationError';

export type Song = {
  title?: string
  artist?: string
  /** All lines in order, including repeated ones. */
  lines: string[]
  /** The different lines to translate. The others are only context. */
  texts: string[]
}

type AiRequest = { url: string, headers: Record<string, string>, body: unknown }
type AiApi = {
  toRequest(model: string, key: string, system: string, prompt: string): AiRequest
  /** @returns The JSON that the model wrote, or undefined if it refused or didn't finish. */
  getAnswer(response: any): string | undefined
}

/** Models think for a while before they answer. */
const TIMEOUT_MS = 60_000;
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
  literal: 'Stay close to the wording and structure of each line, so that it helps with learning Japanese.',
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
          thinkingConfig: { thinkingLevel: 'low' },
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

function getSystemPrompt({ targetLanguage, translationStyle, instructions }: TranslateSettingModel): string {
  const style = translationStyle === 'custom' ? instructions || STYLES.natural : STYLES[translationStyle];
  return `You translate Japanese song lyrics into ${getLanguageName(targetLanguage, 'en')}. Each translation is shown next to its original line while the song plays.

The user sends the lines of a song in order as JSON. Translate every line that has an id, and return each id exactly once. Lines without an id are repeated or not Japanese, and only there for context.

- Read the whole song first, to understand its story, its feelings and who is speaking to whom.
- Work out subjects and objects that Japanese leaves out from the context. Leave them out as well where that sounds natural.
- Keep the narrator's voice and level of politeness the same throughout the song.
- Every translation belongs to its own line: don't move content to other lines, and don't merge or split lines.
- Don't add anything that isn't in the original, and no notes, readings or original text.

Style: ${style}`;
}

function getPrompt({ title, artist, lines, texts }: Song): string {
  const unseen = new Set(texts);
  return JSON.stringify({
    title,
    artist,
    lines: lines.map((text) => unseen.delete(text) ? { id: texts.indexOf(text) + 1, text } : { text }),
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
    // Trying again would be paid for again.
    if (timeout.aborted && !signal.aborted) throw new TranslationError(`${engine} took too long`, 'busyHint', false);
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
