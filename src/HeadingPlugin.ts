import {EditorView, PluginValue, ViewPlugin, ViewUpdate} from "@codemirror/view";
import {syntaxTree} from "@codemirror/language";
import {StickyHeadingSettings, topSpacePx} from "./settings";
import {App, Component, MarkdownRenderer} from "obsidian";
import {headingPath, stickOffset} from "./stickyPath";
import {RowHeights} from "./rowHeights";
import {matchTextColumn} from "./textColumn";

const headingExp = /^HyperMD-header_HyperMD-header-(\d)$/
// 如果要修改的话，要同时修改css中的样式
const OBSIDIAN_STICKY_HEADING_CLASS = "obsidian-sticky-heading"
const CONTENT_CLASS = 'cm-content'


function getDistanceFromContentToScroller(view: EditorView) {
	const scroller = view.scrollDOM
	const contentContainer = view.scrollDOM.querySelector(`.${CONTENT_CLASS}`)
	let distance = 0;
	if (scroller == null || contentContainer == null) {
		return distance
	}

	let currentElement = contentContainer as HTMLElement;
	while (currentElement != null && currentElement != scroller) {
		distance += currentElement.offsetTop;
		currentElement = currentElement.offsetParent as HTMLElement;
	}
	return distance;
}


export function HeadingPlugin(settings: StickyHeadingSettings, app: App) {

	return ViewPlugin.fromClass(
		class HeadingViewPlugin implements PluginValue {
			stickyDom: HTMLElement
			view: EditorView
			headings: [number, string, number][]
			oldHeadings: [number, string, number][]
			settings: StickyHeadingSettings
			rowHeights: RowHeights

			constructor(view: EditorView) {
				let dom = document.createElement("div");
				dom.classList.add(OBSIDIAN_STICKY_HEADING_CLASS)
				dom.classList.add('markdown-rendered')
				this.stickyDom = dom
				this.rowHeights = new RowHeights(dom)

				this.view = view

				this.headings = []
				this.oldHeadings = []

				this.settings = settings

				this.updateStickyDom()
				this.init(view)
			}

			init(view: EditorView) {
				// add stickyDom to view.dom
				view.dom.appendChild(this.stickyDom)
				// register scroll event
				view.scrollDOM.addEventListener("scroll", this.handleScroll.bind(this))
				this.updateHeaders(view);
			}

			update(update: ViewUpdate) {
				if (update.docChanged || update.viewportChanged || update.heightChanged || update.geometryChanged) {
					this.updateHeaders(update.view);
				}
			}

			destroy() {
				this.stickyDom.remove()
			}

			handleScroll(event: Event) {
				this.updateHeaders(this.view)
			}

			updateStickyDom() {
				// create Fragment and add to stickyDom
				const dom = document.createElement("div")
				dom.classList.add(`${OBSIDIAN_STICKY_HEADING_CLASS}_inner`)

				this.headings.forEach(([level, text, line]) => {
					const header = document.createElement("div")
					header.classList.add("HyperMD-header", `HyperMD-header-${level}`)
					const headerContent = document.createElement("div")
					headerContent.classList.add("cm-header", `cm-header-${level}`)
					//append .obsidian-sticky-heading_level and .obsidian-sticky-heading_text
					const levelDom = document.createElement("div")
					levelDom.classList.add(`${OBSIDIAN_STICKY_HEADING_CLASS}_level`)
					levelDom.textContent = `h${level}`
					headerContent.appendChild(levelDom)
					const textDom = document.createElement("div")
					textDom.classList.add(`${OBSIDIAN_STICKY_HEADING_CLASS}_text`)

					MarkdownRenderer.render(app, text, textDom, '', new Component())

					// textDom.textContent = text
					headerContent.appendChild(textDom)
					header.appendChild(headerContent)
					dom.appendChild(header)

					header.addEventListener("click", () => {
						this.view.dispatch({ effects: EditorView.scrollIntoView(this.view.state.doc.line(line).from) })
					})
				})
				this.stickyDom.replaceChildren(dom)
			}

			updateHeaders(view?: EditorView) {
				let editorView = view || this.view
				if (editorView) {
					let headerChanged = false
					editorView.requestMeasure({
						read: () => {
							this.oldHeadings = this.headings
							const oldHeadingsJsonStr = JSON.stringify(this.headings)
							matchTextColumn(this.stickyDom, editorView.contentDOM, 'editing')
							this.findHeaders(editorView)
							if (this.oldHeadings.length !== this.headings.length || oldHeadingsJsonStr !== JSON.stringify(this.headings)) {
								headerChanged = true
							}
						},
						write: () => {
							headerChanged && this.updateStickyDom()
						}
					})

				}
			}

			findHeaders(view: EditorView): [number, string, number][] {
				const {scrollTop} = view.scrollDOM
				const type = settings.stickyType // prev , prevToH1
				// phones: the bar starts below the floating header
				const inset = parseFloat(getComputedStyle(this.stickyDom).paddingTop) || 0
				// position in the note that is level with the top of the bar
				const barTop = scrollTop - getDistanceFromContentToScroller(view) + inset
				// with prevToH1 a heading can get stuck lower, under its parents
				const lowest = barTop + topSpacePx(settings) + 4 + (type === "prevToH1" ? view.scrollDOM.clientHeight : 0)

				const found: [number, string, number][] = []
				const tops: number[] = []
				if (scrollTop > 0 && lowest > 0) {
					const lastElementBlockInfo = view.elementAtHeight(lowest)
					syntaxTree(view.state).iterate({
						from: 0,
						// 经测试，即使 form=0 ，下面的 iterate() 也会遍历到第一个 header，因此特殊处理一下
						to: lastElementBlockInfo.from,
						enter(node) {
							let regExpExecArray = headingExp.exec(node.name);
							if (regExpExecArray) {
								const level = Number(regExpExecArray[1])
								const text = view.state.sliceDoc(node.from, node.to).trim()
								const line = view.state.doc.lineAt(node.from).number;
								found.push([level, text, line])
								tops.push(view.lineBlockAt(node.from).top)
							}
						},
					});
				}

				const levels = found.map(([level]) => level)
				const barShown = this.oldHeadings.length > 0
				const heightOf = (i: number) => this.rowHeights.get(found[i][0], found[i][1])
				let current = -1
				while (current + 1 < found.length && tops[current + 1] <= barTop + stickOffset(levels, current + 1, type, barShown, topSpacePx(settings), heightOf)) current++
				const headings = headingPath(levels, current, type).map(i => found[i])
				this.headings = headings
				return headings
			}
		}
	)
}
