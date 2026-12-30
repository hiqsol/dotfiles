-- Highlights TODO.md, REVIEW.md made from it and Backlog.md, used as dashboards of agents' tasks, with lines like
--   - [ ] T-5       ABC-974 text @nick    working   5.space-2   host/t2c
-- where the state may have a reason, "waiting @nick" or "blocked stopped", or,
-- in the older format,
--   - [ ] T-5 ABC-974 text @nick - working, 5.space-2 (host/t2c)
-- In Backlog.md a task has no checkbox or state, and its description is indented under it:
--   - T-5 ABC-974 text @nick
--     description
-- REVIEW.md lists what couldn't be closed in the same way:
--   - T-5 ABC-974 text: reason (12:34)
-- Only those next to tasks/T-*.md are touched. The files stay plain Markdown: these are extmarks
-- over treesitter, linked to standard groups, so they follow the theme.
local ns = vim.api.nvim_create_namespace("todo_highlight")

-- Themes color @markup.strong, and this must keep the color of what it is combined with
local bold = "TodoTaskBold"
local function set_bold()
  vim.api.nvim_set_hl(0, bold, { bold = true })
end

local ID, ISSUE, NICK, ADDRESS, CLOSED = "Function", "Constant", "Special", "Comment", "Comment"
local STATUS = {
  -- waiting for me: the text is bold too
  blocked = { hl = { "DiagnosticError", bold }, text = bold },
  review = { hl = { "DiagnosticWarn", bold }, text = bold },
  draft = { hl = { "DiagnosticInfo", bold }, text = bold },
  -- its agent only stopped: also for me, but no question is open
  ["blocked stopped"] = { hl = "DiagnosticError" },
  -- waiting for an agent
  working = { hl = "DiagnosticOk" },
  -- waiting for someone or something else, named after it
  waiting = { hl = "DiagnosticHint" },
}

-- What may follow the status in columns: nothing, tab, terminal or both
local function is_address(rest)
  local first, second = rest:match("^%s%s+(%S+)%s*(.-)%s*$")
  if not first then
    return rest:find("^%s*$") ~= nil
  end
  if first:find("^%d+%.") then
    return second == "" or (second:find("^%S+/%S+$") ~= nil and rest:find("%S%s%s+%S") ~= nil)
  end
  return second == "" and first:find("^%S+/%S+$") ~= nil
end

-- Length of what belongs to the status after its word, up to two spaces or the end
local function reason_length(word, rest)
  if word == "blocked" then
    return rest:find("^ stopped%f[%s%z]") and #" stopped" or 0
  end
  local length = 0
  while word == "waiting" do
    local to = rest:match("^ %S+()", length + 1)
    if not to then
      break
    end
    length = to - 1
  end
  return length
end

-- 0-based end of the text, start of the status, the status itself and the length of its reason
local function split_status(line, pos)
  -- older format: " - status", then nothing, ", tab", " (terminal)" or both
  local text, word, rest = line:match("^(.*) %- (%l+)(.-)%s*$")
  if text and STATUS[word] and (rest == "" or rest:find("^, %d+%.") or rest:find("^ %b()$")) then
    return #text, #text + 3, word, 0
  end
  -- columns, separated by two or more spaces; the text is never empty
  for text_end, from, found, to in line:gmatch("()%s%s+()(%l+)()%f[%s%z]") do
    local reason = reason_length(found, line:sub(to))
    if text_end - 1 > pos and STATUS[found] and is_address(line:sub(to + reason)) then
      return text_end - 1, from - 1, found, reason
    end
  end
end

