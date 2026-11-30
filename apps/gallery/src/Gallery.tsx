import { useEffect, useState, type CSSProperties } from "react";
import { EcosystemMapEditor } from "@agile-infographics/ecosystem-map";
import { DEFAULT_METHODOLOGY, MethodologyFlowEditor } from "@agile-infographics/methodology-flow";
import { ProcessArchitectureEditor } from "@agile-infographics/process-architecture";
import { ResponsibilityMatrixEditor } from "@agile-infographics/responsibility-matrix";
import { RiskAssessmentMatrixEditor } from "@agile-infographics/risk-assessment-matrix";
import { DEFAULT_TOM, TomWheelEditor, paletteToWheelTheme, useThemeColor } from "@agile-infographics/tom-wheel";
import { ValueChainCapabilitiesEditor } from "@agile-infographics/value-chain-capabilities";
import { ECOSYSTEM_EXAMPLES } from "./ecosystem-examples";
import { PROCESS_EXAMPLE } from "./process-examples";
import { RACI_EXAMPLE } from "./raci-examples";
import { RISK_EXAMPLE } from "./risk-examples";
import { VALUE_CHAIN_EXAMPLE } from "./value-chain-examples";
import "./gallery.css";

/** Local Storage key for the prototype's TOM wheel. Use a different key per project. */
const STORAGE_KEY = "agile-infographics.tom-wheel.v1";
/** The theme colour is stored separately from the wheel content. */
const THEME_KEY = "agile-infographics.tom-wheel.theme.v1";
/** Local Storage key for the Methodology Flow content (appearance: `${key}.appearance`). */
const METHODOLOGY_KEY = "agile-infographics.methodology-flow.v1";
/** Local Storage key per Ecosystem Map example (appearance: `${key}.appearance`). */
const ecosystemKey = (example: string) => `agile-infographics.ecosystem-map.${example}.v1`;
/** Local Storage key for the Process Architecture example (appearance: `${key}.appearance`). */
const PROCESS_KEY = "agile-infographics.process-architecture.v1";
/** Local Storage key for the Value Chain & Capabilities example (appearance: `${key}.appearance`). */
const VALUE_CHAIN_KEY = "agile-infographics.value-chain-capabilities.v1";
/** Local Storage key for the Responsibility Matrix example (appearance: `${key}.appearance`). */
const RACI_KEY = "agile-infographics.responsibility-matrix.v1";
/** Local Storage key for the Risk Assessment Matrix example (appearance: `${key}.appearance`). */
const RISK_KEY = "agile-infographics.risk-assessment-matrix.v1";

/** The library's components. Each has its own page: #/<slug>. */
const COMPONENTS = [
  { slug: "tom-wheel", label: "TOM Wheel", asset: "01" },
  { slug: "methodology-flow", label: "Methodology Flow", asset: "02" },
  { slug: "ecosystem-map", label: "Ecosystem Map", asset: "03" },
  { slug: "process-architecture", label: "Process Architecture", asset: "04" },
  { slug: "value-chain-capabilities", label: "Value Chain & Capabilities", asset: "05" },
  { slug: "responsibility-matrix", label: "Responsibility Matrix", asset: "06" },
  { slug: "risk-assessment-matrix", label: "Risk Assessment Matrix", asset: "07" },
] as const;
type Slug = (typeof COMPONENTS)[number]["slug"];

/** Hash parts: #/<slug>/<sub-page>. */
const hashParts = () => window.location.hash.replace(/^#\/?/, "").split("/");

function readSlug(): Slug {
  const s = hashParts()[0];
  return COMPONENTS.find((c) => c.slug === s)?.slug ?? "tom-wheel";
}

function useHashSlug() {
  const [slug, setSlug] = useState<Slug>(readSlug);
  useEffect(() => {
    const onChange = () => setSlug(readSlug());
    window.addEventListener("hashchange", onChange);
    return () => window.removeEventListener("hashchange", onChange);
  }, []);
  return slug;
}

function Logo() {
  return (
    <svg className="gl-logo" viewBox="0 0 32 32" aria-hidden="true">
      <circle cx="16" cy="16" r="15" fill="#2b2a6e" />
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <path
          key={i}
          d="M16 4.5a11.5 11.5 0 0 1 9.96 5.75L19 14.27A4 4 0 0 0 16 12Z"
          fill={i % 2 ? "#c9c4ff" : "#8f86ff"}
          transform={`rotate(${i * 60} 16 16)`}
        />
      ))}
      <circle cx="16" cy="16" r="3.4" fill="#fff" />
    </svg>
  );
}

