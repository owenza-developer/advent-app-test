import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

export const REPORT_REASONS = ["spam", "harassment", "hate", "violence", "nudity", "false information", "impersonation", "other"];

/** Lets any signed-in member report a piece of content to the administrators. */
export async function reportContent(entityType: string, entityId: string, targetUserId?: string | null) {
  const reason = window.prompt(`Why are you reporting this?\n(${REPORT_REASONS.join(", ")})`, "spam");
  if (!reason) return;
  const { data } = await supabase.auth.getUser();
  if (!data.user) return toast.error("Sign in to report");
  const { error } = await supabase.from("content_reports").insert({
    reporter_id: data.user.id, entity_type: entityType, entity_id: entityId,
    reason: reason.trim().toLowerCase(), target_user_id: targetUserId ?? null,
  });
  if (error) return toast.error(error.message);
  toast.success("Thanks — our team will review this report.");
}
