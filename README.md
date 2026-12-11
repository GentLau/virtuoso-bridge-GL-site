# virtuoso-bridge-GL 展示站

本仓库是 **virtuoso-bridge-GL** 的公开静态展示站，由主仓 `main` 自动构建发布；源码仓库为私有。

**一次 HTTP 调用 + 一个 token，驱动远端 Virtuoso。**

## 快速入口

- [展示首页](index.html)
- [文档中心](docs/)
- [系统公告](announcements/)
- [许可声明](LICENSE)

## 关于项目

virtuoso-bridge-GL 是驱动 Cadence Virtuoso 的 HTTP server：把 SKILL、原理图/版图编辑、
Maestro/Spectre 仿真、Calibre 验证等操作封装为统一的 HTTP operation，供人、
AI Agent 和自动化流程调用。业务 token 按 `(user, daemon_id)` 绑定，六个 role
可以分布在本机或远端主机。

## 发布

主仓 `main` 推送后，Actions 构建静态站并推送到本仓库，GitHub Pages 自动发布：

<https://gentlau.github.io/virtuoso-bridge-GL-site/>

本仓库只包含可公开的静态内容，不含后端源码、控制面私有页面或测试数据。

## 许可

- 源自 [virtuoso-bridge-lite](https://github.com/Arcadia-1/virtuoso-bridge-lite) 的部分：MIT 许可；
- 其余重构与新增内容：© 2026 GentLau，保留所有权利。

完整声明见 [LICENSE](LICENSE)。
