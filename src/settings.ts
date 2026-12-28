import {App, PluginSettingTab, Setting} from "obsidian";
import StickyHeadingPlugin from "../main";

export interface StickyHeadingSettings {
	stickyType: string;
	showLevelReading: boolean;
	showLevelEditing: boolean;
	showBottomBorder: boolean;
	topSpace: number;
}

export const DEFAULT_SETTINGS: StickyHeadingSettings = {
	stickyType: "prev",
	showLevelReading: false,
	showLevelEditing: true,
	showBottomBorder: true,
	topSpace: 3
}

/** The setting has no unit; one step is 2px. */
export function topSpacePx(settings: StickyHeadingSettings): number {
	return settings.topSpace * 2;
}

export class StickyHeadingSettingTab extends PluginSettingTab {
	plugin: StickyHeadingPlugin;

	constructor(app: App, plugin: StickyHeadingPlugin) {
		super(app, plugin);
		this.plugin = plugin;
	}

	display(): void {
		const {containerEl} = this;

		containerEl.empty();

		new Setting(containerEl)
			.setName('Headers')
			.setDesc('One header: only the section you are in. Nested headers: also the sections above it.')
			.addDropdown(dropdown => {
				dropdown.addOption('prev', 'One header');
				dropdown.addOption('prevToH1', 'Nested headers');
				dropdown.setValue(this.plugin.settings.stickyType);
				dropdown.onChange(async (value) => {
					this.plugin.settings.stickyType = value;
					await this.plugin.saveSettings(this.plugin.settings);
				});
			})

		new Setting(containerEl)
			.setName('Space from top')
			.setDesc('How far the headers are from the top edge. 0 is right at the edge, 3 is the default.')
			.addSlider(slider => {
				slider.setLimits(0, 10, 1);
				slider.setValue(this.plugin.settings.topSpace);
				slider.setDynamicTooltip();
				slider.onChange(async (value) => {
					this.plugin.settings.topSpace = value;
					await this.plugin.saveSettings(this.plugin.settings);
				});
			})

		new Setting(containerEl)
			.setName('Show heading level in reading mode')
			.setDesc('The small h1–h6 label next to the header.')
			.addToggle(toggle => {
				toggle.setValue(this.plugin.settings.showLevelReading);
				toggle.onChange(async (value) => {
					this.plugin.settings.showLevelReading = value;
					await this.plugin.saveSettings(this.plugin.settings);
				});
			})

		new Setting(containerEl)
			.setName('Show heading level in editing mode')
			.setDesc('The small h1–h6 label next to the header.')
			.addToggle(toggle => {
				toggle.setValue(this.plugin.settings.showLevelEditing);
				toggle.onChange(async (value) => {
					this.plugin.settings.showLevelEditing = value;
					await this.plugin.saveSettings(this.plugin.settings);
				});
			})

		new Setting(containerEl)
			.setName('Show bottom border')
			.setDesc('The thin line under the headers.')
			.addToggle(toggle => {
				toggle.setValue(this.plugin.settings.showBottomBorder);
				toggle.onChange(async (value) => {
					this.plugin.settings.showBottomBorder = value;
					await this.plugin.saveSettings(this.plugin.settings);
				});
			})
	}
}
