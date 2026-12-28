import {App, Component, HeadingCache, MarkdownRenderer, MarkdownView, TFile} from "obsidian";
import {StickyHeadingSettings, topSpacePx} from "./settings";
import {headingPath, stickOffset} from "./stickyPath";
import {RowHeights} from "./rowHeights";
import {matchTextColumn} from "./textColumn";

const OBSIDIAN_STICKY_HEADING_CLASS = 'obsidian-sticky-heading';

/** Part of the reading view renderer that is missing from the public typings. */
interface PreviewSection {
	el?: HTMLElement;
	start?: { line?: number };
}

/**
 * The same sticky bar as HeadingPlugin.ts, but for reading mode.
 * Long notes are only partly present in the page, so the current heading comes from
 * the metadata cache + the scroll position, not from the headings that happen to be rendered.
 */
export class ReadingHeading extends Component {
	private app: App;
	private view: MarkdownView;
	private settings: StickyHeadingSettings;
	private stickyDom: HTMLElement;
	private content: Component | null = null;
	private file: TFile | null = null;
	private headings: HeadingCache[] = [];
	private renderedKey = '';
	private rowHeights: RowHeights;
	private frame = 0;
	/** Space at the top of the bar: on phones Obsidian's header floats over the note. */
	private inset = 0;

	constructor(app: App, view: MarkdownView, settings: StickyHeadingSettings) {
		super();
		this.app = app;
		this.view = view;
		this.settings = settings;
	}

	onload() {
		const host = this.view.previewMode.containerEl;
		this.stickyDom = host.createDiv({cls: [OBSIDIAN_STICKY_HEADING_CLASS, 'markdown-rendered']});
		this.stickyDom.createDiv({cls: `${OBSIDIAN_STICKY_HEADING_CLASS}_inner`});
		this.rowHeights = new RowHeights(this.stickyDom);
		this.registerDomEvent(host, 'scroll', () => this.schedule(), {capture: true, passive: true});

		const resize = new ResizeObserver(() => this.schedule());
		resize.observe(host);
		resize.observe(this.stickyDom);
		this.register(() => resize.disconnect());
		// The position restored after opening a note does not always fire a scroll event.
		this.registerInterval(window.setInterval(() => this.schedule(), 1000));
		this.schedule();
	}

	onunload() {
		cancelAnimationFrame(this.frame);
		this.frame = 0;
		this.stickyDom.remove();
	}

	schedule() {
		if (this.frame) return;
		this.frame = requestAnimationFrame(() => {
			this.frame = 0;
			this.update();
		});
	}

	private update() {
		const {view} = this;
		if (view.getMode() !== 'preview') return;
		const scroller = view.previewMode.containerEl.querySelector<HTMLElement>(':scope > .markdown-preview-view');
		if (!scroller || !scroller.clientHeight) return;

		if (view.file !== this.file) {
			this.file = view.file;
			this.headings = [];
		}
		this.inset = parseFloat(getComputedStyle(this.stickyDom).paddingTop) || 0;
		this.stickyDom.style.setProperty('--sticky-heading-scrollbar', `${scroller.offsetWidth - scroller.clientWidth}px`);
		matchTextColumn(this.stickyDom, scroller.querySelector<HTMLElement>(':scope > .markdown-preview-sizer'), 'reading');
		const found = this.findHeadings(scroller);
		if (found) this.headings = found;

		this.render();
	}

