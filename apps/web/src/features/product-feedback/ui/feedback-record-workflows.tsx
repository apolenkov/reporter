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

interface Workflows {
  readonly active: WorkflowKind | null;
  readonly close: () => void;
  readonly toggle: (kind: WorkflowKind) => (event: MouseEvent<HTMLButtonElement>) => void;
  readonly open: (kind: WorkflowKind) => (event: MouseEvent<HTMLButtonElement>) => void;
}

function useActiveWorkflow(): Workflows {
  const [active, setActive] = useState<WorkflowKind | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const show = (next: (current: WorkflowKind | null) => WorkflowKind | null) => {
    return (event: MouseEvent<HTMLButtonElement>) => {
      triggerRef.current = event.currentTarget;
      setActive(next);
    };
  };
  const close = () => {
    setActive(null);
    requestAnimationFrame(() => triggerRef.current?.focus());
  };
  return {
    active,
    close,
    toggle: (kind: WorkflowKind) => show((current) => (current === kind ? null : kind)),
    open: (kind: WorkflowKind) => show(() => kind),
  };
}

interface WorkflowPartProps extends WorkflowProps {
  readonly workflows: Workflows;
}

function EditButton({ item, workflows }: WorkflowPartProps) {
  const tc = useTranslations("common");
  return (
    <WorkflowToggleButton
      active={workflows.active === "edit"}
      controlsId={`feedback-edit-${item.id}`}
      onOpen={workflows.toggle("edit")}
    >
      {tc("actions.edit")}
    </WorkflowToggleButton>
  );
}

function ReplyButton({ item, workflows }: WorkflowPartProps) {
  const t = useTranslations("headFeedback");
  return (
    <WorkflowToggleButton
      active={workflows.active === "reply"}
      controlsId={`feedback-reply-${item.id}`}
      onOpen={workflows.toggle("reply")}
    >
      {t("workflows.reply")}
    </WorkflowToggleButton>
  );
}

function DismissButton({ item, workflows }: WorkflowPartProps) {
  const t = useTranslations("headFeedback");
  return (
    <WorkflowToggleButton
      active={workflows.active === "dismiss"}
      controlsId={`feedback-dismiss-${item.id}`}
      danger
      onOpen={workflows.open("dismiss")}
    >
      {t("workflows.dismiss")}
    </WorkflowToggleButton>
  );
}

function WorkflowButtons(props: WorkflowPartProps) {
  return (
    <>
      {props.onEdit ? <EditButton {...props} /> : null}
      {props.onReply ? <ReplyButton {...props} /> : null}
      {props.onDismiss ? <DismissButton {...props} /> : null}
    </>
  );
}

function TextWorkflowForm({ item, onEdit, onReply, workflows }: WorkflowPartProps) {
  const { active, close } = workflows;
  return (
    <>
      {active === "edit" && onEdit ? (
        <FeedbackEditForm key={item.id} item={item} onEdit={onEdit} onCancel={close} />
      ) : null}
      {active === "reply" && onReply ? (
        <FeedbackReplyForm item={item} onReply={onReply} onCancel={close} />
      ) : null}
    </>
  );
}

function DismissWorkflowForm({ item, onDismiss, workflows }: WorkflowPartProps) {
  if (workflows.active !== "dismiss" || !onDismiss) return null;
  return <FeedbackDismissForm item={item} onDismiss={onDismiss} onCancel={workflows.close} />;
}

export function FeedbackRecordWorkflows(props: WorkflowProps): JSX.Element {
  const workflows = useActiveWorkflow();
  return (
    <>
      <WorkflowButtons {...props} workflows={workflows} />
      <DeleteWorkflow
        active={workflows.active === "delete"}
        item={props.item}
        onDelete={props.onDelete}
        onOpen={workflows.open("delete")}
        onCancel={workflows.close}
      />
      <TextWorkflowForm {...props} workflows={workflows} />
      <DismissWorkflowForm {...props} workflows={workflows} />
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
