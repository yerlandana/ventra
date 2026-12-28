import { render, screen, fireEvent, act, within } from "@testing-library/react";
import { Part1Bank, Part2Bank, Part3Bank } from "./SpeakingBank";
import { P1, P2, P3, SEASONS, seasonStatus, groupBySeason } from "./speakingQuestions";
import { TOPICS } from "./topics";

const DEC28 = new Date("2026-12-28T12:00:00");
const JAN10 = new Date("2027-01-10T12:00:00");

beforeAll(() => { window.scrollTo = () => {}; });

test("season status follows the date", () => {
  expect(seasonStatus("always", DEC28)).toBe("always");
  expect(seasonStatus("2026-may", DEC28)).toBe("ending");
  expect(seasonStatus("2026-sep", DEC28)).toBe("new");
  expect(seasonStatus("2026-may", JAN10)).toBe("past");
  expect(seasonStatus("2026-sep", JAN10)).toBe("new");
  expect(seasonStatus("2026-sep", new Date("2026-08-01T12:00:00"))).toBe("upcoming");
  // a past season goes to the end of the list
  expect(groupBySeason(P1, JAN10).map(g => g.season)).toEqual(["always", "2026-sep", "2026-may"]);
  expect(groupBySeason(P1, DEC28).map(g => g.season)).toEqual(["always", "2026-may", "2026-sep"]);
});

test("question bank data is consistent", () => {
  expect(P1.map(t => t.n)).toEqual(Array.from({ length: 36 }, (_, i) => i + 1));
  const ids = new Set(TOPICS.map(t => t.id));
  [...P1, ...P2].filter(t => t.deck).forEach(t => expect(ids.has(t.deck)).toBe(true));
  [...P1, ...P2, ...P3].forEach(t => expect(SEASONS[t.season]).toBeTruthy());
  P2.forEach(c => expect(c.bullets).toHaveLength(4));
  expect(new Set(P2.map(c => c.n)).size).toBe(P2.length);
  expect(new Set(P3.map(c => c.n)).size).toBe(P3.length);
});

test("Part 1: tap a topic to see its questions and open the matching lesson", () => {
  const onOpenDeck = jest.fn();
  render(<Part1Bank today={DEC28} onOpenDeck={onOpenDeck} classics={[{ icon: "🎵", topic: "Old music", qs: ["Q?"], tip: "T" }]} />);
  expect(screen.getAllByRole("button", { pressed: false })).toHaveLength(36);
  expect(screen.getByText("ends soon")).toBeInTheDocument();
  expect(screen.getByText("new")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: /07\s*Mirrors/ }));
  expect(screen.getByText("Do you usually carry a mirror with you?")).toBeInTheDocument();
  expect(screen.queryByText(/lesson in Topics/)).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: /32\s*Shoes/ }));
  expect(screen.queryByText("Do you usually carry a mirror with you?")).toBeNull();
  fireEvent.click(screen.getByText(/Open the Shoes lesson in Topics/));
  expect(onOpenDeck).toHaveBeenCalledWith("shoes");
  expect(screen.getByText(/IELTS8 practice topics/)).toBeInTheDocument();
  expect(screen.getByText("🎵 Old music")).toBeInTheDocument();
});

test("Part 2: pick a card, see its Part 3 questions, run the timer", () => {
  jest.useFakeTimers();
  const classics = [{ title: "Describe a place where you like to relax.", bullets: ["a", "b", "c", "d"], tip: "senses" }];
  render(<Part2Bank today={DEC28} classics={classics} />);
  // first card of the first live season
  expect(screen.getByText(/Describe a long-term goal you would like to achieve/)).toBeInTheDocument();
  expect(screen.queryByText(/Part 3 ·/)).toBeNull();

  fireEvent.click(screen.getByRole("button", { name: /34.*Local news/ }));
  expect(screen.getByText(/Describe local news that people were interested in/)).toBeInTheDocument();
  expect(screen.getByText(/Part 3 · 📰 News & national identity/)).toBeInTheDocument();
  expect(screen.getByText("How do people in your country get news?")).toBeInTheDocument();

  fireEvent.click(screen.getByText(/Start \(1 min prep\)/));
  expect(screen.getByText("1:00")).toBeInTheDocument();
  for (let i = 0; i < 3; i++) act(() => { jest.advanceTimersByTime(1000); });
  expect(screen.getByText("0:57")).toBeInTheDocument();
  fireEvent.click(screen.getByText(/Skip to talk/));
  expect(screen.getByText("2:00")).toBeInTheDocument();

  // another card resets the timer
  fireEvent.click(screen.getByRole("button", { name: /Place where you like to relax/ }));
  expect(screen.getByText("Cue card · IELTS8 practice")).toBeInTheDocument();
  expect(screen.getByText(/Ready when you are/)).toBeInTheDocument();
  jest.useRealTimers();
});

test("Part 3: questions by season, with a jump to the Part 2 card", () => {
  const onOpenCard = jest.fn();
  render(<Part3Bank today={DEC28} onOpenCard={onOpenCard} />);
  const animals = screen.getByText("🦁 Animals").parentElement;
  expect(within(animals).getByText("Is it safe for animals to live in cities?")).toBeInTheDocument();
  expect(within(animals).queryByText(/Part 2 card/)).toBeNull(); // no Part 2 card 31 yet
  const cities = screen.getByText("🏙 Cities").parentElement;
  fireEvent.click(within(cities).getByText(/Part 2 card for this topic/));
  expect(onOpenCard).toHaveBeenCalledWith("b36");
});
