import type { RewardConfig } from "../types/config";
import { deepMerge } from "./_settings";
// ↓ 内容仓 content/settings/reward.ts
import editable from "../settings/reward";

// ══════════════════════════════════════════════════════════════════════
// 赞赏配置（薄 Provider）
//
// 文章结尾 reactions 里的两个收款码按钮：hover / 聚焦 / 点击弹出气泡。
// items 是数组，deepMerge 会整体替换，所以内容仓写了几项就是几项。
// ══════════════════════════════════════════════════════════════════════

export const rewardConfig: RewardConfig = deepMerge<RewardConfig>(
	{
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
	},
	editable,
);
