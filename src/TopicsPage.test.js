import { render, screen, fireEvent, within, waitFor } from "@testing-library/react";
import TopicsPage from "./TopicsPage";
import { TOPICS, rightAnswer } from "./topics";
import { EXAM_KEY, EXAM_PROMPT_KEY } from "./EssayCheckerPage";

beforeEach(() => { localStorage.clear(); sessionStorage.clear(); window.scrollTo = () => {}; });
const makeStore = (initial = {}) => { const saves = []; return { saves, load: () => Promise.resolve(initial), save: (v) => { saves.push(v); return Promise.resolve(); } }; };
const byId = (id) => TOPICS.find((x) => x.id === id);

// Answers every question of a quiz on screen correctly.
function answerAll(questions) {
  let group = 0, input = 0;
  const groups = screen.queryAllByRole("radiogroup"), inputs = screen.queryAllByRole("textbox");
  questions.forEach((q) => {
    if (q.type === "fitb") fireEvent.change(inputs[input++], { target: { value: q.answer } });
    else fireEvent.click(within(groups[group++]).getByText(rightAnswer(q), { exact: true }));
  });
}

test("lists all topics and filters by group", async () => {
  render(<TopicsPage email="s@x.kz" store={makeStore()} onWrite={() => {}} />);
  expect(screen.getByText(TOPICS[0].title)).toBeTruthy();
  expect(screen.getByText(`0 of ${TOPICS.length} topics finished`)).toBeTruthy();
  fireEvent.click(screen.getAllByText("📖 Reading")[0]);
  expect(screen.getByText("Top 10 IELTS Reading Skills")).toBeTruthy();
  expect(screen.queryByText("Technology Idioms")).toBeNull();
});

test("presentation, then test: scores answers and saves progress", async () => {
  const st = makeStore();
  const { container } = render(<TopicsPage email="s@x.kz" store={st} onWrite={() => {}} />);
  fireEvent.click(screen.getByText("Talking about shoes"));
  expect(container.querySelector("iframe").getAttribute("src")).toBe("/topics/shoes.html");
  fireEvent.click(screen.getByText("I went through the slides"));
  expect(screen.getByText(byId("shoes").discussion[0])).toBeTruthy();
  fireEvent.click(screen.getByRole("tab", { name: /\bTest$/ }));
  answerAll(byId("shoes").test);
  fireEvent.click(screen.getByText("Check my answers"));
  expect(screen.getByText(`6 / 6`)).toBeTruthy();
  const last = st.saves[st.saves.length - 1];
  expect(last.shoes.slides).toBeTruthy();
  expect(last.shoes.test).toMatchObject({ score: 6, total: 6, best: 6, attempts: 1 });
});

test("a wrong answer shows the correct one", async () => {
  render(<TopicsPage email="s@x.kz" store={makeStore()} onWrite={() => {}} />);
  fireEvent.click(screen.getByText("Talking about shoes"));
  fireEvent.click(screen.getByRole("tab", { name: /\bTest$/ }));
  const qs = byId("shoes").test;
  answerAll(qs);
  fireEvent.click(within(screen.getAllByRole("radiogroup")[0]).getByText("a shoes", { exact: true }));
  fireEvent.click(screen.getByText("Check my answers"));
  expect(screen.getByText("5 / 6")).toBeTruthy();
  expect(screen.getByText(/Correct answer/).textContent).toContain("a pair of shoes");
});

test("writing mock opens the Essay Checker with the question and timer", async () => {
  const onWrite = jest.fn();
  render(<TopicsPage email="s@x.kz" store={makeStore()} onWrite={onWrite} />);
  fireEvent.click(screen.getByText("No Ideas? No Panic!"));
  fireEvent.click(screen.getByRole("tab", { name: /Mock test$/ }));
  fireEvent.click(screen.getByText(/Write it in the Essay Checker/));
  expect(onWrite).toHaveBeenCalled();
  expect(sessionStorage.getItem(EXAM_KEY)).toBe("Task 2");
  expect(sessionStorage.getItem(EXAM_PROMPT_KEY)).toBe(byId("wt2-no-ideas").mock.prompt);
});

