/**
 * 文章许可协议配置
 *
 * 文章自己的 frontmatter 没写 licenseName / licenseUrl 时，用这里的值兜底。
 * 常见填法（CC 协议）：
 *   name: "CC BY-NC-SA 4.0"
 *   url:  "https://creativecommons.org/licenses/by-nc-sa/4.0/"
 */

export interface LicenseSettings {
	/** 是否显示许可协议 */
	enable: boolean;
	/** 协议名称 */
	name: string;
	/** 协议链接 */
	url: string;
}

const license: LicenseSettings = {
	enable: true,
	// 与线上部署一致：未在 frontmatter 里写 licenseName 的文章（如
	// 《ClassIntra 卡在加载：localStorage 是 null》）兜底显示 "CC BY 4.0"，
	// 链接指向 CC BY-NC-SA 4.0 协议页（线上 HTML 实测如此，原文如此保留）。
	name: "CC BY 4.0",
	url: "https://creativecommons.org/licenses/by-nc-sa/4.0/",
};

export default license;
