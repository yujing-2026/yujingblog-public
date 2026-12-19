#!/usr/bin/env node
/**
 * check-sync.mjs — 校验「本地源码 ↔ GitHub ↔ Vercel 线上 ↔ 内容仓」是否统一。
 *
 * 检查 4 组一致性：
 *   1. 工作区是否干净（有无未提交/未推送改动 → 源码与线上必然不一致）
 *   2. 本地 HEAD == origin/main == GitHub main
 *   3. main 对应的 Vercel 部署是否 success，且线上站点可访问
 *   4. 内容仓 master HEAD == 站点仓 content-sha.txt
 *
 * 用法：
 *   node scripts/check-sync.mjs
 *   pnpm check-sync
 *
 * GitHub token 读取顺序：GH_TOKEN → GITHUB_TOKEN → CONTENT_REPO_TOKEN
 *   → 本机 ../_scratch/.gh_token3（仅本机开发便利，可删）。
 * 未拿到 token 时，涉及 GitHub API 的检查会标记为 ⚠️ 跳过，不影响本地检查。
 *
 * 退出码：0 = 全部一致；1 = 发现不一致；2 = 脚本自身异常。
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import https from "node:https";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");

const SITE_REPO = "yujing-2026/yujingblog-site";
const CONTENT_REPO = "yujing-2026/yujingblog-content";
const SITE_URL = "https://yujingblog.top/";

// token 仅用于读取，绝不打印
function resolveToken() {
  for (const k of ["GH_TOKEN", "GITHUB_TOKEN", "CONTENT_REPO_TOKEN"]) {
    const v = (process.env[k] || "").trim();
    if (v) return v;
  }
  const localFallback = path.resolve(ROOT, "..", "_scratch", ".gh_token3");
  try {
    const v = fs.readFileSync(localFallback, "utf8").trim();
    if (v) return v;
  } catch {}
  return "";
}
const TOKEN = resolveToken();

let failed = 0;
const ok = (name, msg) => console.log(`  ✅ ${name}${msg ? ` — ${msg}` : ""}`);
const warn = (name, msg) => console.log(`  ⚠️  ${name}${msg ? ` — ${msg}` : ""}`);
const fail = (name, msg) => {
  console.log(`  ❌ ${name}${msg ? ` — ${msg}` : ""}`);
  failed++;
};

function git(args, cwd = ROOT) {
  return execFileSync("git", args, {
    cwd,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "ignore"],
  }).trim();
}

function ghApi(urlPath) {
  return new Promise((resolve, reject) => {
    if (!TOKEN) return reject(new Error("未配置 token"));
    const req = https.get(
      {
        hostname: "api.github.com",
        path: urlPath,
        headers: {
          Authorization: `Bearer ${TOKEN}`,
          "User-Agent": "check-sync",
          Accept: "application/vnd.github+json",
        },
      },
      (res) => {
        let d = "";
        res.on("data", (c) => (d += c));
        res.on("end", () => {
          let j;
          try {
            j = JSON.parse(d);
          } catch {
            j = d;
          }
          if (res.statusCode >= 400) {
            return reject(new Error(j?.message || `HTTP ${res.statusCode}`));
          }
          resolve(j);
        });
      },
    );
    req.on("error", reject);
    req.setTimeout(15000, () => req.destroy(new Error("请求超时")));
  });
}

function httpStatus(url) {
  return new Promise((resolve) => {
    const req = https.get(url, { headers: { "User-Agent": "check-sync" } }, (res) => {
      res.resume();
      resolve(res.statusCode);
    });
    req.on("error", () => resolve(0));
    req.setTimeout(15000, () => {
      req.destroy();
      resolve(0);
    });
  });
}

async function main() {
  console.log("源码 ↔ 线上一致性校验\n");

  // 【1】工作区
  console.log("【1】工作区状态");
  const dirty = git(["status", "--porcelain"]);
  if (!dirty) ok("工作区干净", "无未提交改动");
  else fail("工作区有未提交改动", `${dirty.split("\n").length} 个文件（源码≠线上）`);

  // 【2】本地 ↔ GitHub
  console.log("\n【2】本地 ↔ GitHub main");
  try {
    git(["fetch", "origin", "--quiet"]);
  } catch {}
  const local = git(["rev-parse", "HEAD"]);
  const origin = git(["rev-parse", "origin/main"]);
  ok("本地 HEAD", local.slice(0, 12));
  if (local === origin) ok("本地 == origin/main", local.slice(0, 12));
  else fail("本地 ≠ origin/main", `local ${local.slice(0, 7)} / origin ${origin.slice(0, 7)}`);

  let ghMain = null;
  if (TOKEN) {
    try {
      const b = await ghApi(`/repos/${SITE_REPO}/branches/main`);
      ghMain = b.commit.sha;
      if (origin === ghMain) ok("origin/main == GitHub main", ghMain.slice(0, 12));
      else fail("origin/main ≠ GitHub main", `origin ${origin.slice(0, 7)} / GitHub ${ghMain.slice(0, 7)}`);
    } catch (e) {
      warn("无法读取 GitHub main", e.message);
    }
  } else {
    warn("跳过 GitHub main 校验", "未配置 token");
  }

  // 【3】Vercel 部署 + 线上可达
  console.log("\n【3】Vercel 线上部署");
  if (ghMain) {
    try {
      const statuses = await ghApi(`/repos/${SITE_REPO}/commits/${ghMain}/statuses?per_page=10`);
      const vercel = statuses.find((s) => /vercel/i.test(s.context));
      if (vercel && vercel.state === "success") {
        ok("Vercel 部署成功", `${ghMain.slice(0, 12)} · ${vercel.target_url}`);
      } else if (vercel) {
        fail("Vercel 部署状态", `${vercel.state} · ${vercel.target_url}`);
      } else {
        warn("未找到 Vercel status", "该 commit 可能尚未触发部署（稍后重试）");
      }
    } catch (e) {
      warn("无法读取部署状态", e.message);
    }
  } else {
    warn("跳过部署校验", "没有可用的 GitHub sha");
  }

  const code = await httpStatus(SITE_URL);
  if (code === 200) ok("线上站点可访问", SITE_URL);
  else fail("线上站点异常", `HTTP ${code}`);

  // 【4】内容仓
  console.log("\n【4】内容仓 ↔ content-sha.txt");
  const shaFile = path.join(ROOT, "content-sha.txt");
  const recorded = fs.existsSync(shaFile) ? fs.readFileSync(shaFile, "utf8").trim() : "";
  if (TOKEN) {
    try {
      const c = await ghApi(`/repos/${CONTENT_REPO}/commits/master?per_page=1`);
      ok("内容仓 master HEAD", c.sha.slice(0, 12));
      if (recorded === c.sha) ok("content-sha.txt == 内容仓 HEAD", c.sha.slice(0, 12));
      else fail("content-sha.txt ≠ 内容仓 HEAD", `记录 ${recorded.slice(0, 7)} / 实际 ${c.sha.slice(0, 7)}`);
    } catch (e) {
      warn("无法读取内容仓", e.message);
    }
  } else {
    warn("跳过内容仓校验", "未配置 token");
  }

  console.log(
    `\n${failed === 0 ? "✅ 全部一致：源码与线上统一" : `❌ 发现 ${failed} 项不一致`}`,
  );
  process.exit(failed === 0 ? 0 : 1);
}

main().catch((e) => {
  console.error("FATAL", e);
  process.exit(2);
});
