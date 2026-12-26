import './_settings-modal.scss'
import React, { useState } from 'react'
import { TranslateSettingModel } from '@/models/TranslateSettingModel'
import { getLanguageNames, t } from '@/utils'
import { settingService } from '@/services/setting.service'
import { KuroshiroMode, KuroshiroSettingModel, KuroshiroTo } from '@/models/KuroshiroSettingModel'

export default function SettingModal() {
  const [translate, setTranslate] = useState<TranslateSettingModel>(settingService.getTranslatorSetting())
  const [kuroshiro, setKuroshiro] = useState<KuroshiroSettingModel>(settingService.getKuroshiroSetting())

  const updateTranslate = (changes: Partial<TranslateSettingModel>) => {
    settingService.setTranslatorSetting(changes)
    setTranslate(settingService.getTranslatorSetting())
  }
  const updateKuroshiro = (changes: Partial<KuroshiroSettingModel>) => {
    settingService.setKuroshiroSetting(changes)
    setKuroshiro(settingService.getKuroshiroSetting())
  }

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
      </div>
    </div>
  )
}
