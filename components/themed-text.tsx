

import { StyleSheet, Text, type TextProps } from 'react-native';
import { FontSizes } from '../constants/theme';
import { useThemeColor } from '@/hooks/use-theme-color';

export type ThemedTextProps = TextProps & {
  lightColor?: string;
  darkColor?: string;
  type?: 'default' | 'title' | 'defaultSemiBold' | 'subtitle' | 'link';
};

export function ThemedText({
  style,
  lightColor,
  darkColor,
  type = 'default',
  ...rest
}: ThemedTextProps) {
  const color = useThemeColor({ light: lightColor, dark: darkColor }, 'text');

  return (
    <Text
      style={[
        { color },
        type === 'default' ? styles.default : undefined,
        type === 'title' ? styles.title : undefined,
        type === 'defaultSemiBold' ? styles.defaultSemiBold : undefined,
        type === 'subtitle' ? styles.subtitle : undefined,
        type === 'link' ? styles.link : undefined,
        style,
      ]}
      {...rest}
    />
  );
}

const styles = StyleSheet.create({
  default: {
    fontSize: FontSizes.md,
    lineHeight: 24,
    fontWeight: '400',
    letterSpacing: 0.1,
  },
  defaultSemiBold: {
    fontSize: FontSizes.md,
    lineHeight: 24,
    fontWeight: '600',
  },
  title: {
    fontSize: FontSizes.title,
    fontWeight: '700',
    marginBottom: 8,
    lineHeight: 34,
  },
  subtitle: {
    fontSize: FontSizes.lg,
    fontWeight: '500',
    color: '#64748b',
    marginBottom: 4,
  },
  link: {
    color: '#2563eb',
    textDecorationLine: 'underline',
    fontWeight: '500',
    fontSize: FontSizes.md,
    lineHeight: 24,
  },
});
