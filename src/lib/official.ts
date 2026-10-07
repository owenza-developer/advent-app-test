import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

export type PlatformRole = "super_admin" | "admin" | "moderator" | "moderation_admin" | "user_admin" | "content_admin" | "org_admin" | "event_admin" | "support_admin";

export const ORG_KINDS = [
  { value: "church", label: "Local church" },
  { value: "district", label: "District" },
  { value: "organization", label: "Station / Institution" },
  { value: "conference", label: "Conference / Field" },
  { value: "union_conference", label: "Union" },
  { value: "general_conference", label: "Division / General Conference" },
  { value: "department", label: "Department" },
] as const;

export function kindLabel(kind: string) {
  return ORG_KINDS.find((k) => k.value === kind)?.label ?? kind;
}

export const ORG_PERMS = [
  { value: "content", label: "Content management" },
  { value: "events", label: "Event management" },
  { value: "moderation", label: "Moderation" },
] as const;

export type OfficialOrg = {
  id: string;
  name: string;
  slug: string;
  kind: string;
  avatar_url: string | null;
  is_official: boolean;
};

/** Platform (super) administration role of a user, if any. */
export function usePlatformRole(userId: string | null | undefined) {
  const [role, setRole] = useState<PlatformRole | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    if (!userId) { setRole(null); setLoading(false); return; }
    setLoading(true);
    supabase
      .from("platform_admins")
      .select("role")
      .eq("user_id", userId)
      .then(({ data }) => {
        if (!alive) return;
        const roles = ((data ?? []) as { role: PlatformRole }[]).map((r) => r.role);
        setRole(roles.includes("super_admin") ? "super_admin" : (roles[0] ?? null));
        setLoading(false);
      });
    return () => { alive = false; };
  }, [userId]);

  return { role, isSuperAdmin: role === "super_admin", isPlatformAdmin: !!role, loading };
}

/** Official organization accounts this user is authorized to publish as. */
export function useManagedOrgs(userId: string | null | undefined) {
  const [orgs, setOrgs] = useState<OfficialOrg[]>([]);

  useEffect(() => {
    let alive = true;
    if (!userId) { setOrgs([]); return; }
    supabase
      .from("organization_members")
      .select("role, organizations(id, name, slug, kind, avatar_url, is_official)")
      .eq("user_id", userId)
      .in("role", ["admin", "moderator"])
      .then(({ data }) => {
        if (!alive) return;
        const list = ((data ?? []) as unknown as { organizations: OfficialOrg | null }[])
          .map((r) => r.organizations)
          .filter((o): o is OfficialOrg => !!o && o.is_official);
        setOrgs(list);
      });
    return () => { alive = false; };
  }, [userId]);

  return orgs;
}
