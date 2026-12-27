"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { Search } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

type AdminUser = {
  id: string;
  full_name: string;
  username: string;
  account_status: string;
  created_at: string;
};

export default function AdminUsers() {
  const [query, setQuery] = useState("");
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [updatingUserId, setUpdatingUserId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    async function loadUsers() {
      try {
        const response = await fetch("/api/admin/users");
        const body = await response.json();
        if (!response.ok) throw new Error(body.error ?? "Could not load users");
        if (active) setUsers(body.users ?? []);
      } catch (loadError) {
        if (active) setError(loadError instanceof Error ? loadError.message : "Could not load users");
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadUsers();
    return () => {
      active = false;
    };
  }, []);

  const filteredUsers = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) return users;
    return users.filter((user) =>
      [user.full_name, user.username, user.id].some((value) => value.toLowerCase().includes(term)),
    );
  }, [query, users]);

  async function changeStatus(user: AdminUser) {
    const nextStatus = user.account_status === "active" ? "suspended" : "active";
    const action = nextStatus === "suspended" ? "suspend" : "reactivate";
    if (!window.confirm(`Are you sure you want to ${action} ${user.full_name}'s account?`)) return;

    setUpdatingUserId(user.id);
    try {
      const response = await fetch("/api/admin/users", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: user.id, accountStatus: nextStatus }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? `Could not ${action} account`);

      setUsers((current) =>
        current.map((item) =>
          item.id === user.id ? { ...item, account_status: body.user.account_status } : item,
        ),
      );
      toast.success(`Account ${nextStatus === "suspended" ? "suspended" : "reactivated"}`);
    } catch (updateError) {
      toast.error(updateError instanceof Error ? updateError.message : `Could not ${action} account`);
    } finally {
      setUpdatingUserId(null);
    }
  }

  return (
    <div className="space-y-5">
      <div>
        <p className="text-xs font-black uppercase tracking-[0.16em] text-[#ea1831]">Administration</p>
        <h1 className="mt-1 text-2xl font-black text-[#132238]">Users</h1>
      </div>

      <div className="relative">
        <Search size={17} className="absolute left-3 top-3 text-slate-400" />
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          className="w-full max-w-md rounded-xl border border-slate-200 bg-white py-2.5 pl-10 pr-3 text-sm"
          placeholder="Search name, username or ID"
        />
      </div>

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>User</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Joined</TableHead>
              <TableHead className="text-right">Action</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filteredUsers.map((user) => {
              const isActive = user.account_status === "active";
              return (
                <TableRow key={user.id}>
                  <TableCell>
                    <p className="font-black text-[#132238]">{user.full_name}</p>
                    <p className="text-xs text-slate-400">
                      @{user.username} · {user.id}
                    </p>
                  </TableCell>
                  <TableCell>
                    <Badge className={isActive ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700"}>
                      {user.account_status}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-slate-500">
                    {new Date(user.created_at).toLocaleDateString()}
                  </TableCell>
                  <TableCell className="text-right">
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="outline" size="sm">Manage</Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem asChild>
                          <Link href={`/admin/users/${user.id}`}>View profile</Link>
                        </DropdownMenuItem>
                        <DropdownMenuItem asChild>
                          <Link href={`/admin/users/${user.id}#wallet`}>View wallet</Link>
                        </DropdownMenuItem>
                        <DropdownMenuItem asChild>
                          <Link href={`/admin/users/${user.id}#activity`}>Review account activity</Link>
                        </DropdownMenuItem>
                        {(user.account_status === "active" || user.account_status === "suspended") && (
                          <DropdownMenuItem
                            variant={isActive ? "destructive" : "default"}
                            disabled={updatingUserId === user.id}
                            onSelect={(event) => {
                              event.preventDefault();
                              void changeStatus(user);
                            }}
                          >
                            {isActive ? "Suspend account" : "Reactivate account"}
                          </DropdownMenuItem>
                        )}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
        {loading && <div className="py-12 text-center text-sm text-slate-400">Loading users…</div>}
        {!loading && error && (
          <div role="alert" className="py-12 text-center text-sm font-bold text-red-600">{error}</div>
        )}
        {!loading && !error && filteredUsers.length === 0 && (
          <div className="py-12 text-center text-sm text-slate-400">
            {users.length ? "No users match your search." : "No users have registered yet."}
          </div>
        )}
      </section>
    </div>
  );
}
