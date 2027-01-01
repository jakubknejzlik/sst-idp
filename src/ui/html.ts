const ENTITIES: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };

/** Markup that is already safe to insert. Everything else is escaped by `html`. */
export class Markup {
  constructor(private readonly value: string) {}
  toString() { return this.value; }
}
type Child = Markup | string | number | boolean | null | undefined | Child[];

function render(child: Child): string {
  if (Array.isArray(child)) return child.map(render).join("");
  if (child instanceof Markup) return child.toString();
  if (child === null || child === undefined || child === false || child === true) return "";
  return String(child).replace(/[&<>"']/g, character => ENTITIES[character]);
}

export function html(strings: TemplateStringsArray, ...children: Child[]): Markup {
  return new Markup(strings.reduce((result, string, index) => result + render(children[index - 1]) + string));
}
