import AppHeader from "@/components/AppHeader";
import RequireAuth from "@/components/RequireAuth";

// Every page in the (app) group requires a signed-in user.
export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <RequireAuth>
      <div className="flex min-h-screen flex-col lg:h-screen print:block print:h-auto">
        <AppHeader />
        {children}
      </div>
    </RequireAuth>
  );
}
