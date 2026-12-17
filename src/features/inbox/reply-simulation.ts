/**
 * The demo's customers answer back. Whether a customer replies, how long they
 * type and what they say is decided by a hash of the conversation and its
 * message count, so the same click-through plays the same way every time.
 */

/** FNV-1a: small, fast and stable across sessions. */
export function hashOf(text: string): number {
  let hash = 2166136261;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export interface ReplyPlan {
  /** From the send to the first dots — after "Delivered" has landed (650 ms). */
  typingAfterMs: number;
  typingForMs: number;
  body: string;
}

interface ReplyRule {
  test: RegExp;
  replies: readonly string[];
}

/** First match wins: what the customer reads decides what they write back. */
const RULES: readonly ReplyRule[] = [
  {
    test: /\b(on (our|my|the) way|heading (over|your way)|en route|be there in)\b/i,
    replies: [
      "Perfect, thanks for the heads-up. The side gate is unlocked.",
      "Great, see you soon!",
      "Sounds good. I'll put the dog in the back room.",
    ],
  },
  {
    test: /\b(late|behind|delayed)\b/i,
    replies: [
      "No worries, thanks for letting me know.",
      "That's fine, I'm home all afternoon.",
      "Thanks for the heads-up. See you when you get here.",
    ],
  },
  {
    test: /\b(confirm|tomorrow|appointment|reschedule|works for you|does that work)\b/i,
    replies: [
      "Yes, that works. See you then!",
      "Confirmed, thank you!",
      "That works. Will the tech text before heading over?",
    ],
  },
  {
    test: /\b(estimate|quote|proposal|EST-\d+)\b/i,
    replies: [
      "Got it, thank you! We'll look it over tonight.",
      "Thanks! Quick question: does that include hauling away the old one?",
      "Received, thanks. We'll get back to you by the end of the week.",
    ],
  },
  {
    test: /\b(invoice|payment|deposit|pay)\b/i,
    replies: ["Thanks, I'll take care of it today.", "Just paid it. Thanks again!"],
  },
  {
    test: /\b(review|feedback)\b/i,
    replies: ["Happy to! The crew was great.", "Will do, thanks again for everything."],
  },
  {
    test: /\b(photos?|pictures?|pics?)\b/i,
    replies: ["Sure, I'll send a couple tonight when I'm home.", "Will do. Is the label on the side enough?"],
  },
  {
    test: /\b(call|ring)\b/i,
    replies: ["Sounds good, I'm free now.", "Thanks! Any time before 5 works."],
  },
  {
    test: /\?\s*$/,
    replies: ["Let me check and get back to you this afternoon.", "Good question. Tuesday or Wednesday works best for us."],
  },
];

const FALLBACK: readonly string[] = ["Sounds good, thank you!", "Thanks so much!", "Perfect, thank you."];

/** Roughly two sends in three get an answer. */
const REPLY_SHARE = 65;

/**
 * @param seed  conversation id + message count, e.g. "conv_summit_008:4"
 * @param outbound  the text that was just sent
 */
export function planReply(seed: string, outbound: string): ReplyPlan | null {
  const hash = hashOf(seed);
  if (hash % 100 >= REPLY_SHARE) return null;
  const pool = RULES.find((rule) => rule.test.test(outbound))?.replies ?? FALLBACK;
  return {
    typingAfterMs: 900 + ((hash >>> 4) % 6) * 100,
    typingForMs: 1500 + ((hash >>> 8) % 1500),
    body: pool[(hash >>> 12) % pool.length],
  };
}
