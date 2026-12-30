export const TUTORIAL_STEPS = [
  {
    title: "欢迎来到城市脉动",
    body: "这是一座被河流切开的等距城市。你要规划公交、有轨电车和渡轮，把住宅区、商务区、文教区与码头连起来。",
  },
  {
    title: "修建第一条线路",
    body: "在左侧选择「公交」，点击「新建线路」，然后在地图上依次点击两个或更多站点。道路交叉口和部分沿岸站点都可以停靠。",
  },
  {
    title: "给线路配车",
    body: "选站完成后点「完成选站」，再点「加车」。车辆会沿线路往返，乘客在站点等候并上车。",
  },
  {
    title: "换乘与高峰",
    body: "当两条线路共用或邻近站点时，乘客会换乘。留意时钟：7–9 点与 17–19 点是早晚高峰，站点旁的小点表示候车拥挤。",
  },
  {
    title: "跟随车辆与查看统计",
    body: "点击地图上的车辆或右侧/左侧车队列表，镜头会跟随该车。右侧「运营统计」显示客流、换乘、候车与资金变化。准备好后就可以自由规划城市脉动。",
  },
];

export function createTutorial(root) {
  const overlay = root.querySelector("#tutorial");
  const title = root.querySelector("#tutTitle");
  const body = root.querySelector("#tutBody");
  const stepEl = root.querySelector("#tutStep");
  const nextBtn = root.querySelector("#tutNext");
  const skipBtn = root.querySelector("#tutSkip");
  let index = 0;
  let onDone = () => {};

  function render() {
    const step = TUTORIAL_STEPS[index];
    title.textContent = step.title;
    body.textContent = step.body;
    stepEl.textContent = `${index + 1} / ${TUTORIAL_STEPS.length}`;
    nextBtn.textContent = index === TUTORIAL_STEPS.length - 1 ? "开始运营" : "下一步";
  }

  function hide() {
    overlay.classList.add("hidden");
    onDone();
  }

  nextBtn.addEventListener("click", () => {
    if (index >= TUTORIAL_STEPS.length - 1) hide();
    else {
      index += 1;
      render();
    }
  });
  skipBtn.addEventListener("click", hide);

  return {
    show(done) {
      onDone = done || (() => {});
      index = 0;
      overlay.classList.remove("hidden");
      render();
    },
    hide,
    isOpen() {
      return !overlay.classList.contains("hidden");
    },
  };
}
