# ENE-KuroCat

ENE 是一只会陪你打字的桌宠。她用蓝色运动服的袖口轻敲键盘，视线跟随鼠标，空闲时会坐在键盘上，或趴下来休息。设置支持简体中文和 English，初次启动为中文。

![ENE 的桌前造型](docs/ene-keyboard-mouse.gif)

## 下载

使用能操作本机的豆包或其他桌面 Agent 时，可以直接复制[自动安装提示词](docs/agent-install.zh-CN.md)，让它识别系统并安装最新正式版。

在 [Releases](https://github.com/Pain-ENE/ene-kurocat/releases) 选择平台。Windows 10/11 x64 使用 NSIS 安装程序，桌面渲染依赖 Microsoft Edge WebView2。macOS 使用 Universal 应用包，解压后打开 ENE-KuroCat.app。macOS 的全局键盘反馈需要在系统设置中授予输入监控权限。此项目的 macOS 构建使用临时签名。

键盘反馈包含左右手敲击、按键气泡和长按修饰键提示。Windows 显示 Win、Alt、Ctrl，macOS 显示映射后的 Command、Option 和 Control。Windows 自动听歌动画读取系统媒体会话，需要播放器向 Windows 报告播放状态。macOS 也支持汽水音乐音频子进程的输出检测。

## 捣蛋猫模式

右键 ENE，在「互动」中开启「捣蛋猫模式」。点击动作可以立即试看贴屏、扒边、探头或伸懒腰，按 Esc 可提前收起。此模式默认关闭。其他皮肤可以从同一页复制专属 AI 绘图提示词，安装对应的动作素材。

![ENE 捣蛋猫模式横版海报](docs/posters/ene-mischief-glass-4x3.png)

[竖版探头海报](docs/posters/ene-mischief-peek-3x4.png) · [键盘午睡海报](docs/posters/ene-keyboard-nap-4x3.png) · [拎起 ENE 海报](docs/posters/ene-cursor-lift-3x4.png)

## 本地开发

安装 Node.js 22、Rust stable 和对应平台的 [Tauri 2 构建依赖](https://v2.tauri.app/start/prerequisites/)，在仓库根目录执行：

```sh
npm ci
npm run tauri -- dev
```

在 Windows 上运行 `npm run tauri -- build --bundles nsis` 生成安装包。在 Mac 上运行 `npm run tauri -- build --bundles app` 生成当前架构的应用。双平台构建和 Windows 安装启动检查见 [GitHub Actions](.github/workflows/release.yml)。

## 许可与署名

本项目基于 [KuroCat](https://github.com/qianyiai/KuroCat)，保留上游作者署名和 MIT 许可。ENE 的角色素材单独按署名–非商业性使用许可分享。公开源码和源码许可不会转让原作角色权利。各部分的来源、修改和许可见 [NOTICE.md](NOTICE.md)。
