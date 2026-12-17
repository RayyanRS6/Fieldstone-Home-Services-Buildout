import { useCallback, useEffect, useRef, useState } from "react";
import { planReply } from "./reply-simulation";

export interface ReplySimulation {
  /** The customer is "typing": show the dots. */
  typing: boolean;
  /** Call right after a send, with the thread's message count after it. */
  afterSend: (messageCount: number, text: string) => void;
}

/**
 * Plays the customer's side after a send: a pause, the typing dots for a
 * moment, then a reply that fits what was sent. A new send replaces the
 * pending reply; every timer dies with the thread.
 */
export function useReplySimulation(
  conversationId: string,
  enabled: boolean,
  onReply: (body: string) => void,
): ReplySimulation {
  const [typing, setTyping] = useState(false);
  const timers = useRef<number[]>([]);
  const onReplyRef = useRef(onReply);

  useEffect(() => {
    onReplyRef.current = onReply;
  }, [onReply]);

  const cancel = useCallback((): void => {
    for (const id of timers.current) window.clearTimeout(id);
    timers.current = [];
  }, []);

  // Another conversation, or the thread closing, ends whatever was pending.
  useEffect(() => cancel, [cancel, conversationId]);

  const afterSend = useCallback(
    (messageCount: number, text: string): void => {
      cancel();
      setTyping(false);
      if (!enabled) return;
      const plan = planReply(`${conversationId}:${messageCount}`, text);
      if (!plan) return;
      timers.current = [
        window.setTimeout(() => setTyping(true), plan.typingAfterMs),
        window.setTimeout(() => {
          setTyping(false);
          onReplyRef.current(plan.body);
        }, plan.typingAfterMs + plan.typingForMs),
      ];
    },
    [cancel, conversationId, enabled],
  );

  return { typing, afterSend };
}