-- plain: how a task without a checkbox is drawn in this file, nil if it has none
local function draw_line(buf, row, line, plain)
  local function mark(from, to, hl, spell)
    if hl and to > from then
      vim.api.nvim_buf_set_extmark(buf, ns, row, from, {
        end_col = to,
        hl_group = hl,
        priority = 200, -- treesitter has 100, semantic tokens 125
        spell = spell,
      })
    end
  end

  -- all positions are 0-based bytes, ends are exclusive
  local box, pos = line:match("^%s*[-*+] %[(.)%] ()")
  if not box then
    pos = plain and line:match("^[-*+] ()T%-%d+%f[%s%z]")
    if not pos then
      return
    end
  end
  pos = pos - 1
  if box and box:lower() == "x" then
    mark(pos - 4, #line, CLOSED, false)
    return
  end

  local id_end = line:match("^T%-%d+()%f[%s%z]", pos + 1)
  if id_end then
    mark(pos, id_end - 1, ID, false)
    pos = id_end - 1
    local from, to = line:match("^%s+()%u[%u%d]*%-%d+()%f[%s%z]", pos + 1)
    if from then
      mark(from - 1, to - 1, ISSUE, false)
      pos = to - 1
    end
  end

  local text_end, from, word, reason
  if box then
    text_end, from, word, reason = split_status(line, pos)
  else
    mark(pos, #line, plain.text)
    local time = line:match("()%(%d+:%d+%)%s*$")
    if plain.time and time then
      mark(time - 1, #line, ADDRESS, false)
    end
  end
  if word then
    local to = from + #word + reason
    local status = STATUS[line:sub(from + 1, to)] or STATUS[word]
    if status.text then
      mark(pos, text_end, status.text)
    end
    mark(text_end, from, ADDRESS)
    mark(from, to, status.hl)
    mark(to, #line, ADDRESS, false)
  end

  for from, to in line:sub(1, text_end or #line):gmatch("%f[%S]()@[%w_-]+()") do
    mark(from - 1, to - 1, NICK, false)
  end
end

-- The files, and how each draws a task without a checkbox
local FILES = {
  ["TODO.md"] = {},
  ["REVIEW.md"] = { plain = { time = true } },
  ["Backlog.md"] = { plain = { text = bold } }, -- stands out from the description
}

local function draw(buf)
  local file = FILES[vim.fs.basename(vim.api.nvim_buf_get_name(buf))] or {}
  vim.api.nvim_buf_clear_namespace(buf, ns, 0, -1)
  for i, line in ipairs(vim.api.nvim_buf_get_lines(buf, 0, -1, false)) do
    draw_line(buf, i - 1, line, file.plain)
  end
end

local function is_dashboard(buf)
  local path = vim.api.nvim_buf_get_name(buf)
  if not FILES[vim.fs.basename(path)] then
    return false
  end
  local tasks = vim.fs.joinpath(vim.fs.dirname(path), "tasks")
  for name in vim.fs.dir(tasks, { depth = 2 }) do -- closed ones are in tasks/done
    if vim.fs.basename(name):find("^T%-%d+%.md$") then
      return true
    end
  end
  return false
end

-- render-markdown hides marks such as backticks and link addresses, and adds icons: that shifts the columns.
-- It takes settings for one buffer only before it first sees it, so this runs before the file is read.
local function keep_columns(buf)
  if not is_dashboard(buf) then
    return
  end
  local ok, api = pcall(require, "render-markdown.api")
  if ok then
    pcall(api.render, {
      buf = buf,
      config = { win_options = { conceallevel = { rendered = 0 } }, link = { enabled = false } },
    })
  end
end

local pending, attached = {}, {}

-- Redraws once after a batch of changes, whoever makes them: typing, undo, reload or another plugin
local function schedule(buf)
  if pending[buf] then
    return
  end
  pending[buf] = true
  vim.schedule(function()
    pending[buf] = nil
    if vim.api.nvim_buf_is_loaded(buf) then
      draw(buf)
    end
  end)
end

local group = vim.api.nvim_create_augroup("user_todo_highlight", { clear = true })
set_bold()
vim.api.nvim_create_autocmd("ColorScheme", { group = group, callback = set_bold })
vim.api.nvim_create_autocmd("BufReadPre", {
  group = group,
  pattern = vim.tbl_keys(FILES),
  callback = function(ev)
    keep_columns(ev.buf)
  end,
})
vim.api.nvim_create_autocmd("FileType", {
  group = group,
  pattern = "markdown",
  callback = function(ev)
    if not is_dashboard(ev.buf) then
      return
    end
    draw(ev.buf)
    if attached[ev.buf] then
      return
    end
    attached[ev.buf] = vim.api.nvim_buf_attach(ev.buf, false, {
      on_lines = function(_, buf)
        schedule(buf)
      end,
      on_reload = function(_, buf)
        schedule(buf)
      end,
      on_detach = function(_, buf)
        attached[buf] = nil
      end,
    })
  end,
})
