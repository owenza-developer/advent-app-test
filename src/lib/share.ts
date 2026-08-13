import { toast } from "sonner";

/** Share via the device's native share sheet, falling back to clipboard. */
export async function shareContent(opts: { title?: string; text?: string; url?: string }) {
  const payload = { title: opts.title, text: opts.text, url: opts.url };
  try {
    if (typeof navigator !== "undefined" && navigator.share) {
      await navigator.share(payload);
      return;
    }
  } catch {
    return; // user cancelled
  }
  await copyText([opts.text, opts.url].filter(Boolean).join("\n\n"));
}

export async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    toast.success("Copied");
  } catch {
    toast.error("Could not copy");
  }
}
