# AcousticDrop

AcousticDrop 是一个**零依赖**的浏览器应用（外加可在 Node.js 中运行的纯 ES Module DSP / 加密引擎），用于在设备之间通过声音离线传输短文本消息：扬声器播放声波，另一台设备用麦克风接收。整个过程不需要 Wi-Fi、蓝牙或任何服务器。

消息默认使用 **AES-256-GCM** 加密（口令经 PBKDF2-SHA256 派生密钥）。也可以在口令为空或手动打开明文模式时发送未加密文本。支持 UTF-8，包括中文。

## 灵感来源

本项目受到 Hacker News 上的讨论启发：

- [Show HN: Undertone – Offline encrypted messaging using near-ultrasonic sound](https://news.ycombinator.com/item?id=50914988)

Undertone 展示了浏览器可以仅靠近超声频段，在没有传统无线链路的情况下完成设备间通信。AcousticDrop 沿着同一思路，实现了一套可自检、可测试的声波调制解调与加密帧协议。

## 功能与架构

- **加密** `src/crypto.js`  
  Web Crypto API（`globalThis.crypto.subtle`）。随机 8 字节 salt、12 字节 IV，PBKDF2-SHA256 派生 256-bit 密钥，AES-GCM 认证加密。口令为空或打开明文开关时走明文模式。
- **协议** `src/protocol.js`  
  二进制帧：同步前导、版本/标志（加密或明文）、载荷长度、载荷字节、CRC-16/CCITT 校验。
- **调制解调** `src/modem.js`  
  多音 FSK（4 音，每符号 2 bit）。Goertzel 滤波器做频率检测，Hann 窗减少符号切换咔嗒声，声学前导用于同步与符号定时恢复。  
  可选频段：
  - **可听模式**（约 1800–3400 Hz）：便于演示和调试
  - **近超声模式**（约 17200–19200 Hz）：更安静的传输
- **界面** `index.html` + `styles.css` + `src/app.js`  
  深色中英双语 UI：发送面板、麦克风接收、Canvas 频谱、信号锁定指示、接收记录，以及**内存回环自检**（加密 → PCM 调制 → 可选噪声 → 解调 → CRC → 解密）。
- **静态服务器** `server.mjs`  
  零依赖 Node HTTP 服务，默认端口 8080。

```
acoustic-drop/
  index.html
  styles.css
  server.mjs
  package.json
  src/
    crypto.js
    protocol.js
    modem.js
    pipeline.js
    app.js
    pcm-worklet.js
  test/
    modem.test.js
```

## 运行

需要 Node.js 18 或更高版本。无需安装 npm 依赖。

```bash
cd acoustic-drop
npm start
# 或
node server.mjs
```

浏览器打开 [http://127.0.0.1:8080](http://127.0.0.1:8080)。

使用建议：

1. 先点「内存自检」，确认本机 DSP / 加密链路正常。
2. 演示时选择**可听频段**，音量适中。
3. 两台设备：一台打开发送，一台点击「开始监听麦克风」并授予权限，靠近后发送。
4. 近超声模式更安静，但部分笔记本扬声器或手机麦克风在 18 kHz 附近衰减明显。

自定义端口：

```bash
PORT=3000 node server.mjs
```

## 测试

```bash
cd acoustic-drop
npm test
```

测试使用 Node.js 内置的 `node:test` 与 `node:assert/strict`，覆盖：

- AES-256-GCM 加解密往返（含中文 UTF-8）
- 错误口令失败、密文篡改检测
- 协议帧编解码与 CRC-16 失配拒绝
- 可听 / 近超声两种频段的完整声学往返
- 叠加高斯噪声以及前后静音后的往返

## 安全说明

声波是物理广播：房间里任何麦克风都能察觉“正在传输”，也可能被录音重放。AES-GCM 保护的是消息内容，不隐藏传输行为本身。请只传输适合该威胁模型的短消息。
