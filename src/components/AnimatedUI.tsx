import React, { useEffect, useRef } from 'react';
import { Animated, ViewStyle } from 'react-native';

export const AnimatedFeedCard: React.FC<{
  index: number;
  children: React.ReactNode;
  style?: ViewStyle;
}> = ({ index, children, style }) => {
  const opacity = useRef(new Animated.Value(0)).current;
  const translateY = useRef(new Animated.Value(14)).current;

  useEffect(() => {
    const delay = Math.min(index * 45, 270);
    Animated.parallel([
      Animated.timing(opacity, {
        toValue: 1,
        duration: 240,
        delay,
        useNativeDriver: true,
      }),
      Animated.timing(translateY, {
        toValue: 0,
        duration: 260,
        delay,
        useNativeDriver: true,
      }),
    ]).start();
  }, []);

  return (
    <Animated.View style={[style, { opacity, transform: [{ translateY }] }]}>
      {children}
    </Animated.View>
  );
};

export const AnimatedBar: React.FC<{
  percentage: number;
  color: string;
}> = ({ percentage, color }) => {
  const scaleAnim = useRef(new Animated.Value(0)).current;
  const targetRatio = Math.max(0, Math.min(1, percentage / 100));

  useEffect(() => {
    Animated.timing(scaleAnim, {
      toValue: targetRatio,
      duration: 420,
      useNativeDriver: true,
    }).start();
  }, [targetRatio]);

  return (
    <Animated.View
      style={{
        height: '100%',
        width: '100%',
        backgroundColor: color,
        borderRadius: 3,
        transformOrigin: 'left',
        transform: [{ scaleX: scaleAnim }],
      }}
    />
  );
};
