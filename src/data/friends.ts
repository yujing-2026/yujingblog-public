// 友情链接数据配置
// 用于管理友情链接页面的数据
//
// 2026-12-11 恢复说明：按线上 /friends/ 页面重建，31 条、顺序与线上渲染顺序完全一致。
// 前 20 条沿用本地存档（字段与线上逐项核对一致）；其余 11 条从线上卡片抓回，
// 其 tags 在页面 HTML 中不体现，暂统一填 ["博客"]（待确认）。
import type { FriendItem } from "../types/friends";

const friendsData: FriendItem[] = [
	{
		id: 1,
		title: "MEMZGBL的博客",
		imgurl: "https://blog.mcstarland.top/assets/home/default-logo.png",
		desc: "Mizuki User Manual",
		siteurl: "https://blog.mcstarland.top",
		rss: "https://blog.mcstarland.top/rss.xml",
		tags: ["博客"],
	},
	{
		id: 2,
		title: "Elykia",
		imgurl: "https://bu.dusays.com/2024/10/25/671b2438203a6.gif",
		desc: "致以无瑕之人",
		siteurl: "https://blog.elykia.cn/",
		rss: "https://blog.elykia.cn/atom.xml",
		tags: ["博客"],
	},
	{
		id: 3,
		title: "XiaoWangのBlog~",
		imgurl: "https://image.xiaowang233.top/ts.png",
		desc: "「又一个 WordPress 站点」",
		siteurl: "https://blog.xiaowang233.top",
		rss: "https://blog.xiaowang233.top/index.php/feed/",
		tags: ["博客"],
	},
	{
		id: 4,
		title: "羊角快车Blog",
		imgurl: "https://r2page.jiaoblog.dpdns.org/images/aebcb8f461af86e7df331bee79fa5d0953dbaeed.png",
		desc: "发布各种白嫖资源/实用教程",
		siteurl: "https://jiaoblog.dpdns.org/",
		rss: "https://jiaoblog.dpdns.org/atom.xml",
		tags: ["博客"],
	},
	{
		id: 5,
		title: "Inalineの小站",
		imgurl: "https://inaline.net/usr/themes/inaline/assets/images/logo/cover.png",
		desc: "此情可待成追忆，只是当时已惘然",
		siteurl: "https://inaline.net",
		rss: "https://inaline.net/feed/",
		tags: ["博客"],
	},
	{
		id: 6,
		title: "阿叶Ayeez的小站",
		imgurl: "https://qiniu.ayeez.cn/avatar.jpg",
		desc: "记录学习历程，记录美好生活",
		siteurl: "https://blog.Ayeez.cn",
		tags: ["博客"],
	},
	{
		id: 7,
		title: "ZY知识库",
		imgurl: "https://blog.pljzy.top/_astro/logo.BxIxyJV1_Z19cEQW.webp",
		desc: "一个技术探索与分享的平台",
		siteurl: "https://blog.pljzy.top/",
		rss: "https://blog.pljzy.top/rss.xml",
		tags: ["博客"],
	},
	{
		id: 8,
		title: "XingHuiSamaの宝藏之地",
		imgurl: "https://bu.dusays.com/2026/03/24/69c1e38ac1846.jpg",
		desc: "今天我也要学习吗",
		siteurl: "https://www.xinghuisama.top/",
		tags: ["博客"],
	},
	{
		id: 9,
		title: "fqzlr",
		imgurl: "https://q1.qlogo.cn/g?b=qq&nk=20447289&s=640",
		desc: "躬身入局，心为主理，行有尺度，自持本心.",
		siteurl: "https://fqzlr.com/",
		rss: "https://blog.fqzlr.top/rss.xml",
		tags: ["博客"],
	},
	{
		id: 10,
		title: "团子和蛋糕",
		imgurl: "https://blog.tsh520.cn/assets/ziyuan/tx.webp",
		desc: "如果你喜欢那么欢迎来到我的世界！",
		siteurl: "https://blog.tsh520.cn",
		rss: "https://blog.tsh520.cn/rss.xml",
		tags: ["博客", "收藏"],
	},
	{
		id: 11,
		title: "UpXuu's blog",
		imgurl: "https://upxuu.com/images/me.jpg",
		desc: "逐光而上",
		siteurl: "https://upxuu.com",
		rss: "https://upxuu.com/rss.xml",
		tags: ["博客", "收藏"],
	},
	{
		id: 12,
		title: "他说",
		imgurl: "https://090909.top/assets/images/logo.ico",
		desc: "梁栋烨的博客网站。",
		siteurl: "https://090909.top/",
		rss: "https://090909.top/atom.xml",
		tags: ["博客"],
	},
	{
		id: 13,
		title: "Innei",
		imgurl: "https://avatars.githubusercontent.com/u/41265413?v=5",
		desc: "Innei's personal blog on frontend and full-stack development — TypeScript, React, Next.js, AI engineering, indie hacking, travel and life.",
		siteurl: "https://innei.in/",
		rss: "https://innei.in/feed",
		tags: ["博客", "收藏"],
	},
	{
		id: 14,
		title: "MmzMing的知识库",
		imgurl: "https://i.stardots.io/784774835/StarDots-2026052116374135506.jpg",
		desc: "哈基米，南北绿豆",
		siteurl: "https://tblog.mmzhiku.xyz",
		rss: "https://tblog.mmzhiku.xyz/rss.xml",
		tags: ["博客"],
	},
	{
		id: 15,
		title: "eardogのRef:rain",
		imgurl: "https://www.paeardog.top/eardog.png",
		desc: "做一个淡淡的人.",
		siteurl: "https://www.paeardog.top",
		tags: ["博客"],
	},
	{
		id: 16,
		title: "Wuの小站",
		imgurl: "https://www.jywu.asia/IMG_6439.JPG",
		desc: "Wuの个人小站，记录生活",
		siteurl: "https://www.jywu.asia",
		tags: ["博客"],
	},
	{
		id: 17,
		title: "LonelyBingの小窝",
		imgurl: "https://img.lonelybing.top/file/头像/1789400498937.jpg",
		desc: "一名普普通通の大学生~",
		siteurl: "https://lonelybing.top",
		rss: "https://lonelybing.top/rss.xml",
		tags: ["博客"],
	},
	{
		id: 18,
		title: "Origin Blog",
		imgurl: "https://www.originblog.xyz/avatar.webp",
		desc: "Notes on technology, learning, and everyday life.",
		siteurl: "https://www.originblog.xyz",
		rss: "https://www.originblog.xyz/rss.xml",
		tags: ["博客"],
	},
	{
		id: 19,
		title: "Muyu の 小窝",
		imgurl: "https://muyuimg.cc.cd/file/blog/1788157305659_maomao.gif",
		desc: "永远相信美好的事情即将发生",
		siteurl: "https://muyudada.dpdns.org",
		tags: ["博客"],
	},
	{
		id: 20,
		title: "Nevino's blog",
		imgurl: "https://nevino2333.pages.dev/assets/Avater.png",
		desc: "17岁的高中生 · 全栈开发 · 擅长 vibe coding",
		siteurl: "https://nevino2333.pages.dev/",
		tags: ["博客"],
	},
	{
		id: 21,
		title: "星空驿站 Starlight Station",
		imgurl: "https://baiyangmu.xyz/static/favicon-96x96.png",
		desc: "一座漂浮在深空中的小小驿站",
		siteurl: "https://baiyangmu.xyz",
		tags: ["博客"],
	},
	{
		id: 22,
		title: "Homulilly",
		imgurl: "https://homulilly.com/images/avatar.jpg",
		desc: "圆环之外，仍有未尽之愿。",
		siteurl: "https://homulilly.com",
		rss: "https://homulilly.com/atom.xml",
		tags: ["博客"],
	},
	{
		id: 23,
		title: "Brandon's Blog",
		imgurl: "https://cdn.oopss.top/icon.jpg",
		desc: "Brandon的个人博客",
		siteurl: "https://blog.oopss.top",
		tags: ["博客"],
	},
	{
		id: 24,
		title: "临渊羡鱼",
		imgurl: "https://x1anyu.cn/assets/images/avatar.png",
		desc: "久有羡鱼意，不甘空望川. 躬身耕岁月，步步赴清澜",
		siteurl: "https://x1anyu.cn",
		tags: ["博客"],
	},
	{
		id: 25,
		title: "年华",
		imgurl: "https://q1.qlogo.cn/g?b=qq&nk=1323860289&s=640",
		desc: "分享生活和技术。",
		siteurl: "https://blog.amamo.top",
		tags: ["博客"],
	},
	{
		id: 26,
		title: "Jack",
		imgurl: "https://www.treasureland.top/avatar.jpg",
		desc: "在编程、AI、Agent开发、旅游等领域深耕的男大.最近处于找实习和Vibe coding中",
		siteurl: "https://www.treasureland.top/",
		tags: ["博客"],
	},
	{
		id: 27,
		title: "O7star@空间",
		imgurl: "https://hello123.fun/media/covers/7c3f3f24d4ff4aee8cba04f9f3762369.webp",
		desc: "记录学习，分享笔记。",
		siteurl: "https://hello123.fun",
		tags: ["博客"],
	},
	{
		id: 28,
		title: "qwwp",
		imgurl: "https://qwwp.top/images/avatar.jpg",
		desc: "你要吃一口C4吗？",
		siteurl: "https://qwwp.top/",
		tags: ["博客"],
	},
	{
		id: 29,
		title: "合肥一中电脑社",
		imgurl: "https://a.favicon.im/hfyzdns.cn",
		desc: "零基础友好 · 技术驱动的校园科技社团",
		siteurl: "https://hfyzdns.cn",
		tags: ["社团"],
	},
	{
		id: 30,
		title: "Meet Blog 博客星图 ",
		imgurl: "https://a.favicon.im/meet-blog.buyixiao.xyz",
		desc: "中文独立博客星系",
		siteurl: "https://meet-blog.buyixiao.xyz/",
		tags: ["博客园"],
	},
	{
		id: 31,
		title: "HZH",
		imgurl: "“https://clannad.top/favicon.png",
		desc: "Welcome to HZH",
		// 待确认：线上原数据 siteurl 带一个前引号（“https://clannad.top/），疑似录入错误；
		// 为保持 1:1 复刻暂原样保留，修好后该条可达性状态点会从「迷失」变为「可达」。
		siteurl: "“https://clannad.top/",
		tags: ["博客"],
	}
];

export function getFriendsList(): FriendItem[] {
	return friendsData;
}

export function getShuffledFriendsList(): FriendItem[] {
	const shuffled = [...friendsData];
	for (let i = shuffled.length - 1; i > 0; i--) {
		const j = Math.floor(Math.random() * (i + 1));
		[shuffled[j], shuffled[i]] = [shuffled[i], shuffled[j]];
	}
	return shuffled;
}
