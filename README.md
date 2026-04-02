# Awang Ledger · 阿旺记账

极简微信记账小程序与配套 Node.js API。目标：免费、无限条数、多设备同步，快速完成一笔记账。

[![Mini Program](https://img.shields.io/badge/Mini%20Program-WeChat-07C160?logo=wechat)](https://developers.weixin.qq.com/miniprogram/dev/framework/)
[![Node.js](https://img.shields.io/badge/Node.js-18%2B-339933?logo=nodedotjs&logoColor=white)](https://nodejs.org/)
[![License](https://img.shields.io/badge/License-Elastic%20License%202.0-00BFB3)](LICENSE)

## Overview

本仓库为「阿旺记账」的设计文档、微信小程序骨架（`scaffold/`）与可部署后端（`backend/`）。需求说明见仓库内《记账小程序项目需求.txt》。**公开版本已脱敏**：无真实 AppID、服务器地址或密钥，导入后需自行配置环境。

## Table of contents

- [Features](#features)
- [Tech stack](#tech-stack)
- [Repository layout](#repository-layout)
- [Quick start](#quick-start)
- [Configuration](#configuration)
- [Documentation](#documentation)
- [Contributing](#contributing)
- [License](#license)

## Features

- **记账**：金额、类别、备注、日期、账户；最近记录可撤销 / 编辑。
- **统计与图表**：分类统计；饼图 / 柱状 / 折线；进阶分析（对比、筛选、趋势）。
- **导出**：CSV（UTF-8），按时间范围导出。
- **同步**：增量同步、冲突策略、离线可用。
- **无条数上限**：不设记录上限（以实际存储与后端策略为准）。

## Tech stack

| Layer | Technology |
|--------|------------|
| Client | WeChat Mini Program |
| API | Node.js, Express |
| Database (optional) | MySQL 8+（见 `backend/README.md`） |

## Repository layout

仓库根目录即本目录（含 `project.config.json`），不再套一层子文件夹。

```
.
├── backend/           # Express API（登录、同步等）
├── docs/              # 架构、API、部署与产品设计文档
├── scaffold/          # 小程序入口与基础配置（miniprogramRoot）
├── project.config.json
├── project.private.config.json.example
├── README.md
├── LICENSE
├── 记账小程序项目需求.txt
└── 注册登录参考代码.txt
```

## Quick start

### 微信小程序

1. 安装 [微信开发者工具](https://developers.weixin.qq.com/miniprogram/dev/devtools/download.html)。
2. 导入本仓库**根目录**为项目（选择包含 `project.config.json` 的这一层文件夹）。
3. 在「详情」中将 AppID 改为你自己小程序的 AppID（仓库默认为占位 `touristappid`）。
4. 可选：复制 `project.private.config.json.example` 为 `project.private.config.json` 并按需调整本地编译选项。

本地联调 HTTP 时，在开发者工具中勾选「不校验合法域名、TLS…」详见 [docs/deployment.md](docs/deployment.md)。

### 后端 API

```bash
cd backend
cp .env.example .env   # 编辑 .env，填写端口、微信与数据库等
npm install
node app.js
```

健康检查：`http://localhost:3000/health`（默认端口以 `.env` 为准）。更多说明见 [backend/README.md](backend/README.md)。

## Configuration

本仓库为公开副本，**请勿**将下列内容提交到公开分支：

| Item | Notes |
|------|--------|
| `backend/.env` | 从 `.env.example` 复制并本地填写；已加入 `.gitignore`。 |
| `project.private.config.json` | 个人/本机设置；可用 `.example` 为模板。 |
| `project.config.json` | 将 `touristappid` 替换为你的正式 AppID。 |
| `backend/deploy.sh` / `deploy.ps1` | 部署前填写真实 `SERVER_*` 与 `REMOTE_DIR`。 |

## Documentation

### 架构与设计

- [架构设计](docs/architecture.md) — 系统架构、数据与同步
- [API 设计](docs/api.md) — 接口约定
- [前端实现](docs/frontend.md)
- [同步设计](docs/sync.md)
- [图表设计](docs/charts.md)

### 流程与交互

- [应用流程图](docs/flow-diagrams.md)
- [业务流程](docs/business-flow.md)
- [交互设计](docs/interaction-design.md)

### 运维与安全

- [部署与调试](docs/deployment.md)
- [HTTPS 示例（Nginx）](backend/setup-https.md)
- [API 安全说明](docs/api-security.md)
- [运行时 / 鉴权](docs/runtime.md)

### 其他

- [迭代计划](docs/backlog.md)
- [用户使用说明](docs/用户使用说明书.md)

## Contributing

Issues 与 Pull Requests 欢迎。提交前请确认不包含真实密钥、`.env` 或私人服务器信息。

## License

本仓库默认采用 **[Elastic License 2.0](LICENSE)**（[官方说明](https://www.elastic.co/licensing/elastic-license)）。**这不是传统的「宽松开源许可」**：允许使用、修改与再分发源码，但对**向第三方提供与本软件功能高度重叠的托管 / 托管式（managed）服务**等行为有限制；并包含专利互惠与责任免除等条款。

**如何应用到本项目（你已具备）：**

1. 在仓库根目录保留完整 **`LICENSE`** 文件，内容与 Elastic 公布的 ELv2 一致（本仓库已放置），并在文件首部写明你的**版权主体**（当前为 `Awang Ledger contributors`，可改为个人或公司名称）。
2. 在 **`README.md`**（及 GitHub 仓库描述）中写明许可名称并链到 `LICENSE`；分发源码、发行包或镜像时，确保接收方仍能拿到同一份许可全文（GitHub 克隆 / Release 附带 `LICENSE` 即可）。
3. 若你**修改**了源码再分发，ELv2 要求在修改后的副本中**显著标注**你已做过修改。
4. 如使用第三方依赖，各依赖仍受其自身许可约束；若需对外说明，可另建 `NOTICE` / `THIRD_PARTY_NOTICES` 列出（本仓库暂无强制要求）。

将仓库语言设为 **License: Elastic License 2.0** 时，GitHub 可能显示为自定义或非 SPDX 标准展示；以根目录 `LICENSE` 为准。

**并非必须使用 ELv2。** 若你希望代码可被任意商用、被他人做成竞品 SaaS 而无此限制，宜改用 **MIT、Apache-2.0** 等 OSI 许可，并整体替换 `LICENSE` 与 README 本段说明。

---

**当前状态**：设计与文档已就绪；小程序以 `scaffold/` 为骨架，完整页面可按 `docs/` 与各 `pages/` 规划继续实现；后端可在配置 MySQL 与微信参数后用于联调与部署。

**`scaffold/` 不完整的影响**：开发者工具打开项目会报错或无法运行（例如缺少 `services/` 等引用路径）。不影响仓库安全与推送；仅表示当前公开树更偏「文档 + 后端 + 骨架」，需从私有完整工程补全或删掉对已存在文件的 `require` 后再编译体验版。
