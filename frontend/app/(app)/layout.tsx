import AppFooter from "@/components/AppFooter";
import AppHeader from "@/components/AppHeader";
import RequireAuth from "@/components/RequireAuth";

// Every page in the (app) group requires a signed-in user.
export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <RequireAuth>
      <div className="flex min-h-screen flex-col bg-zinc-50 lg:h-screen print:block print:h-auto">
        <AppHeader />
        <main id="main" className="flex min-h-0 flex-1 flex-col">
          {children}
        </main>
        <AppFooter />
      </div>
    </RequireAuth>
  );
}
