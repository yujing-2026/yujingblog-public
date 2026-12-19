/**
 * 个人资料（名片）配置
 *
 * 侧边栏名片、首屏社交链接都读这里。
 * links 是一个可以随意增删的数组 —— 编辑器里会做成可拖动排序的列表。
 */

export interface ProfileSettings {
	/** 头像图片地址 */
	avatar: string;
	/** 显示名称 */
	name: string;
	/** 一句话签名 */
	bio: string;
	/** 签名的打字机效果 */
	typewriter: {
		enable: boolean;
		/** 打字速度（毫秒），越小越快 */
		speed: number;
	};
	/**
	 * 社交链接列表。
	 * icon 用 Iconify 名称，例如 "fa7-brands:github"、"mdi:wechat"、"simple-icons:tiktok"、
	 * "lucide:mail"。写错名称不会报错，只是图标不显示。
	 */
	links: Array<{
		name: string;
		icon: string;
		url: string;
	}>;
}

const profile: ProfileSettings = {
	// 个人资料配置
	avatar: "/assets/home/avatar.webp",
	name: "YuJing",
	bio: "不怪天气不好，是我心事太多。",
	typewriter: {
		enable: true, // 启用个人简介打字机效果
		speed: 80, // 打字速度（毫秒）
	},
	links: [
		{
			name: "GitHub",
			icon: "fa7-brands:github",
			url: "https://github.com/yujing-2026",
		},
		{
			name: "Bilibili",
			icon: "fa7-brands:bilibili",
			url: "https://space.bilibili.com/3546385915841499",
		},
		{
			name: "QQ",
			icon: "fa7-brands:qq",
			url: "https://qm.qq.com/q/JusdxFWBiM",
		},
		{
			name: "抖音",
			icon: "simple-icons:tiktok",
			url: "https://v.douyin.com/NoC2aGG5hKE/",
		},
		{
			name: "Telegram",
			icon: "fa7-brands:telegram",
			url: "https://t.me/yujing0208",
		},
	],
};

export default profile;
