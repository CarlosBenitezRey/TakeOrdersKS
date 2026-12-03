import React, { useRef, useState, useEffect } from 'react';
import { Animated, Pressable, Platform, StyleSheet } from 'react-native';

/**
 * InteractiveCard
 * Tarjeta reutilizable con micro-animaciones suaves:
 * - Hover (Web/Desktop): agranda ligeramente y eleva la sombra.
 * - Press (Web/Mobile): efecto táctil suave al presionar.
 * - Selected: mantiene elevación y resalte sutil.
 */
export default function InteractiveCard({
  children,
  style,
  hoverStyle,
  selectedStyle,
  selected = false,
  onPress,
  disabled = false,
  hoverScale = 1.018,
  selectedScale = 1.012,
  pressScale = 0.985,
  liftY = -3,
  accessibilityRole,
  accessibilityLabel,
}) {
  const [isHovered, setIsHovered] = useState(false);
  const scaleAnim = useRef(new Animated.Value(selected ? selectedScale : 1)).current;
  const translateYAnim = useRef(new Animated.Value(selected ? liftY * 0.5 : 0)).current;

  const animateTo = (toScale, toY) => {
    Animated.parallel([
      Animated.spring(scaleAnim, {
        toValue: toScale,
        friction: 7,
        tension: 180,
        useNativeDriver: Platform.OS !== 'web',
      }),
      Animated.spring(translateYAnim, {
        toValue: toY,
        friction: 7,
        tension: 180,
        useNativeDriver: Platform.OS !== 'web',
      }),
    ]).start();
  };

  useEffect(() => {
    if (disabled) {
      animateTo(1, 0);
      return;
    }
    if (isHovered) {
      animateTo(hoverScale, liftY);
    } else if (selected) {
      animateTo(selectedScale, liftY * 0.5);
    } else {
      animateTo(1, 0);
    }
  }, [selected, isHovered, disabled]);

  const handleHoverIn = () => {
    if (disabled) return;
    setIsHovered(true);
    animateTo(hoverScale, liftY);
  };

  const handleHoverOut = () => {
    setIsHovered(false);
    animateTo(selected ? selectedScale : 1, selected ? liftY * 0.5 : 0);
  };

  const handlePressIn = () => {
    if (disabled) return;
    animateTo(pressScale, 0);
  };

  const handlePressOut = () => {
    if (disabled) return;
    if (isHovered) {
      animateTo(hoverScale, liftY);
    } else {
      animateTo(selected ? selectedScale : 1, selected ? liftY * 0.5 : 0);
    }
  };

  return (
    <Animated.View
      style={[
        styles.wrapper,
        style,
        selected && selectedStyle,
        isHovered && !disabled && styles.hoveredShadow,
        isHovered && !disabled && hoverStyle,
        {
          transform: [{ scale: scaleAnim }, { translateY: translateYAnim }],
        },
      ]}
    >
      <Pressable
        onPress={onPress}
        disabled={disabled && !onPress}
        onHoverIn={handleHoverIn}
        onHoverOut={handleHoverOut}
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}
        accessibilityRole={accessibilityRole}
        accessibilityLabel={accessibilityLabel}
        style={[styles.inner, onPress && !disabled && Platform.OS === 'web' && styles.pointer]}
      >
        {children}
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    zIndex: 1,
  },
  inner: {
    flex: 1,
    width: '100%',
  },
  pointer: {
    cursor: 'pointer',
  },
  hoveredShadow: {
    zIndex: 5,
    shadowColor: '#17221B',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.14,
    shadowRadius: 22,
    elevation: 8,
  },
});
