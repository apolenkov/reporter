import { Button } from "@weeklyreport/ui/components/ui/button";
import { Textarea } from "@weeklyreport/ui/components/ui/forms/controls";
import { Sheet, SheetContent, SheetTitle } from "@weeklyreport/ui/components/ui/sheet/sheet";
import { type JSX, useSyncExternalStore } from "react";

import { useTranslations } from "../../../../i18n/provider";
import type { ActiveRecordEditor } from "../overview-record-context/overview-record-context";

interface StepDetailsProps {
  readonly editor: ActiveRecordEditor;
  readonly close: () => void;
  readonly restoreFocus: () => void;
  readonly save: () => void;
  readonly error: string;
}

function StepNoteField({ editor, save }: Pick<StepDetailsProps, "editor" | "save">) {
  const t = useTranslations("leadOverview");
  const { store } = editor;
  const fields = useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot);
  return (
    <Textarea
      aria-label={t("rec.st")}
      value={fields.nextStepText}
      disabled={editor.pending}
      onChange={(event) => {
        store.setters.setNextStepText(event.target.value);
      }}
      onKeyDown={(event) => {
        if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
          event.preventDefault();
          event.stopPropagation();
          save();
        }
      }}
    />
  );
}

function StepDetailsButtons({
  editor,
  close,
  save,
}: Pick<StepDetailsProps, "editor" | "close" | "save">) {
  const tc = useTranslations("common");
  return (
    <div>
      <Button variant="ghost" onClick={close}>
        {tc("actions.back")}
      </Button>
      <Button disabled={editor.pending} onClick={save}>
        {tc("actions.save")}
      </Button>
    </div>
  );
}

export function OverviewStepDetails(props: StepDetailsProps): JSX.Element {
  const { editor, close, restoreFocus, error } = props;
  const t = useTranslations("leadOverview");
  return (
    <Sheet
      open
      onOpenChange={(open) => {
        if (!open) close();
      }}
    >
      <SheetContent
        aria-describedby={undefined}
        className="p-4"
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          restoreFocus();
        }}
      >
        <SheetTitle>{t("rec.nd")}</SheetTitle>
        <StepNoteField {...props} />
        {(error || editor.error) && <p role="alert">{error || editor.error}</p>}
        <StepDetailsButtons {...props} />
      </SheetContent>
    </Sheet>
  );
}
