-- sniplite 截图动作入口。
-- 激活方式刻意不用全局热键：sniplite.exe 是控制台前端，靠 WM_COPYDATA 把命令转发给
-- 会话内的守护进程（没在跑就自动拉起），因此不受「F1 被别的截图工具抢注」「被全屏程序
-- 吞掉」「守护没启动」这三类失效影响，还能拿到确定的退出码。
--
-- 单实例语义
-- sniplite 是「会话级单实例」：守护进程用窗口类 sniplite.daemon + 互斥体
-- Local\sniplite.daemon 判定，CLI 只把命令用 WM_COPYDATA 转发过去。所以只要托盘里
-- 已经有一个 sniplite（不管它是从哪个副本启动的、是不是随包这一份），本动作的
-- capture 都会直接进入截图，绝不会起第二个托盘。反过来，本动作也永远不执行 start
-- （无参启动会自己变成守护进程），只在没有任何守护时由 sniplite 自己 spawn 一个，
-- 之后的调用一律复用。
--
-- 注意：交互式 capture 不接受 --out/--clip/--pin（sniplite 只允许它们与 --full/--rect
-- 同用），输出方式由用户在覆盖层里按 Enter / Ctrl+S / Ctrl+T 决定，动作不干预。

local EXIT_OK = 0
local EXIT_FAIL = 1
local EXIT_USAGE = 2
local EXIT_NOT_RUNNING = 3
local EXIT_NOTHING = 4
local EXIT_HOTKEY = 5

local WAIT_CAPTURE_MS = 120000
local WAIT_MENU_MS = 30000

-- 右键菜单：id 与 action.json 的 menus[].id 一一对应，点击后仍是跑 run，
-- 靠 ctx.trigger == "menu" 与 ctx.params.menu 分流。
local MENUS = {
  full = { args = { "capture", "--full", "--clip" }, wait = true, done_key = "done.full" },
  pin = { args = { "pin" }, wait = true, done_key = "done.pin" },
  settings = { args = { "settings" }, wait = false, done_key = "done.settings" },
  quit = { args = { "quit" }, wait = true, done_key = "done.quit" },
}

local function fail(code, message_key, hint_key)
  error({
    code = code,
    message = ctx.t(message_key),
    hint = hint_key and ctx.t(hint_key) or nil,
  }, 0)
end

-- 宿主把 JSON null 映射成 light userdata 哨兵，`info.path == nil` 永远不成立，
-- 判随包程序是否可用一律用 type。
local function program_ok()
  local ok, info = pcall(ctx.process.inspect, "sniplite")
  return ok and type(info) == "table" and type(info.path) == "string"
end

local function menu_id()
  if ctx.trigger ~= "menu" or type(ctx.params) ~= "table" then
    return nil
  end
  local id = ctx.params.menu
  if type(id) == "string" and MENUS[id] ~= nil then
    return id
  end
  return nil
end

-- 退出码 → 结构化错误。2 说明会话里已经有一个不认 capture 子命令的旧版 sniplite 在跑
-- （单实例是会话级的），要提示用户先从托盘退出它，而不是让动作看起来"没反应"。
local function failure(code)
  if code == EXIT_NOTHING then
    return { code = "A502_CANCELLED", message = ctx.t("error.cancelled") }
  end
  if code == EXIT_USAGE then
    return {
      code = "A500_ACTION_FAILED",
      message = ctx.t("error.old_version"),
      hint = ctx.t("hint.old_version"),
    }
  end
  if code == EXIT_HOTKEY then
    return { code = "A500_ACTION_FAILED", message = ctx.t("error.hotkey") }
  end
  if code == EXIT_FAIL then
    return {
      code = "A500_ACTION_FAILED",
      message = ctx.t("error.busy"),
      hint = ctx.t("hint.busy"),
    }
  end
  return { code = "A500_ACTION_FAILED", message = ctx.t("error.capture_failed") }
end

-- 返回退出码；wait=false 时宿主不等待，直接当成功（覆盖层已在后台弹出）。
local function call(args, wait, timeout_ms)
  local ok, out = pcall(ctx.process.run, "sniplite", args, {
    wait = wait and true or false,
    timeout_ms = timeout_ms or WAIT_MENU_MS,
  })
  if not ok then
    if type(out) == "table" and type(out.code) == "string" then
      error(out, 0)
    end
    fail("A417_PROGRAM_LAUNCH_FAILED", "error.launch_failed", "hint.program_missing")
  end
  if not wait or type(out) ~= "table" then
    return EXIT_OK
  end
  return tonumber(out.code) or EXIT_OK
end

local function notify(key)
  if ctx.options.notify_done == false then
    return
  end
  pcall(ctx.notify, ctx.t(key))
end

local function run_menu(id)
  local spec = MENUS[id]
  local code = call(spec.args, spec.wait, WAIT_MENU_MS)
  -- quit 返回 3 表示后台本来就没在跑，属于幂等成功，不该报错。
  if id == "quit" and code == EXIT_NOT_RUNNING then
    notify(spec.done_key)
    return { ok = true, action = id, code = code, running = false }
  end
  if spec.wait and code ~= EXIT_OK then
    error(failure(code), 0)
  end
  notify(spec.done_key)
  return { ok = true, action = id, code = code }
end

function run(_ctx)
  if not program_ok() then
    fail("A416_PROGRAM_UNAVAILABLE", "error.program_missing", "hint.program_missing")
  end

  local menu = menu_id()
  if menu ~= nil then
    return run_menu(menu)
  end

  local wait = ctx.options.wait_done == true
  local code = call({ "capture" }, wait, WAIT_CAPTURE_MS)
  if wait and code ~= EXIT_OK then
    error(failure(code), 0)
  end
  notify("done.capture")
  return { ok = true, action = "capture", waited = wait, code = code }
end
