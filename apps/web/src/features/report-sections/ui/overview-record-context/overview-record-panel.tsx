import { safeText } from "@weeklyreport/shared";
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
import { moveUnavailableReason, PanelActions } from "../item-inline-editor/overview-record-actions";
import type { ActiveRecordEditor, PanelProps } from "./overview-record-context";
import { moveOnWeekShortcut } from "./overview-record-shortcut";
import {
  OverviewRecordSurface,
  PanelConfirm,
  type PanelConfirmKind,
} from "./overview-record-surface";
import { StageToggles } from "./overview-stages";
import { OverviewStepDetails } from "./overview-step-details";

function isSaveKey(event: KeyboardEvent): boolean {
  return (
    event.target instanceof HTMLTextAreaElement &&
    event.key === "Enter" &&
    !event.shiftKey &&
    !event.nativeEvent.isComposing
  );
}

export function OverviewRecordPanel({
  item,
  editor,
  owned,
  trigger,
  discussion,
  openDiscussion,
  occupied,
  published,
  moveReason,
}: PanelProps): JSX.Element {
  const t = useTranslations("leadOverview");
  const [stepDetails, setStepDetails] = useState(false);
  const stepDetailsOrigin = useRef<HTMLButtonElement>(null);
  const state = usePanelFields({ item, editor, owned, published, t });
  const { dirty, confirm, cancel, invalid, save } = state;
  return (
    <OverviewRecordSurface
      trigger={trigger}
      dirty={dirty || editor.pending}
      nested={discussion || !!confirm || stepDetails || editor.detailsOpen === true}
      close={editor.leave ?? editor.close}
      cancel={cancel}
    >
      <div
        role="presentation"
        inert={stepDetails || editor.detailsOpen === true}
        className="grid min-w-0 gap-3 text-sm"
        onKeyDown={(event) => {
          if (isSaveKey(event)) {
            event.preventDefault();
            save();
            return;
          }
          const reason = moveUnavailableReason(moveReason, dirty, editor.move != null, t);
          const move = () => editor.move?.();
          moveOnWeekShortcut(event, { source: item.source, reason, move }, t);
        }}
      >
        <PanelFields {...state} {...{ item, editor, owned, occupied }} />
        {(invalid || editor.error) && <p role="alert">{invalid || editor.error}</p>}
        <PanelActions
          {...state}
          {...{ item, editor, openDiscussion, moveReason }}
          details={
            state.step
              ? (origin) => {
                  stepDetailsOrigin.current = origin;
                  setStepDetails(true);
                }
              : editor.details
          }
        />
      </div>
      {stepDetails && (
        <OverviewStepDetails
          editor={editor}
          close={() => {
            setStepDetails(false);
          }}
          restoreFocus={() => stepDetailsOrigin.current?.focus()}
          save={save}
          error={invalid}
        />
      )}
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

function usePanelFields({
  item,
  editor,
  owned,
  published,
  t,
}: {
  readonly item: PanelProps["item"];
  readonly editor: ActiveRecordEditor;
  readonly owned: readonly string[];
  readonly published: boolean;
  readonly t: AppTranslator<"leadOverview">;
}) {
  const { store } = editor;
  const value = useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot);
  const dirty = store.isDirty(value);
  const step = item.editTarget?.focusNextStep === true;
  const [confirm, setConfirm] = useState<PanelConfirmKind>(null);
  const [invalid, setInvalid] = useState("");
  const field = useRef<HTMLTextAreaElement>(null);
  const cancel = () => {
    if (dirty) setConfirm("discard");
    else editor.close();
  };
  const save = () => {
    const error = validationError(value, step, owned, t);
    setInvalid(error);
    if (!error && !editor.pending) editor.save();
  };
  const deletion = deletionReason({
    published,
    editorPublished: editor.published,
    step,
    canRemove: editor.remove != null,
    t,
  });
  const askDelete = () => {
    setConfirm("delete");
  };
  return {
    store,
    value,
    dirty,
    step,
    confirm,
    setConfirm,
    invalid,
    setInvalid,
    field,
    cancel,
    save,
    deletion,
    askDelete,
  };
}

function validationError(
  value: ReturnType<ActiveRecordEditor["store"]["getSnapshot"]>,
  step: boolean,
  owned: readonly string[],
  t: AppTranslator<"leadOverview">,
) {
  const text = step ? value.nextStepText : value.text;
  if (!text.trim()) return t("rec.te");
  const parsed = safeText().safeParse(text);
  if (!parsed.success) {
    return parsed.error.issues[0]?.message ?? t("rec.ct");
  }
  if (!step && value.nextStepText.trim() && !safeText().safeParse(value.nextStepText).success) {
    return t("rec.cn");
  }
  if (
    !step &&
    value.parent.kind === "product" &&
    (value.stageNames.length === 0 || value.stageNames.some((name) => !owned.includes(name)))
  ) {
    return t("rec.cs");
  }
  return "";
}

function PanelFields({
  item,
  editor,
  owned,
  occupied,
  step,
  field,
  store,
  value,
  setInvalid,
}: Pick<PanelProps, "item" | "editor" | "owned" | "occupied"> & {
  step: boolean;
  field: RefObject<HTMLTextAreaElement | null>;
  store: ActiveRecordEditor["store"];
  value: ReturnType<ActiveRecordEditor["store"]["getSnapshot"]>;
  setInvalid: (message: string) => void;
}) {
  const t = useTranslations("leadOverview");
  const noteId = useId();
  return (
    <>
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
      {!step && (owned.length > 1 || value.stageNames.some((name) => !owned.includes(name))) && (
        <fieldset disabled={editor.pending}>
          <legend>{t("sh.st")}</legend>
          <StageToggles
            owned={owned}
            selected={value.stageNames}
            onChange={store.setters.setStageNames}
          />
        </fieldset>
      )}
      {item.source === "current" && (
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
            <p id={noteId} className="mt-1 text-compact text-[var(--color-muted-foreground)]">
              {t("rec.nw")}
            </p>
          )}
        </>
      )}
    </>
  );
}
