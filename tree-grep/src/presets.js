export const PRESETS = [
  {
    id: "frontend",
    title: "前端项目目录树",
    hint: "目录、源码与静态资源，含一条符号链接",
    query: '//*[type="file" && size>100]::path',
    rootName: "atelier",
    data: {
      name: "atelier",
      type: "dir",
      children: [
        {
          name: "src",
          type: "dir",
          children: [
            { name: "main.js", type: "file", size: 2480, ext: "js" },
            { name: "query.js", type: "file", size: 5120, ext: "js" },
            {
              name: "ui",
              type: "dir",
              children: [
                { name: "tree-view.js", type: "file", size: 3360, ext: "js" },
                { name: "graph-view.js", type: "file", size: 4012, ext: "js" },
                { name: "theme.css", type: "file", size: 1880, ext: "css" },
              ],
            },
            {
              name: "assets",
              type: "dir",
              children: [
                { name: "logo.svg", type: "file", size: 860, ext: "svg" },
                { name: "readme.txt", type: "file", size: 96, ext: "txt" },
              ],
            },
          ],
        },
        {
          name: "docs",
          type: "dir",
          children: [
            { name: "guide.md", type: "file", size: 1540, ext: "md" },
            { name: "syntax.md", type: "file", size: 2210, ext: "md" },
          ],
        },
        { name: "package.json", type: "file", size: 312, ext: "json" },
        {
          name: "latest-docs",
          type: "link",
          symlink: "/atelier/docs",
          children: [],
        },
      ],
    },
  },
  {
    id: "org",
    title: "公司组织架构图",
    hint: "部门与成员，可用 ->manager 沿汇报线行走",
    query: '//*[type="成员" && dept="研发"]::name',
    rootName: "青岚科技",
    data: {
      name: "青岚科技",
      type: "org",
      children: [
        {
          name: "董事会",
          type: "dept",
          children: [
            { name: "沈予安", type: "成员", role: "董事长", dept: "治理", id: "e1" },
          ],
        },
        {
          name: "研发中心",
          type: "dept",
          children: [
            {
              name: "平台组",
              type: "dept",
              children: [
                { name: "林秋白", type: "成员", role: "主管", dept: "研发", id: "e2", managerId: "e1" },
                { name: "周南星", type: "成员", role: "工程师", dept: "研发", id: "e3", managerId: "e2" },
                { name: "韩池", type: "成员", role: "工程师", dept: "研发", id: "e4", managerId: "e2" },
              ],
            },
            {
              name: "体验组",
              type: "dept",
              children: [
                { name: "顾清和", type: "成员", role: "设计师", dept: "研发", id: "e5", managerId: "e2" },
                { name: "裴晚", type: "成员", role: "工程师", dept: "研发", id: "e6", managerId: "e5" },
              ],
            },
          ],
        },
        {
          name: "市场部",
          type: "dept",
          children: [
            { name: "宋遥", type: "成员", role: "经理", dept: "市场", id: "e7", managerId: "e1" },
            { name: "叶知秋", type: "成员", role: "专员", dept: "市场", id: "e8", managerId: "e7" },
          ],
        },
      ],
    },
  },
  {
    id: "config",
    title: "嵌套 JSON 配置文件",
    hint: "服务端口、特性开关与 $ref 引用",
    query: "/services/*[port>6000]::name",
    rootName: "config",
    data: {
      app: "harbor",
      env: "staging",
      services: {
        web: { name: "web", port: 8080, public: true },
        api: { name: "api", port: 6400, public: true },
        metrics: { name: "metrics", port: 9100, public: false },
        worker: { name: "worker", port: 0, public: false },
      },
      flags: {
        treeTrace: true,
        exportJson: true,
        legacyEval: false,
      },
      schemas: {
        Service: {
          type: "object",
          required: ["name", "port"],
        },
      },
      activeSchema: {
        $ref: "#/config/schemas/Service",
      },
    },
  },
  {
    id: "dom",
    title: "网页 DOM 结构树",
    hint: "标题、表单与标签，含 label 指向 input 的交叉边",
    query: '//*[tag="button" || tag="a"]::id',
    rootName: "document",
    data: {
      name: "document",
      type: "document",
      children: [
        {
          name: "html",
          tag: "html",
          children: [
            {
              name: "head",
              tag: "head",
              children: [{ name: "title", tag: "title", text: "林间手册", children: [] }],
            },
            {
              name: "body",
              tag: "body",
              children: [
                {
                  name: "header",
                  tag: "header",
                  id: "top",
                  children: [
                    { name: "h1", tag: "h1", text: "林间手册", children: [] },
                    {
                      name: "nav",
                      tag: "nav",
                      children: [
                        { name: "a", tag: "a", id: "nav-guide", href: "#guide", children: [] },
                        { name: "a", tag: "a", id: "nav-about", href: "#about", children: [] },
                      ],
                    },
                  ],
                },
                {
                  name: "main",
                  tag: "main",
                  id: "guide",
                  children: [
                    {
                      name: "form",
                      tag: "form",
                      id: "search-form",
                      children: [
                        { name: "label", tag: "label", for: "q", text: "检索", children: [] },
                        { name: "input", tag: "input", id: "q", type: "search", children: [] },
                        { name: "button", tag: "button", id: "go", text: "查询", children: [] },
                      ],
                    },
                    {
                      name: "article",
                      tag: "article",
                      id: "about",
                      children: [
                        { name: "h2", tag: "h2", text: "如何阅读一棵树", children: [] },
                        { name: "p", tag: "p", text: "先看主干，再看旁枝。", children: [] },
                      ],
                    },
                  ],
                },
              ],
            },
          ],
        },
      ],
    },
  },
];

export const CHEATSHEET = [
  { syntax: "/src/*", insert: "/src/*", label: "子节点", detail: "只走一层直接孩子" },
  { syntax: "//guide.md", insert: "//guide.md", label: "后代", detail: "任意深度查找同名节点" },
  { syntax: "//*", insert: "//*", label: "通配", detail: "匹配全部后代节点" },
  { syntax: "//~.*\\.js", insert: "//~.*\\.js", label: "正则段", detail: "用正则匹配节点名" },
  {
    syntax: '[type="file" && size>100]',
    insert: '//*[type="file" && size>100]',
    label: "谓词",
    detail: "按属性过滤，支持 && || 比较",
  },
  { syntax: "/{1,3}", insert: "/src/{1,3}", label: "量词", detail: "把上一段重复 1 到 3 次" },
  { syntax: "::size", insert: '//*[type="file"]::size', label: "投影", detail: "取出匹配节点的属性值" },
  { syntax: "->manager", insert: "//周南星->manager::name", label: "交叉边", detail: "沿树状图的非树边跳转" },
];
