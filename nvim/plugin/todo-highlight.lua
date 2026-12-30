-- Highlights TODO.md used as a dashboard of agents' tasks, with lines like
--   - [ ] T-5 ABC-974 text @nick - working, 5.space-2 (host/t2c)
-- Only a TODO.md next to tasks/T-*.md is touched. The file stays plain Markdown: these are extmarks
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
  -- waiting for an agent
  working = { hl = "DiagnosticOk" },
}

-- Status and what follows it: nothing, ", tab", " (terminal)" or both
local function split_status(line)
  local text, word, rest = line:match("^(.*) %- (%l+)(.-)%s*$")
  if text and STATUS[word] and (rest == "" or rest:find("^, %d+%.") or rest:find("^ %b()$")) then
    return #text, word
  end
end

local function draw_line(buf, row, line)
  local function mark(from, to, hl, spell)
    if to > from then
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
    return
  end
  pos = pos - 1
  if box:lower() == "x" then
    mark(pos - 4, #line, CLOSED, false)
    return
  end

  local id_end = line:match("^T%-%d+()%f[%s%z]", pos + 1)
  if id_end then
    mark(pos, id_end - 1, ID, false)
    pos = id_end - 1
    local from, to = line:match("^ ()%u[%u%d]*%-%d+()%f[%s%z]", pos + 1)
    if from then
      mark(from - 1, to - 1, ISSUE, false)
      pos = to - 1
    end
  end

  local text_end, word = split_status(line)
  if word then
    local status = STATUS[word]
    local from = text_end + 3
    if status.text then
      mark(pos, text_end, status.text)
    end
    mark(text_end, from, ADDRESS)
    mark(from, from + #word, status.hl)
    mark(from + #word, #line, ADDRESS, false)
  end

  for from, to in line:sub(1, text_end or #line):gmatch("%f[%S]()@[%w_-]+()") do
    mark(from - 1, to - 1, NICK, false)
  end
end

local function draw(buf)
  vim.api.nvim_buf_clear_namespace(buf, ns, 0, -1)
  for i, line in ipairs(vim.api.nvim_buf_get_lines(buf, 0, -1, false)) do
    draw_line(buf, i - 1, line)
  end
end

local function is_dashboard(buf)
  local path = vim.api.nvim_buf_get_name(buf)
  if vim.fs.basename(path) ~= "TODO.md" then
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
