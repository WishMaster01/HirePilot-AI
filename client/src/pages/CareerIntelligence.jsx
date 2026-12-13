import CareerWorkspace from "./CareerWorkspace";
import CareerDNAOverview from "../features/careerProfile/components/CareerDNAOverview";
import CareerIntelligenceDashboard from "../features/careerProfile/components/CareerIntelligenceDashboard";
import AppShell from "../components/layout/AppShell";

export default function CareerIntelligence() {
  return (
    <AppShell>
      <div className="space-y-6">
        <CareerIntelligenceDashboard />
        <CareerDNAOverview />
        <CareerWorkspace workspace="career" embedded />
      </div>
    </AppShell>
  );
}
