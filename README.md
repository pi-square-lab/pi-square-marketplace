# pi-square 官方插件市场

[pi-square Desktop](https://github.com/pi-square-lab/pi-square) 的独立 GitHub 市场。**初始状态未上架任何插件**。源码、候选包与正式发布是三个不同状态。

| 位置 | 用途 |
| --- | --- |
| `main` | `abilities/plugins/<id>/` 源码、必要资源、`.pi-square/marketplace.source.json` 与验证工具 |
| `gh-pages` | 客户端匿名下载的 `.pi-square/marketplace.json`（schema v3）和展示文件，无需启用 Pages |
| `stats` | 独立 `stats.json`，没有历史数据；统计不用于授权或安装 |
| 本仓库 GitHub Releases | 按 `<id>-v<version>` 隔离的不可替换附件 `<id>-<version>.pisquarepkg` |

## 范围与信任

仅以锁定的 pi-square 提交中 `packages/plugins/tenants.json` 的 `production/common` 与实际打包索引为准。初始包含 `pi-square-actions`、`preset-agent`、`pi-square-ui-design`、`image-gen`、`media-viewer`、`office-viewer`、`svg-viewer`、`git`、`scripts`、`browser`、`open-in-app`、`prompt-optimizer`。不收录其他插件、独立 Skill、MCP、Bundle、上游历史、签名或安装制品。随插件自身声明的资源与许可一并保留。

`pi-square-actions`、`pi-square-ui-design` 和 `image-gen` 依赖系统专用接口，保留在生产清单与构建校验中，客户端只允许随应用更新。其余版本仅能覆盖经宿主验证的同 ID 随包插件。每次安装后默认停用，用户须确认权限和命令；市场身份不授予系统权限。卸载后恢复随包基线。自定义市场不因同名而被信任。

## 从干净副本构建

使用 Node.js 24.24.0、pnpm 12.29.0 和 Git。市场源码在固定的 pi-square 工具链中构建，沿用其 `@pi-square/*` 内部包、`@pi-square-lab/*` SDK 和冻结锁文件，不要求先发布 npm 包。`.build/host` 必须是可丢弃的独立克隆，构建会替换其中选中插件的源码，切勿链接日常工作区。以下为首次准备命令：

```bash
commit=$(node -p 'require("./.pi-square/marketplace.source.json").hostCommit')
git clone --no-checkout https://github.com/pi-square-lab/pi-square.git .build/host
git -C .build/host checkout --detach "$commit"
git clone --depth 1 --branch gh-pages https://github.com/pi-square-lab/pi-square-marketplace.git .build/previous
pnpm -C .build/host install --frozen-lockfile
pnpm -C .build/host exec turbo run build --filter=@pi-square-lab/plugin-vite... --filter=@pi-square-lab/plugin-cli... --filter=@pi-square-lab/capability-sdk... --filter=@pi-square/action-rpc... --filter=@pi-square/toolkit...
node scripts/build.mjs
node scripts/verify.mjs
node --test scripts/*.test.mjs
PI_SQUARE_MARKETPLACE_CANDIDATE_ROOT="$PWD/out/catalog" \
PI_SQUARE_MARKETPLACE_CANDIDATE_ARTIFACTS="$PWD/out/artifacts" \
pnpm -C .build/host/apps/desktop run test src/main/abilities/open-marketplace/marketplace-candidate.local.test.ts
```

每次验收使用当前 `gh-pages` 作为上一份索引。输出只在 `out/`。更改插件依赖必须先在主仓中更新相应包和锁文件，再更新工具链提交。制品内容变化必须升插件版本，参照 `plugin.json` 同步 `ability.json`；不能复用旧版本。市场最低版本独立于构建宿主，新插件版本以构建宿主版本作为最低要求，已发布记录保留首次声明的要求。

## 发布控制

PR 和 `main` 推送仅运行只读校验。首次初始化已提供独立的空 `gh-pages` 和 `stats` 分支。只有另行批准后，维护者才可在官方仓库 `main` 手动触发 `workflow_dispatch` 并输入 `publish`。建议给 `marketplace-production` 配置必需审核人。发布使用该次作业的 GitHub 临时令牌，不需要跨仓 PAT、旧密钥或签名。先核实正式 Desktop Release、API、schema、既有制品与本地摘要，再创建缺少的插件 Release，最后复验并快进 `gh-pages`。发生失败时不强推、不覆盖同版附件，不将候选冒充已发布；检查已生成的 Release 后再决定是否重试。

## 许可

源码衍生自 pi-square 生产随包插件，分发与权限适配由 pi-square 维护。见 [LICENSE](LICENSE) 和 [NOTICE](NOTICE)，历史版权标注不代表运行时依赖。各随包资源保留原有许可。
