<p align="center">
  <img src="assets/banner-readme.svg" alt="virtuoso-bridge-GL" width="100%"/>
</p>

<p align="center">
  <b>简体中文</b> · <a href="https://github.com/GentLau/virtuoso-bridge-GL-site">站点仓库</a>
</p>

# virtuoso-bridge-GL 展示站

> 本仓库是 **virtuoso-bridge-GL** 的公开静态展示站，由主仓 `main` 自动构建发布。
> 源码仓库为私有；这里只有生成后的 HTML、文档、公告与公开资源，请不要直接编辑本仓库。

**一次 HTTP 调用 + 一个 token，驱动远端 Virtuoso。**

## 快速入口

| 页面 | 地址 |
|---|---|
| 展示首页 | [index.html](index.html) |
| 文档中心 | [docs/](docs/) |
| 系统公告 | [announcements/](announcements/) |
| 许可 | [LICENSE](LICENSE) |

## 这个项目是什么

virtuoso-bridge-GL 是驱动 Cadence Virtuoso 的 HTTP server：把 SKILL、原理图/版图编辑、
Maestro/Spectre 仿真、Calibre 验证等操作封装成统一的 HTTP operation，供人、
AI Agent 和自动化流程调用。业务 token 按 `(user, daemon_id)` 绑定，六个 role
可以分布在本机或远端主机。

## 发布方式

- 主仓 `main` 推送后，Actions 构建静态站；
- 通过部署密钥推送到本仓库 `main`；
- 本仓库启用 GitHub Pages，自动发布到
  <https://gentlau.github.io/virtuoso-bridge-GL-site/>。

本仓库不包含后端源码、控制面私有页面或测试数据，只保留可公开的展示内容。

## 许可

- 源自 [virtuoso-bridge-lite](https://github.com/Arcadia-1/virtuoso-bridge-lite)
  的部分：MIT 许可；
- 其余重构与新增内容：© 2026 GentLau，保留所有权利。

完整声明见 [LICENSE](LICENSE)。
