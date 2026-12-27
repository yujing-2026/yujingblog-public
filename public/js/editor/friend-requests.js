(function () {
	"use strict";

	var labels = {
		title: "(?:站点|网站|博客)?(?:名称|名字|名)|站名|昵称|name|title",
		siteurl: "(?:站点|网站|博客)?(?:链接|地址|网址)|主页|网站|siteurl|url|link|website",
		imgurl: "(?:站点|网站|博客)?(?:头像|图标|图片|logo)(?:地址|链接)?|avatar|imgurl|icon",
		desc: "(?:站点|网站|博客|一句话)?(?:描述|简介|介绍)|签名|description|descr|desc|slogan",
		rss: "(?:rss(?:\\s*/\\s*atom)?|atom|feed|订阅)\\s*(?:订阅)?(?:源|地址|链接|网址)?",
	};
	var keys = Object.keys(labels);
	var alternatives = keys.map(function (key) {
		return "(" + labels[key] + ")";
	}).join("|");
	var marker = new RegExp("(?:^|[\\s,，;；：|{])[-\"']?(?:" + alternatives + ")[\"']?[ \\t]*[:：=][ \\t]*", "gi");

	function webUrl(value) {
		var text = typeof value === "string" ? value.trim().replace(/^[“‘"']+|[”’"']+$/g, "") : "";
		if (!text || /[\s\\<>"\x00-\x1f]/.test(text)) return "";
		if (/^(?:[\w-]+\.)+[a-z]{2,}(?::\d+)?(?:[/?#]|$)/i.test(text)) text = "https://" + text;
		if (!/^https?:\/\//i.test(text)) return "";
		try {
			var parsed = new URL(text);
			return parsed.username || parsed.password ? "" : text;
		} catch (error) { return ""; }
	}
	function siteKey(value) {
		var url = webUrl(value);
		if (!url) return "";
		var parsed = new URL(url);
		return (parsed.host.replace(/^www\./, "") + parsed.pathname.replace(/\/+$/, "")).toLowerCase();
	}
	function commentText(comment) {
		var template = document.createElement("template");
		template.innerHTML = String(comment.comment || comment.commentText || "").slice(0, 12000).replace(/<(https?:\/\/[^\s<>]+)>/gi, "$1");
		var fragment = template.content;
		fragment.querySelectorAll("script,style,blockquote").forEach(function (node) { node.remove(); });
		fragment.querySelectorAll("br,p,div,li,pre,tr").forEach(function (node) { node.after("\n"); });
		fragment.querySelectorAll("a[href],img[src]").forEach(function (node) {
			var url = webUrl(node.getAttribute(node.tagName === "A" ? "href" : "src"));
			node.replaceWith(url || node.textContent);
		});
		return fragment.textContent.replace(/\u00a0/g, " ").replace(/\r/g, "\n").replace(/[*`]+/g, "").trim();
	}
	function urls(text) {
		return (text.match(/https?:\/\/[^\s<>"'“”‘’，。；、【】]+/gi) || []).map(function (url) {
			return webUrl(url.replace(/[),.;!）\]}]+$/, ""));
		}).filter(Boolean);
	}
	function parse(comment) {
		var text = commentText(comment);
		var matches = Array.from(text.matchAll(marker));
		var fields = {};
		matches.forEach(function (match, index) {
			var key = keys.find(function (name, position) { return match[position + 1]; });
			var value = text.slice(match.index + match[0].length, matches[index + 1]?.index).trim().split("\n")[0]
				.replace(/^["'“]+|["'”},，;；]+$/g, "").trim();
			if (key !== "title" && key !== "desc") value = urls(value)[0] || webUrl(value);
			if (value && !fields[key]) fields[key] = value;
		});
		var intent = /(?:申请|交换|互换|添加|想加|求|换个|加个|互加).{0,8}友情?链|友情?链接?\s*(?:申请|交换|互换)|互链|换链|友链吗|link exchange/i.test(text);
		var template = fields.siteurl && (fields.title || fields.imgurl || fields.desc);
		if (!intent && !template && Object.keys(fields).length < 3) return null;
		if (!template && /(?:申请已?通过|已(?:经)?(?:添加|加上|回链)|友链(?:已|申请要求)|拒绝申请)/.test(text)) return null;
		urls(text).forEach(function (url) {
			if (Object.values(fields).includes(url)) return;
			var path = new URL(url).pathname;
			if (/\.(?:png|jpe?g|gif|webp|avif|ico|svg)$/i.test(path)) fields.imgurl ||= url;
			else if (/(?:^|\/)(?:feed|atom|rss)(?:[./]|$)|\.xml$/i.test(path)) fields.rss ||= url;
			else fields.siteurl ||= url;
		});
		if (!fields.siteurl && webUrl(comment.link)) fields.siteurl = webUrl(comment.link);
		return { fields: fields, text: text };
	}

	async function complete(rows, proxy) {
		if (!rows.length) return "";
		if (!/^\/api\/[\w/-]+$/.test(proxy)) return "未配置站内 AI 代理，已使用正则结果，请手动补全。";
		var controller = new AbortController();
		var timer = setTimeout(function () { controller.abort(); }, 8000);
		try {
			var results = [];
			for (var offset = 0; offset < rows.length; offset += 30) {
				var batch = rows.slice(offset, offset + 30);
				var response = await fetch(proxy, {
					method: "POST", mode: "same-origin", redirect: "error", signal: controller.signal,
					headers: { "Content-Type": "application/json" },
					body: JSON.stringify({ comments: batch.map(function (row) { return row.text.slice(0, 2000); }) }),
				});
				if (!response.ok) throw new Error();
				var values = (await response.json()).results;
				if (!Array.isArray(values) || values.length !== batch.length) throw new Error();
				results.push(...values);
			}
			var count = 0;
			rows.forEach(function (row, index) {
				keys.forEach(function (key) {
					var value = results[index]?.[key];
					if (row.fields[key] || typeof value !== "string") return;
					value = key === "title" || key === "desc" ? value.trim().slice(0, 500) : webUrl(value);
					if (value) { row.fields[key] = value; count++; }
				});
			});
			return count ? "AI 补全了 " + count + " 个字段，请核对，其他缺项请手动填写。" : "AI 未补全字段，已保留正则结果。";
		} catch (error) {
			return "站内 AI 代理不可用，已使用正则结果，请手动补全。";
		} finally { clearTimeout(timer); }
	}
	async function scan(comments, existing, proxy) {
		var seen = new Set();
		var rows = comments.map(parse).filter(Boolean).filter(function (row) {
			var key = siteKey(row.fields.siteurl) || row.text.slice(0, 80);
			if (seen.has(key)) return false;
			seen.add(key);
			return true;
		});
		var partial = rows.filter(function (row) {
			return !existing.has(siteKey(row.fields.siteurl)) && keys.some(function (key) { return !row.fields[key]; });
		});
		var note = await complete(partial, proxy);
		return { rows: rows, note: note, total: comments.length };
	}
	window.EditorFriendRequests = { scan: scan, webUrl: webUrl, siteKey: siteKey };
})();
