import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

/**
 * Applies a moderation action and mirrors suspensions/bans onto the sign-in system,
 * so a banned or suspended member cannot sign back in until restored.
 */
export const moderateUser = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z.object({
      userId: z.string().uuid(),
      action: z.enum(["warn", "restrict", "suspend", "ban", "restore", "force_logout"]),
      reason: z.string().max(1000).nullable().optional(),
      days: z.number().int().min(1).max(3650).nullable().optional(),
      features: z.array(z.enum(["posting", "commenting", "messaging", "livestreaming"])).nullable().optional(),
      reportId: z.string().uuid().nullable().optional(),
    }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.rpc("admin_moderate_user", {
      _user: data.userId, _action: data.action, _reason: data.reason ?? undefined,
      _days: data.days ?? undefined, _features: data.features ?? undefined, _report: data.reportId ?? undefined,
    });
    if (error) throw new Error(error.message);

    if (["suspend", "ban", "restore"].includes(data.action)) {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const ban_duration =
        data.action === "restore" ? "none" : data.action === "ban" ? "876000h" : `${(data.days ?? 3650) * 24}h`;
      const { error: e2 } = await supabaseAdmin.auth.admin.updateUserById(data.userId, { ban_duration });
      if (e2) console.error("auth ban sync failed", e2.message);
    }
    return { ok: true };
  });
