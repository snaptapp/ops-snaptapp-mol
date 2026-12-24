import { useCallback, useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import type { UserIdentity } from "@supabase/supabase-js";
import { Badge, Card, CardTitle } from "@/index";
import { supabase } from "@/integrations/supabase/client";
import { PageHead } from "@/admin/AdminShell";
import { linkErrorMessage, matchesSignInProvider, PENDING_LINK_KEY } from "@/lib/account-linking";

export const Route = createFileRoute("/admin/account")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Account Settings — More or Less Admin" },
      { name: "description", content: "See which sign-in methods work for your More or Less admin account." },
      { property: "og:title", content: "Account Settings — More or Less Admin" },
      { property: "og:description", content: "See which sign-in methods work for your admin account." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AccountPage,
});

const PROVIDERS = [
  { id: "email", label: "Email & password" },
  { id: "google", label: "Google" },
  { id: "apple", label: "Apple" },
  { id: "azure", label: "Microsoft" },
  { id: "lovable", label: "Lovable" },
] as const;

function AccountPage() {
  const [identities, setIdentities] = useState<UserIdentity[]>([]);
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [{ data, error: err }, { data: userData }] = await Promise.all([
      supabase.auth.getUserIdentities(),
      supabase.auth.getUser(),
    ]);
    if (err) setError(linkErrorMessage("load", err.message));
    else { setError(null); setIdentities(data?.identities ?? []); }
    setEmail(userData.user?.email ?? "");
    // Discard legacy sign-in-as-link markers; never sign out the current account.
    window.sessionStorage.removeItem(PENDING_LINK_KEY);
  }, []);

  useEffect(() => {
    void load();
    const { data } = supabase.auth.onAuthStateChange(() => { window.setTimeout(() => void load(), 0); });
    return () => data.subscription.unsubscribe();
  }, [load]);

  return (
    <>
      <PageHead title="ACCOUNT SETTINGS" />
      <Card>
        <CardTitle>YOUR SIGN-IN</CardTitle>
        {email ? <p className="admin-auth-copy">Signed in as <strong>{email}</strong>.</p> : null}
        {error ? <p className="admin-error" role="alert">{error}</p> : null}
        <ul className="admin-account-methods">
          {PROVIDERS.map((p) => {
            const active = identities.some((i) => matchesSignInProvider(i.provider, p.id));
            return (
              <li key={p.id}>
                <span>{p.label}</span>
                {active ? <Badge tone="lime">ACTIVE</Badge> : <Badge>NOT USED</Badge>}
              </li>
            );
          })}
        </ul>
        <p className="admin-auth-copy">
          To sign in a different way, add that account's email as an admin in{" "}
          <Link to="/admin/roles" className="admin-inline-link">Roles &amp; access</Link>, then use it on the sign-in screen.
        </p>
      </Card>
    </>
  );
}
