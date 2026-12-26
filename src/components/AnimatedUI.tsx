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
  const widthAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.timing(widthAnim, {
      toValue: percentage,
      duration: 450,
      useNativeDriver: false,
    }).start();
  }, [percentage]);

  const widthInterpolated = widthAnim.interpolate({
    inputRange: [0, 100],
    outputRange: ['0%', '100%'],
  });

  return (
    <Animated.View
      style={{
        height: '100%',
        backgroundColor: color,
        borderRadius: 3,
        width: widthInterpolated,
      }}
    />
  );
};
