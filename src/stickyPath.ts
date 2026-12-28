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

/**
 * How far below the top of the bar a heading gets stuck: exactly where its own row will be, under its parents.
 * It must not depend on what the bar shows right now. If it did, a new heading would change the height of the bar,
 * the height would change the heading, and the bar would flicker.
 */
export function stickOffset(levels: number[], index: number, stickyType: string, barShown: boolean, topSpace: number, heightOf: (index: number) => number): number {
	// The first heading waits until it has left the top edge.
	const base = barShown || index > 0 ? topSpace + 4 : -10;
	return headingPath(levels, index, stickyType).slice(0, -1).reduce((sum, parent) => sum + heightOf(parent), base);
}
