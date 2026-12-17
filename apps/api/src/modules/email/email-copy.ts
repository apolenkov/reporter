import type { AppLocale } from "@weeklyreport/shared";

// Letters go out in Russian by default; EMAIL_LOCALE selects ru or en.
export type EmailLocale = AppLocale;

interface DeadlineCopyProps {
  readonly leadName: string;
  readonly reportPeriod: string;
  readonly deadline: string;
}

interface EscalationCopyProps {
  readonly headName: string;
  readonly reportPeriod: string;
  readonly cycleDate: string;
  readonly count: number;
}

interface EmailCopy {
  readonly footer: (fullName: string) => string;
  readonly deadline: {
    readonly title: string;
    readonly greeting: (leadName: string) => string;
    readonly heading: (leadName: string) => string;
    readonly body: (props: DeadlineCopyProps) => string;
    readonly button: string;
    readonly link: string;
    readonly subject: (reportPeriod: string) => string;
  };
  readonly escalation: {
    readonly title: (props: EscalationCopyProps) => string;
    readonly heading: (cycleDate: string) => string;
    readonly greeting: (headName: string) => string;
    readonly body: (props: EscalationCopyProps) => string;
    readonly item: (deadlineIso: string) => string;
    readonly subject: (props: EscalationCopyProps) => string;
  };
}

const RU_SECTIONS_OTHER = "несданных разделов";
const RU_SECTIONS_FEW = "несданных раздела";
const RU_SECTIONS: Readonly<Record<Intl.LDMLPluralRule, string>> = {
  zero: RU_SECTIONS_OTHER,
  one: "несданный раздел",
  two: RU_SECTIONS_FEW,
  few: RU_SECTIONS_FEW,
  many: RU_SECTIONS_OTHER,
  other: RU_SECTIONS_OTHER,
};

const ruSections = (count: number): string =>
  `${count} ${RU_SECTIONS[new Intl.PluralRules("ru").select(count)]}`;

const ru: EmailCopy = {
  footer: (fullName) => `еженедельная отчётность ${fullName}`,
  deadline: {
    title: "Напоминание о сроке сдачи раздела еженедельного отчёта",
    greeting: (leadName) => `Здравствуйте, ${leadName}!`,
    heading: (leadName) => `${leadName}, заполните свой раздел отчёта`,
    body: ({ reportPeriod, deadline }) =>
      `Напоминаем: ваш раздел еженедельного отчёта за ${reportPeriod} нужно сдать до ${deadline}.`,
    button: "Открыть мой раздел",
    link: "Открыть раздел",
    subject: (reportPeriod) => `Напоминание: срок сдачи раздела отчёта за ${reportPeriod}`,
  },
  escalation: {
    title: ({ count, cycleDate }) => `${ruSections(count)} на ${cycleDate}`,
    heading: (cycleDate) => `Несданные разделы на ${cycleDate}`,
    greeting: (headName) => `Здравствуйте, ${headName}!`,
    body: ({ count, reportPeriod }) =>
      count === 1
        ? `Этот лид ещё не сдал свой раздел еженедельного отчёта за ${reportPeriod}:`
        : `Эти лиды ещё не сдали свои разделы еженедельного отчёта за ${reportPeriod}:`,
    item: (deadlineIso) => `срок ${deadlineIso}`,
    subject: ({ count, cycleDate }) => `Нужно ваше внимание: ${ruSections(count)} (${cycleDate})`,
  },
};

const en: EmailCopy = {
  footer: (fullName) => `Weekly status reporting for ${fullName}`,
  deadline: {
    title: "Weekly status report section deadline reminder",
    greeting: (leadName) => `Hi ${leadName},`,
    heading: (leadName) => `Hi ${leadName}, please complete your report section`,
    body: ({ reportPeriod, deadline }) =>
      `This is a reminder that your section of the ${reportPeriod} weekly status report is due by ${deadline}.`,
    button: "Open my section",
    link: "Open your section",
    subject: (reportPeriod) => `Reminder: ${reportPeriod} report section deadline`,
  },
  escalation: {
    title: ({ count, cycleDate }) => `${count} late report section(s) on ${cycleDate}`,
    heading: (cycleDate) => `Late draft sections — ${cycleDate}`,
    greeting: (headName) => `Hello ${headName},`,
    body: ({ count, reportPeriod }) =>
      count === 1
        ? `The following lead has not submitted their section of the ${reportPeriod} weekly report:`
        : `The following leads have not submitted their section of the ${reportPeriod} weekly report:`,
    item: (deadlineIso) => `deadline ${deadlineIso}`,
    subject: ({ count, cycleDate }) =>
      `Action required: ${count} late report section${count === 1 ? "" : "s"} (${cycleDate})`,
  },
};

export const EMAIL_COPY: Readonly<Record<EmailLocale, EmailCopy>> = { ru, en };