test("reading mock: passage and auto-checked questions", async () => {
  const st = makeStore();
  render(<TopicsPage email="s@x.kz" store={st} onWrite={() => {}} />);
  fireEvent.click(screen.getByText("Top 10 IELTS Reading Skills"));
  fireEvent.click(screen.getByRole("tab", { name: /Mock test$/ }));
  fireEvent.click(screen.getByText("Start the mock test"));
  expect(screen.getByText("Gardens on the roofs")).toBeTruthy();
  answerAll(byId("reading-top-10-skills").mock.questions);
  fireEvent.click(screen.getByText("Check my answers"));
  expect(screen.getByText("9 / 9")).toBeTruthy();
  expect(st.saves[st.saves.length - 1]["reading-top-10-skills"].mock).toMatchObject({ kind: "reading", done: true, score: 9 });
});

test("speaking mock goes through three parts and saves the band", async () => {
  const st = makeStore();
  render(<TopicsPage email="s@x.kz" store={st} onWrite={() => {}} />);
  fireEvent.click(screen.getByText("Sport and fitness"));
  fireEvent.click(screen.getByRole("tab", { name: /Mock test$/ }));
  fireEvent.click(screen.getByText("Start the mock test"));
  expect(screen.getByText(byId("sport").mock.part1[0])).toBeTruthy();
  fireEvent.click(screen.getByText(/Next: Part 2/));
  expect(screen.getByText(byId("sport").mock.cue.title)).toBeTruthy();
  expect(screen.getByText("⏱ 1:00")).toBeTruthy();
  fireEvent.click(screen.getByText("I'm ready, start speaking"));
  expect(screen.getByText("⏱ 2:00")).toBeTruthy();
  fireEvent.click(screen.getByText(/Next: Part 3/));
  fireEvent.click(screen.getByText(/Finish/));
  fireEvent.click(screen.getByText("6.5"));
  fireEvent.click(screen.getByText("Save"));
  expect(st.saves[st.saves.length - 1].sport.mock).toMatchObject({ kind: "speaking", done: true, band: "6.5" });
});

test("progress from the account and the device are merged", async () => {
  localStorage.setItem("ielts8-topics:s@x.kz", JSON.stringify({ sport: { slides: { at: "2026-12-20T00:00:00Z" } } }));
  const st = makeStore({ shoes: { slides: { at: "2026-12-19T00:00:00Z" }, discussion: { at: "2026-12-19T00:00:00Z" } } });
  render(<TopicsPage email="s@x.kz" store={st} onWrite={() => {}} />);
  await waitFor(() => expect(st.saves.length).toBe(1));
  expect(Object.keys(st.saves[0]).sort()).toEqual(["shoes", "sport"]);
  expect(screen.getAllByText(/2\/4|1\/4/).length).toBe(2);
});

test("teacher report lists started topics with scores", () => {
  const { TopicsReport } = require("./TopicsPage");
  const data = { sport: { slides: { at: "2026-12-20T10:00:00Z" }, test: { score: 5, total: 6, best: 6, attempts: 2, at: "2026-12-21T10:00:00Z" }, mock: { kind: "speaking", done: true, band: "6.5", at: "2026-12-21T11:00:00Z" } } };
  render(<TopicsReport data={data} name="Aru" />);
  expect(screen.getByText("Sport and fitness")).toBeTruthy();
  expect(screen.getByText("5/6 (best 6, 2×)")).toBeTruthy();
  expect(screen.getByText("Band 6.5 (self)")).toBeTruthy();
  expect(screen.queryByText("Talking about shoes")).toBeNull();
});
test("teacher report says when nothing is started", () => {
  const { TopicsReport } = require("./TopicsPage");
  render(<TopicsReport data={{}} name="Aru" />);
  expect(screen.getByText("Aru has not started any topic yet.")).toBeTruthy();
});
