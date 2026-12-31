# Query Pond（迷你 SQL 探索台）

Query Pond 是一个零依赖的浏览器 SQL 探索台。页面里内置手写的纯 JavaScript 词法分析、语法解析、查询规划与执行引擎，不调用 `eval` 或 `new Function`。你可以在本地示例库上写 `SELECT`，同时看到结果表和带行数的**查询执行计划图**。

这个小项目受到 Hacker News 讨论 [Show HN: Squirreling: a browser-native SQL engine](https://news.ycombinator.com/item?id=46435321) 的启发：把 SQL 引擎放进浏览器，让数据探索不必先搭一套后端数据库。Query Pond 走的是另一条实现路线，强调可读的执行阶段、中文教学场景和完全本地的 CSV / JSON 导入。

## 功能

- 浏览器内 SQL 引擎：`SELECT`（列、别名、算术表达式）、`FROM`、`INNER JOIN` / `LEFT JOIN`、`WHERE`（`=`、`!=`、`<`、`<=`、`>`、`>=`、`AND`、`OR`、`NOT`、`LIKE`、`IN`、`BETWEEN`、`IS NULL`）、`GROUP BY`、`HAVING`、聚合函数 `COUNT` / `SUM` / `AVG` / `MIN` / `MAX`、`ORDER BY`（`ASC` / `DESC`）、`LIMIT`、`DISTINCT`
- 结构化执行计划图：表扫描 Scan → 连接 Join → 过滤 Filter → 分组聚合 Aggregate → 排序 Sort → 截取 Limit，并显示每一阶段的行数
- 三套中文示例库：校园选课系统、电商订单库、影史票房榜
- 模式浏览器、一键示例查询、CSV / JSON 拖放导入（数据只留在浏览器）
- 语法错误以中文提示行号与列号
- 查询片段保存在 `localStorage`
- 结果可导出为 CSV 或 JSON
- 简体中文界面，兼顾桌面与触控操作

## 运行

需要 Node.js 18 或更高版本。本项目没有第三方依赖。

```bash
cd query-pond
npm start
```

默认地址：[http://127.0.0.1:8106](http://127.0.0.1:8106)

也可以指定端口：

```bash
PORT=8106 npm start
```

## 测试

```bash
cd query-pond
npm test
```

测试使用 Node.js 内置的 `node:test`，覆盖词法 / 语法分析、连接、WHERE 过滤、GROUP BY + 聚合 + HAVING、ORDER BY + LIMIT、执行计划阶段行数、CSV 解析，以及非法 SQL 的错误报告。

## 目录

- `index.html`：探索台页面
- `server.mjs`：静态文件服务，默认端口 8106
- `src/engine/`：词法分析、解析、规划、执行、CSV / JSON
- `src/data/samples.js`：示例数据库
- `src/ui/`：界面逻辑与样式
- `test/engine.test.mjs`：自动化测试
