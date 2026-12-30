import { Textarea } from "@weeklyreport/ui/components/ui/forms/controls";
import { GrowingTextarea } from "@weeklyreport/ui/components/ui/growing-textarea";
import {
  type JSX,
  type KeyboardEvent,
  type RefObject,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";

import { type AppTranslator, useTranslations } from "../../../../i18n/provider";
import {
  moveUnavailableReason,
  PanelActions,
  RecordTools as Tools,
} from "../item-inline-editor/overview-record-actions";
import {
  type ActiveRecordEditor,
  NextStepTaken,
  type PanelProps,
  RecordHeaderActions,
} from "../overview-record-context/overview-record-context";
import { moveOnWeekShortcut } from "../overview-record-context/overview-record-shortcut";
import { StageToggles } from "../overview-record-context/overview-stages";
import { PanelConfirm, type PanelConfirmKind } from "./overview-record-confirm";
import { OverviewRecordSurface } from "./overview-record-surface";
import { type RecordFields, validationError } from "./overview-record-validation";

function isSaveKey(event: KeyboardEvent): boolean {
  return (
    event.target instanceof HTMLTextAreaElement &&
    event.key === "Enter" &&
    !event.shiftKey &&
    !event.nativeEvent.isComposing
  );
}

interface PanelFormProps {
  readonly panel: PanelProps;
  readonly state: ReturnType<typeof usePanelFields>;
}

function handlePanelKey(
  event: KeyboardEvent,
  { item, editor, moveReason }: PanelProps,
  { dirty, save, t }: { dirty: boolean; save: () => void; t: AppTranslator<"leadOverview"> },
): void {
  if (isSaveKey(event)) {
    event.preventDefault();
    save();
    return;
  }
  const reason = moveUnavailableReason(t, { moveReason, dirty, canMove: editor.move != null });
  const move = () => editor.move?.();
  moveOnWeekShortcut(event, { source: item.source, reason, move }, t);
}

function PanelFormActions({ panel, state }: PanelFormProps) {
  const { item, editor, openDiscussion, moveReason } = panel;
  return <PanelActions {...state} {...{ item, editor, openDiscussion, moveReason }} />;
}

function RecordTools({ panel, state }: PanelFormProps) {
  const { item, editor, openDiscussion, moveReason } = panel;
  const { deletion, askDelete, dirty } = state;
  return (
    <div className="ms-auto flex flex-wrap items-center justify-end gap-2 max-md:block md:[&_button]:size-11">
      <Tools {...{ item, editor, openDiscussion, moveReason, deletion, askDelete, dirty }} />
    </div>
  );
}

function PanelForm({ panel, state }: PanelFormProps) {
  const t = useTranslations("leadOverview");
  const { item, editor, owned, occupied } = panel;
  const { dirty, invalid, save } = state;
  return (
    <div
      role="presentation"
      className="grid min-w-0 gap-4 text-sm"
      onKeyDown={(event) => {
        if (!editor.detailsOpen) handlePanelKey(event, panel, { dirty, save, t });
      }}
    >
      {!editor.detailsOpen && <PanelFields {...state} {...{ item, editor, owned, occupied }} />}
      {editor.detailsOpen && (
        <NextStepTaken.Provider value={occupied}>
          <RecordHeaderActions.Provider value={<RecordTools panel={panel} state={state} />}>
            {editor.fields}
          </RecordHeaderActions.Provider>
        </NextStepTaken.Provider>
      )}
      {(invalid || editor.error) && <p role="alert">{invalid || editor.error}</p>}
      {!editor.detailsOpen && <PanelFormActions panel={panel} state={state} />}
    </div>
  );
}

export function OverviewRecordPanel(props: PanelProps): JSX.Element {
  const { item, editor, owned, trigger, discussion, published } = props;
  const t = useTranslations("leadOverview");
  const state = usePanelFields({ item, editor, owned, published, t });
  const { dirty, confirm, cancel } = state;
  return (
    <OverviewRecordSurface
      trigger={trigger}
      wide={!!editor.detailsOpen || state.step}
      dirty={dirty || editor.pending || !!editor.detailsOpen}
      nested={discussion || !!confirm}
      close={editor.leave ?? editor.close}
      cancel={editor.detailsOpen ? (editor.collapse ?? cancel) : cancel}
    >
      <PanelForm panel={props} state={state} />
      <PanelConfirm {...state} item={item} editor={editor} />
    </OverviewRecordSurface>
  );
}

function deletionReason({
  published,
  editorPublished,
  step,
  canRemove,
  t,
}: {
  readonly published: boolean;
  readonly editorPublished: boolean | undefined;
  readonly step: boolean;
  readonly canRemove: boolean;
  readonly t: AppTranslator<"leadOverview">;
}): string | undefined {
  if ((published || editorPublished) && !step) return t("rec.dp");
  if (!canRemove) return t("rec.cd");
  return undefined;
}

interface PanelCommandContext {
  readonly editor: ActiveRecordEditor;
  readonly value: RecordFields;
  readonly step: boolean;
  readonly owned: readonly string[];
  readonly t: AppTranslator<"leadOverview">;
  readonly dirty: boolean;
  readonly setConfirm: (kind: PanelConfirmKind) => void;
  readonly setInvalid: (message: string) => void;
}

interface PanelCommands {
  readonly cancel: () => void;
  readonly save: () => void;
  readonly askDelete: () => void;
}

function panelCommands(context: PanelCommandContext): PanelCommands {
  const { editor, value, step, owned, t, dirty, setConfirm, setInvalid } = context;
  const cancel = () => {
    if (dirty) setConfirm("discard");
    else editor.close();
  };
  const save = () => {
    const error = validationError(value, { step, owned, isUnstaged: editor.isUnstaged }, t);
    setInvalid(error);
    if (!error && !editor.pending) editor.save();
  };
  const askDelete = () => {
    setConfirm("delete");
  };
  return { cancel, save, askDelete };
}

interface PanelFieldsSource {
  readonly item: PanelProps["item"];
  readonly editor: ActiveRecordEditor;
  readonly owned: readonly string[];
  readonly published: boolean;
  readonly t: AppTranslator<"leadOverview">;
}

function usePanelFields({ item, editor, owned, published, t }: PanelFieldsSource) {
  const { store } = editor;
  const value = useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot);
  const dirty = store.isDirty(value);
  const step = item.editTarget?.focusNextStep === true;
  const [confirm, setConfirm] = useState<PanelConfirmKind>(null);
  const [invalid, setInvalid] = useState("");
  const field = useRef<HTMLTextAreaElement>(null);
  const context = { editor, value, step, owned, t, dirty, setConfirm, setInvalid };
  const commands = panelCommands(context);
  const deletion = deletionReason({
    published,
    editorPublished: editor.published,
    step,
    canRemove: editor.remove != null,
    t,
  });
  const fields = { store, value, dirty, step, confirm, setConfirm, invalid, setInvalid, field };
  return { ...fields, ...commands, deletion };
}

