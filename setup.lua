-- 动作设置页的「检查 sniplite」入口（manifest.setup）。
-- 只确认随包程序可用：宿主要在安装时把 bin/sniplite.exe 复制到动作数据目录并做摘要校验，
-- 副本缺失或被改动时 inspect 解析不出路径，这里报 A416 让用户重装动作即可。
-- 不做预热：预热会在导入动作后凭空多出一个托盘图标，首次截图时命令行自己会拉起守护进程。

function setup(_ctx)
  local ok, info = pcall(ctx.process.inspect, "sniplite")
  -- JSON null 在 Lua 里是 light userdata 哨兵，只能用 type 判定「没有路径」。
  if not ok or type(info) ~= "table" or type(info.path) ~= "string" then
    return {
      ok = false,
      code = "A416_PROGRAM_UNAVAILABLE",
      message = ctx.t("error.program_missing"),
      hint = ctx.t("hint.program_missing"),
    }
  end
  return { ok = true, path = info.path, running = info.running == true }
end
