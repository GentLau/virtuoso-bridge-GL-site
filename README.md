> 本仓库是 **virtuoso-bridge-GL** 的静态展示站；源码、开发文档与问题跟踪见 [主仓库](https://github.com/GentLau/virtuoso-bridge-GL)。

<p align="center">
  <img src="assets/banner-readme.svg" alt="virtuoso-bridge-GL" width="100%"/>
</p>

<p align="center">
  <a href="https://github.com/GentLau/virtuoso-bridge-GL"><img src="https://img.shields.io/github/stars/GentLau/virtuoso-bridge-GL?style=flat-square&color=f5c542&logo=github" alt="GitHub stars"/></a>
  <img src="https://img.shields.io/badge/python-%E2%89%A53.9-blue?style=flat-square" alt="Python"/>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT%20%2B%20ARR-orange?style=flat-square" alt="license: MIT (upstream portions) + All Rights Reserved"/></a>
</p>

<p align="center">
  <b>简体中文</b> · <a href="READMEs/README.en.md">English</a> · <a href="READMEs/README.zh-TW.md">繁體中文</a>
</p>

# virtuoso-bridge-GL

**一个驱动 Cadence Virtuoso 的 HTTP server。** 一次 HTTP 调用 + 一个 token，就能在远端 Virtuoso 上执行 SKILL、
画原理图与版图、跑 Maestro/Spectre 仿真、做 Calibre 验证——为 AI 智能体（Claude Code、Cursor 等）而设计。

```bash
curl -s http://127.0.0.1:8127/api/operation -H "Content-Type: application/json" \
  -H "Authorization: Bearer <token>" \
  -d '{"operation":"basic.skill.execute","skill_code":"1+2"}'
```

> 新用户优先打开控制面注册页创建账号，再到 `/account` 配置主机与部署，并为每个在线的
> `daemon_id` 绑定业务 token；无法使用浏览器或需要自动化时，再使用注册 API。
> 之后统一通过 HTTP 业务接口调用。

## 能做什么

- **Virtuoso 本体**：执行任意 SKILL；建库、建 cell/view；画原理图、从原理图生成 symbol、画版图、导出 GDS
- **仿真**：Maestro（ADE）改配置/跑批/读结果；独立 Spectre（读 PSF、量指标、导出 CSV）
- **验证**：Calibre DRC / LVS（后台跑 + 结果解析 + 产物导出）
- **周边**：远端命令与文件传输、窗口截图与弹窗处理、Cadence SKILL 函数文档检索
- **多用户 / 多实例**：用户凭据与业务 token 分离；每个 CIW 实例（`daemon_id`）一个业务 token，
  运行态各自隔离；共用同一套 HTTP API

## 先决条件

| 项 | 要求 |
|---|---|
| 本机 | Python ≥ 3.9；实际解释器的 SQLite 需支持 FTS5 trigram；能通过 SSH 访问目标机器，并准备登录私钥或允许 bridge 生成密钥 |
| 目标机器 | 已启动 Virtuoso（要跑 SKILL / 画图）；Spectre、Calibre 在 PATH（要跑仿真/验证） |
| 注册 | 页面会在需要时给出一行需要在 Virtuoso CIW 中执行的 `load(...)` |

## 快速开始（3 步）

**1. 安装**

```bash
uv venv .venv && uv pip install -e .
```

**2. 起服务**（一条命令同时起控制面与业务面）

```bash
uv run vbgl start --work-dir <工作目录>
```

`vbgl` 是产品启动入口。控制面默认使用 `8124`，业务面默认使用 `8127`；
需要换端口时用 `--config-port` 或 `--business-port`。

**3. 注册并启动实例**：浏览器打开 `http://127.0.0.1:8124/register` 创建账号，再到
`/account` 配置主机、部署 `vbgl.il`、在目标 CIW 加载，并为产生的 `daemon_id` 绑定业务 token。

业务调用使用该实例的 **业务 token**；用户凭据用于账户与协作管理，不能验证 `/api/operation`。
完整步骤与失败处理见[注册指引](docs/#/02_注册指引)（业务面 `GET /help/guides/2` 返回的也是它）。

**发第一个请求**

```bash
curl -s http://127.0.0.1:8127/api/operation \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer <token>" \
  -d '{"operation":"basic.skill.execute","skill_code":"1+2"}'
# {"ok":true,"error":null,"result":{"status":"success","output":"3","errors":[],"warnings":[],"CDSlog":"","opid":"op-000001"}}
```

拿到业务 token 后的使用说明：[快速开始](docs/#/01_快速开始)。

## 流程案例

完整任务放在 [流程案例库](docs/02_examples/)。每个案例按编号步骤给出
输入和输出，覆盖原理图、symbol、Maestro、版图、Verilog、Spectre、Calibre 和 GUI。

| 想完成的任务 | 案例 |
|---|---|
| 建库、画原理图并回读连接 | [create-schematic](docs/#/02_examples/03_create-schematic) |
| 从原理图生成 symbol | [generate-symbol](docs/#/02_examples/04_generate-symbol) |
| 配置、运行并读取 Maestro 仿真 | [maestro-simulation](docs/#/02_examples/09_maestro-simulation) |
| 创建版图并导出 GDS | [layout-to-gds](docs/#/02_examples/06_layout-to-gds) |
| 导入 Verilog 结构 | [verilog-import](docs/#/02_examples/07_verilog-import) |
| 独立运行 Spectre | [spectre-simulation](docs/#/02_examples/10_spectre-simulation) |
| 运行 Calibre DRC / LVS / PEX | [Calibre 案例](docs/02_examples/) |

服务运行时可用 `GET /help/examples` 获取同一份案例列表，用
`GET /help/examples/<case>` 获取编号步骤、描述和输入/输出。

## 给 AI 智能体用

智能体可以直接从服务发现能力：`GET /help/operations` 拿操作清单，
`GET /help/operations?name=…` 拿参数说明和示例；用户手册见 `docs/`，
仓库协作约定见 `AGENTS.md`。

> 如果你是 AI 智能体：先从 `GET /help/operations` 找操作名——不要猜。

## 文档地图

| 文档 | 内容 |
|---|---|
| [guide/01_快速开始](docs/#/01_快速开始) | 拿到业务 token 后：第一个请求、发现操作、读结果 |
| [guide/02_注册指引](docs/#/02_注册指引) | 创建账号、配置部署、启动 daemon，并绑定业务 token |
| [guide/03_参考手册](docs/#/03_参考手册) | 用户端点、健康检查、返回、参数、文件和错误处理 |
| [guide/04_常见排障](docs/#/04_常见排障) | 从现象查原因和下一步 |
| [guide/05_协作系统](docs/#/05_协作系统) | 邮件、附件、Wiki 与流程共用统一附件库 |
| [guide/06_管理手册](docs/#/06_管理手册) | 部署、注册、用户、配置、进程、日志和管理员检查 |
| [guide/01_packages/](docs/01_packages/) | 业务包说明 + [公共输入字段](docs/#/01_packages/00_common)：12 个包、84 个操作的参数与返回 |
| [guide/02_examples/](docs/02_examples/) | 跨包流程案例库：每个案例按编号步骤给出描述、输入和输出 |
| `GET /help` | 业务面返回快速开始；注册入口是控制面 `/register`，完整文档在 `/docs/` |
| `GET /help/operations` · `GET /help/guides/<id>` · `GET /help/examples` | 操作清单/详情、手册 1–5 与流程案例（无需鉴权） |
| [tools/mcp/](tools/mcp/) | 可选 MCP 薄壳：把业务面操作原样展开成 MCP 工具（stdio，供 Codex / Claude Desktop / Cursor 等宿主） |

## 架构（给维护者）

四层职责边界，不要求每层都是独立进程：

```text
server      顶层：HTTP 入口与业务调度
pyapi       上层：业务包与操作封装
transport   中层：本地/SSH 投送与 token 路由
register    控制面：注册、个人设置与进程监督
bridge      底层：Virtuoso 常驻 daemon 资源（main.il + daemon）
common      四层共享的本机路径与工具基座
```

<p align="center">
  <img src="assets/arch.svg" alt="virtuoso-bridge-GL 架构总览" width="100%"/>
</p>

设计与接口基线在 [`spec/`](spec/)：接口签名与错误总则在 `spec/design-concepts/总览/`，
角色拓扑见 `spec/design-concepts/中层/`，注册与凭据见 `spec/design-concepts/其他/`。

## 开发与测试

```bash
uv pip install -e ".[dev]"
python -m pytest
```

- 只想看控制面/业务前端（不连 SSH / Virtuoso、不写注册表；内置 mock 后端，healthy / degraded / offline / stale 四种模式在页面右下角切换）：
  `python tools/docs_site_server.py --mode control --port 8767`，浏览器开 `http://127.0.0.1:8767/`；
- 三级测试体系（离线 / 半真机 / 真机）与环境要求见 [`test/tb/`](test/tb/)；
- 每轮测试报告与覆盖率证据在 `test/reports/`；用户手册见 [`docs/`](docs/)，规范基线见 [`spec/`](spec/)，Agent 协作约定见 [`AGENTS.md`](AGENTS.md)。

## 许可与授权

- **virtuoso-bridge-GL 主体（重构与新增部分）**：© 2026 GentLau，**保留所有权利**——未经书面许可，不得使用、复制、修改或分发；商业授权请联系 [GentLau](https://github.com/GentLau)。
- **源自 [virtuoso-bridge-lite](https://github.com/Arcadia-1/virtuoso-bridge-lite) 的历史部分**：适用 MIT 许可。完整版权与上游许可声明统一见 [LICENSE](LICENSE)。
