import type { AppLocale } from "../../../../i18n/config";
import { createTranslatorFor } from "../../../../i18n/translate";

// Curated IANA subset (not the ~600-zone full list) for Reminders + Settings.
const TIMEZONE_GROUP_SPECS = [
  {
    groupKey: "russia",
    zones: [
      "Europe/Kaliningrad",
      "Europe/Moscow",
      "Europe/Samara",
      "Asia/Yekaterinburg",
      "Asia/Omsk",
      "Asia/Novosibirsk",
      "Asia/Krasnoyarsk",
      "Asia/Irkutsk",
      "Asia/Yakutsk",
      "Asia/Vladivostok",
      "Asia/Magadan",
      "Asia/Kamchatka",
    ],
  },
  {
    groupKey: "europe",
    zones: ["Europe/London", "Europe/Berlin", "Europe/Paris", "Europe/Istanbul"],
  },
  {
    groupKey: "americas",
    zones: [
      "America/New_York",
      "America/Chicago",
      "America/Denver",
      "America/Los_Angeles",
      "America/Sao_Paulo",
    ],
  },
  {
    groupKey: "asiaPacific",
    zones: [
      "Asia/Dubai",
      "Asia/Karachi",
      "Asia/Kolkata",
      "Asia/Bangkok",
      "Asia/Shanghai",
      "Asia/Singapore",
      "Asia/Tokyo",
      "Asia/Seoul",
      "Australia/Sydney",
    ],
  },
  {
    groupKey: "other",
    zones: ["UTC"],
  },
] as const;

export interface TimezoneOptionGroup {
  readonly group: string;
  readonly zones: readonly { readonly value: string; readonly label: string }[];
}

// The wire schema accepts any IANA-resolvable zone, wider than this curated
// list — keep a stored out-of-list value selectable so the select shows the
// real value instead of silently falling back to the first option.
export function timezoneOptionsWith(
  current: string,
  locale: AppLocale = "en",
): readonly TimezoneOptionGroup[] {
  const t = createTranslatorFor(locale, "adminOps");
  const options: readonly TimezoneOptionGroup[] = TIMEZONE_GROUP_SPECS.map((spec) => ({
    group: t(`timezones.groups.${spec.groupKey}`),
    zones: spec.zones.map((zone) => ({
      value: zone,
      label: t(`timezones.zones.${zone}`),
    })),
  }));
  const known = options.some((group) => group.zones.some((zone) => zone.value === current));
  if (known || current === "") return options;
  return [
    { group: t("timezones.groups.current"), zones: [{ value: current, label: current }] },
    ...options,
  ];
}
