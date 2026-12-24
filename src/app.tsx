import React from 'react';
import './assets/styles/app.scss';
import './assets/styles/romajin.extension.scss';
import SettingsModal from '@/components/SettingsModal';
import { TRANSLATE_ICON } from '@/constants/TRANSLATE_ICON';
import { romajinService } from '@/services/romajin.service';
import { lyricStyleService } from '@/services/lyric-style.service';
import { waitForSpicetify } from '@/utils';

export default async function main() {
  await waitForSpicetify();

  // Registered before init() so settings stay reachable if the dictionary fails to load.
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
    TRANSLATE_ICON as any
  ).register()

  lyricStyleService.init()
  await romajinService.init()
}
