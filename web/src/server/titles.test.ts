import { describe, expect, it } from "vitest";
import { cleanTitle, isPlaceholderTitle, splitTitle } from "./titles";

describe("a stand-in title", () => {
  it("is what today's Mac builds make up, in any locale", () => {
    for (const title of [
      "Meeting at 9:56 PM",
      "Meeting at 9:56 PM", // macOS puts a narrow no-break space there
      "Meeting at 12:05 am",
      "Meeting at 21:56",
      "Meeting at 9:56 p.m.",
      "Meeting at 21.56",
      "Meeting at 21 h 56",
      "Meeting at 오후 9:56",
      "Meeting at 下午9:56",
      "Meeting at ٩:٥٦ م",
      "Zoom call",
      "Google Chrome call",
      "Microsoft Teams call",
    ]) {
      expect(isPlaceholderTitle({ title }), title).toBe(true);
    }
  });

  it("is never a calendar event's title or one the person typed", () => {
    expect(
      isPlaceholderTitle({ title: "Zoom call", calendarEventId: "evt_1" }),
    ).toBe(false);
    expect(
      isPlaceholderTitle({
        title: "Meeting at 9:56 PM",
        calendarEventId: "evt_1",
      }),
    ).toBe(false);
    for (const title of [
      "Meeting at 3:00 with Bob",
      "Meeting at the office",
      "Sales call",
      "Zoom call with Dana",
      "Weekly sync",
    ]) {
      expect(isPlaceholderTitle({ title }), title).toBe(false);
    }
  });

  it("is what the client says it is, when it says", () => {
    expect(
      isPlaceholderTitle({ title: "Untitled", placeholderTitle: true }),
    ).toBe(true);
    expect(
      isPlaceholderTitle({
        title: "Meeting at 9:56 PM",
        placeholderTitle: false,
      }),
    ).toBe(false);
  });
});

describe("the title the notes model writes", () => {
  it("is read from the first line and taken off the notes", () => {
    expect(
      splitTitle("Title: Pricing review with Dana Kim\n\n## Summary\n- Up 10%"),
    ).toEqual({
      title: "Pricing review with Dana Kim",
      notes: "## Summary\n- Up 10%",
    });
    expect(
      splitTitle("**Title:** Acme onboarding kickoff\n\n## Notes"),
    ).toEqual({
      title: "Acme onboarding kickoff",
      notes: "## Notes",
    });
    expect(splitTitle("# Title: Q1 hiring plan\n## Notes").title).toBe(
      "Q1 hiring plan",
    );
  });

  it("is none when the model didn't write one, and the notes stay whole", () => {
    const answer = "## Summary\nTitle: not on the first line";
    expect(splitTitle(answer)).toEqual({ title: null, notes: answer });
    expect(splitTitle("Title:\n\n## Notes")).toEqual({
      title: null,
      notes: "## Notes",
    });
  });

  it("is made safe to show", () => {
    expect(cleanTitle(' "Roadmap review with Sam." ')).toBe(
      "Roadmap review with Sam",
    );
    expect(cleanTitle("“Budget check-in”")).toBe("Budget check-in");
    expect(cleanTitle("Line one\nline two")).toBe("Line one line two");
    const long = cleanTitle(
      "A very long title about the quarterly planning offsite and every single thing we talked about there",
    )!;
    expect(long.length).toBeLessThanOrEqual(80);
    expect(long.endsWith("every single thing we")).toBe(true);
    // Saying nothing, or another stand-in, is no title.
    expect(cleanTitle("Meeting")).toBeNull();
    expect(cleanTitle("Meeting at 9:56 PM")).toBeNull();
    expect(cleanTitle("  ")).toBeNull();
  });
});