export function Gallery() {
  const slug = useHashSlug();
  useEffect(() => {
    document.title = `${COMPONENTS.find((c) => c.slug === slug)!.label} · Agile Infographics Library`;
  }, [slug]);

  return (
    <div className="gl">
      <header className="gl-header">
        <div className="gl-header-inner">
          <a className="gl-brand" href="#/tom-wheel">
            <Logo />
            <span>
              <span className="gl-brand-org">Agile</span>
              <span className="gl-brand-name">Infographics Library</span>
            </span>
          </a>
          <nav className="gl-nav" aria-label="Components">
            {COMPONENTS.map((c) => (
              <a key={c.slug} href={`#/${c.slug}`} className="gl-nav-link" aria-current={c.slug === slug ? "page" : undefined}>
                <span className="gl-nav-no">{c.asset}</span>
                {c.label}
              </a>
            ))}
          </nav>
          <span className="gl-version">Prototype v0.7</span>
        </div>
      </header>

      <main className="gl-main">
        {slug === "methodology-flow" ? (
          <MethodologyPage />
        ) : slug === "ecosystem-map" ? (
          <EcosystemPage />
        ) : slug === "process-architecture" ? (
          <ProcessPage />
        ) : slug === "value-chain-capabilities" ? (
          <ValueChainPage />
        ) : slug === "responsibility-matrix" ? (
          <RaciPage />
        ) : slug === "risk-assessment-matrix" ? (
          <RiskPage />
        ) : (
          <TomPage />
        )}
      </main>

      <footer className="gl-footer">
        All example content is fictional and for demonstration only. Independent Agile asset.
      </footer>
    </div>
  );
}

function MethodologyPage() {
  return (
    <>
      <section className="gl-intro">
        <p className="gl-kicker">Asset 02</p>
        <h1 className="gl-title">Methodology Flow &amp; Assessment Wheel</h1>
        <p className="gl-lede">
          A connected sequence of methodology steps leading to a circular set of assessment dimensions. Any number of
          steps and dimensions, any content, and a theme generated from one colour.
        </p>
      </section>
      <MethodologyFlowEditor defaultData={DEFAULT_METHODOLOGY} storageKey={METHODOLOGY_KEY} />
      <ul className="gl-tips" aria-label="How to interact">
        <li><kbd>Click</kbd> any text or icon to edit it</li>
        <li>Hover a step or dimension for <kbd>move</kbd> / <kbd>add</kbd> / <kbd>delete</kbd></li>
        <li><kbd>Enter</kbd> in a point adds the next point</li>
        <li>Change colours, type and layout under <kbd>Appearance</kbd></li>
      </ul>
    </>
  );
}

const readExample = () => ECOSYSTEM_EXAMPLES.find((e) => e.id === hashParts()[1]) ?? ECOSYSTEM_EXAMPLES[0];

