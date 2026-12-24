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
  readonly count: number;
}

interface ReturnedSectionCopyProps {
  readonly reviewerName: string;
  readonly reportPeriod: string;
}

interface EmailCopy {
  readonly footer: (fullName: string) => string;
  readonly returnedSection: {
    readonly title: (reportPeriod: string) => string;
    readonly heading: (reportPeriod: string) => string;
    readonly greeting: (leadName: string) => string;
    readonly body: (props: ReturnedSectionCopyProps) => string;
    readonly reasonLabel: string;
    readonly button: string;
    readonly link: string;
    readonly subject: (reportPeriod: string) => string;
  };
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
    readonly heading: (reportPeriod: string) => string;
    readonly greeting: (headName: string) => string;
    readonly body: (props: EscalationCopyProps) => string;
    readonly item: (deadline: string) => string;
    readonly button: string;
    readonly subject: (props: EscalationCopyProps) => string;
  };
}

const RU_SECTIONS_OTHER = "неотправленных разделов";
const RU_SECTIONS_FEW = "неотправленных раздела";
const RU_SECTIONS: Readonly<Record<Intl.LDMLPluralRule, string>> = {
  zero: RU_SECTIONS_OTHER,
  one: "неотправленный раздел",
  two: RU_SECTIONS_FEW,
  few: RU_SECTIONS_FEW,
  many: RU_SECTIONS_OTHER,
  other: RU_SECTIONS_OTHER,
};

const ruSections = (count: number): string =>
  `${count} ${RU_SECTIONS[new Intl.PluralRules("ru").select(count)]}`;

const ru: EmailCopy = {
  footer: (fullName) => `еженедельная отчётность ${fullName}`,
  returnedSection: {
    title: (reportPeriod) => `Раздел отчёта за ${reportPeriod} вернули на доработку`,
    heading: (reportPeriod) => `Раздел отчёта за ${reportPeriod} вернули на доработку`,
    greeting: (leadName) => `Здравствуйте, ${leadName}!`,
    body: ({ reviewerName, reportPeriod }) =>
      `Ваш раздел отчёта за ${reportPeriod} вернули на доработку. Кто вернул: ${reviewerName}.`,
    reasonLabel: "Причина возврата",
    button: "Открыть отчёт",
    link: "Открыть отчёт",
    subject: (reportPeriod) => `Раздел отчёта за ${reportPeriod} вернули на доработку`,
  },
  deadline: {
    title: "Напоминание о сроке отправки раздела еженедельного отчёта",
    greeting: (leadName) => `Здравствуйте, ${leadName}!`,
    heading: (leadName) => `${leadName}, заполните свой раздел отчёта`,
    body: ({ reportPeriod, deadline }) =>
      `Напоминаем: ваш раздел еженедельного отчёта за ${reportPeriod} нужно отправить до ${deadline}.`,
    button: "Открыть мой раздел",
    link: "Открыть раздел",
    subject: (reportPeriod) => `Напоминание: срок отправки раздела отчёта за ${reportPeriod}`,
  },
  escalation: {
    title: ({ count, reportPeriod }) => `${ruSections(count)} отчёта за ${reportPeriod}`,
    heading: (reportPeriod) => `Неотправленные разделы отчёта за ${reportPeriod}`,
    greeting: (headName) => `Здравствуйте, ${headName}!`,
    body: ({ count, reportPeriod }) =>
      count === 1
        ? `Этот лид ещё не отправил свой раздел еженедельного отчёта за ${reportPeriod}:`
        : `Эти лиды ещё не отправили свои разделы еженедельного отчёта за ${reportPeriod}:`,
    item: (deadline) => `срок ${deadline}`,
    button: "Открыть очередь",
    subject: ({ count, reportPeriod }) =>
      `Нужно ваше внимание: ${ruSections(count)} отчёта за ${reportPeriod}`,
  },
};

const en: EmailCopy = {
  footer: (fullName) => `Weekly status reporting for ${fullName}`,
  returnedSection: {
    title: (reportPeriod) => `${reportPeriod} report section returned for changes`,
    heading: (reportPeriod) => `Your ${reportPeriod} report section needs changes`,
    greeting: (leadName) => `Hi ${leadName},`,
    body: ({ reviewerName, reportPeriod }) =>
      `Your section of the ${reportPeriod} weekly report was returned for changes. Returned by: ${reviewerName}.`,
    reasonLabel: "Reason for return",
    button: "Open report",
    link: "Open report",
    subject: (reportPeriod) => `${reportPeriod} report section returned for changes`,
  },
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
    title: ({ count, reportPeriod }) => `${count} late section(s) of the ${reportPeriod} report`,
    heading: (reportPeriod) => `Late draft sections of the ${reportPeriod} report`,
    greeting: (headName) => `Hello ${headName},`,
    body: ({ count, reportPeriod }) =>
      count === 1
        ? `The following lead has not submitted their section of the ${reportPeriod} weekly report:`
        : `The following leads have not submitted their section of the ${reportPeriod} weekly report:`,
    item: (deadline) => `deadline ${deadline}`,
    button: "Open the queue",
    subject: ({ count, reportPeriod }) =>
      `Action required: ${count} late section${count === 1 ? "" : "s"} of the ${reportPeriod} report`,
  },
};

export const EMAIL_COPY: Readonly<Record<EmailLocale, EmailCopy>> = { ru, en };
