import { MACHINE_VERSION } from "./engine.js";

export const PRESETS = [
  {
    id: "traffic",
    title: "交通信号灯",
    script: "TIMER\nTIMER\nTIMER\nTIMER",
    machine: {
      version: MACHINE_VERSION,
      name: "交通信号灯",
      context: {},
      states: [
        { id: "red", name: "红灯", kind: "initial", x: 180, y: 220 },
        { id: "green", name: "绿灯", kind: "normal", x: 460, y: 140 },
        { id: "yellow", name: "黄灯", kind: "normal", x: 460, y: 320 },
      ],
      transitions: [
        { id: "t1", from: "red", to: "green", event: "TIMER", guard: "", action: "" },
        { id: "t2", from: "green", to: "yellow", event: "TIMER", guard: "", action: "" },
        { id: "t3", from: "yellow", to: "red", event: "TIMER", guard: "", action: "" },
      ],
    },
  },
  {
    id: "vending",
    title: "自动售货机",
    script: "投币\n投币\n选择商品\n取货",
    machine: {
      version: MACHINE_VERSION,
      name: "自动售货机",
      context: { coins: 0 },
      states: [
        { id: "idle", name: "待机", kind: "initial", x: 160, y: 240 },
        { id: "credit", name: "已投币", kind: "normal", x: 400, y: 140 },
        { id: "vend", name: "出货中", kind: "normal", x: 640, y: 240 },
        { id: "done", name: "完成", kind: "final", x: 400, y: 360 },
      ],
      transitions: [
        { id: "v1", from: "idle", to: "credit", event: "投币", guard: "", action: "coins += 1" },
        { id: "v2", from: "credit", to: "credit", event: "投币", guard: "", action: "coins += 1" },
        { id: "v3", from: "credit", to: "vend", event: "选择商品", guard: "coins >= 2", action: "" },
        { id: "v4", from: "credit", to: "idle", event: "退币", guard: "", action: "coins = 0" },
        { id: "v5", from: "vend", to: "done", event: "取货", guard: "", action: "coins = 0" },
      ],
    },
  },
  {
    id: "tcp",
    title: "TCP 连接生命周期",
    script: "主动打开\n收到SYN+ACK\n关闭\n收到ACK\n收到FIN\n超时",
    machine: {
      version: MACHINE_VERSION,
      name: "TCP 连接生命周期",
      context: {},
      states: [
        { id: "closed", name: "CLOSED", kind: "initial", x: 140, y: 250 },
        { id: "synsent", name: "SYN_SENT", kind: "normal", x: 340, y: 120 },
        { id: "estab", name: "ESTABLISHED", kind: "normal", x: 560, y: 120 },
        { id: "fin1", name: "FIN_WAIT_1", kind: "normal", x: 760, y: 220 },
        { id: "fin2", name: "FIN_WAIT_2", kind: "normal", x: 560, y: 340 },
        { id: "timewait", name: "TIME_WAIT", kind: "normal", x: 340, y: 340 },
        { id: "closed2", name: "CLOSED_END", kind: "final", x: 140, y: 420 },
      ],
      transitions: [
        { id: "c1", from: "closed", to: "synsent", event: "主动打开", guard: "", action: "" },
        { id: "c2", from: "synsent", to: "estab", event: "收到SYN+ACK", guard: "", action: "" },
        { id: "c3", from: "estab", to: "fin1", event: "关闭", guard: "", action: "" },
        { id: "c4", from: "fin1", to: "fin2", event: "收到ACK", guard: "", action: "" },
        { id: "c5", from: "fin2", to: "timewait", event: "收到FIN", guard: "", action: "" },
        { id: "c6", from: "timewait", to: "closed2", event: "超时", guard: "", action: "" },
      ],
    },
  },
  {
    id: "order",
    title: "电商订单流转",
    script: "支付\n发货\n确认收货",
    machine: {
      version: MACHINE_VERSION,
      name: "电商订单流转",
      context: { paid: false },
      states: [
        { id: "pending", name: "待支付", kind: "initial", x: 150, y: 240 },
        { id: "paid", name: "已支付", kind: "normal", x: 360, y: 140 },
        { id: "shipped", name: "已发货", kind: "normal", x: 580, y: 140 },
        { id: "done", name: "已完成", kind: "final", x: 800, y: 240 },
        { id: "cancel", name: "已取消", kind: "final", x: 360, y: 360 },
        { id: "refund", name: "退款中", kind: "normal", x: 580, y: 360 },
        { id: "refunded", name: "已退款", kind: "final", x: 800, y: 360 },
      ],
      transitions: [
        { id: "o1", from: "pending", to: "paid", event: "支付", guard: "", action: "paid = true" },
        { id: "o2", from: "pending", to: "cancel", event: "取消", guard: "", action: "" },
        { id: "o3", from: "paid", to: "shipped", event: "发货", guard: "paid", action: "" },
        { id: "o4", from: "paid", to: "refund", event: "申请退款", guard: "paid", action: "" },
        { id: "o5", from: "shipped", to: "done", event: "确认收货", guard: "", action: "" },
        { id: "o6", from: "shipped", to: "refund", event: "申请退款", guard: "", action: "" },
        { id: "o7", from: "refund", to: "refunded", event: "退款完成", guard: "", action: "paid = false" },
      ],
    },
  },
];

export function getPreset(id) {
  return PRESETS.find((item) => item.id === id) || null;
}
