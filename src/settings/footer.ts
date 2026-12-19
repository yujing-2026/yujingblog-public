/**
 * 页脚配置
 *
 * enable 打开后可以把自定义 HTML（备案号之类）注入页脚；其余字段决定
 * 「常用联系方式」和「框架 / 主题」那一行的位置 —— 对应 flatpaper 主题的
 * footer.links[].icons 与 footer.powered.row。
 */

export interface FooterLinkSettings {
	/** 显示名（纯图标模式下同时用作 aria-label / tooltip） */
	name: string;
	/** 链接地址 */
	href: string;
	/** 图标名（astro-icon 的 name，可多个）；留空则按 name 回退到 profileConfig 的同名图标 */
	icons?: string[];
}

export interface FooterSettings {
	/** 是否启用自定义页脚 HTML 注入 */
	enable: boolean;
	/** HTML 格式的自定义页脚内容，例如备案号。留空则使用默认页脚 */
	customHtml: string;
	/** 常用联系方式（留空则沿用 profileConfig.links 按 socialNames 过滤） */
	links?: FooterLinkSettings[];
	/** 从 profileConfig.links 里挑哪几项进页脚（links 为空时生效） */
	socialNames?: string[];
	/** 联系邮箱，留空则不显示 */
	contactEmail?: string;
	/** 「框架 / 主题」那一行放哪：first 上半区右侧 / last 版权行 / own 单独一行 */
	powered?: { row?: "first" | "last" | "own" };
}

const footer: FooterSettings = {
	enable: false,
	customHtml: "",
	// 只展示这几项，其余链接侧边栏等处照常使用
	socialNames: ["GitHub", "QQ", "抖音"],
	contactEmail: "2803673194@qq.com",
	// 与改造前一致：跟着版权行走
	powered: { row: "last" },
};

export default footer;