/** The Ecosystem Map page: three example contexts, each editable or shown in display mode. */
function EcosystemPage() {
  const [example, setExample] = useState(readExample);
  const [view, setView] = useState<"edit" | "display">("edit");
  useEffect(() => {
    const onChange = () => setExample(readExample());
    window.addEventListener("hashchange", onChange);
    return () => window.removeEventListener("hashchange", onChange);
  }, []);

  return (
    <>
      <section className="gl-intro">
        <p className="gl-kicker">Asset 03</p>
        <h1 className="gl-title">Ecosystem &amp; Interfaces Map</h1>
        <p className="gl-lede">
          A central entity connected to any number of surrounding groups, each with its own items. Any content, any
          number of groups and items, and a layout that adapts to the data and the screen.
        </p>
      </section>
      <div className="gl-switcher">
        <nav className="gl-examples" aria-label="Examples">
          {ECOSYSTEM_EXAMPLES.map((e) => (
            <a key={e.id} href={`#/ecosystem-map/${e.id}`} className="gl-example" aria-current={e.id === example.id ? "page" : undefined}>
              {e.label}
            </a>
          ))}
        </nav>
        <div className="gl-view" role="group" aria-label="Mode">
          <button type="button" aria-pressed={view === "edit"} onClick={() => setView("edit")}>
            Edit
          </button>
          <button type="button" aria-pressed={view === "display"} onClick={() => setView("display")}>
            Display
          </button>
        </div>
      </div>
      <p className="gl-example-desc">{example.description}</p>
      <EcosystemMapEditor
        key={example.id}
        defaultData={example.data}
        defaultAppearance={example.appearance}
        storageKey={ecosystemKey(example.id)}
        readOnly={view === "display"}
      />
      <ul className="gl-tips" aria-label="How to interact">
        {view === "edit" ? (
          <>
            <li><kbd>Click</kbd> any text on the map to edit it</li>
            <li>Select a group for its <kbd>position</kbd>, <kbd>colour</kbd> and <kbd>connection</kbd></li>
            <li><kbd>Enter</kbd> in an item adds the next one; <kbd>Alt</kbd> + <kbd>↑</kbd> <kbd>↓</kbd> reorders</li>
            <li>Import or export the content as <kbd>JSON</kbd> under the map</li>
          </>
        ) : (
          <>
            <li><kbd>Click</kbd> a group to highlight it and its connection</li>
            <li><kbd>Tab</kbd> to a group, then <kbd>←</kbd> <kbd>→</kbd> to move, <kbd>Esc</kbd> to clear</li>
          </>
        )}
      </ul>
    </>
  );
}

/** The Process Architecture page: the four-level example, editable or in display mode. */
function ProcessPage() {
  const [view, setView] = useState<"edit" | "display">("edit");
  return (
    <>
      <section className="gl-intro">
        <p className="gl-kicker">Asset 04</p>
        <h1 className="gl-title">Process Architecture Map</h1>
        <p className="gl-lede">
          A four-level process hierarchy: value chains (L0), process groups (L1), processes (L2) and activities (L3). Select
          a group to see its processes, and a process to see its activities.
        </p>
      </section>
      <div className="gl-switcher">
        <p className="gl-example-desc">Sample data: a fictional IT service organisation with two value chains.</p>
        <div className="gl-view" role="group" aria-label="Mode">
          <button type="button" aria-pressed={view === "edit"} onClick={() => setView("edit")}>
            Edit
          </button>
          <button type="button" aria-pressed={view === "display"} onClick={() => setView("display")}>
            Display
          </button>
        </div>
      </div>
      <ProcessArchitectureEditor defaultData={PROCESS_EXAMPLE} storageKey={PROCESS_KEY} readOnly={view === "display"} />
      <ul className="gl-tips" aria-label="How to interact">
        {view === "edit" ? (
          <>
            <li><kbd>Click</kbd> a group, process or activity to select it and edit its details</li>
            <li><kbd>Click</kbd> any title or description to edit it</li>
            <li>Hover a node for <kbd>move</kbd> / <kbd>add</kbd> / <kbd>delete</kbd></li>
          </>
        ) : (
          <>
            <li><kbd>Click</kbd> a group, then a process, to drill down</li>
            <li><kbd>←</kbd> <kbd>→</kbd> move between items, <kbd>Esc</kbd> goes up one level</li>
          </>
        )}
      </ul>
    </>
  );
}

