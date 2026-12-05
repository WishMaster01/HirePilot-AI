import CareerWorkspace from "./CareerWorkspace";
import CareerDNAOverview from "../features/careerProfile/components/CareerDNAOverview";

export default function CareerIntelligence() {
  return (
    <>
      <CareerDNAOverview />
      <CareerWorkspace workspace="career" />
    </>
  );
}
