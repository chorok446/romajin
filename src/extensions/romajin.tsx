import React from 'react';
import '../assets/styles/romajin.extension.scss';
import SettingsModal from '@/components/SettingsModal';
import { TRANSLATE_ICON } from '@/constants/TRANSLATE_ICON';
import { romajinService } from '@/services/romajin.service';
import { waitForSpicetify } from '@/utils';

(async () => {
  await waitForSpicetify();
  await romajinService.init()

  new Spicetify.Menu.Item(
    'Romajin Settings',
    false,
    () => {
      Spicetify.PopupModal.display({
        title: 'Romajin Settings',
        content: React.createElement(SettingsModal) as any,
        isLarge: true
      })
    },
    TRANSLATE_ICON
  ).register()
})()
