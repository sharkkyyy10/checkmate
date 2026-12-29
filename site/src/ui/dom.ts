type Child = Node | string | number | null | undefined | false;
type Props<K extends keyof HTMLElementTagNameMap> = {
  readonly class?: string;
  readonly on?: Partial<{ [E in keyof HTMLElementEventMap]: (event: HTMLElementEventMap[E]) => void }>;
  readonly attrs?: Readonly<Record<string, string | number | boolean>>;
} & Partial<Omit<HTMLElementTagNameMap[K], "children" | "style" | "className" | "attributes">>;

function append(node: Element, children: readonly Child[]): void {
  for (const child of children)
    if (child !== null && child !== undefined && child !== false)
      node.append(typeof child === "number" ? String(child) : child);
}

function setAttributes(node: Element, attributes: Readonly<Record<string, string | number | boolean>>): void {
  for (const [name, value] of Object.entries(attributes))
    if (value !== false) node.setAttribute(name, value === true ? "" : String(value));
}

/** Creates an element. Text always goes through text nodes, so pasted content can't become markup. */
export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Props<K> = {} as Props<K>,
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  const { class: className, on, attrs, ...rest } = props;
  if (className) node.className = className;
  if (attrs) setAttributes(node, attrs);
  Object.assign(node, rest);
  for (const [type, listener] of Object.entries(on ?? {}))
    node.addEventListener(type, listener as EventListener);
  append(node, children);
  return node;
}

export function svg(
  tag: string,
  attributes: Readonly<Record<string, string | number | boolean>> = {},
  ...children: Child[]
): SVGElement {
  const node = document.createElementNS("http://www.w3.org/2000/svg", tag);
  setAttributes(node, attributes);
  append(node, children);
  return node;
}

let counter = 0;
export const uid = (prefix: string) => `${prefix}-${++counter}`;

/** A labelled form control; the label sits above it. */
export function field(label: string, control: HTMLElement, hint?: string): HTMLElement {
  control.id ||= uid("f");
  const note = hint ? h("small", { id: uid("hint") }, hint) : null;
  if (note) control.setAttribute("aria-describedby", note.id);
  return h("div", { class: "field" }, h("label", { htmlFor: control.id }, label), control, note);
}
