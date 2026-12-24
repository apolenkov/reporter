"use client";
import type { AppSettings } from "@weeklyreport/shared";
import { Select } from "@weeklyreport/ui/components/ui/forms/controls";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@weeklyreport/ui/components/ui/sheet/tabs";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { type JSX, type RefObject, useRef, useState, useSyncExternalStore } from "react";

import { useTranslations } from "../../../../i18n/provider";
import { getScalarSearchParam } from "../../../../shared/lib/navigation/scalar-search-param";
import { ConfirmationDialog } from "../../../../shared/ui/dialogs/confirmation-dialog";
import { TabHeader } from "../../../../shared/ui/tabs/tab-header";
import { IdentitySubTab, NotificationsSubTab } from "../../../organization";
import { PeriodsSubTab } from "../../../period";
import { useInlineEditUnloadGuard } from "../../../report-sections/client";
import { RemindersSubTab } from "../reminders/reminders-tab/settings-reminders-sub-tab";

const SETTINGS_SECTION_VALUES = ["identity", "periods", "reminders", "notifications"] as const;
const NARROW_MEDIA_QUERY = "(width < 48rem)";

type SettingsSection = (typeof SETTINGS_SECTION_VALUES)[number];

function subscribeNarrow(change: () => void): () => void {
  if (typeof window.matchMedia !== "function") return () => undefined;
  const media = window.matchMedia(NARROW_MEDIA_QUERY);
  media.addEventListener("change", change);
  return () => {
    media.removeEventListener("change", change);
  };
}

function useNarrowScreen(): boolean {
  return useSyncExternalStore(
    subscribeNarrow,
    () => typeof window.matchMedia === "function" && window.matchMedia(NARROW_MEDIA_QUERY).matches,
    () => false,
  );
}

interface SettingsSelection {
  readonly section: SettingsSection;
  readonly source: string;
}

function isSettingsSection(value: string): value is SettingsSection {
  return (SETTINGS_SECTION_VALUES as readonly string[]).includes(value);
}

function sectionFromSearch(source: string): SettingsSection {
  const value = getScalarSearchParam(new URLSearchParams(source), "settingsTab");
  return value !== null && isSettingsSection(value) ? value : "identity";
}

interface SettingsTabProps {
  readonly settings: AppSettings;
}

interface SettingsNavigationProps {
  readonly activeSection: SettingsSection;
  readonly onActivate: (value: string) => void;
  readonly restoreFocusRef: RefObject<HTMLButtonElement | null>;
  readonly selectRef: RefObject<HTMLSelectElement | null>;
}

function SectionSelect({
  activeSection,
  onActivate,
  selectRef,
}: Omit<SettingsNavigationProps, "restoreFocusRef">) {
  const t = useTranslations("adminCore");
  return (
    <Select
      ref={selectRef}
      aria-label={t("settings.sectionAria")}
      className="md:hidden"
      value={activeSection}
      onChange={(event) => {
        onActivate(event.currentTarget.value);
      }}
    >
      {SETTINGS_SECTION_VALUES.map((section) => (
        <option key={section} value={section}>
          {t(`settings.sections.${section}`)}
        </option>
      ))}
    </Select>
  );
}

function SettingsNavigation(props: SettingsNavigationProps) {
  const { activeSection, restoreFocusRef } = props;
  const t = useTranslations("adminCore");
  return (
    <>
      <SectionSelect {...props} />
      <div className="hidden min-w-0 max-w-full overflow-x-auto md:block">
        <TabsList
          variant="line"
          className="min-w-max justify-start border-b border-[var(--color-border)]"
        >
          {SETTINGS_SECTION_VALUES.map((section) => (
            <TabsTrigger
              key={section}
              value={section}
              ref={section === activeSection ? restoreFocusRef : undefined}
            >
              {t(`settings.sections.${section}`)}
            </TabsTrigger>
          ))}
        </TabsList>
      </div>
    </>
  );
}

