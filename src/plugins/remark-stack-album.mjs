/// <reference types="mdast" />
import { visit } from "unist-util-visit";

/**
 * FlatPaper 堆叠相册 / 悬停翻牌 / 赞赏名单（移植自 hexo-theme-flatpaper）。
 *
 * 三种标签（各自独占一行，前后空行更安全）：
 *
 *   {% stackalbum 480,480 %}
 *   ![说明](/images/a.webp)
 *   ![说明](/images/b.webp "h")
 *   ![说明](/images/c.webp "v")
 *   {% endstackalbum %}
 *
 *     · 参数是「宽,高」，可省略（默认 480,480）。
 *     · 图片 title 写 h / v 指定横卡 / 竖卡；不写则由脚本按图片自身
 *       宽高比判断，所以漏写不会错。
 *
 *   {% stackalbumnav %}
 *   名字 | 链接 | 封面图
 *   名字 | 封面图
 *   {% endstackalbumnav %}
 *
 *     · 小一号的牌堆配一列名字，悬停 / Tab 聚焦把对应封面翻到顶层。
 *     · 三列 = 名字 / 链接 / 封面；两列 = 名字 / 封面（不可点）。
 *
 *   {% rewardlist %}
 *   小明 | ¥100 | 2026-08-14
 *   李华 | ¥50 | 2026-08-09 | /images/avatar.webp
 *   {% endrewardlist %}
 *
 *     · 列：名字 | 金额 | 日期 | 头像（后三列都可省）。
 *     · 金额徽章的颜色由脚本按面额自动挑档位。
 *
 * 设计原则与主题一致：**出厂是普通 HTML，JS 才让它变成牌堆**。
 * 所以这里输出的就是普通 div + 图片，禁用 JS 时读者看到的是一组正常
 * 图片；脚本挂不上的时候最坏结果也只是「没堆起来」，不会是空白。
 */

const TAG = /^\{%\s*(stackalbum|stackalbumnav|rewardlist|endstackalbum|endstackalbumnav|endrewardlist)\b([^%]*)%\}$/;

function textOf(node) {
	if (!node) return "";
	if (typeof node === "string") return node;
	if (node.type === "text" || node.type === "inlineCode") return node.value || "";
	if (!node.children) return "";
	return node.children.map(textOf).join("");
}

// 标签必须独占一行，否则会和正文粘在一起（比如句子里提到标签写法时）
function tagOf(node) {
	if (!node || node.type !== "paragraph") return null;
	if (!node.children || node.children.length === 0) return null;
	const raw = textOf(node).trim();
	const match = raw.match(TAG);
	if (!match) return null;
	// 段落里混了图片 / 强调 / 链接就不是纯标签行了
	const onlyText = node.children.every(
		(child) => child.type === "text" || child.type === "inlineCode",
	);
	if (!onlyText) return null;
	return { name: match[1], args: (match[2] || "").trim() };
}

