import CareerWorkspace from "./CareerWorkspace";
import CareerDNAOverview from "../features/careerProfile/components/CareerDNAOverview";
import CareerIntelligenceDashboard from "../features/careerProfile/components/CareerIntelligenceDashboard";

export default function CareerIntelligence() {
  return (
    <>
      <CareerIntelligenceDashboard />
      <CareerDNAOverview />
      <CareerWorkspace workspace="career" />
    </>
  );
}
