import {EditorView, PluginValue, ViewPlugin, ViewUpdate} from "@codemirror/view";
import {syntaxTree} from "@codemirror/language";
import {StickyHeadingSettings} from "./settings";
import {App, Component, MarkdownRenderer} from "obsidian";
import {HeadingPosition, headingPath, isStuck, pushRows, rowsToKeep} from "./stickyPath";
import {RowHeights} from "./rowHeights";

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
			/** Rows that stay when the next heading arrives, and where that heading is now. */
			keep = 0
			nextTop: number | null = null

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
				if (update.docChanged || update.viewportChanged || update.heightChanged) {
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

				const pushed = document.createElement("div")
				pushed.classList.add("clip-heading-pushed")
				const pushedRows = pushed.appendChild(document.createElement("div"))

				this.headings.forEach(([level, text, line], i) => {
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
					const rows = i < this.keep ? dom : pushedRows
					rows.appendChild(header)

					header.addEventListener("click", () => {
						this.view.dispatch({ effects: EditorView.scrollIntoView(this.view.state.doc.line(line).from) })
					})
				})
				dom.appendChild(pushed)
				this.stickyDom.replaceChildren(dom)
			}

			updateHeaders(view?: EditorView) {
				let editorView = view || this.view
				if (editorView) {
					let headerChanged = false
					editorView.requestMeasure({
						read: () => {
							this.oldHeadings = this.headings
							const oldHeadingsJsonStr = JSON.stringify([this.keep, this.headings])
							this.findHeaders(editorView)
							if (this.oldHeadings.length !== this.headings.length || oldHeadingsJsonStr !== JSON.stringify([this.keep, this.headings])) {
								headerChanged = true
							}
						},
						write: () => {
							headerChanged && this.updateStickyDom()
							const inner = this.stickyDom.querySelector<HTMLElement>(`.${OBSIDIAN_STICKY_HEADING_CLASS}_inner`)
							if (inner) pushRows(inner, this.nextTop)
						}
					})

				}
			}

			/** Where the text of a heading is on screen, measured from the top of the bar. */
			headingPosition(view: EditorView, line: number, estimate: number, inset: number): HeadingPosition {
				const {from} = view.state.doc.line(line)
				if (estimate > -200 && from >= view.viewport.from && from <= view.viewport.to) {
					const {node} = view.domAtPos(from)
					const el = (node instanceof HTMLElement ? node : node.parentElement)?.closest<HTMLElement>(".cm-line")
					if (el) {
						const style = getComputedStyle(el)
						return {
							top: el.getBoundingClientRect().top + (parseFloat(style.paddingTop) || 0) - view.scrollDOM.getBoundingClientRect().top - inset,
							lineHeight: parseFloat(style.lineHeight) || parseFloat(style.fontSize) * 1.2,
						}
					}
				}
				return {top: estimate, lineHeight: 24}
			}

			findHeaders(view: EditorView): [number, string, number][] {
				const {scrollTop} = view.scrollDOM
				const type = settings.stickyType // prev , prevToH1
				// phones: the bar starts below the floating header
				const inset = parseFloat(getComputedStyle(this.stickyDom).paddingTop) || 0
				// position in the note that is level with the top of the bar
				const barTop = scrollTop - getDistanceFromContentToScroller(view) + inset
				// everything down to the bottom of the screen: the next heading pushes the bar before it gets stuck
				const lowest = barTop + view.scrollDOM.clientHeight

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
				const heightOf = (i: number) => this.rowHeights.get(found[i][0], found[i][1])
				const position = (i: number): HeadingPosition => this.headingPosition(view, found[i][2], tops[i] - barTop, inset)
				let current = -1
				while (current + 1 < found.length && isStuck(levels, current + 1, type, position(current + 1), heightOf)) current++
				this.keep = rowsToKeep(levels, current, type)
				this.nextTop = current + 1 < found.length ? position(current + 1).top : null
				const headings = headingPath(levels, current, type).map(i => found[i])
				this.headings = headings
				return headings
			}
		}
	)
}
