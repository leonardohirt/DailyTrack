import React from 'react';
import { Platform } from 'react-native';
import type { WidgetTaskHandlerProps } from 'react-native-android-widget';
import { StreakWidget } from './StreakWidget';
import { SafeStorage } from '../services/storage';
import { calculateStreak } from '../utils/streak';
import { DailyRecord } from '../types';

async function getWidgetData() {
  let currentStreak = 0;
  let totalDays = 0;
  let registeredToday = false;
  let lang: 'pt' | 'en' = 'pt';

  try {
    const [raw, savedLang] = await Promise.all([
      SafeStorage.getItem('@dailytrack_records'),
      SafeStorage.getItem('@dailytrack_language'),
    ]);
    if (savedLang === 'en' || savedLang === 'pt') {
      lang = savedLang;
    }
    if (raw) {
      const records: DailyRecord[] = JSON.parse(raw);
      const stats = calculateStreak(records);
      currentStreak = stats.currentStreak;
      totalDays = stats.totalDays;
      const todayStr = new Date().toISOString().split('T')[0];
      registeredToday = records.some(r => r.data === todayStr);
    }
  } catch {
    // fallback to zeros
  }

  return { currentStreak, totalDays, registeredToday, lang };
}

export async function refreshStreakWidget(): Promise<void> {
  if (Platform.OS !== 'android') return;
  try {
    const { requestWidgetUpdate } = require('react-native-android-widget');
    const data = await getWidgetData();
    await requestWidgetUpdate({
      widgetName: 'StreakWidget',
      renderWidget: () => (
        <StreakWidget
          currentStreak={data.currentStreak}
          totalDays={data.totalDays}
          registeredToday={data.registeredToday}
          lang={data.lang}
        />
      ),
    });
  } catch {
    // Ignora em Expo Go / Web
  }
}

export async function widgetTaskHandler(props: WidgetTaskHandlerProps) {
  const { currentStreak, totalDays, registeredToday, lang } = await getWidgetData();

  switch (props.widgetAction) {
    case 'WIDGET_ADDED':
    case 'WIDGET_UPDATE':
    case 'WIDGET_RESIZED':
      props.renderWidget(
        <StreakWidget
          currentStreak={currentStreak}
          totalDays={totalDays}
          registeredToday={registeredToday}
          lang={lang}
        />
      );
      break;
    default:
      break;
  }
}
