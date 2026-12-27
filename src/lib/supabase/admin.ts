import type { User } from "@supabase/supabase-js";
import { createServerSupabase, createServiceSupabase } from "@/lib/supabase/server";
import { logSupabaseError } from "@/lib/supabase/logging";

export type AdminRole = "admin" | "owner";

type AdminAccessDenied = {
  authorized: false;
  status: 401 | 403 | 503;
  message: string;
  role?: AdminRole;
};

type AdminAccess =
  | {
      authorized: true;
      user: User;
      role: AdminRole;
    }
  | AdminAccessDenied;

type AdminApiAccess =
  | (Extract<AdminAccess, { authorized: true }> & {
      service: NonNullable<ReturnType<typeof createServiceSupabase>>;
    })
  | AdminAccessDenied;

type AdminDatabaseAccess =
  | (Extract<AdminAccess, { authorized: true }> & {
      supabase: NonNullable<Awaited<ReturnType<typeof createServerSupabase>>>;
    })
  | AdminAccessDenied;

export async function getAdminAccess(requiredRole: AdminRole = "admin"): Promise<AdminAccess> {
  const supabase = await createServerSupabase();
  if (!supabase) {
    return { authorized: false, status: 503, message: "Supabase authentication is not configured" };
  }

  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) {
    if (authError) logSupabaseError("admin auth.getUser", authError);
    return { authorized: false, status: 401, message: "Authentication required" };
  }

  const { data: role, error: roleError } = await supabase.rpc("get_current_admin_role");
  if (roleError) {
    logSupabaseError("admin get_current_admin_role RPC", roleError);
    return { authorized: false, status: 503, message: "Could not verify administrator permissions" };
  }
  if (role !== "admin" && role !== "owner") {
    return { authorized: false, status: 403, message: "Administrator access required" };
  }
  if (requiredRole === "owner" && role !== "owner") {
    return { authorized: false, status: 403, message: "Owner access required", role };
  }

  return { authorized: true, user, role };
}

export async function getAdminDatabaseAccess(requiredRole: AdminRole = "admin"): Promise<AdminDatabaseAccess> {
  const access = await getAdminAccess(requiredRole);
  if (!access.authorized) return access;

  const supabase = await createServerSupabase();
  if (!supabase) {
    return { authorized: false, status: 503, message: "Supabase authentication is not configured" };
  }

  return { ...access, supabase };
}

export async function getAdminApiAccess(requiredRole: AdminRole = "admin"): Promise<AdminApiAccess> {
  const access = await getAdminAccess(requiredRole);
  if (!access.authorized) return access;

  const service = createServiceSupabase();
  if (!service) {
    return { authorized: false, status: 503, message: "Server Supabase credentials are not configured" };
  }

  return { ...access, service };
}
