import { createFileRoute } from "@tanstack/react-router";
import { DashboardLayout } from "@/components/layout-dashboard";
import { CombinadoPage } from "@/components/combinado/combinado-page";

export const Route = createFileRoute("/combinado")({
  head: () => ({ meta: [{ title: "Nosso combinado | CoupleDin" }] }),
  component: CombinadoRoute,
});

function CombinadoRoute() {
  return (
    <DashboardLayout>
      <div className="mx-auto max-w-2xl space-y-4">
        <h1 className="text-2xl font-semibold">Nosso combinado</h1>
        <CombinadoPage />
      </div>
    </DashboardLayout>
  );
}
