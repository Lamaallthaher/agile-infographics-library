import type { ValueChainInput } from "@agile-infographics/value-chain-capabilities";

/**
 * Gallery sample data for the Value Chain & Capabilities infographic: a
 * fictional home-energy company. The component itself contains no business content.
 */
export const VALUE_CHAIN_EXAMPLE: ValueChainInput = {
  version: 1,
  kicker: "Operating model · Value chain",
  title: "Home energy value chain & required capabilities",
  subtitle:
    "The six stages through which Brightway Home Energy (a fictional company) turns customer interest into installed, well-run home energy systems, and the capabilities each stage requires.",
  stagesLabel: "Value chain",
  capabilitiesLabel: "Capabilities",
  stages: [
    {
      id: "st-attract",
      title: "Attract & advise customers",
      shortLabel: "Attract",
      description: "Reach households that could benefit and help them understand their options.",
      icon: "chat",
      capabilities: [
        { id: "cap-market", code: "C-01", title: "Market insight", description: "Understand which households, regions and offers create the most demand and value." },
        { id: "cap-campaign", code: "C-02", title: "Campaign management", description: "Plan, run and measure campaigns across digital and partner channels.", owner: "Marketing lead" },
        { id: "cap-advice", code: "C-03", title: "Energy advice", description: "Give independent, clear advice on savings, financing and suitability.", status: "established" },
      ],
    },
    {
      id: "st-design",
      title: "Design & quote solutions",
      shortLabel: "Design",
      description: "Turn a survey of the home into a tailored, accurate proposal.",
      icon: "layers",
      capabilities: [
        { id: "cap-survey", code: "C-04", title: "Remote and on-site surveying", description: "Assess roofs, wiring and usage with consistent, reusable survey data." },
        { id: "cap-sizing", code: "C-05", title: "System design and sizing", description: "Size panels, batteries and heat pumps to the household's usage and budget.", tags: ["Engineering"] },
        { id: "cap-pricing", code: "C-06", title: "Pricing and quoting", description: "Produce clear, accurate quotes with financing options in one visit.", owner: "Sales operations" },
        { id: "cap-compliance", code: "C-07", title: "Regulatory compliance", description: "Check planning, grid-connection and safety requirements before work is booked.", status: "developing" },
      ],
    },
    {
      id: "st-source",
      title: "Source & schedule",
      shortLabel: "Source",
      description: "Have the right equipment and the right people in the right place.",
      icon: "route",
      capabilities: [
        { id: "cap-supply", code: "C-08", title: "Supplier management", description: "Select, contract and review suppliers on cost, quality and sustainability.", metadata: { Suppliers: "12 approved" } },
        { id: "cap-planning", code: "C-09", title: "Inventory and crew planning", description: "Match stock, vans and certified installers to the installation calendar.", status: "planned" },
      ],
    },
    {
      id: "st-install",
      title: "Install & commission",
      shortLabel: "Install",
      description: "Install systems safely, first time right, and hand them over working.",
      icon: "cog",
      capabilities: [
        { id: "cap-install", code: "C-10", title: "Installation delivery", description: "Carry out installations to standard, on time and with minimal disruption.", owner: "Head of Field Operations" },
        { id: "cap-safety", code: "C-11", title: "Health and safety", description: "Keep crews and households safe with risk assessments and checks on every job." },
        { id: "cap-handover", code: "C-12", title: "Commissioning and handover", description: "Test, register and explain each system so customers can use it with confidence." },
      ],
    },
    {
      id: "st-support",
      title: "Support & maintain",
      shortLabel: "Support",
      description: "Keep systems performing and customers satisfied for years.",
      icon: "shield",
      capabilities: [
        { id: "cap-monitoring", code: "C-13", title: "Remote performance monitoring", description: "Spot under-performing systems early from connected devices.", tags: ["Data"] },
        { id: "cap-service", code: "C-14", title: "Customer service", description: "Answer questions and resolve issues quickly across phone, chat and app.", status: "established" },
        { id: "cap-maintenance", code: "C-15", title: "Maintenance and warranty", description: "Schedule servicing and handle warranty claims with suppliers." },
      ],
    },
    {
      id: "st-improve",
      title: "Grow & improve",
      shortLabel: "Improve",
      description: "Learn from every installation and grow the relationship.",
      icon: "trendChart",
      color: "#a3222c",
      capabilities: [
        { id: "cap-insight", code: "C-16", title: "Performance and feedback analysis", description: "Combine system data and customer feedback to find what to improve next.", status: "gap", owner: "Strategy office" },
      ],
    },
  ],
};
