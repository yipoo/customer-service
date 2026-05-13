/**
 * Design tokens — cool B2B-SaaS feel: slate base + deep blue accent.
 */
export const tokens = {
  color: {
    brand: '#2563eb',
    brandHover: '#1d4ed8',
    brandSubtle: '#dbeafe',
    accent: '#0ea5e9',
    success: '#10b981',
    warning: '#f59e0b',
    danger: '#ef4444',
    bg: '#f8fafc',
    surface: '#ffffff',
    surfaceAlt: '#f1f5f9',
    border: '#e2e8f0',
    borderStrong: '#cbd5e1',
    text: '#0f172a',
    textMuted: '#475569',
    textSubtle: '#94a3b8',
  },
  spacing: { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, '2xl': 32, '3xl': 48 },
  radius: { sm: 4, md: 8, lg: 12, xl: 16, full: 9999 },
  font: {
    family: '"Inter", -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", sans-serif',
    monoFamily: 'ui-monospace, "SF Mono", Consolas, monospace',
    sizeXs: 12,
    sizeSm: 13,
    sizeBase: 14,
    sizeLg: 16,
    sizeXl: 18,
    size2xl: 22,
    size3xl: 28,
  },
  shadow: {
    sm: '0 1px 2px 0 rgba(15,23,42,0.05)',
    md: '0 4px 6px -1px rgba(15,23,42,0.08), 0 2px 4px -2px rgba(15,23,42,0.04)',
    lg: '0 10px 20px -3px rgba(15,23,42,0.10), 0 4px 6px -4px rgba(15,23,42,0.06)',
    xl: '0 20px 40px -8px rgba(15,23,42,0.18)',
  },
} as const;

export type Tokens = typeof tokens;
