import type { FooterConfig } from "../types/config";
import { deepMerge } from "./_settings";
// ↓ 内容仓 content/settings/footer.ts
import editable from "../settings/footer";

// ══════════════════════════════════════════════════════════════════════
// 页脚配置（薄 Provider）
//
// enable=false（用主题自带的页脚）时也生效：links / socialNames /
// contactEmail / powered.row 决定页脚「常用联系方式」与「框架 / 主题」
// 那一行的内容与位置（对应 flatpaper 的 footer.links[].icons、powered.row）。
// ══════════════════════════════════════════════════════════════════════

export const footerConfig: FooterConfig = deepMerge<FooterConfig>(
	{
		enable: false,
		customHtml: "",
		links: [],
		socialNames: ["GitHub", "QQ", "抖音"],
		contactEmail: "",
		powered: { row: "last" },
	},
	editable,
);
