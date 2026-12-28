/** Indexes of the headings to show: the current one, or (prevToH1) the current one with its parents. */
export function headingPath(levels: number[], current: number, stickyType: string): number[] {
	if (current < 0) return [];
	if (stickyType !== 'prevToH1') return [current];
	const path: number[] = [];
	let level = Number.MAX_SAFE_INTEGER;
	for (let i = current; i >= 0; i--) {
		if (levels[i] < level) {
			path.unshift(i);
			level = levels[i];
		}
	}
	return path;
}

/** Space above and below the rows, and the height of one line. Same values as in styles.css. */
const PADDING = 6;
const LINE = 24;

/** Where a heading of the note is on screen, measured from the top of the bar. */
export interface HeadingPosition {
	top: number;
	lineHeight: number;
}

/**
 * Has the heading reached its own place in the bar, under its parents? It gets stuck when its text is level with
 * its row, so it stays where it is and only its size changes.
 * This must not depend on what the bar shows right now. If it did, a new heading would change the height of the bar,
 * the height would change the heading, and the bar would flicker.
 */
export function isStuck(levels: number[], index: number, stickyType: string, position: HeadingPosition, heightOf: (index: number) => number): boolean {
	const slot = headingPath(levels, index, stickyType).slice(0, -1).reduce((sum, parent) => sum + heightOf(parent), PADDING);
	return position.top + position.lineHeight / 2 <= slot + LINE / 2;
}

/** How many rows stay when the next heading arrives. The rows below them get pushed out. */
export function rowsToKeep(levels: number[], current: number, stickyType: string): number {
	if (current < 0) return 0;
	const next = current + 1 < levels.length ? current + 1 : current;
	const length = headingPath(levels, next, stickyType).length - 1;
	return next === current ? length + 1 : length;
}

/** Moves the lower edge of the bar, and the rows that will be replaced, up with the next heading. */
export function pushRows(inner: HTMLElement, nextTop: number | null) {
	const pushed = inner.querySelector<HTMLElement>('.clip-heading-pushed');
	if (!pushed) return;
	const kept = pushed.offsetTop - PADDING;
	const bottom = pushed.offsetTop + pushed.offsetHeight + PADDING + 1;
	const max = pushed.offsetHeight + PADDING + (kept > 0 ? 0 : PADDING);
	const push = nextTop === null ? 0 : Math.min(Math.max(bottom - nextTop, 0), max);
	inner.style.setProperty('--clip-heading-push', `${push}px`);
}
