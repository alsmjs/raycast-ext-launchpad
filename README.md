# Launchpad for Raycast

macOS 26 去掉了启动台，这个 Raycast 扩展把它补了回来：应用排成网格，可以建文件夹、调整顺序，也可以打字搜索。第一次打开时，会把系统旧启动台里的文件夹和顺序搬过来。

## 安装

需要 Raycast 2 和 Node.js 22.22.2 或更高版本（用 `node -v` 查看）。先打开 Raycast，再在终端运行：

```bash
git clone https://github.com/alsmjs/raycast-ext-launchpad.git
cd raycast-ext-launchpad
npm install
npm run dev
```

看到 `built extension successfully` 后按 `Ctrl+C` 退出，扩展会留在 Raycast 里。

### 更新

扩展不会自动更新。在 `raycast-ext-launchpad` 文件夹里运行下面这行，结束方法和安装时一样：

```bash
git pull && npm install && npm run dev
```

## 使用

在 Raycast 里输入 `launchpad` 打开。选中一个应用或文件夹，按 `⌘K` 可以看到它的所有操作。

- **搜索：** 直接打字，汉字、拼音、英文都行。文件夹里的和隐藏的应用也能搜到。
- **放进文件夹：** 先按 `⌘N` 新建文件夹，再选中应用，按 `⌘K` 选 Move to Folder。
- **一次移动多个：** 在搜索栏右边的菜单里切换到 Multi-Move，用回车勾选应用，再按 `⌘K` 选择移到哪里。一次只能勾选同一处的应用，要么是顶层，要么是同一个文件夹。
- **隐藏应用：** 按 `⌘K` 选 Hide App。恢复时只能用网格最下面的 Unhide All 全部恢复。

| 快捷键 | 作用 |
| --- | --- |
| `⌘N` | 新建文件夹；在 Multi-Move 里，把勾选的应用移到新文件夹 |
| `⌘R` | 重命名文件夹 |
| `⌃X` | 删除文件夹，里面的应用回到顶层 |
| `⌥⇧←` / `⌥⇧→` | 把应用或文件夹左移、右移一格 |
| `⌘⇧P` | 给应用开启或关闭代理注入 |
| `⌘⇧R` | 重新读取应用列表和图标 |
| `⌘↵` | 退出 Multi-Move |

## 代理注入

有些应用不认系统代理，比如 Discord 的更新程序，网络不通时会一直卡在启动画面。选中它按 `⌘⇧P`，以后从这里打开，它就会用上系统代理。开启后名字前面会有 🌐。

- 应用已经开着时不生效，要先退出，再从这里打开。改了代理端口也一样。
- 系统代理只设了 SOCKS 或自动配置（PAC）时，不会注入。

## 遇到问题

- **Raycast 升级后用不了：** 先按上面的方法更新扩展。
- **刚装的应用没出现：** 先在 Raycast 主搜索里搜一下。那里有，就回来按 `⌘⇧R`；那里也没有，要等 Raycast 自己发现它。
- **图标有点糊、名字没居中：** 第一次打开或更新后要重新画一遍图标和名字，等一两秒就好。

## 开发

[CLAUDE.md](./CLAUDE.md) 写了产品要求、实现方式和踩过的坑，[docs/BACKLOG.md](./docs/BACKLOG.md) 写了 Raycast 的限制和还没验证的部分。

[MIT 许可证](./LICENSE)
