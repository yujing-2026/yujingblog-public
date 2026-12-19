/**
 * 站点身份配置
 *
 * 这个文件决定「站点叫什么、长在哪、从哪天开始算」。
 * 它是内容仓库的一部分，可以直接在 GitHub 上改，也会是将来在线编辑器的第一屏。
 *
 * ⚠️ 改完不是立刻生效 —— 内容更新要等站点的那条自动同步链跑完（通常半小时内）。
 */

export interface SiteSettings {
	/** 站点标题，出现在浏览器标签、SEO、页脚 */
	title: string;
	/** 站点副标题 / 一句话简介 */
	subtitle: string;
	/** 站点 URL，**必须以斜杠结尾** */
	siteURL: string;
	/** 站点开始运行日期（YYYY-MM-DD），用于统计"已运行 N 天" */
	siteStartDate: string;
	/** 主题色相，0-360。红=0，青=200，蓝绿=250，粉=345 */
	themeColorHue: number;
	/** 顶栏标题 */
	navbarTitle: {
		/** "text-icon" 显示图标+文本；"logo" 仅显示 Logo */
		mode: "text-icon" | "logo";
		/** 顶栏文本 */
		text: string;
		/** 顶栏图标路径（相对 public/，不带前导斜杠） */
		icon: string;
		/** 站点 Logo 路径（相对 public/，不带前导斜杠） */
		logo: string;
	};
}

const site: SiteSettings = {
	title: "YuJing的记忆终端",
	subtitle: "记一些无用的日常，和有光的时刻。",
	siteURL: "https://yujingblog.top/",
	siteStartDate: "2026-07-25",

	themeColorHue: 240,

	navbarTitle: {
		// 显示模式："text-icon" 显示图标+文本，"logo" 仅显示Logo
		mode: "text-icon",
		// 顶栏标题文本
		text: "Yujing",
		// 顶栏标题图标路径，默认使用 public/assets/home/home.webp
		icon: "assets/home/avatar.webp",
		// 网站Logo图片路径
		logo: "assets/home/default-logo.webp",
	},
};

export default site;
