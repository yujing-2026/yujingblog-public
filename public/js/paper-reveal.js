/**
 * 滚动渐入（移植自 Homulilly/hexo-theme-flatpaper 的 initReveal）
 *
 * 原版行为：
 *   · <head> 内联脚本给 <html> 加 reveal-ready（首帧前，避免内容先闪一下再隐藏）；
 *   · main.js 用 IntersectionObserver（rootMargin: 0 0 -8%、threshold: 0.05）
 *     给进入视口的元素加 is-revealed 并 unobserve；
 *   · window.flatpaperRevealReady 是给内联看门狗的信号：2 秒内没置位就摘掉
 *     reveal-ready，内容照常显示。
 *
 * 本站差异：
 *   · .reveal 类由本脚本按选择器批量添加（模板里不用逐个写），这样 Swup 换页
 *     后新内容也能被同一套逻辑接管，且无 JS 时根本不会被隐藏。
 *   · 监听 Swup / Astro 的换页事件重新扫描，站内跳转后渐入继续有效。
 */
(function () {
	"use strict";

	// 参与渐入的元素（首个 .reveal 兼容手写标记）
	var SELECTOR = [
		".reveal",
		".section-head",
		".side-card",
		".post-list > *",
		".paper-main > .pager",
		".paper-main > .empty-paper",
	].join(",");

	var seen = typeof WeakSet === "function" ? new WeakSet() : null;
	var observer = null;
	var reduceMotion = false;

	function prefersReduced() {
		return !!(
			window.matchMedia &&
			window.matchMedia("(prefers-reduced-motion: reduce)").matches
		);
	}

	function ensureObserver() {
		if (observer || !("IntersectionObserver" in window)) return observer;
		observer = new IntersectionObserver(
			function (entries) {
				for (var i = 0; i < entries.length; i++) {
					var entry = entries[i];
					if (!entry.isIntersecting) continue;
					entry.target.classList.add("is-revealed");
					observer.unobserve(entry.target);
				}
			},
			{ rootMargin: "0px 0px -8% 0px", threshold: 0.05 },
		);
		return observer;
	}

	function init() {
		var root = document.documentElement;
		reduceMotion = prefersReduced();
		if (reduceMotion || !("IntersectionObserver" in window)) {
			// 不参与渐入：直接保证内容可见
			root.classList.remove("reveal-ready");
			return;
		}
		// 告诉内联看门狗「观察器已经接上了」
		window.flatpaperRevealReady = true;
		var io = ensureObserver();
		if (!io) return;

		var els = document.querySelectorAll(SELECTOR);
		var vh = window.innerHeight || 0;
		for (var i = 0; i < els.length; i++) {
			var el = els[i];
			if (seen && seen.has(el)) continue;
			el.classList.add("reveal");
			if (seen) seen.add(el);
			// 首屏已在视野内的元素直接揭幕：既省一次回调，也避免
			// 后台标签页（IntersectionObserver 不回调）里首屏一直空着
			var rect = el.getBoundingClientRect();
			if (vh > 0 && rect.top < vh && rect.bottom > 0) {
				el.classList.add("is-revealed");
				continue;
			}
			io.observe(el);
		}
	}

	init();

	// Swup / Astro 换页后重新扫描（事件名两种都挂，双保险）
	[
		"content:replace",
		"swup:page:view",
		"swup:enable",
		"astro:page-load",
	].forEach(function (name) {
		document.addEventListener(name, function () {
			setTimeout(init, 0);
		});
	});
})();
