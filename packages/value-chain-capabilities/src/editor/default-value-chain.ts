import type { ValueChainInput } from "../renderer";

/**
 * Generic, fictional example used when the editor opens without stored content
 * and by "Reset to default". Replace it with any organisation's content: the
 * component has no built-in wording.
 */
export const DEFAULT_VALUE_CHAIN: ValueChainInput = {
  version: 1,
  title: "Value chain & required capabilities",
  subtitle: "The stages through which the organisation delivers value, and the capabilities each stage needs.",
  stages: [
    {
      id: "st-plan",
      title: "Plan & prioritise",
      icon: "compass",
      capabilities: [
        { id: "cap-strategy", title: "Strategy management", description: "Set direction, objectives and priorities, and review them regularly." },
        { id: "cap-portfolio", title: "Portfolio management", description: "Select and balance initiatives against capacity and value." },
      ],
    },
    {
      id: "st-design",
      title: "Design & build",
      icon: "layers",
      capabilities: [
        { id: "cap-design", title: "Service design", description: "Shape offerings around customer needs and constraints." },
        { id: "cap-delivery", title: "Delivery management", description: "Plan, build and test changes with clear acceptance criteria." },
        { id: "cap-quality", title: "Quality assurance", description: "Check that what is built meets agreed standards." },
      ],
    },
    {
      id: "st-deliver",
      title: "Deliver & operate",
      icon: "rocket",
      capabilities: [{ id: "cap-operations", title: "Operations management", description: "Run services reliably and resolve issues quickly." }],
    },
    {
      id: "st-improve",
      title: "Measure & improve",
      icon: "trendChart",
      capabilities: [
        { id: "cap-performance", title: "Performance measurement", description: "Track results against targets and report on them." },
        { id: "cap-improvement", title: "Continuous improvement", description: "Turn lessons learned into prioritised improvements." },
      ],
    },
  ],
};