	/** Headings to show, or null when the position is not known yet (the note is still loading). */
	private findHeadings(scroller: HTMLElement): HeadingCache[] | null {
		const all = this.file && this.app.metadataCache.getFileCache(this.file)?.headings;
		if (!all || !all.length) return [];
		// Back at the very top: the real title is visible, so the bar is not needed.
		if (scroller.scrollTop <= 0) return [];

		const levels = all.map(h => h.level);
		const heightOf = (i: number) => this.rowHeights.get(all[i].level, all[i].heading);
		const offset = (i: number) => this.inset + stickOffset(levels, i, this.settings.stickyType, this.headings.length > 0, topSpacePx(this.settings), heightOf);
		const top = scroller.getBoundingClientRect().top;
		const sections = this.sectionsOnPage();
		const line = this.topLine(sections, top);
		if (line === null) return null;

		const lines = new Map(sections.map(s => [s.line, s.el] as [number, HTMLElement]));
		const distance = (i: number): number | null => {
			const el = lines.get(all[i].position.start.line);
			return el ? el.getBoundingClientRect().top - top : null;
		};

		let current = -1;
		while (current + 1 < all.length && all[current + 1].position.start.line <= line) current++;
		// The top of a note: the first line is "current", but its heading is still fully visible.
		for (let d = current >= 0 ? distance(current) : null; d !== null && d > offset(current); d = current >= 0 ? distance(current) : null) current--;
		// A heading that has already slid under the bar.
		for (let d = current + 1 < all.length ? distance(current + 1) : null; d !== null && d <= offset(current + 1); d = current + 1 < all.length ? distance(current + 1) : null) current++;

		return headingPath(levels, current, this.settings.stickyType).map(i => all[i]);
	}

	private sectionsOnPage(): { line: number, el: HTMLElement }[] {
		const renderer = (this.view.previewMode as unknown as { renderer?: { sections?: PreviewSection[] } }).renderer;
		const sections = renderer && Array.isArray(renderer.sections) ? renderer.sections : [];
		const result: { line: number, el: HTMLElement }[] = [];
		for (const s of sections) {
			if (s.el && s.el.isConnected && s.start && typeof s.start.line === 'number') result.push({line: s.start.line, el: s.el});
		}
		return result;
	}

	private topLine(sections: { line: number, el: HTMLElement }[], top: number): number | null {
		const line = this.view.previewMode.getScroll() as number | null;
		if (typeof line === 'number' && Number.isFinite(line)) return line;
		let last: number | null = null;
		for (const s of sections) {
			if (last !== null && s.el.getBoundingClientRect().top > top) break;
			last = s.line;
		}
		return last;
	}

	private jumpTo(line: number) {
		this.view.previewMode.applyScroll(line);
		if (!this.inset) return;
		// applyScroll puts the heading at the very top, which on phones is behind the header.
		requestAnimationFrame(() => {
			const section = this.sectionsOnPage().find(s => s.line === line);
			const scroller = section?.el.closest<HTMLElement>('.markdown-preview-view');
			if (section && scroller) scroller.scrollTop += section.el.getBoundingClientRect().top - scroller.getBoundingClientRect().top - this.inset;
		});
	}

	private render() {
		const key = JSON.stringify([this.file?.path, this.headings.map(h => [h.level, h.heading, h.position.start.line])]);
		if (key === this.renderedKey) return;
		this.renderedKey = key;

		if (this.content) this.removeChild(this.content);
		const content = this.content = this.addChild(new Component());
		const dom = createDiv({cls: `${OBSIDIAN_STICKY_HEADING_CLASS}_inner`});
		for (const h of this.headings) {
			const header = dom.createDiv({cls: ['HyperMD-header', `HyperMD-header-${h.level}`]});
			const headerContent = header.createDiv({cls: ['cm-header', `cm-header-${h.level}`]});
			headerContent.createDiv({cls: `${OBSIDIAN_STICKY_HEADING_CLASS}_level`, text: `h${h.level}`});
			const text = headerContent.createDiv({cls: `${OBSIDIAN_STICKY_HEADING_CLASS}_text`});
			void MarkdownRenderer.render(this.app, `${'#'.repeat(h.level)} ${h.heading}`, text, this.file?.path ?? '', content);
			header.addEventListener('click', () => this.jumpTo(h.position.start.line));
		}
		this.stickyDom.replaceChildren(dom);
	}
}
