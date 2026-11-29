import type { ResponsibilityMatrixInput } from "../renderer";

/**
 * Generic, fictional example used when the editor opens without stored content
 * and by "Reset to default". Replace it with any organisation's content: the
 * component has no built-in wording.
 */
export const DEFAULT_MATRIX: ResponsibilityMatrixInput = {
  version: 1,
  title: "Responsibility matrix",
  subtitle: "For each activity: who does the work, who is accountable for the outcome, and who is consulted or informed.",
  referenceLabel: "Ref.",
  activityLabel: "Activity",
  sectionLabel: "Process",
  sectionsLabel: "Processes",
  roles: [
    { id: "role-sponsor", name: "Sponsor" },
    { id: "role-lead", name: "Process lead" },
    { id: "role-team", name: "Delivery team" },
    { id: "role-review", name: "Reviewer" },
  ],
  sections: [
    {
      id: "sec-plan",
      reference: "1",
      name: "Plan the work",
      activities: [
        { id: "act-goals", name: "Agree goals and scope", assignments: { "role-sponsor": "A", "role-lead": "R", "role-team": "C", "role-review": "I" } },
        { id: "act-plan", name: "Prepare the plan", assignments: { "role-sponsor": "I", "role-lead": "A/R", "role-team": "C" } },
      ],
    },
    {
      id: "sec-deliver",
      reference: "2",
      name: "Deliver and review",
      activities: [
        { id: "act-build", name: "Carry out the work", assignments: { "role-lead": "A", "role-team": "R" } },
        { id: "act-check", name: "Review the result", assignments: { "role-sponsor": "I", "role-lead": "A", "role-review": "R", "role-team": "C" } },
      ],
    },
  ],
};
