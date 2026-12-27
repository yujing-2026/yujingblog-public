/**
 * app：编辑器主应用
 * 入口：/admin/<page>-edit
 * 流程：解析 schema → 校验登录态 → 拉数据 → 列表+表单 → 保存（diff 预览）→ PUT
 * v2（密码登录版）：GitHub Token 已移到服务端（/api/editor-github），浏览器只带 HttpOnly Cookie
 */
(function () {
	"use strict";

	var SITE_BACK = "/"; // 返回站点默认
	var state = { schema: null, rawSource: "", rawSha: "", data: null, items: [], current: null, staged: {} };
	var UX = window.EditorUX, toast = UX.toast;
	UX.hasStaged = function () { return Object.keys(state.staged).length > 0; };
	var revision = 0;

	function $(s, root) { return (root || document).querySelector(s); }
	function $$(s, root) { return Array.prototype.slice.call((root || document).querySelectorAll(s)); }

	function esc(s) {
		return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
			return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
		});
	}

	// v2（密码登录版）：GitHub Token 已移到服务端，浏览器侧不再读写任何 token。
	function getFrom() { try { return sessionStorage.getItem("yuj_editor_from") || "/"; } catch (e) { return "/"; } }

	// 在 textarea 光标处插入文本（替换选区），并将光标移到插入内容之后
	function insertAtCursor(textarea, text) {
		if (!textarea) return;
		var start = textarea.selectionStart || 0;
		var end = textarea.selectionEnd || 0;
		var v = textarea.value;
		textarea.value = v.slice(0, start) + text + v.slice(end);
		var pos = start + text.length;
		textarea.selectionStart = textarea.selectionEnd = pos;
		textarea.dispatchEvent(new Event("input", { bubbles: true }));
		textarea.focus();
	}

	// 兼容旧链接：历史遗留的 #pat=xxx 只做清理，不再读取 token
	(function stripLegacyPatHash() {
		if (location.hash.indexOf("#pat=") !== 0) return;
		try { history.replaceState(null, "", location.pathname + location.search); } catch (e) { }
	})();

	function goBack() {
		window.location.href = getFrom();
	}

	// ---------- 暂存 / 统一推送 ----------

	function stagePut(path, content, message) {
		state.staged[path] = { path: path, content: content, message: message, del: false };
		updatePushBtn();
		if (window.EditorPages) window.EditorPages();
		toast("已暂存：" + path.split("/").pop() + "（待推送）");
	}
	function stageDelete(path, message) {
		state.staged[path] = { path: path, content: null, message: message, del: true };
		updatePushBtn();
		if (window.EditorPages) window.EditorPages();
		toast("已暂存删除：" + path.split("/").pop() + "（待推送）");
	}
	function updatePushBtn() {
		var n = Object.keys(state.staged).length;
		var btn = $("#ed-push");
		if (!btn) return;
		var nEl = $("#ed-push-n");
		if (nEl) nEl.textContent = n;
		btn.style.display = n > 0 ? "" : "none";
	}
	async function pushAll() {
		var batch = Object.assign({}, state.staged);
		var paths = Object.keys(batch);
		var button = $("#ed-push");
		if (!paths.length || button.disabled) return;
		if (!await UX.confirm("统一推送 " + paths.length + " 项变更？将合并为一次提交并触发部署。", "确认推送", false)) return;
		button.disabled = true;
		button.setAttribute("aria-busy", "true");
		var s = state.schema;
		var changes = paths.map(function (p) {
			var e = batch[p];
			return e.del ? { path: p, delete: true } : { path: p, content: e.content };
		});
		var msg = "chore(editor): 批量更新 " + paths.length + " 项";
		window.EditorGit.commitTree(s.owner, s.repo, s.branch, changes, msg)
			.then(function (r) {
				if (!r || !r.commitSha) throw new Error("提交返回为空，可能未生效");
				toast("✅ 推送成功（" + paths.length + " 项，1 次提交）部署中…", 2600);
				// 仅清空本次已推送的暂存项，其余页面暂存保留
				paths.forEach(function (path) {
					if (state.staged[path] === batch[path]) delete state.staged[path];
					if (state.current?.file?.path === path) state.current.sha = r.commitSha;
					if (state.schema.format === "md-posts") state.items.forEach(function (file) { if (file.path === path) file.local = false; });
				});
				updatePushBtn();
				renderPages();
			})
			.catch(function (error) { toast("推送失败：" + error.message); })
			.finally(function () { button.disabled = false; button.removeAttribute("aria-busy"); });
	}

	// ---------- 数据加载 ----------

	function readFile(schema, path) {
		var staged = state.staged[path];
		if (staged) return Promise.resolve(staged.del ? null : staged);
		return window.EditorGit.getFile(schema.owner, schema.repo, path, schema.branch);
	}
	function loadData() {
		var s = state.schema;
		if (s.format === "album") return loadAlbums();
		if (s.format === "md-posts") return loadPosts();
		return readFile(s, s.path).then(function (f) {
			if (s !== state.schema) return;
			state.rawSource = f ? f.content : "";
			state.rawSha = f ? f.sha : "";
			if (!f) throw new Error("文件不存在：" + s.path + "（可尝试新建）");
			if (s.format === "ts-array" || s.format === "ts-object" || s.format === "ts-map") {
				var v = window.EditorTsIO.extract(state.rawSource, s.varName);
				if (v === null) throw new Error("无法解析 " + s.path + " 的数据段（" + s.varName + "）");
				state.data = v;
				if (s.format === "ts-map") {
					state.items = Object.keys(v).map(function (k) { return { key: k, items: v[k] }; });
				} else if (Array.isArray(v)) {
					state.items = v;
					// 动态等按 date 倒序：最新在最上面（列表显示与文件存储一致）
					if (s.format === "ts-array" && v.length && "date" in v[0]) {
						state.items.sort(function (a, b) {
							return String(b.date || "").localeCompare(String(a.date || ""));
						});
					}
				} else {
					// ts-object（如公告）：作为单项列表
					state.items = [v];
				}
			} else if (s.format === "md-file") {
				var p = window.EditorMd.parse(state.rawSource);
				state.data = p.data;
				state.body = p.body;
			}
		});
	}

	function loadPosts() {
		var s = state.schema;
		// 递归收集 posts/ 下所有层级的 .md（支持按分类分文件夹储存）
		function collect(dirPath) {
			return window.EditorGit.listDir(s.owner, s.repo, dirPath, s.branch).then(function (entries) {
				var files = [];
				var dirs = [];
				entries.forEach(function (e) {
					if (e.type === "dir") dirs.push(e);
					else if (e.type === "file" && /\.md$/.test(e.name)) files.push(e);
				});
				return Promise.all(dirs.map(function (d) {
					return collect(d.path).then(function (sub) { files.push.apply(files, sub); });
				})).then(function () { return files; });
			});
		}
		return collect(s.path).then(function (list) {
			if (s !== state.schema) return;
			var local = Object.keys(state.staged).concat(UX.keys(s.path + "/"));
			local.forEach(function (path) {
				if (!path.startsWith(s.path + "/") || !path.endsWith(".md") || list.some(function (file) { return file.path === path; })) return;
				list.push({ name: path.split("/").pop(), path: path, local: true });
			});
			state.items = list.filter(function (file) { return !state.staged[file.path]?.del; });
		});
	}

	function loadAlbums() {
		var s = state.schema;
		return window.EditorGit.listDir(s.owner, s.repo, s.path, s.branch).then(function (dirs) {
			if (s !== state.schema) return;
			state.items = dirs.filter(function (d) { return d.type === "dir"; });
			Object.keys(state.staged).concat(UX.keys(s.path + "/")).forEach(function (path) {
				if (!path.startsWith(s.path + "/") || !path.endsWith("/info.json")) return;
				var name = path.split("/").at(-2);
				if (!state.items.some(function (dir) { return dir.name === name; })) state.items.push({ name: name, type: "dir", local: true });
			});
		});
	}

	// ---------- 渲染 ----------

	function renderHeader() {
		var s = state.schema;
		var header = $(".ed-header");
		header.innerHTML =
			"<div class='ed-header-left'>" +
			"<button class='ef-btn' id='ed-back'>← 返回站点</button>" +
			"<h1 class='ed-title'>" + esc(s.label) + "编辑器</h1>" +
			"<span class='ed-sub'>" + esc(s.repo + "/" + s.path) + "</span>" +
			"</div>" +
			"<div class='ed-header-right'>" +
			"<span class='ed-user' id='ed-user'></span>" +
			"<button class='ef-btn ef-btn-primary' id='ed-push' style='display:none'>统一推送 (<span id='ed-push-n'>0</span>)</button>" +
			"<button class='ef-btn' id='ed-logout'>退出编辑</button>" +
			"</div>";
		$("#ed-back").addEventListener("click", goBack);
		var pushBtn = $("#ed-push");
		if (pushBtn) pushBtn.addEventListener("click", pushAll);
		updatePushBtn();
		$("#ed-logout").addEventListener("click", function () {
			// 先清掉服务端登录 Cookie，再回站点；网络异常也不能卡住退出
			var done = false;
			var go = function () { if (done) return; done = true; goBack(); };
			var timer = setTimeout(go, 1200);
			try {
				fetch("/api/editor-auth", { method: "DELETE", credentials: "same-origin" })
					.then(function () { clearTimeout(timer); go(); })
					.catch(function () { clearTimeout(timer); go(); });
			} catch (e) { clearTimeout(timer); go(); }
		});
		try {
			fetch("/api/editor-github?path=" + encodeURIComponent("/user"), {
				credentials: "same-origin",
			}).then(function (r) { return r.json(); }).then(function (u) {
				if (u && u.login) $("#ed-user").textContent = "👤 " + u.login;
			}).catch(function () { });
		} catch (e) { /* 编辑器不依赖用户信息，获取失败不影响使用 */ }
	}

	// ---------- 页面切换侧栏（SPA 内切换，保留跨页 staged） ----------
	function renderPages() {
		var root = $("#ed-pages");
		if (!root) return;
		root.innerHTML = "";
		var head = el("div", "ed-pages-head", "编辑页面");
		root.appendChild(head);
		var keys = Object.keys(window.EditorSchemas || {});
		keys.forEach(function (k) {
			var s = window.EditorSchemas[k];
			var item = el("button", "ed-page-item" + (s === state.schema ? " active" : ""));
			item.textContent = s.label || k;
			// 统计该页面在 staged 中的待推送项
			var pending = 0;
			Object.keys(state.staged).forEach(function (p) {
				if (p.indexOf(s.path) === 0 || (s.format === "album" && p.indexOf("images/" + s.path.replace(/^.*\//, "")) >= 0)) pending++;
			});
			if (pending > 0) {
				var badge = el("span", "ed-page-badge", String(pending));
				item.appendChild(badge);
			}
			item.addEventListener("click", function () { switchPage(k); });
			root.appendChild(item);
		});
		var tip = el("div", "ed-pages-tip", "切换页面编辑，所有改动在「推送」时合并为一次提交");
		root.appendChild(tip);
		if (window.matchMedia("(max-width: 720px)").matches) $(".ed-page-item.active", root)?.scrollIntoView({ block: "nearest", inline: "nearest" });
	}

	// 切换页面：重新加载目标页面数据，但保留跨页 staged（已暂存改动不丢）
	function switchPage(key) {
		var s = window.EditorSchemas[key];
		if (!s || s === state.schema) return;
		UX.flush();
		state.schema = s;
		try { history.replaceState(null, "", "#" + key); } catch (error) {}
		loadPage();
	}

	function loadPage() {
		var version = ++revision;
		var schema = state.schema;
		state.items = [];
		state.draft = state.current = state.data = null;
		state.index = -1;
		state.rawSource = "";
		$(".ed-list").replaceChildren();
		$(".ed-panel").innerHTML = '<div class="ed-loading">加载中…</div>';
		$(".ed-title").textContent = schema.label + "编辑器";
		$(".ed-sub").textContent = schema.repo + "/" + schema.path;
		renderPages();
		loadData().then(function () {
			if (version !== revision) return;
			renderList();
			if (schema.format === "md-file") {
				state.draft = UX.draft(schema.path, Object.assign({}, state.data, { body: state.body }));
				state.current = state.draft.value;
				renderForm();
			} else if (schema.format === "ts-array" && UX.read(dataKey("new"))) addItem();
			else if (schema.format === "ts-map" && UX.read(dataKey("new"))) editData(-1, { key: "", items: [] });
			else if (state.items.length) {
				var index = state.items.findIndex(function (item) { return !!UX.read(itemPath(item)); });
				selectItem(Math.max(index, 0));
			} else $(".ed-panel").innerHTML = '<div class="ed-loading">暂无条目，点击「新增」开始编辑</div>';
		}).catch(function (error) {
			if (version === revision) $(".ed-panel").innerHTML = '<div class="ed-error">' + esc(error.message) + '</div>';
		});
	}

	function renderList() {
		var s = state.schema;
		var list = $(".ed-list");
		list.innerHTML = "";
		var addBtn = el("button", "ef-btn ef-btn-primary ef-btn-block", "+ 新增");
		if (s.format === "album") {
			addBtn.addEventListener("click", function () { newAlbum(); });
		} else if (s.format === "md-posts") {
			addBtn.addEventListener("click", function () { newPost(); });
			var uploadBtn = el("button", "ef-btn ef-btn-block", "⬆ 上传 .md 文档");
			uploadBtn.addEventListener("click", function () { uploadMdFile(); });
			list.appendChild(uploadBtn);
		} else if (s.format === "ts-map") {
			addBtn.textContent = "+ 新增分类";
			addBtn.addEventListener("click", async function () {
				if (UX.read(dataKey("new"))) { editData(-1, { key: "", items: [] }); return; }
				var name = await UX.ask("分类名称（如 手机 / 电脑 / 相机）");
				if (!name) return;
				name = name.trim();
				if (!name) return;
				if (state.items.some(function (c) { return c.key === name; })) { toast("分类已存在"); return; }
				editData(-1, { key: name, items: [] });
				state.draft.changed();
			});
		} else {
			addBtn.addEventListener("click", function () { addItem(); });
			if (s.batchMd) {
				var batchBtn = el("button", "ef-btn ef-btn-block", "⬆ 批量上传 .md 文档");
				batchBtn.addEventListener("click", function () { uploadMdBatch(); });
				list.appendChild(batchBtn);
			}
		}
		if (s.format !== "md-file" && s.format !== "ts-object") list.appendChild(addBtn);
		state.items.forEach(function (it, i) {
			var row = el("button", "ed-list-item" + (i === state.index ? " active" : ""));
			row.textContent = itemLabel(s, it, i);
			row.addEventListener("click", function () { selectItem(i); });
			list.appendChild(row);
		});
	}

	function itemLabel(s, it, i) {
		if (s.format === "ts-map") return it.key;
		if (s.format === "ts-object") return s.label;
		if (typeof s.itemLabel === "function") return s.itemLabel(it);
		var v = it[s.itemLabel];
		if (v !== undefined && v !== null && v !== "") return String(v);
		if (s.format === "md-posts") {
			var _dp = it.path || it.name || "";
			var _pre = s.path + "/";
			if (_dp.indexOf(_pre) === 0) _dp = _dp.slice(_pre.length);
			return _dp;
		}
		if (s.format === "album") return it.name;
		return "#" + (i + 1);
	}

	function dataKey(id) { return state.schema.path + ":" + state.schema.varName + ":" + id; }
	function itemPath(item) {
		var schema = state.schema;
		if (schema.format === "md-posts") return item.path;
		if (schema.format === "album") return schema.path + "/" + item.name + "/info.json";
		return dataKey(schema.format === "ts-object" ? "single" : UX.itemKey(item, state.items));
	}
	function editData(index, initial) {
		state.index = index;
		state.draft = UX.draft(index < 0 ? dataKey("new") : itemPath(initial), index < 0 ? {} : structuredClone(initial));
		if (index < 0 && !state.draft.record) Object.assign(state.draft.value, initial);
		if (index < 0 && typeof initial.id === "number") state.draft.value.id = initial.id;
		state.current = state.draft.value;
		if (state.schema.format === "ts-map") renderMapForm(state.current);
		else renderForm();
	}
	function selectItem(i) {
		var s = state.schema;
		state.index = i;
		state.draft = null;
		$$(".ed-list-item").forEach(function (row, index) { row.classList.toggle("active", index === i); });
		if (s.format === "md-posts") {
			var f = state.items[i];
			var editing = state.current = { file: f, data: null, body: "" };
			$(".ed-panel").innerHTML = '<div class="ed-loading">正在读取文章…</div>';
			readFile(s, f.path).then(function (r) {
				if (editing !== state.current) return;
				if (!r && f.local && UX.read(f.path)) r = { content: "" };
				if (!r) throw new Error("读取失败");
				var p = window.EditorMd.parse(r.content);
				state.draft = UX.draft(f.path, p);
				editing.sha = r.sha || !f.local;
				editing.data = Object.assign({}, p.data, state.draft.value.data);
				editing.body = state.draft.value.body;
				state.rawSource = r.content;
				renderForm();
			}).catch(function (error) { if (state.current === editing) $(".ed-panel").textContent = error.message; });
		} else if (s.format === "album") {
			var a = state.items[i];
			state.current = { dir: a, info: null, images: [], sha: "" };
			renderAlbumForm();
		} else {
			editData(i, state.items[i]);
		}
	}

	// ts-map（设备：分类 → 设备列表）特殊表单
	function renderMapForm(cat) {
		var s = state.schema;
		var panel = $(".ed-panel");
		panel.innerHTML = "";
		var h = el("div", "ed-panel-head");
		h.appendChild(el("h2", "ed-panel-title", "分类：" + cat.key));
		panel.appendChild(h);

		var nameWrap = el("div", "ef-field");
		var nl = el("label", "ef-label", "分类名称");
		var nameInput = document.createElement("input");
		nameInput.type = "text";
		nameInput.className = "ef-input";
		nameInput.value = cat.key;
		nameInput.addEventListener("input", function () { cat.key = nameInput.value.trim(); });
		nameWrap.appendChild(nl);
		nameWrap.appendChild(nameInput);
		panel.appendChild(nameWrap);

		var listWrap = el("div", "ef-object-list");
		function renderDevices() {
			listWrap.innerHTML = "";
			cat.items.forEach(function (dev, di) {
				var row = el("div", "ef-ol-item");
				var head = el("div", "ef-ol-head");
				var t = el("span", "ef-ol-title", dev.name || ("设备 " + (di + 1)));
				var del = el("button", "ef-btn ef-btn-danger ef-btn-sm", "删除");
				del.addEventListener("click", async function () {
					if (!await UX.confirm("删除设备「" + (dev.name || "") + "」？")) return;
					cat.items.splice(di, 1);
					renderDevices();
					UX.changed(listWrap);
				});
				head.appendChild(t);
				head.appendChild(del);
				var body = el("div", "ef-ol-body");
				s.fields.forEach(function (f) {
					body.appendChild(window.EditorForm.renderField(f, dev, function () { }));
				});
				row.appendChild(head);
				row.appendChild(body);
				listWrap.appendChild(row);
			});
			var add = el("button", "ef-btn ef-btn-sm", "+ 添加设备");
			add.addEventListener("click", function () {
				var dev = {};
				s.fields.forEach(function (f) {
					if (f.type === "boolean") dev[f.key] = false;
					else if (f.type === "tags") dev[f.key] = [];
					else dev[f.key] = "";
				});
				cat.items.push(dev);
				renderDevices();
				UX.changed(listWrap);
			});
			listWrap.appendChild(add);
		}
		renderDevices();
		panel.appendChild(listWrap);

		var acts = el("div", "ed-actions");
		var save = el("button", "ef-btn ef-btn-primary", "💾 保存");
		save.dataset.save = "";
		save.addEventListener("click", function () { saveItem(); });
		var delCat = el("button", "ef-btn ef-btn-danger", "🗑 删除分类");
		delCat.addEventListener("click", deleteItem);
		acts.appendChild(save);
		acts.appendChild(delCat);
		panel.appendChild(acts);
		state.draft.bind(panel, loadPage);
	}

	function renderForm() {
		var s = state.schema;
		var panel = $(".ed-panel");
		var editing = state.current;
		panel.innerHTML = "";
		var h = el("div", "ed-panel-head");
		h.appendChild(el("h2", "ed-panel-title", "编辑" + s.label));
		panel.appendChild(h);
		var fields = el("div", "ef-fields");
		if (s.format === "md-posts") {
			fields.appendChild(window.EditorForm.renderFields(s.fields, editing.data, function () { }));
		} else {
			fields.appendChild(window.EditorForm.renderFields(s.fields, editing, function () { }));
		}
		panel.appendChild(fields);
		// 正文区（文章/关于）：Markdown 编辑 + 实时预览
		if (s.format === "md-posts" || s.format === "md-file") {
			var bodyWrap = el("div", "ef-field");
			var bl = el("label", "ef-label", "正文（Markdown）— 右侧实时预览渲染效果");
			bodyWrap.appendChild(bl);
			// 工具栏：上传图片到图床
			var toolbar = el("div", "ef-toolbar");
			var imgBtn = el("button", "ef-btn ef-btn-sm", "🖼 上传图片到图床");
			imgBtn.addEventListener("click", function () {
				if (!window.EditorImgBed) { toast("图床模块未加载"); return; }
				window.EditorImgBed.pickAndUpload(function (imgUrl) {
					if (!ta.isConnected) return;
					insertAtCursor(ta, "![](" + imgUrl + ")\n");
				});
			});
			toolbar.appendChild(imgBtn);
			bodyWrap.appendChild(toolbar);
			// 双栏标题条：编辑 / 预览
			var colHead = el("div", "ef-body-head");
			colHead.appendChild(el("span", "ef-col-tag ef-col-edit", "📝 编辑"));
			colHead.appendChild(el("span", "ef-col-tag ef-col-prev", "👁 实时预览"));
			bodyWrap.appendChild(colHead);
			var bodyCols = el("div", "ef-body-cols");
			var ta = document.createElement("textarea");
			ta.className = "ef-input ef-textarea ef-body";
			ta.id = "ef-body";
			ta.rows = 18;
			ta.placeholder = "# 在此输入 Markdown\n\n正文会实时渲染到右侧预览。";
			ta.value = editing.body || "";
			var preview = el("div", "ef-body-preview custom-md");
			preview.id = "ef-body-preview";
			var _md = null;
			function getMd() {
				if (_md) return _md;
				if (window.markdownit) {
					_md = window.markdownit({ html: true, linkify: true, typographer: true, breaks: false });
				}
				return _md;
			}
			function renderPreview() {
				editing.body = ta.value;
				var html;
				var md = getMd();
				if (md) {
					html = md.render(ta.value || "");
				} else if (window.EditorPreview) {
					html = window.EditorPreview.render(ta.value || "");
				} else {
					html = "";
				}
				preview.innerHTML = html || '<div class="ef-preview-empty">在左侧输入 Markdown，这里实时预览渲染效果。</div>';
			}
			ta.addEventListener("input", renderPreview);
			ta.addEventListener("change", function () { editing.body = ta.value; });
			bodyCols.appendChild(ta);
			bodyCols.appendChild(preview);
			bodyWrap.appendChild(bodyCols);
			panel.appendChild(bodyWrap);
			// 初次渲染预览
			renderPreview();
		}
		// 公告 content 特殊编辑
		if (s.format === "ts-object" && s.contentField) {
			panel.appendChild(renderAnnouncementContent(editing));
		}
		var actions = el("div", "ed-actions");
		var saveBtn = el("button", "ef-btn ef-btn-primary", "💾 保存");
		saveBtn.dataset.save = "";
		saveBtn.addEventListener("click", function () { saveItem(); });
		var delBtn = el("button", "ef-btn ef-btn-danger", "🗑 删除");
		delBtn.addEventListener("click", function () { deleteItem(); });
		actions.appendChild(saveBtn);
		if (s.format !== "md-file" && s.format !== "ts-object") actions.appendChild(delBtn);
		panel.appendChild(actions);
		state.draft.bind(panel, function () {
			if (state.index >= 0 && !editing.file?.local) selectItem(state.index);
			else loadPage();
		}, function () {
			return s.format === "md-posts" ? { data: editing.data, body: editing.body } : editing;
		});
	}

	function renderAnnouncementContent(obj) {
		var list = obj.content;
		if (!Array.isArray(list)) {
			if (typeof list === "string") list = [list];
			else if (list && typeof list === "object") list = [list];
			else list = [];
		}
		var wrap = el("div", "ef-field");
		var l = el("label", "ef-label", "公告内容（每条可为纯文本或 文本+链接）");
		wrap.appendChild(l);
		var listWrap = el("div", "ef-object-list");
		function renderOne(item, idx) {
			var row = el("div", "ef-ol-item");
			var head = el("div", "ef-ol-head");
			var kindSel = document.createElement("select");
			kindSel.className = "ef-input ef-select";
			var o1 = document.createElement("option"); o1.value = "str"; o1.textContent = "纯文本"; kindSel.appendChild(o1);
			var o2 = document.createElement("option"); o2.value = "obj"; o2.textContent = "文本+链接"; kindSel.appendChild(o2);
			kindSel.value = typeof item === "object" ? "obj" : "str";
			var del = el("button", "ef-btn ef-btn-danger ef-btn-sm", "删除");
			del.addEventListener("click", async function () {
				if (!await UX.confirm("删除第 " + (idx + 1) + " 条公告？")) return;
				list.splice(idx, 1); refresh(); UX.changed(wrap);
			});
			head.appendChild(kindSel);
			head.appendChild(del);
			var body = el("div", "ef-ol-body");
			function renderBody() {
				body.innerHTML = "";
				if (kindSel.value === "str") {
					var ta = document.createElement("textarea");
					ta.className = "ef-input ef-textarea";
					ta.rows = 2;
					ta.value = typeof item === "string" ? item : (item.content || "");
					ta.addEventListener("input", function () { item = list[idx] = ta.value; });
					body.appendChild(ta);
				} else {
					var sub = typeof item === "object" ? item : { content: item };
					var ta2 = document.createElement("textarea");
					ta2.className = "ef-input ef-textarea";
					ta2.rows = 2;
					ta2.placeholder = "文本内容";
					ta2.value = sub.content || "";
					ta2.addEventListener("input", function () { sub.content = ta2.value; list[idx] = sub; });
					body.appendChild(ta2);
					var linkWrap = el("div", "ef-object");
					var lf = [
						{ key: "enable", label: "启用链接", type: "boolean" },
						{ key: "text", label: "链接文字", type: "string" },
						{ key: "url", label: "链接地址", type: "string" },
						{ key: "external", label: "外部链接", type: "boolean" },
					];
					if (!sub.link) sub.link = {};
					lf.forEach(function (sf) {
						body.appendChild(window.EditorForm.renderField(sf, sub.link, function () { list[idx] = sub; }));
					});
				}
			}
			kindSel.addEventListener("change", function () {
				if (kindSel.value === "str" && typeof item === "object") { list[idx] = item.content || ""; item = list[idx]; }
				if (kindSel.value === "obj" && typeof item === "string") { list[idx] = { content: item, link: {} }; item = list[idx]; }
				renderBody();
			});
			renderBody();
			row.appendChild(head);
			row.appendChild(body);
			return row;
		}
		function refresh() {
			listWrap.innerHTML = "";
			list.forEach(function (it, i) { listWrap.appendChild(renderOne(it, i)); });
			var add = el("button", "ef-btn ef-btn-sm", "+ 添加公告");
			add.addEventListener("click", function () {
				list.push({ content: "", link: { enable: false, text: "", url: "", external: false } });
				refresh();
				UX.changed(wrap);
			});
			listWrap.appendChild(add);
		}
		refresh();
		wrap.appendChild(listWrap);
		obj.content = list;
		return wrap;
	}

	// ---------- 相册 ----------

	async function newAlbum() {
		var name = await UX.ask("相册文件夹名（将作为相册 ID 与 URL）");
		if (!name) return;
		if (/[/\\:*?"<>|]|^\.+$/.test(name)) { toast("请输入有效的文件夹名"); return; }
		if (state.items.some(function (dir) { return dir.name === name; })) { toast("相册已存在"); return; }
		var s = state.schema;
		var info = { title: name, description: "", date: new Date().toISOString().slice(0, 10), location: "", tags: [] };
		var path = s.path + "/" + name + "/info.json";
		stagePut(path, JSON.stringify(info, null, 2), "chore: create album " + name);
		state.items.push({ name: name, type: "dir", local: true });
		renderList();
		selectItem(state.items.length - 1);
	}

	function renderAlbumForm() {
		var s = state.schema;
		var panel = $(".ed-panel");
		var cur = state.current;
		panel.innerHTML = "";
		var h = el("div", "ed-panel-head");
		h.appendChild(el("h2", "ed-panel-title", "相册：" + esc(cur.dir.name)));
		panel.appendChild(h);
		var path = itemPath(cur.dir);
		readFile(s, path).then(function (f) {
			if (cur !== state.current) return;
			var info = {};
			if (f && f.content) { info = JSON.parse(f.content); cur.sha = f.sha; }
			var draft = state.draft = UX.draft(path, info);
			cur.info = info = draft.value;
			// 基础字段（title/description/date/location/tags/password 等）
			panel.appendChild(window.EditorForm.renderFields(s.fields, info, function () { }));
			// 模式选择：本地 / 外链
			var modeField = el("div", "ef-field");
			modeField.appendChild(el("label", "ef-label", "图片模式"));
			var modeWrap = el("div", "ef-select-wrap");
			var modeSel = el("select", "ef-input ef-select");
			modeSel.id = "al-mode";
			var optLocal = el("option", null, "本地（上传图片到仓库）"); optLocal.value = "local";
			var optExt = el("option", null, "外链（填写图片 URL，不占仓库空间）"); optExt.value = "external";
			modeSel.appendChild(optLocal); modeSel.appendChild(optExt);
			modeSel.value = info.mode === "external" ? "external" : "local";
			modeWrap.appendChild(modeSel);
			modeField.appendChild(modeWrap);
			panel.appendChild(modeField);
			// 外链模式 UI
			var extBox = el("div", "al-external");
			extBox.id = "al-external";
			var coverField = el("div", "ef-field");
			coverField.appendChild(el("label", "ef-label", "外链封面 URL"));
			var coverInput = el("input", "ef-input");
			coverInput.id = "al-cover-url";
			coverInput.placeholder = "https://... 封面图片直链";
			coverInput.value = info.mode === "external" ? (info.cover || "") : "";
			coverField.appendChild(coverInput);
			extBox.appendChild(coverField);
			var photosField = el("div", "ef-field");
			photosField.appendChild(el("label", "ef-label", "外链图片列表"));
			var photosBox = el("div", "al-photos");
			photosBox.id = "al-photos";
			photosField.appendChild(photosBox);
			var addPhoto = el("button", "ef-btn ef-btn-sm", "➕ 添加外链图片");
			addPhoto.addEventListener("click", function () { addExternalPhotoRow(photosBox, {}); UX.changed(photosBox); });
			photosField.appendChild(addPhoto);
			extBox.appendChild(photosField);
			panel.appendChild(extBox);
			// 本地模式 UI
			var localBox = el("div", "al-local");
			localBox.id = "al-local";
			var acts = el("div", "ed-actions");
			var upCover = el("button", "ef-btn", "🖼 上传封面");
			upCover.addEventListener("click", function () {
				var target = s.path + "/" + cur.dir.name + "/cover.webp";
				window.EditorUpload.pickForPath(target, function () { toast("封面已上传"); if (state.current === cur) refreshImages(); });
			});
			var addImg = el("button", "ef-btn", "➕ 上传图片");
			addImg.addEventListener("click", async function () {
				var filename = await UX.ask("图片文件名（自动转为 .webp）");
				if (!filename) return;
				if (/[/\\:*?"<>|]|^\.+$/.test(filename)) { toast("请输入有效的文件名"); return; }
				var target = s.path + "/" + cur.dir.name + "/" + filename.replace(/\.(png|jpe?g|webp|gif)$/i, "").replace(/_/g, "-") + ".webp";
				window.EditorUpload.pickForPath(target, function () { toast("已上传"); if (state.current === cur) refreshImages(); });
			});
			// 新增：直接上传到图床，并把 URL 写入 info.json 的 photos/cover
			var upCoverBed = el("button", "ef-btn ef-btn-accent", "🖼 封面→图床");
			upCoverBed.addEventListener("click", function () {
				if (!window.EditorImgBed) { toast("图床模块未加载"); return; }
				window.EditorImgBed.pickAndUpload(function (url) {
					if (cur !== state.current) return;
					coverInput.value = url;
					modeSel.value = "external"; toggleMode(); UX.changed(coverInput);
					toast("已填入外链封面，请暂存配置");
				});
			});
			var addImgBed = el("button", "ef-btn ef-btn-accent", "➕ 图片→图床");
			addImgBed.addEventListener("click", function () {
				if (!window.EditorImgBed) { toast("图床模块未加载"); return; }
				window.EditorImgBed.pickAndUpload(function (url) {
					if (cur !== state.current) return;
					addExternalPhotoRow(photosBox, { src: url });
					modeSel.value = "external"; toggleMode(); UX.changed(photosBox);
					toast("已追加外链图片，请暂存配置");
				});
			});
			acts.appendChild(upCover); acts.appendChild(upCoverBed); acts.appendChild(addImg); acts.appendChild(addImgBed);
			panel.appendChild(acts);
			var imgBox = el("div", "ed-images");
			imgBox.id = "al-images-local";
			localBox.appendChild(imgBox);
			var delAll = el("button", "ef-btn ef-btn-danger", "🗑 删除整个相册");
			delAll.addEventListener("click", function () { deleteAlbum(cur); });
			localBox.appendChild(delAll);
			panel.appendChild(localBox);
			// 模式切换
			function toggleMode() {
				var ext = modeSel.value === "external";
				extBox.style.display = ext ? "" : "none";
				localBox.style.display = ext ? "none" : "";
			}
			modeSel.addEventListener("change", toggleMode);
			toggleMode();
			// 初始外链图片行
			var initialPhotos = info.mode === "external" ? (info.photos || []) : [];
			initialPhotos.forEach(function (p) { addExternalPhotoRow(photosBox, p); });
			if (initialPhotos.length === 0) addExternalPhotoRow(photosBox, {});
			// 暂存按钮
			var saveActs = el("div", "ed-actions");
			var save = el("button", "ef-btn ef-btn-primary", "💾 暂存配置");
			save.dataset.save = "";
			function values() {
				var photos = $$(".al-photo-row", photosBox).map(function (row) {
					return { src: $(".al-photo-src", row).value, alt: $(".al-photo-alt", row).value };
				});
				return Object.assign({}, info, { mode: modeSel.value, cover: coverInput.value, photos: photos });
			}
			save.addEventListener("click", function () {
				var finalInfo = values();
				if (finalInfo.mode === "external") {
					finalInfo.cover = finalInfo.cover.trim();
					finalInfo.photos = finalInfo.photos.filter(function (photo) { return photo.src.trim(); });
				} else {
					delete finalInfo.mode;
					delete finalInfo.photos;
					if (info.cover) finalInfo.cover = info.cover; else delete finalInfo.cover;
				}
				var content = JSON.stringify(finalInfo, null, 2);
				var path = s.path + "/" + cur.dir.name + "/info.json";
				stagePut(path, content, "chore: update album " + cur.dir.name);
				draft.saved();
			});
			saveActs.appendChild(save);
			panel.appendChild(saveActs);
			draft.bind(panel, function () { selectItem(state.index); }, values);
			refreshImages();
		}).catch(function (error) { if (state.current === cur) toast("相册加载失败：" + error.message); });
	}

	function addExternalPhotoRow(box, p) {
		var row = el("div", "al-photo-row ef-field");
		var srcI = el("input", "ef-input al-photo-src");
		srcI.placeholder = "图片直链 URL";
		srcI.value = p.src || "";
		var altI = el("input", "ef-input al-photo-alt");
		altI.placeholder = "图片描述（可选）";
		altI.value = p.alt || "";
		var del = el("button", "ef-btn ef-btn-danger ef-btn-sm", "删除");
		del.addEventListener("click", async function () {
			if (!await UX.confirm("从相册移除这张外链图片？", "移除图片")) return;
			row.remove(); UX.changed(box);
		});
		row.appendChild(srcI); row.appendChild(altI); row.appendChild(del);
		box.appendChild(row);
	}

	function refreshImages() {
		var s = state.schema;
		var cur = state.current;
		var imgBox = $("#al-images-local");
		if (!imgBox) {
			imgBox = el("div", "ed-images");
			imgBox.id = "al-images-local";
			imgBox.appendChild(el("h3", "ed-panel-title", "相册图片"));
			var localBox = $("#al-local");
			if (localBox) localBox.appendChild(imgBox); else $(".ed-panel").appendChild(imgBox);
		}
		imgBox.innerHTML = "";
		window.EditorGit.listDir(s.owner, s.repo, s.path + "/" + cur.dir.name, s.branch).then(function (files) {
			files.filter(function (f) { return /\.(jpg|jpeg|png|webp|gif)$/i.test(f.name); }).forEach(function (f) {
				var item = el("div", "ed-img-item");
				var img = document.createElement("img");
				img.src = "https://raw.githubusercontent.com/" + s.owner + "/" + s.repo + "/" + s.branch + "/" + encodeURI(f.path).replace(/%2F/g, "/");
				img.alt = f.name;
				var name = el("div", "ed-img-name", f.name);
				var del = el("button", "ef-btn ef-btn-danger ef-btn-sm", "删除");
				del.addEventListener("click", async function () {
					if (!await UX.confirm("立即删除图片「" + f.name + "」？此操作不可撤销。")) return;
					window.EditorGit.deleteFile(s.owner, s.repo, f.path, "chore: delete " + f.name, s.branch).then(function () { if (state.current === cur) refreshImages(); }).catch(function (error) { toast(error.message); });
				});
				item.appendChild(img);
				item.appendChild(name);
				item.appendChild(del);
				imgBox.appendChild(item);
			});
		}).catch(function (error) { if (!cur.dir.local) toast("图片加载失败：" + error.message); });
	}

	async function deleteAlbum(cur) {
		var s = state.schema;
		if (!await UX.confirm("立即删除相册「" + cur.dir.name + "」及其全部文件？此操作不可撤销！")) return;
		var draft = state.draft, path = itemPath(cur.dir);
		window.EditorGit.listDir(s.owner, s.repo, s.path + "/" + cur.dir.name, s.branch).then(function (files) {
			var changes = files.map(function (f) { return { path: f.path, delete: true }; });
			if (changes.length === 0) return Promise.resolve();
			return window.EditorGit.commitTree(s.owner, s.repo, s.branch, changes, "chore: delete album " + cur.dir.name);
		}).then(function () {
			draft.saved(); delete state.staged[path]; updatePushBtn();
			if (state.current === cur) loadPage();
		}).catch(function (error) { toast(error.message); });
	}

	// ---------- 文章 ----------

	async function newPost() {
		var title = await UX.ask("文章标题");
		if (!title) return;
		var slug = window.EditorMd.slugify(title) || "new-post";
		var today = new Date().toISOString().slice(0, 10);
		var s = state.schema;
		var filename = today + "-" + slug + ".md";
		var content = window.EditorMd.stringify({ title: title, published: today, draft: true, tags: [], category: "", permalink: today + "-" + slug, comment: true }, "# " + title);
		var path = s.path + "/" + filename;
		if (state.items.some(function (file) { return file.path === path; })) { toast("已存在同名文章"); return; }
		stagePut(path, content, "chore: new post " + filename);
		state.items.push({ name: filename, path: path, type: "file", local: true });
		renderList();
		// 本地直接打开新文章（无需先推送即可编辑 / 设置分类）
		selectItem(state.items.length - 1);
	}

	// 上传 .md 文档：读取本地文件 → 解析 frontmatter/body → 新建文章并进入编辑器
	function uploadMdFile() {
		var s = state.schema;
		if (!s || s.format !== "md-posts") return;
		var input = document.createElement("input");
		input.type = "file";
		input.accept = ".md,.markdown,text/markdown,text/plain";
		input.addEventListener("change", function () {
			var file = input.files && input.files[0];
			if (!file) return;
			var reader = new FileReader();
			reader.onload = function () {
				var raw = String(reader.result || "");
				var parsed = window.EditorMd.parse(raw);
				var data = parsed.data || {};
				var body = parsed.body || "";
				// 文件名：优先用标题 slug，否则用上传文件名
				var title = (typeof data.title === "string") ? data.title : file.name.replace(/\.(md|markdown)$/i, "");
				var slug = window.EditorMd.slugify(title) || file.name.replace(/\.(md|markdown)$/i, "");
				var today = new Date().toISOString().slice(0, 10);
				var filename = today + "-" + slug + ".md";
				// 重建 frontmatter（仅保留文章 schema 关注的字段，缺省补齐）
				var fm = Object.assign({}, data);
				if (!fm.title) fm.title = title;
				if (!fm.published) fm.published = today;
				if (!fm.updated) fm.updated = today;
				if (typeof fm.draft !== "boolean") fm.draft = true;
				if (!Array.isArray(fm.tags)) fm.tags = [];
				if (typeof fm.category !== "string") fm.category = "";
				if (typeof fm.comment !== "boolean") fm.comment = true;
				if (typeof fm.permalink !== "string" || !fm.permalink) fm.permalink = today + "-" + slug;
				delete fm.pubDate;
				if (state.schema !== s) return;
				var category = fm.category.replace(/[\/\\:*?"<>|]/g, "").trim();
				var path = [s.path, category, filename].filter(Boolean).join("/");
				if (state.items.some(function (item) { return item.path === path; })) { toast("已存在同名文件：" + path); return; }
				stagePut(path, window.EditorMd.stringify(fm, body), "chore: upload post " + filename);
				state.items.push({ name: filename, path: path, type: "file", local: true });
				renderList();
				selectItem(state.items.length - 1);
			};
			reader.onerror = function () { toast("无法读取这份文档"); };
			reader.readAsText(file);
		});
		input.click();
	}

		// 批量上传 .md 文档（笔记本专用）：文件名取日期，正文作为 Markdown 写入数组
	function uploadMdBatch() {
		var s = state.schema;
		if (!s || s.format !== "ts-array" || !s.batchMd) return;
		var input = document.createElement("input");
		input.type = "file";
		input.multiple = true;
		input.accept = ".md,.markdown,text/markdown,text/plain";
		input.addEventListener("change", function () {
			var files = input.files ? Array.prototype.slice.call(input.files) : [];
			if (!files.length) return;
			var total = files.length, done = 0, added = [], skipped = 0;
			var version = revision;
			files.forEach(function (file) {
				var reader = new FileReader();
				reader.onload = function () {
					var raw = String(reader.result || "");
					// 日期：文件名中的 YYYY-MM-DD，否则今天
					var fname = file.name.replace(/\.(md|markdown)$/i, "");
					var d = (fname.match(/(\d{4}-\d{2}-\d{2})/) || [])[1];
					var h = d || new Date().toISOString().slice(0, 10);
					if (state.items.concat(added).some(function (it) { return it && it.h === h; })) { skipped++; finish(); return; }
					added.push({ h: h, body: raw.replace(/^\n+/, "") });
					finish();
				};
				reader.onerror = function () { finish(); };
				reader.readAsText(file);
			});
			function finish() {
				done++;
				if (done < total || version !== revision) return;
				if (!added.length) { toast("没有可导入的笔记，跳过重复 " + skipped + " 篇"); return; }
				var entries = state.items.concat(added).sort(function (left, right) { return String(left.h || "").localeCompare(String(right.h || "")); });
				var source = dataSource(entries);
				showDiff(state.rawSource, source, function () {
					var original = state.items[state.index];
					stagePut(s.path, source, "chore(editor): import notebooks");
					state.rawSource = source;
					state.items = entries;
					state.index = entries.indexOf(original);
					renderList();
					if (!state.current) selectItem(0);
					toast("已暂存 " + added.length + " 篇，跳过重复 " + skipped + " 篇");
				});
			}
		});
		input.click();
	}

	// ---------- 新增/保存/删除（列表型） ----------

	function addItem() {
		var s = state.schema;
		var it = {};
		s.fields.forEach(function (f) {
			if (f.hidden) return;
			if (f.type === "boolean") it[f.key] = false;
			else if (f.type === "tags") it[f.key] = [];
			else if (f.type === "object") it[f.key] = {};
			else if (f.type === "object-list") it[f.key] = [];
			else it[f.key] = "";
		});
		// 自动为隐藏的 id 字段（动态/友链等）生成自增 id，防止新建项缺 id 导致评论区等依赖 id 的功能失效
		if (s.fields.some(function (field) { return field.hidden && field.key === "id" && field.type === "number"; })) {
			it.id = state.items.reduce(function (max, entry) { return Math.max(max, Number(entry.id) || 0); }, 0) + 1;
		}
		editData(-1, it);
		renderList();
	}

	function dataSource(items) {
		var schema = state.schema;
		var data = schema.format === "ts-object" ? items[0] : items;
		if (schema.format === "ts-map") {
			data = Object.fromEntries(items.map(function (category) { return [category.key, category.items]; }));
			if (Object.keys(data).length !== items.length || "" in data) throw new Error("分类名不能为空或重复");
		}
		var source = window.EditorTsIO.replace(state.rawSource, schema.varName, data);
		if (source == null) throw new Error("找不到数据段");
		return source;
	}

	function saveItem() {
		var s = state.schema;
		try {
			var newSource, entries;
			if (s.format === "md-posts") {
				var fields = Object.assign({}, state.current.data);
				// 锁定 permalink，确保文章 URL 不受分类文件夹影响
				var _base = (state.current.file.path.split("/").pop() || "").replace(/\.md$/, "");
				if (!fields.permalink) fields.permalink = _base;
				newSource = window.EditorMd.stringify(fields, state.current.body);
			} else if (s.format === "md-file") {
				var metadata = Object.assign({}, state.current);
				delete metadata.body;
				newSource = window.EditorMd.stringify(metadata, state.current.body);
			} else {
				entries = state.items.slice();
				entries[state.index < 0 ? entries.length : state.index] = structuredClone(state.current);
				newSource = dataSource(entries);
			}
			if (newSource === null) throw new Error("生成源码失败");
			if (state.rawSha) {
				// BOM 处理
				if (s.bom && newSource.charAt(0) !== "\uFEFF") newSource = "\uFEFF" + newSource;
			}
		} catch (error) {
			toast("保存前校验失败：" + error.message);
			return;
		}
		var revisionAtPreview = state.draft.record;
		showDiff(state.rawSource, newSource, function () {
			if (revisionAtPreview !== state.draft.record) { toast("内容已更新，请重新预览后保存"); return; }
			var curPath = s.format === "md-posts" ? state.current.file.path : s.path;
			// 按当前分类计算目标落盘路径（无分类则平铺根目录）
			var targetPath = curPath;
			if (s.format === "md-posts") {
				var _cat = String(state.current.data.category || "").replace(/[\/\\:*?"<>|]/g, "").trim();
				var _fname = curPath.split("/").pop();
				targetPath = _cat ? (s.path + "/" + _cat + "/" + _fname) : (s.path + "/" + _fname);
				if (targetPath !== curPath && state.items.some(function (file) { return file.path === targetPath; })) { toast("目标分类已有同名文章"); return; }
			}
			state.rawSource = newSource;
			if (targetPath !== curPath) {
				if (state.current.sha) {
					// 已存在 GitHub：删除旧路径 + 写入新路径（移动）
					stageDelete(curPath, "chore(editor): move post to " + targetPath);
					stagePut(targetPath, newSource, "chore(editor): move post to " + targetPath);
				} else {
					// 本地新建尚未推送：直接改落盘路径，撤销旧暂存避免删除不存在的文件
					delete state.staged[curPath];
					stagePut(targetPath, newSource, "chore(editor): new post to " + targetPath);
				}
				state.current.file.path = targetPath;
				state.current.file.name = targetPath.split("/").pop();
				state.current.file.local = true;
			} else {
				stagePut(targetPath, newSource, "chore(editor): update " + targetPath);
			}
			state.draft.saved();
			if (entries) {
				state.items = entries;
				if (state.index < 0) state.index = entries.length - 1;
				selectItem(state.index);
			} else if (s.format === "md-posts") selectItem(state.index);
			renderList();
		});
	}

	async function deleteItem() {
		var s = state.schema;
		var label = itemLabel(s, state.current.file || state.current, state.index);
		if (s.format === "ts-map") label += " 及其全部设备";
		if (!await UX.confirm("确认删除「" + label + "」及其本机草稿？已发布内容在推送后删除。")) return;
		if (s.format === "md-posts") {
			if (state.current.file.local) delete state.staged[state.current.file.path];
			else stageDelete(state.current.file.path, "chore(editor): delete post");
			state.items = state.items.filter(function (it) { return it !== state.current.file; });
		} else if (state.index >= 0) {
			var remaining = state.items.filter(function (entry, index) { return index !== state.index; });
			try { state.rawSource = dataSource(remaining); }
			catch (error) { toast(error.message); return; }
			state.items = remaining;
			stagePut(s.path, state.rawSource, "chore(editor): delete item");
		}
		state.draft.saved(); state.current = state.draft = null; state.index = -1;
		renderList(); renderPages(); updatePushBtn();
		$(".ed-panel").innerHTML = '<div class="ed-loading">请选择其他条目</div>';
	}

	// ---------- diff 预览 ----------

	function showDiff(oldSrc, newSrc, onConfirm) {
		var box = document.createElement("dialog");
		box.className = "ed-diff";
		box.setAttribute("aria-label", "暂存前预览");
		box.innerHTML =
			"<h3>暂存前预览（左：当前 右：新内容）</h3>" +
			"<div class='ed-diff-cols'><pre class='ed-diff-pre'>" + esc(oldSrc) + "</pre><pre class='ed-diff-pre'>" + esc(newSrc) + "</pre></div>" +
			"<div class='ed-actions'><button class='ef-btn' id='ed-diff-cancel'>取消</button><button class='ef-btn ef-btn-primary' id='ed-diff-ok'>确认保存</button></div>";
		document.body.appendChild(box);
		box.addEventListener("close", function () { box.remove(); });
		$("#ed-diff-cancel", box).onclick = function () { box.close(); };
		$("#ed-diff-ok", box).onclick = function () { box.close(); onConfirm(); };
		box.showModal();
	}

	function el(tag, cls, text) {
		var e = document.createElement(tag);
		if (cls) e.className = cls;
		if (text !== undefined) e.textContent = text;
		return e;
	}

	// ---------- 启动 ----------

	function pageName() {
		var m = /\/admin\/([^/?#]+)/.exec(location.pathname);
		return m ? m[1] : "";
	}

	function init() {
		var key = location.hash.slice(1);
		var schema = Object.hasOwn(window.EditorSchemas, key) ? window.EditorSchemas[key] : window.getSchema(pageName());
		if (!schema) {
			document.body.innerHTML = "<div style='padding:40px;font-family:sans-serif'>未知编辑器页面。请从站点导航栏 logo 进入。<br><a href='/" + "'>返回首页</a></div>";
			return;
		}
		state.schema = schema;
		var root = $("#editor-root");
		root.innerHTML =
			"<header class='ed-header'></header>" +
			"<div class='ed-body'><div class='ed-list'></div><div class='ed-panel'><div class='ed-loading'>加载中…</div></div></div>";
		renderHeader();
		loadPage();
		document.addEventListener("keydown", function (event) {
			if ((!event.metaKey && !event.ctrlKey) || event.key.toLowerCase() !== "s") return;
			event.preventDefault();
			if (!event.repeat && !$("dialog[open], .yuj-editor-overlay")) $(".ed-panel [data-save]")?.click();
		});
		window.EditorPages = renderPages;
	}

	document.addEventListener("editor-ready", init, { once: true });
})();
