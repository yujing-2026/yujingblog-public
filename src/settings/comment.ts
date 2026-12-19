/**
 * 评论系统配置
 *
 * 2026-09-27 起评论后端是 **Twikoo**，走 Vercel Serverless + MongoDB。
 * 配置项（包括表情包）存在服务端，由 Twikoo 自己的管理面板下发 ——
 * 所以这里只有"前端要连哪个后端"这几个字段，没有 emoji 列表。
 *
 * ⚠️ Twikoo 服务端必须配好 MONGODB_URI 才能启动，
 *    否则 twikoo-vercel 的 api/index.js 会直接抛错、请求 500。
 *    这条环境变量配在 Twikoo 那个 Vercel 项目里，不在这里。
 *
 * ⚠️ 已废弃的 Waline 配置（serverURL / emoji / meta / login / wordLimit …）本次一并删除。
 *    Waline 切不回去了：`components/comment/Waline.astro` 组件文件早已不存在，
 *    只剩 `public/waline/` 的静态资源和配置文件里那句"可切回"的空头支票。
 */

export interface CommentSettings {
	/** 是否启用评论功能（false 时文章页不渲染评论区） */
	enable: boolean;
	/** 评论后端。目前只有 twikoo 一套实现 */
	system: "twikoo";
	/** Twikoo 云函数地址（含 https://，不带路径） */
	envId: string;
	/** 界面语言。注意是 kebab-case 的 "zh-CN"，不是 "zh_CN" */
	lang: string;
	/** 访客头像加载失败时的兜底图 */
	avatarFallback: string;
}

const comment: CommentSettings = {
	enable: true,
	system: "twikoo",

	// Twikoo 云函数地址。若尚未部署自己的 Twikoo，留空则留言墙会显示
	// 「留言加载失败」，但页面本身不会报错。
	envId: "https://twikoo.yujingblog.top",

	lang: "zh-CN",

	// 访客头像加载失败时的兜底图
	avatarFallback: "/images/icon-error.webp",
};

export default comment;
