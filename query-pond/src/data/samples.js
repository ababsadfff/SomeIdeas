export const SAMPLE_DATABASES = {
  campus: {
    id: "campus",
    name: "校园选课系统",
    blurb: "学生、课程与选课成绩，适合练习连接、过滤与分组。",
    tables: {
      students: {
        columns: ["id", "name", "gender", "grade", "major", "city"],
        rows: [
          { id: 1, name: "林晓", gender: "女", grade: 2, major: "计算机", city: "杭州" },
          { id: 2, name: "周衡", gender: "男", grade: 3, major: "计算机", city: "南京" },
          { id: 3, name: "陈可", gender: "女", grade: 1, major: "数学", city: "上海" },
          { id: 4, name: "赵宁", gender: "男", grade: 2, major: "物理", city: "杭州" },
          { id: 5, name: "苏晚", gender: "女", grade: 4, major: "计算机", city: "苏州" },
          { id: 6, name: "韩池", gender: "男", grade: 1, major: "数学", city: "南京" },
          { id: 7, name: "叶青", gender: "女", grade: 3, major: "物理", city: "上海" },
          { id: 8, name: "顾言", gender: "男", grade: 2, major: "计算机", city: "杭州" },
        ],
      },
      courses: {
        columns: ["id", "title", "credits", "teacher", "dept"],
        rows: [
          { id: 101, title: "数据库系统", credits: 3, teacher: "沈老师", dept: "计算机" },
          { id: 102, title: "离散数学", credits: 4, teacher: "梁老师", dept: "数学" },
          { id: 103, title: "操作系统", credits: 3, teacher: "沈老师", dept: "计算机" },
          { id: 104, title: "量子力学", credits: 4, teacher: "裴老师", dept: "物理" },
          { id: 105, title: "数据结构", credits: 3, teacher: "沈老师", dept: "计算机" },
          { id: 106, title: "线性代数", credits: 3, teacher: "梁老师", dept: "数学" },
        ],
      },
      enrollments: {
        columns: ["student_id", "course_id", "score", "semester"],
        rows: [
          { student_id: 1, course_id: 101, score: 92, semester: "2025春" },
          { student_id: 1, course_id: 105, score: 88, semester: "2024秋" },
          { student_id: 2, course_id: 101, score: 76, semester: "2025春" },
          { student_id: 2, course_id: 103, score: 81, semester: "2025春" },
          { student_id: 3, course_id: 102, score: 95, semester: "2025春" },
          { student_id: 3, course_id: 106, score: 90, semester: "2024秋" },
          { student_id: 4, course_id: 104, score: 67, semester: "2025春" },
          { student_id: 5, course_id: 101, score: 84, semester: "2024秋" },
          { student_id: 5, course_id: 103, score: 91, semester: "2025春" },
          { student_id: 6, course_id: 102, score: 73, semester: "2025春" },
          { student_id: 7, course_id: 104, score: 88, semester: "2025春" },
          { student_id: 8, course_id: 105, score: 59, semester: "2024秋" },
          { student_id: 8, course_id: 101, score: 70, semester: "2025春" },
          { student_id: 4, course_id: 106, score: null, semester: "2025春" },
        ],
      },
    },
    examples: [
      {
        title: "列出全部学生",
        sql: "SELECT id, name, major, city\nFROM students\nORDER BY id;",
      },
      {
        title: "杭州的计算机学生",
        sql: "SELECT name, grade\nFROM students\nWHERE city = '杭州' AND major = '计算机'\nORDER BY grade;",
      },
      {
        title: "选课成绩连接查询",
        sql: "SELECT s.name, c.title, e.score\nFROM students AS s\nINNER JOIN enrollments AS e ON s.id = e.student_id\nINNER JOIN courses AS c ON c.id = e.course_id\nWHERE e.score >= 80\nORDER BY e.score DESC;",
      },
      {
        title: "尚未出分的选课",
        sql: "SELECT s.name, c.title, e.semester\nFROM enrollments AS e\nLEFT JOIN students AS s ON s.id = e.student_id\nLEFT JOIN courses AS c ON c.id = e.course_id\nWHERE e.score IS NULL;",
      },
      {
        title: "各专业平均成绩",
        sql: "SELECT s.major, COUNT(*) AS 选课人次, AVG(e.score) AS 平均分\nFROM students AS s\nINNER JOIN enrollments AS e ON s.id = e.student_id\nWHERE e.score IS NOT NULL\nGROUP BY s.major\nHAVING COUNT(*) >= 3\nORDER BY 平均分 DESC;",
      },
      {
        title: "课程名模糊匹配",
        sql: "SELECT title, teacher, credits\nFROM courses\nWHERE title LIKE '%数%' OR dept IN ('物理', '数学')\nORDER BY credits DESC, title;",
      },
    ],
  },
  shop: {
    id: "shop",
    name: "电商订单库",
    blurb: "顾客、商品与订单金额，适合练习聚合、区间与排序截取。",
    tables: {
      customers: {
        columns: ["id", "name", "city", "vip"],
        rows: [
          { id: 1, name: "江澄", city: "上海", vip: true },
          { id: 2, name: "邱禾", city: "成都", vip: false },
          { id: 3, name: "莫北", city: "北京", vip: true },
          { id: 4, name: "安然", city: "上海", vip: false },
          { id: 5, name: "宋瓷", city: "广州", vip: true },
          { id: 6, name: "陆遥", city: "成都", vip: false },
        ],
      },
      products: {
        columns: ["id", "name", "category", "price", "stock"],
        rows: [
          { id: 11, name: "青瓷茶杯", category: "家居", price: 68, stock: 40 },
          { id: 12, name: "竹节台灯", category: "家居", price: 129, stock: 18 },
          { id: 13, name: "手冲咖啡壶", category: "厨具", price: 159, stock: 22 },
          { id: 14, name: "亚麻桌布", category: "家居", price: 89, stock: 0 },
          { id: 15, name: "陶瓷滤杯", category: "厨具", price: 46, stock: 55 },
          { id: 16, name: "棉麻围裙", category: "厨具", price: 39, stock: 31 },
        ],
      },
      orders: {
        columns: ["id", "customer_id", "product_id", "qty", "amount", "order_date"],
        rows: [
          { id: 1001, customer_id: 1, product_id: 11, qty: 2, amount: 136, order_date: "2026-03-02" },
          { id: 1002, customer_id: 1, product_id: 13, qty: 1, amount: 159, order_date: "2026-03-08" },
          { id: 1003, customer_id: 2, product_id: 15, qty: 3, amount: 138, order_date: "2026-03-09" },
          { id: 1004, customer_id: 3, product_id: 12, qty: 1, amount: 129, order_date: "2026-03-11" },
          { id: 1005, customer_id: 3, product_id: 13, qty: 2, amount: 318, order_date: "2026-03-12" },
          { id: 1006, customer_id: 4, product_id: 16, qty: 1, amount: 39, order_date: "2026-03-15" },
          { id: 1007, customer_id: 5, product_id: 11, qty: 4, amount: 272, order_date: "2026-03-18" },
          { id: 1008, customer_id: 5, product_id: 12, qty: 1, amount: 129, order_date: "2026-03-18" },
          { id: 1009, customer_id: 6, product_id: 15, qty: 2, amount: 92, order_date: "2026-03-20" },
          { id: 1010, customer_id: 2, product_id: 16, qty: 2, amount: 78, order_date: "2026-03-21" },
          { id: 1011, customer_id: 4, product_id: 14, qty: 1, amount: 89, order_date: "2026-03-22" },
        ],
      },
    },
    examples: [
      {
        title: "在售且有库存的商品",
        sql: "SELECT name, category, price, stock\nFROM products\nWHERE stock > 0 AND price BETWEEN 40 AND 150\nORDER BY price;",
      },
      {
        title: "顾客订单明细",
        sql: "SELECT c.name, p.name AS product, o.qty, o.amount, o.order_date\nFROM orders AS o\nINNER JOIN customers AS c ON c.id = o.customer_id\nINNER JOIN products AS p ON p.id = o.product_id\nORDER BY o.order_date;",
      },
      {
        title: "各城市成交额",
        sql: "SELECT c.city, COUNT(*) AS 订单数, SUM(o.amount) AS 成交额\nFROM customers AS c\nINNER JOIN orders AS o ON o.customer_id = c.id\nGROUP BY c.city\nORDER BY 成交额 DESC;",
      },
      {
        title: "VIP 顾客消费排行",
        sql: "SELECT c.name, SUM(o.amount) AS 总消费\nFROM customers AS c\nLEFT JOIN orders AS o ON o.customer_id = c.id\nWHERE c.vip = TRUE\nGROUP BY c.name\nORDER BY 总消费 DESC\nLIMIT 3;",
      },
      {
        title: "商品销售额",
        sql: "SELECT p.category, p.name, SUM(o.qty) AS 销量, SUM(o.amount) AS 销售额\nFROM products AS p\nINNER JOIN orders AS o ON o.product_id = p.id\nGROUP BY p.category, p.name\nHAVING SUM(o.amount) >= 100\nORDER BY 销售额 DESC;",
      },
    ],
  },
  cinema: {
    id: "cinema",
    name: "影史票房榜",
    blurb: "导演与影片票房，适合练习 DISTINCT、排序与多条件过滤。",
    tables: {
      directors: {
        columns: ["id", "name", "country", "birth_year"],
        rows: [
          { id: 1, name: "李安", country: "中国", birth_year: 1954 },
          { id: 2, name: "王家卫", country: "中国", birth_year: 1958 },
          { id: 3, name: "宫崎骏", country: "日本", birth_year: 1941 },
          { id: 4, name: "奉俊昊", country: "韩国", birth_year: 1969 },
          { id: 5, name: "诺兰", country: "英国", birth_year: 1970 },
          { id: 6, name: "侯麦", country: "法国", birth_year: 1920 },
          { id: 7, name: "毕赣", country: "中国", birth_year: 1989 },
        ],
      },
      movies: {
        columns: ["id", "title", "year", "director_id", "genre", "box_office", "rating"],
        rows: [
          { id: 1, title: "卧虎藏龙", year: 2000, director_id: 1, genre: "武侠", box_office: 2.13, rating: 8.0 },
          { id: 2, title: "少年派的奇幻漂流", year: 2012, director_id: 1, genre: "冒险", box_office: 6.09, rating: 8.1 },
          { id: 3, title: "花样年华", year: 2000, director_id: 2, genre: "剧情", box_office: 0.13, rating: 8.6 },
          { id: 4, title: "重庆森林", year: 1994, director_id: 2, genre: "剧情", box_office: 0.02, rating: 8.5 },
          { id: 5, title: "千与千寻", year: 2001, director_id: 3, genre: "动画", box_office: 3.96, rating: 9.3 },
          { id: 6, title: "哈尔的移动城堡", year: 2004, director_id: 3, genre: "动画", box_office: 2.36, rating: 8.7 },
          { id: 7, title: "寄生虫", year: 2019, director_id: 4, genre: "剧情", box_office: 2.58, rating: 8.7 },
          { id: 8, title: "盗梦空间", year: 2010, director_id: 5, genre: "科幻", box_office: 8.36, rating: 9.0 },
          { id: 9, title: "星际穿越", year: 2014, director_id: 5, genre: "科幻", box_office: 7.73, rating: 9.1 },
          { id: 10, title: "信条", year: 2020, director_id: 5, genre: "科幻", box_office: 3.65, rating: 7.6 },
          { id: 11, title: "绿光", year: 1986, director_id: 6, genre: "剧情", box_office: 0.01, rating: 8.0 },
        ],
      },
    },
    examples: [
      {
        title: "高分影片",
        sql: "SELECT title, year, rating, box_office\nFROM movies\nWHERE rating >= 8.5\nORDER BY rating DESC, box_office DESC;",
      },
      {
        title: "导演与作品",
        sql: "SELECT d.name, d.country, m.title, m.year, m.box_office\nFROM directors AS d\nINNER JOIN movies AS m ON m.director_id = d.id\nORDER BY d.name, m.year;",
      },
      {
        title: "各类型票房汇总",
        sql: "SELECT genre, COUNT(*) AS 影片数, SUM(box_office) AS 总票房, AVG(rating) AS 平均评分\nFROM movies\nGROUP BY genre\nHAVING SUM(box_office) > 1\nORDER BY 总票房 DESC;",
      },
      {
        title: "国家与类型去重",
        sql: "SELECT DISTINCT d.country, m.genre\nFROM directors AS d\nINNER JOIN movies AS m ON m.director_id = d.id\nORDER BY d.country, m.genre;",
      },
      {
        title: "票房前五",
        sql: "SELECT m.title, d.name AS director, m.box_office\nFROM movies AS m\nINNER JOIN directors AS d ON d.id = m.director_id\nORDER BY m.box_office DESC\nLIMIT 5;",
      },
      {
        title: "尚无作品的导演",
        sql: "SELECT d.name, d.country\nFROM directors AS d\nLEFT JOIN movies AS m ON m.director_id = d.id\nWHERE m.id IS NULL;",
      },
    ],
  },
};

export function cloneSampleDatabase(id) {
  const sample = SAMPLE_DATABASES[id];
  if (!sample) throw new Error(`未知示例库：${id}`);
  const tables = {};
  for (const [name, table] of Object.entries(sample.tables)) {
    tables[name] = {
      columns: [...table.columns],
      rows: table.rows.map((row) => ({ ...row })),
    };
  }
  return {
    id: sample.id,
    name: sample.name,
    blurb: sample.blurb,
    tables,
    examples: sample.examples.map((item) => ({ ...item })),
  };
}