function useUrlSection() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const searchState = searchParams.toString();
  const [optimisticSelection, setOptimisticSelection] = useState<SettingsSelection>(() => ({
    section: sectionFromSearch(searchState),
    source: searchState,
  }));
  const urlSection = sectionFromSearch(searchState);
  if (optimisticSelection.source !== searchState) {
    setOptimisticSelection({ section: urlSection, source: searchState });
  }
  const activeSection =
    optimisticSelection.source === searchState ? optimisticSelection.section : urlSection;
  const showSection = (section: SettingsSection) => {
    setOptimisticSelection({ section, source: searchState });
  };
  const replaceAddress = (section: SettingsSection) => {
    const params = new URLSearchParams(searchState);
    params.set("settingsTab", section);
    router.replace(`${pathname}?${params.toString()}`, { scroll: false });
  };
  return { activeSection, showSection, replaceAddress };
}

function useSectionSwitch() {
  const { activeSection, showSection, replaceAddress } = useUrlSection();
  const [activeDirty, setActiveDirty] = useState(false);
  const unloadGuardDialog = useInlineEditUnloadGuard(activeDirty);
  const [pendingSection, setPendingSection] = useState<SettingsSection | null>(null);
  const commitSection = (section: SettingsSection) => {
    showSection(section);
    setPendingSection(null);
    setActiveDirty(false);
    replaceAddress(section);
  };
  const activateSection = (value: string) => {
    if (!isSettingsSection(value) || value === activeSection) return;
    if (activeDirty) {
      setPendingSection(value);
      return;
    }
    commitSection(value);
  };
  const closeDiscard = () => {
    setPendingSection(null);
  };
  const confirmDiscard = () => {
    if (pendingSection !== null) commitSection(pendingSection);
  };
  const discard = { pendingSection, closeDiscard, confirmDiscard };
  return { activeSection, activateSection, setActiveDirty, unloadGuardDialog, ...discard };
}

function SectionContents({
  settings,
  onDirtyChange,
}: SettingsTabProps & { readonly onDirtyChange: (dirty: boolean) => void }) {
  return (
    <>
      <TabsContent value="identity" className="pt-6">
        <IdentitySubTab onDirtyChange={onDirtyChange} />
      </TabsContent>
      <TabsContent value="periods" className="pt-6">
        <PeriodsSubTab serverSettings={settings} onDirtyChange={onDirtyChange} />
      </TabsContent>
      <TabsContent value="reminders" className="pt-6">
        <RemindersSubTab serverSettings={settings} onDirtyChange={onDirtyChange} />
      </TabsContent>
      <TabsContent value="notifications" className="pt-6">
        <NotificationsSubTab serverSettings={settings} onDirtyChange={onDirtyChange} />
      </TabsContent>
    </>
  );
}

function DiscardSectionDialog({
  open,
  restoreFocusRef,
  onClose,
  onConfirm,
}: {
  readonly open: boolean;
  readonly restoreFocusRef: RefObject<HTMLElement | null>;
  readonly onClose: () => void;
  readonly onConfirm: () => void;
}) {
  const tLead = useTranslations("leadRecords");
  return (
    <ConfirmationDialog
      open={open}
      restoreFocusRef={restoreFocusRef}
      onClose={onClose}
      onConfirm={onConfirm}
      title={tLead("shared.dialogs.discardTitle")}
      description={tLead("shared.dialogs.discardDescription")}
      confirmLabel={tLead("shared.dialogs.discardConfirm")}
      cancelLabel={tLead("shared.dialogs.keepEditing")}
      variant="destructive"
    />
  );
}

export function SettingsTab({ settings }: SettingsTabProps): JSX.Element {
  const t = useTranslations("adminCore");
  const sections = useSectionSwitch();
  const { activeSection, activateSection } = sections;
  const activeTabRef = useRef<HTMLButtonElement>(null);
  const selectRef = useRef<HTMLSelectElement>(null);
  const narrow = useNarrowScreen();

  return (
    <div className="space-y-6">
      <TabHeader title={t("settings.title")} description={t("settings.description")} />
      <Tabs value={activeSection} onValueChange={activateSection} className="w-full">
        <SettingsNavigation
          activeSection={activeSection}
          onActivate={activateSection}
          restoreFocusRef={activeTabRef}
          selectRef={selectRef}
        />
        <SectionContents settings={settings} onDirtyChange={sections.setActiveDirty} />
      </Tabs>
      <DiscardSectionDialog
        open={sections.pendingSection !== null}
        restoreFocusRef={narrow ? selectRef : activeTabRef}
        onClose={sections.closeDiscard}
        onConfirm={sections.confirmDiscard}
      />
      {sections.unloadGuardDialog}
    </div>
  );
}
