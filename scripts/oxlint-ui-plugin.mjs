// The `ui` oxlint JS plugin: the clauses of docs/agents/style-guide.md that a
// machine can judge and `@shadcn/lint` does not. `vite.config.ts` decides which
// files it runs on; its tests are tests/lint/ui-rules.test.ts. The rules every sibling
// project keeps are `sharedUiRules`, from the copy in oxlint-ui-rules.mjs.
//
// - `no-raw-form-element`: a raw form element where a ui component exists.
// - `alert-structure`: an `Alert` without its title and description.
// - `no-raw-page-title`: an `<h1>` where `PageHeader` belongs.
// - `no-bare-label`: `Label` where `FieldLabel` belongs.
// - `no-raw-table`: a `<table>` or the ui `Table` where `DataTable` belongs.
// - `no-raw-empty`: the ui `Empty` where `EmptyState` belongs.
// - `no-raw-form`: a `<form>` where `FormPage`, or for an exception `FormDialog`, belongs.
// - `no-status-column`: a list column headed `Estado`.
// - `use-archived-badge`: a `Badge` hand-written as a record's state (`Archivado`, `Activo`…).
// - `create-names-thing`: a create's submit button labelled with a bare verb.
// - `use-option-select`: shadcn's `Select` where `OptionSelect` belongs.
// - `no-menu-item-icon`: an icon in a menu item.

import { NATIVE_DATE_TYPES, sharedUiRules, stringAttribute } from "./oxlint-ui-rules.mjs";

const REPLACEMENTS = new Map([
  ["button", "Button"],
  ["fieldset", "FieldSet"],
  ["label", "FieldLabel"],
  ["legend", "FieldLegend"],
  ["select", "Select"],
  ["textarea", "Textarea"],
]);

const INPUT_REPLACEMENTS = new Map([
  ["checkbox", "Checkbox"],
  ["radio", "RadioGroup"],
]);

// The input types with no component here.
const UNREPLACED = new Set(["hidden", ...NATIVE_DATE_TYPES]);

// The ui component to use instead of the element, or none when it is not a form
// element, is a hidden input, which has no look, or is `no-native-date-input`'s to report.
function replacementFor(openingElement) {
  const element = openingElement.name.name;
  if (element !== "input") return REPLACEMENTS.get(element);
  const type = stringAttribute(openingElement, "type");
  if (UNREPLACED.has(type)) return undefined;
  return INPUT_REPLACEMENTS.get(type) ?? "Input";
}

// What lies between a value and the attribute it is: `{…}`, and a callback that
// returns the value, directly or from a branch.
const PASS_THROUGH = new Set([
  "JSXExpressionContainer",
  "ArrowFunctionExpression",
  "FunctionExpression",
  "ReturnStatement",
  "BlockStatement",
  "IfStatement",
  "ConditionalExpression",
  "LogicalExpression",
  "ParenthesizedExpression",
]);

// The node an element is the value of: an attribute when it is one, directly or
// as what a callback returns. An element held in a variable stops at the variable.
function jsxOwner(openingElement) {
  let node = openingElement.parent.parent;
  while (PASS_THROUGH.has(node?.type)) node = node.parent;
  return node;
}

// `<Button render={<button type="submit" />}>`, or a callback returning it: Base UI
// renders the element with the component's look, so the raw element is right.
function isRenderedByComponent(openingElement) {
  const owner = jsxOwner(openingElement);
  return owner?.type === "JSXAttribute" && owner.name.name === "render";
}

// `<input type="file" className="sr-only">` under a styled `<label>`: the element
// is only the picker behind a drop zone, so it has no look to drift. A
// `not-sr-only` under any variant (`sm:`, `focus:`) shows it again.
function isVisuallyHidden(openingElement) {
  const tokens = (stringAttribute(openingElement, "className") ?? "").split(/\s+/);
  return (
    tokens.includes("sr-only") && !tokens.some((token) => token.split(":").pop() === "not-sr-only")
  );
}

// A raw element with no look of its own to drift.
const isExempt = (openingElement) =>
  isRenderedByComponent(openingElement) || isVisuallyHidden(openingElement);

const noRawFormElement = {
  meta: {
    type: "suggestion",
    docs: {
      description: "Use the components under src/components/ui instead of raw form elements.",
    },
    messages: {
      raw: "Use {{replacement}} from #/components/ui instead of a raw <{{element}}>: the component owns the look, so a raw element drifts from it. If it is not there yet, add it with the shadcn CLI (docs/agents/shadcn.md).",
    },
    schema: [],
  },
  create(context) {
    return {
      JSXOpeningElement(node) {
        if (node.name.type !== "JSXIdentifier") return;
        const replacement = replacementFor(node);
        if (!replacement || isExempt(node)) return;
        const data = { element: node.name.name, replacement };
        context.report({ node, messageId: "raw", data });
      },
    };
  },
};

