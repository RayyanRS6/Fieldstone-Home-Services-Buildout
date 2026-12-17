/**
 * Text fields that edit the stored calculator without making typing feel
 * heavy: they keep what is typed locally and commit it after a short pause,
 * on blur and on unmount — so the live preview catches up within a beat and
 * nothing typed is ever lost when the card closes.
 */
import { type ReactElement, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Input, type InputProps } from "@/components/ui/input";
import { InputGroup, InputGroupAddon, InputGroupInput, InputGroupText } from "@/components/ui/input-group";
import { Textarea, type TextareaProps } from "@/components/ui/textarea";

const COMMIT_DELAY = 300;

interface CommitDraft {
  display: string;
  change: (text: string) => void;
  blur: () => void;
}

function useCommitDraft(value: string, onCommit: (text: string) => void): CommitDraft {
  const [draft, setDraft] = useState<string | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const pending = useRef<string | null>(null);
  const latest = useRef({ value, onCommit });
  useLayoutEffect(() => {
    latest.current = { value, onCommit };
  });

  const flush = useCallback(() => {
    window.clearTimeout(timer.current);
    timer.current = undefined;
    const text = pending.current;
    pending.current = null;
    if (text !== null && text !== latest.current.value) latest.current.onCommit(text);
  }, []);

  // Whatever is still pending when the field goes away (a card collapsing, another service picked) is saved.
  useEffect(() => flush, [flush]);

  return {
    display: draft ?? value,
    change: (text) => {
      setDraft(text);
      pending.current = text;
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(flush, COMMIT_DELAY);
    },
    blur: () => {
      flush();
      setDraft(null);
    },
  };
}

export interface CommitInputProps extends Omit<InputProps, "value" | "defaultValue" | "onValueChange" | "onChange"> {
  value: string;
  onCommit: (text: string) => void;
}

export function CommitInput({ value, onCommit, onBlur, ...props }: CommitInputProps): ReactElement {
  const draft = useCommitDraft(value, onCommit);
  return (
    <Input
      autoComplete="off"
      {...props}
      onBlur={(event) => {
        draft.blur();
        onBlur?.(event);
      }}
      onValueChange={(text) => draft.change(text)}
      value={draft.display}
    />
  );
}

export interface CommitTextareaProps extends Omit<TextareaProps, "value" | "defaultValue" | "onChange"> {
  value: string;
  onCommit: (text: string) => void;
}

export function CommitTextarea({ value, onCommit, onBlur, ...props }: CommitTextareaProps): ReactElement {
  const draft = useCommitDraft(value, onCommit);
  return (
    <Textarea
      {...props}
      onBlur={(event) => {
        draft.blur();
        onBlur?.(event);
      }}
      onChange={(event) => draft.change(event.target.value)}
      value={draft.display}
    />
  );
}

/** Optional text: blank means "not set". */
export function optionalText(text: string): string | undefined {
  return text.trim() ? text : undefined;
}

/* ── Multiplier ───────────────────────────────────────────────────────── */

const FACTOR_MIN = 0.01;
const FACTOR_MAX = 10;

function formatFactor(factor: number): string {
  return String(Math.round(factor * 1000) / 1000);
}

export interface FactorInputProps {
  /** 1.15 = +15 % of the price so far. */
  value: number;
  onChange: (factor: number) => void;
  id?: string;
  className?: string;
}

/** A price multiplier with a "×" addon. Commits every valid number while typing; tidies up on blur. */
export function FactorInput({ value, onChange, id, className }: FactorInputProps): ReactElement {
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <InputGroup className={className}>
      <InputGroupAddon>
        <InputGroupText>×</InputGroupText>
      </InputGroupAddon>
      <InputGroupInput
        autoComplete="off"
        className="nums"
        id={id}
        inputMode="decimal"
        onBlur={() => {
          setDraft(null);
          const clamped = Math.min(FACTOR_MAX, Math.max(FACTOR_MIN, value));
          if (clamped !== value) onChange(clamped);
        }}
        onChange={(event) => {
          const text = event.target.value.replace(/[^\d.]/g, "");
          setDraft(text);
          const parsed = Number(text);
          if (text !== "" && Number.isFinite(parsed) && parsed > 0) onChange(Math.min(FACTOR_MAX, parsed));
        }}
        onFocus={(event) => event.currentTarget.select()}
        placeholder="1.10"
        value={draft ?? formatFactor(value)}
      />
    </InputGroup>
  );
}
