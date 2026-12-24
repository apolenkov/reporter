import type { Dispatch, SetStateAction } from "react";
import { type RefObject, useRef, useState } from "react";

interface UseRiskEditFieldsArgs {
  readonly initialText?: string | undefined;
  readonly initialImpact?: string | undefined;
  readonly initialMitigation?: string | undefined;
}

interface RiskEditProseErrors {
  text?: string | undefined;
  impact?: string | undefined;
  mitigation?: string | undefined;
}

interface ProseFieldRefs {
  readonly text: RefObject<HTMLTextAreaElement | null>;
  readonly impact: RefObject<HTMLTextAreaElement | null>;
  readonly mitigation: RefObject<HTMLTextAreaElement | null>;
}

// Returns true if a prose field took focus (else the caller tries stages).
// Order mirrors the visual field order, so the first invalid one wins.
function focusFirstInvalidProseField(
  fieldErrors: RiskEditProseErrors,
  refs: ProseFieldRefs,
): boolean {
  const firstInvalid = (["text", "impact", "mitigation"] as const).find(
    (field) => fieldErrors[field],
  );
  if (!firstInvalid) return false;
  refs[firstInvalid].current?.focus();
  return true;
}

export interface RiskEditFields {
  readonly text: string;
  readonly onTextChange: (v: string) => void;
  readonly textError: string | undefined;
  readonly textRef: RefObject<HTMLTextAreaElement | null>;
  readonly impact: string;
  readonly onImpactChange: (v: string) => void;
  readonly impactError: string | undefined;
  readonly impactRef: RefObject<HTMLTextAreaElement | null>;
  readonly mitigation: string;
  readonly onMitigationChange: (v: string) => void;
  readonly mitigationError: string | undefined;
  readonly mitigationRef: RefObject<HTMLTextAreaElement | null>;
  readonly setFieldErrors: Dispatch<SetStateAction<RiskEditProseErrors>>;
  readonly focusFirstInvalid: (fieldErrors: RiskEditProseErrors) => boolean;
}

function useProseErrors() {
  const [errors, setErrors] = useState<RiskEditProseErrors>({});

  // Typing in a field clears only that field's error.
  const changing =
    (field: keyof RiskEditProseErrors, setValue: (v: string) => void) => (v: string) => {
      setValue(v);
      setErrors((prev) => ({ ...prev, [field]: undefined }));
    };

  return { errors, setErrors, changing };
}

function useProseFieldRefs(): ProseFieldRefs {
  const text = useRef<HTMLTextAreaElement>(null);
  const impact = useRef<HTMLTextAreaElement>(null);
  const mitigation = useRef<HTMLTextAreaElement>(null);
  return { text, impact, mitigation };
}

export function useRiskEditFields(args: UseRiskEditFieldsArgs): RiskEditFields {
  const [text, setText] = useState(args.initialText ?? "");
  const [impact, setImpact] = useState(args.initialImpact ?? "");
  const [mitigation, setMitigation] = useState(args.initialMitigation ?? "");
  const { errors, setErrors, changing } = useProseErrors();
  // a11y: focus first invalid prose field after a failed save.
  const { text: textRef, impact: impactRef, mitigation: mitigationRef } = useProseFieldRefs();

  return {
    text,
    onTextChange: changing("text", setText),
    textError: errors.text,
    textRef,
    impact,
    onImpactChange: changing("impact", setImpact),
    impactError: errors.impact,
    impactRef,
    mitigation,
    onMitigationChange: changing("mitigation", setMitigation),
    mitigationError: errors.mitigation,
    mitigationRef,
    setFieldErrors: setErrors,
    focusFirstInvalid: (fieldErrors: RiskEditProseErrors) =>
      focusFirstInvalidProseField(fieldErrors, {
        text: textRef,
        impact: impactRef,
        mitigation: mitigationRef,
      }),
  };
}
