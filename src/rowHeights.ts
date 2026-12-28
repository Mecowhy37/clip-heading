/** Height of a one-line row (1.5rem in styles.css), used when a row cannot be measured. */
const DEFAULT_ROW_HEIGHT = 24;
const CLASS = 'obsidian-sticky-heading';

let version = 0;

/** Call when fonts or styles change: every bar measures its rows again. */
export function resetRowHeights() {
	version++;
}

/** Heading as it reads on screen, without Markdown marks. */
function plainText(heading: string): string {
	return heading
		.replace(/^#{1,6}\s+/, '')
		.replace(/!?\[\[(?:[^\]|]*\|)?([^\]]*)]]/g, '$1')
		.replace(/!?\[([^\]]*)]\([^)]*\)/g, '$1')
		.replace(/<[^>]+>/g, '')
		.replace(/\*\*|__|==|~~|[*`]/g, '')
		.trim();
}

/**
 * How high the row of a heading is, long headings wrap to more lines.
 * The height is measured on a hidden copy and depends only on the heading and the width of the bar,
 * never on what the bar shows at the moment. That is what keeps the bar from flickering.
 */
export class RowHeights {
	private stickyDom: HTMLElement;
	private cache = new Map<string, number>();
	private cacheKey = '';

	constructor(stickyDom: HTMLElement) {
		this.stickyDom = stickyDom;
	}

	get(level: number, heading: string): number {
		const inner = this.stickyDom.querySelector<HTMLElement>(`.${CLASS}_inner`);
		const width = inner?.clientWidth;
		if (!inner || !width) return DEFAULT_ROW_HEIGHT;

		const cacheKey = `${version}/${width}`;
		if (cacheKey !== this.cacheKey) {
			this.cacheKey = cacheKey;
			this.cache.clear();
		}
		const id = `${level} ${heading}`;
		let height = this.cache.get(id);
		if (height === undefined) {
			height = this.measure(inner, width, level, heading) || DEFAULT_ROW_HEIGHT;
			this.cache.set(id, height);
		}
		return height;
	}

	private measure(inner: HTMLElement, width: number, level: number, heading: string): number {
		const doc = this.stickyDom.ownerDocument;
		const add = (parent: HTMLElement, tag: string, cls: string) => {
			const el = parent.appendChild(doc.createElement(tag));
			el.className = cls;
			return el;
		};
		const copy = inner.cloneNode(false) as HTMLElement;
		Object.assign(copy.style, {position: 'absolute', visibility: 'hidden', width: `${width}px`, maxWidth: 'none'});
		const row = add(copy, 'div', `HyperMD-header HyperMD-header-${level}`);
		const content = add(row, 'div', `cm-header cm-header-${level}`);
		add(content, 'div', `${CLASS}_level`).textContent = `h${level}`;
		add(add(content, 'div', `${CLASS}_text`), `h${level}`, '').textContent = plainText(heading);

		this.stickyDom.appendChild(copy);
		const height = row.offsetHeight;
		copy.remove();
		return height;
	}
}
