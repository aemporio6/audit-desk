import type { ThemeConfig } from 'antd';

// One calm, professional look: navy for actions, one meaning per colour, large readable text, open spacing.
export const COLORS = { primary: '#1d4f91', ok: '#1c7a44', warn: '#b26a00', bad: '#b4271f', lock: '#56657a', moneyIn: '#0f7c8a', ink: '#14202e', muted: '#5b6877', line: '#e3e8ee', bg: '#f5f7fa' };

export const theme = (dark: boolean): ThemeConfig => ({
  token: {
    colorPrimary: COLORS.primary, colorSuccess: COLORS.ok, colorWarning: COLORS.warn, colorError: COLORS.bad, colorInfo: COLORS.primary,
    fontFamily: 'Inter, "Segoe UI Variable Text", "Segoe UI", Roboto, system-ui, -apple-system, sans-serif',
    fontSize: 16, fontSizeHeading1: 30, fontSizeHeading2: 24, fontSizeHeading3: 20, fontSizeHeading4: 18,
    borderRadius: 8, controlHeight: 40, lineHeight: 1.55, wireframe: false,
    colorBgLayout: dark ? '#0f151c' : COLORS.bg, colorBorderSecondary: dark ? '#2a3542' : COLORS.line,
  },
  components: {
    Layout: { headerBg: dark ? '#17202a' : '#ffffff', siderBg: dark ? '#17202a' : '#ffffff', headerHeight: 64, headerPadding: '0 20px' },
    Menu: { itemSelectedBg: dark ? '#1c2d44' : '#e6eefa', itemSelectedColor: dark ? '#7fb0f0' : COLORS.primary, itemHoverBg: dark ? '#1d2733' : '#f0f3f7', itemHeight: 42, iconSize: 18, groupTitleColor: dark ? '#97a3b1' : '#7a8796', itemBorderRadius: 8, itemMarginInline: 8, fontSize: 16 },
    Table: { headerBg: dark ? '#1d2733' : '#f3f5f8', headerColor: dark ? '#c9d3de' : '#3d4a59', cellPaddingBlock: 12, cellPaddingInline: 14, rowHoverBg: dark ? '#1d2733' : '#f0f5fc' },
    Card: { headerFontSize: 18, paddingLG: 22 },
    Button: { fontWeight: 600 },
    Tag: { fontSizeSM: 13 },
    Statistic: { contentFontSize: 28 },
  },
});
