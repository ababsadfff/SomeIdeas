import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  jsonToTree,
  parseQuery,
  executeQuery,
  runQuery,
  QueryError,
} from "../src/engine/index.js";
import { PRESETS } from "../src/presets.js";

function sampleTree() {
  return jsonToTree(
    {
      name: "atelier",
      type: "dir",
      children: [
        {
          name: "src",
          type: "dir",
          children: [
            { name: "main.js", type: "file", size: 2480 },
            { name: "query.js", type: "file", size: 5120 },
            {
              name: "ui",
              type: "dir",
              children: [
                { name: "tree-view.js", type: "file", size: 3360 },
                { name: "theme.css", type: "file", size: 1880 },
              ],
            },
          ],
        },
        {
          name: "docs",
          type: "dir",
          children: [
            { name: "guide.md", type: "file", size: 1540 },
            { name: "syntax.md", type: "file", size: 80 },
          ],
        },
        { name: "package.json", type: "file", size: 312 },
      ],
    },
    { rootName: "atelier" }
  );
}

describe("JSON 转树", () => {
  it("把显式目录树转成带路径的节点", () => {
    const tree = sampleTree();
    assert.equal(tree.root.name, "atelier");
    assert.equal(tree.root.path, "/atelier");
    const main = tree.byPath.get("/atelier/src/main.js");
    assert.ok(main);
    assert.equal(main.attrs.type, "file");
    assert.equal(main.attrs.size, 2480);
    assert.equal(main.parent.name, "src");
  });

  it("把普通嵌套 JSON 转成键名树，并把原始字段写入属性", () => {
    const tree = jsonToTree(
      {
        services: {
          api: { name: "api", port: 6400 },
        },
        list: ["alpha", "beta"],
      },
      { rootName: "config" }
    );
    assert.equal(tree.root.name, "config");
    const api = tree.byPath.get("/config/services/api");
    assert.ok(api);
    assert.equal(api.attrs.port, 6400);
    assert.equal(api.attrs.name, "api");
    assert.ok(tree.byPath.get("/config/list/[0]") || tree.nodes.some((node) => node.name === "[0]" || node.value === "alpha"));
    const first = tree.nodes.find((node) => node.value === "alpha");
    assert.ok(first);
  });

  it("解析 $ref 与 manager 交叉链接", () => {
    const config = jsonToTree(PRESETS.find((item) => item.id === "config").data, { rootName: "config" });
    const refNode = config.nodes.find((node) => node.links.some((link) => link.rel === "$ref"));
    assert.ok(refNode);
    assert.equal(refNode.links[0].targetPath, "/config/schemas/Service");

    const org = jsonToTree(PRESETS.find((item) => item.id === "org").data);
    const worker = org.nodes.find((node) => node.name === "周南星");
    assert.ok(worker);
    assert.equal(worker.links[0].rel, "manager");
    assert.equal(worker.links[0].targetName, "林秋白");
  });
});

describe("子节点 / 后代 / 通配", () => {
  it("用 / 只匹配直接子节点", () => {
    const tree = sampleTree();
    const result = executeQuery(tree, "/src");
    assert.equal(result.matchCount, 1);
    assert.equal(result.matches[0].path, "/atelier/src");
  });

  it("根下的 /src/main.js 不会误中更深层同名文件", () => {
    const tree = sampleTree();
    const shallow = executeQuery(tree, "/src/main.js");
    assert.deepEqual(
      shallow.matches.map((item) => item.path),
      ["/atelier/src/main.js"]
    );
    const miss = executeQuery(tree, "/main.js");
    assert.equal(miss.matchCount, 0);
  });

  it("用 // 递归匹配任意深度后代", () => {
    const tree = sampleTree();
    const result = executeQuery(tree, "//theme.css");
    assert.equal(result.matchCount, 1);
    assert.equal(result.matches[0].path, "/atelier/src/ui/theme.css");
  });

  it("通配 * 匹配一层全部子节点", () => {
    const tree = sampleTree();
    const result = executeQuery(tree, "/src/*");
    assert.deepEqual(
      result.matches.map((item) => item.name).sort(),
      ["main.js", "query.js", "ui"]
    );
  });

  it("// * 覆盖全部后代", () => {
    const tree = sampleTree();
    const result = executeQuery(tree, "//*");
    assert.equal(result.matchCount, tree.nodes.length - 1);
  });
});

