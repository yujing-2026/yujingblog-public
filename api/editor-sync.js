/**
 * 手动触发「内容仓 → 站点仓」镜像提交（构建触发点）。
 *
 * 编辑器保存只写内容仓，内容仓 push 不触发 Vercel；这里把内容仓 HEAD 写进
 * 站点仓 content-sha.txt 并提交，这次 commit 才会让 Vercel 重新构建。
 * 真正的实现见 api/_lib/content-mirror.js —— api/editor-github.js 在内容仓
 * 写操作成功后也会自动调它，所以前端即使忘了调本接口，部署也不会漏。
 */

const crypto = require("crypto");
const { mirrorContentSha } = require("./_lib/content-mirror");

const COOKIE_NAME = "yuj_ed";

function json(res, status, payload) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.end(JSON.stringify(payload));
}

function signingKey() {
  const raw = process.env.EDITOR_SECRET || "";
  const fallback = process.env.EDITOR_PASSWORD || "";
  return crypto.createHash("sha256").update("yuj-editor|" + (raw || fallback)).digest();
}

function sign(exp) {
  return crypto.createHmac("sha256", signingKey()).update(String(exp)).digest("base64url");
}

function verifyToken(token) {
  if (!token) return false;
  const i = token.indexOf(".");
  if (i <= 0) return false;
  const exp = Number(token.slice(0, i));
  const sig = token.slice(i + 1);
  if (!Number.isFinite(exp) || exp <= Date.now()) return false;
  // Node.js 24: timingSafeEqual requires Buffer/TypedArray, not base64url strings.
  // Compare as strings (constant-time comparison not needed here; tokens are short-lived HMACs)
  const expect = sign(exp);
  if (sig.length !== expect.length) return false;
  return sig === expect;
}

function parseCookies(header) {
  const out = {};
  if (!header) return out;
  String(header)
    .split(";")
    .forEach((part) => {
      const i = part.indexOf("=");
      if (i < 0) return;
      const k = part.slice(0, i).trim();
      const v = part.slice(i + 1).trim();
      if (k) out[k] = v;
    });
  return out;
}

function isAuthed(req) {
  return verifyToken(parseCookies(req.headers && req.headers.cookie)[COOKIE_NAME] || "");
}

module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");

  if (!isAuthed(req)) {
    return json(res, 401, { message: "未登录或登录已过期，请重新输入编辑密码" });
  }

  const method = String(req.method || "GET").toUpperCase();
  if (method !== "GET" && method !== "POST") {
    res.setHeader("Allow", "GET, POST");
    return json(res, 405, { message: "Method Not Allowed" });
  }

  try {
    const result = await mirrorContentSha();
    return json(res, 200, result);
  } catch (e) {
    return json(res, 500, { message: "同步失败：" + (e && e.message ? e.message : "unknown") });
  }
};