function esc(value) {
	return String(value == null ? "" : value)
		.replace(/&/g, "&amp;")
		.replace(/</g, "&lt;")
		.replace(/>/g, "&gt;")
		.replace(/"/g, "&quot;");
}

function px(value, fallback) {
	const num = parseFloat(String(value || "").replace(/[^\d.]/g, ""));
	return Number.isFinite(num) && num > 0 ? Math.round(num) : fallback;
}

function imageHtml(node, orient) {
	const src = node.url || "";
	if (!src) return "";
	const alt = node.alt || "";
	const orientClass = orient ? ` fp-stack__card--${orient}` : "";
	const orientAttr = orient ? ` data-orient="${orient}"` : "";
	return (
		`<div class="fp-stack__card${orientClass}"${orientAttr}>` +
		`<img class="fp-stack__img no-paper-frame no-zoom" src="${esc(src)}" alt="${esc(alt)}" ` +
		`loading="lazy" decoding="async" draggable="false" referrerpolicy="no-referrer">` +
		`</div>`
	);
}

function orientOf(node) {
	const title = (node.title || "").trim().toLowerCase();
	return title === "h" || title === "v" ? title : "";
}

// 收集块内的图片：正文里写成 ![](…) 会被解析成 paragraph > image
function collectImages(nodes) {
	const images = [];
	for (const node of nodes) {
		if (node.type === "paragraph") {
			for (const child of node.children || []) {
				if (child.type === "image") images.push(child);
			}
		} else if (node.type === "image") {
			images.push(node);
		}
	}
	return images;
}

function linesOf(nodes) {
	const lines = [];
	for (const node of nodes) {
		if (node.type !== "paragraph") continue;
		const raw = textOf(node).trim();
		if (!raw) continue;
		// 一行一条，允许作者用软换行把多条写在同一个段落里
		for (const line of raw.split(/\r?\n/)) {
			const value = line.trim();
			if (value) lines.push(value);
		}
	}
	return lines;
}

function cells(line) {
	return line.split("|").map((part) => part.trim());
}

function buildStackAlbum(args, inner) {
	const parts = args.split(/[,\s]+/).filter(Boolean);
	const width = px(parts[0], 480);
	const height = px(parts[1], 480);
	const images = collectImages(inner);
	if (!images.length) return "";
	const cards = images.map((img) => imageHtml(img, orientOf(img))).join("");
	return (
		`<div class="fp-stack" role="group" aria-label="堆叠相册" ` +
		`style="--fp-stack-w: ${width}px; --fp-stack-h: ${height}px">${cards}</div>`
	);
}

function buildStackNav(_args, inner) {
	const rows = linesOf(inner)
		.map(cells)
		.filter((row) => row.length >= 2 && row[0] && row[row.length - 1]);
	if (!rows.length) return "";

	const entries = rows.map((row) => {
		// 三列 = 名字 / 链接 / 封面；两列 = 名字 / 封面
		if (row.length >= 3) {
			return { name: row[0], href: row[1], cover: row[2] };
		}
		return { name: row[0], href: "", cover: row[1] };
	});

	const cards = entries
		.map(
			(entry, index) =>
				`<div class="fp-stack__card fp-stack__card--h" data-orient="h">` +
				`<img class="fp-stack__img no-paper-frame no-zoom" src="${esc(entry.cover)}" ` +
				`alt="${esc(entry.name)}" loading="lazy" decoding="async" ` +
				`draggable="false" referrerpolicy="no-referrer">` +
				`</div>`,
		)
		.join("");

	const items = entries
		.map((entry, index) => {
			const label = esc(entry.name);
			const inner_ = entry.href
				? `<a class="fp-stacknav__link" href="${esc(entry.href)}" target="_blank" rel="noopener" data-fp-stack-index="${index}">${label}</a>`
				: `<span class="fp-stacknav__link" data-fp-stack-index="${index}">${label}</span>`;
			return `<li>${inner_}</li>`;
		})
		.join("");

	return (
		`<div class="fp-stacknav">` +
		`<div class="fp-stack fp-stack--nav" role="group" aria-label="封面预览" ` +
		`style="--fp-stack-w: 160px; --fp-stack-h: 160px">${cards}</div>` +
		`<ul class="fp-stacknav__list">${items}</ul>` +
		`</div>`
	);
}

function buildRewardList(_args, inner) {
	const rows = linesOf(inner)
		.map(cells)
		.filter((row) => row.length && row[0]);
	if (!rows.length) return "";

	const items = rows
		.map((row, index) => {
			const name = row[0];
			const amount = (row[1] || "").trim();
			const date = (row[2] || "").trim();
			const avatar = (row[3] || "").trim();
			const paper = `reward-list__item--p${(index % 5) + 1}`;

			const avatarHtml = avatar
				? `<img class="reward-list__avatar no-zoom" src="${esc(avatar)}" alt="" loading="lazy" decoding="async">`
				: `<span class="reward-list__avatar reward-list__avatar--text" aria-hidden="true">${esc(Array.from(name)[0] || "?")}</span>`;

			const amountHtml = amount
				? `<span class="reward-list__amount">${esc(amount)}</span>`
				: `<span></span>`;
			const dateHtml = date ? `<time class="reward-list__date">${esc(date)}</time>` : "";

			return (
				`<li class="reward-list__item ${paper}">` +
				avatarHtml +
				`<span class="reward-list__name">${esc(name)}</span>` +
				`<span class="reward-list__bottom">${amountHtml}${dateHtml}</span>` +
				`</li>`
			);
		})
		.join("");

	return `<ul class="reward-list">${items}</ul>`;
}

const OPENERS = {
	stackalbum: { closer: "endstackalbum", build: buildStackAlbum },
	stackalbumnav: { closer: "endstackalbumnav", build: buildStackNav },
	rewardlist: { closer: "endrewardlist", build: buildRewardList },
};

export function remarkStackAlbum() {
	return (tree) => {
		if (!tree.children || !Array.isArray(tree.children)) return;

		const children = tree.children;
		for (let i = 0; i < children.length; i++) {
			const tag = tagOf(children[i]);
			if (!tag) continue;
			const spec = OPENERS[tag.name];
			if (!spec) continue;

			// 找配对的结束标签；找不到就原样留着（作者能立刻看出写错了）
			let end = -1;
			for (let j = i + 1; j < children.length; j++) {
				const candidate = tagOf(children[j]);
				if (candidate && candidate.name === spec.closer) {
					end = j;
					break;
				}
				// 撞上另一种起始标签：说明这一层少写了结束标签
				if (candidate && OPENERS[candidate.name]) break;
			}
			if (end === -1) continue;

			const inner = children.slice(i + 1, end);
			const html = spec.build(tag.args, inner);
			// 内容不合法（比如一块里一张图都没有）时把整段原样留着
			if (!html) continue;

			children.splice(i, end - i + 1, { type: "html", value: html });
		}
	};
}

export default remarkStackAlbum;
