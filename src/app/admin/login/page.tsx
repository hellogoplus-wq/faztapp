import { redirect } from "next/navigation";
import { currentUser } from "@/lib/auth";
import { ActionForm } from "@/components/ActionForm";
import { loginAction } from "../actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Masuk", robots: { index: false } };

export default async function LoginPage({ searchParams }: { searchParams: { next?: string } }) {
  const next = searchParams.next?.startsWith("/") && !searchParams.next.startsWith("//") ? searchParams.next : "";
  if (await currentUser()) redirect(next || "/admin");
  return (
    <main style={{ minHeight: "100vh", display: "grid", placeItems: "center", background: "var(--blue)", padding: 16 }}>
      <div className="card" style={{ width: "100%", maxWidth: 380 }}>
        <div className="brand" style={{ color: "var(--blue)", marginBottom: 16 }}>
          <img src="/logo.webp" alt="" />
          FAZT · Tim
        </div>
        <ActionForm action={loginAction} submitLabel="Masuk" submitClass="btn" className="stack">
          <input type="hidden" name="next" value={next} />
          <div>
            <label htmlFor="email">Email</label>
            <input id="email" name="email" type="email" autoComplete="username" required />
          </div>
          <div>
            <label htmlFor="password">Password</label>
            <input id="password" name="password" type="password" autoComplete="current-password" required />
          </div>
        </ActionForm>
      </div>
    </main>
  );
}
