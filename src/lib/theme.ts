import { useColorScheme } from 'react-native';

const light = {
  bg: '#F7F6F3',
  card: '#FFFFFF',
  text: '#1F1F1E',
  textSecondary: '#6B6A66',
  textMuted: '#9A9893',
  border: '#E4E2DC',
  primary: '#1F1F1E',
  onPrimary: '#FFFFFF',
  success: '#3B8A4A',
  warningBg: '#FAEEDA',
  warningText: '#854F0B',
  danger: '#C0392B',
  onDanger: '#FFFFFF',
  track: '#E9E7E1',
};

const dark: typeof light = {
  bg: '#141414',
  card: '#1E1E1E',
  text: '#EDEDED',
  textSecondary: '#A3A3A3',
  textMuted: '#727272',
  border: '#2E2E2E',
  primary: '#EDEDED',
  onPrimary: '#141414',
  success: '#5DB36E',
  warningBg: '#3A2A10',
  warningText: '#FAC775',
  danger: '#E5675A',
  onDanger: '#141414',
  track: '#2A2A2A',
};

export type Theme = typeof light;

export function useTheme(): Theme {
  return useColorScheme() === 'dark' ? dark : light;
}
