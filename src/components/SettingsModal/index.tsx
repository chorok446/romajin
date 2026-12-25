import './_settings-modal.scss'
import React, { useEffect, useState } from 'react'
import { TranslateSettingModel } from '@/models/TranslateSettingModel'
import { getLanguageNames, t } from '@/utils'
import { settingService } from '@/services/setting.service'
import { KuroshiroMode, KuroshiroSettingModel, KuroshiroTo } from '@/models/KuroshiroSettingModel'

export default function SettingModal() {
  const [translate, setTranslate] = useState<TranslateSettingModel>(settingService.getTranslatorSetting())
  const [kuroshiro, setKuroshiro] = useState<KuroshiroSettingModel>(settingService.getKuroshiroSetting())

  useEffect(() => {
    settingService.setTranslatorSetting(translate)
  }, [translate])

  useEffect(() => {
    settingService.setKuroshiroSetting(kuroshiro)
  }, [kuroshiro])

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
            onChange={(e) => {
              const active = e.target.checked;
              setTranslate((data) => ({ ...data, active }));
            }}
          />
        </label>
        {translate.active && (
          <label className='row'>
            {t('targetLanguage')}
            <select
              value={translate.targetLanguage}
              onChange={(e) => {
                const targetLanguage = e.target.value;
                setTranslate((data) => ({ ...data, targetLanguage }));
              }}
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
            onChange={(e) => {
              const to = e.target.value as `${KuroshiroTo}`;
              setKuroshiro((data) => ({ ...data, to }));
            }}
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
            onChange={(e) => {
              const mode = e.target.value as `${KuroshiroMode}`;
              setKuroshiro((data) => ({ ...data, mode }));
            }}
          >
            {Object.values(KuroshiroMode).map((mode) => <option value={mode} key={mode}>{t(mode)}</option>)}
          </select>
        </label>
      </div>
    </div>
  )
}
