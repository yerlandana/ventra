import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import ReelsPage, { STARTER_REELS } from "./ReelsPage";

beforeAll(() => {
  window.IntersectionObserver = class { observe() {} disconnect() {} };
  HTMLMediaElement.prototype.play = () => Promise.resolve();
  HTMLMediaElement.prototype.pause = () => {};
  Element.prototype.scrollTo = () => {};
});

test("starter reels show when the feed was never saved, and Save keeps an id", async () => {
  const saves = [];
  const { container } = render(<ReelsPage email="s@x.kz" isAdmin={false}
    feed={{ load: () => Promise.resolve(null), save: () => Promise.resolve() }}
    saved={{ load: () => Promise.resolve([]), save: (ids) => { saves.push(ids); return Promise.resolve(); } }} />);
  await waitFor(() => expect(container.querySelectorAll("section[data-i]").length).toBe(STARTER_REELS.length));
  expect(container.querySelector("video").getAttribute("src")).toBe(STARTER_REELS[0].url);
  expect(screen.getByText(STARTER_REELS[0].caption)).toBeTruthy();
  fireEvent.click(screen.getAllByLabelText("Save")[0]);
  expect(saves[0]).toEqual([STARTER_REELS[0].id]);
  fireEvent.click(screen.getByText("🔖 Saved"));
  await waitFor(() => expect(container.querySelectorAll("section[data-i]").length).toBe(1));
});

test("YouTube reel off screen shows a thumbnail, teacher sees Manage reels", async () => {
  const items = [{ id:"a", url:"https://youtube.com/shorts/abcdefghijk", caption:"A", tag:"Tips" }, { id:"b", url:"https://youtu.be/bcdefghijkl", caption:"B", tag:"Grammar" }];
  const { container } = render(<ReelsPage email="t@x.kz" isAdmin={true}
    feed={{ load: () => Promise.resolve(items), save: () => Promise.resolve() }}
    saved={{ load: () => Promise.resolve([]), save: () => Promise.resolve() }} />);
  await waitFor(() => expect(container.querySelector("iframe")).toBeTruthy());
  expect(container.querySelector("iframe").src).toContain("embed/abcdefghijk");
  expect(container.querySelector("img").src).toContain("bcdefghijkl");
  expect(screen.getByText(/Manage reels \(2\)/)).toBeTruthy();
});
