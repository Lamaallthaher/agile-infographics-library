import type { ResponsibilityMatrixInput } from "@agile-infographics/responsibility-matrix";

/**
 * Gallery sample data for the Responsibility Matrix: a fictional logistics
 * company running a customer-portal programme. The component itself contains
 * no business content.
 */
export const RACI_EXAMPLE: ResponsibilityMatrixInput = {
  version: 1,
  kicker: "Programme governance · Roles and responsibilities",
  title: "Customer portal programme: responsibility matrix",
  subtitle:
    "For each key activity of the Harbourline Logistics (a fictional company) customer-portal programme: who does the work, who is accountable for the outcome, and who is consulted or kept informed.",
  referenceLabel: "Process ID",
  activityLabel: "Activity",
  sectionLabel: "Process",
  sectionsLabel: "Processes",
  roles: [
    { id: "r-sponsor", name: "Executive Sponsor", shortName: "Sponsor", group: "Governance", description: "Owns the business case and releases funding." },
    { id: "r-board", name: "Programme Board", shortName: "Board", group: "Governance", description: "Senior stakeholders who approve stage gates." },
    { id: "r-pm", name: "Project Manager", shortName: "PM", group: "Delivery", description: "Plans and runs the day-to-day delivery." },
    { id: "r-ba", name: "Business Analyst", shortName: "BA", group: "Delivery", description: "Captures needs and turns them into requirements." },
    { id: "r-tech", name: "Technical Lead", shortName: "Tech Lead", group: "Delivery", description: "Owns the solution design and engineering quality." },
    { id: "r-qa", name: "Quality Assurance", shortName: "QA", group: "Delivery", description: "Plans and runs testing; reports on quality." },
    { id: "r-ops", name: "Operations Manager", shortName: "Ops", group: "Operations", description: "Runs the live service after go-live." },
    { id: "r-desk", name: "Service Desk", shortName: "Service Desk", group: "Operations", description: "First line of support for customers and staff." },
  ],
  sections: [
    {
      id: "p-initiate",
      reference: "1.1",
      name: "Initiate and plan the programme",
      activities: [
        { id: "a-case", name: "Prepare the business case and success measures", assignments: { "r-sponsor": "A", "r-board": "C", "r-pm": "R", "r-ba": "C", "r-ops": "I" } },
        { id: "a-approve-case", name: "Approve the business case and funding", assignments: { "r-sponsor": "A/R", "r-board": "C", "r-pm": "I" } },
        { id: "a-plan", name: "Build the delivery plan, budget and RAID log", assignments: { "r-sponsor": "I", "r-pm": "A/R", "r-ba": "C", "r-tech": "C", "r-qa": "C" } },
      ],
    },
    {
      id: "p-require",
      reference: "1.2",
      name: "Define requirements",
      activities: [
        { id: "a-discover", name: "Run discovery workshops with customers and staff", assignments: { "r-pm": "A", "r-ba": "R", "r-ops": "C", "r-desk": "C" } },
        { id: "a-backlog", name: "Write and prioritise the requirements backlog", assignments: { "r-sponsor": "C", "r-pm": "A", "r-ba": "R", "r-tech": "C", "r-qa": "C" } },
        { id: "a-signoff", name: "Sign off the release scope", assignments: { "r-sponsor": "A", "r-board": "C", "r-pm": "R", "r-ba": "C", "r-tech": "I", "r-qa": "I" } },
      ],
    },
    {
      id: "p-design",
      reference: "2.1",
      name: "Design and build the solution",
      activities: [
        { id: "a-architecture", name: "Design the solution architecture and integrations", assignments: { "r-pm": "I", "r-ba": "C", "r-tech": "A/R", "r-qa": "C", "r-ops": "C" } },
        { id: "a-build", name: "Build and unit-test features in each sprint", assignments: { "r-pm": "I", "r-ba": "C", "r-tech": "A/R", "r-qa": "C" } },
        { id: "a-security", name: "Complete the security and privacy review", assignments: { "r-board": "I", "r-pm": "I", "r-tech": "R", "r-qa": "C", "r-ops": "A" } },
      ],
    },
    {
      id: "p-test",
      reference: "2.2",
      name: "Test and assure quality",
      activities: [
        { id: "a-test-plan", name: "Agree the test strategy and exit criteria", assignments: { "r-pm": "A", "r-ba": "C", "r-tech": "C", "r-qa": "R" } },
        { id: "a-uat", name: "Run user acceptance testing with customer panels", assignments: { "r-pm": "I", "r-ba": "R", "r-tech": "C", "r-qa": "A", "r-desk": "C" } },
        { id: "a-quality-report", name: "Report on quality and open defects", assignments: { "r-sponsor": "I", "r-board": "I", "r-pm": "C", "r-tech": "C", "r-qa": "A/R" } },
      ],
    },
    {
      id: "p-release",
      reference: "3.1",
      name: "Release and transition to operations",
      activities: [
        { id: "a-golive", name: "Approve go-live at the release gate", assignments: { "r-sponsor": "C", "r-board": "A/R", "r-pm": "C", "r-tech": "C", "r-qa": "C", "r-ops": "C" } },
        { id: "a-runbook", name: "Prepare runbooks and support handover", assignments: { "r-pm": "I", "r-tech": "R", "r-ops": "A", "r-desk": "C" } },
        { id: "a-train", name: "Train service-desk staff", assignments: { "r-ba": "R", "r-ops": "A", "r-desk": "I" } },
        { id: "a-announce", name: "Announce the launch to customers", assignments: { "r-sponsor": "A", "r-pm": "R", "r-ops": "I", "r-desk": "I" } },
      ],
    },
    {
      id: "p-operate",
      reference: "3.2",
      name: "Operate and improve",
      activities: [
        { id: "a-incidents", name: "Handle incidents and service requests", assignments: { "r-tech": "C", "r-ops": "A", "r-desk": "R" } },
        { id: "a-kpis", name: "Review service KPIs and customer feedback", assignments: { "r-sponsor": "I", "r-board": "I", "r-ba": "C", "r-ops": "A/R", "r-desk": "C" } },
        { id: "a-benefits", name: "Confirm the benefits against the business case", assignments: { "r-sponsor": "A", "r-board": "C", "r-pm": "R", "r-ops": "C" } },
      ],
    },
  ],
};
