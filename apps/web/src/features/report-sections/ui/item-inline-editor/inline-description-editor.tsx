import { Textarea } from "@weeklyreport/ui/components/ui/forms/controls";
import { type JSX, useLayoutEffect, useRef, useState } from "react";

import { useTranslations } from "../../../../i18n/provider";
import type { StatusOverviewItem } from "../../model/status-overview-next-step/status-overview";
import { useBlockHeldPastes } from "../overview-record-context/held-pastes";
import type { ActionProps } from "../status-overview-inline-item-editor/status-overview-item-actions";
import { usePressAwareFinish } from "../week-page/press-aware-finish";
import { useFocusAtEnd } from "./overview-entry-line";

interface InlineDescriptionEditorProps {
  readonly item: StatusOverviewItem;
  readonly onCommit: ActionProps["onEditItemText"];
  readonly onFinish: (restore: boolean) => void;
}

type InlineEditorKeyAction = "none" | "escape" | "commit";

function inlineEditorKeyAction(
  event: React.KeyboardEvent<HTMLTextAreaElement>,
): InlineEditorKeyAction {
  if (event.key === "Escape") return "escape";
  if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) return "commit";
  return "none";
}

// Grow with the text, and with the window when its width rewraps the text,
// so a long description is never clipped; CSS caps the height and scrolls.
function useInlineEditorFields(item: StatusOverviewItem) {
  const [text, setText] = useState(item.text);
  const field = useRef<HTMLTextAreaElement>(null);
  useFocusAtEnd(field);
  const skipBlurCommit = useRef(false);
  const finishAfterPress = usePressAwareFinish();
  useLayoutEffect(() => {
    const node = field.current;
    if (!node) return;
    const fit = () => {
      node.style.height = "auto";
      node.style.height = `${node.scrollHeight + node.offsetHeight - node.clientHeight}px`;
    };
    fit();
    window.addEventListener("resize", fit);
    return () => {
      window.removeEventListener("resize", fit);
    };
  }, [field, text]);
  const markSkipBlur = () => {
    skipBlurCommit.current = true;
  };
  const consumeSkipBlur = () => {
    if (!skipBlurCommit.current) return false;
    skipBlurCommit.current = false;
    return true;
  };
  return { text, setText, field, markSkipBlur, consumeSkipBlur, finishAfterPress };
}

function useInlineEditorState(props: InlineDescriptionEditorProps) {
  const { item, onCommit, onFinish } = props;
  const t = useTranslations("leadOverview");
  const fields = useInlineEditorFields(item);
  const save = () => {
    if (fields.text.trim() && fields.text !== item.text) onCommit?.(item, fields.text);
  };
  const finish = (restore: boolean) => {
    save();
    onFinish(restore);
  };
  const onBlur = () => {
    if (fields.consumeSkipBlur()) return;
    save();
    fields.finishAfterPress(() => {
      onFinish(false);
    });
  };
  const onKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    const action = inlineEditorKeyAction(event);
    if (action === "none") return;
    event.preventDefault();
    fields.markSkipBlur();
    if (action === "escape") onFinish(true);
    else finish(true);
  };
  return { ...fields, t, onBlur, onKeyDown };
}

export function InlineDescriptionEditor(props: InlineDescriptionEditorProps): JSX.Element {
  useBlockHeldPastes();
  const { field, t, text, setText, onBlur, onKeyDown } = useInlineEditorState(props);
  return (
    <>
      <Textarea
        ref={field}
        aria-label={t("mt.eit")}
        data-overview-inline-editor=""
        value={text}
        rows={2}
        className="min-h-11 min-w-0 flex-1 resize-none overflow-y-auto text-left [max-height:50dvh]"
        onChange={(event) => {
          setText(event.target.value);
        }}
        onBlur={onBlur}
        onKeyDown={onKeyDown}
      />
      {/* Ends the editor's line so the record's other controls wrap below it. */}
      <span aria-hidden="true" className="basis-full" />
    </>
  );
}