/** The Value Chain & Capabilities page: the six-stage example, editable or in display mode. */
function ValueChainPage() {
  const [view, setView] = useState<"edit" | "display">("edit");
  return (
    <>
      <section className="gl-intro">
        <p className="gl-kicker">Asset 05</p>
        <h1 className="gl-title">Value Chain &amp; Capabilities</h1>
        <p className="gl-lede">
          The stages through which an organisation delivers value, as connected chevrons, with the capabilities each stage
          requires. Any number of stages and capabilities, in a horizontal or a vertical layout.
        </p>
      </section>
      <div className="gl-switcher">
        <p className="gl-example-desc">Sample data: a fictional home-energy company with six stages.</p>
        <div className="gl-view" role="group" aria-label="Mode">
          <button type="button" aria-pressed={view === "edit"} onClick={() => setView("edit")}>
            Edit
          </button>
          <button type="button" aria-pressed={view === "display"} onClick={() => setView("display")}>
            Display
          </button>
        </div>
      </div>
      <ValueChainCapabilitiesEditor defaultData={VALUE_CHAIN_EXAMPLE} storageKey={VALUE_CHAIN_KEY} readOnly={view === "display"} />
      <ul className="gl-tips" aria-label="How to interact">
        <li>
          <kbd>Horizontal</kbd> / <kbd>Vertical</kbd> beside the title switch the layout
        </li>
        {view === "edit" ? (
          <>
            <li><kbd>Click</kbd> any title or description to edit it</li>
            <li>Select a stage or capability for its <kbd>icon</kbd>, <kbd>colour</kbd> and details</li>
            <li>Hover a capability to <kbd>move</kbd> it, even to another stage; <kbd>Undo</kbd> reverts any change</li>
          </>
        ) : (
          <>
            <li><kbd>Click</kbd> a stage or capability to highlight it</li>
            <li><kbd>←</kbd> <kbd>→</kbd> move between items, <kbd>Esc</kbd> clears the selection</li>
          </>
        )}
      </ul>
    </>
  );
}

/** The Responsibility Matrix page: the programme example, editable or in display mode. */
function RaciPage() {
  const [view, setView] = useState<"edit" | "display">("edit");
  return (
    <>
      <section className="gl-intro">
        <p className="gl-kicker">Asset 06</p>
        <h1 className="gl-title">Responsibility Matrix (RACI)</h1>
        <p className="gl-lede">
          Who is responsible, accountable, consulted and informed for each activity, grouped by process. Any roles,
          activities and codes, with role and process filters, assignment checks and a card view on phones.
        </p>
      </section>
      <div className="gl-switcher">
        <p className="gl-example-desc">Sample data: a fictional logistics company running a customer-portal programme.</p>
        <div className="gl-view" role="group" aria-label="Mode">
          <button type="button" aria-pressed={view === "edit"} onClick={() => setView("edit")}>
            Edit
          </button>
          <button type="button" aria-pressed={view === "display"} onClick={() => setView("display")}>
            Display
          </button>
        </div>
      </div>
      <ResponsibilityMatrixEditor defaultData={RACI_EXAMPLE} defaultAppearance={RACI_APPEARANCE} storageKey={RACI_KEY} readOnly={view === "display"} />
      <ul className="gl-tips" aria-label="How to interact">
        <li>
          <kbd>Click</kbd> a role to highlight its part in every activity; filter by process or search
        </li>
        {view === "edit" ? (
          <>
            <li><kbd>Click</kbd> any cell to pick its code; <kbd>Click</kbd> any name to edit it</li>
            <li>Hover a role, process or activity to <kbd>move</kbd>, <kbd>add</kbd> or <kbd>delete</kbd> it; <kbd>Undo</kbd> reverts any change</li>
          </>
        ) : (
          <>
            <li><kbd>←</kbd> <kbd>→</kbd> move between the role buttons, <kbd>Esc</kbd> clears the highlight</li>
            <li>On a phone, each activity becomes a card listing only the roles involved</li>
          </>
        )}
      </ul>
    </>
  );
}

const RACI_APPEARANCE = { showChecks: true } as const;

