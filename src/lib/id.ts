let counter = 0;

/** Short unique id for records created at runtime, e.g. uid("lead") → "lead_k3f9x2a1". */
export function uid(prefix: string): string {
  counter += 1;
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${rand}${counter.toString(36)}`;
}

/** Fake GoHighLevel-style object id (20 mixed chars), e.g. for new contacts created in the app. */
export function ghlId(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz0123456789";
  let out = "";
  for (let i = 0; i < 20; i += 1) out += chars[Math.floor(Math.random() * chars.length)];
  return out;
}
