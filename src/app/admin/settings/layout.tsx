
import { Suspense } from "react";
import { connection } from "next/server";
import { requireOwner } from "@/lib/auth/admin";

export default function AdminSettingsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <Suspense
      fallback={
        <p className="p-8 text-sm font-bold text-slate-400">
          Verifying owner access…
        </p>
      }
    >
      <AuthorizedOwnerLayout>{children}</AuthorizedOwnerLayout>
    </Suspense>
  );
}

async function AuthorizedOwnerLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // Ensure authentication and time-dependent operations happen
  // during the request instead of during prerendering.
  await connection();

  await requireOwner("/login?next=/admin/settings");

  return children;
}
