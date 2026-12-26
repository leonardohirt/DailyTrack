import React from 'react';
import { FlexWidget, TextWidget } from 'react-native-android-widget';

interface StreakWidgetProps {
  currentStreak: number;
  totalDays: number;
  registeredToday: boolean;
  lang?: 'pt' | 'en';
}

export function StreakWidget({
  currentStreak,
  totalDays,
  registeredToday,
  lang = 'pt',
}: StreakWidgetProps) {
  const en = lang === 'en';
  const statusText = registeredToday
    ? en ? 'Today OK' : 'Hoje OK'
    : en ? 'Pending' : 'Pendente';
  const daysText = en
    ? `${totalDays} ${totalDays === 1 ? 'day' : 'days'}`
    : `${totalDays} ${totalDays === 1 ? 'dia' : 'dias'}`;

  return (
    <FlexWidget
      clickAction="OPEN_APP"
      accessibilityLabel={`DailyTrack: ${currentStreak} ${en ? 'day streak' : 'dias de sequência'}, ${statusText}`}
      style={{
        height: 'match_parent',
        width: 'match_parent',
        backgroundColor: '#141116',
        borderRadius: 20,
        borderWidth: 1,
        borderColor: '#2d2633',
        padding: 14,
        flexDirection: 'column',
        justifyContent: 'space-between',
      }}
    >
      <FlexWidget
        style={{
          flexDirection: 'row',
          justifyContent: 'space-between',
          alignItems: 'center',
          width: 'match_parent',
        }}
      >
        <TextWidget
          text="DailyTrack"
          style={{
            fontSize: 12,
            fontWeight: '700',
            color: '#f7f5f8',
          }}
        />
        <FlexWidget
          style={{
            backgroundColor: registeredToday ? '#14291d' : '#2a1519',
            borderRadius: 10,
            paddingHorizontal: 8,
            paddingVertical: 3,
          }}
        >
          <TextWidget
            text={statusText}
            style={{
              fontSize: 10,
              fontWeight: '700',
              color: registeredToday ? '#4ade80' : '#d93845',
            }}
          />
        </FlexWidget>
      </FlexWidget>

      <FlexWidget
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          width: 'match_parent',
        }}
      >
        <FlexWidget style={{ flexDirection: 'row', alignItems: 'flex-end' }}>
          <TextWidget
            text={`${currentStreak}d`}
            style={{
              fontSize: 30,
              fontWeight: '700',
              color: '#d93845',
            }}
          />
          <TextWidget
            text=" streak"
            style={{
              fontSize: 12,
              color: '#a39aa8',
              marginBottom: 4,
            }}
          />
        </FlexWidget>

        <TextWidget
          text={daysText}
          style={{
            fontSize: 11,
            fontWeight: '600',
            color: '#a39aa8',
          }}
        />
      </FlexWidget>
    </FlexWidget>
  );
}
