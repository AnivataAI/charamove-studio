<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/images/charamove-studio-flat-on-dark.svg">
    <img src="docs/images/charamove-studio-flat.svg" alt="Charamove Studio" width="480">
  </picture>
</p>

<p align="center">
  编辑 2.5D 角色，并用它制作视频和游戏素材的桌面应用。
</p>

<p align="center">
  <a href="README.md">English</a> · 简体中文 · <a href="README.ja.md">日本語</a> · <a href="README.ko.md">한국어</a>
</p>

<p align="center">
  <img src="docs/images/demo.webp" alt="用本应用制作的视频：角色在说话、转头、笑" width="640">
</p>

Charamove Studio 编辑的对象叫**形象**：把平面立绘分成图层后做成的 2.5D 角色，能转头、眨眼、说话，头发和衣服会随动作摆动。你可以修改衣服和饰品，调整动作，再把它放进视频或游戏。处理在本机完成，不需要账号；只在检查新版本和使用你主动连接的服务时访问网络。

> **预发布版本（0.2.0）。** 使用前需要有现成的形象，目前没有附带示例，见[获取形象](#获取形象)。作品文件格式和功能仍可能变化。

## 功能

**编辑形象**

- 给衣服和饰品改色、移除、调整前后顺序，设置各自的摆动方式。
- 把画在其他图层上的胸针、发夹拆成独立部件，或从图片、其他形象添加部件。
- 调整骨架、头发的摆动、举起的手臂和转头效果。
- 每次保存生成新版本，任意两个版本可以对比，也可以随时恢复。

![形象工作区：选中一件颈饰，右侧是颜色、动态和前后顺序](docs/images/figure-zh.webp)

**制作视频**

- 放入人声和台词，自动生成口型、头部与身体动作、表情、镜头和字幕的初稿，再在时间轴上修改。按台词对口型支持日文、中文、英文和韩文。
- 放入伴奏，动作会跟随节拍。
- 一个画面最多放六个角色，背景可以是图片、视频，或用代码绘制的动态画面。
- 用真人面部录像驱动角色的表情和头部动作，录像不会离开本机。
- 导出 720p 至 4K 的 MP4。

![动画工作区：时间轴上有口型、动作、镜头和字幕](docs/images/animation-zh.webp)

**制作游戏素材**

- 把三十个预设动作或自己制作的动作导出为 PNG 序列帧，或附带 Godot 资源文件的精灵表。
- 把一个文件夹里的语音批量做成对白素材，附带 [Rhubarb Lip Sync](https://github.com/DanielSWolf/rhubarb-lip-sync) 格式的口型 JSON。
- 把形象本身导出为 `.chara` 文件；或导出为文件夹，用 Charamove Player（绘制形象的播放器）的 Godot 扩展在 Godot 4 中实时显示。其他引擎可以使用序列帧和精灵表。

**与 AI 协作**

- 支持 [MCP](https://modelcontextprotocol.io) 的 AI 程序（如 Claude、Codex、Cursor）可以读取和编辑当前的形象或视频，并检查画面效果。在动画工作区点击「AI 协作」，把说明粘贴给你的 AI 即可接入。顶栏会显示已连接的程序。
- 每一步操作都可见，对草稿和视频的修改可以撤销。删除形象和付费重绘须经你确认。

各项功能的详细说明见[使用指南](docs/guide.md)（英文）。

## 获取形象

本应用编辑已经做好的形象，不能把一张画做成形象，目前也没有附带示例。可以打开：

| 来源 | 编辑 | 用于视频 |
| --- | --- | --- |
| Charamove 形象：`.chara` 文件，或含 `manifest.json` 和 `atlas.png` 的文件夹 | 可以 | 可以 |
| 本应用的工程文件（`.charaproj`） | 可以 | 可以 |
| [LivLiv](https://github.com/livliv-dev) 角色（`.livliv`） | 动作幅度、穿戴和图层；其余转换后可以 | 可以 |
| [Catchlight](https://github.com/hyperlogue/catchlight) 角色（`.clm`） | 不可以 | 可以 |

角色的权利归其作者所有。发布用某个角色制作的内容前，请先确认该角色的使用条款。

## 安装

从[最新发布页](https://github.com/AnivataAI/charamove-studio/releases/latest)下载对应系统的安装包。

| 系统 | 安装包 | 状态 |
| --- | --- | --- |
| macOS（Apple 芯片） | `.dmg` | 主要开发和测试环境 |
| Windows（x64） | `.exe` 或 `.msi` | 测试较少 |
| Linux（x64） | `.AppImage`、`.deb` 或 `.rpm` | 未测试 |
| macOS（Intel） | 暂无 | 未测试 |

安装包没有经过认证的开发者签名，首次打开会被 macOS 或 Windows 拦截：

- macOS：先尝试打开一次，再到「系统设置 › 隐私与安全性」中点击「仍要打开」。
- Windows：点击「更多信息」，再点击「仍要运行」。

### 自行编译

准备：

- [Node.js](https://nodejs.org) 24
- 通过 rustup 安装的 [Rust](https://rustup.rs)，会自动选用本项目指定的版本
- 所用系统的 [Tauri 前置依赖](https://tauri.app/start/prerequisites/)

```bash
git clone --recurse-submodules <本仓库地址>
cd charamove-studio
npm ci
npm run tauri build
```

应用和安装包生成在 `src-tauri/target/release/bundle/`。首次编译会编译全部依赖，需要数 GB 磁盘空间，并会下载日文词典。自行编译的安装包同样没有签名。

## 制作第一个视频

1. 在「形象」中点击「打开」，选择 `.chara` 文件。形象是文件夹时，选择「打开形象文件夹…」，或直接拖入窗口。
2. 切换到「动画」，在「成片」下点击「新建」。
3. 在窗口中间选择形象，再到右侧「素材」中添加人声，初稿会自动生成。
4. 在「台词或歌词」中填写内容，每行一句，口型和字幕会随之更新。想换一版动作，点击「重新生成」。
5. 播放检查，在时间轴上调整片段，最后点击「导出」。

## 隐私

编辑、口型、节拍识别、面部读取和导出都在本机进行。应用会向 GitHub 查询是否有新版本；除此之外，只有连接了以下服务时才会访问网络：

- **图像服务**（Google、OpenAI、OpenRouter，或自行填写地址的 OpenAI 兼容服务）：按描述重绘图层。描述、该图层和一张形象图片会发送给所选服务。使用你自己的 API 密钥，费用直接付给该服务。
- **Anivata 账号**：如果你在设置中登录，本应用只读取账号 ID、名称、头像和可用点数；你从网页发来的形象，在你确认后才会下载。登录在浏览器中完成，本应用看不到密码。

密钥保存在系统的密钥库中。AI 程序从本应用读取的内容会交给该程序，如何处理以它的条款为准。

## 开发

```bash
npm run tauri dev                 # 运行应用
npm run check                     # 类型检查和页面测试
(cd src-tauri && cargo test)      # Rust 端测试
```

界面使用 React 和 TypeScript，桌面端使用 Tauri 2 和 Rust。绘制和保存使用 Charamove Player（`player` 子模块），因此编辑后的形象在这里和在其他使用该播放器的应用中显示一致。代码结构和发布步骤见 [docs/development.md](docs/development.md)（英文）。

欢迎通过 issue 报告问题和提出建议。报告问题时请写明系统版本和操作步骤，尽量附上截图。也欢迎提交 PR，按下述许可证授权。

## 许可

[AGPL-3.0](LICENSE)。你可以使用、修改和分发本应用；分发修改版，或让他人通过网络使用修改版时，须以同一许可证提供源代码。用本应用制作的内容归你所有。

Charamove 和 Anivata 的名称、标志和吉祥物，以及文档图片中的角色，不在此许可范围内。

应用内含第三方作品，分别遵循各自的许可证，其中有 [JIZURA](https://github.com/852wa/JIZURA)（MIT）、MediaPipe（Apache-2.0）、Mediabunny（MPL-2.0）和 jpreprocess（BSD-3-Clause）。完整列表见 [public/licences.txt](public/licences.txt)，也可以在应用的「设置 › 关于」中查看。LivLiv 和 Catchlight 的名称与标志归各自所有者，仅用于标明角色来源；Google、OpenAI 和 OpenRouter 的名称与标志同样归各自所有者，仅用于标明图像服务和模型。
