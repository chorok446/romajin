import './_settings-modal.scss'
import React, { useEffect, useState } from 'react'
import SwitchButton from '../SwitchButton'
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
      <div className='setting-box'>
        <p className='title'>{t('translation')}</p>
        <div className={`card ${translate ? 'active' : null}`}>
          <div className='input'>
            <div className="title">{t('enabled')}</div>
            <SwitchButton
              onChange={(e) => setTranslate((data) => ({ ...data, active: e as boolean }))}
              defaultChecked={translate.active}
            />
          </div>
          <p className="description">{t('enabledDescription')}</p>
        </div>
        {translate.active && (
          <div className="translate-child">
            <div className="card child">
              <div className='input'>
                <div className="title">{t('targetLanguage')}</div>
                <select
                  className="input-field"
                  onChange={(e) => setTranslate((data) => ({ ...data, targetLanguage: e.target.value }))}
                >
                  {getLanguageNames().map(({ code, name }) =>
                    <option
                      value={code}
                      key={code}
                      selected={code === translate.targetLanguage}>{name}</option>
                  )}
                </select>
              </div>
            </div>
          </div>
        )}
        <p className='title'>{t('reading')}</p>
        <div className="card">
          <div className='input'>
            <div className="title">{t('convertTo')}</div>
            <select
              className="input-field"
              onChange={(e) => setKuroshiro((data) => ({ ...data, to: e.target.value as `${KuroshiroTo}` }))}
            >
              {Object.values(KuroshiroTo).map((to) =>
                <option
                  value={to}
                  key={to}
                  selected={to === kuroshiro.to}>{t(to)}</option>
              )}
            </select>
          </div>
          <p className="description">{t('convertToDescription')}</p>
        </div>
        <div className="card">
          <div className='input'>
            <div className="title">{t('convertMode')}</div>
            <select
              className="input-field"
              onChange={(e) => setKuroshiro((data) => ({ ...data, mode: e.target.value as `${KuroshiroMode}` }))}
            >
              {Object.values(KuroshiroMode).map((mode) =>
                <option
                  value={mode}
                  key={mode}
                  selected={mode === kuroshiro.mode}>{t(mode)}</option>
              )}
            </select>
          </div>
          <p className="description">{t('convertModeDescription')}</p>
        </div>
      </div>
    </div>
  )
}
