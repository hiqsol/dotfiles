// The machines' order, set by dragging their names in the sidebar. The app itself always
// lists this computer first, then machines by name, so everything that shows or
// numbers spaces sorts them through here (extra-keys has its own copy of the sort).
import { setShared, shared, spaces } from "herdr";

const KEY = "machines.order"; // machine names, "" for this computer
const saved = () => { const v = shared(KEY); return Array.isArray(v) ? v : []; };

// Machine names (null: this computer) in order; ones never dragged come last, by name.
export function sortMachines(names) {
  const order = saved();
  const rank = name => { const i = order.indexOf(name ?? ""); return i < 0 ? (name ? order.length : -1) : i; };
  return [...names].sort((a, b) => rank(a) - rank(b) || (a ?? "").localeCompare(b ?? ""));
}

// Machines that aren't listed now keep their place.
export function moveMachine(from, to, names) {
  const order = sortMachines(new Set([...names, ...saved().map(name => name || null)]));
  const at = order.indexOf(from), target = order.indexOf(to);
  if (at < 0 || target < 0 || at === target) return;
  order.splice(target, 0, order.splice(at, 1)[0]);
  setShared(KEY, order.map(name => name ?? ""));
}

// Spaces as the sidebar shows and numbers them.
export function orderedSpaces(list = spaces()) {
  const rank = new Map(sortMachines(new Set(list.map(s => s.machine ?? null))).map((name, i) => [name, i]));
  return [...list].sort((a, b) => rank.get(a.machine ?? null) - rank.get(b.machine ?? null));
}
