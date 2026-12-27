import './_settings-modal.scss'
import React, { useState } from 'react'
import { StyleSettingModel, TextSize } from '@/models/StyleSettingModel'
import { TranslateSettingModel } from '@/models/TranslateSettingModel'
import { getLanguageNames, t } from '@/utils'
import { settingService } from '@/services/setting.service'
import { KuroshiroMode, KuroshiroSettingModel, KuroshiroTo } from '@/models/KuroshiroSettingModel'

const STYLES = [
  { key: 'app', label: 'appStyle', description: 'appStyleDescription' },
  { key: 'lyrics', label: 'lyricsStyle', description: 'lyricsStyleDescription' },
  { key: 'hideSung', label: 'hideSung', description: 'hideSungDescription' },
  { key: 'blur', label: 'blur', description: 'blurDescription' },
] as const

export default function SettingModal() {
  const [translate, setTranslate] = useState<TranslateSettingModel>(settingService.getTranslatorSetting())
  const [kuroshiro, setKuroshiro] = useState<KuroshiroSettingModel>(settingService.getKuroshiroSetting())
  const [style, setStyle] = useState<StyleSettingModel>(settingService.getStyleSetting())

  const updateTranslate = (changes: Partial<TranslateSettingModel>) => {
    settingService.setTranslatorSetting(changes)
    setTranslate(settingService.getTranslatorSetting())
  }
  const updateKuroshiro = (changes: Partial<KuroshiroSettingModel>) => {
    settingService.setKuroshiroSetting(changes)
    setKuroshiro(settingService.getKuroshiroSetting())
  }
  const updateStyle = (changes: Partial<StyleSettingModel>) => {
    settingService.setStyleSetting(changes)
    setStyle(settingService.getStyleSetting())
  }

  const renderSize = (key: 'lyricsSize' | 'furiganaSize') => (
    <label className='row'>
      {t(key)}
      <select value={style[key]} onChange={(e) => updateStyle({ [key]: e.target.value })}>
        {Object.values(TextSize).map((size) => <option value={size} key={size}>{t(size)}</option>)}
      </select>
    </label>
  )

  return (
    <div className='romajin-settings'>
      <h2>{t('translation')}</h2>
      <div className='group'>
        <label className='row'>
          <div>
            {t('enabled')}
            <p className='description'>{t('enabledDescription')}</p>
          </div>
          <input
            type='checkbox'
            role='switch'
            checked={translate.active}
            onChange={(e) => updateTranslate({ active: e.target.checked })}
          />
        </label>
        {translate.active && (
          <label className='row'>
            {t('targetLanguage')}
            <select
              value={translate.targetLanguage}
              onChange={(e) => updateTranslate({ targetLanguage: e.target.value })}
            >
              {getLanguageNames().map(({ code, name }) => <option value={code} key={code}>{name}</option>)}
            </select>
          </label>
        )}
      </div>
      <h2>{t('reading')}</h2>
      <div className='group'>
        <label className='row'>
          <div>
            {t('convertTo')}
            <p className='description'>{t('convertToDescription')}</p>
          </div>
          <select
            value={kuroshiro.to}
            onChange={(e) => updateKuroshiro({ to: e.target.value as `${KuroshiroTo}` })}
          >
            {Object.values(KuroshiroTo).map((to) => <option value={to} key={to}>{t(to)}</option>)}
          </select>
        </label>
        <label className='row'>
          <div>
            {t('convertMode')}
            <p className='description'>{t('convertModeDescription')}</p>
          </div>
          <select
            value={kuroshiro.mode}
            onChange={(e) => updateKuroshiro({ mode: e.target.value as `${KuroshiroMode}` })}
          >
            {Object.values(KuroshiroMode).map((mode) => <option value={mode} key={mode}>{t(mode)}</option>)}
          </select>
        </label>
        {kuroshiro.mode === 'furigana' && renderSize('furiganaSize')}
      </div>
      <h2>{t('style')}</h2>
      <div className='group'>
        {STYLES.filter(({ key }) => style.lyrics || key === 'app' || key === 'lyrics').map(({ key, label, description }) => (
          <label className='row' key={key}>
            <div>
              {t(label)}
              <p className='description'>{t(description)}</p>
            </div>
            <input
              type='checkbox'
              role='switch'
              checked={style[key]}
              onChange={(e) => updateStyle({ [key]: e.target.checked })}
            />
          </label>
        ))}
        {style.lyrics && renderSize('lyricsSize')}
      </div>
    </div>
  )
}
