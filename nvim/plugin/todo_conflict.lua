-- TODO.md and REVIEW.md are dashboards that agents write to. Neovim 0.13 shows their changes at once ('autoread' watches files),
-- but with unsaved edits it opens a prompt, and a key typed at that moment can answer "Load" and discard the edits.
-- Here the edits are kept without a prompt, and the new file is loaded once they are undone. :w still asks first.

local group = vim.api.nvim_create_augroup("user_todo_conflict", { clear = true })
local files = { "TODO.md", "REVIEW.md" }
local newer = {} -- buffers whose file has changes that aren't loaded

vim.api.nvim_create_autocmd("FileChangedShell", {
  group = group,
  pattern = files,
  callback = function(ev)
    if vim.v.fcs_reason ~= "conflict" then
      vim.v.fcs_choice = "ask"
      return
    end
    vim.v.fcs_choice = ""
    newer[ev.buf] = true
    vim.schedule(function()
      vim.notify(vim.fs.basename(ev.file) .. " changed on disk, your unsaved edits are kept. :e! drops them", vim.log.levels.WARN)
    end)
  end,
})

vim.api.nvim_create_autocmd({ "BufReadPost", "BufWritePost", "BufUnload" }, {
  group = group,
  pattern = files,
  callback = function(ev)
    newer[ev.buf] = nil
  end,
})

vim.api.nvim_create_autocmd("OptionSet", {
  group = group,
  pattern = "modified",
  callback = vim.schedule_wrap(function()
    for buf in pairs(newer) do -- the event doesn't tell the buffer
      if vim.api.nvim_buf_is_loaded(buf) and not vim.bo[buf].modified then
        newer[buf] = nil
        vim.api.nvim_buf_call(buf, function()
          local view = vim.fn.winsaveview()
          vim.cmd("silent edit")
          vim.fn.winrestview(view)
        end)
      end
    end
  end),
})
