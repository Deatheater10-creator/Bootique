// Versions of the costume. Every painted front view is kept in state.versions;
// selecting one only changes state.current (no AI call).
import { t } from '../../content/copy.js';

/** Store over `state.versions` / `state.current`. */
export function createVersions(state) {
  if (!Array.isArray(state.versions)) state.versions = [];
  if (typeof state.current !== 'number') state.current = -1;
  return {
    /** Adds a version, makes it current and returns its index. */
    add({ concept, paintToken, image, alteration = null }) {
      state.versions.push({ concept, paintToken, image, alteration });
      state.current = state.versions.length - 1;
      return state.current;
    },
    get(i) { return state.versions[i] || null; },
    current() { return state.versions[state.current] || null; },
    count() { return state.versions.length; },
    /** Makes version i current. Returns it, or null when i is not a version. */
    select(i) {
      const v = state.versions[i];
      if (!v) return null;
      state.current = i;
      return v;
    },
    reset() { state.versions = []; state.current = -1; },
  };
}

/** Renders one real button per version into `container`. */
export function renderVersionList(container, state, { onSelect, prefix = 'tailor' } = {}) {
  container.replaceChildren();
  if (state.versions.length === 0) { container.hidden = true; return; }
  container.hidden = false;
  const heading = document.createElement('p');
  heading.className = 'versions-label';
  heading.textContent = t(`${prefix}.versions.label`);
  const list = document.createElement('div');
  list.className = 'versions-list';
  state.versions.forEach((v, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'version-btn';
    b.dataset.version = String(i);
    b.textContent = `${t(`${prefix}.version`)} ${i + 1}`;
    b.setAttribute('aria-pressed', i === state.current ? 'true' : 'false');
    b.addEventListener('click', () => onSelect?.(i));
    list.append(b);
  });
  container.append(heading, list);
}
