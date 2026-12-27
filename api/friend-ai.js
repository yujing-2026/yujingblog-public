/**
 * 友链申请 AI 补全：POST /api/friend-ai {comments:[text,...]}
 * -> {results:[{title,siteurl,imgurl,desc,rss},...]}
 * 需编辑器登录；复用 chat.js 的 Cloudflare Workers AI 环境变量。
 */
const { isAuthed } = require("./editor-auth");

const MODEL = "@cf/zai-org/glm-4.7-flash";

function send(res, status, obj) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.end(JSON.stringify(obj));
}

module.exports = async (req, res) => {
  if (req.method !== "POST") return send(res, 405, { error: "method" });
  if (!isAuthed(req)) return send(res, 401, { error: "unauthorized" });
  const account = process.env.CLOUDFLARE_ACCOUNT_ID;
  const token = process.env.CLOUDFLARE_API_TOKEN;
  if (!account || !token) return send(res, 503, { error: "ai not configured" });

  let body = req.body;
  if (typeof body === "string") { try { body = JSON.parse(body); } catch { body = null; } }
  const comments = Array.isArray(body?.comments) ? body.comments.slice(0, 30) : null;
  if (!comments || !comments.length) return send(res, 400, { error: "comments required" });

  const prompt = "从每条博客友链申请评论中提取字段，只输出 JSON 数组，长度与输入相同，每项为 " +
    '{"title":"","siteurl":"","imgurl":"","desc":"","rss":""}，提取不到的字段留空字符串，不要编造。\n输入：\n' +
    JSON.stringify(comments.map((c) => String(c).slice(0, 2000)));

  try {
    const r = await fetch(
      `https://api.cloudflare.com/client/v4/accounts/${account}/ai/run/${MODEL}`,
      {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: [
            { role: "system", content: "你只输出 JSON 数组，不要解释。" },
            { role: "user", content: prompt },
          ],
          max_tokens: 2000,
        }),
      }
    );
    const j = await r.json();
    const text = j?.result?.response || "";
    const m = text.match(/\[[\s\S]*\]/);
    const results = m ? JSON.parse(m[0]) : null;
    if (!Array.isArray(results) || results.length !== comments.length) {
      return send(res, 502, { error: "ai parse failed" });
    }
    return send(res, 200, { results });
  } catch {
    return send(res, 502, { error: "ai unavailable" });
  }
};
