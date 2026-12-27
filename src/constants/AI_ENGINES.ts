import { AiEngine } from '@/models/TranslateSettingModel';

type Engine = {
  name: string
  /** Where users create their API key. */
  keyUrl: string
  /** The first one is the default. */
  models: { id: string, name: string }[]
}

export const AI_ENGINES: Record<AiEngine, Engine> = {
  gemini: {
    name: 'Gemini',
    keyUrl: 'https://aistudio.google.com/apikey',
    models: [
      { id: 'gemini-3.5-flash-lite', name: '3.5 Flash-Lite' },
      { id: 'gemini-3.8-flash', name: '3.8 Flash' },
    ],
  },
  openai: {
    name: 'OpenAI',
    keyUrl: 'https://platform.openai.com/api-keys',
    models: [
      { id: 'gpt-6-luna', name: 'GPT-6 Luna' },
      { id: 'gpt-6.1-terra', name: 'GPT-6.1 Terra' },
      { id: 'gpt-6.2-sol', name: 'GPT-6.2 Sol' },
    ],
  },
  claude: {
    name: 'Claude',
    keyUrl: 'https://platform.claude.com/settings/keys',
    models: [
      { id: 'claude-haiku-5-5', name: 'Haiku 5.5' },
      { id: 'claude-sonnet-5-6', name: 'Sonnet 5.6' },
      { id: 'claude-opus-5-6', name: 'Opus 5.6' },
    ],
  },
};
