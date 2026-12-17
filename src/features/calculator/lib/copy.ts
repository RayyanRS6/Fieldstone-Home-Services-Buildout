import { notify } from "@/lib/notify";

/** Copy to the clipboard and say so; if the browser refuses, say how to do it by hand. */
export async function copyText(text: string, what: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(text);
    notify.success(`${what} copied`, text.length <= 90 ? text : undefined);
  } catch {
    notify.warning(`Couldn’t copy the ${what.toLowerCase()}`, "Select it and press Ctrl+C (⌘C on a Mac) instead.");
  }
}
