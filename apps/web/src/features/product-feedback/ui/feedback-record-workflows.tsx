"use client";

import { Button } from "@weeklyreport/ui/components/ui/button";
import { type JSX, type MouseEvent, type ReactNode, useRef, useState } from "react";

import { useTranslations } from "../../../i18n/provider";
import type { FeedbackCardItem } from "./feedback-record-card";
import {
  FeedbackDeleteForm,
  FeedbackDismissForm,
  FeedbackEditForm,
  FeedbackReplyForm,
} from "./feedback-record-workflow-forms";

type WorkflowKind = "edit" | "reply" | "dismiss" | "delete";

interface WorkflowProps {
  readonly item: FeedbackCardItem;
  readonly onEdit?: ((id: string, comment: string) => Promise<void>) | undefined;
  readonly onReply?: ((id: string, content: string) => Promise<void>) | undefined;
  readonly onDismiss?: ((id: string, reason: string) => Promise<void>) | undefined;
  readonly onDelete?: ((id: string) => Promise<void>) | undefined;
}

export function FeedbackRecordWorkflows({
  item,
  onEdit,
  onReply,
  onDismiss,
  onDelete,
}: WorkflowProps): JSX.Element {
  const t = useTranslations("headFeedback");
  const tc = useTranslations("common");
  const [active, setActive] = useState<WorkflowKind | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const open = (kind: WorkflowKind, toggle: boolean, event: MouseEvent<HTMLButtonElement>) => {
    triggerRef.current = event.currentTarget;
    setActive((current) => (toggle && current === kind ? null : kind));
  };
  const close = () => {
    setActive(null);
    requestAnimationFrame(() => triggerRef.current?.focus());
  };
  return (
    <>
      {onEdit ? (
        <WorkflowToggleButton
          active={active === "edit"}
          controlsId={`feedback-edit-${item.id}`}
          onOpen={(event) => {
            open("edit", true, event);
          }}
        >
          {tc("actions.edit")}
        </WorkflowToggleButton>
      ) : null}
      {onReply ? (
        <WorkflowToggleButton
          active={active === "reply"}
          controlsId={`feedback-reply-${item.id}`}
          onOpen={(event) => {
            open("reply", true, event);
          }}
        >
          {t("workflows.reply")}
        </WorkflowToggleButton>
      ) : null}
      {onDismiss ? (
        <WorkflowToggleButton
          active={active === "dismiss"}
          controlsId={`feedback-dismiss-${item.id}`}
          danger
          onOpen={(event) => {
            open("dismiss", false, event);
          }}
        >
          {t("workflows.dismiss")}
        </WorkflowToggleButton>
      ) : null}
      <DeleteWorkflow
        active={active === "delete"}
        item={item}
        onDelete={onDelete}
        onOpen={(event) => {
          open("delete", false, event);
        }}
        onCancel={close}
      />
      {active === "edit" && onEdit ? (
        <FeedbackEditForm key={item.id} item={item} onEdit={onEdit} onCancel={close} />
      ) : null}
      {active === "reply" && onReply ? (
        <FeedbackReplyForm item={item} onReply={onReply} onCancel={close} />
      ) : null}
      {active === "dismiss" && onDismiss ? (
        <FeedbackDismissForm item={item} onDismiss={onDismiss} onCancel={close} />
      ) : null}
    </>
  );
}

function WorkflowToggleButton({
  active,
  controlsId,
  danger = false,
  onOpen,
  children,
}: {
  readonly active: boolean;
  readonly controlsId: string;
  readonly danger?: boolean | undefined;
  readonly onOpen: (event: MouseEvent<HTMLButtonElement>) => void;
  readonly children: ReactNode;
}) {
  return (
    <Button
      variant={danger ? "destructive-outline" : "outline"}
      size="touch"
      onClick={onOpen}
      type="button"
      aria-expanded={active}
      aria-controls={controlsId}
    >
      {children}
    </Button>
  );
}

function DeleteWorkflow({
  active,
  item,
  onDelete,
  onOpen,
  onCancel,
}: {
  readonly active: boolean;
  readonly item: FeedbackCardItem;
  readonly onDelete?: ((id: string) => Promise<void>) | undefined;
  readonly onOpen: (event: MouseEvent<HTMLButtonElement>) => void;
  readonly onCancel: () => void;
}) {
  const tc = useTranslations("common");
  if (!onDelete) return null;
  return (
    <>
      <Button
        variant="destructive-outline"
        size="touch"
        onClick={onOpen}
        type="button"
        aria-expanded={active}
      >
        {tc("actions.delete")}
      </Button>
      {active ? <FeedbackDeleteForm item={item} onDelete={onDelete} onCancel={onCancel} /> : null}
    </>
  );
}
