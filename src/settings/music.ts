/**
 * 音乐播放器配置
 *
 * 走 Meting API 取歌单。换歌单只要改 playlistId；换平台改 server。
 */

export interface MusicSettings {
	/** 是否启用音乐播放器 */
	enable: boolean;
	/** 是否显示悬浮播放器 UI */
	showFloatingPlayer: boolean;
	/**
	 * 悬浮入口模式：
	 *   "fab"     集成到右下角通用 FAB 组里
	 *   "default" 独立的悬浮播放器
	 */
	floatingEntryMode: "fab" | "default";
	/** Meting API 地址，:server / :type / :id 由下面的字段替换 */
	metingApi: string;
	/** 歌单 ID */
	playlistId: string;
	/**
	 * 音乐源。常见取值：
	 *   netease=网易云音乐  tencent=QQ音乐  kugou=酷狗  xiami=虾米  baidu=百度
	 */
	server: "netease" | "tencent" | "kugou" | "xiami" | "baidu";
	/** 播放清单类型，一般是 "playlist" */
	playlistType: string;
}

const music: MusicSettings = {
	enable: true, // 启用音乐播放器功能
	showFloatingPlayer: true, // 显示悬浮播放器 UI
	floatingEntryMode: "fab", // 悬浮入口模式（集成到通用 FAB 组）

	metingApi: "https://api.qijieya.cn/meting/?server=:server&type=:type&id=:id",
	playlistId: "17889813127",
	server: "netease",
	playlistType: "playlist",
};

export default music;
