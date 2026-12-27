(function () {
	"use strict";

	var prefix = "editor.draft.v1:" + (document.body.dataset.editorPage ? "page:" : "console:");
	var pending = new Map();
	var bindings = new WeakMap();
	var toastTimer;
	var sensitive = /password(?!Hint)|passwd|token|secret|credential|private[-_]?key|api[-_]?key|authorization|cookie|^__proto__$|^constructor$/i;
	var labelNumber = 0;

	function toast(message, duration) {
		var box = document.getElementById("editorToast");
		if (!box) {
			box = document.createElement("div");
			box.id = "editorToast";
			box.setAttribute("role", "status");
			document.body.appendChild(box);
		}
		box.textContent = message;
		box.hidden = false;
		clearTimeout(toastTimer);
		toastTimer = setTimeout(function () { box.hidden = true; }, duration || 3200);
	}

	function dialog(message, actions, options) {
		options = options || {};
		return new Promise(function (resolve) {
			var box = document.createElement("dialog");
			box.className = "editor-dialog";
			box.setAttribute("aria-labelledby", "editorQuestion");
			box.innerHTML = '<form method="dialog"><h2 id="editorQuestion"></h2><div class="editor-choices"><button type="button">取消</button></div></form>';
			box.querySelector("h2").textContent = message;
			var choices = box.querySelector(".editor-choices");
			var cancel = choices.firstChild;
			cancel.onclick = function () { box.close(); };
			var input;
			if (options.input) {
				input = document.createElement("input");
				input.setAttribute("aria-labelledby", "editorQuestion");
				input.required = true;
				input.pattern = ".*\\S.*";
				input.autofocus = true;
				choices.before(input);
			} else cancel.autofocus = true;
			actions.forEach(function (label) {
				var button = document.createElement("button");
				button.value = label;
				button.textContent = label;
				button.className = options.danger ? "danger" : "primary";
				choices.appendChild(button);
			});
			box.addEventListener("close", function () {
				box.remove();
				resolve(box.returnValue ? (input ? input.value.trim() : box.returnValue) : null);
			});
			document.body.appendChild(box);
			box.showModal();
		});
	}

	function confirmAction(message, action, danger) {
		return dialog(message, [action || "确认删除"], { danger: danger !== false }).then(Boolean);
	}

	function safeCopy(value) {
		if (Array.isArray(value)) return value.map(safeCopy);
		if (!value || typeof value !== "object") return value;
		var result = {};
		Object.keys(value).forEach(function (key) {
			if (!sensitive.test(key)) result[key] = safeCopy(value[key]);
		});
		return result;
	}

	function read(key) {
		var active = pending.get(key);
		if (active) return active.record;
		try {
			var record = JSON.parse(localStorage.getItem(prefix + key));
			if (record && record.data && typeof record.data === "object" && !Array.isArray(record.data) && Number.isFinite(record.time)) return record;
		} catch (error) {}
		return null;
	}

	function itemKey(item, list) {
		function identity(entry) {
			return entry.id ?? entry.key ?? entry.h ?? entry.date ?? entry.siteurl ?? entry.name ?? entry.title;
		}
		var name = identity(item);
		var index = list.indexOf(item);
		var count = list.slice(0, index).filter(function (entry) { return identity(entry) === name; }).length;
		return "item:" + String(name) + ":" + count;
	}
	function keys(folder) {
		var found = Array.from(pending.keys());
		try {
			Object.keys(localStorage).forEach(function (name) {
				if (name.startsWith(prefix + folder)) found.push(name.slice(prefix.length));
			});
		} catch (error) {}
		return found.filter(function (name) { return name.startsWith(folder) && read(name); });
	}

	function draft(key, initial) {
		var previous = read(key);
		var value = Object.assign({}, initial, previous ? safeCopy(previous.data) : {});
		var baseline = JSON.stringify(safeCopy(initial));
		var status, message, timer, collect, privateEdit = false;
		var session = { value: value, record: previous, bind: bind, changed: changed, saved: saved, flush: flush };

		function show(text, warning) {
			if (!status) return;
			if (message.textContent === text && status.hidden === !text && status.classList.contains("warning") === !!warning) return;
			status.hidden = !text;
			status.classList.toggle("warning", !!warning);
			message.textContent = text || "";
			status.dispatchEvent(new Event("editor-draft-status", { bubbles: true }));
		}
		function flush() {
			if (!timer || pending.get(key) !== session) return;
			clearTimeout(timer);
			timer = null;
			try {
				localStorage.setItem(prefix + key, JSON.stringify(session.record));
				var time = new Date(session.record.time).toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit" });
				show("本机草稿 · " + time + " · 尚未暂存" + (privateEdit ? "（不含敏感字段）" : ""), privateEdit);
			} catch (error) {
				show("本机存储不可用，草稿仅在当前页面保留，请及时暂存并推送。", true);
			}
		}
		function snapshot() { return safeCopy(collect ? collect() : value); }
		function changed(event, force) {
			if (event && event.target.matches('input[type="password"], [data-private]')) privateEdit = true;
			var data = snapshot();
			if (!force && !privateEdit && JSON.stringify(data) === baseline) {
				if (session.record) saved();
				return;
			}
			session.record = { data: data, time: Date.now() };
			pending.set(key, session);
			show("正在保存本机草稿…");
			clearTimeout(timer);
			timer = setTimeout(flush, 400);
		}
		function saved() {
			clearTimeout(timer);
			timer = null;
			privateEdit = false;
			session.record = null;
			baseline = JSON.stringify(snapshot());
			pending.delete(key);
			show("");
			try { localStorage.removeItem(prefix + key); }
			catch (error) { toast("无法清除本机草稿，请检查浏览器存储设置"); }
		}
		function bind(panel, reset, getValue) {
			var old = bindings.get(panel);
			if (old) old.abort();
			var controller = new AbortController();
			bindings.set(panel, controller);
			collect = getValue;
			if (!session.record && collect) baseline = JSON.stringify(snapshot());
			panel.querySelectorAll(".f-label").forEach(function (label) {
				var input = label.closest(".f")?.querySelector("input, textarea, select");
				if (!input) return;
				if (!input.id) input.id = "editor-input-" + (++labelNumber);
				label.htmlFor = input.id;
			});
			status = document.createElement("div");
			status.className = "editor-draft";
			status.innerHTML = '<span role="status"></span><button type="button">放弃草稿</button>';
			message = status.firstChild;
			status.lastChild.onclick = async function () {
				if (!await confirmAction("放弃这份本机草稿？将恢复到上次暂存或加载的内容。", "放弃草稿")) return;
				saved();
				reset();
			};
			panel.prepend(status);
			if (session.record) {
				var oldSession = pending.get(key);
				if (oldSession) oldSession.flush();
				pending.set(key, session);
				show("已恢复本机草稿 · " + new Date(session.record.time).toLocaleString("zh-CN"));
			} else show("");
			["input", "change", "editor-change"].forEach(function (type) {
				panel.addEventListener(type, changed, { signal: controller.signal });
			});
		}
		return session;
	}

	function flushAll() { pending.forEach(function (session) { session.flush(); }); }
	window.addEventListener("pagehide", flushAll);
	document.addEventListener("visibilitychange", function () { if (document.hidden) flushAll(); });
	window.addEventListener("beforeunload", function (event) {
		flushAll();
		if (!pending.size && !window.EditorUX.hasStaged()) return;
		event.preventDefault();
		event.returnValue = true;
	});
	window.EditorUX = {
		toast: toast, confirm: confirmAction, choose: dialog,
		ask: function (message) { return dialog(message, ["确定"], { input: true }); },
		draft: draft, read: read, keys: keys, itemKey: itemKey, flush: flushAll, sensitive: sensitive,
		hasStaged: function () { return false; },
		changed: function (root) { root.dispatchEvent(new Event("editor-change", { bubbles: true })); },
	};
})();
