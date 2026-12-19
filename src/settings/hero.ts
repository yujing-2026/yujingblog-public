/**
 * 首页首屏配置
 *
 * 现在站点的首屏是「手账风」（PaperHero），这个文件控制它的背景图、遮罩、
 * 便签贴纸和下拉纸签文案。
 *
 * 关于横竖屏：
 *   `mobileImage` 支持三种写法（照搬原版 mobile_image）：
 *     true   = 手机端沿用桌面那张图
 *     false  = 手机端回退纯纸张底
 *     "路径" = 手机端单独用这张竖图（写入 --hero-bg-image-mobile）
 *   配置形状是平的，加字段不需要动编辑器。
 */

export interface HeroSettings {
	/** 是否启用首屏 */
	enable: boolean;
	/**
	 * 背景图，可写多张，脚本会随机挑一张。
	 * 留空数组则用纯纸张底。注意这里的路径是**站点根绝对路径**（以 / 开头）。
	 */
	images: string[];
	/** 移动端背景图：true / false / "竖图路径"（见文件头注释） */
	mobileImage: boolean | string;
	/** 照片渐进加载与滚动离场（对应原版 image_progressive） */
	imageProgressive: boolean;
	/**
	 * 渐进开屏的模糊占位小图（对应原版 image_placeholder）。
	 * 建议 32px 宽的 webp，几十到几百字节；留空则没有模糊占位层。
	 */
	imagePlaceholder?: string;
	/** 背景图上下遮罩浓度 [上, 下]，取值 0~1 */
	imageOverlay: [number, number];
	/** 便签贴纸上的文字，用 \n 换行 */
	noteText: string;
	/** 自定义图片贴纸，最多 5 张 */
	stickers: Array<{
		image: string;
		/** 点击跳转（可选） */
		link?: string;
		/** 无障碍替代文本（可选） */
		alt?: string;
		/** 显示尺寸，像素 */
		size?: number;
	}>;
	/** 贴纸是否可拖拽 */
	stickersDraggable: boolean;
	/** 下拉纸签文案 */
	ctaText: string;
	/**
	 * 打字机（对应原版 home_hero.typed）：个签逐字打出。
	 * lines 留空则用 profileConfig.bio；减少动效 / 无 JS 时显示第一行原文。
	 */
	typed?: {
		enable: boolean;
		/** 打完擦掉重来 */
		loop?: boolean;
		/** 每个字的间隔，毫秒 */
		typeSpeed?: number;
		/** 依次打出的文案 */
		lines?: string[];
	};
}

const hero: HeroSettings = {
	enable: true,

	// 2026-10-01 启用首屏大图：用站点「原来的背景图」= banner 的 city-sunset.jpg。
	// 此前置空是因为 /assets/home/hero-bg.webp 二进制损坏会让 astro build 报 NoImageMetadata；
	// 换成这张 proven 可用的横幅图，且 PaperHero 只是把它写进 --hero-bg-image（不做 Astro 图片优化），
	// 因此不会再次触发该构建问题。
	// ⚠️ 2026-12-13：图片文件此前缺失，裸 URL 被 CDN（Cloudflare + Vercel，
	// Cache-Control: immutable）缓存成 404 一年；文件补回来后裸 URL 仍 404，
	// 故用 ?v=2 换一个缓存键。换图时把这个版本号一起 +1。
	images: ["/assets/banner/city-sunset.jpg?v=2"],

	// 移动端换成竖图（1920×1200 的横图在手机上裁得太狠），并换缓存键
	mobileImage: "/assets/banner/city-sunset-mobile.webp?v=2",

	// 原主题默认开启：照片滚动时轻微放大并失焦。
	imageProgressive: true,

	// 渐进开屏的模糊占位（32×20 webp，184 B）；裸 URL 同样被 CDN 缓存过 404，故带 ?v=2
	imagePlaceholder: "/assets/banner/city-sunset-lqip.webp?v=2",

	// 背景图上下遮罩浓度 [上, 下]，0~1
	imageOverlay: [0.2, 0.2],

	// 便签贴纸文字
	noteText: "欢迎访问",

	// 图片贴纸（已本地化到 /images/stickers/）
	stickers: [
		{ image: "/images/stickers/claudecode.webp", size: 100 },
		{ image: "/images/stickers/madoka.webp", size: 100 },
		{ image: "/images/stickers/homura.webp", size: 100 },
	],

	// 贴纸可拖拽
	stickersDraggable: true,

	// 下拉纸签文案
	ctaText: "开始阅读",

	// 打字机：个签逐字打出，打完停 2.2 秒擦掉换下一句
	typed: {
		enable: true,
		loop: true,
		typeSpeed: 150,
		lines: [
			"不怪天气不好，是我心事太多。",
			"在屏幕和纸张之间，藏些停更的草稿与旧梦。",
		],
	},
};

export default hero;
