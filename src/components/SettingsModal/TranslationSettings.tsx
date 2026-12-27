import React, { useState } from 'react'
import { AI_ENGINES } from '@/constants/AI_ENGINES'
import { AiEngine, TranslateSettingModel, TranslationEngine, TranslationStyle } from '@/models/TranslateSettingModel'
import { romajinService } from '@/services/romajin.service'
import { settingService } from '@/services/setting.service'
import { translationStoreService } from '@/services/translation-store.service'
import { translatorService } from '@/services/translator.service'
import { TranslationError } from '@/translators/TranslationError'
import { getLanguageNames, t } from '@/utils'

type Props = {
  setting: TranslateSettingModel
  onChange: (changes: Partial<TranslateSettingModel>) => void
}

export default function TranslationSettings({ setting, onChange }: Props) {
  const { engine } = setting
  return (
    <>
      <label className='row'>
        <div>
          {t('engine')}
          <p className='description'>
            {engine === 'google' ? t('sentToGoogle') : t('sentToAi').replace('{engine}', AI_ENGINES[engine].name)}
          </p>
        </div>
        <select value={engine} onChange={(e) => onChange({ engine: e.target.value as `${TranslationEngine}` })}>
          {Object.values(TranslationEngine).map((val) => (
            <option value={val} key={val}>{val === 'google' ? t('google') : AI_ENGINES[val].name}</option>
          ))}
        </select>
      </label>
      {/* The key belongs to the engine, so nothing that was typed may stay. */}
      {engine !== 'google' && <ApiKey engine={engine} key={engine} />}
      <label className='row'>
        {t('targetLanguage')}
        <select value={setting.targetLanguage} onChange={(e) => onChange({ targetLanguage: e.target.value })}>
          {getLanguageNames().map(({ code, name }) => <option value={code} key={code}>{name}</option>)}
        </select>
      </label>
      {engine !== 'google' && <AiSettings engine={engine} setting={setting} onChange={onChange} />}
    </>
  )
}

function ApiKey({ engine }: { engine: AiEngine }) {
  const [key, setKey] = useState(settingService.getApiKey(engine))
  const [isStoring, setIsStoring] = useState(settingService.isStoringApiKeys())
  const [result, setResult] = useState('')
  const [isTesting, setIsTesting] = useState(false)

  // Not with every character, which would try out incomplete keys.
  const save = () => {
    const trimmed = key.trim()
    if (trimmed === settingService.getApiKey(engine)) return
    settingService.setApiKey(engine, trimmed)
    romajinService.retryFailed()
  }
  const test = async () => {
    save()
    setIsTesting(true)
    setResult('')
    try {
      setResult(`${t('testWorked')}: ${await translatorService.test()}`)
    } catch (e) {
      setResult(t(e instanceof TranslationError ? e.hint : 'connectionHint'))
    }
    setIsTesting(false)
  }

  return (
    <>
      <div className='row'>
        <div>
          <label htmlFor='romajin-api-key'>{t('apiKey')}</label>
          <p className='description' role='alert'>
            {result || <a href={AI_ENGINES[engine].keyUrl} target='_blank' rel='noreferrer'>{t('getApiKey')}</a>}
          </p>
        </div>
        <div className='actions'>
          <input
            id='romajin-api-key'
            type='password'
            autoComplete='off'
            value={key}
            onChange={(e) => setKey(e.target.value)}
            onBlur={save}
            onKeyDown={(e) => { if (e.key === 'Enter') save() }}
          />
          <button type='button' disabled={isTesting || !key.trim()} onClick={test}>{t(isTesting ? 'testing' : 'testKey')}</button>
        </div>
      </div>
      <label className='row'>
        <div>
          {t('storeKeys')}
          <p className='description'>{t('storeKeysDescription')}</p>
        </div>
        <input
          type='checkbox'
          role='switch'
          checked={isStoring}
          onChange={(e) => {
            settingService.setStoringApiKeys(e.target.checked)
            setIsStoring(settingService.isStoringApiKeys())
          }}
        />
      </label>
    </>
  )
}

function AiSettings({ engine, setting, onChange }: Props & { engine: AiEngine }) {
  const [instructions, setInstructions] = useState(setting.instructions)
  const renderSwitch = (key: 'fallback' | 'save') => (
    <label className='row'>
      <div>
        {t(key)}
        <p className='description'>{t(`${key}Description`)}</p>
      </div>
      <input type='checkbox' role='switch' checked={setting[key]} onChange={(e) => onChange({ [key]: e.target.checked })} />
    </label>
  )
  const renderAction = (key: 'translateAgain' | 'deleteSaved', label: 'translateButton' | 'deleteButton', onClick: () => void) => (
    <div className='row'>
      <div>
        {t(key)}
        <p className='description'>{t(`${key}Description`)}</p>
      </div>
      <button type='button' onClick={onClick}>{t(label)}</button>
    </div>
  )

  return (
    <>
      <label className='row'>
        {t('model')}
        <select value={setting.models[engine]} onChange={(e) => onChange({ models: { ...setting.models, [engine]: e.target.value } })}>
          {AI_ENGINES[engine].models.map(({ id, name }) => <option value={id} key={id}>{name}</option>)}
        </select>
      </label>
      <label className='row'>
        {t('translationStyle')}
        <select
          value={setting.translationStyle}
          onChange={(e) => onChange({ translationStyle: e.target.value as `${TranslationStyle}` })}
        >
          {Object.values(TranslationStyle).map((style) => <option value={style} key={style}>{t(style)}</option>)}
        </select>
      </label>
      {setting.translationStyle === 'custom' && (
        <label className='row'>
          {t('instructions')}
          <textarea
            rows={3}
            maxLength={1000}
            placeholder={t('instructionsPlaceholder')}
            value={instructions}
            onChange={(e) => setInstructions(e.target.value)}
            onBlur={() => { if (instructions.trim() !== setting.instructions) onChange({ instructions: instructions.trim() }) }}
          />
        </label>
      )}
      {renderSwitch('fallback')}
      {renderSwitch('save')}
      {renderAction('translateAgain', 'translateButton', async () => {
        if (!await romajinService.translateAgain()) Spicetify.showNotification(t('noLyrics'))
      })}
      {renderAction('deleteSaved', 'deleteButton', async () => {
        await translationStoreService.clear()
        Spicetify.showNotification(t('deleted'))
      })}
    </>
  )
}
