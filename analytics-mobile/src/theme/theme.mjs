export const THEMES = {
  dark: {
    background: '#0f172a',
    card: '#1e293b',
    text: '#f8fafc',
    muted: '#94a3b8',
    accent: '#38bdf8',
    border: '#334155',
    alertBg: '#7f1d1d',
  },
  light: {
    background: '#f5f5f5',
    card: '#ffffff',
    text: '#0f172a',
    muted: '#475569',
    accent: '#007bff',
    border: '#cbd5e1',
    alertBg: '#fee2e2',
  },
};

export function getTheme(mode = 'dark') {
  return THEMES[mode] || THEMES.dark;
}
