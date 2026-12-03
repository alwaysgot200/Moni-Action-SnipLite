# Moni-Action-SnipLite

在 Moni 里一键唤起 [sniplite](https://github.com/MrTangLuyao/sniplite) 截图：**0.32 MB、MIT 开源、纯 CPU**，
自带标注、钉图、滚动长截图。

- 平台：Windows x64；适用于所有应用（`applies_to: []`）。
- 零安装步骤：动作包**内置** `sniplite.exe`，导入动作即完成安装。
- **不用 F1 全局热键**，改走 sniplite 自带的命令行，见下一节。

## 快速开始

1. Moni → 设置 → 动作 → 导入 `419bd5ecc42a10daf77e42da144cb9b6-1.0.0.zip`
   （若市场配置了公钥，把同目录的 `.zip.sig` 一起放好）；
2. 回主页，单击「SnipLite 截图」格子；
3. 屏幕变暗后拖拽框选区域，然后：

| 按键 | 作用 |
| --- | --- |
| `Enter` / `Ctrl+C` | 复制到剪贴板 |
| `Ctrl+S` | 保存为文件 |
| `Ctrl+T` / 中键 | 钉在屏幕最上层 |
| `Ctrl+L` | 滚动长截图（自己滚页面，自动拼接） |
| 工具条 `Ctrl+1..9` | 矩形 / 椭圆 / 线 / 箭头 / 笔 / 标记 / 马赛克 / 文字 / 序号 |
| `Esc` | 取消 |

## 为什么不用 F1

sniplite 默认用 `RegisterHotKey` 注册 F1。这条链路有三种必然失效的情况：

| 情况 | 结果 |
| --- | --- |
| 别的截图工具（Snipaste 等）已占用该组合键 | sniplite 注册失败只弹一次气泡，之后 F1 **静默失效** |
| 前台是全屏程序 | sniplite 自带「把热键让给全屏应用」选项，此时会**主动释放**热键 |
| sniplite 没在后台常驻 | 没有任何进程监听 F1，按键直接落空 |

本动作改用 sniplite 自带的命令行：`sniplite.exe capture` 会把命令通过 `WM_COPYDATA` 转发给
会话内的守护进程（没在跑就自动拉起），**完全不经过键盘和热键注册**，并返回确定的退出码。
所以它与别的截图工具、全屏程序、是否常驻都无关。

## 单实例：托盘里已有 sniplite 时直接进截图

sniplite 是**会话级单实例**（窗口类 `sniplite.daemon` + 互斥体 `Local\sniplite.daemon`），
命令行只把命令经 `WM_COPYDATA` 转发给已有的守护进程。因此：

- 托盘里已经有一个 sniplite（不管是随包这份，还是你自己下载的 `sniplite_1.5.1_portable_x64.exe`），
  点动作都会**直接进入截图**，不会冒出第二个托盘图标；
- 只有在完全没有 sniplite 在跑时，才由 sniplite 自己拉起一个守护进程，之后一直复用；
- 本动作**从不执行 `start`**（无参启动会让程序自己变成守护进程），只发
  `capture` / `pin` / `settings` / `quit` 四个子命令；
- 已在运行的若是别人的副本，用的是**那个副本的配置**（热键、保存目录、截图后端都按它的来），
  随包的 `sniplite.ini` 不参与；
- 右键「退出 sniplite 后台」关掉的是**共用的那一个**守护进程；本来就没在跑时按成功处理（幂等）。

实测（1.5.1，两种不同副本混用）：

| 步骤 | 结果 |
| --- | --- |
| 用 `Downloads\sniplite_1.5.1_portable_x64.exe` 先常驻托盘 | 1 个进程 |
| 用随包 `bin\sniplite.exe capture --full --out` | 退出码 **0**，PNG 861,986 字节 |
| 调用后进程总数 | **仍是 1**，无第二个托盘 |
| 用随包副本 `quit` | 退出码 0，那个由别人启动的实例被关掉 → 证明是同一实例 |

## 右键菜单

在动作格上右键，除「动作设置」外还有 4 项：

| 菜单 | 实际命令 | 说明 |
| --- | --- | --- |
| 全屏截图到剪贴板 | `capture --full --clip` | 免框选，直接整屏进剪贴板 |
| 钉住剪贴板图片 / 文字 | `pin` | 把剪贴板里的图片**或文字**钉在最上层 |
| 打开 sniplite 设置 | `settings` | 改热键、保存目录、截图模式、语言 |
| 退出 sniplite 后台 | `quit` | 退出守护进程，托盘图标消失 |

## 设置项

| 选项 | 默认 | 说明 |
| --- | --- | --- |
| 等待截图完成 | 关 | 关闭：点一下动作立即结束，覆盖层已在屏幕上，可以慢慢框选。开启：动作等到你回车 / 保存 / 取消（最长 120 秒），期间「运行中」状态会保持 |
| 完成后气泡提示 | 开 | 关闭后静默执行 |

## 随包程序与数据位置

| 内容 | 位置 |
| --- | --- |
| 包内文件 | `actions/installed/<动作 ID>/<版本>/`（只读，受 `actions.lock` 校验） |
| 运行副本 | `actions/data/<动作 ID>/bundled/bin/sniplite.exe`（安装时由 Moni 复制） |
| sniplite 配置 | `actions/data/<动作 ID>/bundled/bin/sniplite.ini`（sniplite 自建/自改） |
| 截图保存目录 | 默认 `图片` 文件夹；在 sniplite 设置的「Capture」页可改 |

- 随包 ini 把 **6 个全局热键全部设为 `none`**，所以本动作不会与你的截图工具抢键；
  需要热键时在 sniplite 托盘「设置 → 快捷键」里自行开启（会写回上面那个 ini）；
- 截图后端默认 `gdi`：比 `dxgi` 稍慢，但不占显卡驱动内存（`dxgi` 常驻约 50 MB），
  适合集显笔记本；可在 sniplite 设置的「Capture」页切换；
- **动作升级会覆盖运行副本，包括这个 ini**，你自己改过的 sniplite 设置会被重置；
- 卸载动作会删除 `actions/data/<动作 ID>/`，sniplite 配置一并清理；
- 不写注册表、不需要管理员权限。

## 命令行速查（不装 Moni 也能用）

```powershell
sniplite.exe capture                       # 交互式截图
sniplite.exe capture --full --clip         # 整屏进剪贴板
sniplite.exe capture --rect 0,0,800,600 --out D:\shot.png
sniplite.exe pin                            # 钉住剪贴板内容
sniplite.exe status --json                  # 守护进程状态与上次截图耗时
sniplite.exe quit                           # 退出后台
sniplite.exe help                           # 官方帮助
```

退出码：`0` 成功 / `1` 失败（含「已在截图中」）/ `2` 用法错 / `3` 未运行 / `4` 什么都没取到 / `5` 热键失败。

## 权限

`process.spawn:sniplite`、`notify`。截图的复制与保存由 sniplite 自己完成，不经过 Moni 的剪贴板与 OCR 接口。

## 错误码

| 码 | 含义 |
| --- | --- |
| `A416_PROGRAM_UNAVAILABLE` | 随包 `sniplite.exe` 缺失或被改动，重装动作 |
| `A417_PROGRAM_LAUNCH_FAILED` | 启动 sniplite 失败 |
| `A501_TIMEOUT` | 等待截图超时 |
| `A502_CANCELLED` | 用户取消 / 空选区 |
| `A500_ACTION_FAILED` | 已在截图中、旧版 sniplite 不支持该调用、热键注册失败等 |

## 打包与上架

```bash
python tools/pack.py                                   # 产出 ../<id>-<version>.zip
# 签名私钥自动从 d:\work\Secrets\ci\moni.env 的 MONI_ACTION_SIGNING_KEY_B64 读取
node tools/moni_sign.mjs sign ../419bd5ecc42a10daf77e42da144cb9b6-1.0.0.zip
node tools/moni_sign.mjs verify ../419bd5ecc42a10daf77e42da144cb9b6-1.0.0.zip moni-action-public.pem
node --test tests/*.test.mjs                           # 清单与语言包一致性
```

含随包可执行文件的动作包**上架市场时必须同时上传 `.sig`**。

## 第三方组件

| 组件 | 版本 | 来源 | 许可 |
| --- | --- | --- | --- |
| sniplite | 1.5.1 (portable x64) | <https://github.com/MrTangLuyao/sniplite> | MIT |

## 许可

MIT（动作自身代码）；sniplite 版权归 MrTangLuyao 所有，按 MIT 随包再分发。