const ALERT_PARTS = ["AlertTitle", "AlertDescription"];

// Whitespace and `{/* comments */}` render nothing.
function isBlankChild(child) {
  return (
    (child.type === "JSXText" && child.value.trim() === "") ||
    (child.type === "JSXExpressionContainer" && child.expression.type === "JSXEmptyExpression")
  );
}

// A component the alert module does not export: a wrapper, which may render the parts.
const isWrapper = (name, alertImports) =>
  name.type !== "JSXIdentifier" || (/^[A-Z]/.test(name.name) && !alertImports.has(name.name));

// A prop, a fragment or a wrapper may bring the parts. Text and raw elements
// cannot: the parts are the alert's direct children, placed by its grid.
const hidesParts = (child, alertImports) =>
  child.type === "JSXExpressionContainer" ||
  child.type === "JSXFragment" ||
  (child.type === "JSXElement" && isWrapper(child.openingElement.name, alertImports));

// The parts the alert lacks, or none when a child hides from the rule what it brings.
function missingAlertParts(node, alertImports) {
  const children = node.children.filter((child) => !isBlankChild(child));
  if (children.some((child) => hidesParts(child, alertImports))) return [];
  const present = children.map((child) => alertImports.get(child.openingElement?.name.name));
  return ALERT_PARTS.filter((part) => !present.includes(part));
}

const alertStructure = {
  meta: {
    type: "suggestion",
    docs: {
      description: "An Alert has a title and a description.",
    },
    messages: {
      part: "Give the alert an {{part}}: the title says what is going on in a few words, the description the detail and what to do (style guide, Alerts).",
    },
    schema: [],
  },
  create(context) {
    // Each local name imported from the alert module, to its exported name.
    const alertImports = new Map();
    return {
      ImportDeclaration(node) {
        if (!node.source.value.endsWith("/components/ui/alert.tsx")) return;
        for (const specifier of node.specifiers) {
          alertImports.set(specifier.local.name, specifier.imported?.name);
        }
      },
      JSXElement(node) {
        const opening = node.openingElement;
        if (alertImports.get(opening.name.name) !== "Alert") return;
        for (const part of missingAlertParts(node, alertImports)) {
          context.report({ node: opening, messageId: "part", data: { part } });
        }
      },
    };
  },
};

const noRawPageTitle = {
  meta: {
    type: "suggestion",
    docs: {
      description: "A page's title comes from PageHeader.",
    },
    messages: {
      title:
        "Use PageHeader for the page's title: it keeps the title's size, the link to the page above and the actions in one place on every screen (style guide, Page shell).",
    },
    schema: [],
  },
  create(context) {
    return {
      JSXOpeningElement(node) {
        if (node.name.type === "JSXIdentifier" && node.name.name === "h1") {
          context.report({ node, messageId: "title" });
        }
      },
    };
  },
};

const noBareLabel = {
  meta: {
    type: "suggestion",
    docs: {
      description: "A field's label comes from the Field kit.",
    },
    messages: {
      label:
        "Use Field and FieldLabel from #/components/ui/field.tsx instead of Label: Field owns the spacing between a label, its input and its hint, so a hand-made wrapper drifts from it (style guide, Forms).",
    },
    schema: [],
  },
  create(context) {
    return {
      ImportDeclaration(node) {
        if (node.source.value.endsWith("/components/ui/label.tsx")) {
          context.report({ node, messageId: "label" });
        }
      },
    };
  },
};

const noRawTable = {
  meta: {
    type: "problem",
    docs: {
      description: "A list is a DataTable.",
    },
    messages: {
      table:
        "Use DataTable from #/components/data-table.tsx: it owns the toolbar, the 40 px rows and the pager, so a hand-made table drifts from it (style guide, Tables).",
    },
    schema: [],
  },
  create(context) {
    return {
      ImportDeclaration(node) {
        if (node.source.value.endsWith("/components/ui/table.tsx")) {
          context.report({ node, messageId: "table" });
        }
      },
      JSXOpeningElement(node) {
        if (node.name.name === "table") {
          context.report({ node, messageId: "table" });
        }
      },
    };
  },
};

const noRawEmpty = {
  meta: {
    type: "problem",
    docs: {
      description: "A page or a list with nothing to show is an EmptyState.",
    },
    messages: {
      empty:
        "Use EmptyState from #/components/empty-state.tsx: it owns the icon, the description and the action buttons, so a hand-made empty state drifts from it (style guide, Empty states).",
    },
    schema: [],
  },
  create(context) {
    return {
      ImportDeclaration(node) {
        if (node.source.value.endsWith("/components/ui/empty.tsx")) {
          context.report({ node, messageId: "empty" });
        }
      },
    };
  },
};

