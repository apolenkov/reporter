export {
  type AppTheme,
  DEFAULT_THEME,
  resolveTheme,
  THEME_COOKIE,
  themeAttribute,
  THEMES,
} from "@weeklyreport/shared";

const SECONDS_PER_MINUTE = 60;
const MINUTES_PER_HOUR = 60;
const HOURS_PER_DAY = 24;
const DAYS_PER_YEAR = 365;
export const THEME_COOKIE_MAX_AGE_SECONDS =
  SECONDS_PER_MINUTE * MINUTES_PER_HOUR * HOURS_PER_DAY * DAYS_PER_YEAR;