type PanelFieldsProps = Pick<PanelProps, "item" | "editor" | "owned" | "occupied"> & {
  step: boolean;
  field: RefObject<HTMLTextAreaElement | null>;
  store: ActiveRecordEditor["store"];
  value: RecordFields;
  setInvalid: (message: string) => void;
};

function PrimaryTextField({
  step,
  field,
  store,
  value,
  setInvalid,
}: Readonly<Pick<PanelFieldsProps, "step" | "field" | "store" | "value" | "setInvalid">>) {
  const t = useTranslations("leadOverview");
  return (
    <Textarea
      ref={field}
      rows={3}
      aria-label={step ? t("rec.st") : t("rec.rt")}
      value={step ? value.nextStepText : value.text}
      onChange={(event) => {
        setInvalid("");
        (step ? store.setters.setNextStepText : store.setters.setText)(event.target.value);
      }}
    />
  );
}

function RecordStageField({
  editor,
  owned,
  store,
  value,
}: Readonly<Pick<PanelFieldsProps, "editor" | "owned" | "store" | "value">>) {
  const t = useTranslations("leadOverview");
  return (
    <fieldset disabled={editor.pending}>
      <legend>{t("sh.st")}</legend>
      <StageToggles
        owned={owned}
        selected={value.stageNames}
        onChange={store.setters.setStageNames}
      />
    </fieldset>
  );
}

function NextStepArea({
  occupied,
  store,
  value,
}: Readonly<Pick<PanelFieldsProps, "occupied" | "store" | "value">>) {
  const t = useTranslations("leadOverview");
  const noteId = useId();
  return (
    <>
      <label>
        {t("sh.ns")}
        <GrowingTextarea
          className="block rounded-md border px-2 py-1"
          readOnly={occupied}
          aria-describedby={occupied ? noteId : undefined}
          value={value.nextStepText}
          onChange={(event) => {
            store.setters.setNextStepText(event.target.value);
          }}
        />
      </label>
      {occupied && (
        <p id={noteId} className="mt-2 text-compact text-[var(--color-muted-foreground)]">
          {t("rec.nw")}
        </p>
      )}
    </>
  );
}

function PanelFields(props: PanelFieldsProps) {
  const { item, owned, step, value } = props;
  const choosesStages =
    !step &&
    (owned.length > 1 ||
      (owned.length === 1 && value.stageNames.length === 0) ||
      value.stageNames.some((name) => !owned.includes(name)));
  return (
    <>
      <PrimaryTextField {...props} />
      {choosesStages && <RecordStageField {...props} />}
      {item.source === "current" && <NextStepArea {...props} />}
    </>
  );
}
