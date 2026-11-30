import type { RiskMatrixInput } from "../renderer";

/** A small, neutral starting point: the default 5 × 5 scales and severity levels with four sample risks. */
export const DEFAULT_RISKS: RiskMatrixInput = {
  kicker: "Risk assessment",
  title: "Project risk register",
  subtitle: "Risks rated by impact and likelihood. Select a risk for its assessment and mitigation, or a heatmap cell to filter the register.",
  risks: [
    {
      id: "risk-1",
      reference: "R-01",
      title: "Key people leave during delivery",
      description: "Knowledge is held by a few individuals; losing one would delay the work.",
      category: "People",
      owner: "Project Manager",
      impact: 4,
      likelihood: 2,
      mitigation: ["Pair critical roles and document key decisions", "Agree a retention plan with line managers"],
    },
    {
      id: "risk-2",
      reference: "R-02",
      title: "Requirements change late in the project",
      category: "Scope",
      owner: "Product Owner",
      impact: 3,
      likelihood: 4,
      mitigation: ["Hold a change board every two weeks", "Keep a prioritised backlog with agreed cut-off dates"],
    },
    {
      id: "risk-3",
      reference: "R-03",
      title: "A supplier misses its delivery date",
      category: "Suppliers",
      owner: "Procurement Lead",
      impact: 4,
      likelihood: 3,
      mitigation: ["Add delivery milestones and penalties to the contract"],
    },
    {
      id: "risk-4",
      reference: "R-04",
      title: "Test environments are not ready in time",
      category: "Technology",
      owner: "Technical Lead",
      impact: 2,
      likelihood: 2,
      mitigation: ["Book environments at the start of each phase"],
    },
  ],
};
