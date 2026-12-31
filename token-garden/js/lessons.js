/** 渐进式中文引导课程与小测。 */

export const LESSONS = [
  {
    id: "lesson-1",
    title: "第一课 · 把句子切成词元",
    summary: "语言模型看不见汉字或单词本身，它只看见词元编号。先学会字符分词，再观察 BPE 如何把常见片段粘起来。",
    body: [
      "在词元花园里，文本会先被切成小片。中文常常一字一词元，英文则从字母起步。",
      "BPE（字节对编码）会统计相邻词元对，把出现次数最多的一对合并成新词元，并记下这条规则。",
      "请打开「分词实验室」，分别输入中文和英文，点击合并，观察词元数量如何下降。",
    ],
    practice: "去分词实验室，用示例中文跑至少 2 次合并。",
    quiz: [
      {
        id: "lesson-1-q1",
        prompt: "「花园」在字符分词下通常会得到几个词元？",
        choices: ["1 个：花园", "2 个：花 / 园", "4 个：每个笔画一个"],
        answer: 1,
        explain: "字符分词按 Unicode 码位切开，所以「花」和「园」是两个词元。",
      },
      {
        id: "lesson-1-q2",
        prompt: "BPE 每一步优先合并什么？",
        choices: ["随机一对相邻词元", "当前文本里出现次数最多的相邻词元对", "字典里最长的单词"],
        answer: 1,
        explain: "教学版 BPE 统计相邻对频率，合并最高频的一对，并保存合并规则。",
      },
    ],
  },
  {
    id: "lesson-2",
    title: "第二课 · 向量、位置与回看",
    summary: "词元编号只是索引。模型把每个编号查成向量，再加上位置编码，然后用因果注意力让每个位置只看见自己和过去。",
    body: [
      "同一个词元无论出现在哪里，起始嵌入向量都相同；位置编码负责告诉模型它站在第几格。",
      "正弦位置编码用不同频率的正弦和余弦，让相邻位置的向量相近、远处位置更容易区分。",
      "因果遮罩把注意力热图的未来格子涂掉：第 i 个词元不能偷看 i 之后的内容。",
    ],
    practice: "去「表征与注意力」，点开热图右上角被遮罩的格子，确认权重为 0。",
    quiz: [
      {
        id: "lesson-2-q1",
        prompt: "为什么需要位置编码？",
        choices: ["让模型知道词元的顺序", "把文本翻译成英文", "减少词表大小"],
        answer: 0,
        explain: "注意力本身不自带顺序信息，位置编码把「第几个」写进向量。",
      },
      {
        id: "lesson-2-q2",
        prompt: "因果自注意力中，未来位置的权重应当是？",
        choices: ["和过去一样参与加权", "被遮罩为 0", "变成负数再取绝对值"],
        answer: 1,
        explain: "上三角（未来）被遮罩，softmax 后这些位置的权重为 0。",
      },
    ],
  },
  {
    id: "lesson-3",
    title: "第三课 · 训练如何让损失下降",
    summary: "教学模型会做真正的前向计算、交叉熵损失和反向传播。损失下降，说明它越来越会猜下一个词元。",
    body: [
      "每一步，模型读入一段词元，为每个位置输出一张词表大小的分数表（logits）。",
      "交叉熵衡量「正确下一个词元」分到的概率够不够高。概率越低，损失越大。",
      "反向传播把损失对每个权重的影响算出来，优化器再沿着降低损失的方向轻轻挪动权重。",
    ],
    practice: "去「微型训练」，选中文语料，训练至少 30 步，观察损失曲线向下走。",
    quiz: [
      {
        id: "lesson-3-q1",
        prompt: "本花园里的训练是在做什么？",
        choices: ["调用远程大模型接口", "在浏览器里用真实梯度更新微型网络", "只播放预先录好的动画"],
        answer: 1,
        explain: "这是简化教学模型：前向、损失、反向与参数更新都在本地纯 JavaScript 中完成。",
      },
      {
        id: "lesson-3-q2",
        prompt: "如果训练顺利，损失曲线通常会怎样？",
        choices: ["总体下降", "一定变成负数", "完全不变"],
        answer: 0,
        explain: "在可拟合的迷你语料上，真实梯度下降会让平均交叉熵总体下降。",
      },
    ],
  },
  {
    id: "lesson-4",
    title: "第四课 · 温度、Top-K 与核采样",
    summary: "生成不是把最大概率的词元永远抄下来。温度、Top-K 和 Top-P 会改写候选分布，再从中抽样。",
    body: [
      "温度越低，分布越尖，模型越爱走老路；温度越高，冷门词元也更有机会被抽到。",
      "Top-K 只保留分数最高的 K 个候选。Top-P（核采样）则保留累积概率达到 P 的最小集合。",
      "请在「采样生成」里拖动三个旋钮，观察柱状图如何变尖或变宽，再逐步长出下一朵词元。",
    ],
    practice: "把 Top-K 调成 1，确认每次都选出当前最高概率的词元。",
    quiz: [
      {
        id: "lesson-4-q1",
        prompt: "Top-K = 1 时，采样结果会怎样？",
        choices: ["完全随机乱跳", "总是选择当前概率最高的词元", "停止生成"],
        answer: 1,
        explain: "只留下一个候选时，重新归一化后它的概率为 1，抽样只能选中它。",
      },
      {
        id: "lesson-4-q2",
        prompt: "提高温度通常会让分布？",
        choices: ["更平坦，更多样", "更尖锐，更确定", "全部变成零"],
        answer: 0,
        explain: "温度升高会缩小 logits 差距，softmax 后概率更均匀。",
      },
    ],
  },
];

export function lessonById(id) {
  return LESSONS.find((lesson) => lesson.id === id) || LESSONS[0];
}

export function gradeQuiz(lesson, answers) {
  const results = lesson.quiz.map((question) => {
    const picked = answers[question.id];
    return {
      id: question.id,
      correct: picked === question.answer,
      explain: question.explain,
    };
  });
  const passed = results.every((item) => item.correct);
  return { results, passed };
}
