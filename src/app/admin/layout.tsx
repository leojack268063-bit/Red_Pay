import { Suspense } from "react";
import { connection } from "next/server";
import AdminShell from "@/components/AdminShell";
import { requireAdmin } from "@/lib/auth/admin";

export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <Suspense
      fallback={
        <p className="p-8 text-sm font-bold text-slate-400">
          Verifying administrator access…
        </p>
      }
    >
      <AuthorizedAdminLayout>
        {children}
      </AuthorizedAdminLayout>
    </Suspense>
  );
}

async function AuthorizedAdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  await connection();
  const admin = await requireAdmin("/login?next=/admin");

  return (
    <AdminShell role={admin.role}>
      {children}
    </AdminShell>
  );
}