/**
 * 全屏壁纸配置
 *
 * ⚠️ 当前 `siteConfig.wallpaperMode.defaultMode` 是 "none"，也就是说**壁纸模式没在启用**，
 * 这个文件的值暂时不会体现在页面上。留着是因为它是一份完整的、可随时切回去的配置。
 *
 * 原文件里 overlay / fullscreen 下面各有一个 `switchable` 小对象，三层嵌套对编辑器不友好，
 * 这里把它们的子开关拍平到顶层（overlaySwitchable），语义不变。
 */

export interface WallpaperSettings {
	/** 是否启用全屏壁纸 */
	enable: boolean;
	/** 桌面端壁纸图，可多张轮播 */
	desktop: string[];
	/** 移动端壁纸图，可多张轮播 */
	mobile: string[];
	/** 等同于 object-position，仅支持 top / center / bottom */
	position: "top" | "center" | "bottom";
	carousel: {
		enable: boolean;
		/** 轮播间隔（秒） */
		interval: number;
	};
	/** 层级 */
	zIndex: number;
	/** 壁纸不透明度 0-1 */
	opacity: number;
	/** 背景模糊半径（px） */
	blur: number;
	/** 是否允许访问者切换壁纸 */
	switchable: boolean;
	/** 纸张不透明度 / 卡片不透明度 */
	overlay: {
		opacity: number;
		cardOpacity: number;
	};
	/** 上面 overlay 的几项各自是否允许访问者调整 */
	overlaySwitchable: {
		opacity: boolean;
		blur: boolean;
		cardOpacity: boolean;
	};
	/** 全屏模式下允许访问者调整的项 */
	fullscreenSwitchable: {
		opacity: boolean;
		blur: boolean;
	};
}

const wallpaper: WallpaperSettings = {
	enable: true,

	// ?v=2：裸 URL 曾被 CDN 缓存成 404（见 src/settings/hero.ts 注释）
	desktop: ["/assets/banner/city-sunset.jpg?v=2"],
	mobile: ["/assets/banner/city-sunset-mobile.webp?v=2"],

	position: "center",

	carousel: {
		enable: true,
		interval: 5,
	},

	zIndex: -1,
	opacity: 0.8,
	blur: 1,
	switchable: true,

	overlay: {
		opacity: 0.8, // 纸张不透明度，0-1
		cardOpacity: 0.8, // 卡片不透明度，0-1
	},

	overlaySwitchable: {
		opacity: true,
		blur: true,
		cardOpacity: true,
	},

	fullscreenSwitchable: {
		opacity: true,
		blur: true,
	},
};

export default wallpaper;
