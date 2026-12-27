import "server-only";

import { redirect } from "next/navigation";
import { createServerSupabase } from "@/lib/supabase/server";
import { logSupabaseError } from "@/lib/supabase/logging";

export type AdminRole =
  | "owner"
  | "super_admin"
  | "admin"
  | "finance"
  | "support";

const adminRoles = new Set<string>([
  "owner",
  "super_admin",
  "admin",
  "finance",
  "support",
]);

function isAdminRole(role: unknown): role is AdminRole {
  return typeof role === "string" && adminRoles.has(role);
}

export async function getCurrentAdmin() {
  const supabase = await createServerSupabase();

  if (!supabase) {
    throw new Error("Supabase authentication is not configured");
  }

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    if (authError) logSupabaseError("getCurrentAdmin auth.getUser", authError);
    return null;
  }

  const { data: role, error: roleError } = await supabase.rpc(
    "get_current_admin_role",
  );

  if (roleError) {
    logSupabaseError("getCurrentAdmin get_current_admin_role RPC", roleError);
    throw new Error("Could not verify administrator permissions", {
      cause: roleError,
    });
  }

  if (!isAdminRole(role)) {
    return null;
  }

  return { user, role };
}

export async function requireAdmin(loginPath = "/login") {
  const admin = await getCurrentAdmin();

  if (!admin) {
    redirect(loginPath);
  }

  return admin;
}

export async function requireOwner(loginPath = "/login") {
  const admin = await requireAdmin(loginPath);

  if (admin.role !== "owner") {
    redirect("/unauthorized");
  }

  return admin;
}
