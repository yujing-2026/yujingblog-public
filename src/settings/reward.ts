/**
 * 赞赏（文章末收款码）
 *
 * 对应 flatpaper 主题文章结尾 reactions 里的 reward 气泡：鼠标悬停、
 * 键盘聚焦或点击图标时，弹出手账纸片样式的小气泡显示收款码。
 *
 * 图片位置：建议放站点仓 public/assets/reward/（public/assets 是 merge 模式，
 * 只增不删，内容仓不会覆盖）；不要放 public/images，那里会被内容仓整体替换。
 * 图片地址留空则该项不显示。
 */

export interface RewardItemSettings {
	/** 显示名（同时作为气泡标题与 aria-label） */
	name: string;
	/** 图标名（astro-icon），例如 fa7-brands:weixin / fa7-brands:alipay */
	icon?: string;
	/** 收款码图片地址 */
	image: string;
	/** 左组（评论旁）还是右组（分享旁）；不写时第一项在左、其余在右 */
	side?: "left" | "right";
}

export interface RewardSettings {
	/** 关闭后文章结尾只留「评论 / 分享」 */
	enable: boolean;
	items: RewardItemSettings[];
}

export const rewardSettings: RewardSettings = {
	enable: true,
	items: [
		{
			name: "微信",
			icon: "fa7-brands:weixin",
			image: "/assets/reward/wechat.webp",
			side: "left",
		},
		{
			name: "支付宝",
			icon: "fa7-brands:alipay",
			image: "/assets/reward/alipay.webp",
			side: "right",
		},
	],
};

export default rewardSettings;
