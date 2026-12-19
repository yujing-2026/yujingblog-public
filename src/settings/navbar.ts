/**
 * 导航菜单配置（内容仓 content/settings/navbar.ts）
 *
 * 结构按线上站点（2026-10-14 部署）还原：
 *   首页 | 文章(归档/分类/标签) | 社交(友链/朋友圈/留言板) | 我的(动态/相册/番剧/足迹/笔记本) | 关于 | 其他(3D主页/便签墙/音乐)
 *
 * 注：图标为 lucide 语义等价取值（线上图标未能逐项取证，属结构性还原，可后续微调）。
 *     分组标题 url 用 "#" 表示纯分组；关于为独立页面 /about/。
 */

export interface NavLink {
	name: string;
	url: string;
	external?: boolean;
	icon?: string;
	children?: NavLink[];
}

export interface NavbarSettings {
	links: NavLink[];
	brandMenu?: NavLink[];
}

const navbar: NavbarSettings = {
	links: [
		{ name: "首页", url: "/", icon: "lucide:house" },
		{
			name: "文章",
			url: "#",
			icon: "lucide:newspaper",
			children: [
				{ name: "归档", url: "/archive/", icon: "lucide:archive" },
				{ name: "分类", url: "/categories/", icon: "lucide:folder-tree" },
				{ name: "标签", url: "/tags/", icon: "lucide:tags" },
			],
		},
		{
			name: "社交",
			url: "#",
			icon: "lucide:users",
			children: [
				{ name: "友链", url: "/friends/", icon: "lucide:link" },
				{ name: "朋友圈", url: "/circle/", icon: "lucide:circle-dot" },
				{ name: "留言板", url: "/guestbook/", icon: "lucide:message-square" },
			],
		},
		{
			name: "我的",
			url: "#",
			icon: "lucide:user",
			children: [
				{ name: "动态", url: "/diary/", icon: "lucide:message-circle" },
				{ name: "相册", url: "/albums/", icon: "lucide:images" },
				{ name: "番剧", url: "/anime/", icon: "lucide:clapperboard" },
				{ name: "足迹", url: "/footprint/", icon: "lucide:map" },
				{ name: "笔记本", url: "/notebooks/", icon: "lucide:book-open" },
			],
		},
		{ name: "关于", url: "/about/", icon: "lucide:info" },
		{
			name: "其他",
			url: "#",
			icon: "lucide:ellipsis",
			children: [
				{ name: "3D 主页", url: "https://home.yujingblog.top", external: true, icon: "lucide:house" },
				{ name: "便签墙", url: "https://notes.yujingblog.top/", external: true, icon: "lucide:sticky-note" },
				{ name: "音乐", url: "/music/", icon: "lucide:music" },
			],
		},
	],
	brandMenu: [
		{ name: "编辑器", url: "/admin", icon: "lucide:pen-line" },
	],
};

export default navbar;