describe("正则段、谓词、量词与投影", () => {
  it("正则段 ~pattern 按节点名过滤", () => {
    const tree = sampleTree();
    const result = executeQuery(tree, "//~.*\\.js$");
    assert.deepEqual(
      result.matches.map((item) => item.name).sort(),
      ["main.js", "query.js", "tree-view.js"]
    );
  });

  it("省略通配时也可直接写谓词片段", () => {
    const tree = sampleTree();
    const result = executeQuery(tree, '/src/[type="file"]');
    assert.deepEqual(
      result.matches.map((item) => item.name).sort(),
      ["main.js", "query.js"]
    );
  });

  it("属性谓词支持比较与逻辑与", () => {
    const tree = sampleTree();
    const result = executeQuery(tree, '//*[type="file" && size>100]');
    const names = result.matches.map((item) => item.name).sort();
    assert.deepEqual(names, ["guide.md", "main.js", "package.json", "query.js", "theme.css", "tree-view.js"]);
    assert.ok(!names.includes("syntax.md"));
  });

  it("谓词支持 || 与括号", () => {
    const tree = sampleTree();
    const result = executeQuery(tree, '//*[(type="file" && size<100) || name="docs"]');
    const names = result.matches.map((item) => item.name).sort();
    assert.deepEqual(names, ["docs", "syntax.md"]);
  });

  it("量词 /{1,3} 收集 1 到 3 层后代", () => {
    const tree = sampleTree();
    const result = executeQuery(tree, "/{1,3}");
    const depths = new Set(result.matches.map((item) => item.node.depth));
    assert.deepEqual([...depths].sort(), [1, 2, 3]);
    assert.ok(result.matches.every((item) => item.node.depth >= 1 && item.node.depth <= 3));
    const onlyTwo = executeQuery(tree, "/src/{2}");
    assert.ok(onlyTwo.matches.every((item) => item.path.startsWith("/atelier/src/")));
    assert.ok(onlyTwo.matches.some((item) => item.name === "theme.css"));
    assert.ok(!onlyTwo.matches.some((item) => item.name === "ui"));
  });

  it("投影 ::prop 返回属性值", () => {
    const tree = sampleTree();
    const result = executeQuery(tree, '/src/*[type="file"]::size');
    const projected = Object.fromEntries(result.matches.map((item) => [item.name, item.projected]));
    assert.equal(projected["main.js"], 2480);
    assert.equal(projected["query.js"], 5120);
  });

  it("交叉边 ->manager 可沿汇报线行走", () => {
    const org = jsonToTree(PRESETS.find((item) => item.id === "org").data);
    const result = executeQuery(org, "//周南星->manager::name");
    assert.equal(result.matchCount, 1);
    assert.equal(result.matches[0].projected, "林秋白");
  });
});

describe("非法查询报错", () => {
  it("空查询、残缺路径、未闭合括号与坏正则都会失败", () => {
    const tree = sampleTree();
    const cases = ["", "   ", "/src/", "/src/*[type=", "/src/{1,", "//~(", "/src/*::\""];
    for (const query of cases) {
      const result = runQuery(tree, query);
      assert.equal(result.ok, false, `应当拒绝: ${query}`);
      assert.equal(typeof result.error, "string");
      assert.ok(result.error.length > 0);
    }
  });

  it("parseQuery 对非法输入抛出 QueryError", () => {
    assert.throws(() => parseQuery("/src/*[size>]"), QueryError);
    assert.throws(() => parseQuery("//~"), QueryError);
  });
});

describe("匹配追踪一致性", () => {
  it("每一步的 before/after 首尾相接，且最终 after 等于命中数", () => {
    const tree = sampleTree();
    const result = executeQuery(tree, '/src/*[type="file" && size>1000]::name');
    assert.ok(result.trace.length >= 3);
    assert.equal(result.trace[0].after, 1);
    for (let i = 1; i < result.trace.length; i += 1) {
      assert.equal(result.trace[i].before, result.trace[i - 1].after);
      assert.equal(result.trace[i].after, result.trace[i].matchedIds.length);
      for (const path of result.trace[i].survivors) {
        assert.ok(tree.byPath.has(path), `追踪路径应存在: ${path}`);
      }
    }
    const last = result.trace[result.trace.length - 1];
    assert.equal(last.after, result.matchCount);
    assert.deepEqual(
      result.matches.map((item) => item.id).sort(),
      [...last.matchedIds].sort()
    );
  });

  it("量词步骤同样保持追踪闭合", () => {
    const tree = sampleTree();
    const result = executeQuery(tree, "/src/{1,2}");
    const last = result.trace[result.trace.length - 1];
    assert.equal(last.after, result.matchCount);
    assert.equal(result.trace[1].before, 1);
    assert.equal(result.trace[2].before, result.trace[1].after);
  });
});

describe("内置预设可查询", () => {
  it("四份中文预设都能完成默认查询", () => {
    for (const preset of PRESETS) {
      const tree = jsonToTree(preset.data, { rootName: preset.rootName });
      const result = runQuery(tree, preset.query);
      assert.equal(result.ok, true, `${preset.title} 查询失败: ${result.error}`);
      assert.ok(result.matchCount > 0, `${preset.title} 应当至少命中一项`);
    }
  });
});
