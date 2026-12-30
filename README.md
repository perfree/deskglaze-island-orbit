# 环轨灵动岛 · Orbit Island

在 DeskGlaze 的插件商店搜索「环轨灵动岛」，安装并启用。如果已经有其他岛，打开插件详情，点击「切换到这个灵动岛」。默认空闲时只留细线。需要常驻时手动开启「平常也显示」。

## 耳机电量与通知

本分支依赖 DeskGlaze 0.2.7 之后的插件 API 11 和新增的灵动岛接口。请先发布配套主程序，再发布插件。

- 打开「蓝牙耳机电量」后，连接耳机时可在音量页查看电量。点击耳机提示也可进入音量页。「耳机与音箱切换」控制连接提示。
- 检测到 AirPods 或 Beats 连接后，主程序会被动接收近距离蓝牙广播。左右耳和充电盒按 10% 档位显示，闪电表示充电中。开盖或取出耳机后才可能有读数。30 秒没有新广播会回退到系统电量，缺失值不显示。附近同系列设备可能影响匹配。
- 开启「通知显示在岛上」后，可独立设置时长、手动关闭、悬停暂停、消息数量和辉光。堆叠时新消息在前，合并模式按会话到达顺序显示，依次播放模式逐条展示。点数量查看最近通知，点正文打开来源，点 × 只收起当前预览。

活动顺序、屏蔽项、插件画布和点击由 DeskGlaze 统一转发。环轨导航只展示前四个快捷项，所有活动仍可从公用页签进入。

支持 `surface.chrome=1` 时，这个插件负责收起态、小圆点、页签、右键菜单和提醒布局。通知图标由宿主按序号绘制。点「全部活动」可以找到被折叠的插件。

支持 `surface.motion=1` 时，插件用 `frame.transition` 定义开合时长和缓动曲线，用同名图层连接收起与展开时的封面位置。修改 `main.js` 的 `presentation` 和 `artwork` 即可调整动画。通知图标、音量柱和封面按权限由宿主提供，逐帧绘制无需调用脚本。

## 安装和开发

从 [Releases](https://github.com/perfree/deskglaze-island-orbit/releases) 下载 ZIP，解压到 `%APPDATA%\DeskGlaze\plugins\island-orbit\`，确保 `plugin.ini` 与 `main.js` 在这一层。也可以通过商店安装。请先备份同名目录中的本地修改。

本插件按当前页面读取媒体、任务进度、音频、设备状态、文件名、剪贴板历史和通知。剪贴板记录只保存在内存，可在设置里关闭。天气和在线歌词是按用户设置启用的宿主功能。插件脚本没有联网和执行外部命令的权限。

使用 Node.js 22 运行 `node --test` 和 `node tools/package.mjs`。发布时推送与 `plugin.ini` 版本相符的 `vX.Y.Z` 标签。参见[开发手册](https://github.com/perfree/deskglaze-plugins/blob/main/docs/writing.md#制作灵动岛)。

## English

Install **Orbit Island** from the DeskGlaze store or extract the release ZIP to `%APPDATA%\DeskGlaze\plugins\island-orbit\`. Reload, enable it and select it in plugin details. **Always visible** defaults to off. The island collapses to a thin line when idle.

Requires a DeskGlaze build after 0.2.7 with API 11 and the new island features. Release the host first. The audio page shows headset batteries, including nearby AirPods and Beats broadcasts while connected. Notifications support timed or manual dismissal, hover pause, grouping and stacking. The host keeps publisher canvases, actions, order and blocked activities consistent across providers.

Page-specific permissions cover media, task progress, audio, devices, dropped filenames, clipboard history and notifications. Clipboard history stays in memory and can be disabled. Weather and online lyrics are optional host features. The script has no network or command execution permission.

With `surface.chrome=1`, this plugin lays out compact activities, dots, tabs, context menus and alerts. The host draws notification icons by index. Open “All activities” for hidden tabs.

Use Node.js 22 to run `node --test` and `node tools/package.mjs`. See the [plugin handbook](https://github.com/perfree/deskglaze-plugins/blob/main/docs/writing.en.md#build-your-own-island).

On hosts with `surface.motion=1`, edit `presentation` and `artwork` in `main.js` to change timing, easing and shared layers. The host interpolates the two layouts locally and supplies notification icons, levels and album art subject to permissions. No script timer is needed.
