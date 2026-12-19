/**
 * 堆叠相册 / 悬停翻牌 / 赞赏名单金额上色
 * 移植自 Homulilly/hexo-theme-flatpaper 的 main.js 同名段落
 *
 * 设计要点（与参考站一致）：
 *   · markup 出厂是「普通图片块」，JS 加 .is-stacked 才变成牌堆 ——
 *     禁用 JS 时读者看到的是一组正常图片，不是空白。
 *   · 卡片占位尺寸来自 CSS 自定义属性（--fp-card-h-w 等），JS 用
 *     offsetWidth/offsetHeight 量，不在脚本里写死第二份数字。
 *   · 缩放看「牌堆实际可用宽度」而不是像素断点，窄侧栏 / 平板分栏 /
 *     手机同一套逻辑。
 *   · 牌堆可聚焦：Enter / → 翻下一张；Space 故意不绑（它是翻页键）。
 *   · 悬停翻牌按「当前顺序里的卡片」查找，绝不按原始下标取卡 ——
 *     漏一次 restore 就会翻错封面。
 *   · 幂等：每个牌堆只初始化一次（data-fp-stack-bound），Swup 换页后
 *     只处理新出现的牌堆。
 */
(function () {
	"use strict";

	// 文章里的牌堆扇得更开、抬得更高；小号导航牌堆几乎不抬
	var ARTICLE = { offset: 10, rotation: 1.6, rotationMax: 6, lift: 46 };
	var NAV = { offset: 6, rotation: 1.2, rotationMax: 4, lift: 0 };

	// 防盗链兜底：markup 已带 referrerpolicy="no-referrer"，这里只处理
	// 「带 referer 的请求先被 403 缓存住」那种历史遗留错误，且只针对
	// 相册里的图片，不动页面上其它 img。
	function bindRetry(img) {
		img.addEventListener("error", function () {
			if (img.getAttribute("data-fp-retried")) return;
			img.setAttribute("data-fp-retried", "1");
			img.setAttribute("referrerpolicy", "no-referrer");
			var src = img.getAttribute("src");
			img.setAttribute("src", "");
			img.setAttribute("src", src);
		});
	}

	// 作者写的 data-orient 优先；没写的等图片解码完按自己的宽高比判断
	function applyOrientation(card, img) {
		var value = card.getAttribute("data-orient");
		if (!value) {
			value = (img.naturalWidth || 0) > (img.naturalHeight || 0) ? "h" : "v";
		}
		card.classList.toggle("fp-stack__card--h", value === "h");
		card.classList.toggle("fp-stack__card--v", value === "v");
	}

	// 旋转后的实际占位（从元素上量，不重复写死尺寸）
	function metrics(state, card, index) {
		var width = card.offsetWidth || 0;
		var height = card.offsetHeight || 0;
		var angle =
			(Math.min(index * state.cfg.rotation, state.cfg.rotationMax) * Math.PI) /
			180;
		var cos = Math.abs(Math.cos(angle));
		var sin = Math.abs(Math.sin(angle));
		return {
			width: width * cos + height * sin,
			height: height * cos + width * sin,
			offset: index * state.cfg.offset,
		};
	}

	function layout(state) {
		var cards = state.cards;
		var count = cards.length;
		var widest = 0;
		var reach = 0;
		var sizes = [];
		var i;

		for (i = 0; i < count; i++) {
			var m = metrics(state, cards[i], i);
			sizes.push(m);
			widest = Math.max(widest, m.width);
			// 卡片居中下压，牌堆高度要同时盖住最低下沿与最高上沿
			reach = Math.max(reach, m.offset + m.height / 2, m.height / 2 - m.offset);
		}

		// 只有真的放不下才缩：量的是牌堆所在容器的实际宽度
		var parent = state.deck.parentNode;
		var room = Math.max(state.deck.clientWidth, (parent && parent.clientWidth) || 0);
		state.scale = room > 0 && widest > 0 ? Math.min(1, room / widest) : 1;

		var declared =
			parseFloat(
				getComputedStyle(state.deck).getPropertyValue("--fp-stack-h"),
			) || 0;
		state.deck.style.height =
			Math.max(declared, reach * 2) * state.scale + "px";

		for (i = 0; i < count; i++) {
			var card = cards[i];
			var rotation =
				(i % 2 === 0 ? 1 : -1) *
				Math.min(i * state.cfg.rotation, state.cfg.rotationMax);
			card.style.transform =
				"translate(-50%, -50%)" +
				" translateY(" +
				sizes[i].offset * state.scale +
				"px)" +
				" rotate(" +
				rotation +
				"deg)" +
				" scale(" +
				state.scale +
				")";
			card.style.zIndex = String(count - i);
			card.classList.toggle("is-top", i === 0);
		}
	}

	// 无动画排版：首次布局、以及图片解码后改变卡片形状时用（那不是读者
	// 的操作，不该有滑动）。.is-ready 只在「允许过渡」时挂上。
	function layoutInstant(state) {
		state.deck.classList.remove("is-ready");
		layout(state);
		void state.deck.offsetWidth;
		state.deck.classList.add("is-ready");
	}

	// 抽起最上面那张，再压回牌堆底部
	function advance(state) {
		if (state.animating) return;
		var top = state.cards[0];
		if (!top) return;
		state.animating = true;
		top.classList.add("is-taking");

		var lifted = state.scale * 1.05;
		if (state.scale < 1) {
			var m = metrics(state, top, 0);
			var parent = state.deck.parentNode;
			var room = Math.max(
				state.deck.clientWidth,
				(parent && parent.clientWidth) || 0,
			);
			if (room > 0 && m.width > 0) lifted = Math.min(lifted, room / m.width);
		}
		top.style.transform =
			"translate(-50%, -50%)" +
			" translateY(" +
			-state.cfg.lift * state.scale +
			"px) rotate(0deg) scale(" +
			lifted +
			")";

		var timer;
		var done = false;
		function settle(event) {
			// width/height 也有过渡，只有位移结束才算抽牌完成
			if (event && event.propertyName !== "transform") return;
			// transitionend 与 700ms 兜底可能先后到达，只认第一次
			if (done) return;
			done = true;
			top.removeEventListener("transitionend", settle);
			clearTimeout(timer);
			top.classList.remove("is-taking");
			state.cards.push(state.cards.shift());
			layout(state);
			state.animating = false;
		}
		top.addEventListener("transitionend", settle);
		// 过渡事件可能永远不来（减少动效会关掉过渡、后台标签页会丢帧）
		timer = setTimeout(settle, 700);
	}

	function build(deck, cfg) {
		var cards = [].slice.call(deck.querySelectorAll(".fp-stack__card"));
		if (cards.length < 2) return null;
		var state = {
			deck: deck,
			cards: cards,
			order: cards.slice(),
			cfg: cfg,
			scale: 1,
			animating: false,
		};
		deck.classList.add("is-stacked");

		cards.forEach(function (card) {
			var img = card.querySelector("img");
			if (!img) return;
			bindRetry(img);
			if (img.complete) {
				applyOrientation(card, img);
			} else {
				img.addEventListener("load", function () {
					applyOrientation(card, img);
					if (!state.animating) layoutInstant(state);
				});
			}
		});

		var ticking = false;
		window.addEventListener("resize", function () {
			if (ticking || state.animating) return;
			ticking = true;
			requestAnimationFrame(function () {
				ticking = false;
				layout(state);
			});
		});

		layoutInstant(state);
		return state;
	}

	function initStackAlbums() {
		var decks = document.querySelectorAll(".fp-stack");
		if (!decks.length) return;

		for (var i = 0; i < decks.length; i++) {
			var deck = decks[i];
			if (deck.getAttribute("data-fp-stack-bound") === "1") continue;
			deck.setAttribute("data-fp-stack-bound", "1");

			var nav = deck.classList.contains("fp-stack--nav")
				? deck.closest(".fp-stacknav")
				: null;
			var state = build(deck, nav ? NAV : ARTICLE);
			if (!state) continue;

			if (!nav) {
				(function (state) {
					state.deck.addEventListener("click", function (event) {
						var card =
							event.target && event.target.closest
								? event.target.closest(".fp-stack__card")
								: null;
						if (card !== state.cards[0]) return;
						if (!card.classList.contains("is-taking")) advance(state);
					});
					// 堆叠态只有最上面那张清晰，不给键盘路径的话其余照片
					// 对不用鼠标的人就是不存在的
					state.deck.setAttribute("tabindex", "0");
					state.deck.addEventListener("keydown", function (event) {
						if (event.key !== "Enter" && event.key !== "ArrowRight") return;
						event.preventDefault();
						advance(state);
					});
				})(state);
				continue;
			}

			// 导航牌堆：由名字列表驱动，悬停 / 聚焦把对应封面翻到顶层，
			// 移开恢复原顺序
			(function (state, navEl) {
				var links = navEl.querySelectorAll(
					".fp-stacknav__list [data-fp-stack-index]",
				);
				for (var k = 0; k < links.length; k++) {
					(function (link) {
						var index = parseInt(link.getAttribute("data-fp-stack-index"), 10);
						if (!isFinite(index) || index < 0 || index >= state.order.length) {
							return;
						}
						function bring() {
							var target = state.order[index];
							// 在「当前顺序」里找卡，绝不按原始下标取
							var at = state.cards.indexOf(target);
							if (at < 1) return;
							state.cards.splice(at, 1);
							state.cards.unshift(target);
							layout(state);
						}
						function restore() {
							state.cards = state.order.slice();
							layout(state);
						}
						link.addEventListener("mouseenter", bring);
						link.addEventListener("mouseleave", restore);
						link.addEventListener("focus", bring);
						link.addEventListener("blur", restore);
					})(links[k]);
				}
			})(state, nav);
		}
	}

	// 赞赏名单金额档位：扫 .reward-list__amount 的文本（¥100 → --100），
	// markup 里已经写了档位类的以作者为准
	function initRewardList() {
		var amounts = document.querySelectorAll(".reward-list__amount");
		var tiers = ["100", "50", "20", "10", "5", "1"];
		for (var i = 0; i < amounts.length; i++) {
			var el = amounts[i];
			if (el.className.indexOf("reward-list__amount--") > -1) continue;
			var match = (el.textContent || "").match(/(\d+(?:\.\d+)?)/);
			var value = match ? parseFloat(match[1]) : NaN;
			if (!isFinite(value)) continue;
			for (var t = 0; t < tiers.length; t++) {
				if (value >= parseInt(tiers[t], 10)) {
					el.classList.add("reward-list__amount--" + tiers[t]);
					break;
				}
			}
		}
	}

	function init() {
		initStackAlbums();
		initRewardList();
	}

	init();

	["content:replace", "swup:page:view", "swup:enable", "astro:page-load"].forEach(
		function (name) {
			document.addEventListener(name, function () {
				setTimeout(init, 0);
			});
		},
	);
})();