const noRawForm = {
  meta: {
    type: "problem",
    docs: {
      description: "A create or an edit is a FormPage.",
    },
    messages: {
      form: "Use FormPage from #/components/form-page.tsx, or for one of the style guide's exceptions FormDialog from #/components/form-dialog.tsx: they own the actions, the spinner and the refusals, so a hand-made form drifts from them (style guide, Form pages).",
    },
    schema: [],
  },
  create(context) {
    return {
      JSXOpeningElement(node) {
        if (node.name.name === "form") {
          context.report({ node, messageId: "form" });
        }
      },
    };
  },
};

const noStatusColumn = {
  meta: {
    type: "suggestion",
    docs: { description: "A list has no Estado column." },
    messages: {
      column:
        "Show the state as a Badge beside the name, in RowName's `status`, not in an Estado column (style guide, A state is a Badge beside the name).",
    },
    schema: [],
  },
  create(context) {
    return {
      Property(node) {
        if (isEstadoHeader(node)) {
          context.report({ node, messageId: "column" });
        }
      },
    };
  },
};

// `header: "Estado"`, a column's.
function isEstadoHeader(node) {
  const key = node.key?.name ?? node.key?.value;
  return key === "header" && node.value?.type === "Literal" && node.value.value === "Estado";
}

// The state words of a record that only `ArchivedBadge` may write, the old ones too.
const ARCHIVED_STATES = new Set([
  "Archivado",
  "Archivada",
  "Activo",
  "Activa",
  "Inactivo",
  "Inactiva",
]);

const useArchivedBadge = {
  meta: {
    type: "suggestion",
    docs: { description: "An archived state is ArchivedBadge." },
    messages: {
      badge:
        "Use ArchivedBadge from #/components/admin-form.tsx: it shows `Archivado` on an archived record and nothing on an active one, since a badge only shows a state out of the ordinary (style guide, Badges).",
    },
    schema: [],
  },
  create(context) {
    return {
      JSXElement(node) {
        if (node.openingElement.name.name !== "Badge") return;
        const words = node.children
          .filter((child) => child.type === "JSXText")
          .map((child) => child.value.trim())
          .join("");
        if (ARCHIVED_STATES.has(words)) {
          context.report({ node: node.openingElement, messageId: "badge" });
        }
      },
    };
  },
};

const BARE_VERBS = new Set(["Guardar", "Crear", "Agregar", "Registrar"]);

const createNamesThing = {
  meta: {
    type: "suggestion",
    docs: { description: "A create's submit button names what it makes." },
    messages: {
      label:
        "Name the thing on a create's submit button, as `Crear sede` or `Agregar cobertura`, not a bare verb (style guide, Form pages).",
    },
    schema: [],
  },
  create(context) {
    return {
      JSXOpeningElement(node) {
        const creates = node.attributes.some((item) => item.name?.name === "creates");
        const label = stringAttribute(node, "submitLabel");
        if (creates && BARE_VERBS.has(label)) {
          context.report({ node, messageId: "label" });
        }
      },
    };
  },
};

const useOptionSelect = {
  meta: {
    type: "problem",
    docs: { description: "A choice from a list is OptionSelect." },
    messages: {
      select:
        "Use OptionSelect from #/components/option-select.tsx, or the form kit's SelectField: it opens the list below the box, never over it aligned on the picked option (style guide, Forms).",
    },
    schema: [],
  },
  create(context) {
    return {
      ImportDeclaration(node) {
        if (node.source.value.endsWith("/components/ui/select.tsx")) {
          context.report({ node, messageId: "select" });
        }
      },
    };
  },
};

// `ArchiveIcon`, `Lucide…`: what lucide-react names its icons.
const isIconName = (name) => typeof name === "string" && /^[A-Z]\w*Icon$/.test(name);

// An element's children that are icons.
const iconsIn = (node) =>
  node.children.filter(
    (child) => child.type === "JSXElement" && isIconName(child.openingElement.name.name),
  );

const noMenuItemIcon = {
  meta: {
    type: "suggestion",
    docs: { description: "A menu item is text only." },
    messages: {
      icon: "A menu item is text only, with no icon: `Archivar` in red says enough (style guide, Form pages).",
    },
    schema: [],
  },
  create(context) {
    return {
      JSXElement(node) {
        if (node.openingElement.name.name !== "DropdownMenuItem") return;
        for (const icon of iconsIn(node)) {
          context.report({ node: icon.openingElement, messageId: "icon" });
        }
      },
    };
  },
};

export default {
  meta: { name: "ui" },
  rules: {
    ...sharedUiRules,
    "alert-structure": alertStructure,
    "create-names-thing": createNamesThing,
    "no-bare-label": noBareLabel,
    "no-menu-item-icon": noMenuItemIcon,
    "no-raw-form": noRawForm,
    "no-raw-empty": noRawEmpty,
    "no-raw-form-element": noRawFormElement,
    "no-raw-page-title": noRawPageTitle,
    "no-raw-table": noRawTable,
    "no-status-column": noStatusColumn,
    "use-archived-badge": useArchivedBadge,
    "use-option-select": useOptionSelect,
  },
};
