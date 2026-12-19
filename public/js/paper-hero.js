/**
 * PaperHero 交互 —— 1:1 移植 flatpaper source/js/main.js 的 initHomeHero 段
 *
 * 移植的完整能力：
 *   · 贴纸随机摆放（4 个区域 + 随机旋转 -18°~+18°）
 *   · 贴纸拖拽（pointer 事件 + setPointerCapture + 3px 阈值 + 边界 clamp）
 *   · shuffle 按钮重新摆放
 *   · 下拉纸签平滑滚动（data-hero-scroll）
 *   · 下拉纸签随机背景（data-hero-cta-backgrounds，照搬 main.js 1008-1023）
 *   · 主题亮暗切换
 *   · 社交书签条超宽自动裁切（syncClippedHeroLinks）
 *   · 外链二次确认气泡（hero-visit-confirm）
 *   · 滚动时切换 body.is-hero-active
 *
 * 与原版差异：原版是 Hexo 全局 main.js 的一部分，这里抽成独立脚本，
 * 并加了幂等（swup 换页后重复执行不会重复绑定）。
 */
(function () {
	"use strict";

	var ROTATE_MIN = -18;
	var ROTATE_SPREAD = 36;
	var DRAG_THRESHOLD = 3;
	var STICKER_ENTRANCE_DELAY = 0.8;
	var STICKER_ENTRANCE_STEP = 0.1;
	var STICKER_SHUFFLE_STEP = 0.05;
	var STICKER_ZONES = [
		{ leftMin: 4, leftMax: 19, topMin: 8, topMax: 78 },
		{ leftMin: 78, leftMax: 90, topMin: 8, topMax: 78 },
		{ leftMin: 20, leftMax: 72, topMin: 6, topMax: 20 },
		{ leftMin: 20, leftMax: 72, topMin: 76, topMax: 88 },
	];

	function clamp(value, min, max) {
		return Math.max(min, Math.min(max, value));
	}

	function randomRotate() {
		return ROTATE_MIN + Math.random() * ROTATE_SPREAD;
	}

	/* ---------------- 打字机（对应原版 home_hero.typed） ----------------
	 * 逐字打出 data-typed-lines 里的文案，打完停一会儿擦掉换下一句。
	 * 减少动效 / 没有 lines 时直接显示第一行，读者永远看得到完整文案。 */
	function initTyped() {
		var hosts = document.querySelectorAll("[data-typed]");
		if (!hosts.length) return;

		var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

		Array.prototype.forEach.call(hosts, function (host) {
			if (host.dataset.typedBound === "1") return;
			host.dataset.typedBound = "1";

			var holder = host.querySelector("[data-typed-text]") || host;
			var lines = [];
			try {
				lines = JSON.parse(host.getAttribute("data-typed-lines") || "[]");
			} catch (e) {
				lines = [];
			}
			if (!Array.isArray(lines) || lines.length === 0) return;

			var speed = parseInt(host.getAttribute("data-typed-speed"), 10);
			if (!isFinite(speed) || speed <= 0) speed = 150;
			var loop = host.getAttribute("data-typed-loop") !== "0";

			if (reduceMotion) {
				holder.textContent = lines[0];
				return;
			}

			var lineIndex = 0;
			var charIndex = 0;
			var erasing = false;
			var timer = null;
			var HOLD = 2200; // 打完停顿
			// 原版 Typed.js 的默认 startDelay 300 / backSpeed 50，此处对齐
			var START_DELAY = 300;
			var BACK_SPEED = 50;

			holder.textContent = "";
			host.classList.add("is-typing");

			function schedule(delay, fn) {
				timer = window.setTimeout(fn, delay);
			}

			function finish() {
				if (timer) window.clearTimeout(timer);
				host.classList.remove("is-typing");
			}

			function step() {
				var text = lines[lineIndex] || "";

				if (!erasing) {
					charIndex += 1;
					holder.textContent = text.slice(0, charIndex);
					if (charIndex >= text.length) {
						// 最后一句且不循环：停在完整文案上
						if (!loop && lineIndex === lines.length - 1) {
							finish();
							return;
						}
						erasing = true;
						schedule(HOLD, step);
						return;
					}
					// 中文标点后多停一拍，读起来更像手写
					var last = text.charAt(charIndex - 1);
					schedule(/[，。！？、；：…—]/.test(last) ? speed * 4 : speed, step);
					return;
				}

				charIndex -= 1;
				holder.textContent = text.slice(0, Math.max(0, charIndex));
				if (charIndex <= 0) {
					erasing = false;
					lineIndex = (lineIndex + 1) % lines.length;
					schedule(speed * 2, step);
					return;
				}
				schedule(Math.max(20, Math.round(BACK_SPEED)), step);
			}

			schedule(START_DELAY, step);
		});
	}

	function initPaperHero() {
		var hero = document.querySelector("[data-paper-hero]");
		if (!hero || hero.dataset.paperHeroBound === "1") return;
		hero.dataset.paperHeroBound = "1";

		var homeTarget = document.getElementById("paper-home-content");
		var header =
			document.querySelector("#navbar-wrapper") ||
			document.querySelector("#navbar");

		/* ---------------- 外链二次确认气泡 ---------------- */
		// 只有真正离开本站（不同主域）的链接才二次确认；同站子域（home. / notes. /
		// www.）直接放行，避免站内跳转也弹窗。
		function siteRoot(host) {
			var parts = String(host || "").split(".");
			return parts.length > 2 ? parts.slice(-2).join(".") : host;
		}

		function isExternalHref(href) {
			if (!href) return false;
			if (href.charAt(0) === "#") return false;
			var url;
			try {
				url = new URL(href, window.location.href);
			} catch (e) {
				return false;
			}
			if (url.protocol !== "http:" && url.protocol !== "https:")
				return false;
			if (url.origin === window.location.origin) return false;
			var bare = String(window.location.hostname || "").replace(
				/^www\./,
				"",
			);
			// IP / localhost 没法比主域，只认 origin
			if (!bare || /^[\d.]+$/.test(bare)) return true;
			return (
				siteRoot(String(url.hostname || "").replace(/^www\./, "")) !==
				siteRoot(bare)
			);
		}

		// 以 DOM 为准收口，避免闭包变量与实际节点不同步导致气泡关不掉
		function closeVisitConfirm() {
			var bubbles = hero.querySelectorAll(".hero-visit-confirm");
			for (var i = 0; i < bubbles.length; i += 1) {
				if (bubbles[i].parentNode)
					bubbles[i].parentNode.removeChild(bubbles[i]);
			}
		}

		function openVisitConfirm(trigger) {
			closeVisitConfirm();
			var href = trigger.getAttribute("href") || "";
			if (!href) return;
			var label =
				trigger.getAttribute("aria-label") ||
				trigger.getAttribute("title") ||
				trigger.textContent ||
				"链接";

			var bubble = document.createElement("div");
			bubble.className = "hero-visit-confirm";
			bubble.setAttribute("role", "group");
			bubble.setAttribute("aria-label", "要访问 " + label + " 吗？");

			var text = document.createElement("p");
			text.textContent = "要访问 " + label + " 吗？";
			bubble.appendChild(text);

			var actions = document.createElement("div");
			actions.className = "hero-visit-confirm__actions";

			var visit = document.createElement("button");
			visit.type = "button";
			visit.className = "hero-visit-confirm__visit";
			visit.textContent = "访问";
			visit.addEventListener("click", function (event) {
				event.preventDefault();
				event.stopPropagation();
				var target = trigger.getAttribute("target");
				closeVisitConfirm();
				if (target === "_blank")
					window.open(href, "_blank", "noopener,noreferrer");
				else window.location.href = href;
			});

			var cancel = document.createElement("button");
			cancel.type = "button";
			cancel.className = "hero-visit-confirm__cancel";
			cancel.textContent = "取消";
			cancel.addEventListener("click", function (event) {
				event.preventDefault();
				event.stopPropagation();
				closeVisitConfirm();
			});
			// 指针按下就吞掉，防止 hero 的拖拽/文档点击逻辑抢先处理
			[cancel, visit].forEach(function (button) {
				button.addEventListener("pointerdown", function (event) {
					event.stopPropagation();
				});
			});

			actions.appendChild(visit);
			actions.appendChild(cancel);
			bubble.appendChild(actions);
			hero.appendChild(bubble);

			var heroRect = hero.getBoundingClientRect();
			var triggerRect = trigger.getBoundingClientRect();
			var bubbleRect = bubble.getBoundingClientRect();
			var left =
				triggerRect.left -
				heroRect.left +
				triggerRect.width / 2 -
				bubbleRect.width / 2;
			var top =
				triggerRect.top -
				heroRect.top -
				bubbleRect.height -
				12;

			left = clamp(left, 12, hero.clientWidth - bubbleRect.width - 12);
			if (top < 12) top = triggerRect.bottom - heroRect.top + 12;
			top = clamp(top, 12, hero.clientHeight - bubbleRect.height - 12);
			bubble.style.left = left + "px";
			bubble.style.top = top + "px";
			visit.focus({ preventScroll: true });
		}

		/* ---------------- 下拉滚动 ---------------- */
		function homeTop() {
			if (!homeTarget) return hero.offsetTop + hero.offsetHeight;
			var headerHeight = header ? header.getBoundingClientRect().height : 0;
			var offset = headerHeight ? headerHeight + 56 : 56;
			return Math.max(
				0,
				homeTarget.getBoundingClientRect().top +
					window.pageYOffset -
					offset,
			);
		}

		function scrollToHome() {
			closeVisitConfirm();
			var top = homeTop();
			var reduce = window.matchMedia(
				"(prefers-reduced-motion: reduce)",
			).matches;
			window.scrollTo({ top: top, behavior: reduce ? "auto" : "smooth" });
		}

		var scrollLinks = hero.querySelectorAll("[data-hero-scroll]");
		scrollLinks.forEach(function (link) {
			link.addEventListener("click", function (event) {
				var href = link.getAttribute("href") || "";
				if (href.charAt(0) !== "#") return;
				var target = document.getElementById(href.slice(1));
				if (!target) return;
				event.preventDefault();
				// Swup listens on document and rewrites the URL for same-page
				// hash links. Stop propagation so the reference behaviour holds:
				// scrolling works, but the URL stays clean.
				if (event.stopPropagation) event.stopPropagation();
				scrollToHome();
			});
		});

		hero
			.querySelectorAll(".home-hero__nav-link")
			.forEach(function (link) {
				link.addEventListener("click", function (event) {
					// 站内链接（含本站子域）直接走原生跳转；data-visit-confirm="1" 的强制弹
					var needConfirm =
						link.getAttribute("data-visit-confirm") === "1" ||
						isExternalHref(link.getAttribute("href"));
					if (!needConfirm) return;
					event.preventDefault();
					event.stopPropagation();
					openVisitConfirm(link);
				});
			});

		/* ---------------- 随机背景图（多图时） ---------------- */
		function applyRandomHeroImage() {
			var rawImages = hero.getAttribute("data-hero-images");
			if (!rawImages) return;
			// 首帧内联 loader 已经挑过图（渐进开屏要在首帧前定下背景图），
			// 这里不能再随机一次，否则照片会二次加载并抖动。
			if (hero.getAttribute("data-hero-image-picked") === "1") return;
			var images = [];
			try {
				images = JSON.parse(rawImages);
			} catch (e) {
				images = [];
			}
			images = images.filter(function (image) {
				return typeof image === "string" && image;
			});
			if (images.length < 2) return;
			var selected = images[Math.floor(Math.random() * images.length)];
			var next = 'url("' + selected.replace(/"/g, '\\"') + '")';
			if (hero.style.getPropertyValue("--hero-bg-image").trim() === next)
				return;
			hero.style.setProperty("--hero-bg-image", next);
		}
		applyRandomHeroImage();

		/* ---------------- 照片滚动离场（照搬 initHeroScrollExit） ---------------- */
		(function initHeroScrollExit() {
			if (!hero.classList.contains("home-hero--progressive")) return;
			if (
				window.matchMedia &&
				window.matchMedia("(prefers-reduced-motion: reduce)").matches
			)
				return;

			var EXIT_ZOOM = 0.3;
			var EXIT_BLUR = 12;
			var ticking = false;

			function update() {
				ticking = false;
				var rect = hero.getBoundingClientRect();
				var height = Math.max(rect.height, 1);
				var progress = Math.max(0, Math.min(1, -rect.top / height));
				hero.style.setProperty(
					"--hero-media-scale",
					(1 + progress * EXIT_ZOOM).toFixed(3),
				);
				if (progress > 0) {
					hero.style.setProperty(
						"--hero-media-filter",
						"blur(" + (progress * EXIT_BLUR).toFixed(1) + "px)",
					);
				} else {
					hero.style.removeProperty("--hero-media-filter");
				}
			}

			function schedule() {
				if (ticking) return;
				ticking = true;
				window.requestAnimationFrame(update);
			}

			window.addEventListener("scroll", schedule, { passive: true });
			window.addEventListener("resize", schedule);
			update();
		})();

		/* ---------------- 下拉纸签随机背景（照搬 flatpaper main.js 1008-1023） ---------------- */
		function applyRandomHeroCtaBackground() {
			var trigger = hero.querySelector("[data-hero-cta-backgrounds]");
			if (!trigger) return;
			var rawImages = trigger.getAttribute("data-hero-cta-backgrounds");
			if (!rawImages) return;
			var images = [];
			try {
				images = JSON.parse(rawImages);
			} catch (e) {
				images = [];
			}
			images = images.filter(function (image) {
				return typeof image === "string" && image;
			});
			if (images.length < 2) return;
			var selected = images[Math.floor(Math.random() * images.length)];
			var next = 'url("' + selected.replace(/"/g, '\\"') + '")';
			if (trigger.style.getPropertyValue("--hero-cta-bg").trim() === next)
				return;
			trigger.style.setProperty("--hero-cta-bg", next);
		}
		applyRandomHeroCtaBackground();

		/* ---------------- 社交书签条裁切 ---------------- */
		var heroSocialLinks = hero.querySelector(".home-hero__links");
		function syncClippedHeroLinks() {
			if (!heroSocialLinks) return;
			heroSocialLinks.style.setProperty("--hero-links-offset", "0px");
			Array.prototype.forEach.call(
				heroSocialLinks.querySelectorAll("a"),
				function (link) {
					link.style.visibility = "";
					link.style.pointerEvents = "";
					link.removeAttribute("aria-hidden");
					link.removeAttribute("tabindex");
				},
			);
			var containerWidth = heroSocialLinks.clientWidth;
			var visibleRight = 0;
			Array.prototype.forEach.call(
				heroSocialLinks.querySelectorAll("a"),
				function (link) {
					var clipped = link.offsetLeft + link.offsetWidth > containerWidth + 1;
					if (clipped) {
						link.style.visibility = "hidden";
						link.style.pointerEvents = "none";
						link.setAttribute("aria-hidden", "true");
						link.setAttribute("tabindex", "-1");
					} else {
						visibleRight = Math.max(
							visibleRight,
							link.offsetLeft + link.offsetWidth,
						);
					}
				},
			);
			var offset = Math.max(0, Math.floor((containerWidth - visibleRight) / 2));
			heroSocialLinks.style.setProperty("--hero-links-offset", offset + "px");
		}
		window.requestAnimationFrame(syncClippedHeroLinks);
		window.addEventListener(
			"resize",
			function () {
				window.requestAnimationFrame(syncClippedHeroLinks);
			},
			{ passive: true },
		);
		if (window.ResizeObserver && heroSocialLinks) {
			new ResizeObserver(function () {
				window.requestAnimationFrame(syncClippedHeroLinks);
			}).observe(heroSocialLinks);
		}

		/* ---------------- 首屏激活态（供 body::before 淡出 + 顶部遮罩显隐） ---------------- */
		// has-paper-hero：标记「本页有 hero」。首屏页由 Layout.astro SSR 预置，
		// 这里再补一次是幂等的（PaperHero.astro 内联脚本首帧也会打标）。
		// is-hero-active：hero 仍在视口内，两个消费者：
		//   ① paper-theme.css / paper-hero.css 的首屏纸张底纹淡出；
		//   ② paper-header.css 的 body::after 顶部遮罩（hero 在首屏时隐藏，防纸色白条）。
		// 只按「hero 是否还在视口」判定，不参与「导航是否吸顶」。
		document.body.classList.add("has-paper-hero");
		var heroScrollTicking = false;
		function setHeroActive() {
			var y = window.pageYOffset;
			var bottom = hero.offsetTop + hero.offsetHeight;
			document.body.classList.toggle("is-hero-active", y < bottom - 80);

			// is-nav-docked：导航栏「吸附到位」标记 —— **仅供调试，无 CSS 消费者**。
			// ⚠️ 铁律（两次踩坑）：绝不能拿它去隐藏顶部遮罩 ——
			//   sticky top:16px 决定导航上方永远有 16px 缝隙，遮罩一退场就永久漏内容
			//   （245b3c28 这么干过，2026-10-10 首页吸顶后缝隙漏内容即此因）。
			//   且遮罩 z-index:45 < #top-row:50，本就盖不住导航与纸胶带，无需退场。
			var header = document.querySelector("#top-row .site-header") ||
				document.querySelector(".site-header");
			if (header) {
				document.body.classList.toggle(
					"is-nav-docked",
					header.getBoundingClientRect().top <= 17
				);
			}
		}
		window.addEventListener(
			"scroll",
			function () {
				if (heroScrollTicking) return;
				heroScrollTicking = true;
				window.requestAnimationFrame(function () {
					setHeroActive();
					heroScrollTicking = false;
				});
			},
			{ passive: true },
		);
		setHeroActive();

		/* ---------------- 主题亮暗切换 ---------------- */
		var themeToggle = hero.querySelector(".js-theme-toggle");
		if (themeToggle) {
			themeToggle.addEventListener("click", function () {
				var root = document.documentElement;
				var isDark = root.classList.contains("dark");
				var next = isDark ? "light" : "dark";
				root.classList.toggle("dark", !isDark);
				try {
					localStorage.setItem("theme", next);
				} catch (e) {}
				window.dispatchEvent(
					new CustomEvent("theme-changed", { detail: { theme: next } }),
				);
			});
		}

		/* ---------------- 贴纸：随机摆放 + 拖拽 + shuffle ---------------- */
		var stickers = Array.prototype.slice.call(
			hero.querySelectorAll("[data-hero-sticker]"),
		);
		var stickerEntrance = hero.classList.contains("home-hero--entrance");

		// 贴纸图片解码失败就别留一个塌成几像素的空按钮（曾有 webp 二进制损坏，
		// 浏览器把按钮压到 17px 高的幽灵块）。失败的贴纸直接隐藏，布局不受影响。
		stickers.forEach(function (sticker) {
			var img = sticker.querySelector("img");
			if (!img) return;
			var drop = function () {
				sticker.hidden = true;
				sticker.setAttribute("aria-hidden", "true");
			};
			if (img.complete && img.naturalWidth === 0) drop();
			else img.addEventListener("error", drop);
		});

		function slapStickers(baseDelay, step) {
			stickers.forEach(function (sticker) {
				sticker.classList.remove("is-slapped");
			});
			// Flush styles so re-adding the class restarts the animation.
			void hero.offsetWidth;
			stickers.forEach(function (sticker, index) {
				sticker.style.setProperty(
					"--hero-sticker-delay",
					(baseDelay + index * step).toFixed(2) + "s",
				);
				sticker.classList.add("is-slapped");
			});
		}

		function releaseStickers() {
			if (!hero.classList.contains("is-entering")) return;
			var startedAt = parseFloat(hero.getAttribute("data-entrance-at")) || 0;
			var waited = window.performance
				? (performance.now() - startedAt) / 1000
				: 0;
			slapStickers(
				Math.max(0, STICKER_ENTRANCE_DELAY - waited),
				STICKER_ENTRANCE_STEP,
			);
			hero.classList.remove("is-entering");
		}

		if (!stickers.length || !hero.classList.contains("has-draggable-stickers")) {
			releaseStickers();
			return;
		}

		function randomizeSticker(sticker) {
			var zone = STICKER_ZONES[Math.floor(Math.random() * STICKER_ZONES.length)];
			var left = zone.leftMin + Math.random() * (zone.leftMax - zone.leftMin);
			var top = zone.topMin + Math.random() * (zone.topMax - zone.topMin);
			sticker.style.left = left + "%";
			sticker.style.top = top + "%";
			sticker.style.right = "auto";
			sticker.style.bottom = "auto";
			sticker.style.transform = "rotate(" + randomRotate().toFixed(1) + "deg)";
		}

		stickers.forEach(function (sticker) {
			randomizeSticker(sticker);

			var state = null;

			sticker.addEventListener("click", function (event) {
				if (sticker.dataset.heroDragged === "1") {
					event.preventDefault();
					event.stopPropagation();
					delete sticker.dataset.heroDragged;
					return;
				}
				if (
					sticker.matches &&
					sticker.matches("a.hero-sticker--custom[href]")
				) {
					if (!isExternalHref(sticker.getAttribute("href"))) return;
					event.preventDefault();
					event.stopPropagation();
					openVisitConfirm(sticker);
				}
			});

			sticker.addEventListener("pointerdown", function (event) {
				if (event.button !== 0 && event.pointerType === "mouse") return;
				var heroRect = hero.getBoundingClientRect();
				var rect = sticker.getBoundingClientRect();
				state = {
					offsetX: event.clientX - rect.left,
					offsetY: event.clientY - rect.top,
					startX: event.clientX,
					startY: event.clientY,
					heroLeft: heroRect.left,
					heroTop: heroRect.top,
					maxX: hero.clientWidth - sticker.offsetWidth,
					maxY: hero.clientHeight - sticker.offsetHeight,
					moved: false,
				};
				sticker.style.transform =
					"rotate(" + randomRotate().toFixed(1) + "deg)";
				sticker.style.left = rect.left - heroRect.left + "px";
				sticker.style.top = rect.top - heroRect.top + "px";
				sticker.style.right = "auto";
				sticker.style.bottom = "auto";
				sticker.style.zIndex = "6";
				sticker.classList.add("is-dragging");
				if (sticker.setPointerCapture)
					sticker.setPointerCapture(event.pointerId);
			});

			sticker.addEventListener("pointermove", function (event) {
				if (!state) return;
				if (
					Math.abs(event.clientX - state.startX) > DRAG_THRESHOLD ||
					Math.abs(event.clientY - state.startY) > DRAG_THRESHOLD
				) {
					state.moved = true;
				}
				var x = clamp(
					event.clientX - state.heroLeft - state.offsetX,
					0,
					state.maxX,
				);
				var y = clamp(
					event.clientY - state.heroTop - state.offsetY,
					0,
					state.maxY,
				);
				sticker.style.left = x + "px";
				sticker.style.top = y + "px";
				if (state.moved) event.preventDefault();
			});

			function endDrag(event, cancelled) {
				if (!state) return;
				var moved = state.moved;
				state = null;
				sticker.style.zIndex = "";
				sticker.classList.remove("is-dragging");
				if (moved && !cancelled) {
					sticker.dataset.heroDragged = "1";
					window.setTimeout(function () {
						delete sticker.dataset.heroDragged;
					}, 400);
				}
				if (sticker.releasePointerCapture && event && event.pointerId != null) {
					try {
						sticker.releasePointerCapture(event.pointerId);
					} catch (e) {}
				}
			}

			sticker.addEventListener("pointerup", function (event) {
				endDrag(event, false);
			});
			sticker.addEventListener("pointercancel", function (event) {
				endDrag(event, true);
			});
		});

		releaseStickers();

		var shuffleButton = hero.querySelector(".js-hero-shuffle");
		if (shuffleButton) {
			shuffleButton.addEventListener("click", function () {
				closeVisitConfirm();
				stickers.forEach(function (sticker) {
					delete sticker.dataset.heroDragged;
					sticker.style.zIndex = "";
					sticker.classList.remove("is-dragging");
					randomizeSticker(sticker);
				});
				if (stickerEntrance) slapStickers(0, STICKER_SHUFFLE_STEP);
			});
		}

		document.addEventListener("click", function (event) {
			if (!hero.querySelector(".hero-visit-confirm")) return;
			if (
				event.target.closest &&
				event.target.closest(".hero-visit-confirm")
			)
				return;
			if (
				event.target.closest &&
				event.target.closest(
					'a.hero-sticker--custom[href], .home-hero__nav-link',
				)
			)
				return;
			closeVisitConfirm();
		});
		document.addEventListener("keydown", function (event) {
			if (event.key === "Escape") closeVisitConfirm();
		});
	}

	function boot() {
		initPaperHero();
		initTyped();
	}

	if (document.readyState === "loading") {
		document.addEventListener("DOMContentLoaded", boot);
	} else {
		boot();
	}

	// swup 无刷新换页后重新初始化
	document.addEventListener("page:view", boot);
	document.addEventListener("content:replace", boot);
	document.addEventListener("swup:page:view", boot);
})();
