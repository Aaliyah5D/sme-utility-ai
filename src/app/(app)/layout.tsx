import { AppShell } from "@/components/layout/app-shell";
import { LoadingScreen } from "@/components/layout/loading-screen";
import { GuardianProvider } from "@/lib/store/store";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <GuardianProvider fallback={<LoadingScreen />}>
      <AppShell>{children}</AppShell>
    </GuardianProvider>
  );
}