/** The Risk Assessment Matrix page: the smart-metering example, editable or in display mode. */
function RiskPage() {
  const [view, setView] = useState<"edit" | "display">("edit");
  return (
    <>
      <section className="gl-intro">
        <p className="gl-kicker">Asset 07</p>
        <h1 className="gl-title">Risk Assessment Matrix</h1>
        <p className="gl-lede">
          A risk register with an impact × likelihood heatmap and the details of each risk. Scales, scoring, severity
          thresholds, colours and wording are all configurable, for any project or industry.
        </p>
      </section>
      <div className="gl-switcher">
        <p className="gl-example-desc">Sample data: a fictional water utility's smart-metering programme.</p>
        <div className="gl-view" role="group" aria-label="Mode">
          <button type="button" aria-pressed={view === "edit"} onClick={() => setView("edit")}>
            Edit
          </button>
          <button type="button" aria-pressed={view === "display"} onClick={() => setView("display")}>
            Display
          </button>
        </div>
      </div>
      <RiskAssessmentMatrixEditor defaultData={RISK_EXAMPLE} storageKey={RISK_KEY} readOnly={view === "display"} />
      <ul className="gl-tips" aria-label="How to interact">
        <li>
          <kbd>Click</kbd> a heatmap cell or a severity to filter the register; <kbd>Click</kbd> a risk to see its details
        </li>
        {view === "edit" ? (
          <>
            <li>Edit the selected risk in its details: ratings re-score it immediately</li>
            <li>Hover a risk to <kbd>move</kbd>, <kbd>add</kbd> or <kbd>delete</kbd> it; scales and thresholds are under the matrix; <kbd>Undo</kbd> reverts any change</li>
          </>
        ) : (
          <>
            <li><kbd>←</kbd> <kbd>→</kbd> <kbd>↑</kbd> <kbd>↓</kbd> move between heatmap cells, <kbd>Esc</kbd> closes the details</li>
            <li>On a phone, each risk becomes a card with its details below it</li>
          </>
        )}
      </ul>
    </>
  );
}

/** The TOM wheel page (unchanged content). */
function TomPage() {
  const theme = useThemeColor(THEME_KEY);
  const { palette } = theme;
  // The stage around the wheel follows the generated palette too.
  const stageStyle = {
    "--gl-stage-from": palette.canvas,
    "--gl-stage-to": palette.canvasAlt,
    "--gl-stage-text": palette.onCanvas,
  } as CSSProperties;

  return (
    <>
        <section className="gl-intro">
          <p className="gl-kicker">Asset 01</p>
          <h1 className="gl-title">Target Operating Model Wheel</h1>
          <p className="gl-lede">
            An interactive, fully editable wheel for presenting the components of a Target Operating Model. Use any
            number of components — the wheel re-arranges itself automatically.
          </p>
        </section>

        <section className="gl-stage is-dark" style={stageStyle} aria-labelledby="gl-stage-title">
          <header className="gl-stage-head">
            <p className="gl-stage-kicker">Operating-model design</p>
            <h2 id="gl-stage-title" className="gl-stage-title">
              Generic TOM
            </h2>
            <p className="gl-stage-desc">
              Click any text to edit it. Add, remove and reorder components in the list, and pick a theme colour
              under the wheel. Changes are saved in this browser.
            </p>
          </header>
          <TomWheelEditor
            defaultData={DEFAULT_TOM}
            storageKey={STORAGE_KEY}
            theme={paletteToWheelTheme(palette)}
            themeColor={{ value: theme.color, onChange: theme.setColor, onReset: theme.reset, isDefault: theme.isDefault }}
            onReset={theme.reset}
          />
        </section>

        <ul className="gl-tips" aria-label="How to interact">
          <li><kbd>Click</kbd> a segment or list item to select it</li>
          <li><kbd>Click</kbd> any text or the icon to edit it</li>
          <li><kbd>Tab</kbd> into the wheel, then <kbd>←</kbd> <kbd>→</kbd> to move, <kbd>Enter</kbd> to select</li>
          <li><kbd>Alt</kbd> + <kbd>↑</kbd> <kbd>↓</kbd> on a list item to reorder</li>
        </ul>
    </>
  );
}
