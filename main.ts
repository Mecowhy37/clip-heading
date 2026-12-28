import {MarkdownView, Plugin} from 'obsidian';
import {HeadingPlugin} from "./src/HeadingPlugin";
import {ReadingHeading} from "./src/ReadingHeading";
import {resetRowHeights} from "./src/rowHeights";
import {DEFAULT_SETTINGS, StickyHeadingSettings, StickyHeadingSettingTab, topSpacePx} from "./src/settings";


export default class StickyHeadingPlugin extends Plugin {
	settings: StickyHeadingSettings;
	readingBars = new Map<MarkdownView, ReadingHeading>();

	async onload() {
		await this.loadSettings();
		this.applyDisplaySettings();
		this.addSettingTab(new StickyHeadingSettingTab(this.app, this));

		this.registerEditorExtension([HeadingPlugin(this.settings,this.app)])

		const refresh = () => this.refreshReadingBars();
		this.registerEvent(this.app.workspace.on('layout-change', refresh));
		this.registerEvent(this.app.workspace.on('active-leaf-change', refresh));
		this.registerEvent(this.app.workspace.on('file-open', refresh));
		this.registerEvent(this.app.metadataCache.on('changed', refresh));
		this.app.workspace.onLayoutReady(refresh);

		// Long headings wrap differently with another font or theme.
		const remeasure = () => {
			resetRowHeights();
			refresh();
		};
		this.registerEvent(this.app.workspace.on('css-change', remeasure));
		document.fonts.addEventListener('loadingdone', remeasure);
		this.register(() => document.fonts.removeEventListener('loadingdone', remeasure));
	}

	onunload() {
		this.readingBars.clear();
		document.body.classList.remove('clip-heading-no-level-reading', 'clip-heading-no-level-editing', 'clip-heading-no-border');
		document.body.style.removeProperty('--clip-heading-top-space');
	}

	applyDisplaySettings() {
		document.body.classList.toggle('clip-heading-no-level-reading', !this.settings.showLevelReading);
		document.body.classList.toggle('clip-heading-no-level-editing', !this.settings.showLevelEditing);
		document.body.classList.toggle('clip-heading-no-border', !this.settings.showBottomBorder);
		document.body.style.setProperty('--clip-heading-top-space', `${topSpacePx(this.settings)}px`);
	}

	/** One bar per open note; bars of closed notes are removed. */
	refreshReadingBars() {
		const open = new Set<MarkdownView>();
		this.app.workspace.iterateAllLeaves(leaf => {
			if (leaf.view instanceof MarkdownView) open.add(leaf.view);
		});
		this.readingBars.forEach((bar, view) => {
			if (open.has(view)) return;
			this.removeChild(bar);
			this.readingBars.delete(view);
		});
		open.forEach(view => {
			const bar = this.readingBars.get(view);
			if (bar) bar.schedule();
			else this.readingBars.set(view, this.addChild(new ReadingHeading(this.app, view, this.settings)));
		});
	}

	async loadSettings() {
		const data = await this.loadData();
		this.settings = Object.assign({}, DEFAULT_SETTINGS, data);
	}

	async saveSettings(settings: any) {
		Object.assign(this.settings, settings)
		this.applyDisplaySettings();
		await this.saveData(this.settings);
		this.refreshReadingBars();
	}
}
