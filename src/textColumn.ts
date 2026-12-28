/** Elements that are as wide as the text of the note, plain text first. */
const READING = [':scope > :is(.el-p, .el-h1, .el-h2, .el-h3, .el-h4, .el-h5, .el-h6)', ':scope > :is(.el-ul, .el-ol)'];
const EDITING = [':scope > .cm-line:not(.HyperMD-list-line, .HyperMD-quote, .HyperMD-codeblock)', ':scope > .cm-line'];

/**
 * Puts the headers over the text column of the note. The column is measured on the page, so it fits
 * any theme and any line width. Until there is text to measure, styles.css places the headers.
 */
export function matchTextColumn(stickyDom: HTMLElement, content: HTMLElement | null, mode: 'reading' | 'editing') {
	if (!content) return;
	for (const selector of mode === 'reading' ? READING : EDITING) {
		const line = content.querySelector<HTMLElement>(selector);
		const text = line?.getBoundingClientRect();
		if (!text || !text.width) continue;
		const left = text.left - stickyDom.getBoundingClientRect().left;
		setLength(stickyDom, '--clip-heading-left', left);
		setLength(stickyDom, '--clip-heading-width', text.width);
		stickyDom.classList.add('clip-heading-matched');
		return;
	}
}

function setLength(el: HTMLElement, name: string, value: number) {
	const old = parseFloat(el.style.getPropertyValue(name));
	if (!(Math.abs(old - value) < 0.1)) el.style.setProperty(name, `${value}px`);
}
