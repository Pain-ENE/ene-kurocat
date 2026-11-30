# 让桌面 Agent 安装 ENE

把下面整段复制给能够联网、下载文件并操作本机的豆包或其他桌面 Agent。

```text
请直接在这台电脑上安装或更新 ENE-KuroCat 桌宠，并启动验证。我授权你下载、校验并安装这个应用，已有皮肤和设置请保留。

1. 自动识别操作系统和架构。从 https://github.com/Pain-ENE/ene-kurocat/releases/latest 获取最新正式版及同版 SHA256SUMS.txt。已有相同版本时直接启动验证。
2. Windows 10/11 x64：下载 ENE-KuroCat-windows-x64-setup.exe，用 Get-FileHash 校验 SHA-256，通过后以当前用户运行安装程序（NSIS 参数 /S），等待安装结束，从实际安装位置启动 ENE-KuroCat.exe。
3. macOS（Apple 芯片或 Intel）：下载 ENE-KuroCat-macos-universal.zip，用 shasum -a 256 校验，通过后用 ditto -x -k 解压到临时目录，并用 codesign --verify --deep --strict 检查 ENE-KuroCat.app。更新时先正常退出已有的 ENE，再替换原位置的 ENE-KuroCat.app；首次安装放到 ~/Applications，然后用 open 启动。
4. 校验失败或平台不受支持就停止。保留系统安全设置。只有系统要求本人批准首次打开、安装或输入监控时，再告诉我具体要点哪里。
5. 确认新版本进程从安装位置运行，报告版本、安装路径和启动结果。若当前 Agent 无法操作本机，请明确说明。
```
