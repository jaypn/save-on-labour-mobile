/**
 * Below are the colors that are used in the app. The colors are defined in the light and dark mode.
 * There are many other ways to style your app. For example, [Nativewind](https://www.nativewind.dev/), [Tamagui](https://tamagui.dev/), [unistyles](https://reactnativeunistyles.vercel.app), etc.
 */

import { Platform } from 'react-native';

const tintColorLight = '#0a7ea4';
const tintColorDark = '#fff';


export const Colors = {
  light: {
    text: '#1A202C',
    background: '#F7FAFC',
    card: '#FFFFFF',
    cardBorder: '#E2E8F0',
    cardShadow: 'rgba(16, 30, 54, 0.08)',
    tint: '#2563eb',
    icon: '#64748b',
    tabIconDefault: '#94a3b8',
    tabIconSelected: '#2563eb',
    error: '#EF4444',
    success: '#22C55E',
    warning: '#F59E42',
  },
  dark: {
    text: '#F1F5F9',
    background: '#18181B',
    card: '#23272F',
    cardBorder: '#2D3748',
    cardShadow: 'rgba(0,0,0,0.32)',
    tint: '#60A5FA',
    icon: '#CBD5E1',
    tabIconDefault: '#64748b',
    tabIconSelected: '#60A5FA',
    error: '#F87171',
    success: '#4ADE80',
    warning: '#FBBF24',
  },
};

// Card style for consistent card-like UI
export const CardStyle = {
  borderRadius: 16,
  borderWidth: 1,
  shadowColor: Colors.light.cardShadow,
  shadowOffset: { width: 0, height: 2 },
  shadowOpacity: 0.08,
  shadowRadius: 8,
  elevation: 2,
  padding: 16,
  marginVertical: 8,
  backgroundColor: Colors.light.card,
  borderColor: Colors.light.cardBorder,
};

// Font scale for consistent typography
export const FontSizes = {
  xs: 12,
  sm: 14,
  md: 16,
  lg: 20,
  xl: 24,
  title: 28,
};

export const Fonts = Platform.select({
  ios: {
    /** iOS `UIFontDescriptorSystemDesignDefault` */
    sans: 'system-ui',
    /** iOS `UIFontDescriptorSystemDesignSerif` */
    serif: 'ui-serif',
    /** iOS `UIFontDescriptorSystemDesignRounded` */
    rounded: 'ui-rounded',
    /** iOS `UIFontDescriptorSystemDesignMonospaced` */
    mono: 'ui-monospace',
  },
  default: {
    sans: 'normal',
    serif: 'serif',
    rounded: 'normal',
    mono: 'monospace',
  },
  web: {
    sans: "system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
    serif: "Georgia, 'Times New Roman', serif",
    rounded: "'SF Pro Rounded', 'Hiragino Maru Gothic ProN', Meiryo, 'MS PGothic', sans-serif",
    mono: "SFMono-Regular, Menlo, Monaco, Consolas, 'Liberation Mono', 'Courier New', monospace",
  },
});
