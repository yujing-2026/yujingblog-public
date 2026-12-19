/**
 * 内容仓 → 站点仓的「镜像锚点」唯一实现。
 *
 * 背景：站点仓（yujingblog-site）在 Vercel 上走原生 Git 部署，**只有站点仓的提交才会触发构建**。
 * 编辑器保存文章只写内容仓（yujingblog-content），内容仓 push 不会触发 Vercel。
 * 所以每次内容变更后必须再在站点仓写一次 content-sha.txt（值 = 内容仓 HEAD），
 * 这次 chore(content-mirror) 提交才是构建触发点；构建时 prebuild 用 content-sha.txt
 * 定位要拉的内容仓版本（见 scripts/sync-content.js）。
 *
 * 调用方：
 *   - api/editor-sync.js      手动/显式同步（前端「一键推送」后调用）
 *   - api/editor-github.js    内容仓任何写操作成功后自动兜底同步（不依赖前端记得调）
 *
 * 幂等：站点仓记录的 sha 与内容仓 HEAD 相同时直接返回 synced:true，不产生空提交。
 */

const OWNER = "yujing-2026";
const CONTENT_REPO = "yujingblog-content";
const SITE_REPO = "yujingblog-site";
const CONTENT_BRANCH = "master";
const SITE_BRANCH = "main";
const GH_API = "https://api.github.com";

function ghToken() {
  return process.env.EDITOR_GITHUB_TOKEN || process.env.GH_TOKEN || process.env.GITHUB_TOKEN || "";
}

function ghCall(path, init) {
  const token = ghToken();
  if (!token) throw new Error("服务端未配置 EDITOR_GITHUB_TOKEN / GH_TOKEN");
  const headers = {
    Authorization: "Bearer " + token,
    Accept: "application/vnd.github+json",
    "User-Agent": "yujing-blog-editor-sync",
    "X-GitHub-Api-Version": "2022-11-28",
  };
  const body = init && init.body;
  if (body) headers["Content-Type"] = "application/json";
  return fetch(GH_API + path, Object.assign({}, init || {}, { headers, body }));
}

async function readContentSha() {
  const r = await ghCall(
    "/repos/" + OWNER + "/" + SITE_REPO + "/contents/content-sha.txt?ref=" + SITE_BRANCH
  );
  if (r.status === 404) return "";
  if (!r.ok) throw new Error("读取站点仓库 content-sha.txt 失败：" + r.status);
  const j = await r.json();
  if (!j || !j.content) return "";
  return Buffer.from(j.content, "base64").toString("utf8").trim();
}

async function contentHeadSha() {
  const r = await ghCall("/repos/" + OWNER + "/" + CONTENT_REPO + "/git/ref/heads/" + CONTENT_BRANCH);
  if (!r.ok) throw new Error("读取内容仓库 HEAD 失败：" + r.status);
  const j = await r.json();
  if (!j || !j.object) throw new Error("内容仓库 ref 返回异常");
  return j.object.sha;
}

/**
 * 把内容仓 HEAD 写进站点仓 content-sha.txt 并提交一次 chore(content-mirror)。
 * @returns {Promise<{synced:boolean, contentSha:string, siteCommit:string|null, reason:string}>}
 */
async function mirrorContentSha() {
  if (!ghToken()) throw new Error("服务端未配置 EDITOR_GITHUB_TOKEN / GH_TOKEN");

  const contentSha = await contentHeadSha();
  if (!contentSha) throw new Error("取不到内容仓库 HEAD");

  const last = await readContentSha();
  if (last === contentSha) {
    return {
      synced: true,
      contentSha: contentSha,
      siteCommit: null,
      reason: "内容仓库与站点记录一致",
    };
  }

  // 并行获取站点 ref + 创建 blob（无依赖）
  const [siteRefResp, blobResp] = await Promise.all([
    ghCall("/repos/" + OWNER + "/" + SITE_REPO + "/git/ref/heads/" + SITE_BRANCH),
    ghCall("/repos/" + OWNER + "/" + SITE_REPO + "/git/blobs", {
      method: "POST",
      body: JSON.stringify({ content: contentSha + "\n", encoding: "utf8" }),
    }),
  ]);

  if (!siteRefResp.ok) throw new Error("读取站点仓库 ref 失败：" + siteRefResp.status);
  const siteRef = await siteRefResp.json();
  const parentSha = siteRef.object.sha;

  if (!blobResp.ok) throw new Error("创建 blob 失败：" + blobResp.status);
  const blob = await blobResp.json();

  // 获取父 commit
  const commitResp = await ghCall("/repos/" + OWNER + "/" + SITE_REPO + "/git/commits/" + parentSha);
  if (!commitResp.ok) throw new Error("读取站点仓库 commit 失败：" + commitResp.status);
  const parent = await commitResp.json();
  if (!parent.tree) throw new Error("站点仓库 commit 缺少 tree");

  // 创建 tree
  const treeResp = await ghCall("/repos/" + OWNER + "/" + SITE_REPO + "/git/trees", {
    method: "POST",
    body: JSON.stringify({
      base_tree: parent.tree.sha,
      tree: [{ path: "content-sha.txt", mode: "100644", type: "blob", sha: blob.sha }],
    }),
  });
  if (!treeResp.ok) throw new Error("创建 tree 失败：" + treeResp.status);
  const tree = await treeResp.json();

  // 创建 commit
  const commitResp2 = await ghCall("/repos/" + OWNER + "/" + SITE_REPO + "/git/commits", {
    method: "POST",
    body: JSON.stringify({
      message: "chore(content-mirror): sync content @" + contentSha.slice(0, 7),
      tree: tree.sha,
      parents: [parentSha],
    }),
  });
  if (!commitResp2.ok) throw new Error("创建 commit 失败：" + commitResp2.status);
  const commit = await commitResp2.json();

  // 更新引用
  const updResp = await ghCall("/repos/" + OWNER + "/" + SITE_REPO + "/git/refs/heads/" + SITE_BRANCH, {
    method: "PATCH",
    body: JSON.stringify({ sha: commit.sha }),
  });
  if (!updResp.ok) throw new Error("更新站点仓库 ref 失败：" + updResp.status);

  return {
    synced: false,
    contentSha: contentSha,
    siteCommit: commit.sha,
    reason: "已推送镜像 commit，等待 Vercel 构建",
  };
}

module.exports = {
  OWNER,
  CONTENT_REPO,
  SITE_REPO,
  CONTENT_BRANCH,
  SITE_BRANCH,
  mirrorContentSha,
  contentHeadSha,
  readContentSha,
};
